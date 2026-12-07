# State Pattern
## 1. Pattern Name & Category

**Pattern:** State
**Category:** Behavioral
**GoF Classification:** Behavioral Design Pattern (Gang of Four)
**Also Known As:** Objects for States, FSM (Finite State Machine) Pattern

---

## 2. Intent

Allow an object to alter its behavior when its internal state changes. The object will appear to change its class.

---

## Intuition

> **One-line analogy**: State is like a vending machine — the same button press ("dispense") does different things depending on whether the machine is idle, has money inserted, or is out of stock. The machine's state determines its behavior.

**Mental model**: When an object's behavior depends heavily on its current state and changes at runtime, if-else/switch chains on a state variable grow unmanageable. State pattern extracts each state into its own class that handles all behaviors for that state. The Context holds a reference to the current State object and delegates to it. Transitioning to a new state means replacing the State object.

**Why it matters**: State is the pattern for implementing Finite State Machines in OOP. ATM states (Idle, CardInserted, Processing, Dispensing), order states (Pending, Confirmed, Shipped, Delivered), traffic light states — all benefit from State pattern. It eliminates state-checking conditionals and makes adding new states/transitions safe (modify/add a single State class).

**Key insight**: The difference from Strategy: in Strategy, the client explicitly selects the strategy; in State, the state itself knows about transitions and can trigger them. State objects often have references to the Context and can trigger state changes autonomously (ATM moves itself from CardInserted → Processing when PIN is verified).

---

## 3. Problem Statement

### The Core Problem
An object has behavior that depends on its internal state, and the behavior must change at runtime when the state changes. A naive implementation uses a large switch-case or if-else chain to branch on the current state for every method. This becomes unmanageable as states and transitions multiply.

### Concrete Scenario
Consider a **vending machine**. It has several states: `IDLE` (waiting for money), `HAS_MONEY` (money inserted, waiting for selection), `DISPENSING` (dispensing product), and `OUT_OF_STOCK`. Every operation (insert coin, select product, dispense, refund) behaves differently depending on which state the machine is in.

Without the State pattern:
```java
public void insertCoin(double amount) {
    if (state == IDLE) {
        // accept coin logic
    } else if (state == HAS_MONEY) {
        // add to existing balance logic
    } else if (state == DISPENSING) {
        // reject coin, currently busy
    } else if (state == OUT_OF_STOCK) {
        // return coin immediately
    }
}
```
Now imagine 6 operations and 5 states — you have 30 branching blocks. Add a new state (e.g., `MAINTENANCE`) and you must update every method. This violates the Open/Closed Principle and Single Responsibility Principle simultaneously.

### What Goes Wrong Without the Pattern
- Monolithic context class with massive conditional blocks.
- Adding a new state requires modifying every method in the context.
- State-specific behavior is scattered throughout the class rather than co-located.
- Transition logic is interleaved with business logic, making the code hard to read.
- Testing individual state behaviors requires exercising the full context.

---

## 4. Solution

Extract each state's behavior into its own class that implements a common `State` interface. The `Context` object holds a reference to the current `State` object and delegates all state-dependent operations to it. To change state, the Context simply swaps out the State reference.

Each concrete state class contains:
1. The behavior for each operation *when in that state*.
2. The logic for transitioning to other states.

---

## 5. UML Structure

```mermaid
classDiagram
    direction LR
    class Context {
        -state State
        +request()
        +setState(s)
    }
    class State {
        <<interface>>
        +insertCoin()
        +selectProduct()
        +dispense()
    }
    class IdleState {
        +insertCoin()
        +selectProduct()
        +dispense()
    }
    class HasMoneyState {
        +insertCoin()
        +selectProduct()
        +dispense()
    }
    class OutOfStockState {
        +insertCoin()
        +selectProduct()
        +dispense()
    }

    Context --> State : delegates to
    State <|.. IdleState : implements
    State <|.. HasMoneyState : implements
    State <|.. OutOfStockState : implements
```

**Key structural insight:** The Context is the stable public interface. Clients interact only with the Context, never with concrete State classes. State transitions are triggered either by the Context (centralized) or by the State classes themselves (distributed).

---

## 6. How It Works — Step-by-Step

1. **Context is created** with an initial state (e.g., `new VendingMachine()` sets `state = new IdleState(this)`).
2. **Client calls a method on Context** — e.g., `machine.insertCoin(1.00)`.
3. **Context delegates to current State** — `state.insertCoin(1.00)`.
4. **State executes behavior** — `IdleState.insertCoin()` accepts the coin, sets balance, and transitions: `context.setState(new HasMoneyState(context))`.
5. **Context now points to new State** — subsequent calls delegate to `HasMoneyState`.
6. **State machine progresses** — each operation either stays in state or transitions to another.
7. **Client is unaware of state changes** — it only sees the Context's public interface.

**Runtime collaboration for one transition (steps 2-5 above):**

