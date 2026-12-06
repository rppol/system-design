# Design Pattern Comparisons - Master Reference

## 1. Concept Overview

This module compares the GoF design patterns that interviewers and reviewers most often confuse. The 1994 Gang of Four catalogue lists 23 patterns in three categories: 5 creational, 7 structural and 11 behavioral. Many of them share one shape, an object that holds a reference to an interface and delegates to it, so the class diagram alone rarely tells you which pattern you are looking at.

Each comparison file in this directory takes one confusable pair or trio and gives side-by-side UML, the same problem solved both ways, a key-differences table and interview Q&As. This page is the master reference: the full 23-pattern matrix, the relationship map, the quick selection guide and the index of the comparison files. Three companion files sit beside the pair files: [DecisionFlowchart.md](DecisionFlowchart.md) (a decision tree from problem to pattern, with costs), [PatternCombinations.md](PatternCombinations.md) (patterns that work together and patterns that clash) and [InterviewQuestions.md](InterviewQuestions.md) (50 graded interview questions).

The individual patterns live in their own pages under [creational](../creational/creational.md), [structural](../structural/structural.md) and [behavioral](../behavioral/behavioral.md). This module assumes you know each pattern and teaches how to tell them apart.

---

## 2. Intuition

> **One-line analogy**: Pattern comparisons are like knowing not just the tools in your toolbox but which job each one was designed for — a screwdriver and a drill both turn things, but they're not interchangeable.

**Mental model**: Many GoF patterns look structurally identical (Strategy and State both delegate to an interface; Decorator and Proxy both wrap an object). The confusion clears when you ask "what problem is this solving?" — Strategy swaps algorithms; State encodes lifecycle. Decorator adds behavior; Proxy controls access. The distinction always lives in intent, not structure.

**Why it matters**: Interviewers often deliberately present confusable patterns. Knowing their structural similarity AND the intent difference is the sign of genuine understanding versus memorization.

**Key insight**: When stuck between two patterns, ask: "Who controls the switch?" and "What changes over the object's lifetime?" The answers usually disambiguate immediately.

---

## 3. Core Principles

1. **Intent decides, structure does not.** Strategy and State, Decorator and Proxy, Composite and Decorator each have near-identical class diagrams. Name the problem first, then the pattern.
2. **Ask who controls the switch.** If the client chooses the variant, it is usually Strategy or Command. If the object changes its own variant in response to events, it is State.
3. **Ask what changes over the object's lifetime.** A Strategy field is set once and rarely changes. A State field changes on almost every call. A Decorator chain is fixed once it is built. A Proxy may create its subject late.
4. **Ask which axis of change the pattern makes cheap.** Abstract Factory makes a new family cheap and a new product type expensive. Visitor makes a new operation cheap and a new element type expensive. Pick the pattern whose cheap axis is the one your system actually changes along.
5. **Count the references.** One wrapped reference means Decorator or Proxy. A list of children means Composite. Two parallel hierarchies joined by a reference means Bridge.
6. **Check the platform before you hand-write.** The JDK, Spring and mature libraries already implement most of the 23 patterns. [DecisionFlowchart.md](DecisionFlowchart.md) lists where each one already exists.
7. **Prefer the simpler pattern when two fit.** A pattern adds at least one interface and one indirection. If a lambda, an enum or a plain method does the job, use it.

---

## 4. Types / Architectures / Strategies

The GoF taxonomy has two axes. **Category** says what the pattern is about: creating objects, composing them, or assigning behavior between them. **Scope** says how the variation is fixed: class scope uses inheritance, so the choice is made at compile time; object scope uses composition, so the choice can change at runtime.

### Master Comparison Matrix - All 23 GoF Patterns

