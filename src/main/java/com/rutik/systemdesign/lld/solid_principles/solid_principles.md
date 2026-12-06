# SOLID Principles - Master Overview

---

## 1. Concept Overview

SOLID is an acronym for five object-oriented design principles collected and named by Robert C. Martin (Uncle Bob) in his 2000 paper *Design Principles and Design Patterns*. Two of the five predate that collection and are not Martin's: the Open/Closed Principle is Bertrand Meyer's (*Object-Oriented Software Construction*, 1988) and the Liskov Substitution Principle is Barbara Liskov's (OOPSLA 1987 keynote, formalized with Jeannette Wing in 1994). The mnemonic **SOLID** itself was coined by Michael Feathers around 2004, not by Martin. These principles form the foundation of maintainable, scalable, and testable software design. They are not rigid rules but guidelines that help you reason about design decisions.

### The Five Principles at a Glance

| Principle | Full Name | One-Line Summary | Key Question |
|---|---|---|---|
| **S** | Single Responsibility Principle | A class should have only one reason to change | "What is this class responsible for?" |
| **O** | Open/Closed Principle | Open for extension, closed for modification | "Can I add behavior without touching existing code?" |
| **L** | Liskov Substitution Principle | Subtypes must be substitutable for their base types | "Can I swap this subclass in anywhere the parent is used?" |
| **I** | Interface Segregation Principle | No client should depend on methods it does not use | "Does this interface force anyone to implement irrelevant methods?" |
| **D** | Dependency Inversion Principle | Depend on abstractions, not concretions | "Does high-level policy depend on low-level detail?" |

### Why SOLID Matters

Without SOLID principles, codebases tend toward:
- **Rigidity**: A single change requires modifications in many places
- **Fragility**: Changing one thing breaks seemingly unrelated parts
- **Immobility**: Code cannot be reused because it is tightly coupled
- **Viscosity**: The right design is harder to implement than the wrong one
- **Needless complexity**: Abstractions added speculatively with no current benefit

SOLID principles directly counteract each of these symptoms. Martin named the first four as symptoms of "rotting design" in the same 2000 paper that collected the principles, and added needless complexity in his 2002 book *Agile Software Development*.

---

## 2. Intuition

> **One-line analogy**: SOLID principles are the load-bearing walls of software design — violate them and your codebase's structure slowly collapses under the weight of change.

**Mental model**: Each SOLID principle addresses a specific failure mode. SRP: a class that does too much breaks for too many reasons. OCP: modifying working code to add features introduces regressions. LSP: a subclass that breaks parent contracts silently corrupts call sites. ISP: a fat interface forces clients to depend on methods they never use. DIP: high-level policy coupled to low-level detail makes the system rigid. Together they push toward small, focused, interchangeable pieces that evolve independently.

**Why it matters**: SOLID violations are the root cause of most codebases that become hard to change. They make the difference between a codebase that welcomes new features and one that makes every change feel dangerous.

**Key insight**: SOLID principles are most useful as diagnostic tools during code review. When a change is unexpectedly hard, ask which principle is being violated — the answer usually points directly at the refactoring needed.

---

## 3. Core Principles

### S - Single Responsibility Principle (SRP)

**Definition:** A class should have one, and only one, reason to change.

**Core idea:** A "reason to change" maps to a stakeholder or actor whose requirements drive that change. If a class serves two different actors, changes for one actor risk breaking behavior for the other.

**Files:** [SingleResponsibility.md](SingleResponsibility.md)

### O - Open/Closed Principle (OCP)

**Definition:** Software entities should be open for extension but closed for modification.

**Core idea:** You should be able to add new behavior to a system without altering existing, tested code. Typically achieved through polymorphism, composition, and well-defined abstractions.

**Files:** [OpenClosed.md](OpenClosed.md)

### L - Liskov Substitution Principle (LSP)

**Definition:** Objects of a superclass should be replaceable with objects of its subclasses without altering the correctness of the program.

**Core idea:** Inheritance should model "is-a" in the behavioral sense, not just the structural sense. A subclass must honor the contract of its parent — including preconditions, postconditions, and invariants.

**Files:** [LiskovSubstitution.md](LiskovSubstitution.md)

### I - Interface Segregation Principle (ISP)

**Definition:** No client should be forced to depend on methods it does not use.

**Core idea:** Fat interfaces create tight coupling between unrelated clients. Splitting interfaces into role-specific contracts keeps clients decoupled and makes implementations focused.

**Files:** [InterfaceSegregation.md](InterfaceSegregation.md)

### D - Dependency Inversion Principle (DIP)

**Definition:** High-level modules should not depend on low-level modules. Both should depend on abstractions. Abstractions should not depend on details; details should depend on abstractions.

