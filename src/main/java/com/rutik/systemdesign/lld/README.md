# Low-Level Design (LLD) — Master Overview

## What is Low-Level Design?

Low-Level Design (LLD) describes **how individual components are implemented** — the classes, interfaces, methods, and their interactions. Where HLD answers "what are the components?", LLD answers "how is each component built?".

LLD answers: *"What classes exist? What are their responsibilities? How do they interact?"*

---

## Intuition

> **One-line analogy**: LLD is the blueprint for a single building — HLD tells you where to put it in the city; LLD tells you where the walls, rooms, and wiring go inside.

**Mental model**: HLD stops at "we need an Order Service." LLD asks: What classes does Order Service contain? What interfaces do they implement? How does an `Order` know if it's valid? Who creates `Order` objects — a factory, a builder, or a direct constructor? What happens when order status changes — does something observe it? These micro-decisions, multiplied across hundreds of classes, determine whether the codebase is easy or hard to work with.

**Why it matters**: LLD skills directly impact your day-to-day code. A developer who understands SOLID, GoF patterns, and anti-patterns writes code that's easier to extend, test, and review. These skills compound: each well-designed class makes the next one easier.

**Key insight**: LLD interviews test your ability to identify entities, assign responsibilities, and apply patterns appropriately — not pattern memorization. The best LLD answers say "I'm using Strategy here because pricing changes independently of the order lifecycle" — not just "I'll use Strategy."

---

## HLD vs LLD

| Aspect | HLD | LLD |
|--------|-----|-----|
| Focus | System architecture | Class/module design |
| Audience | Architects, senior engineers | Developers |
| Output | Architecture diagrams, component specs | Class diagrams, sequence diagrams, code |
| Patterns | Sharding, replication, caching, CDN | Design patterns (GoF), SOLID |
| Questions | "What databases?", "How do we scale?" | "What classes?", "What methods?" |
| Abstraction | Services, systems | Classes, interfaces, objects |
| Timeframe | Months (architecture) | Days/weeks (implementation) |

---

## Category Navigation

Each category has a master index with a decision flowchart, pattern comparison table, and
category-level Q&As. Start with the category index before diving into individual pattern files.

| Category | Index File | Patterns / Topics |
|----------|-----------|-------------------|
| OOP and UML Foundations | [oop_and_uml_foundations/oop_and_uml_foundations.md](oop_and_uml_foundations/oop_and_uml_foundations.md) | Objects, class relationships, UML class and sequence notation |
| Design Principles | [design_principles/design_principles.md](design_principles/design_principles.md) | DRY, KISS, YAGNI, Law of Demeter, Composition over Inheritance, Program to Interface, GRASP and connascence, principles beyond SOLID (Tell-Don't-Ask, CQS, Fail-Fast, Parse Don't Validate) |
| SOLID Principles | [solid_principles/solid_principles.md](solid_principles/solid_principles.md) | SRP, OCP, LSP, ISP, DIP |
| Architecture Patterns | [architecture_patterns/architecture_patterns.md](architecture_patterns/architecture_patterns.md) | Layered, hexagonal (ports and adapters), clean and onion architecture |
| Dependency Injection and Testability | [dependency_injection_and_testability/dependency_injection_and_testability.md](dependency_injection_and_testability/dependency_injection_and_testability.md) | Constructor injection, seams, test doubles, substitution without a framework |
| Creational Patterns | [creational/creational.md](creational/creational.md) | Singleton, Factory Method, Abstract Factory, Builder, Prototype |
| Structural Patterns | [structural/structural.md](structural/structural.md) | Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy |
| Behavioral Patterns | [behavioral/behavioral.md](behavioral/behavioral.md) | Chain of Responsibility, Command, Interpreter, Iterator, Mediator, Memento, Observer, State, Strategy, Template Method, Visitor, Null Object, Specification |
| Pattern Comparisons | [pattern_comparisons/pattern_comparisons.md](pattern_comparisons/pattern_comparisons.md) | Head-to-head comparisons, decision flowchart, pattern combinations |
| Anti-Patterns | [anti_patterns/anti_patterns.md](anti_patterns/anti_patterns.md) | God Object, Singleton Abuse, Service Locator, Anemic Domain Model, and 7 more |
| Refactoring | [refactoring/refactoring.md](refactoring/refactoring.md) | Code smells, the refactoring catalogue, changing a design safely under test |
| Concurrency Patterns | [concurrency_patterns/concurrency_patterns.md](concurrency_patterns/concurrency_patterns.md) | Thread-Safe Singleton, Producer-Consumer, Read-Write Lock, Thread Pool, virtual threads and structured concurrency, coordination patterns (Guarded Suspension, Balking, Active Object, Reactor, Actor), concurrency interview problems (blocking queue, TTL cache, ordering puzzles) |
| System Design Problems | [system_design_problems/system_design_problems.md](system_design_problems/system_design_problems.md) | 30 problems: Parking Lot, Elevator, Library, Chess, Vending Machine, ATM, Online Booking, Ride Sharing, LRU Cache, Rate Limiter, Tic-Tac-Toe, Splitwise, Logging Framework, Notification Service, Task Scheduler, Snake and Ladder, Food Delivery, Order Matching Engine, Key-Value Store, Pub-Sub, File System, Meeting Scheduler, Payment Processor, Cache Manager, URL Shortener, Car Rental, Online Auction, Connect Four, Feed Generator, Online Stock Brokerage |
| LLD Case Studies | [case_studies/case_studies.md](case_studies/case_studies.md) | Learning path, pattern matrix, dependency map, and interview shortcuts across the problem set |

---

## All Topics