```mermaid
sequenceDiagram
    participant Client
    participant VM as VendingMachine<br/>(Context)
    participant Idle as IdleState
    participant HasMoney as HasMoneyState

    Client->>VM: new VendingMachine()
    VM->>Idle: state = new IdleState(this)

    Client->>VM: insertCoin(1.00)
    VM->>Idle: insertCoin(1.00)
    Idle->>Idle: accept coin, add to balance
    Idle->>VM: setState(new HasMoneyState(this))
    Note over VM: state now points to HasMoneyState

    Client->>VM: selectProduct()
    VM->>HasMoney: selectProduct()
    Note over Client,VM: Client only ever calls Context —<br/>it never sees the State swap
```

The Client only ever talks to `VendingMachine`; `IdleState` is the object that decides the next state and swaps itself out via `setState()` — the Context's reference now resolves every subsequent call to `HasMoneyState` instead.

---

## 7. Key Components

| Role | Responsibility |
|---|---|
| **Context** | Maintains current State reference; delegates state-dependent operations to it; exposes `setState()` for transitions |
| **State (interface/abstract)** | Defines the interface for all state-specific operations |
| **ConcreteState** | Implements behavior for each operation in a specific state; may trigger transitions |

### Two Transition Strategies
- **Context-driven transitions:** The Context decides which state to transition to. States only execute behavior. Centralizes transition logic.
- **State-driven transitions:** State classes call `context.setState(new NextState())` directly. Distributes transition logic but makes it co-located with the state that triggers it.

---

## 8. When to Use

- **Object behavior depends on state** and must change at runtime based on that state.
- **Massive conditional blocks** that branch on an enumerated state value — refactor to State pattern.
- **Finite state machines** with well-defined states and transitions (vending machines, traffic lights, order workflows, TCP connections).
- **UI components with modes** — a media player (playing, paused, stopped, loading), a text editor (insert mode, command mode).
- **Workflow/process engines** — order statuses (pending, confirmed, shipped, delivered, cancelled).
- **Protocol implementations** — TCP/IP connection states (LISTEN, SYN_SENT, ESTABLISHED, CLOSE_WAIT, etc.).
- **Game character states** — idle, walking, running, jumping, attacking, dead.

---

## 9. When NOT to Use

- **Simple two-state objects** — a boolean flag is cleaner and more readable for an object that is just "enabled/disabled".
- **Stateless objects** — if behavior doesn't depend on accumulated state, the pattern adds unnecessary structure.
- **Few operations per state** — if there's only one or two methods, an if-else is more readable than creating a full class hierarchy.
- **Transitions are rare** — if the object almost never changes state, the overhead of the pattern isn't justified.
- **State transitions require complex coordination** — if transitioning involves multiple objects atomically, consider a workflow engine that persists the current state and retries transitions (Temporal, AWS Step Functions, Camunda or Flowable) rather than a hand-rolled implementation.

---

## 10. Pros

- **Eliminates large conditional blocks** — each state's behavior is encapsulated in its own class.
- **Open/Closed Principle** — new states can be added without modifying the Context or existing State classes (only a new ConcreteState class is needed).
- **Single Responsibility** — each ConcreteState class handles exactly one state's behavior.
- **State-specific code is co-located** — all behavior for "HasMoney" state is in `HasMoneyState`, making it easy to find and modify.
- **Explicit state transitions** — transitions are visible and traceable in code.
- **Easier to test** — each state can be tested independently by setting the context to that state and verifying behavior.
- **Self-documenting** — the set of ConcreteState classes documents all possible states of the system.

---

## 11. Cons

- **Class explosion** — each state becomes a class, which can be excessive for simple state machines with many states.
- **Tight coupling between states and Context** — states often need a reference back to the Context (to trigger transitions and access shared data), creating bidirectional coupling.
- **Distributed transition logic** — if states drive their own transitions, understanding the full state machine requires reading all State classes.
- **Shared state via Context** — states access shared data through the Context object, which can become a "god object" if not managed carefully.
- **Concurrency risks** — concurrent calls to the Context can cause race conditions in state transitions. Must synchronize state reads/writes.

---

## 12. Tradeoffs

| You Gain | You Lose |
|---|---|
| Clean, state-specific behavior encapsulation | Increased number of classes |
| Easy extensibility for new states | Centralized view of all transitions |
| Testability of individual states | Simple code when state machine is small |
| Clear separation of state-specific logic | Potential Context bloat as shared data grows |

---

## 13. Common Pitfalls

1. **Forgetting to pass Context reference to State** — States that need to trigger transitions need access to the Context. Pass `this` during state construction or via each method call.

2. **Mutable shared data in Context vs. State** — if state-specific data lives in the Context (shared across states), it becomes a dumping ground. Consider moving state-local data into the ConcreteState.

3. **Not handling invalid operations** — calling `dispense()` in `IdleState` (where no money has been inserted) must either throw an appropriate exception or silently ignore — define a clear policy.

4. **Race conditions in multithreaded contexts** — two threads calling `setState()` simultaneously can corrupt the state reference. Use `synchronized` or `AtomicReference<State>`.

