# Behavioral Patterns — Category Index

Behavioral patterns define how objects communicate and distribute responsibility. They focus on algorithms and the assignment of responsibilities between objects. This is the navigation index for all 11 behavioral GoF patterns in this section.

---

## 1. Concept Overview

Behavioral patterns address the question: "How do objects collaborate to accomplish complex tasks without becoming tightly coupled?" They externalize control flow, communication protocols, and algorithmic decisions from call sites into objects that can be composed, swapped, chained, or extended independently.

The 11 GoF behavioral patterns covered here, plus the non-GoF Null Object and Specification patterns, are:

| # | Pattern | Module |
|---|---------|--------|
| 1 | Chain of Responsibility | [chain_of_responsibility/](chain_of_responsibility/chain_of_responsibility.md) |
| 2 | Command | [command/](command/command.md) |
| 3 | Interpreter | [interpreter/](interpreter/interpreter.md) |
| 4 | Iterator | [iterator/](iterator/iterator.md) |
| 5 | Mediator | [mediator/](mediator/mediator.md) |
| 6 | Memento | [memento/](memento/memento.md) |
| 7 | Observer | [observer/](observer/observer.md) |
| 8 | State | [state/](state/state.md) |
| 9 | Strategy | [strategy/](strategy/strategy.md) |
| 10 | Template Method | [template_method/](template_method/template_method.md) |
| 11 | Visitor | [visitor/](visitor/visitor.md) |
| 12 | Null Object (non-GoF) | [null_object/](null_object/null_object.md) |
| 13 | Specification (non-GoF) | [specification/](specification/specification.md) |

---

## 2. Intuition

**One-line analogy:** Behavioral patterns are the conversation protocols between objects — they define who speaks first, who decides, who listens, and how control flows.

**Mental model:** Most behavioral patterns move a hard-coded decision out of a call site and into an object that can be swapped, chained, or extended. When reading code and feeling the urge to write a large `if/else` or `switch` block, ask: "What decision is being hard-coded here?" That question points directly at which behavioral pattern applies.

**Why this category matters:** Creational patterns solve object construction; structural patterns solve composition. Behavioral patterns solve the hardest problem — runtime collaboration between objects whose identities and counts are not known at compile time.

---

## 3. Patterns at a Glance

| Pattern | Intent | When to Reach for It | Key Pitfall |
|---------|--------|---------------------|-------------|
| [Chain of Responsibility](chain_of_responsibility/chain_of_responsibility.md) | Pass a request along a handler chain until one handles it | Middleware pipelines; auth/validation/logging layers | Silent drop when no handler matches |
| [Command](command/command.md) | Encapsulate an action, its receiver, and its parameters as an object | Undo/redo; task queuing; deferred execution | Command objects becoming fat with business logic |
| [Interpreter](interpreter/interpreter.md) | Define a grammar and interpret sentences in it | Simple DSLs; expression parsers; SQL WHERE clauses | Performance degrades for complex grammars |
| [Iterator](iterator/iterator.md) | Provide sequential access to elements without exposing the container | Any traversal abstraction over a collection or cursor | ConcurrentModificationException on structural modification |
| [Mediator](mediator/mediator.md) | Route communication between objects through a central hub | N objects with M*N connections; chat rooms; UI controllers | Mediator becomes a god object |
| [Memento](memento/memento.md) | Capture and restore an object's state without exposing its internals | Undo history; save points; transactional rollback | Deep copy cost on large object graphs |
| [Observer](observer/observer.md) | Notify multiple subscribers when a subject's state changes | Domain events; UI data binding; Spring ApplicationEvent | Listener leaks; synchronous I/O in observers |
| [State](state/state.md) | Allow an object to alter its behavior when its internal state changes | Vending machines; order lifecycles; TCP connections | Class explosion for large FSMs |
| [Strategy](strategy/strategy.md) | Define a family of algorithms and make them interchangeable | Sorting; payment methods; discount rules | Strategy interface leaking implementation details |
| [Template Method](template_method/template_method.md) | Define an algorithm skeleton in a base class; let subclasses fill in steps | Spring Batch readers/processors; framework hooks | Tight coupling to base class; hard to test |
| [Visitor](visitor/visitor.md) | Add new operations to an object structure without modifying the elements | AST traversal; type-specific reporting; compiler passes | Breaking change when a new element type is added |
| [Null Object](null_object/null_object.md) | Replace a null reference with an object that does nothing safely | Optional loggers, metrics, listeners; empty results | Hiding absence that should have failed loudly |
| [Specification](specification/specification.md) | Encapsulate a business rule as a composable `isSatisfiedBy` object | Rules shared by validation and queries; optional search filters | Java and query forms drift; filtering in memory after `findAll()` |

---

## 4. Decision Flowchart

