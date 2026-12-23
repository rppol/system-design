# LLD System Design Problems

Canonical low-level design interview problems. Each problem exercises pattern identification, state machine design, and the ability to deliver a class design in 30 minutes under pressure.

---

## 1. Concept Overview

LLD interview problems test five distinct skills:

1. **Pattern identification** — recognizing that a Vending Machine is a State pattern problem, not just a class with a big switch statement
2. **Class responsibility assignment** — deciding which class owns which method (SRP in practice)
3. **State machine design** — modeling the lifecycle of an entity (spot status, elevator direction, order state)
4. **Concurrency handling** — reasoning about race conditions (two users booking the same seat)
5. **Communication under pressure** — delivering a coherent design in 30 minutes with a live audience

Patterns below are the ones the companion `<Name>.java` **actually implements**, not the ones the
problem is often described with. Where a "Factory" appears it is a **Simple Factory** (a static
method switching on an enum), which is not a GoF pattern — say so rather than calling it Factory
Method. The concurrency column describes the reference implementation, not the production system.

| Problem | File | Primary Patterns | Has State Machine | Concurrency in the reference code |
|---------|------|-----------------|-------------------|-------------|
| Parking Lot | [ParkingLot.md](ParkingLot.md) | Singleton (lot), Strategy (pricing), Observer (display boards), Simple Factory (vehicle type) | No — a spot is just occupied or free | `synchronized getInstance()` only |
| Elevator System | [ElevatorSystem.md](ElevatorSystem.md) | State (STOPPED/MOVING/MAINTENANCE), Strategy (FCFS/SCAN dispatch), Observer (arrival notifications) | Yes | None — single-threaded simulation |
| Library Management | [LibraryManagement.md](LibraryManagement.md) | Builder (`Book.Builder`), Iterator (`BookCatalog implements Iterable`), Observer (notifications) | No | None |
| Chess Game | [ChessGame.md](ChessGame.md) | Command (move + undo stack), Observer (game events), Singleton (board) | Yes (turn + game-over) | None |
| Vending Machine | [VendingMachine.md](VendingMachine.md) | State (IDLE/HAS_MONEY/PRODUCT_SELECTED/DISPENSING/OUT_OF_STOCK), state objects reused per machine | Yes (primary) | None |
| ATM | [ATM.md](ATM.md) | State (IDLE/CARD_INSERTED/PIN_VERIFIED/TRANSACTION/OUT_OF_CASH), Command (transaction + rollback log), Facade | Yes | None |
| Online Booking System | [OnlineBookingSystem.md](OnlineBookingSystem.md) | Builder (`Movie`, `Show`), Strategy (5 pricing rules), Observer (email/SMS/loyalty) | Yes (seat status) | `synchronized` booking — single-JVM only |
| Ride Sharing | [RideSharing.md](RideSharing.md) | Strategy (fare), Observer (ride status), Simple Factory (vehicle tier), enum transition table (ride lifecycle) | Yes | None |
| LRU Cache | [LRUCache.md](LRUCache.md) | Decorator (thread-safe wrapper), Observer (eviction listener) | No | Yes — `ReentrantLock` decorator |
| Rate Limiter | [RateLimiter.md](RateLimiter.md) | Strategy (4 algorithms), Simple Factory (algorithm selection) | No | Yes — `ConcurrentHashMap` + per-client monitor |
| Tic-Tac-Toe | [TicTacToe.md](TicTacToe.md) | Strategy (AI move selection), enum `GameState` gating | Yes | None |
| Splitwise | [Splitwise.md](Splitwise.md) | Strategy (split type), Simple Factory (split-strategy selection) | No | None |
| Key-Value Store | [KeyValueStore.md](KeyValueStore.md) | Unit of Work (transaction write layers), stack of layers for nested transactions, optimistic version check | No | Yes, `ReentrantReadWriteLock` on the committed map; first-committer-wins at commit |
| Pub-Sub / Message Queue | [PubSub.md](PubSub.md) | Strategy (partitioner), Mediator (consumer group assignment), pull-based Observer | No | Yes, a monitor per partition log and per consumer group |
| In-Memory File System | [FileSystem.md](FileSystem.md) | Composite (sealed `FsNode`), Iterator (stack-based `find`) | No | Yes, one `ReentrantReadWriteLock` over the tree |
| Meeting Scheduler | [MeetingScheduler.md](MeetingScheduler.md) | Strategy (room selection), Observer (invites and cancellations) | No | `synchronized` book and cancel across room and attendee calendars |
| Payment Processor | [PaymentProcessor.md](PaymentProcessor.md) | State (enum transition table), Strategy (payment method), Command (refunds), Observer, Adapter (gateway) | Yes (payment lifecycle) | Yes, per-account `ReentrantLock` taken in account-id order; `ConcurrentHashMap` idempotency claims |
| Cache Manager | [CacheManager.md](CacheManager.md) | Strategy (eviction policy), enum Factory (policy per segment), Builder (config), Observer (removal listener), Registry/Facade | No | Yes, lock striping (one `ReentrantLock` per segment); listeners run after the lock is released |
| URL Shortener | [UrlShortener.md](UrlShortener.md) | Strategy (code generator), Decorator (caching repository), Chain of Responsibility (validation rules), Observer (redirects) | No | Yes, atomic `saveIfAbsent` plus `AtomicLong` id-block allocation |
| Car Rental | [CarRental.md](CarRental.md) | Decorator (price components), Builder (pricing pipeline order), State (reservation lifecycle) | Yes (reservation) | Yes, `synchronized` check-and-insert on each vehicle's calendar |
| Online Auction | [OnlineAuction.md](OnlineAuction.md) | Strategy (increments, end policy, clock), State (auction lifecycle), Observer, Facade | Yes (auction) | Yes, one `ReentrantLock` per auction around the whole bid path |
| Connect Four | [ConnectFour.md](ConnectFour.md) | Strategy (move source), enum game state, lightweight Command (undo stack), Observer | Yes (game state) | `synchronized` moves with a move-number token |
| Feed Generator | [FeedGenerator.md](FeedGenerator.md) | Strategy (ranking), Decorator (affinity boost), filter chain, Facade | No | Yes, per-user inbox monitors and concurrent maps; readers copy before ranking |
| Online Stock Brokerage | [OnlineStockBrokerage.md](OnlineStockBrokerage.md) | State (order status guards), Adapter (venue), Observer (execution reports), Facade | Yes (order) | Yes, one `ReentrantLock` per account; dedup on execution id |
| Logging Framework | [LoggingFramework.md](LoggingFramework.md) | Chain of Responsibility (parent-logger chain), Strategy (formatters), Decorator (`AsyncAppender`) | No | Yes, `synchronized` appenders; `AsyncAppender` feeds one worker thread through a bounded `ArrayBlockingQueue` |
| Notification Service | [NotificationService.md](NotificationService.md) | Builder (`Notification`), Strategy (channels), Simple Factory (`ChannelFactory`), filter chain (preferences, quiet hours), Decorator (`RetryingChannel`) | No | Yes, `ConcurrentHashMap` state, a per-bucket `synchronized` throttle, one fixed thread pool per channel |
| Task Scheduler | [TaskScheduler.md](TaskScheduler.md) | Command (`ScheduledTask`), Producer-Consumer (scheduler thread to `WorkerPool`) | Yes (task status) | Yes, one `ReentrantLock` and `Condition` around the delay queue; a fixed worker pool |
| Snake and Ladder | [SnakeAndLadder.md](SnakeAndLadder.md) | Strategy (`DiceStrategy`, `WinRule`), Observer (`GameObserver`), Factory (`BoardFactory`) | No | None |
| Food Delivery | [FoodDelivery.md](FoodDelivery.md) | State (`OrderStatus` transition table), Strategy (delivery fee, partner assignment), Decorator (`PriceCalculator` chain), Observer | Yes (order) | None |
| Order Matching Engine | [OrderMatchingEngine.md](OrderMatchingEngine.md) | State (`OrderStatus` enum), `TimeInForce` enum (IOC, FOK) selecting the fill rule | Yes (order) | None, single-threaded by design; `AtomicLong` only for sequence ids |

