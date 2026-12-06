# Design Principles

General-purpose design principles that apply across all layers of software — not tied to a specific pattern or framework.

---

## 1. Concept Overview

| Principle | Abbreviation | Core Rule | File |
|-----------|-------------|-----------|------|
| Don't Repeat Yourself | DRY | Every piece of knowledge has one authoritative representation | [DRY.md](DRY.md) |
| Keep It Simple, Stupid | KISS | Favor the simplest solution that works | [KISS.md](KISS.md) |
| You Aren't Gonna Need It | YAGNI | Don't build for hypothetical future requirements | [YAGNI.md](YAGNI.md) |
| Law of Demeter | LoD | Only talk to your immediate friends | [LawOfDemeter.md](LawOfDemeter.md) |
| Composition over Inheritance | CoI | Prefer has-a relationships over is-a for code reuse | [Composition_over_Inheritance.md](Composition_over_Inheritance.md) |
| Program to Interface | PtI | Depend on abstractions, not concretions | [ProgramToInterface.md](ProgramToInterface.md) |
| General Responsibility Assignment Software Patterns, plus connascence | GRASP | Give each responsibility to the class that has the information, and keep coupling weak and local | [GRASP.md](GRASP.md) |
| Tell-Don't-Ask, Command-Query Separation, Least Astonishment, Postel's Law, Separation of Concerns, Fail-Fast, Parse Don't Validate | Beyond SOLID | The principles interviewers name after SOLID | [PrinciplesBeyondSolid.md](PrinciplesBeyondSolid.md) |

---

## 2. Intuition

Design principles are the building codes of software: DRY says don't wire the same circuit twice; KISS says use a light switch, not a home automation system; YAGNI says don't install an elevator in a one-story building; LoD says don't reach through a wall to flip someone else's switch.

---

## 3. Core Principles

### The question each principle asks

```
Principle   Core Question to Ask
----------  -------------------------------------------------------
DRY         "If this rule changed, how many files would I touch?"
KISS        "Is there a simpler solution that solves the current problem?"
YAGNI       "Do I have a concrete use case for this right now?"
LoD         "Am I reaching through an object I didn't directly receive?"
CoI         "Am I inheriting methods I don't want callers to call?"
PtI         "Would I ever inject a different implementation here?"
```

When two principles conflict, the tiebreaker is usually: **reversibility**. Choose whichever option is easier to change later. Simple and concrete (KISS/YAGNI) is usually more reversible than a premature abstraction — because you can always extract an abstraction when you have a second use case, but you can't easily dismantle a load-bearing wrong abstraction.

### Relationship to SOLID

These principles are the informal precursors to SOLID. Understanding the mapping reveals why SOLID is not arbitrary.

| Design Principle | SOLID Equivalent |
|-----------------|-----------------|
| DRY | SRP — one place for each responsibility prevents the duplication that arises when responsibilities leak across classes |
| Program to Interface | DIP — Dependency Inversion Principle is the formal statement of PtI: high-level modules must not depend on low-level modules; both depend on abstractions |
| Composition over Inheritance | OCP + LSP — CoI enables extension without modification (OCP); it also sidesteps LSP violations that arise when a subclass cannot fully substitute for its parent |
| Law of Demeter | ISP — narrow interfaces reduce the depth of coupling; if an interface is narrow, callers cannot reach through it to transitive dependencies |
| KISS | All of SOLID — overly complex patterns (deep inheritance trees, unnecessary factories, chain-of-responsibility where a simple if-statement would do) violate KISS without producing SOLID benefits |

---

## 4. Types / Architectures / Strategies

### Principle violations by severity

Not all violations are equal. This table helps triage which violations to fix first in a code review.

| Principle | Low-Severity Violation | High-Severity Violation |
|-----------|----------------------|------------------------|
| DRY | Two utility methods with identical formatting logic | Business rule (discount calculation) duplicated across service and DB trigger — they drift independently |
| KISS | A factory where a simple `new` call would do | A microservice architecture for a 200-request-per-day internal tool |
| YAGNI | An unused config flag | A full plugin framework built for a single hard-coded use case |
| LoD | One extra `.get()` in a utility method | `controller.getService().getRepository().getDb().query()` in every controller method |
| CoI | A small convenience subclass with no behavioral override | A 6-level inheritance hierarchy where leaf classes break LSP |
| PtI | A concrete type used in a private method | A concrete `MySQLDatabase` reference in a public API contract |