| Pattern | Category | Intent | Scope | Key Mechanism |
|---------|----------|--------|-------|---------------|
| Abstract Factory | Creational | Create families of related objects | Object | Delegates to factory objects |
| Builder | Creational | Construct complex objects step by step | Object | Separates construction from representation |
| Factory Method | Creational | Define interface for object creation | Class | Subclasses decide which class to instantiate |
| Prototype | Creational | Clone existing objects | Object | Copies an existing object |
| Singleton | Creational | Ensure only one instance exists | Object | Controls instance creation |
| Adapter | Structural | Convert interface to another | Class/Object | Wraps an object/class with a new interface |
| Bridge | Structural | Separate abstraction from implementation | Object | Composition over inheritance |
| Composite | Structural | Tree structure of objects | Object | Recursive composition |
| Decorator | Structural | Add responsibilities dynamically | Object | Wraps object, adds behavior |
| Facade | Structural | Simplified interface to subsystem | Object | Delegates to subsystem objects |
| Flyweight | Structural | Share fine-grained objects | Object | Shared state between many small objects |
| Proxy | Structural | Surrogate or placeholder | Object | Wraps object, controls access |
| Chain of Responsibility | Behavioral | Pass request along handler chain | Object | Linked list of handlers |
| Command | Behavioral | Encapsulate request as object | Object | Encapsulates action + receiver |
| Interpreter | Behavioral | Language grammar interpretation | Class | Composite of terminal/nonterminal expressions |
| Iterator | Behavioral | Sequential access to collection | Object | Cursor over aggregate |
| Mediator | Behavioral | Centralize object communication | Object | Central hub coordinates colleagues |
| Memento | Behavioral | Capture and restore object state | Object | Originator/Caretaker/Memento trio |
| Observer | Behavioral | Notify dependents of state change | Object | Subject notifies list of observers |
| State | Behavioral | Alter behavior when state changes | Object | Delegates to current state object |
| Strategy | Behavioral | Encapsulate interchangeable algorithms | Object | Delegates to strategy object |
| Template Method | Behavioral | Define algorithm skeleton in base class | Class | Inheritance, hook methods |
| Visitor | Behavioral | Add operations without changing classes | Object | Double dispatch |

### Comparison files in this directory

Each file below resolves one confusion. The last column names the axis that separates the patterns.

| File | Patterns Compared | Core Confusion |
|------|-------------------|----------------|
| [Strategy_vs_State.md](Strategy_vs_State.md) | Strategy vs State | Both delegate to an object; differ in *who* drives change |
| [Factory_vs_AbstractFactory_vs_Builder.md](Factory_vs_AbstractFactory_vs_Builder.md) | Factory Method vs Abstract Factory vs Builder | All create objects; differ in complexity and structure |
| [Adapter_vs_Bridge_vs_Facade.md](Adapter_vs_Bridge_vs_Facade.md) | Adapter vs Bridge vs Facade | All wrap; differ in intent and timing |
| [Decorator_vs_Proxy.md](Decorator_vs_Proxy.md) | Decorator vs Proxy | Both wrap objects; differ in purpose |
| [Observer_vs_Mediator.md](Observer_vs_Mediator.md) | Observer vs Mediator | Both handle communication; differ in topology |
| [Command_vs_Strategy.md](Command_vs_Strategy.md) | Command vs Strategy | Both encapsulate behavior; differ in purpose |
| [Template_vs_Strategy.md](Template_vs_Strategy.md) | Template Method vs Strategy | Both vary steps; inheritance vs composition |
| [Composite_vs_Decorator.md](Composite_vs_Decorator.md) | Composite vs Decorator | Both use recursive composition |
| [ChainOfResponsibility_vs_Command.md](ChainOfResponsibility_vs_Command.md) | Chain of Responsibility vs Command | Both handle requests |
| [Singleton_vs_DI_Container.md](Singleton_vs_DI_Container.md) | Singleton pattern vs DI container singleton scope | Both give one shared instance; differ in who enforces uniqueness |
| [Visitor_vs_PatternMatching.md](Visitor_vs_PatternMatching.md) | Visitor vs sealed types plus `switch` | Both dispatch on type; differ in whether the hierarchy stays open |

---

## 5. Architecture Diagrams

### Pattern Relationship Map