Use this tree when you know what behavior you need but are unsure which pattern applies.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Root(["What problem<br/>are you solving?"])

    subgraph CF["Control Flow"]
        direction TB
        Q1{"Who handles<br/>this request?"}
        Q1 -->|"One of many handlers,<br/>unknown which"| P1("Chain of Responsibility")
        Q1 -->|"Need to execute, queue,<br/>or undo an action"| P2("Command")
    end

    subgraph ST["State"]
        direction TB
        Q2{"Behavior tied to<br/>current state?"}
        Q2 -->|"Changes at runtime via<br/>state transitions"| P3("State")
        Q2 -->|"Need to snapshot state<br/>and restore later"| P4("Memento")
    end

    subgraph COMM["Communication"]
        direction TB
        Q3{"How do objects<br/>interact?"}
        Q3 -->|"One broadcasts to<br/>many subscribers"| P5("Observer")
        Q3 -->|"Many talk to many<br/>(N x M connections)"| P6("Mediator")
    end

    subgraph ALGO["Algorithm Variation"]
        direction TB
        Q4{"Swap the how, at runtime<br/>or per subclass?"}
        Q4 -->|"Swap whole algorithm at<br/>runtime (composition)"| P7("Strategy")
        Q4 -->|"Fix skeleton; subclasses<br/>fill in steps (inheritance)"| P8("Template Method")
    end

    subgraph STRUCT["Structure Processing"]
        direction TB
        Q5{"Traverse or operate on a<br/>collection or tree?"}
        Q5 -->|"Sequential access<br/>with a cursor"| P9("Iterator")
        Q5 -->|"Heterogeneous ops on<br/>a tree or graph"| P10("Visitor")
        Q5 -->|"Parse and evaluate<br/>a grammar"| P11("Interpreter")
    end

    Root --> Q1
    Root --> Q2
    Root --> Q3
    Root --> Q4
    Root --> Q5

    class Root io
    class Q1,Q2,Q3,Q4,Q5 mathOp
    class P1,P2,P3,P4,P5,P6,P7,P8,P9,P10,P11 train
```

---

## 5. Commonly Confused Pairs

These pairs are structurally similar — the difference is behavioral and conceptual.

| Pair | Look-alike Reason | The Actual Difference |
|------|------------------|-----------------------|
| Strategy vs State | Both hold a reference to a polymorphic interface and delegate to it | Strategy: client picks and holds the strategy; it never changes itself. State: the state object drives its own transitions — the object changes `this.state` without client involvement. |
| Observer vs Mediator | Both decouple communication between objects | Observer is 1-to-many (subject broadcasts; subscribers don't know each other). Mediator is many-to-many (all participants talk through a hub; hub holds the coupling so participants don't). |
| Command vs Strategy | Both wrap behavior in an object | Strategy encapsulates an algorithm for immediate use. Command encapsulates an action for later execution — it carries receiver + parameters and enables undo, queuing, and logging. |
| Template Method vs Strategy | Both vary part of an algorithm | Template Method uses inheritance (hook methods in subclasses). Strategy uses composition (swappable object reference). Prefer Strategy — see Effective Java Item 18. |
| Iterator vs Visitor | Both traverse an object structure | Iterator gives sequential access to elements (homogeneous, cursor-based). Visitor applies type-specific operations to heterogeneous elements using double dispatch. |

The Strategy/State and Observer/Mediator rows are the hardest to internalize from a table alone — their class diagrams are nearly identical, so the diagrams below make the runtime difference concrete.

_Strategy vs State — who drives the switch:_

```mermaid
sequenceDiagram
    participant Client
    participant Context
    participant StrategyB as Strategy B
    participant StateA as State A
    participant StateB as State B

    Note over Client,StrategyB: Strategy — the client drives the switch
    Client->>Context: setStrategy(StrategyB)
    Client->>Context: execute()
    Context->>StrategyB: run()
    StrategyB-->>Context: result

    Note over Context,StateB: State — the state object drives its own transition
    Client->>Context: request()
    Context->>StateA: handle(context)
    StateA->>Context: setState(StateB)
    StateA-->>Context: done
```

Only the Client ever calls `setStrategy()` — Strategy B never touches the Context's reference back. With State, the Client just calls `request()`; StateA decides on its own to call `Context.setState(StateB)`, so the transition is invisible to the caller, exactly matching the table row above.

_Observer vs Mediator — connection topology:_

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Mesh["Without Mediator — quadratic connections"]
        direction TB
        MA("A") --- MB("B")
        MA --- MC("C")
        MA --- MD("D")
        MB --- MC
        MB --- MD
        MC --- MD
    end

    subgraph Hub["With Mediator — linear connections"]
        direction TB
        HA("A") --- HM("Mediator")
        HB("B") --- HM
        HC("C") --- HM
        HD("D") --- HM
    end

    class MA,MB,MC,MD lossN
    class HA,HB,HC,HD train
    class HM base
```

