# Single Responsibility Principle (SRP)
**Part of the SOLID series** | [Back to Overview](solid_principles.md)

---

## Definition and Intent

> "A class should have only one reason to change."
> — Robert C. Martin, *Agile Software Development: Principles, Patterns, and Practices* (2002)

The more precise formulation from Martin's later writing:

> "A module should be responsible to one, and only one, actor."
> — Robert C. Martin, *Clean Architecture* (2017), Ch. 7

Martin traces the idea to the cohesion work of Tom DeMarco and Meilir Page-Jones in the 1970s and 1980s. He has restated SRP explicitly to kill the common misreading: the principle is about **one reason to change / one actor**, not "a class should do one thing."

An **actor** is a group of stakeholders whose requirements drive changes to the module. "One reason to change" is equivalent to "one actor." If your `UserService` is changed both when the HR department asks for a new report format AND when the authentication team changes the login flow, it has two reasons to change — it violates SRP.

**Intent:** Isolate the code that can change for different reasons so that a change for one actor cannot accidentally break code used by another actor.

---

## Intuition

> **One-line analogy**: SRP is like a good job description — a barista makes coffee, not manages payroll. When roles are mixed, changes to one responsibility break the other.

**Mental model**: Every class has a "reason to change" — some stakeholder whose requirements drive modifications. SRP says each class should serve exactly one stakeholder group. If your `UserService` changes when HR updates reporting requirements AND when security updates authentication — it has two stakeholders, two reasons to change, SRP is violated.

**Why it matters**: Classes that violate SRP become the "god objects" of your codebase — pulled in many directions, impossible to test independently, and constantly surprising you when a change in one area breaks something in another. SRP is the root of maintainability.

**Key insight**: "One responsibility" doesn't mean "one method" — it means one cohesive concern for one stakeholder. A class can have 20 methods if they all serve the same purpose. The test: "If this class changes, who needs to know?"

---

## What SRP Is NOT

A common misconception: SRP does not mean "a class should do only one thing" in a trivial sense. A class can have many methods as long as they all serve the same actor. SRP is about **cohesion toward a single purpose from a single stakeholder's perspective**, not about minimizing method count.

Another misconception: SRP does not mean one public method per class. Over-splitting leads to class explosion — an equally real problem.

---

## Problem It Solves

### Violation Example

```java
// BAD: This class has three distinct reasons to change:
// 1. Finance team changes the salary calculation rules
// 2. HR team changes how hours are saved/reported
// 3. DBA team changes the DB schema or persistence strategy
public class Employee {
    private String name;
    private double hourlyRate;
    private int hoursWorked;

    // REASON TO CHANGE #1: Finance changes pay calculation rules
    public double calculatePay() {
        // Overtime logic dictated by Finance department
        if (hoursWorked > 40) {
            return (40 * hourlyRate) + ((hoursWorked - 40) * hourlyRate * 1.5);
        }
        return hoursWorked * hourlyRate;
    }

    // REASON TO CHANGE #2: HR changes how work hours are recorded/reported
    public void saveHoursToReport() {
        // HR wants this formatted in a specific way
        System.out.println(name + ": " + hoursWorked + " hours");
    }

    // REASON TO CHANGE #3: DBA changes schema or persistence layer
    public void saveToDatabase() {
        // Direct DB logic embedded in the domain model
        System.out.println("INSERT INTO employees VALUES ('" + name + "', " + hoursWorked + ")");
    }
}
```

**What goes wrong:**
- Finance asks to change overtime calculation — you touch `calculatePay()`, and risk breaking `saveToDatabase()` in the same commit
- DBA changes the schema — you change `saveToDatabase()`, and might accidentally conflict with an in-flight Finance change
- Unit testing `calculatePay()` requires the class to be instantiable with all DB concerns too

```mermaid
classDiagram
    class Employee {
        -name String
        -hourlyRate double
        -hoursWorked int
        +calculatePay() double
        +saveHoursToReport()
        +saveToDatabase()
    }
    note for Employee "Three actors, one class: Finance owns calculatePay(), HR owns saveHoursToReport(), DBA owns saveToDatabase()"
```