5. **Confusing State with Strategy** — State objects hold a reference back to the Context and drive transitions; Strategy objects are stateless algorithms passed from outside. The difference is *who drives transitions*.

6. **Creating a new State object on every transition** — instantiating new State objects on every transition is fine for simple cases, but for high-frequency machines, pre-allocate state singletons (flyweight states) to avoid GC pressure.

---

## 14. Real-World Usage

### Production Scenario: Order Lifecycle State Machine in E-Commerce (500k orders/day)

An e-commerce platform processes 500,000 orders per day. Each order transitions through:
CREATED -> PAYMENT_PENDING -> PAID -> FULFILLING -> SHIPPED -> DELIVERED, with side branches
to CANCELLED (from CREATED, PAYMENT_PENDING, or PAID) and REFUNDED (from DELIVERED).

The original implementation handled all states with a 1,200-line `OrderService` containing
nested `if-else` blocks keyed on `order.getStatus()`. This is an illustrative composite, not a
published case study: adding a state meant auditing every branch, and missed transition guards
were the usual source of incidents. Illegal transitions (SHIPPED -> CREATED) were silently
ignored — no exception, no log, just a no-op that left the database in an inconsistent state.

The State pattern extracted each state into a separate class. Adding PARTIAL_REFUND required
one new state plus an edit to the single existing state that transitions into it — every other
state was untouched. (The transition edge is what forces the edit; see the Open/Closed Q&A in
Section 16 for why "zero changes" is only true for states that cannot reach the new one.)

**Scale numbers:**
- 500,000 orders/day = ~5.8 orders/sec average, ~40 orders/sec at peak
- State object per order: ~64 bytes (singleton flyweight states, not per-order instances)
- Illegal transition detection: < 0.1 ms (guard throws `IllegalStateTransitionException`)
- Adding new state (PARTIAL_REFUND): 1 new state, 1 test file — plus an edit to whichever existing state can transition INTO it (with an enum, that also means adding the constant to the enum declaration)
- Before State pattern: 1,200-line OrderService; After: 8 state classes x ~80 lines each

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> PAYMENT_PENDING : pay()
    PAYMENT_PENDING --> PAID : pay()
    PAID --> FULFILLING : ship()
    FULFILLING --> SHIPPED : ship()
    SHIPPED --> DELIVERED : deliver()

    CREATED --> CANCELLED : cancel()
    PAYMENT_PENDING --> CANCELLED : cancel()
    PAID --> CANCELLED : cancel()
    CANCELLED --> PARTIAL_REFUND : partial refund issued
    DELIVERED --> REFUNDED : refund()

    CANCELLED --> [*]
    PARTIAL_REFUND --> [*]
    REFUNDED --> [*]

    note right of PARTIAL_REFUND
        Added later: 1 new state;
        only CANCELLED changed
    end note
```

Context = `Order` (holds a reference to the current `OrderState`); each state is a class — here, a singleton enum constant — whose `pay()/ship()/cancel()/refund()` either transitions or throws. `CANCELLED` merges the three cancel paths from `CREATED`, `PAYMENT_PENDING`, and `PAID`; `PARTIAL_REFUND` was added as one new state, touching only `CANCELLED` (the one state with an edge into it) and leaving the other seven untouched.

```java
// Java 25 LTS — Order state machine with explicit guard enforcement

public interface OrderState {
    OrderState pay(Order order);
    OrderState ship(Order order);
    OrderState deliver(Order order);
    OrderState cancel(Order order);
    OrderState refund(Order order);
    // NOTE: do NOT declare String name() here. java.lang.Enum.name() is final, so an
    // enum-based implementation cannot override it -- the file would not compile.
    // Enum constants already supply name() for free.
}

// Singleton flyweight state — one instance shared across all orders in this state
public enum OrderStates implements OrderState {

    CREATED {
        @Override public OrderState pay(Order order) {
            order.recordEvent("payment_initiated");
            return PAYMENT_PENDING;
        }
        @Override public OrderState cancel(Order order) {
            order.recordEvent("cancelled_before_payment");
            return CANCELLED;
        }
        // All other transitions are illegal
        @Override public OrderState ship(Order order)    { throw illegal("CREATED", "SHIPPED"); }
        @Override public OrderState deliver(Order order) { throw illegal("CREATED", "DELIVERED"); }
        @Override public OrderState refund(Order order)  { throw illegal("CREATED", "REFUNDED"); }
    },

    PAYMENT_PENDING {
        @Override public OrderState pay(Order order) {
            order.recordEvent("payment_confirmed");
            return PAID;
        }
        @Override public OrderState cancel(Order order) {
            order.recordEvent("cancelled_pending_payment");
            return CANCELLED;
        }
        @Override public OrderState ship(Order order)    { throw illegal("PAYMENT_PENDING", "SHIPPED"); }
        @Override public OrderState deliver(Order order) { throw illegal("PAYMENT_PENDING", "DELIVERED"); }
        @Override public OrderState refund(Order order)  { throw illegal("PAYMENT_PENDING", "REFUNDED"); }
    },