### Design Principles

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [SOLID Principles](solid_principles/solid_principles.md) | SRP, OCP, LSP, ISP, DIP | Beginner |
| [DRY](design_principles/DRY.md) | Don't Repeat Yourself, abstraction, deduplication | Beginner |
| [KISS](design_principles/KISS.md) | Keep It Simple Stupid, simplicity over cleverness | Beginner |
| [YAGNI](design_principles/YAGNI.md) | You Aren't Gonna Need It, avoid speculation | Beginner |
| [Composition over Inheritance](design_principles/Composition_over_Inheritance.md) | Favor composition, flexibility, delegation | Intermediate |
| [Law of Demeter](design_principles/LawOfDemeter.md) | Least knowledge, loose coupling, talk to friends | Intermediate |
| [Program to Interface](design_principles/ProgramToInterface.md) | Abstractions, polymorphism, decoupling | Intermediate |
| [GRASP and Connascence](design_principles/GRASP.md) | Information Expert, Creator, Controller, Low Coupling, High Cohesion; connascence as a coupling measure | Advanced |
| [Principles Beyond SOLID](design_principles/PrinciplesBeyondSolid.md) | Tell-Don't-Ask, Command-Query Separation, Least Astonishment, Postel's Law, Separation of Concerns, Fail-Fast, Parse Don't Validate | Advanced |

### Foundations and Architecture

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [OOP and UML Foundations](oop_and_uml_foundations/oop_and_uml_foundations.md) | Encapsulation, association vs aggregation vs composition, UML class and sequence diagrams | Beginner |
| [Architecture Patterns](architecture_patterns/architecture_patterns.md) | Layered, hexagonal, clean and onion architecture; the dependency rule | Advanced |
| [Dependency Injection and Testability](dependency_injection_and_testability/dependency_injection_and_testability.md) | Constructor injection, seams, test doubles | Intermediate |

### Creational Patterns

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [Singleton](creational/singleton/singleton.md) | Single instance, lazy/eager init, thread safety | Beginner |
| [Factory Method](creational/factory_method/factory_method.md) | Virtual constructor, defer instantiation to subclass | Intermediate |
| [Abstract Factory](creational/abstract_factory/abstract_factory.md) | Families of related objects, product families | Intermediate |
| [Builder](creational/builder/builder.md) | Step-by-step construction, fluent API, complex objects | Intermediate |
| [Prototype](creational/prototype/prototype.md) | Clone objects, copying, prototype registry | Intermediate |

### Structural Patterns

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [Adapter](structural/adapter/adapter.md) | Convert interface, legacy integration, wrapper | Intermediate |
| [Decorator](structural/decorator/decorator.md) | Dynamic behavior extension, wrapping, open/closed | Intermediate |
| [Proxy](structural/proxy/proxy.md) | Surrogate, virtual proxy, protection proxy, lazy loading | Intermediate |
| [Facade](structural/facade/facade.md) | Simplified interface, subsystem hiding, unified API | Beginner |
| [Composite](structural/composite/composite.md) | Tree structure, part-whole hierarchy, uniform treatment | Intermediate |
| [Bridge](structural/bridge/bridge.md) | Separate abstraction from implementation, decouple | Advanced |
| [Flyweight](structural/flyweight/flyweight.md) | Object sharing, intrinsic/extrinsic state, memory optimization | Advanced |

### Behavioral Patterns

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [Strategy](behavioral/strategy/strategy.md) | Algorithm family, interchangeable behaviors, runtime selection | Intermediate |
| [Observer](behavioral/observer/observer.md) | Pub/sub, event notification, loose coupling | Intermediate |
| [Command](behavioral/command/command.md) | Encapsulate requests, undo/redo, queue operations | Intermediate |
| [State](behavioral/state/state.md) | Object behavior varies with state, finite state machine | Intermediate |
| [Template Method](behavioral/template_method/template_method.md) | Algorithm skeleton, hook methods, subclass customization | Intermediate |
| [Iterator](behavioral/iterator/iterator.md) | Sequential access, collection traversal, hide structure | Beginner |
| [Chain of Responsibility](behavioral/chain_of_responsibility/chain_of_responsibility.md) | Handler chain, decoupled processing, pass along | Intermediate |
| [Mediator](behavioral/mediator/mediator.md) | Centralized communication, reduce coupling, hub | Intermediate |
| [Memento](behavioral/memento/memento.md) | Capture and restore state, undo mechanism | Intermediate |
| [Visitor](behavioral/visitor/visitor.md) | Separate algorithm from object structure, double dispatch | Advanced |
| [Interpreter](behavioral/interpreter/interpreter.md) | Grammar, language interpreter, expression trees | Advanced |
| [Null Object](behavioral/null_object/null_object.md) | Do-nothing implementation in place of null checks | Beginner |
| [Specification](behavioral/specification/specification.md) | Composable business rules, and/or/not combinators | Intermediate |

### Anti-Patterns

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [Anti-Patterns Overview](anti_patterns/anti_patterns.md) | Code smells, design pitfalls, refactored solutions | Intermediate |
| [God Object](anti_patterns/GodObject.md) | Bloated class, SRP violation, decomposition | Intermediate |
| [Spaghetti Code](anti_patterns/Spaghetti_Code.md) | Tangled control flow, no structure, refactoring | Intermediate |
| [Golden Hammer](anti_patterns/Golden_Hammer.md) | Overused tool, inappropriate pattern application | Intermediate |
| [Copy-Paste Programming](anti_patterns/Copy_Paste_Programming.md) | DRY violation, duplication, abstraction | Beginner |
| [Premature Optimization](anti_patterns/Premature_Optimization.md) | YAGNI violation, complexity without need | Intermediate |
| [Singleton Abuse](anti_patterns/Singleton_Abuse.md) | Global state, hidden coupling, testing difficulty | Intermediate |
| [Anemic Domain Model](anti_patterns/Anemic_Domain_Model.md) | Data-only classes, no behavior, service bloat | Advanced |
| [Service Locator](anti_patterns/ServiceLocator.md) | Hidden dependencies, anti-DI, unclear contracts | Advanced |
| [Lava Flow](anti_patterns/Lava_Flow.md) | Dead code, accidental architecture, cleanup | Intermediate |
| [Circular Dependencies](anti_patterns/Circular_Dependencies.md) | Dependency cycles, tight coupling, restructuring | Intermediate |
| [Magic Numbers](anti_patterns/Magic_Numbers.md) | Unnamed literals, named constants, enums | Beginner |