Four participants need six direct connections without a mediator, growing quadratically as more join; with a mediator the same four need only four connections to the hub — the N-squared-to-N reduction the table row describes.

---

## 6. Real-World Pattern Frequency

| Frequency | Patterns | Where You See Them |
|-----------|---------|-------------------|
| Ubiquitous | Observer, Strategy, Iterator | Spring ApplicationEvent, payment gateways, Java collections, lambda-as-strategy |
| Common | Command, Template Method, Chain of Responsibility | Spring Batch, Servlet filter chain, ExecutorService tasks, JdbcTemplate |
| Situational | State, Memento, Mediator | Order/payment FSMs, text editor undo, Spring WebFlux router |
| Specialized | Visitor, Interpreter | Compiler AST passes, query plan trees, simple expression DSLs |

**Java library cross-reference:**

| Pattern | Java / Spring Example |
|---------|----------------------|
| Observer | `java.util.EventListener`, `ApplicationEventPublisher`, `Flow.Subscriber` (reactive) |
| Strategy | `java.util.Comparator`, `AuthenticationProvider` |
| Iterator | `java.util.Iterator`, enhanced `for-each`, `java.util.Spliterator` |
| Command | `java.lang.Runnable`, `java.util.concurrent.Callable`, `javax.swing.Action` |
| Template Method | `AbstractList`, `JdbcTemplate`, `Spring Batch ItemReader/ItemProcessor/ItemWriter chain`, `HttpServlet.doGet` |
| Chain of Responsibility | `jakarta.servlet.Filter`, `jakarta.servlet.FilterChain`, Spring Security `FilterChainProxy`, `HandlerInterceptor` |
| State | `jakarta.faces.lifecycle.Lifecycle`, JPA entity lifecycle (Transient, Managed, Detached, Removed) |
| Memento | `javax.swing.undo.UndoableEdit`, Event Sourcing aggregate snapshots |
| Visitor | `javax.lang.model.element.ElementVisitor`, `ClassVisitor` (ASM), JavaParser visitors |
| Mediator | Spring MVC `DispatcherServlet`, `ApplicationContext` as mediator between beans |
| Interpreter | Spring Expression Language (SpEL), OGNL, Thymeleaf expression engine |
| Null Object | `OutputStream.nullOutputStream()`, `Collections.emptyList()`, SLF4J `NOPLogger`, Spring `NoOpCacheManager` |
| Specification | Spring Data JPA `Specification<T>` + `JpaSpecificationExecutor<T>`, `java.util.function.Predicate` |

---

## 7. Learning Path

Study behavioral patterns in this order. Each entry builds on the previous.

**Phase 1 — Foundation (start here)**

1. [Observer](observer/observer.md) — Foundation for all event-driven thinking. Once you understand publish/subscribe, every framework's event system makes sense. Study first.

2. [Strategy](strategy/strategy.md) — The most practically useful pattern. Appears everywhere as lambdas in Java 8+. Teaches the core idea: extract the varying part into an interface.

3. [Command](command/command.md) — Builds on Strategy by adding history and deferral. Once you see Runnable as a Command, task queues and undo systems become obvious.

**Phase 2 — Control Flow**

4. [Chain of Responsibility](chain_of_responsibility/chain_of_responsibility.md) — Builds on Command by adding routing. After studying Command, CoR feels like a natural extension: a linked list of commands.

5. [Template Method](template_method/template_method.md) — Complements Strategy (inheritance vs composition). Study alongside Strategy to understand when each applies.

**Phase 3 — State and Coordination**

6. [State](state/state.md) — FSM thinking. Builds on Strategy structurally; differs in who drives the switch. Study after Strategy so the structural similarity is obvious.

7. [Iterator](iterator/iterator.md) — Simple and ubiquitous. Java hides this with for-each and Streams, but knowing the underlying protocol matters for custom data structures.

8. [Mediator](mediator/mediator.md) — Study after Observer. Mediator solves the problem that arises when you have many observers that also need to talk to each other.

**Phase 4 — Advanced**

9. [Memento](memento/memento.md) — Simple state capture. Study alongside Command (Command-with-undo is an alternative to Memento for behavioral state).

10. [Visitor](visitor/visitor.md) — Advanced; requires understanding of type hierarchies and the limits of single dispatch. Study after you are comfortable with polymorphism.

11. [Interpreter](interpreter/interpreter.md) — Most specialized. Only relevant when building DSLs or expression parsers.

**Phase 5: Modern additions (not in the GoF book)**

12. [Null Object](null_object/null_object.md): a do-nothing implementation in place of `null` checks. Study after Strategy, since a Null Object is often a no-op strategy.