---

## 5. Architecture Diagrams

### Principle interaction map

Understanding where principles reinforce each other — and where they create tension — is the mark of senior engineering judgment.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    DRY((DRY)) -->|"tension: extract now<br/>vs wait for 3rd occurrence"| YAGNI((YAGNI))
    KISS((KISS)) -->|"tension: overhead<br/>vs testability"| PTI((PtI))
    LOD((LoD)) -->|"apparent conflict:<br/>same object, not a violation"| FLUENT(["Fluent API"])
    COI((CoI)) -->|"partnership:<br/>field typed as interface"| PTI
    DRY -->|"partnership:<br/>one place, one reason to change"| SRP(["SRP (SOLID)"])

    class DRY,YAGNI,KISS,PTI,LOD,COI base
    class FLUENT,SRP frozen
```

Gold nodes are the six principles from this page; purple nodes are the outside concepts they interact with (a fluent builder, and SOLID's SRP). Edge labels name the relationship — tension, apparent conflict, or partnership — matching the prose below.

**Tensions:**

DRY vs YAGNI — DRY pushes you to extract shared logic immediately; YAGNI says wait for the third occurrence. Extracting prematurely (DRY) creates a shared abstraction that couples two pieces of code that may evolve independently. YAGNI wins at the first duplication; DRY wins at the third.

KISS vs Program-to-Interface — Abstractions add cognitive overhead (every interface a new developer must understand is a cost). PtI makes code testable and extensible. Resolution: PtI is justified when there is a realistic second implementation or when test doubles are needed; otherwise KISS wins.

**Apparent conflict:**

Law of Demeter vs Fluent API — `builder.setA().setB().setC()` looks like chaining through objects, but each call returns `this` — the same object — so LoD is not violated. LoD is about reaching through different objects; fluent builders stay on one object.

**Partnerships:**

Composition-over-Inheritance + Program-to-Interface — natural partners. CoI says "use a has-a relationship for code reuse"; PtI says "the thing you have should be an interface, not a concrete class." Together they produce the canonical flexible design unit: a field typed as an interface, injected at construction.

DRY + SOLID SRP — together prevent the "one class does everything" problem. SRP ensures each class has one reason to change; DRY ensures that one responsibility lives in exactly one place. Violating either produces the same smell: a change to one business rule ripples across many files.

---

## 6. How It Works: Detailed Mechanics

### DRY Violation — Duplicated Discount Logic

```java
// BROKEN: discount logic duplicated in two places
public class OrderService {
    public double calculateTotal(Order order) {
        double discount = 0;
        if (order.getCustomer().isPremium()) {
            discount = order.getSubtotal() * 0.10;
        }
        return order.getSubtotal() - discount;
    }
}

public class InvoiceService {
    public double calculateInvoiceTotal(Order order) {
        double discount = 0;
        if (order.getCustomer().isPremium()) {
            discount = order.getSubtotal() * 0.10; // copied — will drift
        }
        return order.getSubtotal() - discount;
    }
}

// FIXED: single source of truth
public class DiscountPolicy {
    public double apply(Order order) {
        if (order.getCustomer().isPremium()) {
            return order.getSubtotal() * 0.10;
        }
        return 0;
    }
}
```

### Law of Demeter Violation — Train Wreck

```java
// BROKEN: caller depends on Address and City internals
String city = user.getAddress().getCity().getName();

// FIXED: User owns the navigation; caller is decoupled
public class User {
    public String getCityName() {
        return address.getCityName(); // address delegates further
    }
}

String city = user.getCityName();
```

### Composition over Inheritance — Stack Example

```mermaid
classDiagram
    direction LR
    class Vector~T~ {
        +add(item T) boolean
        +set(index int, item T) T
        +remove(index int) T
    }
    class BrokenStack~T~ {
        +push(item T)
        +pop() T
    }
    class List~T~ {
        <<interface>>
        +add(item T) boolean
        +get(index int) T
        +remove(index int) T
    }
    class FixedStack~T~ {
        -elements List~T~
        +push(item T)
        +pop() T
        +peek() T
        +isEmpty() boolean
    }
    Vector~T~ <|-- BrokenStack~T~ : extends, inherits add/set/remove
    FixedStack~T~ *-- List~T~ : has-a, exposes only push/pop/peek