### Concurrency Patterns

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [Thread-Safe Singleton](concurrency_patterns/ThreadSafeSingleton.md) | Double-checked locking, volatile, holder idiom | Intermediate |
| [Producer-Consumer](concurrency_patterns/ProducerConsumer.md) | Blocking queue, work queue, coordination | Intermediate |
| [Read-Write Lock](concurrency_patterns/ReadWriteLock.md) | Concurrent reads, exclusive writes, ReentrantReadWriteLock | Intermediate |
| [Thread Pool](concurrency_patterns/ThreadPool.md) | Executor service, task queue, bounded concurrency | Intermediate |
| [Modern Java Concurrency](concurrency_patterns/modern_java_concurrency.md) | Virtual threads, structured concurrency, scoped values | Advanced |
| [Coordination Patterns](concurrency_patterns/CoordinationPatterns.md) | Monitor Object, Guarded Suspension, Balking, Two-Phase Termination, Active Object, Reactor, Proactor, Actor | Advanced |
| [Concurrency Problems Toolkit](concurrency_patterns/ConcurrencyProblemsToolkit.md) | Blocking queue, TTL cache, concurrent hash map, Bloom filter, thread-ordering puzzles, parallel merge sort | Advanced |

### Pattern Comparisons & Advanced

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [Pattern Comparisons Overview](pattern_comparisons/pattern_comparisons.md) | When to use which pattern, decision guide | Intermediate |
| [Strategy vs State](pattern_comparisons/Strategy_vs_State.md) | External vs internal context, switching mechanism | Intermediate |
| [Decorator vs Proxy](pattern_comparisons/Decorator_vs_Proxy.md) | Enhancement vs control, transparency | Intermediate |
| [Adapter vs Bridge vs Facade](pattern_comparisons/Adapter_vs_Bridge_vs_Facade.md) | Interface conversion vs decoupling vs simplification | Advanced |
| [Factory vs AbstractFactory vs Builder](pattern_comparisons/Factory_vs_AbstractFactory_vs_Builder.md) | Creation strategies | Intermediate |
| [Observer vs Mediator](pattern_comparisons/Observer_vs_Mediator.md) | Broadcast vs coordinated communication | Intermediate |
| [Command vs Strategy](pattern_comparisons/Command_vs_Strategy.md) | Request encapsulation vs algorithm selection | Intermediate |
| [Template vs Strategy](pattern_comparisons/Template_vs_Strategy.md) | Inheritance vs composition for variability | Intermediate |
| [Composite vs Decorator](pattern_comparisons/Composite_vs_Decorator.md) | Tree structure vs enhancement chain | Intermediate |
| [ChainOfResponsibility vs Command](pattern_comparisons/ChainOfResponsibility_vs_Command.md) | Handler chain vs request object | Intermediate |
| [Singleton vs DI Container](pattern_comparisons/Singleton_vs_DI_Container.md) | Global instance vs container-managed scope | Intermediate |
| [Visitor vs Pattern Matching](pattern_comparisons/Visitor_vs_PatternMatching.md) | Double dispatch vs `switch` over a sealed hierarchy | Advanced |
| [Decision Flowchart](pattern_comparisons/DecisionFlowchart.md) | Pattern selection guide | Intermediate |
| [Pattern Combinations](pattern_comparisons/PatternCombinations.md) | Patterns working together | Advanced |
| [Interview Questions](pattern_comparisons/InterviewQuestions.md) | Common LLD interview questions | Intermediate |
| [Refactoring](refactoring/refactoring.md) | Code smells, the refactoring catalogue, step-by-step pattern application | Advanced |

### System Design Problems (LLD)

| Topic | Key Concepts | Difficulty |
|-------|-------------|------------|
| [Parking Lot](system_design_problems/ParkingLot.md) | OOP modeling, state machines, factory | Intermediate |
| [ATM System](system_design_problems/ATM.md) | State pattern, transaction modeling, security | Intermediate |
| [Elevator System](system_design_problems/ElevatorSystem.md) | Scheduling algorithm, state machine, observer | Intermediate |
| [Vending Machine](system_design_problems/VendingMachine.md) | State pattern, inventory management, payments | Intermediate |
| [Chess Game](system_design_problems/ChessGame.md) | Board modeling, piece polymorphism, move validation | Advanced |
| [Library Management](system_design_problems/LibraryManagement.md) | Catalog, reservations, fine calculation | Intermediate |
| [Online Booking System](system_design_problems/OnlineBookingSystem.md) | Concurrency, reservation, state transitions | Advanced |
| [Ride Sharing](system_design_problems/RideSharing.md) | Strategy (fare), Observer (status), Factory (vehicle), State (ride lifecycle) | Advanced |
| [LRU Cache](system_design_problems/LRUCache.md) | Doubly-linked list + HashMap, O(1) get/put, Decorator (thread safety) | Intermediate |
| [Rate Limiter](system_design_problems/RateLimiter.md) | Token bucket, sliding window, Strategy + Factory | Intermediate |
| [Tic-Tac-Toe](system_design_problems/TicTacToe.md) | Incremental win detection, Strategy (AI move selection) | Beginner |
| [Splitwise](system_design_problems/Splitwise.md) | Expense-sharing ledger, Strategy (split types), debt-graph simplification | Advanced |
| [Logging Framework](system_design_problems/LoggingFramework.md) | Chain of Responsibility (logger hierarchy), Strategy (formatter), Decorator (async appender) | Intermediate |
| [Notification Service](system_design_problems/NotificationService.md) | Strategy + Factory (channel), Decorator (retry), Chain of Responsibility (filters), Observer | Intermediate |
| [Task Scheduler](system_design_problems/TaskScheduler.md) | Command (task), Strategy (retry policy), Producer-Consumer (delay queue) | Advanced |
| [Snake and Ladder](system_design_problems/SnakeAndLadder.md) | Strategy (dice, win rule), Observer, Factory (board) | Beginner |
| [Food Delivery](system_design_problems/FoodDelivery.md) | State (order lifecycle), Strategy (fee, partner assignment), Decorator (pricing), Observer | Advanced |
| [Order Matching Engine](system_design_problems/OrderMatchingEngine.md) | Price-time priority order book, State (order lifecycle) | Advanced |
| [Key-Value Store](system_design_problems/KeyValueStore.md) | Nested transactions as a layer stack, TTL expiry, optimistic versions | Advanced |
| [Pub-Sub](system_design_problems/PubSub.md) | Pull-based Observer, Strategy (partitioner), Mediator (consumer group) | Advanced |
| [File System](system_design_problems/FileSystem.md) | Composite (files and directories), Iterator (find), path resolution | Intermediate |
| [Meeting Scheduler](system_design_problems/MeetingScheduler.md) | Half-open interval conflicts, Strategy (room selection), Observer | Intermediate |
| [Payment Processor](system_design_problems/PaymentProcessor.md) | Idempotency keys, double-entry ledger, State (payment lifecycle), Strategy (payment method), Command (refunds) | Advanced |
| [Cache Manager](system_design_problems/CacheManager.md) | Strategy (LRU/LFU/FIFO eviction), per-entry TTL, lock striping, single-flight loading | Advanced |
| [URL Shortener](system_design_problems/UrlShortener.md) | Strategy (code generator), Base62, atomic insert-if-absent, Decorator (caching repository) | Intermediate |
| [Car Rental](system_design_problems/CarRental.md) | Interval calendar per vehicle, Decorator (pricing), State (reservation lifecycle), one-way rentals | Advanced |
| [Online Auction](system_design_problems/OnlineAuction.md) | Proxy bidding, one lock per auction, soft close, State (auction lifecycle) | Advanced |
| [Connect Four](system_design_problems/ConnectFour.md) | Gravity as per-column height, four-direction win check, Strategy (AI move), undo stack | Beginner |
| [Feed Generator](system_design_problems/FeedGenerator.md) | Hybrid push/pull fan-out, Strategy + Decorator (ranking), keyset pagination | Advanced |
| [Online Stock Brokerage](system_design_problems/OnlineStockBrokerage.md) | Buying-power reservation, Adapter (venue), execution-report dedup, settlement | Advanced |