**Class diagram — the violation.** One `Employee` class carries all three method groups, so a change requested by Finance, HR, or DBA touches the same class as the other two — exactly the "more than one reason to change" SRP forbids.

### Solution: Refactored Code

```java
// GOOD: Each class has exactly one actor driving its changes

// Actor: Finance department
public class PayCalculator {
    public double calculatePay(Employee employee) {
        if (employee.getHoursWorked() > 40) {
            return (40 * employee.getHourlyRate())
                + ((employee.getHoursWorked() - 40) * employee.getHourlyRate() * 1.5);
        }
        return employee.getHoursWorked() * employee.getHourlyRate();
    }
}

// Actor: HR department
public class HoursReporter {
    public String generateReport(Employee employee) {
        return employee.getName() + ": " + employee.getHoursWorked() + " hours";
    }
}

// Actor: DBA / Infrastructure team
public class EmployeeRepository {
    private final DataSource dataSource;

    public EmployeeRepository(DataSource dataSource) { this.dataSource = dataSource; }

    public void save(Employee employee) throws SQLException {
        // persistence logic lives here, isolated from domain rules;
        // bound parameters, never string concatenation, so a name cannot inject SQL
        try (Connection c = dataSource.getConnection();
             PreparedStatement ps = c.prepareStatement(
                 "INSERT INTO employees (name, hours_worked) VALUES (?, ?)")) {
            ps.setString(1, employee.getName());
            ps.setInt(2, employee.getHoursWorked());
            ps.executeUpdate();
        }
    }
}

// Pure domain model — no reason to change except when the data structure of an employee changes
public class Employee {
    private String name;
    private double hourlyRate;
    private int hoursWorked;

    public Employee(String name, double hourlyRate, int hoursWorked) {
        this.name = name;
        this.hourlyRate = hourlyRate;
        this.hoursWorked = hoursWorked;
    }

    public String getName() { return name; }
    public double getHourlyRate() { return hourlyRate; }
    public int getHoursWorked() { return hoursWorked; }
}
```

Now each change is isolated. Finance changing pay rules only touches `PayCalculator`. Schema changes only touch `EmployeeRepository`. You can unit test `PayCalculator` in total isolation.

```mermaid
classDiagram
    direction LR
    class Employee {
        -name String
        -hourlyRate double
        -hoursWorked int
        +getName() String
        +getHourlyRate() double
        +getHoursWorked() int
    }
    class PayCalculator {
        +calculatePay(employee) double
    }
    class HoursReporter {
        +generateReport(employee) String
    }
    class EmployeeRepository {
        +save(employee)
    }
    PayCalculator ..> Employee : reads
    HoursReporter ..> Employee : reads
    EmployeeRepository ..> Employee : persists
```

**Class diagram — the SRP-compliant fix.** `Employee` is now a pure data holder with no reason to change except its own shape; `PayCalculator` (Finance), `HoursReporter` (HR), and `EmployeeRepository` (DBA) each depend on `Employee` transiently but own exactly one actor's logic — each class now has exactly one reason to change.

---

## Real-World Analogies

**Restaurant analogy:** A kitchen has a head chef, a pastry chef, and a sous chef. Each is responsible for a distinct domain. If the pastry chef changes the dessert menu, it does not affect the sous chef's sauces. Contrast this with one person doing all cooking, cleaning, and accounting — any change in accounting could interrupt the cooking.

**Newspaper analogy:** An article has a single author. If multiple reporters co-author an article on different topics, editing one reporter's section risks accidentally changing the other's content. Single authorship = single responsibility.

**Government department analogy:** The Department of Finance and the Department of Health exist separately. Changes to tax law do not require the Health minister to sign off. SRP is organizational structure applied to code.

---

## Common Violations in Enterprise Code