```mermaid
flowchart LR
    classDef base   fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef frozen fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef mathOp fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold

    subgraph CR["CREATIONAL"]
        direction TB
        FM["Factory Method"] -->|often used inside| AF["Abstract Factory<br/>(one factory per product family)"]
        BLD["Builder<br/>complex object construction"]
        PRO["Prototype<br/>clone-based creation"]
        SIN["Singleton<br/>single instance"]
    end

    subgraph ST["STRUCTURAL"]
        direction TB
        ADP["Adapter<br/>wraps incompatible interface (retrofit)"]
        BRI["Bridge<br/>separates abstraction + implementation"]
        FAC["Facade<br/>simplifies subsystem"]
        DEC["Decorator<br/>wraps, adds behavior (stackable)"]
        PRX["Proxy<br/>wraps, controls access"]
        CMP["Composite<br/>composes tree structures (part-whole)"]
        FLY["Flyweight<br/>shares many fine-grained objects"]
    end

    subgraph BE["BEHAVIORAL"]
        direction TB
        STR["Strategy<br/>choose algorithm at runtime"]
        STA["State<br/>behavior changes with state"]
        TM["Template Method<br/>fixed skeleton, variable steps"]
        CMD["Command<br/>encapsulate action as object"]
        COR["Chain of Responsibility<br/>pass request along chain"]
        OBS["Observer<br/>event notification (1-to-many)"]
        MED["Mediator<br/>centralize communication (many-to-many)"]
        ITR["Iterator<br/>traverse collection"]
        MEM["Memento<br/>undo/snapshot"]
        VIS["Visitor<br/>add ops without modifying classes"]
        INT["Interpreter<br/>parse/execute grammar"]
    end

    SIN -.->|often combined with| FM
    STA -.->|looks like| STR

    class FM,AF,BLD,PRO,SIN base
    class ADP,BRI,FAC,DEC,PRX,CMP,FLY frozen
    class STR,STA,TM,CMD,COR,OBS,MED,ITR,MEM,VIS,INT mathOp
```

*Patterns cluster by GoF category — gold for Creational, purple for Structural, orange for Behavioral. The two dashed edges are the classic look-alike traps: Singleton is frequently paired with Factory Method, and State's structure is often confused with Strategy's — exactly the pairs the comparison table below digs into.*

---

## 6. How It Works - Detailed Mechanics

### Quick Selection Guide

```mermaid
flowchart LR
    classDef io     fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef base   fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef frozen fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef mathOp fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold

    ROOT(["What do you<br/>need to do?"]) --> CAT_CR(["CREATE objects"])
    ROOT --> CAT_ST(["STRUCTURE classes"])
    ROOT --> CAT_BE(["DEFINE behavior"])

    CAT_CR -->|"type varies by subclass"| QFM(["Factory Method"])
    CAT_CR -->|"families of related objects"| QAF(["Abstract Factory"])
    CAT_CR -->|"many optional parts"| QBLD(["Builder"])
    CAT_CR -->|"copy an existing object"| QPRO(["Prototype"])
    CAT_CR -->|"only one instance ever"| QSIN(["Singleton"])

    CAT_ST -->|"incompatible interfaces"| QADP(["Adapter"])
    CAT_ST -->|"separate abstraction / impl"| QBRI(["Bridge"])
    CAT_ST -->|"add behavior at runtime"| QDEC(["Decorator"])
    CAT_ST -->|"simplify a subsystem"| QFAC(["Facade"])
    CAT_ST -->|"tree, part-whole"| QCMP(["Composite"])
    CAT_ST -->|"control access"| QPRX(["Proxy"])
    CAT_ST -->|"share many small objects"| QFLY(["Flyweight"])

    CAT_BE -->|"swap algorithms at runtime"| QSTR(["Strategy"])
    CAT_BE -->|"behavior changes with state"| QSTA(["State"])
    CAT_BE -->|"skeleton, variable steps"| QTM(["Template Method"])
    CAT_BE -->|"undo-able operations"| QCMD(["Command"])
    CAT_BE -->|"event notifications"| QOBS(["Observer"])
    CAT_BE -->|"many-to-many communication"| QMED(["Mediator"])
    CAT_BE -->|"pass request along a chain"| QCOR(["Chain of<br/>Responsibility"])
    CAT_BE -->|"traverse a collection"| QITR(["Iterator"])
    CAT_BE -->|"save / restore state"| QMEM(["Memento"])
    CAT_BE -->|"add ops without<br/>modifying classes"| QVIS(["Visitor"])

    class ROOT io
    class CAT_CR,QFM,QAF,QBLD,QPRO,QSIN base
    class CAT_ST,QADP,QBRI,QDEC,QFAC,QCMP,QPRX,QFLY frozen
    class CAT_BE,QSTR,QSTA,QTM,QCMD,QOBS,QMED,QCOR,QITR,QMEM,QVIS mathOp
```

*Triage first by job type (colors matching the relationship map above), then follow the branch whose condition matches your situation to the recommended pattern. The checklists below spell out the same 22 rules in prose — use whichever you scan faster.*

### "I need to CREATE objects"
- Single object, type varies by subclass -> **Factory Method**
- Families of related objects -> **Abstract Factory**
- Complex object with many optional parts -> **Builder**
- Copy an existing object -> **Prototype**
- Only one instance ever -> **Singleton**