---

## 2. Intuition

LLD interview problems are the bridge between abstract design patterns and real software engineering judgment. They test whether you can take a verbal description of a system and produce a class diagram, state machine, and key code snippets in 30 minutes — the same skill needed in engineering design reviews. The interviewer is not looking for a perfect solution; they are looking for structured thinking, awareness of tradeoffs, and the vocabulary to communicate the design.

---

## 3. The 30-Minute LLD Interview Framework

Use this structure in every LLD interview. Interviewers notice when candidates jump to code immediately — it signals junior-level thinking.

```
Minutes 0–5: Requirements Clarification
  - What are the core use cases? (not everything, just the primary flow)
  - What are the scale constraints? (single machine vs distributed?)
  - What are the concurrency requirements? (one user vs many simultaneous?)
  - What does "complete" mean for this problem?
  - Sample question: "Is this a single-machine simulation or a
    distributed system?" Changes the answer significantly.

Minutes 5–10: Entity Identification
  - Nouns in the problem description -> candidate classes
  - Verbs -> candidate methods or responsibilities
  - Relationships -> has-a (composition) or is-a (inheritance)?
  - Example: "Parking Lot has Floors, Floors have Spots, Spots
    have status, Tickets have entry/exit time and cost"

Minutes 10–20: Class Design + State Machine
  - Draw the class diagram (simplified ASCII)
  - Identify the state machine if present (parking spot states, elevator states)
  - Assign responsibilities: which class owns which methods?
  - Pick the GoF pattern that fits the key abstraction
  - Speak aloud: "I'm choosing State pattern here because the behavior
    changes dramatically depending on the current state"

Minutes 20–25: Key Code + Walkthrough
  - Write the most important class or interface in Java
  - Walk through one complete use case end-to-end
  - Show error handling for at least one unhappy path

Minutes 25–30: Handle "Add a Feature" extension
  - Show how the design accommodates a new feature without major rework
  - This tests OCP compliance
  - Example: "Add a disabled parking spot tier"
    -> If design uses SpotType enum + Strategy, this is trivial
    -> If design uses if-else chains, this requires surgery
```

---

## 3b. The 90-Minute Machine-Coding Round

The framework above is for a **design discussion**: you talk, you draw, the artifact is a diagram and
an argument. The machine-coding round is a different exam with a different artifact, and in the
Indian market it is the round that eliminates most candidates. You are given a problem statement and
**90 to 120 minutes alone with an IDE**, and you hand back a *working, demonstrable* console
application. Then 20–30 minutes of code review with the interviewer, who will ask you to add a
requirement live.

Do not walk into it with the 30-minute habits. Thirty minutes of whiteboard reasoning is 30 minutes
you did not spend making something run, and an elegant unfinished design scores below an average
finished one — "code should be working and demonstrable" is the first line on every published rubric.

### The clock

| Minutes | Do | Do not |
|---------|----|--------|
| 0–10 | Re-read the statement. Write the requirements down as a checklist in a comment or README, including the ones you are choosing to skip. Decide the one or two assumptions you will state aloud later | Start typing classes |
| 10–25 | Enums, interfaces and entity signatures only — no bodies. This is where the design happens, and it is the last cheap moment to change it | Implement anything |
| 25–70 | Core implementation, one use case at a time, keeping it compiling. Finish the primary flow before starting the second | Chase a pattern you have not needed yet |
| 70–80 | `main()` that drives a scripted end-to-end demo and prints readable output | Build a menu-driven interactive loop |
| 80–90 | Input validation and the unhappy paths on the checklist; a short README naming your assumptions and known gaps | Refactor for beauty |

The single most common failure is arriving at minute 85 with a beautiful class hierarchy and no
`main`. Reverse the risk: get a trivial end-to-end path running by minute 40 — one vehicle parks and
exits, one player takes one turn — and grow it. A running program you keep extending is always
demonstrable; a program you assemble at the end is demonstrable only if you finish.

### What is actually graded

| Axis | What a pass looks like | What a fail looks like |
|------|------------------------|------------------------|
| **Working code** | `main()` runs, prints a sensible trace of the primary flow, exits cleanly | Compiles but does nothing; or a menu loop the interviewer has to drive by hand to see anything |
| **Clean OO decomposition** | Behavior sits on the object that owns the data; interfaces where variation is real | One `Manager`/`Service` class holding every rule, with anaemic data classes around it |
| **Extensibility** | Adding the live requirement is a new class plus one line of registration | Adding it means editing an `if`/`switch` in three files |
| **Input validation / edge cases** | Invalid input rejected with a clear reason; the empty, full and duplicate cases are handled | Happy path only; an `ArrayIndexOutOfBoundsException` when the lot is full |

### The live extension test

The review always ends with "now add X". This is the round's real signal: the interviewer is checking
whether your extension points were designed or accidental. The exercises in this section give you the
usual shapes — add a spot tier or a pricing rule (Strategy), add a payment method (Strategy +
Factory), add a new piece with different movement (polymorphism over a `switch`), add a notification
channel (Observer), add a rate-limiting algorithm (Strategy). Practise saying, before you start
typing, *where* the change lands and *what stays untouched*. If the honest answer is "three
`if`-chains", say so — naming your own design's weakness scores better than discovering it live.

### House rules

Unless the statement says otherwise, assume all of these — they are conventions, not gaps, and stating
them costs one sentence:

- **In-memory only.** `HashMap`/`List` as the store. No database, no JDBC, no file persistence.
- **No framework.** No Spring, no dependency-injection container. Wire dependencies in `main` with
  constructors; that IS the dependency injection you are being graded on.
- **No UI.** Console output. A UI is explicitly not required and is a time sink.
- **No external libraries** beyond the JDK unless permitted; a test dependency is usually fine.
- **One runnable entry point.** `public static void main` driving a scripted scenario.

### What to cut when the clock beats you

Cut in this order, and say which cuts you made:

1. **Persistence** — always the first to go; an in-memory map is expected anyway.
2. **UI / interactive menu** — replace with a hard-coded scenario in `main`.
3. **Thread safety** — drop to single-threaded and *name it*: "`ParkingLotSystem.parkVehicle` has a
   check-then-act race between `findAvailableSpot` and `occupy`; single-threaded here, and the fix is
   a lock per floor or a CAS on spot status." A named, unimplemented concurrency concern scores; a
   silent one does not.
4. **Secondary features** — the third and fourth requirement on your checklist.

Never cut: the primary flow, `main()`, or input validation. Those are the three axes.

### Worked pass/fail — Parking Lot at minute 90

Same problem, two submissions:

| | Fails | Passes |
|---|---|---|
| Entry point | No `main`; three JUnit tests, one red | `main` parks a car and a truck, rejects a motorcycle when small spots are full, exits a vehicle and prints the fee |
| Pricing | `if (type == COMPACT) fee = 2 * hours; else if …` inside `ParkingLotSystem` | `PricingStrategy` interface, `HourlyPricing` injected in `main` |
| Spot lookup | Linear scan of every spot in the lot | `Map<ParkingSpotType, List<ParkingSpot>>` per floor |
| Full lot | Returns `null`, caller NPEs | Returns an explicit result the caller prints as "no spot available" |
| "Now add weekend pricing" | Edit the `if`-chain, recompile, hope | New `WeekendPricing` class, one line in `main` |
| Class count | 1 class of 400 lines | 9 classes, longest 60 lines |

Both candidates understood the problem. Only one has something to review.

---

## 4. Pattern Selection by Problem Type

| If the problem has... | Reach for... |
|-----------------------|-------------|
| Multiple status transitions (spot, elevator, order) | State pattern |
| Multiple pricing or algorithm variants | Strategy pattern |
| Complex object construction (borrowing record, booking) | Builder pattern |
| Notification on events (overdue books, booking confirmation) | Observer pattern |
| Operations that should be undoable (chess moves) | Command pattern |
| Creating different types of a thing (spot types, ticket types) | Simple Factory (a static method switching on an enum); Factory Method only when a subclass picks the product |
| Recursive tree of identical-interface components | Composite pattern |
| Skeleton process with variable steps (transaction flow) | Template Method |

---

## 5. Concurrency Handling Guide

Problems with concurrency requirements need explicit treatment. The interviewer will always ask "what happens if two users do X simultaneously?"

| Problem | Concurrency Issue | Solution |
|---------|-------------------|---------|
| Parking Lot | Two cars arrive simultaneously for the last available spot | `AtomicReference<SpotStatus>.compareAndSet(AVAILABLE, OCCUPIED)` on single machine; optimistic locking (`version` column) in DB |
| Elevator System | Multiple floor buttons pressed simultaneously | `BlockingQueue` for floor requests; single elevator controller thread processes them sequentially |
| Online Booking System | Two users book the same seat at the same time | Optimistic locking (`WHERE version=? AND status='AVAILABLE'`) or `SELECT FOR UPDATE` pessimistic lock |

**The atomic check-then-act pattern:**

```mermaid
sequenceDiagram
    participant A as Thread A
    participant B as Thread B
    participant S as Spot

    Note over A,B: BROKEN — check and reserve are two separate operations
    A->>S: check availability
    S-->>A: AVAILABLE
    B->>S: check availability
    S-->>B: AVAILABLE
    A->>S: reserve()
    S-->>A: success
    B->>S: reserve()
    S-->>B: success (DOUBLE BOOKING)
```

Both threads read `AVAILABLE` before either one writes, so both reservations "succeed" — the classic check-then-act race.

```mermaid
sequenceDiagram
    participant A as Thread A
    participant B as Thread B
    participant S as Spot

    Note over A,B: FIXED — a single atomic compareAndSet operation
    A->>S: compareAndSet(AVAILABLE, RESERVED)
    S-->>A: success
    B->>S: compareAndSet(AVAILABLE, RESERVED)
    S-->>B: fails (already RESERVED)
    B->>B: returns "no availability" to the user
```

Collapsing check-and-reserve into one `compareAndSet` call makes Thread B observe the already-updated state and fail cleanly instead of double-booking.

---

## 6. Common Interview Mistakes

**Starting to code before clarifying requirements** — you code the wrong problem. Interviewers let you code for 20 minutes and then reveal that the problem requires concurrency, which invalidates your single-threaded design. The fix: ask about scale and concurrency in the first 5 minutes.

**Designing for infinite scale when the problem says single machine** — adding distributed locking, Kafka, and microservices to a Parking Lot simulation that is explicitly a single-machine design. Over-engineering signals poor judgment more than a simple design does.

**Using inheritance when composition fits better** — `PremiumSpot extends Spot` instead of `Spot` with a `SpotType` enum + `PricingStrategy`. Inheritance breaks if you add a new dimension (spot size AND spot tier — you can't inherit from two base classes). Composition handles both dimensions independently.

**Forgetting to handle the unhappy path** — what if the card is invalid? What if the book is already checked out? What if the parking lot is full? Interviewers always probe the error cases. Show that your design has a clear error path for at least one failure mode.

**Not naming the design pattern** — interviewers want to hear the vocabulary. "I'm using the State pattern here because the elevator's behavior changes significantly depending on whether it's idle, moving up, or opening doors." Without naming it, the interviewer doesn't know if you recognized the pattern or stumbled into a similar structure accidentally.

**Putting all state logic in a giant switch statement** — this is the code smell that the State pattern exists to fix. A switch with 6 states and 5 operations is 30 branches. Adding a new state adds 5 branches. With State pattern: adding a new state means adding a new class.

---

## 7. State Machine Quick Reference

Seven state machines are drawn below. Recognizing the states and transitions early is the key to choosing the right pattern. Two of these are the *design* machines an interviewer expects, one step ahead of the reference code: the parking-spot machine includes `RESERVED`, which only exists once you add the reservations follow-up (`ParkingLot.java` tracks a spot as simply occupied or free), and the seat machine's timed `RESERVED` hold is the lock-with-TTL design, not the `synchronized` block the demo ships.

**Parking Spot:**
```mermaid
stateDiagram-v2
    [*] --> AVAILABLE

    AVAILABLE --> OCCUPIED : car parks
    OCCUPIED --> AVAILABLE : car leaves
    AVAILABLE --> RESERVED : online reservation
    RESERVED --> OCCUPIED : reserved car arrives
    RESERVED --> AVAILABLE : reservation expires
```

Every transition is reversible — there is no dead-end state — which is why the interview's real question is atomicity (Section 5's compareAndSet pattern), not the shape of this machine.

**Elevator:**
```mermaid
stateDiagram-v2
    [*] --> IDLE

    IDLE --> MOVING_UP : floor requested above current floor
    IDLE --> MOVING_DOWN : floor requested below current floor
    MOVING_UP --> DOOR_OPEN : reached target floor
    MOVING_DOWN --> DOOR_OPEN : reached target floor
    DOOR_OPEN --> IDLE : door closes, no pending requests
    DOOR_OPEN --> MOVING_UP : door closes, pending request above
    DOOR_OPEN --> MOVING_DOWN : door closes, pending request below
```