1. **Service classes that do everything:**
   ```java
   // Violation: UserService handles auth, profile, notifications, and DB
   public class UserService {
       public void login(String username, String password) { ... }
       public void updateProfile(UserDTO dto) { ... }
       public void sendWelcomeEmail(User user) { ... }
       public void saveUser(User user) { ... }
       public List<User> getAllUsersForReport() { ... }
   }
   ```

2. **Domain objects with persistence logic** (Active Record pattern taken too far):
   ```java
   public class Order {
       public void save() { /* SQL here */ }
       public void calculateTotal() { /* business rule */ }
       public void sendConfirmationEmail() { /* email concern */ }
   }
   ```

3. **Utility/Helper classes becoming garbage collectors:**
   ```java
   public class Utils {
       public static String formatDate(...) { ... }
       public static void sendEmail(...) { ... }
       public static double calculateTax(...) { ... }
       public static boolean isValidCreditCard(...) { ... }
   }
   ```

4. **Controllers that contain business logic:**
   ```java
   @PostMapping("/checkout")
   public ResponseEntity checkout(@RequestBody OrderRequest request) {
       // validates, calculates, persists, and sends email — all here
   }
   ```

---

## How to Identify SRP Violations

Ask yourself:
- "If I describe what this class does, do I need the word 'and'?" — if yes, it probably has more than one responsibility
- "Who would ask me to change this class?" — if multiple departments/teams come to mind, SRP is violated
- "Can I unit test one responsibility without pulling in the other?" — if not, they are entangled

---

## How to Refactor Toward SRP

1. **List all the reasons the class might change** — write them as comments at the top
2. **Group methods by the reason they would change** — each group is a candidate for its own class
3. **Extract each group** into a focused class with a clear name
4. **Wire them together** in a coordinator/facade if needed, keeping the coordinator thin
5. **Write focused unit tests** for each extracted class

---

## Pros and Cons of Strict Adherence

### Pros
- Classes are smaller, easier to understand at a glance
- Changes are isolated, reducing the blast radius of a modification
- Testing is simpler — each class has a narrow, mockable contract
- Parallel development is easier — different actors' classes can be worked on independently
- Code reuse improves — a focused `PayCalculator` is reusable; a monolithic `Employee` is not

### Cons
- Class count increases — can feel like over-engineering on small projects
- Navigating a highly decomposed codebase requires more file jumps
- Premature SRP application to a domain you do not fully understand can result in wrong splits
- Indirection increases — a feature may now span 3-5 classes instead of 1

---

## Tradeoffs: When Is It OK to Bend the Rule?

- **Prototypes and scripts:** For throwaway code, SRP overhead is not worth it
- **Very small domain models:** If `Address` has `validate()` that is only ever called by one actor and is three lines, extracting it is needless ceremony
- **Functional decomposition alternatives:** In functional/procedural styles, pure functions naturally achieve SRP without class splitting
- **Active Record in simple CRUD apps:** Rails-style Active Record bundles persistence with the model. For apps where the persistence concern IS the only concern, this can be pragmatic

---

## Relationship to Other Principles

| Principle | Relationship |
|---|---|
| OCP | SRP makes classes small enough that OCP extension points are easy to find and safe to add |
| LSP | Classes with a single responsibility are easier to subclass safely — the contract is clear |
| ISP | SRP applied to interfaces produces ISP naturally: one interface per actor |
| DIP | Once responsibilities are separated, dependency injection is much simpler |

---

## Cross-Perspective: HLD Connections

**HLD View — Where SRP Appears in Distributed Systems**

- **Microservices** — SRP at system scale: each service owns exactly one bounded context (User Service, Order Service, Payment Service). A service that handles both user auth and order management is a God Service — the HLD equivalent of an SRP violation.
- **Single-purpose Lambda functions** — Serverless functions follow SRP by design: one function, one trigger, one responsibility. Bundling multiple concerns into one Lambda creates deployment and scaling coupling.
- **CQRS read/write separation** — Separating the write model (command handlers) from the read model (query projections) is SRP applied to service responsibilities: writes optimize for consistency; reads optimize for query performance.
- **Diagnostic signal**: if your service's deployment frequency is driven by unrelated teams' changes, it probably has too many responsibilities — an SRP violation at the service level.