---

## Recommended Learning Order

### Phase 1: Foundations
Build your design vocabulary before patterns.

1. [OOP and UML Foundations](oop_and_uml_foundations/oop_and_uml_foundations.md) - class relationships and the notation every later page uses
2. [SOLID Principles](solid_principles/solid_principles.md) — the why behind every pattern
3. [DRY](design_principles/DRY.md) — don't repeat yourself
4. [KISS](design_principles/KISS.md) — simplicity over cleverness
5. [YAGNI](design_principles/YAGNI.md) — avoid speculative design
6. [Composition over Inheritance](design_principles/Composition_over_Inheritance.md)
7. [Program to Interface](design_principles/ProgramToInterface.md)
8. [Law of Demeter](design_principles/LawOfDemeter.md)
9. [GRASP and Connascence](design_principles/GRASP.md)
10. [Principles Beyond SOLID](design_principles/PrinciplesBeyondSolid.md) - Tell-Don't-Ask, CQS, Fail-Fast, Parse Don't Validate
11. [Dependency Injection and Testability](dependency_injection_and_testability/dependency_injection_and_testability.md) - constructor injection, seams, test doubles. The pattern and anti-pattern pages use constructor injection and the composition root from here on

### Phase 2: Creational Patterns
Learn how to construct objects safely and flexibly.

1. [Singleton](creational/singleton/singleton.md) — controlled single instance
2. [Factory Method](creational/factory_method/factory_method.md) — deferred creation
3. [Abstract Factory](creational/abstract_factory/abstract_factory.md) — product families
4. [Builder](creational/builder/builder.md) — complex construction
5. [Prototype](creational/prototype/prototype.md) — object cloning

### Phase 3: Structural Patterns
Learn how to compose classes and objects into larger structures.

1. [Adapter](structural/adapter/adapter.md) — interface bridging
2. [Decorator](structural/decorator/decorator.md) — dynamic enhancement
3. [Proxy](structural/proxy/proxy.md) — controlled access
4. [Facade](structural/facade/facade.md) — simplified interface
5. [Composite](structural/composite/composite.md) — tree structures
6. [Bridge](structural/bridge/bridge.md) — implementation decoupling
7. [Flyweight](structural/flyweight/flyweight.md) — memory sharing

### Phase 4: Behavioral Patterns
Learn how objects communicate and distribute responsibility.

1. [Strategy](behavioral/strategy/strategy.md) — interchangeable algorithms
2. [Observer](behavioral/observer/observer.md) — event notification
3. [Command](behavioral/command/command.md) — encapsulated requests
4. [State](behavioral/state/state.md) — behavior per state
5. [Template Method](behavioral/template_method/template_method.md) — algorithm skeleton
6. [Iterator](behavioral/iterator/iterator.md) — collection traversal
7. [Chain of Responsibility](behavioral/chain_of_responsibility/chain_of_responsibility.md) — handler chain
8. [Mediator](behavioral/mediator/mediator.md) — centralized coordination
9. [Memento](behavioral/memento/memento.md) — state capture/restore
10. [Visitor](behavioral/visitor/visitor.md) — external operations
11. [Interpreter](behavioral/interpreter/interpreter.md) — grammar/language
12. [Null Object](behavioral/null_object/null_object.md) — do-nothing default
13. [Specification](behavioral/specification/specification.md) — composable rules

### Phase 5: Pattern Mastery
Understand when to use which pattern and how they combine.

1. [Pattern Comparisons](pattern_comparisons/pattern_comparisons.md)
2. [Decision Flowchart](pattern_comparisons/DecisionFlowchart.md)
3. [Pattern Combinations](pattern_comparisons/PatternCombinations.md)
4. [Interview Questions](pattern_comparisons/InterviewQuestions.md)

### Phase 6: Anti-Patterns and Refactoring
Know what to avoid, then how to remove it safely.

1. [Anti-Patterns Overview](anti_patterns/anti_patterns.md)
2. Read all 11 individual anti-pattern files
3. [Refactoring](refactoring/refactoring.md) - code smells and the steps that remove them under test