### "I need to STRUCTURE classes/objects"
- Make incompatible interfaces work together -> **Adapter**
- Separate abstraction from implementation -> **Bridge**
- Add behavior dynamically at runtime -> **Decorator**
- Simplify a complex subsystem -> **Facade**
- Tree structure (part-whole) -> **Composite**
- Control access to an object -> **Proxy**
- Share many small objects -> **Flyweight**

### "I need to define BEHAVIOR / communication"
- Swap algorithms at runtime -> **Strategy**
- Behavior changes with object state -> **State**
- Skeleton algorithm with variable steps -> **Template Method**
- Undo-able operations -> **Command**
- Event notifications -> **Observer**
- Decouple many-to-many communication -> **Mediator**
- Pass request along a chain -> **Chain of Responsibility**
- Traverse a collection -> **Iterator**
- Save and restore state -> **Memento**
- Add operations to class hierarchy without modifying it -> **Visitor**

### Worked triage: order lifecycle with an audit log

Requirement: "An order moves through Placed, Paid, Shipped and Delivered. Each status allows different operations, and the support team wants an audit log of every operation so it can reverse a wrong one."

1. Triage by job type. Nothing is being created or wrapped, so this is behavior.
2. Ask who controls the switch. The order moves itself from Paid to Shipped when a shipment event arrives. The client does not pick the status, so this is State, not Strategy.
3. Ask what else is needed. "Audit log" and "reverse a wrong one" are the Command signals: each operation becomes an object with `execute()` and `undo()`.
4. Check the combination. State plus Command is a standard pairing ([PatternCombinations.md](PatternCombinations.md), section 8): the current state decides which commands are legal, and each command triggers the transition.

Result: 4 state classes (or 4 enum constants) plus 1 command class per operation. A Strategy-based design would have the same class count but no rule that stops an order jumping from Placed straight to Delivered.

---

## 7. Real-World Examples

| Confusion | Where it shows up in real code | Correct reading |
|-----------|-------------------------------|-----------------|
| Decorator vs Proxy | `BufferedInputStream` vs Spring `@Transactional` | The stream changes what `read()` returns (Decorator). The transaction proxy changes only when and how the method runs (Proxy) |
| Strategy vs State | `Comparator` passed to `List.sort` vs a TCP connection's `LISTEN` to `ESTABLISHED` moves | The caller picks the comparator (Strategy). The protocol moves the connection (State) |
| Adapter vs Facade | `InputStreamReader` vs Spring `JdbcTemplate` | One byte stream translated to characters (Adapter). A whole JDBC workflow behind one call (Facade) |
| Composite vs Decorator | `java.awt.Container` vs `Collections.unmodifiableList` | A container holds many children (Composite). The wrapper holds one list (Decorator) |
| Singleton vs DI scope | `Runtime.getRuntime()` vs a Spring `@Service` bean | One JVM process (pattern). One bean per application context, built by the container (scope) |
| Visitor vs pattern matching | `java.nio.file.FileVisitor` vs `switch` over a `sealed interface ApiResult` | Open, runtime-discovered data (Visitor). A closed set the service owns (pattern matching) |

### Pattern Frequency in Real Systems

| Frequency | Patterns |
|-----------|----------|
| Very Common | Singleton, Factory Method, Observer, Strategy, Decorator, Facade |
| Common | Builder, Adapter, Proxy, Command, Iterator, Template Method |
| Moderate | Abstract Factory, Composite, State, Chain of Responsibility, Mediator |
| Less Common | Bridge, Flyweight, Prototype, Memento, Visitor, Interpreter |

---

## 8. Tradeoffs

The cost of a confusion is the capability the wrong pattern does not give you.

| You chose | When you needed | What you lose |
|-----------|-----------------|---------------|
| Strategy | State | Nothing stops an illegal transition; the client must remember to swap the object after each event |
| State | Strategy | Extra transition logic and a Context reference in every variant, for a choice the client makes once |
| Decorator | Proxy | The wrapper cannot defer creation or skip the call, so lazy loading and access checks leak into callers |
| Proxy | Decorator | Readers expect transparent access control and miss that the result is changed |
| Abstract Factory | Factory Method | N factory classes and M product interfaces for one product that varies by subclass |
| Bridge | Adapter | A second hierarchy and a runtime wiring step to fix one legacy class |
| Observer | Mediator | Peer-to-peer wiring grows toward n(n-1) links, and update cascades have no single place to stop them |
| Mediator | Observer | A central class that every change must touch, for a one-to-many broadcast that needed only a listener list |
| Template Method | Strategy | Runtime switching, independent testing of a step, and the subclass's only inheritance slot |
| Hand-written Singleton | DI singleton scope | Test isolation, named second instances and container lifecycle hooks |
| Visitor | Sealed types plus `switch` | Compile-time exhaustiveness and the `accept`/`visit` boilerplate you did not need |
| Sealed types plus `switch` | Visitor | Third-party extension of the hierarchy, which `permits` forbids by design |