---

## Interview Questions and Answers

**Q: What is the Single Responsibility Principle?**
**Short:** SRP states that a class should have only one reason to change, meaning it answers to a single actor or stakeholder.

A: A class should have only one reason to change, meaning it should be responsible to a single actor or stakeholder. If two different teams' requirements can cause a class to change, it has multiple responsibilities and should be split.

---

**Q: How is "one reason to change" different from "one method"?**
**Short:** SRP is about whether multiple independent stakeholders drive changes to a class, not about how many methods it has.

A: They are not the same. A class can have many methods — all of them contributing to one actor's concerns — and still comply with SRP. The question is not about method count but about whether multiple independent stakeholders drive changes to the class.

---

**Q: Can you give an example of an SRP violation you have encountered?**
**Short:** A UserService that bundles authentication, profiles, email, and persistence forces unrelated changes through the same class.

A: A common real-world example is a `UserService` that handles authentication, profile management, email notifications, and database persistence. Changing the email template requires touching the same class as changing the login algorithm. Extracting `EmailNotificationService`, `UserRepository`, and `AuthService` gives each its own reason to change.

---

**Q: Does SRP lead to too many small classes?**
**Short:** Applied mechanically, yes — over-splitting into one-method classes causes class explosion, which is just as harmful.

A: It can if applied mechanically. The goal is cohesion toward a single actor, not minimizing class size. A `PayCalculator` with five private helper methods all serving Finance is fine. Over-splitting into one-method classes is "class explosion" and is just as harmful. SRP is a judgment call guided by "who changes this, and for what reason?"

---

**Q: How does SRP relate to the concept of cohesion?**
**Short:** SRP is the formal articulation of high cohesion, anchoring a class's unified purpose to a specific real-world actor.

A: SRP is the formal articulation of high cohesion. High cohesion means the methods and data of a class are strongly related and serve a unified purpose. SRP adds precision by anchoring that purpose to a real-world actor, making it actionable during design.

---

**Q: SRP says a class should have "one reason to change" — one reason according to whom?**
**Short:** According to a single actor — the stakeholder group whose requirements drive changes to it.

A: According to a single actor: a group of stakeholders whose requirements drive changes to the module. It is not "one reason" in the sense of any conceivable code diff — it is one *stakeholder group*. A `UserService` that changes both when HR wants a new report format and when the auth team changes the login flow answers to two actors, so it has two reasons to change even though both changes touch "user" code. The actor framing is what separates SRP from a vague "keep classes small" rule.

---

**Q: Give an example where splitting a class to satisfy SRP would make the design worse.**
**Short:** Extracting a three-line Address.validate() used only by one actor adds ceremony with no benefit.

A: If `Address` has a `validate()` method that is three lines long and is only ever called by one actor, extracting it into its own class is needless ceremony. SRP is about isolating concerns that actually change independently for different stakeholders — a tiny, single-caller method has no independent reason to change at all. Applying SRP mechanically here adds an extra file and an extra hop to read, for zero decoupling benefit. Reserve the extraction for methods that genuinely serve a different actor than the rest of the class.

---

**Q: What two questions help you spot an SRP violation during code review?**
**Short:** Whether describing the class needs the word "and," and whether multiple teams would ask to change it.

A: Ask "if I describe what this class does, do I need the word 'and'?" — needing "and" signals more than one responsibility. Then ask "who would ask me to change this class?" — if multiple departments or teams come to mind, SRP is violated. A third check: "can I unit test one responsibility without pulling in the other?" — if the responsibilities are entangled in setup, they were never actually separate. Use all three together rather than relying on any single heuristic.

---

**Q: Why is a `Utils` class with `formatDate`, `sendEmail`, `calculateTax`, and `isValidCreditCard` an SRP violation?**
**Short:** It bundles unrelated concerns from different actors into one class with no unifying purpose.