    PAID {
        @Override public OrderState ship(Order order) {
            order.recordEvent("fulfillment_started");
            return FULFILLING;
        }
        @Override public OrderState cancel(Order order) {
            order.recordEvent("cancelled_post_payment");
            order.triggerRefund();   // payment must be reversed
            return CANCELLED;
        }
        @Override public OrderState pay(Order order)     { throw illegal("PAID", "PAYMENT_PENDING"); }
        @Override public OrderState deliver(Order order) { throw illegal("PAID", "DELIVERED"); }
        @Override public OrderState refund(Order order)  { throw illegal("PAID", "REFUNDED"); }
    };

    // Remaining states (FULFILLING, SHIPPED, DELIVERED, CANCELLED, REFUNDED) follow same pattern

    protected static IllegalStateTransitionException illegal(String from, String to) {
        return new IllegalStateTransitionException(
            String.format("Illegal transition: %s -> %s", from, to));
    }
}

// Context — delegates all behavior to current state
@Entity
public class Order {
    @Id private String orderId;
    @Enumerated(EnumType.STRING)
    private OrderStates currentState = OrderStates.CREATED;

    public void pay()     { currentState = (OrderStates) currentState.pay(this); }
    public void ship()    { currentState = (OrderStates) currentState.ship(this); }
    public void deliver() { currentState = (OrderStates) currentState.deliver(this); }
    public void cancel()  { currentState = (OrderStates) currentState.cancel(this); }
    public void refund()  { currentState = (OrderStates) currentState.refund(this); }

    public void recordEvent(String event) { /* audit log */ }
    public void triggerRefund() { /* payment reversal */ }
}
```

### Famous Codebase Usages

- **`java.lang.Thread.State`** enum: `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING`,
  `TERMINATED` — JVM thread scheduling is a state machine; `Thread.getState()` queries current state.
- **`javax.swing.ButtonModel`**: `isArmed()`, `isPressed()`, `isRollover()`, `isSelected()`,
  `isEnabled()` — Swing button behavior depends on which combination of states is active.
- **JPA/Hibernate entity lifecycle**: `Transient -> Managed -> Detached -> Removed`; each state
  has different behavior for `persist()`, `merge()`, `remove()`, `detach()` calls on `EntityManager`.
- **Spring Statemachine** (`org.springframework.statemachine`): explicit `StateMachineConfig<S,E>`
  with guard conditions, actions on entry/exit, and transition event types; used for order workflows,
  approval chains, and IoT device lifecycles. The project is no longer maintained, and its GitHub
  repository was archived on 2026-07-05.
- **Java NIO `SelectionKey`**: `OP_ACCEPT`, `OP_CONNECT`, `OP_READ`, `OP_WRITE` — channel
  readiness state drives which operations the selector dispatches.
- **Camunda / Activiti BPMN engines**: process token state machines map directly to State pattern;
  each BPMN task is a state; transitions are sequence flows with guard expressions.

---

### Anti-Pattern 1: Illegal Transitions Silently Ignored

```java
// BROKEN — transition to an invalid state is a silent no-op.
// Order stays in SHIPPED state; caller believes delivery was recorded.
// Database is now inconsistent: order shows SHIPPED but fulfillment system shows DELIVERED.

public class OrderService {
    public void deliver(Order order) {
        if (!order.getStatus().equals("SHIPPED")) {
            return;  // SILENT NO-OP — no exception, no log, no metric
        }
        order.setStatus("DELIVERED");
    }
}
// Calling deliver() on a CREATED order: silently does nothing.
// No alert fires. Fulfillment team sees DELIVERED; payment team sees CREATED.
```

```java
// FIX — every state implementation throws for invalid transitions.
// The calling service layer catches IllegalStateTransitionException and returns HTTP 409.

public enum OrderStates implements OrderState {
    CREATED {
        @Override
        public OrderState deliver(Order order) {
            // Explicit exception — surfaces immediately in logs, metrics, and caller response
            throw new IllegalStateTransitionException(
                "Cannot deliver order in CREATED state. orderId=" + order.getOrderId());
        }
        // ...
    }
}
// IllegalStateTransitionException is caught by @ControllerAdvice -> HTTP 409 Conflict.
// On-call engineer sees the alert within 30 seconds, not after a silent data inconsistency.
```

---

### Anti-Pattern 2: State as String/Enum Without Encapsulated Behavior (Giant if-else in Context)

```java
// BROKEN — state stored as String; all behavior lives in OrderService as a 1,200-line if-else.
// Adding PARTIAL_REFUND state requires modifying OrderService, touching all existing branches.