---

## 9. When to Use / When NOT to Use

**Use this module when:**
- Two patterns both seem to fit a design and you need a test that separates them.
- A code review names a class `XxxDecorator`, `XxxStrategy` or `XxxProxy` and you suspect the name does not match what it does.
- You prepare for an interview round that asks "what is the difference between X and Y".
- You refactor code that uses one pattern where another was needed, and you need to explain the cost.

**Do NOT reach for a pattern at all when:**
- One implementation exists and no second one is planned. An interface with one class is indirection with no payoff.
- A lambda does the job. `Comparator`, `Runnable` and `Function` are Strategy and Command without the class count.
- An `enum` with per-constant behavior covers a small, fixed state machine.
- The platform already provides it: let the DI container own singletons, let Spring AOP generate proxies, let the servlet filter chain be your Chain of Responsibility.

---

## 10. Common Pitfalls

1. **Order lifecycle modeled as Strategy.** A team models order status as interchangeable `OrderStatusStrategy` objects that the service layer sets with `setStrategy()`. A retry path sets `DeliveredStrategy` on an order that never shipped, and the refund flow later trusts that status. The fix is State: each status object decides its own legal next status, and `PlacedState` has no path to `Delivered`. See [Strategy_vs_State.md](Strategy_vs_State.md).
2. **Singleton test pollution that appears after a build change.** A hand-written `RequestCounter.getInstance()` keeps a static count. The suite is green while the build forks a new JVM per test class (Surefire `reuseForks=false`). Someone switches to the default `forkCount=1`, `reuseForks=true`, which runs every test class in one JVM, and tests start failing by order. The fix is a constructor-injected, container-scoped bean. See [Singleton_vs_DI_Container.md](Singleton_vs_DI_Container.md).
3. **A Proxy that does not proxy.** A `@Transactional` method called from another method of the same bean runs with no transaction, because the call never passes through the Spring proxy. Treating the annotation as a Decorator baked into the class hides this. The fix is to call through the proxy (move the method to another bean) or use `TransactionTemplate`. See [Decorator_vs_Proxy.md](Decorator_vs_Proxy.md).
4. **Abstract Factory on the wrong axis.** A UI toolkit adds a new widget type every sprint but only ever ships two themes. Every new widget edits every concrete factory. Abstract Factory makes new families cheap, and this team needed new products to be cheap. See [Factory_vs_AbstractFactory_vs_Builder.md](Factory_vs_AbstractFactory_vs_Builder.md).
5. **Event spaghetti from Observer everywhere.** Services publish and subscribe to each other's events until nobody can say what one `OrderPlaced` event triggers. A Mediator or an explicit orchestrator restores one place to read the routing. See [Observer_vs_Mediator.md](Observer_vs_Mediator.md).
6. **A `default` branch on a sealed `switch`.** A new subtype falls into `default` and throws "unreachable" in production instead of failing the build. Remove the `default` so the compiler checks exhaustiveness. See [Visitor_vs_PatternMatching.md](Visitor_vs_PatternMatching.md).

---

## 11. Technologies & Tools

| Tool | Patterns it already implements | Use it to |
|------|-------------------------------|-----------|
| Spring Framework | Singleton scope, Factory Method (`@Bean`, `FactoryBean`), Template Method (`JdbcTemplate` callbacks), Observer (`ApplicationEventPublisher`) | Replace hand-written Singletons and factories with container-managed beans |
| Spring AOP | Proxy (JDK dynamic proxies or CGLIB subclasses around beans) | Add transactions, security and caching as Proxies instead of hand-written wrappers |
| Google Guice | Singleton scope (`@Singleton`), Factory (`Provider<T>`) | Get DI scopes without Spring |
| Jakarta CDI | Singleton-like scope (`@ApplicationScoped`), Observer (`@Observes`), Decorator (`@Decorator`) | Use the standard Jakarta EE container patterns |
| Lombok | Builder (`@Builder`), Decorator-style delegation (`@Delegate`) | Generate Builder and delegation code instead of writing it |
| Byte Buddy | Proxy (runtime class generation) | Build dynamic proxies for classes, not only interfaces |
| Resilience4j | Decorator (`Decorators.ofSupplier`), State (circuit breaker `CLOSED`, `OPEN`, `HALF_OPEN`) | Stack retry, rate limit and circuit breaker around a call |
| ANTLR | Interpreter and Visitor (generated parse-tree visitors and listeners) | Replace a hand-written Interpreter once the grammar passes about ten rules |
| ArchUnit | None; it tests structure | Fail the build when code breaks a pattern rule, such as a direct `getInstance()` call from a service class |