13. [Specification](specification/specification.md): business rules as objects that combine with `and`, `or` and `not`. Study after Interpreter, because a specification tree is a small interpreter for one boolean grammar.

---

## 8. Cross-References

| Pattern | See Also |
|---------|---------|
| Observer | [`../../spring/spring_events_and_scheduling/`](../../spring/spring_events_and_scheduling/spring_events_and_scheduling.md) — Spring ApplicationEvent is a managed Observer implementation |
| Chain of Responsibility | [`../../spring/filters_and_interceptors/`](../../spring/filters_and_interceptors/filters_and_interceptors.md) — Servlet FilterChain is CoR in production |
| Template Method | [`../../spring/spring_batch/`](../../spring/spring_batch/spring_batch.md) — ItemReader/Processor/Writer follow Template Method skeleton |
| Strategy | [`../../java/functional_programming/`](../../java/functional_programming/functional_programming.md) — lambdas are Strategy objects; Comparator.comparing() is a factory for them |
| State | [`../../hld/microservices/`](../../hld/microservices/microservices.md) — service lifecycle (starting, running, degraded, stopped) modeled as FSM |
| Command | [`../../java/concurrency/`](../../java/concurrency/concurrency.md) — Runnable is Command; ExecutorService is the task queue that receives Commands |
| Iterator | [`../../java/java_streams/`](../../java/java_streams/java_streams.md) — Stream is a composable, lazy, parallelizable alternative to external Iterator |
| Visitor | [`../pattern_comparisons/Visitor_vs_PatternMatching.md`](../pattern_comparisons/Visitor_vs_PatternMatching.md): when a sealed hierarchy plus a pattern-matching `switch` replaces Visitor |

---

## 9. Common Interview Problem Mapping

Many LLD interview problems require combining multiple behavioral patterns. This table maps canonical LLD problems to the behavioral patterns they exercise.

| LLD Problem | Primary Behavioral Patterns | Why |
|-------------|----------------------------|-----|
| Design a vending machine | State, Strategy | State drives dispensing lifecycle; Strategy selects payment method |
| Design an elevator system | State, Observer | State tracks floor/direction; Observer notifies waiting passengers |
| Design an ATM | State, Template Method | State drives transaction lifecycle; Template Method defines transaction skeleton |
| Design a chess game | Command, State | Command records moves for undo; State tracks game phase (check, checkmate) |
| Design a parking lot | Strategy, Observer | Strategy for pricing; Observer notifies on space availability change |
| Design a text editor | Command, Memento | Command for each edit operation; Memento for undo history |
| Design a notification system | Observer, Strategy, Chain of Responsibility | Observer for pub/sub; Strategy for channel selection; CoR for routing |
| Design a ride-sharing app | Observer, Strategy | Observer for driver matching events; Strategy for surge pricing |

---

## 10. Tradeoffs — What Each Behavioral Pattern Costs

Every behavioral pattern buys decoupling with indirection. The question an interviewer is really asking is what you pay for it, so name the cost before the benefit.

| Pattern | What you gain | What it costs | The failure it causes when misapplied |
|---------|--------------|--------------|--------------------------------------|
| Chain of Responsibility | Handlers added or reordered without touching the sender | No compile-time guarantee anyone handles the request; the chain order becomes hidden configuration | A request falls off the end of the chain and is silently dropped |
| Command | Undo, queuing, logging, and retry of operations | One class per operation, plus state capture for undo | Command explosion — dozens of near-identical classes for operations that never get undone |
| Interpreter | A grammar expressed directly as a class hierarchy | One class per grammar rule; performance is poor for anything non-trivial | A hand-written parser that becomes unmaintainable past roughly ten rules |
| Iterator | Traversal without exposing internal structure | An extra object per traversal, and fail-fast semantics that surprise concurrent callers | `ConcurrentModificationException` under load, or a leaked cursor holding a connection |
| Mediator | N colleagues coordinate without N-squared references | The mediator absorbs every interaction rule | The mediator becomes a God Object that nobody wants to modify |
| Memento | Undo and rollback without breaking encapsulation | Full state copies retained in memory — a 2 MB state with a 100-step history is 200 MB | Unbounded history that shows up as a heap leak |
| Observer | Publishers know nothing about subscribers | Non-deterministic ordering, and the call stack no longer shows who reacts | Listener leaks, and one throwing observer aborting the rest of the notification |
| State | Transitions become explicit and illegal ones impossible | One class or enum constant per state, and transition logic spread across them | The whole graph is invisible in any single file once states exceed roughly a dozen |
| Strategy | Algorithms swap at runtime, and each is testable alone | An interface plus a class per algorithm, and a selection point that must be maintained | A `switch` in the factory that has to change every time a strategy is added |
| Template Method | The invariant algorithm is written once | Inheritance-only, consuming the subclass's single superclass slot | A fragile base class where changing the skeleton breaks every subclass |
| Visitor | New operations without editing element classes | Adding an element type forces a new method on every visitor | Double dispatch that a sealed hierarchy plus a pattern-matching `switch` would express more simply |