public class OrderService {
    public void transition(Order order, String event) {
        if ("CREATED".equals(order.getStatus())) {
            if ("PAY".equals(event)) order.setStatus("PAYMENT_PENDING");
            else if ("CANCEL".equals(event)) order.setStatus("CANCELLED");
            // ...
        } else if ("PAYMENT_PENDING".equals(order.getStatus())) {
            // 200 more lines
        } else if ("PAID".equals(order.getStatus())) {
            // 200 more lines
        }
        // 1,200 lines total — 3 engineers to add 1 new state
    }
}
```

```java
// FIX — state enum delegates behavior; OrderService becomes a 5-line pass-through.
// Adding PARTIAL_REFUND = 1 new enum constant with its own transition methods,
// plus an edit to CANCELLED, the one state with an edge into it.
// Zero changes to CREATED, PAYMENT_PENDING, PAID, etc.

public class OrderService {
    public void pay(Order order)     { order.pay(); }     // delegates to current state
    public void ship(Order order)    { order.ship(); }
    public void deliver(Order order) { order.deliver(); }
    public void cancel(Order order)  { order.cancel(); }
    public void refund(Order order)  { order.refund(); }
}
```

---

### Anti-Pattern 3: State Object Holding Context Reference — Serialization Break

```java
// BROKEN — State holds a reference to Order (Context).
// When Order is serialized (JPA, JSON, session replication), the State also tries to serialize
// its Order reference, creating a circular reference. Jackson throws StackOverflowError.
// JPA entity graph becomes unresolvable.

// (Note the shape: because the state STORES its Context, its methods take no Order
// argument -- so this class cannot implement the parameter-passing OrderState above.)
public class PaidState {
    private final Order order;  // CIRCULAR REFERENCE

    public PaidState(Order order) { this.order = order; }

    public OrderState ship() {
        order.setFulfillmentStarted(true);  // mutates via stored reference
        return new FulfillingState(order);
    }
}
```

```java
// FIX — State is stateless (flyweight singleton); Context is passed as a parameter to each method.
// No circular reference; State objects are safe to use as Spring beans or enum constants.

public enum OrderStates implements OrderState {
    PAID {
        @Override
        public OrderState ship(Order order) {   // Order passed in, not stored
            order.setFulfillmentStarted(true);  // mutates via parameter — no circular ref
            return FULFILLING;                  // returns new state, does not hold Order
        }
        // ...
    }
}
// Order (JPA @Entity) serializes cleanly — no reference to any State object.
// State enum constants are static singletons; 1 instance shared across 500k orders.
```

---

### Performance and Correctness Numbers

| Metric | Value |
|---|---|
| State enum flyweight memory | ~64 bytes per state constant (8 states = ~512 bytes total) |
| Illegal transition detection | < 0.1 ms (local throw, no I/O) |
| Adding new state (PARTIAL_REFUND) | 1 new state + 1 test; only the states that transition to/from it change |
| Before State pattern: OrderService | 1,200 lines, 3 engineers per new state |
| After State pattern: per-state class | ~80 lines each, 1 engineer per new state |

### Migration Story

**Move TO State pattern when:**
- A `switch` or `if-else` on a status field exceeds ~150 lines or spans multiple methods.
- Adding a new state requires modifying 3 or more existing methods/classes.
- Illegal transitions are silently ignored or produce inconsistent data.

**Move AWAY FROM State pattern (to a workflow engine such as Temporal or Camunda) when:**
- Transitions require persistence (persisted state machine with audit trail) and retry on restart.
- Business users need to configure transitions at runtime (BPMN editor) without code changes.
- The state machine spans multiple microservices (sagas) — Temporal, AWS Step Functions,
  or Camunda with a persisted process engine is more appropriate than in-process State objects.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START(["Status field driving<br/>if-else / switch logic"]) --> Q1{"Over ~150 lines, or a new<br/>state touches 3+ methods?"}
    Q1 -->|"No"| KEEP(["Keep the if-else —<br/>pattern not justified yet"])
    Q1 -->|"Yes"| REFACTOR(["Refactor to<br/>State pattern"])
    REFACTOR --> Q2{"Needs persisted audit trail,<br/>runtime-configurable transitions,<br/>or a multi-service saga?"}
    Q2 -->|"No"| INPROC(["In-process State<br/>(enum or class hierarchy)"])
    Q2 -->|"Yes"| FRAMEWORK(["Temporal, Step Functions<br/>or Camunda"])

    class START io
    class Q1,Q2 mathOp
    class KEEP,INPROC train
    class REFACTOR req
    class FRAMEWORK frozen
```

*Same decision the two bullet lists above make explicit: refactor only once the conditional is genuinely unmanageable, then pick in-process State vs. a framework based on persistence, configurability, and cross-service scope.*

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Strategy vs State](../../pattern_comparisons/Strategy_vs_State.md).