```

BrokenStack inherits Vector's entire public surface (solid triangle), so callers can still call `add(0, item)` and bypass stack discipline. FixedStack instead composes a `List` (filled diamond) and exposes only the four stack-safe operations the code below implements.

```java
// BROKEN: BrokenStack inherits add(), set(), remove() from Vector
public class BrokenStack<T> extends Vector<T> {
    public void push(T item) { add(item); }
    public T pop() { return remove(size() - 1); }
    // callers can still call stack.add(0, item) -- bypasses stack discipline
}

// FIXED: FixedStack has-a List; only exposes stack operations
public class FixedStack<T> {
    private final List<T> elements = new ArrayList<>();

    public void push(T item) { elements.add(item); }
    public T pop() {
        if (elements.isEmpty()) throw new EmptyStackException();
        return elements.remove(elements.size() - 1);
    }
    public T peek() {
        if (elements.isEmpty()) throw new EmptyStackException();
        return elements.get(elements.size() - 1);
    }
    public boolean isEmpty() { return elements.isEmpty(); }
}
```

---

## 7. Real-World Examples

- **`java.util.Stack extends Vector`** (JDK 1.0) is the standing example of inheritance used for reuse. `Stack` still exposes `add(int, E)` and `remove(int)`, which break LIFO order, and its Javadoc tells new code to use `Deque` and `ArrayDeque` instead.
- **`java.util.Properties extends Hashtable<Object,Object>`** lets callers `put` non-string values that `getProperty()` then ignores. Effective Java cites it next to `Stack` as a composition-over-inheritance failure.
- **Spring `JdbcTemplate`** applies DRY to resource handling: connection acquisition, exception translation and cleanup live in one class, and each DAO passes only SQL and a row mapper.
- **JDBC and SLF4J** apply Program to an Interface at library scale. Code depends on `DataSource` or `Logger`, and the driver or logging backend is chosen at deploy time.
- **Go** makes KISS and composition a language policy: there is no inheritance, and types gain behavior by embedding other types and by satisfying small interfaces such as `io.Reader`.

---

## 8. Tradeoffs

Every principle here is a heuristic with a failure mode on the far side of it, and applying one hard usually violates another. Knowing where each stops paying is the difference between quoting principles and using them.

| Principle | What it buys | What it costs when over-applied | The symptom |
|-----------|-------------|--------------------------------|-------------|
| DRY | One place to change a rule | Coupling between things that merely looked alike | Two features share a helper, one needs a flag, the flag count grows and neither caller can be read alone |
| KISS | Code a new joiner can read on day one | Genuine complexity pushed into the caller instead of being encapsulated | Every call site repeats the same six lines because "the abstraction was too clever" |
| YAGNI | No dead flexibility to maintain | A hard rewrite when the need arrives after all | A hard-coded single-currency assumption threaded through 40 files |
| Program to an Interface | Implementations swap; tests stub | An interface per class, most with exactly one implementation | Navigation always lands on the interface, never the code that runs |
| Composition over Inheritance | Behaviour changes at runtime; no fragile base class | More wiring, and delegation boilerplate over a wide interface | Twenty pass-through methods that exist only to forward a call |
| Law of Demeter | Callers survive changes to a collaborator's internals | Wrapper methods added purely to avoid a dot | The intermediate object grows a method for every field its caller wanted |
| Separation of Concerns | Each concern testable alone | Layers that add a hop without adding a decision | A DTO copied unchanged through four layers |

The direct conflicts are worth naming: **DRY versus decoupling** (deduplicating two similar rules from different domains couples them permanently — prefer duplication until the third occurrence proves the rule is genuinely shared), **YAGNI versus Program to an Interface** (an interface with one implementation is speculative flexibility unless a second is imminent or the seam exists for testing), and **Law of Demeter versus KISS** (a wrapper method per traversal step can be more code than the traversal it removed). When two principles conflict, the tiebreaker is which change you actually expect to make.

---

## 9. When to Use / When NOT to Use

Use these principles as review questions, not as rules to apply to every class. The decision guide below maps a temptation to the principle that settles it.

**Do NOT:**
- Apply DRY to code that only looks alike; the test is whether one rule change must reach both copies.
- Add an interface for a class with one implementation and no test seam.
- Add delegate methods only to remove dots from a chain over plain data structures.
- Use KISS or YAGNI as a reason to skip validation, error handling or tests for today's feature.

### Decision guide

When principles compete, use this guide to decide which one governs:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q1{"Tempted to<br/>duplicate code?"} --> A1("DRY: extract only if both copies<br/>change together<br/>(wait for the 3rd occurrence)")
    Q2{"Tempted to add an<br/>abstraction for later?"} --> A2("YAGNI: wait for a real<br/>second concrete use case")
    Q3{"Tempted to call<br/>a.getB().getC().doSomething()?"} --> A3("LoD: ask 'a' directly;<br/>add a delegation method")
    Q4{"Tempted to extend a base<br/>class for code reuse?"} --> A4("CoI: use a field + interface<br/>instead of inheritance")
    Q5{"Tempted to hardcode<br/>a concrete type?"} --> A5("PtI: depend on an interface;<br/>inject the concrete type")
    Q6{"Tempted to add complexity<br/>for correctness?"} --> A6("KISS: the simplest thing<br/>that works is usually right")

    class Q1,Q2,Q3,Q4,Q5,Q6 mathOp
    class A1,A2,A3,A4,A5,A6 train
```