### Phase 7: Application Structure
Draw the module boundaries.

1. [Architecture Patterns](architecture_patterns/architecture_patterns.md) - layered, hexagonal, clean and onion; the dependency rule

### Phase 8: Concurrency Patterns
Thread safety and parallel design.

1. [Thread-Safe Singleton](concurrency_patterns/ThreadSafeSingleton.md)
2. [Producer-Consumer](concurrency_patterns/ProducerConsumer.md)
3. [Read-Write Lock](concurrency_patterns/ReadWriteLock.md)
4. [Thread Pool](concurrency_patterns/ThreadPool.md)
5. [Modern Java Concurrency](concurrency_patterns/modern_java_concurrency.md)
6. [Coordination Patterns](concurrency_patterns/CoordinationPatterns.md)
7. [Concurrency Problems Toolkit](concurrency_patterns/ConcurrencyProblemsToolkit.md)

### Phase 9: System Design Problems
Put it all together with end-to-end LLD exercises. The order follows the dependency map in
[case_studies/case_studies.md](case_studies/case_studies.md): state machines, then shared resources
and domain models, then the algorithm problems, then the infrastructure components.

1. [Vending Machine](system_design_problems/VendingMachine.md) - start here: the cleanest state machine
2. [ATM System](system_design_problems/ATM.md)
3. [Parking Lot](system_design_problems/ParkingLot.md) - the most common LLD opener
4. [Elevator System](system_design_problems/ElevatorSystem.md)
5. [Online Booking System](system_design_problems/OnlineBookingSystem.md)
6. [Ride Sharing](system_design_problems/RideSharing.md)
7. [Food Delivery](system_design_problems/FoodDelivery.md)
8. [Meeting Scheduler](system_design_problems/MeetingScheduler.md)
9. [Car Rental](system_design_problems/CarRental.md)
10. [Online Auction](system_design_problems/OnlineAuction.md)
11. [Payment Processor](system_design_problems/PaymentProcessor.md)
12. [Chess Game](system_design_problems/ChessGame.md)
13. [Library Management](system_design_problems/LibraryManagement.md)
14. [Splitwise](system_design_problems/Splitwise.md)
15. [LRU Cache](system_design_problems/LRUCache.md)
16. [Cache Manager](system_design_problems/CacheManager.md) - read after LRU Cache
17. [Rate Limiter](system_design_problems/RateLimiter.md)
18. [Tic-Tac-Toe](system_design_problems/TicTacToe.md)
19. [Connect Four](system_design_problems/ConnectFour.md)
20. [Snake and Ladder](system_design_problems/SnakeAndLadder.md)
21. [File System](system_design_problems/FileSystem.md)
22. [Order Matching Engine](system_design_problems/OrderMatchingEngine.md)
23. [Online Stock Brokerage](system_design_problems/OnlineStockBrokerage.md) - read after Order Matching Engine
24. [Feed Generator](system_design_problems/FeedGenerator.md)
25. [Logging Framework](system_design_problems/LoggingFramework.md)
26. [Notification Service](system_design_problems/NotificationService.md)
27. [Task Scheduler](system_design_problems/TaskScheduler.md)
28. [Key-Value Store](system_design_problems/KeyValueStore.md)
29. [Pub-Sub](system_design_problems/PubSub.md)
30. [URL Shortener](system_design_problems/UrlShortener.md)

---

<!-- study-paths
     THE source of truth for this section's file inventory and study-tier membership.
     Every module, every file it owns (module page AND deep-dive sub-files), and every
     case study is listed here with the tiers it belongs to; `-` means Full path only.
     Content files carry NO structural metadata -- a deep dive holds its topic, nothing
     else. Order is never declared here: it comes from STUDY_ORDER in game/app.js.
     The tier TABLES lower in this file are generated from this block by
     `python3 game/extract.py --write-paths`. A file on disk that is missing from this
     block, or listed here and absent from disk, FAILS `extract.py --strict`.
     A column-0 `@id  Label` line starts an area. Each module below it is in that area.
     A case study line can end with `@id` or `@id1,id2`. A case study with no tag is in every area.
@principles  Foundations and principles
oop_and_uml_foundations
  oop_and_uml_foundations.md  senior, principal
solid_principles
  solid_principles.md      senior, principal
  SingleResponsibility.md  senior, principal
  OpenClosed.md            senior, principal
  LiskovSubstitution.md    senior, principal
  InterfaceSegregation.md  senior, principal
  DependencyInversion.md   senior, principal
design_principles
  design_principles.md             senior, principal
  DRY.md                           principal
  KISS.md                          principal
  YAGNI.md                         principal
  Composition_over_Inheritance.md  senior, principal
  ProgramToInterface.md            senior, principal
  LawOfDemeter.md                  senior, principal
  GRASP.md                         principal
  PrinciplesBeyondSolid.md         senior, principal
dependency_injection_and_testability
  dependency_injection_and_testability.md  senior, principal
@creational  Creational patterns
creational
  creational.md                         senior, principal
  singleton/singleton.md                senior, principal
  factory_method/factory_method.md      senior, principal
  abstract_factory/abstract_factory.md  senior, principal
  builder/builder.md                    senior, principal
  prototype/prototype.md                senior, principal
@structural  Structural patterns
structural
  structural.md           senior, principal
  adapter/adapter.md      senior, principal
  decorator/decorator.md  senior, principal
  proxy/proxy.md          senior, principal
  facade/facade.md        senior, principal
  composite/composite.md  senior, principal
  bridge/bridge.md        senior, principal
  flyweight/flyweight.md  -
@behavioral  Behavioral patterns
behavioral
  behavioral.md                                       senior, principal
  strategy/strategy.md                                senior, principal
  observer/observer.md                                senior, principal
  state/state.md                                      senior, principal
  command/command.md                                  senior, principal
  template_method/template_method.md                  senior, principal
  chain_of_responsibility/chain_of_responsibility.md  senior, principal
  iterator/iterator.md                                senior, principal
  mediator/mediator.md                                senior, principal
  memento/memento.md                                  senior, principal
  visitor/visitor.md                                  principal
  interpreter/interpreter.md                          -
  null_object/null_object.md                          -
  specification/specification.md                      -