| Pattern | Similarity | Key Difference |
|---|---|---|
| **Strategy** | Both use a family of interchangeable classes | Strategy is chosen by the *client* and is usually stateless; State is chosen by the *State/Context* and drives transitions. State objects know about the Context. |
| **Command** | Both encapsulate behavior | Command encapsulates a *request/operation*; State encapsulates *context-dependent behavior* for a full set of operations. |
| **Template Method** | Both define algorithmic steps | Template Method fixes the algorithm structure in a base class; State varies behavior based on runtime state. |
| **Flyweight** | State singletons use Flyweight | When ConcreteState objects are stateless (all data in Context), they can be shared as Flyweights. |

---

## 16. Interview Questions with Answers

**Q: Explain the State pattern.**
**Short:** A Context delegates state-dependent behavior to a current State object and swaps it when the state changes.
A: An object (Context) delegates state-dependent behavior to a current State object. When state changes, the Context swaps to a different State implementation. Classic example: vending machine or TCP connection — behavior for "insert coin" or "send packet" depends entirely on what state the system is in.

**Q: What's the difference between State and Strategy?**
**Short:** Strategy is a stateless algorithm chosen by the client, while State's own object drives the Context's transitions.
A: This is the most common interview question. Strategy: the algorithm is selected by the *client* and is stateless; the Context doesn't change Strategy during operation. State: the *state itself* (or Context) drives transitions; the Context's behavior changes over its lifetime. State objects typically hold a back-reference to the Context; Strategy objects typically don't.

**Q: Where does transition logic live?**
**Short:** Transition logic lives either centralized in the Context's switch/table or distributed across each ConcreteState.
A: Two approaches: (1) Context-driven — Context has a big switch/table that maps (currentState, event) to nextState. Centralized but Context becomes complex. (2) State-driven — each ConcreteState calls `context.setState(new NextState())`. Distributed but co-located. Mention that a transition table (`EnumMap<State, EnumMap<Event, State>>`) or a workflow engine's model (Camunda BPMN, Step Functions ASL) centralizes transitions as data, which is the cleanest approach for complex machines.

**Q: How would you make a State machine thread-safe?**
**Short:** An AtomicReference<State> with compare-and-swap transitions makes a State machine thread-safe.
A: Use `AtomicReference<State>` for the state field and compare-and-swap to transition atomically. Synchronize any shared data in the Context that states access. Be careful about re-entrant calls (a state transition during notification of another transition).

**Q: What is "state explosion" and how do you manage it for a complex FSM?**
**Short:** State explosion is when state-by-event combinations grow unmanageable, fixed with a transition table or a framework.
A: State explosion happens when the number of (state x event) combinations grows large enough that a single Context class — or even one ConcreteState class per state — becomes unmanageable, with logic scattered and transitions hard to verify for completeness. The standard fixes are: a state transition table (a `Map<State, Map<Event, State>>` or similar data structure that's validated for missing/illegal transitions at startup), a workflow engine such as Temporal, Step Functions, or Camunda that declares states and transitions as a model and persists the current state, or a hierarchical state machine (HSM) where substates inherit transitions from a parent state so common edges aren't duplicated. Choose a table or framework once you have more than roughly 5-6 states or any states share significant transition logic.

**Q: Enum-based State vs. class-based State — which would you pick and when?**
**Short:** Enum-based State suits small, fixed, stateless FSMs, while class-based State suits states carrying data or needing extensibility.
A: An enum with abstract methods (`enum State { OPEN { void handle(Context c) {...} }, CLOSED {...} }`) is compact, gives you `valueOf`/`ordinal`/`switch` support for free, and works well when each state is stateless and the set of states is fixed at compile time. Class-based State (one class per `ConcreteState` implementing a `State` interface) is more verbose but allows each state to hold its own fields, be subclassed, be constructed with dependencies (DI-friendly), and supports adding new states without touching an existing enum declaration. Use enum-based State for small, closed, stateless FSMs (e.g., `OrderStatus`); use class-based State when states carry data, need polymorphism, or the set of states must be extensible.

**Q: How do you add a new state without violating the Open/Closed Principle?**
**Short:** Add a new ConcreteState class implementing the existing State interface without modifying the Context or other states.
A: Create a new `ConcreteState` class implementing the existing `State` interface and wire up the transitions that lead into and out of it — the Context, the `State` interface, and existing ConcreteState classes that don't transition to the new state should not need modification. The OCP risk is in *transition* logic: if transitions are centralized in a switch statement in the Context, adding a state means editing that switch (a modification), whereas if each ConcreteState decides its own next state, only the states that can transition to/from the new state need edits. This is the practical tradeoff behind the "who triggers the transition" design choice.

**Q: How do you unit-test a specific state transition in isolation?**
**Short:** Inject the ConcreteState you want to start from directly into the Context, then invoke the action and assert the new state.
A: Construct the Context and directly inject (or set via a package-private setter/constructor) the `ConcreteState` you want to start from, bypassing whatever transitions would normally be required to reach it. Then invoke the action method (e.g., `context.handle(event)`) and assert both the resulting behavior and the Context's new state (`assertThat(context.getState()).isInstanceOf(NextState.class)`). This avoids needing to replay an entire sequence of transitions just to test one edge of the FSM, and keeps each test focused on a single (state, event) -> (state', behavior) tuple.