`DOOR_OPEN` is the decision point: it fans back out to `IDLE` or either direction depending on what's still queued — exactly the seam SCAN/LOOK scheduling plugs into (see the Q&A below). This is the *direction-carrying* model. `ElevatorSystem.java` factors the same machine differently — three states (`STOPPED`, `MOVING`, `MAINTENANCE`) plus a separate `Direction` enum on the car — which keeps the state classes small and lets `MAINTENANCE` be a real out-of-service state. Both are defensible; pick one and be consistent about where direction lives.

**Vending Machine:**
```mermaid
stateDiagram-v2
    [*] --> IDLE
    state "Money in the machine" as Held {
        HAS_MONEY
        PRODUCT_SELECTED
        OUT_OF_STOCK
    }

    IDLE --> HAS_MONEY : coin inserted
    HAS_MONEY --> HAS_MONEY : more coins
    HAS_MONEY --> PRODUCT_SELECTED : in stock, enough funds
    HAS_MONEY --> OUT_OF_STOCK : selected item has no stock
    Held --> IDLE : refund
    PRODUCT_SELECTED --> DISPENSING : dispense
    DISPENSING --> IDLE : item dispensed, change returned
```

`OUT_OF_STOCK` is entered only when the selected item has no stock, and `refund()` is the only way out. `VendingMachine.java` has no restock entry point, which [VendingMachine.md](VendingMachine.md) names as its main gap.

**ATM:**
```mermaid
stateDiagram-v2
    [*] --> IDLE

    IDLE --> CARD_INSERTED : card inserted
    CARD_INSERTED --> PIN_VERIFIED : correct PIN entered
    CARD_INSERTED --> IDLE : wrong PIN 3 times, card ejected
    PIN_VERIFIED --> TRANSACTION : amount entered
    TRANSACTION --> IDLE : transaction complete or cancelled
```

`TRANSACTION` always drains back to `IDLE`, which is exactly the state the Q&A below flags as the recovery hazard if power fails before that transition completes.

**Booking System (Seat):**
```mermaid
stateDiagram-v2
    [*] --> AVAILABLE

    AVAILABLE --> RESERVED : user selects seat, 10-min hold
    RESERVED --> BOOKED : user completes payment
    RESERVED --> AVAILABLE : payment timeout, reservation expires
    BOOKED --> CANCELLED : user cancels, refund issued
    CANCELLED --> AVAILABLE : seat re-listed
```

`RESERVED` is the only state with two exits (payment vs. timeout) — the same compareAndSet-style atomicity from Section 5 decides which one wins when two users race for it.

**Ride (Ride Sharing):**
```mermaid
stateDiagram-v2
    [*] --> REQUESTED

    REQUESTED --> ACCEPTED : driver matched and accepts
    REQUESTED --> CANCELLED : rider cancels before a match is found
    ACCEPTED --> DRIVER_ARRIVED : driver reaches the pickup location
    ACCEPTED --> CANCELLED : rider or driver cancels before pickup
    DRIVER_ARRIVED --> IN_PROGRESS : rider boards, trip starts
    IN_PROGRESS --> COMPLETED : trip ends, fare calculated via FareStrategy

    COMPLETED --> [*]
    CANCELLED --> [*]
```

`COMPLETED` and `CANCELLED` are the only absorbing states — every legal path either finishes a trip or cancels one, and `Ride.requestTransition()` rejects any edge not drawn here.

**Tic-Tac-Toe (Game):**
```mermaid
stateDiagram-v2
    [*] --> IN_PROGRESS

    IN_PROGRESS --> IN_PROGRESS : valid move, no win yet
    IN_PROGRESS --> X_WINS : X completes a row, column, or diagonal
    IN_PROGRESS --> O_WINS : O completes a row, column, or diagonal
    IN_PROGRESS --> DRAW : board full, no winner

    X_WINS --> [*]
    O_WINS --> [*]
    DRAW --> [*]
```

`IN_PROGRESS` is the only re-entrant state — every game is a run of self-loops that ends the instant one of the three terminal states is reached.

---

## 8. Cross-References

| Pattern | See Also |
|---------|---------|
| State (Vending Machine, ATM, Elevator, Ride Sharing, Tic-Tac-Toe, Payment Processor, Car Rental, Online Auction, Online Stock Brokerage) | [State](../behavioral/state/state.md) |
| Command (Chess undo, Task Scheduler) | [Command](../behavioral/command/command.md) |
| Observer (Library overdue, Booking confirmation, Ride Sharing status, LRU Cache eviction) | [Observer](../behavioral/observer/observer.md) |
| Factory (Spot types, ticket types, vehicle types, split strategies) | [Factory Method](../creational/factory_method/factory_method.md) |
| Concurrency (Parking Lot, Elevator, Booking, Rate Limiter, LRU Cache, Cache Manager, Payment Processor, Online Auction, Task Scheduler) | [Concurrency Patterns](../concurrency_patterns/concurrency_patterns.md) |
| Strategy (pricing, search, payment, fare calculation, rate-limiting algorithms, expense splits) | [Strategy](../behavioral/strategy/strategy.md) |
| Decorator (LRU Cache thread-safe wrapper, Car Rental pricing, URL Shortener caching repository) | [Decorator](../structural/decorator/decorator.md) |

---

## 9. Key Class Relationships — Class Diagrams

### Parking Lot

```mermaid
classDiagram
    direction LR

    class ParkingLotSystem {
        <<Singleton>>
        -floors List
        -activeTickets Map
        -pricingStrategy
        +parkVehicle()
        +exitVehicle()
    }
    class ParkingFloor {
        -spotsByType
        -observers
    }
    class ParkingSpot {
        <<abstract>>
    }
    class SpotClasses["Spot classes"] {
        <<3 classes>>
        SmallSpot
        MediumSpot
        LargeSpot
    }
    class ParkingSpotType {
        <<enumeration>>
        SMALL
        MEDIUM
        LARGE
    }
    class Vehicle {
        <<abstract>>
        +requiredSpotType()
    }
    class VehicleClasses["Vehicle classes"] {
        <<3 classes>>
        Motorcycle
        Car
        Truck
    }
    class VehicleFactory {
        <<Factory>>
        +create(type, plate)
    }
    class PricingStrategy {
        <<interface>>
        +calculateFee(duration, spotType)
    }
    class PricingClasses["Pricing classes"] {
        <<3 classes>>
        HourlyPricing
        DailyPricing
        WeekendPricing
    }
    class ParkingSpotObserver {
        <<interface>>
        +onAvailability()
    }
    class DisplayBoard
    class ParkingTicket {
        -vehicle
        -spot
        -entryTime
        -status
    }

    ParkingLotSystem "1" o-- "*" ParkingFloor : aggregates
    ParkingLotSystem "1" --> "*" ParkingTicket : activeTickets
    ParkingLotSystem --> PricingStrategy : uses
    ParkingFloor "1" *-- "*" ParkingSpot : spotsByType
    ParkingFloor "1" o-- "*" ParkingSpotObserver : observers
    ParkingSpot <|-- SpotClasses : extend
    ParkingSpot --> ParkingSpotType
    Vehicle <|-- VehicleClasses : extend
    Vehicle --> ParkingSpotType : requiredSpotType()
    VehicleFactory ..> Vehicle : creates
    PricingStrategy <|.. PricingClasses : implement
    ParkingSpotObserver <|.. DisplayBoard
    ParkingTicket --> Vehicle
    ParkingTicket --> ParkingSpot
```