The pattern-level tradeoff worth stating out loud: Strategy, State, and Command all replace conditionals with polymorphism, which converts a readable `switch` into a class hierarchy you must navigate with an IDE. That is a win when the branches change independently or need independent tests, and a loss when there are three stable branches that fit on one screen.

---

## 11. Technologies and Tools

| Pattern | Java Standard Library | Spring Framework | Third-Party |
|---------|----------------------|-----------------|-------------|
| Chain of Responsibility | `jakarta.servlet.Filter` + `FilterChain`, Logback `Filter` | `SecurityFilterChain`, `HandlerInterceptor`, Spring Cloud Gateway `GlobalFilter` | Netty `ChannelPipeline`, OkHttp `Interceptor`, gRPC `ServerInterceptor` |
| Command | `Runnable`, `Callable`, `ExecutorService`, `javax.swing.undo.UndoManager` | `@Async`, Spring Batch `Tasklet` | Quartz `Job`, Axon command bus, Kafka or SQS messages |
| Interpreter | — | Spring Expression Language (`SpelExpressionParser`) | ANTLR 4, Apache Commons JEXL 3, MVEL 2, Drools |
| Iterator | `Iterator`, `Iterable`, `Spliterator`, `ResultSet`, `DirectoryStream` | Spring Data `Streamable`, `Slice`, `Stream<T>` query methods | Guava `AbstractIterator`, Reactor `Flux`, RxJava 3 |
| Mediator | `java.util.concurrent.Flow` | `ApplicationEventPublisher`, Spring Integration `MessageChannel` | Guava `EventBus`, Vert.x event bus, Apache Pekko actors |
| Memento | Records, `Serializable`, `AtomicReference` | — | Jackson deep copy, Kryo `copy`, Vavr persistent collections, Axon or EventStoreDB |
| Observer | `PropertyChangeSupport`, `java.util.concurrent.Flow` | `@EventListener`, `@TransactionalEventListener(AFTER_COMMIT)` | Guava `EventBus`, Reactor `Flux`, RxJava 3, Kafka |
| State | `enum` with per-constant bodies, `EnumMap`, sealed interfaces + `switch` patterns (Java 21+) | (none) | Temporal, AWS Step Functions, Camunda or Flowable |
| Strategy | `java.util.function`, `Comparator`, `ServiceLoader` | `Map<String, Strategy>` injection, `@Qualifier`, `@ConditionalOnProperty` | Resilience4j `IntervalFunction`, Caffeine eviction policies |
| Template Method | `AbstractList`, `InputStream`, `HttpServlet.service()`, interface `default` methods | `JdbcTemplate`, `TransactionTemplate`, Spring Batch reader/processor/writer | JUnit 6 lifecycle and `@TestTemplate` |
| Visitor | `FileVisitor` + `Files.walkFileTree`, `javax.lang.model` visitors, sealed types + `switch` patterns | — | ASM `ClassVisitor`, JavaParser adapters, ANTLR 4 generated visitors |

The recurring lesson across the table: for most of these patterns the platform already ships an implementation, and hand-rolling one means giving up its ordering guarantees, lifecycle management, and observability. Write the pattern yourself only when no framework owns the extension point you need.

---

## 12. Interview Q&As

Questions are ordered by interview frequency: gotchas and traps first, then internal mechanics, then edge cases.

---

**Q: Strategy vs State: they look identical structurally — what is the actual difference?**
**Short:** Strategy lets the client pick the algorithm; State lets the object drive its own transitions internally.

In Strategy, the client chooses which strategy to use and the strategy object never changes the selection itself. In State, the state object decides its own transitions — the object changes its own `currentState` reference without client involvement. Strategy = external algorithm selection by the caller; State = object's internal lifecycle driven by the state objects themselves. The interview gotcha: drawing a UML of either pattern produces an identical diagram — the difference is only in who holds a reference to the next strategy/state and who has the authority to change it.

---

**Q: Observer vs Mediator: both handle communication between objects — when do you pick each?**
**Short:** Observer broadcasts one-to-many; Mediator centralizes many-to-many communication through one hub.

Observer is 1-to-many: a subject broadcasts to all subscribers without knowing who they are. Mediator is many-to-many: all participants communicate through a central hub, and no participant knows about the others. Use Observer for event notification where subscribers react independently (UI refresh, domain events). Use Mediator when N objects all need to communicate with each other — the alternative is N-squared direct connections; Mediator reduces that to N connections to the hub. The failure mode for overusing Observer is N objects each subscribing to each other, which is the symptom that tells you to switch to Mediator.

---