**Q: Can State objects be shared (singletons) across multiple Context instances?**
**Short:** Yes, stateless ConcreteState classes can be shared singletons, but per-Context data forces one instance per Context.
A: Yes, if the ConcreteState classes are stateless (hold no per-Context fields) — in that case a single shared instance per state (e.g., `private static final State OPEN = new OpenState()`) is safe and avoids allocating a new state object on every transition. If a ConcreteState needs to store data specific to one Context (timestamps, retry counts, accumulated totals), it must be instantiated per-Context and cannot be a shared singleton. Java's enum-based State is a natural fit for the stateless/shared case since enum constants are inherently singletons.

**Q: Does the State pattern guarantee valid transitions, or can a Context end up in an illegal state?**
**Short:** No, the pattern only dispatches to some State object; a transition table must separately enforce which sequences are legal.
A: The pattern itself does not enforce a valid transition graph — it only guarantees that behavior is dispatched to *some* State object; whether `OpenState -> ClosedState -> OpenState` is a legal sequence is up to whatever code calls `setState()`. To get real guarantees, each ConcreteState's transition methods should only ever construct/return the states that are legal successors (encoding the transition table in code), or you validate transitions against an explicit table before calling `setState()`. Without one of these safeguards, a typo or missed case can silently put the Context into a state that violates the FSM's intended graph.

**Q: Where do side effects belong in a State machine, and what breaks if a transition fails halfway?**
**Short:** Put side effects in explicit entry and exit actions, and change the state field only after the effect succeeds, or the two diverge.
A: In explicit `onEntry`/`onExit` hooks on each state rather than scattered through the action methods, so it is obvious what happens on every arrival and departure and no path can skip the cleanup. The failure that matters is a transition that both mutates the state field and performs an external effect — charge a card, then set state to `PAID`. If the effect succeeds and the assignment throws, or the process dies between them, the machine and the outside world disagree permanently, and a retry double-charges. Order the work so the irreversible effect happens last and the state change is the cheap, local, final step, make the effect idempotent with an operation key so a retry is safe, or record an intermediate `PAYMENT_PENDING` state that a reconciliation job can resolve. A state machine gives you no atomicity for free; that is the caller's problem to solve.

**Q: How do you persist a State machine's current state across restarts?**
**Short:** Persist a stable state identifier, never a serialized state object, and keep old identifiers readable when the class is renamed or removed.
A: Store a stable identifier — an enum name or a short code column — and rehydrate by mapping that identifier back to a state instance on load, never by serializing the state object itself, which drags implementation details into your data. The trap arrives at the first refactor: rename `AWAITING_SHIP` to `READY_TO_SHIP` and every in-flight row still carries the old string, so `Enum.valueOf` throws on load and the orders are stuck. Treat persisted state identifiers as a public schema — add new ones freely, keep retired ones parseable and mapped to a terminal or migration state, and write a data migration when you truly must remove one. Storing an ordinal instead of a name is worse still, because reordering the enum silently reinterprets existing rows.

**Q: When is a full State class hierarchy over-engineering compared with a switch on an enum?**
**Short:** When there are only a few states and one behaviour that varies, a switch keeps the whole machine visible in one readable place.
A: When the machine has a handful of states, one or two state-dependent operations, and no plan to grow — then a `switch` over an enum shows the entire behaviour on one screen, while the class hierarchy spreads it over a file per state and forces a reader to open all of them to answer "what happens on cancel". The crossover is roughly when states carry their own data or when the number of operations grows, because a switch must then be duplicated in every method and the compiler stops helping you keep them in sync; an exhaustive `switch` over an enum with no default does at least fail compilation when a state is added, which is the main reason to keep it. Unwinding in the other direction is the expensive one: once callers hold `State` references and states drive their own transitions, collapsing back to a switch means finding every transition scattered across the concrete states. Start with the enum switch and promote to classes when a state needs its own fields.

**Q: What do you do when several states share most of their behaviour but differ in one transition?**
**Short:** Use a hierarchical state machine, where a superstate holds the shared handling and substates override only the transition that differs.
A: Model it as a hierarchical state machine: a superstate implements the common handling, substates inherit it and override only what differs, and an event unhandled by a substate bubbles up to its parent. This is what UML statecharts add over a flat finite-state machine, and it is the real answer to state explosion, because a global event like `cancel` or `disconnect` is handled once on the superstate instead of copied into fifteen leaf states. In plain Java it is an abstract base state class with default implementations plus concrete subclasses, which is Template Method living inside State. Reach for it as soon as you notice yourself copying the same handler into several states, and reach for a statechart library or an explicit transition table once you also need orthogonal regions or history states.