Six independent temptation-to-principle lookups, not a sequential flow: each diamond names the situation, each box names the resolving principle and its concrete fix.

---

## 10. Common Pitfalls

1. **A principle used as a veto in review.** "This violates DRY" blocked a pull request that kept two similar tax rules apart. The merged version needed a type flag within two months. Ask which change each principle protects against, not whether code looks alike.
2. **An interface for every class, by policy.** A team rule that every service has an interface produced hundreds of single-implementation interfaces and doubled the work of every signature change (see [Program to an Interface](ProgramToInterface.md), §10).
3. **YAGNI applied to an irreversible decision.** An API shipped sequential integer IDs "until we need something else". When the data was sharded, IDs collided across shards, and every client had to migrate to new identifiers. Public contracts and stored formats need design up front.
4. **Law of Demeter satisfied with wrappers.** Twenty pass-through getters added to satisfy a lint rule left the coupling in place (see [Law of Demeter](LawOfDemeter.md), §10). Moving the behavior to the data removed it.
5. **Composition where a small hierarchy was right.** A team replaced a stable three-class exception hierarchy with strategies and decorators "to follow composition over inheritance". The code doubled in size, and the hierarchy had never needed to vary.

---

## 11. Technologies & Tools

| Tool | Principle it supports | How |
|------|----------------------|-----|
| SonarQube | DRY, KISS | Duplicated-lines metric (the default "Sonar way" gate fails new code above 3%) and Cognitive Complexity per method |
| PMD | DRY, KISS, LoD | CPD finds copy-paste; the `CyclomaticComplexity` and `LawOfDemeter` rules flag complex methods and call chains |
| Checkstyle | KISS | `CyclomaticComplexity` (default maximum 10), `NPathComplexity` and `MethodLength` checks |
| SpotBugs | Encapsulation | `EI_EXPOSE_REP` and `EI_EXPOSE_REP2` flag methods that expose or store mutable internal state |
| Spring Framework / Google Guice | PtI | Constructor injection of interface-typed dependencies, wired at one composition root |
| IntelliJ IDEA | CoI, DRY | Replace Inheritance with Delegation refactoring, duplicated-code inspection, Extract Method |
| ArchUnit | PtI, LoD | Tests that fail when a layer depends on another layer's concrete or internal classes |
| OpenFeature | YAGNI | Vendor-neutral feature flags: ship a thin version behind a flag and grow it only if users need it |

---

## 12. Interview Questions with Answers

Q&As ordered by interview frequency: gotchas and traps first, internals second, edge cases last.

---

**Q: DRY says "don't repeat yourself" — when is duplication actually acceptable?**
**Short:** Duplication is acceptable when two similar-looking things represent different concepts that would evolve independently.

When two pieces of code happen to look the same but represent different concepts that will evolve independently — forcing them into one abstraction creates unwanted coupling. The Rule of Three: wait for the third occurrence before abstracting. Example: two HTTP error handlers may look identical today but handle different business contexts; abstracting too early means every future change must accommodate both. DRY is about knowledge, not text — the test is "if the rule changes, how many places must I update?"