This is a compression of the full diagram in [ParkingLot.md](ParkingLot.md), not a second design — same class names, same enum values, same five patterns. `ParkingLotSystem` is the only class with real behavior; everything below it is structure, which is what makes adding a `ParkingSpotType` value or a fourth `PricingStrategy` an additive change instead of a rewrite (see the "add a feature" Q&A below). Note where each pattern earns its place: Singleton on the lot, Strategy on pricing, Factory on vehicle creation, Observer between a floor and its display boards, and the `ParkingSpot` hierarchy that lets a vehicle ask for the spot type it needs rather than the lot mapping it.

### Vending Machine (State Pattern)

```mermaid
classDiagram
    class VendingMachine {
        -currentState: VendingMachineState
        -inventory: Inventory
        -balance: double
    }
    class VendingMachineState {
        <<interface>>
        +insertCoin(amount)
        +selectProduct(code)
        +dispense()
        +refund()
    }
    class IdleState
    class HasMoneyState
    class ProductSelectedState
    class DispensingState
    class OutOfStockState

    VendingMachine --> VendingMachineState : currentState
    VendingMachineState <|.. IdleState
    VendingMachineState <|.. HasMoneyState
    VendingMachineState <|.. ProductSelectedState
    VendingMachineState <|.. DispensingState
    VendingMachineState <|.. OutOfStockState
```

`VendingMachine` never branches on state itself — it just forwards to whichever `VendingMachineState` it currently holds, so the `stateDiagram-v2` in Section 7 above IS the behavior, not a separate description of it. `balance` is a `double` only to keep the demo short. A real machine counts `long` cents.

### Online Booking System (Concurrency + Observer)

```mermaid
classDiagram
    class BookingSystem {
        -seatInventory: Map~SeatId, Seat~
        -bookingObservers: List~BookingObserver~
    }
    class Seat {
        -seatId: String
        -status: SeatStatus
        -version: int
    }
    note for Seat "version is the optimistic-lock field"
    class SeatStatus {
        <<enumeration>>
        AVAILABLE
        RESERVED
        BOOKED
        CANCELLED
    }
    class BookingRecord {
        <<Builder>>
        -bookingId
        -userId
        -seatId
        -totalPrice: BigDecimal
        -bookingTime: LocalDateTime
    }
    class BookingObserver {
        <<interface>>
        +onBookingConfirmed(BookingRecord)
    }
    class EmailNotifier
    class SMSNotifier
    class InvoiceGenerator

    BookingSystem "1" --> "*" Seat : tracks
    BookingSystem "1" --> "*" BookingObserver : notifies
    Seat --> SeatStatus
    BookingObserver <|.. EmailNotifier : implements
    BookingObserver <|.. SMSNotifier : implements
    BookingObserver <|.. InvoiceGenerator : implements
    BookingSystem ..> BookingRecord : creates
```

`Seat.version` is the field that turns "two users book the same seat" from a race into a rejected second write — the same idea as the `compareAndSet` pattern in Section 5, applied at the database row level.

### Ride Sharing (State + Strategy + Observer + Factory)

```mermaid
classDiagram
    direction LR

    class RideSharingSystem {
        -drivers: List~Driver~
        -riders: List~Rider~
        +requestRide(rider, pickup, dropoff, vehicleType) Ride
    }
    class VehicleFactory {
        <<Simple Factory>>
        +create(VehicleType, plate) Vehicle
    }
    class Vehicle {
        <<abstract>>
    }
    class EconomyVehicle
    class PremiumVehicle
    class XLVehicle
    class Ride {
        -state: RideState
        -fareStrategy: FareStrategy
        -observers: List~RideObserver~
        +requestTransition(RideState)
    }
    note for Ride "requestTransition throws on illegal transition"
    class RideState {
        <<enumeration>>
        REQUESTED
        ACCEPTED
        DRIVER_ARRIVED
        IN_PROGRESS
        COMPLETED
        CANCELLED
    }
    class FareStrategy {
        <<interface>>
        +calculateFare(distanceKm, durationMin, vehicleType)
    }
    class StandardFareStrategy
    class SurgePricingFareStrategy
    class PremiumFareStrategy
    class RideObserver {
        <<interface>>
        +onRideStatusChanged(Ride)
    }
    class RiderNotifier
    class DriverNotifier
    class DispatchDashboard

    RideSharingSystem ..> Ride : creates
    RideSharingSystem --> VehicleFactory : uses
    VehicleFactory ..> Vehicle : creates
    Vehicle <|-- EconomyVehicle
    Vehicle <|-- PremiumVehicle
    Vehicle <|-- XLVehicle
    Ride --> FareStrategy
    Ride "1" --> "*" RideObserver : notifies
    Ride --> RideState : is in
    FareStrategy <|.. StandardFareStrategy
    StandardFareStrategy <|-- SurgePricingFareStrategy
    StandardFareStrategy <|-- PremiumFareStrategy
    RideObserver <|.. RiderNotifier
    RideObserver <|.. DriverNotifier
    RideObserver <|.. DispatchDashboard
```

Four patterns share one diagram: Factory (`VehicleFactory`) builds the `Vehicle`, State (`RideState`) gates what `Ride` can legally do next, Strategy (`FareStrategy`) prices the trip, and Observer (`RideObserver`) fans status out to riders, drivers, and dispatch without `Ride` knowing who's listening.

### LRU Cache (Doubly-Linked List + HashMap)

```mermaid
classDiagram
    class LRUCacheImpl~K,V~ {
        -capacity: int
        -map: HashMap~K, Node~
        -head: Node~K,V~
        -tail: Node~K,V~
        +get(key) V
        +put(key, value)
    }
    class Node~K,V~ {
        -key: K
        -value: V
        -prev: Node~K,V~
        -next: Node~K,V~
    }
    class ThreadSafeLRUCache~K,V~ {
        <<Decorator>>
        -delegate: LRUCacheImpl~K,V~
        -lock: ReentrantLock
        +get(key) V
        +put(key, value)
    }
    class CacheEventListener~K,V~ {
        <<interface>>
        +onEviction(key, value)
    }

    LRUCacheImpl~K,V~ "1" *-- "*" Node~K,V~ : map, head, tail
    LRUCacheImpl~K,V~ ..> CacheEventListener~K,V~ : notifies on eviction
    ThreadSafeLRUCache~K,V~ --> LRUCacheImpl~K,V~ : delegate
```