---

## 12. Interview Questions with Answers

**Q: When two GoF patterns look structurally identical, what question should you ask to disambiguate them?**
**Short:** Ask what problem is being solved — intent, not structure, always disambiguates confusable patterns.

Strategy and State both delegate to an interface and look nearly the same in UML, as do Decorator and Proxy. The structural similarity is a red herring; the real distinction always lives in intent. Strategy swaps algorithms chosen externally; State encodes an object's own lifecycle. Decorator adds behavior; Proxy controls access. Interviewers deliberately present confusable patterns to test whether you understand intent or just memorized diagrams.

**Q: What does this module's commonly-confused-pairs table imply about the difference between Decorator and Proxy at a glance?**
**Short:** Decorator adds behavior; Proxy controls access — the pairing appears in the file's own commonly-confused-pairs table.

The master file's table of commonly confused pairs lists `Decorator_vs_Proxy.md` with the core confusion "Both wrap objects; differ in purpose" — decoration enriches what an object does, while a proxy gates or intercepts access to it without necessarily changing its behavior. This file doesn't resolve the pair itself; it exists specifically to route you to the dedicated comparison file for the full treatment, which is the master file's role for every pair it lists.

**Q: Why does the master file list Observer vs Mediator as differing in "topology" specifically?**
**Short:** Observer is one-to-many broadcast; Mediator is many-to-many coordination through a central hub — different network shapes.

Both patterns manage communication between objects, but the master file's confusion summary singles out topology as the axis that separates them: Observer connects one subject outward to many independent observers (a star from the subject), while Mediator centralizes many-to-many communication through a hub so that peer objects never reference each other directly. This framing — "topology," not "purpose" — is a distinct disambiguation angle from the intent-based framing used for Decorator vs Proxy.

**Q: Per the master matrix, what is shared between Chain of Responsibility and Command that makes them a commonly confused pair?**
**Short:** Both handle requests as first-class concerns, but CoR routes them while Command encapsulates them for later execution.

The matrix lists Chain of Responsibility's Key Mechanism as "Linked list of handlers" and Command's as "Encapsulates action + receiver" — both are Behavioral, Object-scoped patterns that involve a "request" as a central concept, which is exactly why they get grouped as a commonly confused pair in the file's own table ("Both handle requests"). The dedicated `ChainOfResponsibility_vs_Command.md` file resolves the confusion along the ROUTING (who handles it) versus ENCAPSULATION (what is the request, can it be reversed) axis.

**Q: How would you use the Master Comparison Matrix to justify choosing Bridge over Adapter in a design review?**
**Short:** Point to Bridge's Intent ("separate abstraction from implementation") versus Adapter's ("convert interface to another").

The matrix rows for Adapter and Bridge share Category (Structural) and Scope (Class/Object for Adapter, Object for Bridge), but their Intent column differs sharply: Adapter's is retrofitting compatibility between an existing interface and what a client expects, while Bridge's is deliberately separating two independent hierarchies (abstraction and implementation) so both can vary. In a design review, citing that Intent difference — plus the timing distinction from `Adapter_vs_Bridge_vs_Facade.md` (retrofit vs. upfront design) — is the concrete justification for picking one over the other.

**Q: Why does DecisionFlowchart.md caution that "if two leaves seem equally applicable, pick the simpler pattern"?**
**Short:** Patterns are tools for a problem, not goals in themselves — the simplest pattern that fits should win.

This principle, stated in that file's Intuition section, guards against over-engineering: when a design ambiguously fits two patterns (e.g., a single hook could be Template Method or a trivial Strategy), adding the more complex machinery buys nothing if the simpler one solves the actual problem. Code that works and reads clearly beats code that is theoretically "more correct" by pattern-purity standards. This is the same philosophy echoed in the anti-pattern warnings elsewhere in this directory (Factory for Simple Objects, Strategy When Template Method Is Enough).