---

**Q: What is the Law of Demeter violation in `user.getAddress().getCity().getName()`?**
**Short:** Each chained `.get()` call couples the caller to a type it never directly received, breaking the Law of Demeter.

Each `.get()` call adds a dependency to an object you didn't directly receive. If `Address` changes to store `city` differently, `User`'s callers break even though `User` didn't change. Fix: add `user.getCityName()` — delegate the traversal to `User`, which owns the navigation path. Benefit: callers are decoupled from `Address` and `City` internals. In practice, LoD violations are detected by "train wreck" chains and are the root cause of "fragile code that breaks in unexpected places."

---

**Q: YAGNI vs forward compatibility — how do you know what NOT to build?**
**Short:** Build only what solves the current known requirement, since premature abstraction costs more than tolerated duplication.

Build what solves the current known requirement. Don't build generalization, configurability, or extensibility points until a second concrete use case arrives. The cost of premature abstraction is high: the wrong abstraction is worse than duplication — you can remove duplication; you can't easily remove a load-bearing wrong abstraction. Exception: genuinely irreversible decisions (public API contracts, database schema) — there, some forward-thinking is justified because the cost of changing later is extreme.

---

**Q: Composition over Inheritance: give a concrete Java example where inheritance breaks and composition fixes it.**
**Short:** `Stack extends Vector` is the canonical failure, since `Stack` inherits mutation methods it should never expose.

`Stack extends Vector` in Java is the canonical failure. `Stack` inherits all of `Vector`'s mutation methods (`add()`, `set()`, `remove()`) even though a stack should only expose `push()`/`pop()`/`peek()`. Callers can bypass the stack discipline via inherited Vector methods. Fix: `Stack` should have a field (`has-a`), such as an `ArrayDeque`, and only expose stack-appropriate operations, delegating to the field internally; the `Stack` Javadoc itself points new code to `Deque` and `ArrayDeque`. Effective Java Item 18: prefer composition over inheritance when a subclass would inherit methods it shouldn't expose.

---

**Q: Program to Interface: when does coding to an interface actually hurt?**
**Short:** Coding to an interface hurts when there is exactly one implementation and no realistic second one will ever exist.

When the interface has exactly one implementation and no conceivable second implementation in any realistic future — the interface adds indirection without value. Example: `UserRepositoryInterface` with only `JpaUserRepository` as the implementation, in a codebase that will never use anything other than JPA. Fix: code directly to the concrete class until a second implementation emerges. The test: "Would I ever inject a different implementation in production or in tests?" If yes (test doubles count), the interface is justified.

---

**Q: KISS vs abstraction: how do you argue for simplicity when stakeholders want "extensible architecture"?**
**Short:** Frame simplicity as reversibility — a simple design is easy to extend later, while premature architecture is hard to undo.

Frame simplicity as reversibility: "a simple implementation is easy to extend when the requirement arrives; a complex premature architecture is hard to change because it's load-bearing." Measure complexity in cognitive overhead: every abstraction a new developer must understand before making a change is a cost. Ask: "what is the current business case for this abstraction?" If the answer is hypothetical ("we might need it"), KISS wins. If the answer is concrete ("we need to swap this implementation in 3 months"), PtI wins.

---

**Q: How do DRY violations compound over time in a codebase?**
**Short:** Copied code drifts independently, so a bug fixed in one copy silently persists in every other copy.

Each copy drifts independently: a bug fixed in one copy isn't fixed in the others. After 18 months, you have 5 slightly different versions of the same logic, each with its own bugs. The team doesn't know which is canonical. Adding a feature requires updating all 5 — but developers only find 3. This is "shotgun surgery" (Martin Fowler): a single change requires edits in many places. DRY violations are detected by asking "if this rule changed, how many files would I need to touch?"

---

**Q: Law of Demeter in Spring: why is `applicationContext.getBean(MyService.class)` everywhere a violation?**
**Short:** Calling `getBean()` everywhere is the service-locator anti-pattern, hiding dependencies that constructor injection would make explicit.

It's service-locator pattern: every class that calls `getBean()` depends on the entire ApplicationContext (a global registry). The dependencies are hidden — you can't see from the constructor what a class needs. Fix: constructor injection. The class declares its dependencies explicitly; Spring injects them. `getBean()` is legitimate only in framework code or in cases where the dependency cannot be known at startup (e.g., a factory that creates instances with runtime-determined types).