A: Each static method answers to a completely different actor — date formatting serves presentation, email serves notifications, tax calculation serves finance, and card validation serves payments. The class has no cohesive purpose beyond "things that didn't have an obvious home," so any of the four teams touching their method risks an unrelated merge conflict or accidental regression in the other three. The fix is extracting each into its own focused class named for its actual concern, not a shared grab-bag.

---

**Q: How does a checkout controller that validates, calculates, persists, and emails in one method violate SRP?**
**Short:** It handles four separate actors' concerns in one handler, so any team's change risks the other three.

A: The controller mixes validation logic, pricing/business rules, persistence, and notification — four actors (API contract owners, finance, DBAs, and the messaging team) all have a legitimate reason to change that same method. A change to the email template now sits in the same diff, and the same test run, as a change to the discount calculation. The fix is to keep the controller thin and delegate each concern to its own service, so the controller's only reason to change is the shape of the HTTP request/response.

---

**Q: What is the Active Record pattern's tension with SRP, and when is it acceptable to bend the rule?**
**Short:** Active Record bundles persistence with the domain model, which SRP forbids in general but is pragmatic for simple CRUD.

A: Active Record — a domain object that also knows how to `save()` itself — bundles a persistence reason to change into what should be a pure domain class, which is exactly the pattern SRP's `Employee.saveToDatabase()` violation warns against. For apps where the persistence concern genuinely *is* the only concern — simple CRUD screens with no independent business logic — this bundling is pragmatic rather than harmful, because there is no second actor to conflict with the first. The rule to bend is proportional to how much real business logic sits alongside the persistence code; the more logic, the more the bundling costs.

---

**Q: Walk through the process for refactoring a class that violates SRP.**
**Short:** List its reasons to change, group methods by reason, extract each group, then wire and test them.

A: First, list every reason the class might change as comments at the top — this makes the hidden actors visible. Second, group its methods by which reason/actor they serve; each group is a candidate class. Third, extract each group into its own focused, clearly named class. Fourth, wire the extracted classes together through a thin coordinator or facade if the caller still needs one entry point, keeping that coordinator itself free of logic. Finally, write focused unit tests for each extracted class now that it can be tested in isolation.

---

**Q: How does SRP show up at the microservices level in distributed systems?**
**Short:** Each service should own exactly one bounded context; a service serving two actors is a "God Service."

A: SRP at system scale means each microservice owns exactly one bounded context — a User Service, an Order Service, a Payment Service — rather than one service handling both user authentication and order management. A service handling two unrelated concerns is the distributed-systems equivalent of an SRP-violating class: a God Service. A useful diagnostic is deployment frequency — if a service's releases are driven by unrelated teams' changes, it likely has too many responsibilities at the service level, same as a class with too many actors.

---

**Q: What's the practical cost of applying SRP too aggressively?**
**Short:** Class count balloons and one feature can span three to five classes, adding indirection to follow.

A: Over-splitting produces "class explosion" — many tiny classes, often one method each, that add file-navigation overhead without real decoupling benefit. A single feature that used to live in one class can now span three to five classes, so understanding a change means jumping through several files instead of reading one. Premature SRP application to a domain you don't yet understand well can also produce the wrong split, since the real actor boundaries aren't clear yet. The fix is treating SRP as a judgment call guided by "who changes this, for what reason," not a rule to apply mechanically to every class.

---

**Q: How does SRP relate to the Interface Segregation Principle?**
**Short:** ISP is SRP applied to interfaces — one interface per actor instead of one class per actor.

A: SRP applied to interfaces produces ISP naturally: just as a class should serve one actor, an interface should serve one client role. A fat interface bundling methods for multiple unrelated clients is the interface-level version of a class with multiple reasons to change. Splitting responsibilities at the class level (SRP) and splitting contracts at the interface level (ISP) are the same underlying discipline applied at two different granularities.

---

**Interview Tip:** When answering SRP questions, always anchor your answer in the "actor" framing (not just "does one thing"). Interviewers who know SRP well look for the actor/stakeholder framing — it signals you have read the source, not just a surface-level summary.