**Q: What is the Golden Hammer anti-pattern in the context of this file's pattern-selection philosophy?**
**Short:** Golden Hammer is using the patterns you already know regardless of whether they actually fit the problem.

The file frames pattern selection as starting from the problem, not the solution — a decision framework that answers "what am I trying to do" before naming a pattern. Golden Hammer is the failure mode of skipping that framework and instead reaching for a familiar pattern (often Singleton or Factory) out of habit, whether or not it's the best structural fit. The antidote is the same three-question triage (creation/structure/behavior, who varies, runtime vs compile time) the file recommends throughout.

**Q: According to the Quick Reference Card in DecisionFlowchart.md, what are the key participants shared between Command and Memento, and why does that matter for undo/redo?**
**Short:** Command has Invoker/Receiver while Memento has Originator/Caretaker — combined, they give both the action and a state snapshot.

Command's participants (Command, ConcreteCommand, Invoker, Receiver) capture WHAT operation happened and who it targets, while Memento's (Originator, Memento, Caretaker) capture a snapshot of state that can be restored. Neither alone gives complete undo/redo: Command's `undo()` may not always be able to reverse an operation purely algorithmically, so pairing it with a Memento snapshot as a fallback restore mechanism is a standard combination the file cross-references in its own comparison directory.

**Q: Per the matrix, which patterns are Class-scoped rather than Object-scoped, and what does that distinction mean?**
**Short:** Factory Method, Interpreter, Template Method and the class form of Adapter are Class-scoped: inheritance fixes their variation point at compile time.

Class scope in the GoF taxonomy means the pattern's relationships are established through inheritance and fixed at compile time (subclassing), whereas Object scope means relationships are established at runtime through composition and can change dynamically. Factory Method varies which subclass creates an object; Template Method varies which subclass overrides algorithm steps; Interpreter's grammar hierarchy is a fixed class structure. Adapter is listed as Class/Object because its class-adapter form (`extends Adaptee implements Target`) uses inheritance while its object-adapter form uses composition. Every other pattern in the 23 is Object-scoped, which is why composition-based patterns dominate the "prefer composition over inheritance" conversation.

**Q: What does it mean that Interpreter and Template Method are both Class-scoped but solve completely different problems?**
**Short:** Class scope only describes the mechanism (compile-time inheritance); it says nothing about what problem the pattern solves.

Both patterns fix relationships via inheritance at compile time rather than runtime composition, which is what "Class" scope means in the matrix. But Interpreter's intent is language grammar interpretation via a composite of terminal/nonterminal expressions, while Template Method's intent is defining an algorithm's skeleton with overridable steps — entirely unrelated problem domains. This shows why Scope alone is never sufficient for pattern selection; it's a mechanism classification, not an intent classification, and the two must be read together.

**Q: According to the Master Comparison Matrix, which column distinguishes Composite from Facade, given that both are Structural and Object-scoped?**
**Short:** Both are Object-scoped, but their Key Mechanism differs — Composite recursively composes, Facade delegates to a subsystem.

The Matrix lists both Composite and Facade as `Structural` category with `Object` scope, so scope alone doesn't separate them. The distinguishing column is Key Mechanism: Composite's is "Recursive composition" (building a tree), while Facade's is "Delegates to subsystem objects" (flattening access to existing objects, no tree). This is a good illustration of why the Matrix's Scope column alone is insufficient for pattern selection — Intent and Key Mechanism carry the real signal.

**Q: Which patterns does the Pattern Frequency table rank as "Very Common" in real systems?**
**Short:** Singleton, Factory Method, Observer, Strategy, Decorator, and Facade rank as very common.

These six patterns appear across virtually every nontrivial codebase: Singleton for shared resources, Factory Method for object creation flexibility, Observer for event-driven UI and pub/sub, Strategy for swappable algorithms, Decorator for I/O and cross-cutting behavior, and Facade for simplifying subsystem APIs. Contrast this with the "Less Common" tier (Bridge, Flyweight, Prototype, Memento, Visitor, Interpreter), which solve narrower problems that arise less frequently in day-to-day application code. This frequency ranking is a useful prioritization guide for what to study deepest before an interview.

**Q: How does the Quick Selection Guide's three-branch root question help before naming a specific pattern?**
**Short:** It first asks whether you need to CREATE objects, STRUCTURE classes, or DEFINE behavior, then narrows within that category.