---

**Q: What is the fragile base class problem, and how does composition avoid it?**
**Short:** Modifying a base class breaks subclasses that inherited implementation details it never intended to expose.

When a base class is modified, subclasses break even though they didn't change — because they inherited implementation details that the base class author didn't intend to expose. `super.method()` calls mean subclasses are coupled to the order of operations in the base class. Composition avoids this: the component (the "has-a") has no access to the outer class's internals; the outer class calls the component's public API only. Changes to the component are encapsulated.

---

**Q: Does DRY apply to configuration and data, not just code?**
**Short:** DRY governs knowledge, not just code, so duplicated schema fields and config values violate it exactly like duplicated logic.

DRY applies to knowledge, not just code. A database schema that stores the same customer address in three tables violates DRY (update one, get inconsistency). A configuration file that hard-codes port 8080 in 12 places violates DRY. A validation rule that exists in the UI, the service layer, AND the database trigger violates DRY. The fix: single source of truth. For config: a single constants class or environment variable. For validation: server-side as the authoritative source; client-side as a UX convenience only.

---

**Q: How does Separation of Concerns differ from the Single Responsibility Principle?**
**Short:** Separation of Concerns partitions a system into layers, while SRP is its class-level refinement of one reason to change per class.

Separation of Concerns is the architecture-level rule that different concerns live in different modules or layers; SRP is its class-level refinement — one reason to change per class. SoC decides the coarse partitions (presentation vs business logic vs persistence); SRP then judges each class inside a partition by asking how many distinct change drivers it has. The two can diverge: a codebase with a clean Controller-Service-Repository layering honors SoC, yet a 2,000-line service class inside the business layer still violates SRP. When designing, draw the SoC boundaries first, then apply SRP to keep each class within its layer focused on a single responsibility.

---

**Q: Why are private fields with getters and setters for everything not real encapsulation?**
**Short:** Exposing every field through a getter and setter pair leaks the internal representation instead of truly hiding it.

Encapsulation means information hiding — concealing the design decisions likely to change — not merely marking fields private and exposing every one through a getter and setter pair. A class with accessors for all its fields leaks its entire internal representation: callers read and mutate state as if the fields were public, so changing the representation still breaks them. Real encapsulation exposes behavior and hides data — `order.cancel()` instead of `order.setStatus("CANCELLED")` — so the object enforces its own invariants and the representation can change freely. The test: "can I change how this class stores its state without touching any caller?" Default to no accessors, and add behavior methods instead of setter pairs.

---

**Q: DRY, YAGNI, and KISS pull in different directions — what tiebreaker decides which one wins?**
**Short:** Reversibility is the tiebreaker — choose whichever option is cheapest to undo later when principles conflict.

Reversibility is the tiebreaker: when principles conflict, choose the option that is cheapest to change later. Concretely, duplication (tolerated by YAGNI/KISS) is reversible — you can extract an abstraction when the third occurrence arrives — while a premature shared abstraction (pushed by eager DRY) is hard to dismantle once it becomes load-bearing. That is why the Rule of Three lets YAGNI win at the first duplication and DRY win at the third. The exception is genuinely irreversible decisions — public API contracts and database schemas — where forward-thinking design is justified because changing later is extremely expensive. In a design debate, argue from the cost of undoing each option, not from principle names.

---

**Q: How do Law of Demeter violations show up in unit tests as mock chains?**
**Short:** Nested mock-stubbing chains in tests are the test-side symptom of a Law of Demeter violation in production code.

A test that stubs nested mocks — `when(a.getB()).thenReturn(b)` followed by `when(b.getC()).thenReturn(c)` — is the test-side symptom of a Law of Demeter violation in the production code. Every level of mock nesting mirrors one `.get()` in a train wreck like `user.getAddress().getCity().getName()`: the test must reconstruct the whole object graph the code reaches through, so it breaks whenever any intermediate type changes. After adding a delegation method (`user.getCityName()`), the same test needs exactly one mock with one stubbed call. Treat multi-level mock setup as a design signal to add delegation, not as a mocking-library problem to work around.

---