**Core idea:** The direction of dependency should be inverted from what intuition suggests. Business logic should not depend on database drivers or HTTP libraries — it should depend on interfaces, and the infrastructure should depend on those same interfaces.

**Files:** [DependencyInversion.md](DependencyInversion.md)

---

## 4. Types / Architectures / Strategies

### 4.1 Class-level principles and component-level principles

SOLID works at the level of classes and interfaces. In *Clean Architecture* (2017), Martin restates the same ideas for components, the units you release and deploy (a JAR, a Gradle module, a Java module). Interviewers at principal level sometimes ask for this second set, because it is where SOLID meets build and release boundaries.

| Component principle | Group | What it says | SOLID principle it extends |
|---|---|---|---|
| Common Closure Principle (CCP) | Cohesion | Put classes that change for the same reason at the same time in one component | SRP, restated for components |
| Common Reuse Principle (CRP) | Cohesion | Do not force users of a component to depend on classes they do not use | ISP, restated for components |
| Reuse/Release Equivalence Principle (REP) | Cohesion | The unit of reuse is the unit of release, so a component needs version numbers and release notes | None directly |
| Acyclic Dependencies Principle (ADP) | Coupling | The component dependency graph must have no cycles | DIP is the usual tool to break a cycle |
| Stable Dependencies Principle (SDP) | Coupling | Depend in the direction of stability | DIP: volatile details depend on stable policy |
| Stable Abstractions Principle (SAP) | Coupling | A component should be as abstract as it is stable | OCP and DIP: stable components are extended through their abstractions |

### 4.2 Two strategies for applying SOLID

| Strategy | When it fits | Risk |
|---|---|---|
| Up front, at known boundaries | Boundaries that change on a schedule you can see: the database, external APIs, payment providers, message brokers. Apply DIP and ISP here on day one | Low. These seams pay for themselves in tests alone |
| Reactive, on the second variant | Business variation inside the domain: discount rules, report formats, notification channels. Write the plain `if` first and extract the seam when a second case arrives | Low, if the team really does the refactor when the second case arrives |
| Up front, everywhere | Never. This is the "interface per class" codebase | High. Indirection with no second implementation |

### 4.3 Learning order

Recommended order for understanding and internalizing SOLID:

1. **Start with SRP** — It is the most intuitive and sets the mindset for focused responsibilities.
2. **Move to ISP** — ISP is essentially SRP applied to interfaces; having read SRP, ISP clicks immediately.
3. **Study DIP** — Once you understand narrow interfaces (ISP), DIP shows you how to wire them.
4. **Then OCP** — OCP is the payoff of DIP. When dependencies are inverted, extension without modification becomes natural.
5. **Finish with LSP** — LSP is the most subtle. It requires understanding inheritance contracts, Liskov's formal definition, and behavioral subtyping.

---

## 5. Architecture Diagrams

The five principles form a dependency chain rather than five isolated rules: SRP and ISP lay the foundation, LSP keeps polymorphism safe for OCP to build on, and OCP's abstractions feed into DIP — the architectural boundary that ties the whole chain together.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    SRP(["SRP<br/>focused classes"]) -->|"keeps classes focused"| OCP("OCP<br/>extension points")
    SRP -->|"keeps classes focused"| LSP("LSP<br/>safe polymorphism")
    LSP -->|"ensures safe polymorphism"| OCP
    ISP(["ISP<br/>narrow abstractions"]) -->|"produces narrow abstractions"| DIP("DIP<br/>inverted dependencies")
    OCP -->|"requires abstractions, reinforces"| DIP
    DIP -->|"ties everything together"| Boundary(["Architectural<br/>Boundary"])

    class SRP,ISP base
    class LSP train
    class OCP mathOp
    class DIP io
    class Boundary frozen
```

- **SRP + ISP** together prevent God objects and bloated interfaces
- **OCP + LSP** together make inheritance and polymorphism safe and extensible
- **DIP** is the architectural expression of OCP — it injects the right abstraction at the right boundary

---

## 6. How It Works — Detailed Mechanics

### 6.1 One class that breaks all five, and the fix

The sub-pages show each principle on its own example. Real code breaks several at once, so this section shows one invoicing class with all five violations and the refactored version.

```java
// BROKEN: one class and one interface, five violations
public class InvoiceService {
    private final MySqlInvoiceDao dao = new MySqlInvoiceDao();          // DIP: policy builds its own detail

    public void issue(Invoice inv, String channel) {
        inv.setTax(inv.subtotal().multiply(new BigDecimal("0.18")));   // SRP: tax rules live here,
        dao.insert(inv);                                                 // next to persistence,
        String body = "Invoice " + inv.id() + ": " + inv.total();        // next to formatting
        if (channel.equals("EMAIL")) {                                   // OCP: a new channel edits this method
            new SmtpClient("smtp.example.com").send(inv.customerEmail(), body);
        } else if (channel.equals("SMS")) {
            new SmsClient().send(inv.customerPhone(), body);
        }
    }
}