`map` gives O(1) key lookup while the `head`/`tail` sentinels keep MRU at the front and LRU at `tail.prev`, so `get()` moves a node to the front and a full `put()` evicts `tail.prev` before inserting at the front — `ThreadSafeLRUCache` wraps both operations behind a single `ReentrantLock` without touching either.

---

## 10. Tradeoffs — Design Decisions You Must Defend

An LLD interview is scored on the tradeoffs you volunteer, not on the class diagram. These are the decisions that recur across these problems, with the cost of each side stated rather than implied.

| Decision | Option A | Option B | Choose A when | Choose B when |
|----------|----------|----------|--------------|--------------|
| Concurrency control | `synchronized` / `ReentrantLock` around the critical section | `AtomicReference` + `compareAndSet` retry loop | The critical section spans several fields or calls out to other objects | A single reference flips and contention is low enough that retries are rare |
| Lock granularity | One lock for the whole structure | A lock per partition or per entity | The structure is small and contention is light; correctness is easier to prove | Throughput matters and the partitions are genuinely independent — at the cost of deadlock risk across locks |
| State representation | `enum` with per-constant behaviour | Sealed interface with a class per state | States are uniform and carry no data | Each state carries different data and you want compiler-checked exhaustiveness |
| Money | `BigDecimal` with an explicit scale and `RoundingMode` | `double` | Always, in anything that is added, split, or compared | Never in a ledger; only in a throwaway demo, and it should be called out as such |
| Booking and reservation | Pessimistic lock on the resource row | Optimistic locking with `@Version` and retry | Conflicts are frequent, so retries would thrash | Conflicts are rare, so the happy path should not pay for a lock |
| Extensibility | Strategy interface plus a registry | A `switch` over an enum | New variants arrive from outside the class or must be added without editing it | The set is closed and small — three cases on one screen beat three files |
| Notification | Synchronous observer call | Queue plus asynchronous consumer | The caller needs the result and the observer is fast | The observer is slow or may fail independently of the caller |
| Collection choice | `ConcurrentHashMap` | `HashMap` behind an external lock | Reads dominate and per-entry atomicity is sufficient | A multi-key operation must be atomic as a unit, which `ConcurrentHashMap` cannot give you |

Two of these decide more interviews than the rest. `BigDecimal` versus `double` for money is a correctness question with no legitimate second side, and it is deliberately left as `double` in several demo files here (`ATM.java`, `OnlineBookingSystem.java` and `VendingMachine.java` among them) as an example of what not to ship. And **compound atomicity** is the trap in nearly every booking or inventory problem: `ConcurrentHashMap` makes each operation atomic, but "check availability then reserve" is two operations, so it needs `compute`, `putIfAbsent`, or a real lock — not two thread-safe calls in sequence.

---

## 11. Technologies and Tools

| Tool / Framework | Use in LLD Problems |
|-----------------|-------------------|
| Java `enum` with abstract methods | State machine transitions (each enum constant overrides behavior) |
| `AtomicReference.compareAndSet()` | Spot / seat reservation race conditions on single machine |
| `ReentrantLock` | Elevator controller sequential access to request queue; `ThreadSafeLRUCache` wrapper around `LRUCacheImpl` |
| `ScheduledExecutorService` | Library overdue notifications without polling |
| `BigDecimal` | Money anywhere it is added, split, or compared. `Splitwise.java` uses it throughout, with `RoundingMode.HALF_UP` and scale 2; `ATM.java`, `OnlineBookingSystem.java` and `VendingMachine.java` use `double` for brevity in the demo, which is exactly what you must NOT do in a real ledger |
| Spring `@Scheduled` | Production-grade overdue book notification job |
| JPA `@Version` (optimistic locking) | Double-booking prevention in Online Booking System |
| `Deque<Command>` | Chess move history for undo/redo |
| `ConcurrentHashMap` | Per-client state in Rate Limiter (token buckets, sliding windows) |
| `PriorityQueue` (max-heap) | Splitwise debt simplification — repeatedly match largest creditor with largest debtor |
| `Deque<Long>` (timestamps) | Sliding Window Log rate limiter — evict timestamps older than the window |

---

## 12. Interview Q&As

Q&As ordered by interview frequency: gotchas and traps first, internals second, edge cases last.

---

**Q: How do you start a 30-minute LLD interview? What's your first sentence?**
**Short:** Start a 30-minute LLD interview by asking clarifying scoping questions before drawing anything.

Ask clarifying questions before drawing anything. "Before I start, I want to make sure I'm solving the right problem — can I ask a few questions about scope?" Then: single machine or distributed? How many concurrent users? What are the must-have use cases vs nice-to-haves? Is this interview more interested in class design, state machine, or concurrency handling? This opening shows senior-level judgment — junior candidates jump straight to coding.

---

**Q: Parking Lot: how do you handle two cars arriving simultaneously for the last spot?**
**Short:** Prevent double-assignment with an atomic compare-and-set or optimistic-locking update, never a separate check-then-act sequence.

If on a single machine: use `AtomicReference<SpotStatus>` with `compareAndSet(AVAILABLE, OCCUPIED)` — only one thread wins the CAS; the other retries and finds no available spot. If distributed: use optimistic locking in the database (add a `version` column; `UPDATE spot SET status='OCCUPIED', version=version+1 WHERE id=? AND version=?` — exactly one update succeeds). The key insight: spot assignment must be atomic. Do NOT check availability and then reserve in two separate operations — this is a classic check-then-act race condition.

---

**Q: Vending Machine: why is the State pattern better than a switch statement for state transitions?**
**Short:** The State pattern beats a switch statement because adding a new state means adding a class, not editing one growing switch.

A switch statement puts all state logic in one class, violating OCP — adding a new state requires modifying the switch. As states accumulate, the switch becomes unreadable and error-prone. State pattern: each state is a class; transitions are method calls that replace the current state object. Adding a new state means adding a new class and modifying only the states that transition to it — not the entire machine. The State pattern also makes illegal transitions explicit: an `OutOfStockState` simply doesn't implement `insertCoin()` with success behavior.

---

**Q: Chess: how does the Command pattern enable undo of moves?**
**Short:** Each chess move is a Command storing enough state to reverse itself, so undo pops a history stack and calls undo().

Each move is a `Command` object wrapping a `Move` value object that carries `(from, to, piece, capturedPiece)`. `execute()` applies the move; `undo()` puts the piece back, restores the captured piece, and resets the piece's `hasMoved` flag so a pawn regains its two-square option. A `Deque<MoveCommand>` is the history stack. Ctrl+Z pops the stack and calls `undo()`. The benefit: the game class needs no undo logic — it just pushes commands and pops them. The history management is entirely in the `MoveCommand` and the client. Chess engines also use this for "what-if" analysis: execute a speculative move, evaluate the board, undo it.

---

**Q: ATM: what happens if power fails mid-transaction? How do you design for recovery?**
**Short:** ATM recovery relies on a write-ahead transaction log written before dispensing cash, replayed on power-on.