**Q: How does program-to-interface apply at public API and versioning boundaries?**
**Short:** At a public API boundary, program-to-interface becomes mandatory because a published contract is effectively irreversible.

At a public API boundary, program-to-interface stops being optional, because a published contract is effectively irreversible once external callers depend on it. Returning a concrete type like `ArrayList` or `MySQLDatabase` in a public signature freezes that implementation choice into the contract — swapping it later is a breaking change for every consumer. Exposing an interface or a dedicated DTO instead lets the internals evolve behind a stable contract across versions. This is also the YAGNI exception in action: forward-thinking abstraction is justified exactly where change is most expensive. Expose abstractions at module and API edges; keep concrete types for internals where the "one implementation, no interface" rule still applies.

---

**Q: How do Java records and sealed interfaces support composition over inheritance?**
**Short:** Records cannot extend classes, making composition their only reuse mechanism, while sealed interfaces close off unknown subclasses.

Records cannot extend any class, which makes composition the only reuse mechanism available to them, and sealed interfaces close a hierarchy to a fixed set of implementations you control. A record that composes an interface-typed component (`record Checkout(PaymentMethod payment) {}`) is the canonical CoI unit with immutability for free. Sealing eliminates the fragile-base-class risk of open-ended subclassing: `sealed interface Shape permits Circle, Square` means no unknown third party can extend the hierarchy and break assumptions, and `switch` pattern matching over the permitted types is exhaustively checked by the compiler. Model new data-carrying hierarchies as sealed interfaces plus records, and reserve class inheritance for genuine is-a frameworks.

---

## 13. Best Practices

- Ask the question each principle owns (§3) in code review, and name the principle in the comment.
- When two principles conflict, choose the option that is cheaper to reverse.
- Treat public APIs, wire formats and database schemas as the exception to YAGNI: design them with care up front.
- Wait for the third occurrence before you extract shared code, unless you already know the copies are one rule.
- Use interfaces at module boundaries and for I/O; use concrete classes inside a module until a second implementation or a test needs an interface.
- Keep decisions with the data (Tell, Don't Ask), and keep chains for builders, streams and data structures.

### Cross-References

| Principle | See Also |
|-----------|---------|
| DRY | [Copy-Paste Programming](../anti_patterns/Copy_Paste_Programming.md) — DRY violation is the canonical copy-paste anti-pattern |
| Program to Interface | [SOLID Principles](../solid_principles/solid_principles.md) — DIP is the SOLID formalization of PtI |
| Composition over Inheritance | [Decorator](../structural/decorator/decorator.md) — Decorator is the canonical pattern built on CoI |
| Law of Demeter | [Mediator](../behavioral/mediator/mediator.md) — Mediator addresses systemic LoD violations by centralizing cross-object communication |
| YAGNI / KISS | [Design Patterns in Java](../../java/design_patterns_in_java/design_patterns_in_java.md) — patterns applied only where they solve a real problem |

---

## 14. Case Study: Refund Service Rework Using Six Principles

**Context.** A refund service was one 1,800-line class. `RefundService extends BaseService` to reuse logging and retry helpers. It called `order.getPayment().getProvider().getClient().refund(...)`. The refund-window rule (30 days, or 14 days for sale items) existed in the web UI, the API and a nightly job. A `RefundStrategyFactory` had one strategy, and configuration listed five payment providers although the company used one.

**Failure.** The business shortened the window for sale items to 7 days. The API and the job changed; the UI did not, so customers saw a refund button the API then rejected. Support logged about 400 complaints in two weeks.

**Rework, one principle per change:**
1. **DRY:** the refund window moved into one `RefundPolicy`. The UI asks the API whether an order is eligible instead of computing it.
2. **Tell, Don't Ask and Law of Demeter:** callers now call `order.refund(amount, gateway)`. `Order` checks the policy and its own state, and nothing walks the payment graph.
3. **Composition over Inheritance:** `extends BaseService` became an injected `RetryPolicy` and a logger.
4. **Program to an Interface:** a `PaymentGateway` interface with one adapter, justified by a second provider on the roadmap and by tests that use a fake.
5. **YAGNI and KISS:** the one-strategy factory and the four unused provider configurations were deleted.

**Result.** The class shrank to about 600 lines across four focused types. The next policy change touched `RefundPolicy` and its test only. The unit tests stopped calling the provider's sandbox.