interface Notifier {                        // ISP: every channel must offer all three methods
    void send(Invoice inv);
    void resend(Invoice inv);
    void cancelScheduled(Invoice inv);
}

class SmsNotifier implements Notifier {      // LSP: a caller of cancelScheduled() gets an exception
    public void send(Invoice inv) { /* ... */ }
    public void resend(Invoice inv) { /* ... */ }
    public void cancelScheduled(Invoice inv) { throw new UnsupportedOperationException(); }
}
```

```java
// FIX: each class has one reason to change; policy depends only on interfaces it owns
public interface InvoiceRepository { void save(Invoice inv); }         // DIP: the domain owns this contract
public interface InvoiceNotifier   { void send(Invoice inv); }         // ISP: one role per interface
public interface ScheduledNotifier extends InvoiceNotifier {          // only channels that can schedule
    void cancelScheduled(Invoice inv);
}

public final class TaxPolicy {                                         // SRP: tax rules only
    private final BigDecimal rate;
    public TaxPolicy(BigDecimal rate) { this.rate = rate; }
    public BigDecimal taxOn(BigDecimal subtotal) { return subtotal.multiply(rate); }
}

public final class InvoiceService {
    private final TaxPolicy tax;
    private final InvoiceRepository repo;
    private final Map<Channel, InvoiceNotifier> notifiers;             // OCP: a new channel is a new map entry

    public InvoiceService(TaxPolicy tax, InvoiceRepository repo,
                          Map<Channel, InvoiceNotifier> notifiers) {
        this.tax = tax;
        this.repo = repo;
        this.notifiers = Map.copyOf(notifiers);
    }

    public void issue(Invoice inv, Channel channel) {
        InvoiceNotifier notifier = notifiers.get(channel);
        if (notifier == null) throw new IllegalArgumentException("No notifier for " + channel);
        inv.setTax(tax.taxOn(inv.subtotal()));
        repo.save(inv);
        notifier.send(inv);                                            // LSP: every notifier can honor send()
    }
}

// Composition root: the only place that names concrete classes
InvoiceService service = new InvoiceService(
    new TaxPolicy(new BigDecimal("0.18")),
    new JdbcInvoiceRepository(dataSource),
    Map.of(Channel.EMAIL, new SmtpNotifier(mailConfig),
           Channel.SMS,   new SmsNotifier(smsConfig)));