Each transaction must be idempotent: if the ATM dispenses cash and then power fails before writing the debit to the ledger, the debit should be recorded on recovery. Design: log the transaction intent to durable storage (a transaction log) BEFORE dispensing cash. On power-on, replay uncommitted transactions. This is the same write-ahead log (WAL) pattern used by databases. For the interview: mention that the ATM state machine must have a `DISPENSING` state that, on recovery, either completes the dispense or rolls back the debit — never leaves the account in an ambiguous state.

---

**Q: Online Booking System: how do you prevent double-booking of the same seat?**
**Short:** Double-booking is prevented with optimistic locking via a version column or pessimistic row-level locking with SELECT FOR UPDATE.

Option 1 (optimistic locking): add a `version` field to the seat record; the booking transaction does `UPDATE seat SET status='BOOKED', version=version+1 WHERE id=? AND status='AVAILABLE' AND version=?`. If 0 rows updated, another transaction won the race — return a conflict error. Option 2 (pessimistic locking): `SELECT * FROM seat WHERE id=? FOR UPDATE` — acquires a row-level lock, serializing concurrent bookings. Optimistic is preferred for high read-to-write ratios; pessimistic is preferred when conflicts are frequent. For the interview: mention both and explain the tradeoff.

---

**Q: Library Management: how do you notify members about overdue books without polling the database?**
**Short:** Overdue notifications come from a scheduled job publishing events that Observer-based email, SMS, and push channels consume.

Schedule a daily job (Spring `@Scheduled`, cron, or a batch job) that queries all unreturned books past their due date and publishes overdue events. Observers (email sender, SMS sender, in-app notification) consume the events. Decoupling: adding a new notification channel (push notification) means adding a new Observer — no change to the scheduler or query logic. Alternative: event-driven — on each book checkout, schedule a future event (`ScheduledExecutorService.schedule()` or a job queue) that fires on the due date. The event-driven approach doesn't require daily polling.

---

**Q: Elevator System: what scheduling algorithm should you use?**
**Short:** SCAN, the elevator algorithm, moves in one direction serving all requested floors before reversing.