@applying  Applying patterns
pattern_comparisons
  pattern_comparisons.md                    senior, principal
  Factory_vs_AbstractFactory_vs_Builder.md  senior, principal
  Singleton_vs_DI_Container.md              senior, principal
  Adapter_vs_Bridge_vs_Facade.md            senior, principal
  Decorator_vs_Proxy.md                     senior, principal
  Composite_vs_Decorator.md                 senior, principal
  Strategy_vs_State.md                      senior, principal
  Template_vs_Strategy.md                   senior, principal
  Command_vs_Strategy.md                    senior, principal
  ChainOfResponsibility_vs_Command.md       senior, principal
  Observer_vs_Mediator.md                   senior, principal
  Visitor_vs_PatternMatching.md             principal
  DecisionFlowchart.md                      senior, principal
  PatternCombinations.md                    principal
  InterviewQuestions.md                     senior, principal
anti_patterns
  anti_patterns.md           senior, principal
  GodObject.md               senior, principal
  Spaghetti_Code.md          -
  Copy_Paste_Programming.md  -
  Magic_Numbers.md           -
  Singleton_Abuse.md         senior, principal
  ServiceLocator.md          senior, principal
  Circular_Dependencies.md   senior, principal
  Anemic_Domain_Model.md     principal
  Golden_Hammer.md           principal
  Premature_Optimization.md  principal
  Lava_Flow.md               principal
refactoring
  refactoring.md  senior, principal
@architecture  Architecture and problems
architecture_patterns
  architecture_patterns.md  senior, principal
concurrency_patterns
  concurrency_patterns.md        senior, principal
  ThreadSafeSingleton.md         senior, principal
  ProducerConsumer.md            senior, principal
  ReadWriteLock.md               senior, principal
  ThreadPool.md                  senior, principal
  modern_java_concurrency.md     senior, principal
  CoordinationPatterns.md        senior, principal
  ConcurrencyProblemsToolkit.md  senior, principal
system_design_problems
  system_design_problems.md  senior, principal
  VendingMachine.md          senior, principal
  ATM.md                     senior, principal
  ParkingLot.md              senior, principal
  ElevatorSystem.md          senior, principal
  OnlineBookingSystem.md     senior, principal
  RideSharing.md             senior, principal
  FoodDelivery.md            -
  MeetingScheduler.md        senior, principal
  CarRental.md               -
  OnlineAuction.md           principal
  PaymentProcessor.md        senior, principal
  ChessGame.md               -
  LibraryManagement.md       -
  Splitwise.md               senior, principal
  LRUCache.md                senior, principal
  CacheManager.md            senior, principal
  RateLimiter.md             senior, principal
  TicTacToe.md               -
  ConnectFour.md             -
  SnakeAndLadder.md          -
  FileSystem.md              senior, principal
  OrderMatchingEngine.md     principal
  OnlineStockBrokerage.md    principal
  FeedGenerator.md           principal
  LoggingFramework.md        senior, principal
  NotificationService.md     senior, principal
  TaskScheduler.md           senior, principal
  KeyValueStore.md           senior, principal
  PubSub.md                  senior, principal
  UrlShortener.md            senior, principal
-->
## Learning Paths

The section has 13 modules: design vocabulary, the three GoF pattern families, pattern
selection, anti-patterns, refactoring, application structure, concurrency idioms, and 30
end-to-end design problems. The browser learning game's **Study** view offers three paths
through it as a **Full / Senior / Principal** toggle (Full is the default). The paths nest.
Principal holds every Senior file, and Full holds every file.

### Full Path (13 modules)