Rather than jumping straight to "is this Strategy or State," the guide's root question — CREATE, STRUCTURE, or DEFINE behavior — filters out roughly two-thirds of the 23 patterns immediately, since each pattern belongs to exactly one GoF category. Only after committing to a category do the more granular disambiguating questions (families vs. single object, tree vs. wrapper, algorithm vs. lifecycle) apply. This two-stage triage mirrors how the file recommends starting from the problem rather than a remembered pattern name.

**Q: What are the two dashed "looks like" edges in the pattern relationship map, and why do they matter?**
**Short:** Singleton is often paired with Factory Method, and State's structure is frequently confused with Strategy's.

The relationship map marks `SIN -.->|often combined with| FM` and `STA -.->|looks like| STR` as dashed edges distinct from the solid composition/usage edges elsewhere in the diagram. The Singleton-Factory Method pairing is a common COMBINATION (a factory that also enforces one instance), while the State-Strategy edge is a common CONFUSION (near-identical structure, different intent) — the diagram deliberately uses dashed lines to flag both as traps worth double-checking, not endorsements to blindly combine or conflate them.

**Q: Given the "Commonly Confused Pairs" table's coverage, which pattern pair is notably absent from a dedicated comparison file in this directory?**
**Short:** Visitor and Iterator are not paired with a dedicated file despite both traversing structures, unlike the eleven comparisons that are.

The directory documents eleven dedicated comparison files (Strategy vs State, Factory family, Adapter/Bridge/Facade, Decorator vs Proxy, Observer vs Mediator, Command vs Strategy, Template vs Strategy, Composite vs Decorator, CoR vs Command, Singleton vs DI Container, Visitor vs Pattern Matching), but Visitor and Iterator — both of which traverse an object structure and are commonly confused in practice — have no dedicated file here. Recognizing which confusable pairs the directory does and doesn't cover is itself useful: it tells you which distinctions the rest of this reference material assumes you already understand.

---

## 13. Best Practices

- **Name classes for what they do, not for the pattern you meant.** If removing a wrapper changes only whether or when a call runs, call it a Proxy, even if it started life as a Decorator.
- **Write the "who switches" test into the design doc.** One sentence ("the client selects the algorithm" or "the object moves itself on events") settles most Strategy and State debates before code exists.
- **Put the variation axis in writing before you pick Abstract Factory or Visitor.** State which axis grows (families or product types, operations or element types) and check it against the last six months of changes.
- **Prefer container scopes to hand-written Singletons.** Keep `getInstance()` for stateless flyweights, enum constants and true one-of-a-kind resources such as `Runtime`.
- **Prefer sealed types plus exhaustive `switch` for a closed hierarchy you own.** Never add a `default` branch to it. Keep Visitor for hierarchies other code must extend.
- **Cap Decorator depth.** Past three or four layers, move to an explicit pipeline or Chain of Responsibility so the order lives in one place.
- **Keep a Mediator thin.** It decides who to notify, never what the notified component does internally.
- **Read the comparison file before the pattern page in an interview drill.** The difference between two patterns is what interviewers grade; the definition of one is assumed.

---

## 14. Case Study

### Payment checkout module refactor

A checkout module in a mid-sized e-commerce service had four classes that each used the wrong pattern for its job.

| Class | Pattern used | Problem seen | Pattern needed | Change |
|-------|--------------|--------------|----------------|--------|
| `PaymentGatewayFactory.getInstance()` | Hand-written Singleton | Integration tests passed alone and failed in one shared JVM | DI singleton scope | Constructor-injected `PaymentGatewayFactory` bean |
| `OrderStatusStrategy` with `setStrategy()` | Strategy | Orders reached `Delivered` without `Shipped` after retries | State | `OrderState` classes that own their legal transitions |
| `CachingPaymentDecorator` | Decorator | Reviewers assumed it changed results; it only skipped repeat calls | Proxy | Renamed `CachingPaymentProxy`; behavior unchanged |
| `PaymentEventBus` with every service subscribed to every other | Observer | One `PaymentCaptured` event triggered 9 handlers in no fixed order | Mediator | `CheckoutOrchestrator` that calls inventory, ledger and email in a fixed order |

**What the team checked for each class:** who controls the switch, how many references the wrapper holds, which axis of change grows, and whether the platform already provides the pattern. None of the four changes added a pattern. Two removed one (the Singleton and the event mesh), one replaced one (Strategy to State), and one only renamed a class.

**Takeaway:** most pattern bugs in production are confusions between two patterns, not missing patterns. The comparison files in this directory are organized around exactly those confusions.