SCAN (also called the "elevator algorithm"): the elevator moves in one direction, stopping at all requested floors, then reverses. LOOK variant: reverse when no more requests in the current direction (don't go to the top floor if the last request is floor 7). FCFS (First Come First Served) is simple but causes large variance in wait time. For the interview: mention SCAN as the baseline, note that modern elevators use destination dispatch (you enter your destination floor before entering the elevator, grouping passengers going to the same floor). The State pattern models the elevator's direction (MOVING_UP, MOVING_DOWN, IDLE) and door state (DOOR_OPEN, DOOR_CLOSED).

---

**Q: How do you represent money in ATM or Booking System? Why not float?**
**Short:** Represent money with BigDecimal or integer cents, never float or double, since binary floating point cannot represent 0.1 exactly.

Use `BigDecimal` for exact decimal arithmetic, or represent money as the smallest currency unit in a `long` (e.g., cents for USD). `float` and `double` are binary floating-point and cannot represent 0.1 exactly (`0.1 + 0.2 != 0.3` in IEEE 754). For monetary calculations, rounding errors compound: a 0.0001 error per transaction multiplied by 10 million transactions is a $1,000 discrepancy. `BigDecimal(String)` (not `BigDecimal(double)`) is precise; `RoundingMode.HALF_EVEN` (banker's rounding) minimizes systematic bias. The Money pattern (Fowler) wraps `BigDecimal` with a `Currency` to prevent mixing USD and EUR accidentally.

---

**Q: When asked to "add a feature" mid-interview, how do you handle it gracefully?**
**Short:** Adding a feature mid-interview should need only a new enum value and a new Strategy class if the design already follows OCP.

Show that the design is open for extension without modification (OCP). Example: "add a premium parking spot tier." If the design uses a `SpotType` enum + Strategy for pricing, adding premium means: add `PREMIUM` to the enum, add a `PremiumPricingStrategy` class — nothing else changes. If the design used `if (type == COMPACT) price = 2` hard-coded, adding premium requires touching that method. Use the "add a feature" moment to demonstrate OCP compliance, not to improvise. The best answer: "I anticipated extensibility here — let me show you how this works."

---

**Q: How do you handle the Library Management "search" feature in the class design?**
**Short:** Library search uses the Strategy pattern so a new search type is a new SearchStrategy class with no change to Library.

Use the Strategy pattern for search: `SearchStrategy` interface with implementations like `TitleSearch`, `AuthorSearch`, `ISBNSearch`, `GenreSearch`. The `Library.search(String query, SearchStrategy strategy)` method delegates to the strategy. Adding a new search type (publication year, keywords) means adding a new strategy class — no change to `Library`. Alternative for simple cases: one `Catalog` class with multiple overloaded `findBy*()` methods. The Strategy approach is justified when search algorithms differ significantly in implementation (linear scan vs inverted index vs external search engine).

---

**Q: Ride Sharing: how do you design driver-matching, and why is the naive approach a problem at scale?**
**Short:** Naive driver matching scans every driver in O(N); production systems bucket drivers into geo-index cells for fast nearest lookup.

The naive approach scans every available driver and computes Euclidean distance to the rider's pickup location, picking the nearest one — O(N) per request. This is fine for a 30-minute interview demo with a handful of drivers, but at city scale (tens of thousands of drivers) it's too slow. The production fix is geo-indexing: bucket drivers into geohash cells or an S2/quadtree grid, then only scan drivers in the rider's cell and its neighbors. For the interview: implement the O(N) scan, but explicitly call out the geo-indexing upgrade path — see [design_uber](../../hld/case_studies/design_uber.md) and [design_proximity_service](../../hld/case_studies/design_proximity_service.md) for the HLD-scale answer. Also discuss the `RideState` machine — every transition (`REQUESTED -> ACCEPTED -> DRIVER_ARRIVED -> IN_PROGRESS -> COMPLETED`) should be validated server-side to reject out-of-order client messages.

---

**Q: LRU Cache: why do you need a doubly-linked list AND a HashMap — why not just one?**
**Short:** LRU needs both because a HashMap gives O(1) key lookup with no ordering, while a doubly-linked list gives O(1) reordering.

A HashMap alone gives O(1) key lookup but no ordering — you can't efficiently find "the least recently used entry" without an O(n) scan. A linked list alone gives ordering (move-to-front on access, evict from the tail) but O(n) lookup by key. Combining them gives O(1) for both: the HashMap maps `key -> Node`, and the node is already wired into the doubly-linked list, so `get()` does a HashMap lookup then an O(1) pointer-relinking to move the node to the front. A *singly*-linked list doesn't work either — removing a node from the middle requires its `prev` pointer to relink `prev.next`, which a singly-linked list doesn't have without an O(n) walk. This is the detail that separates a working O(1) LRU from an accidentally-O(n) one.

---

**Q: Rate Limiter: which of the four algorithms would you pick for a public API, and why?**
**Short:** Token Bucket is the common production choice because it allows controlled bursts at O(1) memory per client.

Token Bucket is the most common production choice because it allows controlled bursts (a client that's been idle can "save up" tokens) while still enforcing a steady-state average rate, and it's O(1) memory per client (just `tokens` and `lastRefillTimestamp`). Fixed Window Counter is simplest but allows up to 2x the limit at window boundaries (a burst at 11:59:59 and another at 12:00:00 both succeed). Sliding Window Log is the most accurate but costs O(N) memory per client where N = requests per window — at 1000 req/min that's 1000 timestamps per client, which doesn't scale to millions of clients. Sliding Window Counter (the Cloudflare/Kong approach — weighted average of current and previous fixed windows) is the pragmatic middle ground: O(1) memory, smooths boundary bursts, slightly approximate. For the interview: name all four, then justify Token Bucket or Sliding Window Counter as the default, falling back to Sliding Window Log only if exact accuracy is a hard requirement.

```mermaid
quadrantChart
    title "Rate Limiter Algorithms: Memory Cost vs Accuracy"
    x-axis Low Memory Cost --> High Memory Cost
    y-axis Low Accuracy --> High Accuracy
    quadrant-1 Exact but costly
    quadrant-2 Efficient sweet spot
    quadrant-3 Cheap and imprecise
    quadrant-4 Worst of both
    "Fixed Window Counter": [0.15, 0.15]
    "Token Bucket": [0.2, 0.68]
    "Sliding Window Counter": [0.3, 0.55]
    "Sliding Window Log": [0.88, 0.95]
```

Plotting the four algorithms this way makes the empty bottom-right quadrant the point: nobody ships an algorithm that is both expensive and imprecise, so the real decision is between the O(1) cluster (Token Bucket, Sliding Window Counter) and paying O(N) memory for Sliding Window Log's exactness.

---

**Q: Tic-Tac-Toe: how do you make win-checking work for an NxN board without it becoming the bottleneck?**
**Short:** Incremental row, column, and diagonal counters detect a win in O(1) per move instead of rescanning the whole board.

The naive approach rescans the entire board after every move — O(N^2) per move, so O(N^2) work just to check 4 lines through the last-placed cell. The fix is incremental counters: maintain `rowCounts[N]`, `colCounts[N]`, and two diagonal counters, each storing a running sum where X contributes +1 and O contributes -1 (or separate counters per symbol). Placing a move updates at most 4 counters in O(1), and a win is detected the instant `|counter| == N`. At N=1000, that's the difference between 1,000,000 cell reads per move and 4 integer increments. This incremental-counter technique generalizes to any "check all lines through a point" problem — it's the same idea as maintaining row/column sums for a live spreadsheet.

```mermaid
xychart-beta
    title "Win-check cost per move: naive rescan explodes, incremental counters stay flat"
    x-axis "Board size N" [10, 100, 1000]
    y-axis "Cell reads per move" 0 --> 1000000
    line "naive rescan" [100, 10000, 1000000]
    line "incremental counters" [4, 4, 4]
```

The naive line is literally `N^2`; the incremental-counter line is a flat 4 regardless of `N` — the gap at `N=1000` is the exact 1,000,000-vs-4 comparison from the text above.

---

**Q: Splitwise: what does "debt simplification" mean, and is it guaranteed to find the minimum number of transactions?**
**Short:** Debt simplification greedily matches the largest creditor and debtor via two max-heaps, a heuristic bounded by N-1 transactions.

Debt simplification collapses a tangle of pairwise debts into a smaller set of direct payments that settle everyone's net balance. If Alice owes Bob $10 and Bob owes Carol $10, the two debts net out to one payment: Alice pays Carol $10 and Bob leaves the chain entirely. The standard interview-feasible algorithm computes each user's net balance, then greedily matches the largest creditor with the largest debtor using two max-heaps, repeating until all balances are zero — this runs in O(N log N) and produces at most N-1 transactions for N participants. It is a **heuristic**, not a minimiser: the true minimum-transaction problem is NP-hard **in the strong sense** (it is zero-sum set packing, with the hardness coming from 3-Partition — not from subset-sum, which is only weakly NP-hard). Say "heuristic bounded by N-1", never "minimum"; the greedy max-heap approach is still the answer interviewers expect and it performs well in practice. Mention `BigDecimal` throughout — splitting `$100.00` three ways produces `$33.33 + $33.33 + $33.34` (the extra cent goes to the first participant), never `double` arithmetic.

---

## 13. Best Practices

- Ask the scope questions first: one process or many, one user or many, and which flow is the primary one. The answers decide whether concurrency is in scope.
- Name each pattern with its reason in one sentence: "State, because `dispense()` means a different thing in each state."
- Put behavior on the class that owns the data. A `Manager` class that holds every rule over plain data classes is the most common decomposition fail.
- Make every check-then-act one atomic step: `compareAndSet`, `putIfAbsent`, `compute`, a lock around both steps, or a conditional `UPDATE ... WHERE status = 'AVAILABLE'`.
- Keep money in `BigDecimal` with an explicit scale and `RoundingMode`, or in `long` cents. If a demo uses `double`, say so before the interviewer does.
- Guard a lifecycle with an explicit transition table, and throw on an edge that is not in it. `Ride.requestTransition()`, Food Delivery's `OrderStatus` table and Payment Processor's `PaymentStatus` table do this.
- In a machine-coding round, get a trivial `main()` running by minute 40 and grow it.
- Name each cut you made and its upgrade path: "single JVM `synchronized` here; an atomic Redis `SET NX PX` or a version column with several instances."

---

## 14. Case Study

**Online Booking System, seat hold, in a 30-minute design round.** The prompt is "design movie ticket booking". The full design is in [OnlineBookingSystem.md](OnlineBookingSystem.md). This walk shows where the minutes go.

| Minutes | Step | What you say or draw |
|---------|------|----------------------|
| 0 to 5 | Scope | "One JVM or many? How long may a user hold a seat while paying?" Answer: many instances, 10-minute hold |
| 5 to 10 | Entities | `Movie`, `Show`, `Seat`, `Booking`, `BookingService`, `PricingStrategy`, `BookingObserver` |
| 10 to 20 | State and patterns | The seat machine from Section 7 (`AVAILABLE`, `RESERVED`, `BOOKED`, `CANCELLED`). Builder for `Show`, Strategy for pricing rules, Observer for email and SMS |
| 20 to 25 | Race | Two users select seat F7 in the same millisecond. Single JVM: a `synchronized` reserve or a `compareAndSet` on the seat status. Many instances: an atomic Redis `SET seat:F7 user NX PX 600000` for the hold, then `UPDATE seat SET status = 'BOOKED', version = version + 1 WHERE id = ? AND version = ?` at payment |
| 25 to 30 | Extension | "Add a loyalty discount": one new `PricingStrategy` class, no change to `BookingService` |

The common miss is the hold expiry. The reference `OnlineBookingSystem.java` keeps `Seat.reserved` as a plain `boolean`, so an abandoned checkout holds the seat for the life of the JVM. The `PX` expiry on the Redis key releases the seat after 10 minutes, and a cleanup job is the backup when a key outlives its booking.