**Q: When does a state machine belong in a workflow engine rather than in State classes?**
**Short:** Once transitions must survive restarts, wait days for a human, or be visible to non-engineers, durable workflow tooling beats in-memory State objects.
A: Once the machine is long-running and durable rather than in-memory and short-lived. State classes hold the current state in a field, so anything that must survive a deploy, wait days for a human approval, retry with backoff, fire timers, or produce an audit trail of every transition ends up with you reimplementing a workflow engine badly around them. The signals are timers and deadlines as first-class events, compensation across multiple services, and business people asking to see or change the flow. Keep State for machines whose whole lifecycle fits inside one process and one request — a TCP connection, a media player, a document editor — and move to a durable workflow or saga orchestrator, with the state persisted per instance, when the lifecycle is measured in days.

---

## Cross-Perspective: HLD Connections

**HLD View — Where State Appears in Distributed Systems**

- **Circuit breaker** — The most famous HLD State pattern application: CLOSED (passing through) → OPEN (failing fast) → HALF-OPEN (probing). Each state handles service calls differently. Resilience4j implements this as a State machine (its `CircuitBreaker.State` adds DISABLED, FORCED_OPEN, and METRICS_ONLY alongside the three core states).
- **Order lifecycle management** — Distributed order management systems track order state (PENDING → CONFIRMED → SHIPPED → DELIVERED → RETURNED). Each state allows different transitions and different API operations, preventing invalid state jumps like shipping an unconfirmed order.
- **Connection state machines** — TCP connections, WebSocket sessions, and database connections each have state machines. The protocol behavior is entirely determined by the current state — exactly the State pattern motivation.
- **Workflow engines** — Temporal, Apache Airflow, and AWS Step Functions execute workflow definitions as state machines. Each step is a state; transitions are triggered by task completion, timeout, or failure events.

**Worked in LLD problems:** [Payment Processor](../../system_design_problems/PaymentProcessor.md) uses the enum-with-transition-table variant, the right size when states carry no behavior of their own. [Principles Beyond SOLID](../../design_principles/PrinciplesBeyondSolid.md) shows the type-level cousin: a sealed hierarchy where each state holds only the fields that exist in it, so an illegal state cannot be built.

---

## 17. Best Practices

1. **Define a do-nothing base class** — create an abstract `AbstractState` with default no-op implementations of all operations. Concrete states only override the operations they care about, avoiding boilerplate.

2. **Pre-allocate states as singletons** — if states are stateless (all data in Context), store them as static final singletons to avoid object creation overhead on every transition.

3. **Use an enum for simple state machines** — Java enums with abstract methods are a compact alternative to full class hierarchies for simple machines.

4. **Log all state transitions** — invaluable for debugging. Log `previousState → event → newState` on every transition.

5. **Validate transitions** — explicitly reject illegal transitions (e.g., `dispense()` in `IdleState`) rather than silently ignoring them. Throw `IllegalStateException` with a descriptive message.

6. **Consider a workflow engine (Temporal, Camunda, Flowable) for complex workflows** — hand-rolled State pattern is fine for simple machines, but real workflow engines with persistence, history, and parallel states deserve a framework.

7. **Document the state diagram** — draw a finite state machine diagram and keep it in sync with the code. It's the most important documentation for a state-based system.

8. **Keep Context lean** — the Context should contain only shared data and the current state reference. Avoid putting logic in the Context that belongs in a State.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| Java `enum` with per-constant method bodies | A closed set of states, exhaustive by construction, with zero dependencies and no allocation per transition | The default for any FSM that fits in one JVM and one class |
| `EnumMap` / `EnumSet` transition tables | The transition function as data rather than code — `EnumMap<State, EnumMap<Event, State>>` | The transition table is large enough that reading it matters more than inlining it |
| Sealed interfaces + pattern matching for `switch` (Java 21+) | States that carry different data, with the compiler enforcing exhaustiveness | States are not uniform — each one holds its own payload |
| Spring Statemachine (no longer maintained, repository archived 2026-07-05) | Declarative states, transitions, guards, actions, hierarchical and parallel regions, plus persistence of the current state | Existing code only; a new FSM uses an `enum` or sealed interfaces in-process, or Temporal, Step Functions, or Camunda/Flowable when the state must be durable |
| Apache Pekko (or Akka) FSM | Per-actor state with mailbox-serialized transitions, so no locking is needed | Highly concurrent FSMs, one instance per entity |
| Temporal | Durable execution: the workflow's state survives process restarts and is replayed deterministically from history | State must outlive the process — multi-day approvals, sagas |
| AWS Step Functions | A managed state machine defined in JSON/ASL, with per-transition visibility and retries | Orchestration across services, where the operator view matters as much as the code |
| Camunda / Flowable (BPMN) | A workflow engine with a modelled process, human tasks, and timers | The state machine belongs to business analysts, not only engineers |

The scaling decision is durability, not complexity. An in-memory enum FSM is right up to the moment a transition must survive a crash or be visible to an operator; at that point you are choosing between persisting the state yourself and adopting Temporal, Step Functions, or a BPMN engine that persists it for you. Whichever you pick, **make illegal transitions throw** rather than silently ignore — a state machine that quietly does nothing on an unexpected event is undebuggable.