**Q: Command vs Strategy: both encapsulate behavior in an object — what is different?**
**Short:** Command encapsulates an action to run later with its receiver and parameters; Strategy encapsulates an algorithm to run now.

Strategy encapsulates an algorithm to be used right now — sort this list using this comparator. Command encapsulates an action to be executed later: it carries the receiver, the action name, and its parameters as a self-contained unit. Command enables undo (store the inverse operation), queuing (pass the Command to an ExecutorService), logging (serialize the Command), and macro recording (replay a sequence of Commands). Strategy has none of these concerns: it is usually stateless and runs at the moment the context calls it. If you find yourself needing to store or replay behavior, you need Command, not Strategy.

---

**Q: Template Method vs Strategy: both vary part of an algorithm — which and when?**
**Short:** Template Method varies behavior through inheritance; Strategy varies it through composition, which Effective Java prefers.

Template Method uses inheritance: the abstract base class defines the algorithm skeleton and calls hook methods that subclasses override. Strategy uses composition: the context holds a strategy reference that can be swapped at runtime without changing the context class. Effective Java Item 18 prefers composition (Strategy) over inheritance (Template Method): inheritance creates tight coupling to the base class, makes the subclass fragile when the base changes, and makes unit testing harder because a test cannot swap out the inherited parent. Prefer Template Method only when the framework forces it (e.g., `HttpServlet`) or when the hook methods form a cohesive algorithm that makes no sense separated from the skeleton.

---

**Q: When does Chain of Responsibility become an antipattern?**
**Short:** It becomes an antipattern without a terminal handler, letting unmatched requests silently fall off the chain.

Chain of Responsibility breaks down in three ways. First, silent drops: no default/terminal handler exists, so unmatched requests fall off the end of the chain without error — a bug that is almost impossible to detect in logs. Second, ordering bugs: handlers are assembled in the wrong order (authentication check placed after business logic, or a logging handler placed before auth so it logs unauthenticated requests). Third, dynamic chain construction that makes ordering non-deterministic. Fix: always include a terminal handler that either processes or explicitly rejects; make chain order part of explicit configuration; write an integration test that sends an unrecognized request and asserts on the rejection.

---

**Q: How does Java's Iterator protocol implement the Iterator pattern?**
**Short:** Java's enhanced for-each loop desugars into calls on `hasNext()` and `next()`, the textbook Iterator pattern.

`java.util.Iterator` with `hasNext()` and `next()` is a textbook Iterator. Java's enhanced for-each desugars to: `Iterator<T> it = collection.iterator(); while (it.hasNext()) { T e = it.next(); ... }`. The pattern separates traversal state from the collection, so you can have multiple concurrent iterators over the same collection, each with its own cursor. The primary pitfall is `ConcurrentModificationException`: if the collection is structurally modified (add/remove) while iterating, the iterator detects the modification via a `modCount` check and throws. Fix: use `Iterator.remove()` (the only safe remove during iteration), copy the collection before iterating, or use a concurrent collection such as `CopyOnWriteArrayList`.

---

**Q: How does Spring ApplicationEvent implement Observer?**
**Short:** Spring's ApplicationContext acts as the event bus, decoupling the publisher from every registered @EventListener.