Every file in the section, from the basics to the principal material, in the order of
[Recommended Learning Order](#recommended-learning-order). Use it for complete coverage. It
adds the files no interview tier needs: Flyweight, Interpreter, Null Object, Specification,
three anti-patterns that a code review catches on sight, and the problems that repeat a
modelling move an earlier problem already teaches.

<!-- study-path-table senior -->
### Senior Path (13 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [oop_and_uml_foundations](oop_and_uml_foundations/oop_and_uml_foundations.md) | module page only |
| 2 | [solid_principles](solid_principles/solid_principles.md) | 6 files |
| 3 | [design_principles](design_principles/design_principles.md) | 5 files |
| 4 | [dependency_injection_and_testability](dependency_injection_and_testability/dependency_injection_and_testability.md) | module page only |
| 5 | [creational](creational/creational.md) | 6 files |
| 6 | [structural](structural/structural.md) | 7 files |
| 7 | [behavioral](behavioral/behavioral.md) | 10 files |
| 8 | [pattern_comparisons](pattern_comparisons/pattern_comparisons.md) | 13 files |
| 9 | [anti_patterns](anti_patterns/anti_patterns.md) | 5 files |
| 10 | [refactoring](refactoring/refactoring.md) | module page only |
| 11 | [architecture_patterns](architecture_patterns/architecture_patterns.md) | module page only |
| 12 | [concurrency_patterns](concurrency_patterns/concurrency_patterns.md) | 8 files |
| 13 | [system_design_problems](system_design_problems/system_design_problems.md) | 20 files |
<!-- /study-path-table -->

Everything a senior engineer needs to build a design, review it, and debug it: the
vocabulary, the GoF patterns that real code uses, the comparisons interviewers ask, and
the "design X" round. It is the Full Path in the same order, with the rarely used patterns
and the repeat problems removed.

| Group | Why it is in the Senior Path |
|-------|------------------------------|
| Foundations | UML is the notation of every LLD round. SRP, OCP and LSP violations are the standard "what is wrong with this class" opener. Composition over Inheritance, Law of Demeter and Tell-Don't-Ask are the review comments a senior writes every week. Constructor injection and test seams come next, because the pattern and anti-pattern pages use them |
| Creational Patterns | Thread-safe Singleton (enum by default, and why DCL needs `volatile`), Factory Method vs Abstract Factory vs Builder, and the shallow-copy bug in Prototype |
| Structural Patterns | Adapter, Decorator, Proxy, Facade, Composite and Bridge. Decorator vs Proxy, Composite vs Decorator and Adapter vs Facade test whether you reach for inheritance by default |
| Behavioral Patterns | Strategy, Observer, State, Command, Template Method, Chain of Responsibility, Iterator, Mediator and Memento (the undo snapshot that Command builds on). Most "design X" problems resolve to two or three of these |
| Pattern Comparisons | Strategy vs State, Template vs Strategy, Command vs Strategy, Singleton vs DI container. Interviewers ask why this pattern and not that one |
| Anti-Patterns and Refactoring | God Object, Singleton Abuse, Service Locator and Circular Dependencies, then the refactoring steps that remove them under test |
| Architecture, Concurrency | The hexagonal dependency rule and the thread-safety idioms a 3am incident needs |
| System Design Problems | 19 of the 30 problems, from Vending Machine and Parking Lot to Payment Processor and Pub-Sub. File System is the one problem that uses Composite and Iterator. Each one combines the patterns above under a time limit |

<!-- study-path-table principal -->
### Principal Path (13 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [oop_and_uml_foundations](oop_and_uml_foundations/oop_and_uml_foundations.md) | module page only |
| 2 | [solid_principles](solid_principles/solid_principles.md) | 6 files |
| 3 | [design_principles](design_principles/design_principles.md) | 9 files |
| 4 | [dependency_injection_and_testability](dependency_injection_and_testability/dependency_injection_and_testability.md) | module page only |
| 5 | [creational](creational/creational.md) | 6 files |
| 6 | [structural](structural/structural.md) | 7 files |
| 7 | [behavioral](behavioral/behavioral.md) | 11 files |
| 8 | [pattern_comparisons](pattern_comparisons/pattern_comparisons.md) | 15 files |
| 9 | [anti_patterns](anti_patterns/anti_patterns.md) | 9 files |
| 10 | [refactoring](refactoring/refactoring.md) | module page only |
| 11 | [architecture_patterns](architecture_patterns/architecture_patterns.md) | module page only |
| 12 | [concurrency_patterns](concurrency_patterns/concurrency_patterns.md) | 8 files |
| 13 | [system_design_problems](system_design_problems/system_design_problems.md) | 24 files |
<!-- /study-path-table -->

The Senior Path plus the judgment material a principal engineer needs: which approach at
what cost, what a design costs to unwind, and what to tell a team not to do. The additions
are DRY, KISS, YAGNI and GRASP with connascence (where a principle stops helping), Visitor
with the Visitor vs pattern-matching migration, Pattern Combinations, the
team-scale anti-patterns (Anemic Domain Model, Golden Hammer, Premature Optimization, Lava
Flow), and the problems whose hard part is a failure mode: Online Auction, Order Matching
Engine, Online Stock Brokerage and Feed Generator.

---

## Knowledge-Question Map

The highest-frequency LLD *knowledge* questions mapped to the file that answers them. For *system design* ("design X") questions, use the interview-prep shortcuts in [case_studies/case_studies.md](case_studies/case_studies.md).

| Interview question | Where the answer lives |
|--------------------|------------------------|
| What's a real Single Responsibility Principle violation, and how do you split it? | [SOLID Principles](solid_principles/solid_principles.md) |
| What is the Open/Closed Principle, and which pattern is its textbook embodiment? | [SOLID Principles](solid_principles/solid_principles.md) |
| What does a Liskov Substitution Principle violation actually look like? | [SOLID Principles](solid_principles/solid_principles.md) |
| Factory Method vs Abstract Factory vs Builder — how do you choose? | [Creational Patterns](creational/creational.md), [Factory vs AbstractFactory vs Builder](pattern_comparisons/Factory_vs_AbstractFactory_vs_Builder.md) |
| How do you make a Singleton thread-safe without synchronizing every call? | [Singleton](creational/singleton/singleton.md) |
| Deep vs shallow copy in the Prototype pattern — which do you need, and when? | [Prototype](creational/prototype/prototype.md) |
| Decorator vs Proxy — both wrap an object, so what's the real distinction? | [Decorator vs Proxy](pattern_comparisons/Decorator_vs_Proxy.md) |
| Adapter vs Bridge vs Facade — when do you reach for each? | [Adapter vs Bridge vs Facade](pattern_comparisons/Adapter_vs_Bridge_vs_Facade.md) |
| Composite vs Decorator — tree structure vs enhancement chain, how do you tell them apart? | [Composite vs Decorator](pattern_comparisons/Composite_vs_Decorator.md) |
| Strategy vs State — both swap behavior at runtime, so what actually differs? | [Strategy vs State](pattern_comparisons/Strategy_vs_State.md) |
| Observer vs Mediator — broadcast vs coordinated communication? | [Observer vs Mediator](pattern_comparisons/Observer_vs_Mediator.md) |
| Command vs Strategy — both encapsulate "a thing to run" — what's the real distinction? | [Command vs Strategy](pattern_comparisons/Command_vs_Strategy.md) |
| Chain of Responsibility vs Command — chained handlers vs a single request object? | [ChainOfResponsibility vs Command](pattern_comparisons/ChainOfResponsibility_vs_Command.md) |
| Template Method vs Strategy — inheritance-based skeleton vs composition? | [Template vs Strategy](pattern_comparisons/Template_vs_Strategy.md) |
| How does Visitor add a new operation without touching the classes it operates on? | [Visitor](behavioral/visitor/visitor.md) |
| What is a God Object, and what's your refactoring plan for one? | [God Object](anti_patterns/GodObject.md) |
| What's wrong with Service Locator versus explicit Dependency Injection? | [Service Locator](anti_patterns/ServiceLocator.md) |
| What do Tell-Don't-Ask, Command-Query Separation and "parse, don't validate" add beyond SOLID? | [Principles Beyond SOLID](design_principles/PrinciplesBeyondSolid.md) |
| How do you build a bounded blocking queue or a TTL cache by hand, and prove it thread-safe? | [Concurrency Problems Toolkit](concurrency_patterns/ConcurrencyProblemsToolkit.md) |
| How would you design a parking lot's spot allocation and pricing strategy? | [Parking Lot](system_design_problems/ParkingLot.md) |
| How do you implement an O(1) LRU cache and make it thread-safe? | [LRU Cache](system_design_problems/LRUCache.md) |
| How do you make a cache's eviction policy pluggable, add TTL, and scale it to many threads? | [Cache Manager](system_design_problems/CacheManager.md) |
| How do you stop a client retry from charging a card twice? | [Payment Processor](system_design_problems/PaymentProcessor.md) |
| Token bucket vs sliding window — what tradeoffs separate rate-limiting algorithms? | [Rate Limiter](system_design_problems/RateLimiter.md) |

---

## Study Plan

A 6-week plan over the Senior Path. Each week pairs the theory with one problem from `system_design_problems/` to rehearse the "design X" format. See [case_studies/case_studies.md](case_studies/case_studies.md) for the pattern dependency map and the interview shortcuts across the problem set.

| Week | Focus | Modules | Practice problem |
|------|-------|---------|-------------------|
| 1 | Foundations | [OOP and UML Foundations](oop_and_uml_foundations/oop_and_uml_foundations.md), [SOLID Principles](solid_principles/solid_principles.md), [Design Principles](design_principles/design_principles.md), [Dependency Injection and Testability](dependency_injection_and_testability/dependency_injection_and_testability.md) | skim [Vending Machine](system_design_problems/VendingMachine.md), the cleanest state machine, to see the vocabulary applied before the individual patterns |
| 2 | Creational and Structural Patterns | [Creational Patterns](creational/creational.md), [Structural Patterns](structural/structural.md) | [Parking Lot](system_design_problems/ParkingLot.md): Factory (spot type) and Strategy (pricing), the most common LLD opener |
| 3 | Behavioral Patterns | [Behavioral Patterns](behavioral/behavioral.md): Strategy, Observer, State, Command, Template Method, Chain of Responsibility, Iterator, Mediator | [Ride Sharing](system_design_problems/RideSharing.md): Strategy (fare), Observer (status), Factory (vehicle), State (ride lifecycle) |
| 4 | Pattern Comparisons, Anti-Patterns, Refactoring | [Pattern Comparisons](pattern_comparisons/pattern_comparisons.md), [Anti-Patterns](anti_patterns/anti_patterns.md), [Refactoring](refactoring/refactoring.md) | [ATM](system_design_problems/ATM.md): justify State and Command (with rollback) behind a Facade, and name the anti-patterns a naive transaction flow invites |
| 5 | Architecture, Concurrency | [Architecture Patterns](architecture_patterns/architecture_patterns.md), [Concurrency Patterns](concurrency_patterns/concurrency_patterns.md) | [LRU Cache](system_design_problems/LRUCache.md) then [Cache Manager](system_design_problems/CacheManager.md): a thread-safe wrapper, then lock striping |
| 6 | Apply: System Design Problems | [System Design Problems](system_design_problems/system_design_problems.md) | timeboxed 30-minute runs through the other Senior problems with the [interview shortcuts](case_studies/case_studies.md) |

---

## Key Tradeoffs in LLD

| Decision | Option A | Option B | Deciding Factor |
|----------|----------|----------|-----------------|
| Inheritance vs Composition | Inheritance (is-a) | Composition (has-a) | Favor composition; inheritance for true is-a relationships only |
| Singleton vs Dependency Injection | Singleton (global access) | DI (explicit dependency) | DI for testability; Singleton only for truly unique resources |
| Abstract class vs Interface | Abstract class (shared implementation) | Interface (pure contract) | Interface when unrelated classes share behavior |
| Factory Method vs Abstract Factory | Factory Method (one product) | Abstract Factory (product families) | Use Abstract Factory when products must be compatible |
| Strategy vs Template Method | Strategy (composition) | Template Method (inheritance) | Strategy for runtime variability; Template for compile-time |
| Observer vs Mediator | Observer (broadcast) | Mediator (coordinated) | Observer for simple events; Mediator for complex coordination |
| Command vs Strategy | Command (request as object) | Strategy (algorithm) | Command for undo/redo/queue; Strategy for selection |
| Eager vs Lazy initialization | Eager (load at startup) | Lazy (load on demand) | Lazy for expensive resources; Eager for always-needed resources |

---

## Cross-References

- **HLD**: See [High-Level Design](../hld/README.md) for system architecture, distributed systems, and scalability patterns — HLD describes what LLD builds.
- **LLM**: See [LLM Section](../llm/README.md) for how these design patterns are applied in ML systems: Strategy for model selection, Observer for training callbacks, Chain of Responsibility for guardrails pipelines, Factory for model instantiation.

---

## LLD in System Design Interviews

LLD questions are typically asked separately from HLD but complement each other. Common formats:

1. **"Design a Parking Lot"** — OOP modeling, class relationships, state
2. **"Design a Rate Limiter"** (LLD angle) — data structures, algorithm; see [RateLimiter](system_design_problems/RateLimiter.md)
3. **"Apply [specific pattern] to this problem"** — pattern knowledge
4. **"How would you refactor this code?"** — anti-pattern recognition
5. **The machine-coding round** — 90–120 minutes alone with an IDE producing a working, demonstrable console application, then a code review where the interviewer asks you to add a requirement live. This is a different exam from the four above and is graded on working code, clean decomposition, extensibility and input validation, not on the diagram. See [§3b of system_design_problems](system_design_problems/system_design_problems.md)

**Framework for LLD interviews** (the design-discussion formats 1–4; the machine-coding round has its own clock in §3b):
1. Clarify requirements (functional scope, constraints)
2. Identify entities (nouns → classes)
3. Identify behaviors (verbs → methods)
4. Define relationships (association, aggregation, composition, inheritance)
5. Apply patterns where they fit naturally (don't force patterns)
6. Discuss SOLID compliance
7. Consider thread safety if applicable