```

### 6.2 What each change buys, and what it costs

| Principle | Change made | Effect on tests | Effect on the next feature |
|---|---|---|---|
| SRP | Tax rule moved to `TaxPolicy` | The tax test is one line with no doubles. Before, it needed MySQL and an SMTP server | A rate change edits one 5-line class |
| OCP | `if` on channel replaced by a `Map<Channel, InvoiceNotifier>` | Each notifier is tested alone | A push channel is one new class and one map entry, with zero edits to `InvoiceService` |
| LSP | `cancelScheduled()` moved off the base interface | No test needs to expect `UnsupportedOperationException` | Code that holds an `InvoiceNotifier` can call every method on it |
| ISP | `Notifier` split into `InvoiceNotifier` and `ScheduledNotifier` | A fake notifier implements one method, not three | SMS never has to stub scheduling |
| DIP | `InvoiceService` takes `InvoiceRepository` in its constructor | Tests pass an in-memory repository and run in milliseconds | Moving from MySQL to PostgreSQL edits the composition root only |

The cost is real and should be said out loud in an interview: one class became seven types (`InvoiceService`, `TaxPolicy`, three interfaces, and at least two implementations). That is worth it here because tax, storage and channels each change on a different schedule. For a 50-line internal script it would not be.

### 6.3 Runnable examples

A single Java file demonstrates all five principles with before/after examples, one static nested class per principle: [SolidExamples.java](./SolidExamples.java).

---

## 7. Real-World Examples

| Codebase | Principle | How it shows up |
|---|---|---|
| JDBC (`java.sql`, `javax.sql`) | DIP | Application code depends on the `javax.sql.DataSource` and `java.sql.Connection` interfaces. The PostgreSQL JDBC driver and MySQL Connector/J implement them, and since JDBC 4.0 `DriverManager` finds drivers through `ServiceLoader` and a `META-INF/services/java.sql.Driver` file, so the application never names the driver class |
| SLF4J | DIP, OCP | Code logs through `org.slf4j.Logger`. Logback or Log4j 2 is bound at run time through `ServiceLoader` (SLF4J 2.x), so a library never forces a logging backend on the application that uses it |
| `java.io` streams | OCP | `new BufferedInputStream(new GZIPInputStream(new FileInputStream(f)))` adds buffering and decompression as decorators. None of the three classes changed to support the others |
| Spring Data repositories | ISP | A repository interface can extend the empty `Repository<T, ID>` marker and declare only the methods it needs, so a read-only client never sees `save` or `delete` |
| Servlet `Filter` and Spring `HandlerInterceptor` | OCP | Cross-cutting behavior (auth, logging, tracing) is added as a new filter in the chain, not as an edit to each controller |
| `java.util.Stack`, `java.sql.Timestamp`, `List.of` | LSP | The JDK's own textbook breaks. Each is covered in [Liskov Substitution: LSP Breaks in the JDK](LiskovSubstitution.md#lsp-breaks-in-the-jdk) |

---

## 8. Tradeoffs — The Cost of Each Principle

SOLID is a set of heuristics, not laws, and each one has a failure mode on the far side of it. Interviewers separate candidates who have read the acronym from candidates who have paid for it by asking where each principle stops helping.

| Principle | What it buys | What over-applying it costs | The symptom |
|-----------|-------------|----------------------------|-------------|
| SRP | Each class has one reason to change, so unrelated work stops colliding | Class explosion — a single behaviour spread across five files with no single place to read it | Implementing one feature means opening seven classes and none of them tells the whole story |
| OCP | New behaviour arrives as new code rather than edits to tested code | Extension points built for variation that never arrives; every one is permanent API surface | A strategy interface with exactly one implementation, three years old |
| LSP | Any subtype can be substituted without the caller checking | Deep hierarchies contorted to preserve substitutability instead of switching to composition | A base class whose contract is a list of things subclasses must not do |
| ISP | Clients depend only on the methods they use | Interface proliferation — many one-method interfaces the reader must reassemble mentally | Six interfaces implemented by the same one class |
| DIP | High-level policy is testable and independent of infrastructure | An interface per class and a wiring layer that hides what actually runs | Navigate-to-definition always lands on the interface |

The conflicts are as important as the principles. **SRP versus cohesion**: splitting until every class has one reason to change eventually separates code that always changes together, which raises the cost of every feature. **OCP versus YAGNI**: an extension point is speculative flexibility until a second implementation exists — the honest rule is to edit the class the first time and extract the seam the second. **DIP versus navigability**: an interface with one implementation buys testability and costs readability, so it is worth it at a boundary you actually stub and not worth it inside a package.

The practical stance to state in an interview: apply SRP and DIP at module and boundary level where the payoff is real, and apply OCP reactively, when a second variant proves the axis of change rather than when you guess it.

---

## 9. When to Use / When NOT to Use

**Apply SOLID deliberately when**:
- The code will live for years and be changed by people who did not write it
- A class sits on a boundary to infrastructure (database, broker, external API), where DIP gives you a test seam
- The same kind of change has already happened twice (a second payment provider, a second report format), which is the signal for OCP
- Several teams or actors change the same class, which is the signal for SRP
- An implementation has started to throw `UnsupportedOperationException` or leave methods empty, which is the signal for ISP and LSP

**Hold back when**:
- The code is a prototype, a spike or a one-off script that will be deleted
- There is one implementation and no test that needs a double: an interface adds a hop and buys nothing yet
- The type set is closed by design: a `sealed` interface with records and an exhaustive `switch` beats an open hierarchy
- The domain is still unclear, so any split you pick now is a guess. Keep the code together until the change pattern shows the real seams

---

## 10. Common Pitfalls

| Anti-Pattern | Violated Principle(s) |
|---|---|
| God Class / God Object | SRP |
| Long switch/if-else chains on type | OCP |
| Subclass that throws `UnsupportedOperationException` | LSP |
| Fat/God Interface | ISP |
| `new ConcreteService()` inside business logic | DIP |
| Test setup requiring real databases | DIP |
| Changing a utility class breaks unrelated features | SRP, OCP |

Incident patterns that come back in production:

- **`Arrays.asList` passed where a mutable list is expected.** A helper takes a `List<Long>` and appends a sentinel ID. Every caller in the test suite passes an `ArrayList`. One production path passes `Arrays.asList(ids)`, which is fixed-size, and the helper throws `UnsupportedOperationException` only on that path. The `List` contract allows this (see [the LSP page](LiskovSubstitution.md#lsp-breaks-in-the-jdk)), so the compiler never warns. Fix: copy the argument before you change it, or take a `Collection` and return a new list.
- **A test fake that honors a stronger contract than the real class.** An in-memory repository returns rows in insertion order, so a report test passes. The JPA repository runs a query with no `ORDER BY`, and PostgreSQL returns rows in whatever order the plan produces. The report is shuffled in production only. The fake and the real class are both "implementations" of the interface, and they break LSP between themselves. Fix: one contract test suite that runs against both the fake and the real repository (for example with Testcontainers).
- **An interface per class.** A team applies DIP everywhere and ends up with `UserService` and `UserServiceImpl`, `OrderService` and `OrderServiceImpl`, for 200 classes with one implementation each. Every navigation lands on the interface, and no test uses a second implementation. Fix: keep interfaces at real boundaries and for real variation, and delete the rest with Inline Class.
- **Field injection of a concrete class.** `@Autowired private MySqlInvoiceDao dao;` passes code review because it "uses Spring", but it depends on a detail, hides the dependency from the constructor, and blocks `final`. Fix: constructor injection of the interface; Spring needs no annotation on a single constructor.

---

## 11. Technologies & Tools

SOLID violations are structural, which means much of the review can be automated. That matters because the principles are otherwise enforced by opinion, and opinion does not survive a deadline.

| Tool | Principle it helps enforce | How to use it |
|------|---------------------------|---------------|
| ArchUnit | DIP and SRP at the architectural level — no layer skipping, no concrete infrastructure types referenced from domain packages, no package cycles | Written as ordinary JUnit tests, so violations fail the build like any other test |
| SonarQube / SonarQube for IDE | SRP via cognitive complexity, class and method length, and too-many-fields rules | Gate on new code only; also flags the `UnsupportedOperationException` throw that usually signals an LSP or ISP break |
| Checkstyle | SRP via hard ceilings on class length, method length, and parameter count | The cheapest first gate; purely syntactic |
| PMD | ISP and SRP via excessive-public-count, coupling-between-objects, and god-class rules | Tune the ruleset; the defaults are noisy on real codebases |
| Error Prone | LSP-adjacent contract bugs — missing `@Override`, inconsistent `equals` and `hashCode`, and mutability escapes | Runs inside javac, so findings are compile errors |
| Spring Framework / Google Guice / Jakarta CDI | DIP in practice — constructor injection makes the abstraction the only thing a class names | Prefer constructor injection; field injection hides the dependency and defeats the point |
| Mockito | DIP verification — if a class is hard to test without a real database, it depends on a concrete detail | Pair it with constructor injection; difficulty writing the test is the signal, before any tool reports anything |
| jQAssistant / Structure101 | Dependency direction and cycles across packages and modules | Periodic architecture review rather than per-commit |
| IntelliJ IDEA | Mechanical application of ISP, SRP, and composition-over-inheritance through the "Extract Interface", "Extract Delegate" and "Replace Inheritance with Delegation" refactorings | The fastest route from a review comment to a safe change |

The limitation is the same one every static rule has: **a tool sees shape, not responsibility**. A 300-line class can be perfectly cohesive and a 30-line one can have three reasons to change. Use the reports to find candidates for a human to read, and keep suppressions with a written reason instead of relaxing the threshold until the build is quiet.

---

## 12. Interview Questions with Answers

Questions are ordered by interview frequency: traps and gotchas first, then internal mechanics, then edge cases.

**Q: Explain SRP and give a class that violates it. How do you fix it?**
**Short:** A UserService that both persists users and sends emails violates SRP, since two unrelated changes force redeploying both concerns.

SRP: a class should have only one reason to change — meaning it serves one stakeholder. A `UserService` class that both persists users to a database AND sends a welcome email violates SRP: a change in the email template forces a recompile/redeploy of the persistence code, and a database schema change risks breaking the email path. Fix: extract `UserRepository` for persistence and `EmailService` for notification. The `UserService` orchestrates them without owning either concern.

**Q: What is a "reason to change" in SRP? Is it "one method" or "one class"?**
**Short:** A reason to change maps to a stakeholder whose requirements drive it, not to a method count.

A "reason to change" maps to a stakeholder or actor whose requirements drive that change — not to a method count. A class with 20 methods that all serve the same business domain (e.g., all manipulate `Order` state for the order management team) satisfies SRP. A class with 2 methods that serve two different stakeholders (finance and logistics) violates SRP. Uncle Bob's test: "For whom does this class change?" If the answer is two different groups of people, split the class.

**Q: How does OCP work without modifying existing code? Show a concrete Java example.**
**Short:** OCP is satisfied by adding a new PaymentProcessor implementation for Bitcoin instead of extending an if-else chain.

OCP: open for extension, closed for modification. Payment processing: instead of `if (type == CREDIT_CARD) { ... } else if (type == PAYPAL) { ... }`, define `interface PaymentProcessor { void process(Payment p); }`. Add `CreditCardProcessor` and `PayPalProcessor` as implementations. Adding Bitcoin support means adding `BitcoinProcessor` — the existing `PaymentService` is never touched. The abstraction (interface) is the extension point; the if-else chain is the closed-for-extension design.

**Q: Square extends Rectangle: why does this violate LSP? Show the broken code.**
**Short:** Square extends Rectangle violates LSP because overriding setWidth to also set height breaks the independent-setter postcondition.

LSP: subtypes must be substitutable for their base type without altering correctness. Rectangle has `setWidth(int)` and `setHeight(int)` as independent operations. Square must keep width == height, so overriding `setWidth` to also set height changes the postcondition. Broken:
```java
Rectangle r = new Square();
r.setWidth(5);
r.setHeight(4);
assert r.area() == 20; // FAILS: Square sets both to 4, area = 16
```
Fix: don't model Square as a subtype of Rectangle. Model them as separate implementations of a `Shape` interface, or use a factory that returns the right shape for the dimensions.

**Q: What is ISP and how does it prevent the "fat interface" problem?**
**Short:** ISP is satisfied by splitting a fat Animal interface into Flyable, Swimmable, and Runnable so classes depend only on methods they use.

ISP: no client should depend on methods it does not use. An `Animal` interface with `eat()`, `fly()`, `swim()`, and `run()` forces `Dog` to implement `fly()` by throwing `UnsupportedOperationException`. Fix: split into `Flyable`, `Swimmable`, `Runnable` interfaces. `Dog` implements `Swimmable` and `Runnable`. `Bird` implements `Flyable`. Each class depends only on the methods it actually uses. Benefit: adding `Drone implements Flyable` never forces a change to `Dog`, `Fish`, or any unrelated class.

**Q: How does DIP differ from Dependency Injection? Which is the principle and which is the pattern?**
**Short:** DIP is the principle that both layers should depend on abstractions; Dependency Injection is the pattern most commonly used to achieve it.

DIP is the principle: high-level modules should not depend on low-level modules; both should depend on abstractions. Dependency Injection is a pattern that implements DIP: instead of the class creating its own dependency (`new JpaUserRepository()`), the dependency is passed in (injected) from outside. Spring's `@Autowired` is a DI mechanism. You can follow DIP without a DI framework (pass dependencies via constructor); you can use a DI framework without following DIP (inject concrete classes instead of interfaces). DIP is the goal; DI is the most common way to achieve it.

**Q: Give a Spring example of DIP in action.**
**Short:** UserService depends on a UserRepository interface, and Spring Data generates and injects the JPA implementation, so a test can pass an in-memory one instead.

`UserService` depends on `UserRepository`, an interface you declare (often extending Spring Data's `JpaRepository`). It never names the implementation: Spring Data generates one at startup, a proxy backed by `SimpleJpaRepository`, and Spring injects it. In tests, inject `InMemoryUserRepository` instead — no changes to `UserService`. The high-level policy (`UserService`) is isolated from the low-level detail (JPA, database). Adding a MongoDB-backed `MongoUserRepository` requires zero changes to `UserService`. This is DIP, with the Spring container doing the wiring.

**Q: Which SOLID principle is violated when you add `if (type == CREDIT_CARD)` to handle a new payment type?**
**Short:** Adding a type-check branch for every new payment type violates OCP, since the existing method must be modified each time.

OCP. The existing `PaymentService.process()` method must be modified every time a new payment type is added. After 10 payment types, the method has 10 branches, each requiring a regression test, and all sharing the risk of a bug in one branch breaking the others. The correct design: `PaymentProcessor` interface + one class per payment type. Adding a new type adds a new class; `PaymentService` is never touched.

**Q: Which SOLID principle is most commonly violated in legacy codebases, and why?**
**Short:** SRP is the most commonly violated principle in legacy code because each small added responsibility feels harmless at the time.

SRP, because it's the most gradual violation. A class starts with one responsibility. A developer adds "just a small change" that introduces a second responsibility. Another adds a third. After 3 years, the class has 50 methods serving 6 different stakeholders. No single change felt wrong at the time. Detection: a class with more than one reason to appear in a sprint's JIRA tickets is likely violating SRP.

**Q: Can SOLID be over-applied? Give a concrete example of too much SOLID.**
**Short:** Yes — extracting every method into its own class in the name of SRP produces indirection with no real payoff.

Yes — over-applied SOLID produces abstraction with no payoff. Extracting every single method into its own class in the name of SRP produces a "class-per-function" antipattern: 200 single-method classes that are harder to navigate than 10 well-organized classes with 20 methods each. Similarly, creating an interface for every concrete class even when there's only one implementation (and always will be one) adds indirection without value. The test: "Does this abstraction make the code easier to change or test?" If no, it's unnecessary complexity. SOLID is a diagnostic tool, not a scoring system.

**Q: How do the five SOLID principles relate to testability?**
**Short:** All five SOLID principles reinforce testability, mainly by making it easy to inject test doubles in place of real dependencies.

SRP: small, focused classes are easy to test in isolation. OCP: extension via interface means you can inject test doubles without changing production code. LSP: if subtypes are substitutable, tests written against the base type work for all subtypes. ISP: narrow interfaces make test setup minimal — mock only the methods the class actually uses. DIP: inject dependencies via constructor, and tests can pass fakes/mocks instead of real infrastructure. Together: SOLID principles are the single biggest enabler of unit testing in object-oriented code.

**Q: What is the most subtle SOLID violation to detect in code review?**
**Short:** LSP violations are hardest to detect because the code compiles and passes tests while silently breaking substitutability.

LSP violations are the hardest to detect because they don't show up as a structural error — the code compiles and often passes unit tests. A subclass that weakens a postcondition (returns a narrower set of values than the parent promises), strengthens a precondition (requires more than the parent accepts), or throws an exception the parent never throws — all violate LSP silently. They cause failures at call sites that use polymorphism, which are often far from the class definition. Clue: a test that passes for the parent type but fails when you substitute the subclass.

**Q: Which GoF patterns are the usual mechanism for each SOLID principle?**
**Short:** Strategy and Decorator deliver OCP, factories and Adapter deliver DIP, role interfaces deliver ISP, and LSP is a precondition every polymorphic pattern relies on.

A principle states a goal; a pattern is a reusable shape that meets it. OCP: Strategy, Decorator, and Template Method hooks add behaviour as new classes instead of edits. DIP: Factory Method, Abstract Factory, and constructor injection keep `new ConcreteType()` out of policy code, and Adapter turns a third-party API into an interface the domain owns (ports and adapters). ISP: role interfaces, plus an Adapter or Facade that exposes a narrow view of a wide class. SRP: Facade and Command pull a coordination or an operation out of a class that was doing too much. LSP has no pattern of its own; Strategy, State, Composite, and Observer all assume any implementation can stand in for another, so an LSP break breaks all of them. In an interview, name the principle first and the pattern second.

**Q: Can a build gate enforce SOLID, and what can it not catch?**
**Short:** ArchUnit tests fail the build on wrong dependency direction and package cycles (DIP), but no tool can tell whether a class has one reason to change (SRP).

Partly. Dependency direction is structural, so ArchUnit rules written as JUnit tests can fail the build when a `..domain..` package imports a `..infrastructure..` type or when packages form a cycle; that enforces DIP at module level. Checkstyle and PMD put ceilings on class length, method count, and coupling, which flag SRP and ISP candidates. Error Prone catches some contract bugs that lead to LSP breaks, such as an `equals` override without `hashCode`. What no tool sees is responsibility: a 300-line class can serve one stakeholder and a 30-line class can serve three. Use the rules as a gate for direction and cycles, and use the size metrics only as a list of classes for a person to read.

**Q: Which SOLID principles still apply to a Java record?**
**Short:** A record cannot be subclassed, so inheritance-based OCP drops out, but LSP still binds it to every interface it implements, and SRP and ISP apply as they do to any class.

A record cannot extend a class and cannot be extended (JLS 8.10), so no subclass can override its behavior and inheritance-based OCP drops out. LSP does not drop out: a `Circle` record that implements `Shape` is a subtype of `Shape` and must honor that interface's contract like any class, and a record that overrides the generated `equals` must still keep the `Object` contract. SRP still applies: a record that groups a customer's address with their payment limits has two reasons to change and should be two records. ISP applies to the interfaces a record implements; a record implementing a wide `Exportable` interface with five methods still has to provide all five. DIP applies to the code that uses the record, not to the record: a service should depend on a `PriceSource` interface even when the values it returns are records. OCP returns through composition: a sealed interface with record implementations closes the set on purpose, and a pattern `switch` over it with no `default` must handle every case.

---

## 13. Best Practices

1. **Name the principle from the pain, not the other way round.** Start from the change that hurt ("adding SMS meant editing the invoice class") and then name the principle it points to (OCP). A design review that starts from the acronym produces speculative abstractions.
2. **Put DIP and ISP at infrastructure boundaries on day one.** Database, broker, external API and clock: each gets a narrow interface owned by the domain. These seams pay for themselves in tests.
3. **Apply OCP on the second variant.** Edit the class the first time, extract the seam the second time, and use the third case to check the abstraction.
4. **Prefer composition to inheritance for reuse.** Inheritance is where LSP breaks. Use it for true behavioral subtypes and sealed hierarchies, and use delegation everywhere else.
5. **Use constructor injection and `final` fields.** The constructor then lists every dependency, and a class with eight constructor parameters is an SRP signal you can see.
6. **Write contract tests for every interface with a fake.** Run the same test suite against the fake and the real implementation, so the two cannot drift apart and break LSP between themselves.
7. **Automate the structural checks and leave responsibility to people.** ArchUnit for dependency direction and cycles; human review for "one reason to change".

### Code review checklist

Ask these questions during code review:

- [ ] Does this class have more than one reason to change? (SRP)
- [ ] Would adding a new type require me to edit this class? (OCP)
- [ ] Does any subclass throw `UnsupportedOperationException` or weaken a contract? (LSP)
- [ ] Does any class implement an interface method it does not need? (ISP)
- [ ] Does any high-level class instantiate a low-level class with `new`? (DIP)
- [ ] Are tests coupled to concrete implementations instead of interfaces? (DIP)

### Interview preparation

SOLID questions appear in virtually every senior/staff-level Java/backend interview. Key tactics:

1. **Give a definition**, then immediately back it with a concrete code example
2. **Mention the symptom** the principle cures (not just the principle itself)
3. **State a real-world analogy** — interviewers remember candidates who can explain abstractions in plain language
4. **Discuss tradeoffs** — knowing when NOT to apply a principle shows senior-level judgment
5. **Connect to design patterns** — Strategy (OCP), Factory/DI (DIP), Adapter (DIP), Role interfaces (ISP)

### Recommended further reading

- *Clean Code* — Robert C. Martin
- *Agile Software Development: Principles, Patterns, and Practices* — Robert C. Martin
- *Clean Architecture*, by Robert C. Martin: the source of the component principles in §4.1
- *Design Patterns: Elements of Reusable Object-Oriented Software* — Gang of Four
- *Growing Object-Oriented Software Guided by Tests* — Freeman & Pryce
- [Principles Beyond SOLID](../design_principles/PrinciplesBeyondSolid.md): Tell-Don't-Ask, Command-Query Separation, Least Astonishment, Postel's Law, Separation of Concerns, Fail-Fast and Parse Don't Validate, the principles interviewers ask about after SOLID
- [Refactoring](../refactoring/refactoring.md): the step-by-step mechanics for moving code toward these principles under test

---

## 14. Case Study: Adding a Third Payment Provider to a Checkout Service

**Starting point.** A checkout service has a 900-line `CheckoutService` class. It calculates the cart total, applies coupons, charges the card through a provider SDK, writes the order row, and sends the receipt email. Payment goes through `if (provider.equals("STRIPE")) ... else if (provider.equals("ADYEN")) ...`, with each branch calling its SDK directly. The task is to add a third provider for one market. The last provider took three weeks, because each SDK's exceptions leaked into the coupon and order code, and the only tests were end-to-end tests against provider sandboxes.

**Diagnosis, one principle at a time.**

| Symptom | Principle | Evidence |
|---|---|---|
| Coupon changes and payment changes collide in the same file | SRP | Two teams (pricing and payments) edit `CheckoutService` in the same sprint |
| A new provider means a new `else if` and new SDK imports in the class | OCP, DIP | The class imports two provider SDKs directly |
| Unit tests need provider sandboxes | DIP | No seam between checkout policy and the SDK |
| A `Provider` base class has `refund()`, `capture()` and `authorize()`, and one provider has no separate capture step | ISP, LSP | Its `capture()` is a no-op that returns success, so the order shows "captured" before money moves |

**Refactor sequence.** Each step is one commit with the end-to-end tests green.

1. Write characterization tests for `CheckoutService.checkout()` with a recorded fake for each provider SDK. See [Refactoring](../refactoring/refactoring.md) §6.8.
2. Extract `PricingService` (cart total and coupons) out of `CheckoutService`. This is SRP: pricing now has one owner.
3. Introduce a `PaymentGateway` interface owned by the checkout package, with one method: `PaymentResult charge(Money amount, PaymentMethod method)`. Wrap each SDK in an adapter (`StripeGateway`, `AdyenGateway`) that maps SDK exceptions to the domain `PaymentDeclined` and `PaymentUnavailable`. This is DIP: the policy names only its own interface.
4. Split the old base class. `PaymentGateway` keeps `charge`. Providers that support a separate authorize and capture step also implement `TwoStepGateway` with `authorize` and `capture`. The no-op `capture()` is deleted, so the "captured too early" bug cannot come back. This is ISP and LSP.
5. Replace the `if` chain with a `Map<ProviderId, PaymentGateway>` built in the composition root. This is OCP.
6. Add the third provider as one new adapter class, one map entry, and one contract test suite that also runs against the two existing adapters.

**Outcome.** `CheckoutService` drops from 900 lines to about 150 lines of orchestration. The third provider is one adapter of roughly 200 lines plus its tests, and no existing class changes. Unit tests for checkout run against an in-memory `PaymentGateway` in milliseconds, and the sandbox tests move to the adapters, where they belong.

**What the team did not do.** They did not put an interface in front of `PricingService`, because it has one implementation and no test needs a double. They did not make `PaymentResult` an interface either; it is a record. SOLID was applied where the payment change hurt, and nowhere else.