`ApplicationEvent` is the event object (the subject's state change expressed as a value). `ApplicationEventPublisher.publishEvent()` is the notify call. `@EventListener` methods are the observers: at startup, Spring's `EventListenerMethodProcessor` finds them on beans and registers a listener adapter for each one. Key difference from raw Observer: the publisher does not hold a list of listeners; the `ApplicationContext` acts as the event bus and maintains the registry, so the publisher is decoupled from all subscribers. Async variant: annotate with `@Async @EventListener` (and enable `@EnableAsync` on a configuration class) to run the listener in a separate thread pool thread, keeping the publisher thread unblocked. Pitfall: without `@Async`, a slow listener blocks the publisher synchronously.

---

**Q: Memento with a large object graph — what breaks?**
**Short:** Deep copies of large object graphs become expensive in memory and CPU, and can fail on non-serializable fields.

Deep copies of complex object graphs are expensive in both memory and CPU. If the graph contains non-serializable fields, open I/O streams, references to external resources, or circular references, `Cloneable` and manual copying both fail silently or incompletely. Storing one Memento per action in a long-lived undo history causes memory bloat proportional to object size times history depth. Fix: snapshot only the relevant state fields rather than the full object; use Command with `undo()` instead (stores the delta — what changed — rather than a full snapshot); or adopt Event Sourcing for the large-scale equivalent, where the current state is always derived by replaying a log of events.

---

**Q: Visitor pattern: why is double-dispatch needed?**
**Short:** Java resolves overloads by the argument's declared type at compile time, so double-dispatch is needed to reach the correct visit method.

Java uses single dispatch — the method that runs is determined solely by the runtime type of the receiver object, but the overload selected is determined at compile time by the declared type of the argument. In a hierarchy of `Shape`, `Circle`, `Rectangle`, calling `visitor.visit(shape)` where `shape` is declared as `Shape` always calls `visit(Shape)`, even at runtime when `shape` is actually a `Circle`. Double-dispatch solves this: the element calls `accept(visitor)`, and inside `accept()` — where `this` is the concrete type known to the compiler — calls `visitor.visit(this)`. Now the correct overload (`visit(Circle)` or `visit(Rectangle)`) is resolved. Without double-dispatch, the Visitor must use `instanceof` chains, eliminating the type-safety benefit of the pattern.

---

**Q: Which behavioral pattern is most abused in enterprise Java?**
**Short:** Observer/Listener is the most abused pattern, mainly from blocking I/O inside listeners and never-unregistered subscriptions leaking memory.

Observer/Listener is the most abused behavioral pattern in enterprise Java. The three most common abuses: (1) observers that perform heavy I/O or database calls synchronously, blocking the publisher thread and causing cascading timeouts; (2) memory leaks from listeners that are never unregistered — a static event bus or `EventListenerList` holds a strong reference to the listener object, preventing garbage collection even after the owning component is logically destroyed; (3) observers with shared mutable state that makes execution order matter, violating the contract that observers are independent and order-agnostic. Fixes: use `@Async` or a dedicated executor for I/O listeners; use weak references or explicit `removeListener()` in lifecycle hooks; and enforce that observers share no mutable state.

---

**Q: How does the State pattern handle complex FSMs with many states?**
**Short:** One class per state becomes unmanageable past roughly 50 states, favoring a state-transition table instead.

Each state is a class; transitions are methods on the state class (or the context delegates to the state, which returns the next state object). For 5 to 10 states this is clean and readable. For 50 or more states the class explosion makes the codebase unmanageable — 50 classes, each with transition methods for every possible event. Alternatives: encode the FSM as a state-transition table (a `Map<State, Map<Event, Transition>>` drives the engine); use a library (Stateless4j for lightweight in-process FSMs) or a workflow engine (Temporal, Camunda) when the state must survive a restart; or define the FSM in a configuration file and generate the state classes. The State pattern shines when each state has complex behavior with many methods — it is overkill for simple flag-based or two-state logic.

---

**Q: Iterator vs Stream in modern Java — when to use each?**
**Short:** Iterator is caller-driven external iteration; Stream is library-driven internal iteration via functional pipelines.

Iterator is external iteration — the caller drives `hasNext()`/`next()` and controls when to advance. Stream is internal iteration — the stream library drives the pipeline, and the caller provides functions describing what to do at each step. Use Iterator when you need to pause traversal mid-way (lazy producer/consumer handoff, cooperative multitasking, generators), early-exit with complex stateful conditions, or resume iteration across method boundaries. Use Stream for functional pipelines (filter/map/reduce/collect) — it is more composable, concise, and can be parallelized with `parallelStream()`. The key pitfall: a `Stream` is single-use and cannot be reset or restarted after terminal operation; an `Iterator` can be partially consumed, stored, and resumed across calls.

---

**Q: What forces you to choose Visitor over a simple `instanceof` dispatch?**
**Short:** Type safety, separation of concerns, and open/closed compliance are the three forces that push you toward Visitor.

Three forces push you to Visitor: type safety, separation of concerns, and open/closed compliance. Type safety means the compiler enforces that all element types have a corresponding visit method — adding a new element type without updating visitors causes a compile error, which `instanceof` chains never provide; separation of concerns (new operations are added as new Visitor implementations, not as new methods on the element classes — the element classes are closed for modification); and open/closed principle compliance (elements are open for new visitor operations without touching their source). The tradeoff is the opposite of the extensibility axis: adding a new element type requires updating every existing Visitor, while `instanceof` chains only require adding one branch. Choose Visitor when element types are stable but operations change frequently; choose `instanceof` (or sealed interfaces with pattern-matching `switch`, final since Java 21) when operations are stable but element types change.

---

**Q: When does the Mediator pattern turn into a God Object?**
**Short:** Mediator turns into a God Object when it centralizes so much coordination logic that it knows every participant's behavior.

Mediator reduces N² connections to N, but if the mediator handles too many peers, it centralizes all coordination logic in one class that knows about every participant's behavior — violating SRP. Signs: the mediator has dozens of `if (sender instanceof X)` branches, participants call the mediator for things that don't need coordination, and modifying any participant requires modifying the mediator. Fix: extract sub-mediators by domain boundary; or replace peer-to-peer coordination with domain events (Observer) so the mediator doesn't need to know about every peer.

---

**Q: Why is Interpreter the least-used GoF pattern in production systems?**
**Short:** Interpreter's one-object-per-grammar-node design creates a deep object graph that is memory-intensive and slow to evaluate.

Interpreter requires a grammar tree where each node is an object, so parsing a large expression creates a deep object graph — memory-intensive and slow to evaluate. Modern alternatives: use a parsing library (ANTLR, PEG parsers) that produces a compact AST and separates grammar from evaluation; or use an existing expression language (SpEL, JEXL, Aviator) rather than building your own. Interpreter is appropriate only for very small, fixed grammars (e.g., a 5-operator calculator, a simple boolean rule engine) where the simplicity of the implementation outweighs the performance cost.

---

**Q: Memento vs Event Sourcing — same idea, different scale?**
**Short:** Memento snapshots one object's state locally, while Event Sourcing reconstructs state system-wide from an append-only event log.

Yes, and understanding the distinction is important. Memento captures and restores the state of a single object at interaction time (undo/redo in a text editor). Event Sourcing captures every state change across an entire system as an append-only event log, from which any past state can be reconstructed. Memento is a local, in-memory pattern; Event Sourcing is a distributed systems architecture. Both share the insight that storing history (rather than current state) enables time-travel. If you need Memento across a distributed system, you're building Event Sourcing.

---

## 13. Best Practices

1. **Name the cost before the benefit.** Each behavioral pattern adds an indirection. Use one only when the branches change on their own schedule or need their own tests. Three stable branches that fit on one screen stay a `switch`.
2. **Use the platform version first.** `Comparator` is Strategy, `Runnable` is Command, `@EventListener` is Observer, and `FileVisitor` is Visitor. Write your own version only when no framework owns the extension point.
3. **Keep strategies, visitors and observers stateless.** Spring beans and servlets are shared singletons. Per-call data goes in parameters or return values, never in instance fields.
4. **Give every chain a terminal handler.** A Chain of Responsibility with no default handler drops unmatched requests with no error. The last handler must process or reject, and a test must send a request that no other handler accepts.
5. **Bound every history.** Command undo stacks and Memento caretakers grow with each action. Set a maximum depth or a byte budget, and drop the oldest entries first.
6. **Unregister what you register.** An observer that outlives its owner is a heap leak. Tie each subscription to a lifecycle hook (`@PreDestroy`, `AutoCloseable`) or let the container manage it.
7. **Prefer sealed types for closed hierarchies.** For a hierarchy you own, a sealed interface plus a pattern-matching `switch` gives the compile-time check that Visitor and State were built to supply, with fewer classes.
8. **Make the State graph visible in one place.** Past about a dozen states, move the transitions into a table (`Map<State, Map<Event, State>>`) or a workflow engine so one file shows every legal edge.

---

## 14. Case Study

### Order service: State, Strategy, Observer and Command in one flow

An e-commerce order service handles 2,000 orders per minute at peak. Four behavioral patterns each own one concern:

| Concern | Pattern | Implementation |
|---------|---------|----------------|
| Order lifecycle (`CREATED`, `PAID`, `SHIPPED`, `DELIVERED`, `CANCELLED`) | State | `enum OrderState` with one method per event. An illegal event throws `IllegalStateException`. |
| Payment provider choice | Strategy | `Map<String, PaymentStrategy>` injected by Spring. Each provider is one `@Component`. |
| Side effects after a state change (email, inventory, analytics) | Observer | `@TransactionalEventListener(phase = AFTER_COMMIT)`. A listener never runs for a transaction that rolls back. |
| Operator actions (refund, re-ship) with audit and undo | Command | One command object per action, stored in an audit table with the operator id. |

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    api(["POST /orders/id/pay"]) --> st("OrderState.pay()<br/>State")
    st --> pay("PaymentStrategy<br/>Strategy")
    pay --> commit("DB commit")
    commit --> ev("OrderPaid event<br/>Observer")
    ev --> mail(["Email"])
    ev --> inv(["Inventory"])
    ops(["Operator refund"]) --> cmd("RefundCommand<br/>Command")
    cmd --> st

    class api,ops io
    class st mathOp
    class pay req
    class commit base
    class ev,cmd train
    class mail,inv io
```

The state check runs before the payment call, so a second `pay` on a `PAID` order fails fast and does not charge the card twice. The listeners run only after the commit. An email for a payment that later rolled back was the bug that moved the team from `@EventListener` to `@TransactionalEventListener`.

**What went wrong first.** The first version kept the lifecycle as a `String status` field and checked it with `if` statements in six services. A refund path skipped the check, so 0.3% of cancelled orders got refunds twice before the team moved every transition into `OrderState`. After the change, a new state (`PARTIALLY_REFUNDED`) needed edits to one enum and one test class.

**Why not more patterns.** The team did not add Mediator or Visitor. The four concerns above do not talk to each other except through the order record and the event. A Mediator would have become one more class that knows every service.
