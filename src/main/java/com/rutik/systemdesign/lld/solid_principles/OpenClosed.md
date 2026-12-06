# Open/Closed Principle (OCP)
**Part of the SOLID series** | [Back to Overview](solid_principles.md)

---

## Definition and Intent

> "Software entities (classes, modules, functions) should be open for extension, but closed for modification."
> — Bertrand Meyer (1988), popularized by Robert C. Martin

**Open for extension:** You can add new behavior to the entity.
**Closed for modification:** Adding new behavior does not require changing the entity's existing, tested source code.

**Intent:** Protect stable, tested code from the ripple effects of new requirements. When you follow OCP, adding a new feature means writing new code, not editing old code. This dramatically reduces regression risk.

The mechanism: define stable abstractions and let new behavior be introduced as new implementations of those abstractions.

---

## Intuition

> **One-line analogy**: OCP is like a power strip — you add new devices by plugging into an existing outlet (extension), never by opening up the strip and rewiring it (modification).

**Mental model**: When new requirements arrive, if you must edit existing, tested code — every change risks breaking what already works. OCP solves this by designing classes around stable abstractions. New behaviors are added as new implementations of those abstractions. The existing code is "closed" (don't touch it); the abstraction point is "open" (add new implementations freely). Strategy, Decorator, and Factory Method patterns are OCP in action.

**Why it matters**: Every time you edit existing code, you risk regressions. OCP-compliant design minimizes edits to working code, making systems safer to extend. Test coverage becomes more tractable — new code gets new tests; existing code's tests still pass unchanged.

**Key insight**: OCP is achieved through abstraction, not through never-changing code. The key is to identify the right abstraction points early — where do you expect variation? Abstract those; keep the stable core closed. Abstracting too early (YAGNI violation) is as bad as not abstracting at all.

---

## Historical Context

Meyer's original OCP (1988) referred to **implementation inheritance** as the extension mechanism — subclass to extend. Martin's modern OCP (1996+) uses **polymorphism and interfaces** as the primary mechanism. Modern Java OCP almost always means: depend on interfaces, add new implementations, never touch the interface or its callers.

---

## Problem It Solves

### Violation Example

```java
// BAD: Every new shape requires modifying AreaCalculator
// This class will never be "done" — it grows forever
public class AreaCalculator {

    public double calculateArea(Object shape) {
        if (shape instanceof Circle c) {
            return Math.PI * c.getRadius() * c.getRadius();
        } else if (shape instanceof Rectangle r) {
            return r.getWidth() * r.getHeight();
        } else if (shape instanceof Triangle t) {
            // Added when Triangle was introduced — touched existing class
            return 0.5 * t.getBase() * t.getHeight();
        }
        // Tomorrow: add Hexagon, Pentagon, etc. — always modify this class
        throw new IllegalArgumentException("Unknown shape: " + shape.getClass());
    }
}

class Circle {
    private double radius;
    public Circle(double radius) { this.radius = radius; }
    public double getRadius() { return radius; }
}

class Rectangle {
    private double width, height;
    public Rectangle(double w, double h) { this.width = w; this.height = h; }
    public double getWidth() { return width; }
    public double getHeight() { return height; }
}

class Triangle {
    private double base, height;
    public Triangle(double b, double h) { this.base = b; this.height = h; }
    public double getBase() { return base; }
    public double getHeight() { return height; }
}
```

**What goes wrong:**
- Every new shape requires opening `AreaCalculator` and modifying it
- The risk of breaking `Circle` area calculation when adding `Triangle` is real
- `instanceof` chains are a well-known OCP violation smell
- The class accumulates dead code for deprecated shapes — it never shrinks
- Unit tests for existing shapes must be re-run every time a new shape is added

### Solution: Refactored Code (OCP Compliant)

```java
// GOOD: AreaCalculator is closed for modification, open for extension via the Shape interface

// The stable abstraction
public interface Shape {
    double calculateArea();
}

// Each new shape is a new class — AreaCalculator is never touched
public class Circle implements Shape {
    private double radius;
    public Circle(double radius) { this.radius = radius; }

    @Override
    public double calculateArea() {
        return Math.PI * radius * radius;
    }
}

public class Rectangle implements Shape {
    private double width, height;
    public Rectangle(double width, double height) {
        this.width = width;
        this.height = height;
    }

    @Override
    public double calculateArea() {
        return width * height;
    }
}

// NEW: Adding a triangle requires zero changes to AreaCalculator or existing shapes
public class Triangle implements Shape {
    private double base, height;
    public Triangle(double base, double height) {
        this.base = base;
        this.height = height;
    }

    @Override
    public double calculateArea() {
        return 0.5 * base * height;
    }
}

// AreaCalculator never needs to change — ever
public class AreaCalculator {
    public double calculateTotalArea(List<Shape> shapes) {
        return shapes.stream()
                     .mapToDouble(Shape::calculateArea)
                     .sum();
    }
}
```

Now adding `Hexagon`, `Pentagon`, or any future shape means writing a new class only. `AreaCalculator` and the existing shapes are never touched. Their tests never break.

The class diagram below makes the OCP mechanism visible: `Shape` is the stable abstraction — the single "open" extension point — while `Circle`, `Rectangle`, and `Triangle` are interchangeable, unboundedly-growable implementations. `AreaCalculator` depends only on `Shape`, never on any concrete shape, so it is "closed" — it never needs to change again.

```mermaid
classDiagram
    direction LR
    class Shape {
        <<interface>>
        +calculateArea() double
    }
    class Circle {
        -radius double
        +calculateArea() double
    }
    class Rectangle {
        -width double
        -height double
        +calculateArea() double
    }
    class Triangle {
        -base double
        -height double
        +calculateArea() double
    }
    class AreaCalculator {
        +calculateTotalArea(shapes List~Shape~) double
    }
    Shape <|.. Circle
    Shape <|.. Rectangle
    Shape <|.. Triangle
    AreaCalculator "1" --> "*" Shape : sums area of
```

---

## A More Enterprise-Level Example: Payment Processing

```java
// VIOLATION: Payment processor with type-switching
public class PaymentProcessor {
    public void processPayment(String paymentType, double amount) {
        if (paymentType.equals("CREDIT_CARD")) {
            // Stripe API logic
            System.out.println("Processing credit card via Stripe: $" + amount);
        } else if (paymentType.equals("PAYPAL")) {
            // PayPal API logic
            System.out.println("Processing PayPal payment: $" + amount);
        } else if (paymentType.equals("CRYPTO")) {
            // Newly added — required modifying this class
            System.out.println("Processing crypto payment: $" + amount);
        }
    }
}
```

The OCP-compliant rewrite keeps the class name `PaymentProcessor` but changes what it depends on, so the two versions belong in separate compilation units:

```java
// OCP-COMPLIANT SOLUTION:
public interface PaymentGateway {
    void processPayment(double amount);
}

public class StripeGateway implements PaymentGateway {
    @Override
    public void processPayment(double amount) {
        System.out.println("Processing credit card via Stripe: $" + amount);
    }
}

public class PayPalGateway implements PaymentGateway {
    @Override
    public void processPayment(double amount) {
        System.out.println("Processing PayPal payment: $" + amount);
    }
}

// Adding crypto: new class, zero modifications to PaymentProcessor
public class CryptoGateway implements PaymentGateway {
    @Override
    public void processPayment(double amount) {
        System.out.println("Processing crypto payment: $" + amount);
    }
}

// Closed for modification — accepts any PaymentGateway
public class PaymentProcessor {
    private final PaymentGateway gateway;

    public PaymentProcessor(PaymentGateway gateway) {
        this.gateway = gateway;
    }

    public void processPayment(double amount) {
        gateway.processPayment(amount);
    }
}
```

---

## Real-World Analogies

**Electrical outlets:** An outlet is closed for modification (you cannot rewire it every time a new device is invented), but it is open for extension — any device with the correct plug can use it. The plug interface is the abstraction.

**Browser plugins:** Firefox's extension system allows you to add AdBlock, password managers, developer tools — without modifying Firefox's source code. The extension API is the stable abstraction.

**Tax deduction rules:** A tax calculator defines a `Deduction` interface. New tax laws are new implementations of `Deduction` — the calculator itself never changes.

---

## Common Violations in Enterprise Code

1. **Long if-else / switch chains on type or enum:**
   ```java
   switch (notification.getType()) {
       case EMAIL -> sendEmail(...);
       case SMS   -> sendSms(...);
       case PUSH  -> sendPush(...);
       // Adding SLACK requires modifying this class
   }
   ```

2. **Report generators with format branching:**
   ```java
   public byte[] generateReport(String format) {
       if (format.equals("PDF")) { ... }
       else if (format.equals("CSV")) { ... }
       else if (format.equals("EXCEL")) { ... }
   }
   ```

3. **Discount calculators with customer-type branching:**
   ```java
   public double applyDiscount(Customer customer, double price) {
       if (customer.getType() == PREMIUM) return price * 0.8;
       if (customer.getType() == VIP) return price * 0.6;
       return price;
   }
   ```

---

## Design Patterns That Embody OCP

| Pattern | How It Achieves OCP |
|---|---|
| **Strategy** | New behavior via new strategy class; context never changes |
| **Template Method** | Base class closed; subclasses extend via overrides |
| **Decorator** | Wrap existing object with new behavior; original is untouched |
| **Factory / Abstract Factory** | New products added without changing factory client |
| **Observer** | New observers added without changing subject |
| **Chain of Responsibility** | New handlers added without changing the chain setup |

---

## Code Smell Indicators

- `instanceof` checks in non-trivial logic paths
- `switch` on `getType()`, `getClass()`, or enum values in business logic
- Comments like `// Added for feature X` appearing repeatedly in the same method
- A class that has been modified in every sprint for the past year
- Test files that grow unboundedly as new features are added

---

## Pros and Cons

### Pros
- Adding features is lower risk — existing tests still pass without any changes
- Encourages good abstractions, which also help with testability and DIP
- Parallel development: two engineers can add two new implementations simultaneously
- Promotes the Strategy, Decorator, and Template Method patterns — all battle-tested

### Cons
- Requires up-front design work to identify the right abstraction
- Over-applying OCP leads to premature abstraction — designing extension points for requirements that never come
- The first time you see a new kind of variation, it is often not clear what the right abstraction is
- Can increase class count significantly

---

## Tradeoffs: When Is It OK to Bend the Rule?

- **YAGNI (You Aren't Gonna Need It):** Do not create an abstraction for extension until you have seen the requirement twice. Build the if-else first; refactor to OCP when the second variant arrives. This is pragmatic and avoids over-engineering.
- **Simple scripts and utilities:** A CLI tool that formats three output types does not need a `Formatter` interface hierarchy.
- **Configuration-driven variation:** Sometimes a data-driven approach (strategy map or configuration) is cleaner than class hierarchies.
- **Sealed class hierarchies (Java 17+):** When you intentionally want an exhaustive set of types (sum types), sealed classes + pattern matching are more appropriate than open extension hierarchies.

The four bullets above collapse into one decision path: check for recurrence (YAGNI) first, then whether the type set is meant to be closed (sealed classes), then whether the variation is simpler as data than as code (configuration-driven) — only what's left over earns a full OCP abstraction.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["New variant of<br/>behavior needed"]) --> B{"Seen this variation<br/>at least twice?"}
    B -- No --> C("Write plain if-else<br/>YAGNI")
    B -- Yes --> D{"Is the set of types<br/>fixed by design?"}
    D -- Yes --> E("Sealed classes +<br/>pattern matching")
    D -- No --> F{"Simpler as data<br/>than as classes?"}
    F -- Yes --> G("Configuration-driven<br/>strategy map")
    F -- No --> H(["Extract stable interface:<br/>true OCP"])

    class A io
    class B,D,F mathOp
    class C base
    class E frozen
    class G req
    class H train
```

---

## Common Misconceptions

1. **"OCP means never modify any code."** — False. You can and should modify code when fixing bugs or making structural improvements. OCP specifically means: adding new behavior should not require modifying existing, correct code.

2. **"OCP requires inheritance."** — False in modern practice. Composition and interface implementation are the preferred mechanisms. Inheritance can achieve OCP but brings LSP risks.

3. **"OCP means every class needs an interface."** — False. Only classes at the boundary where variation is expected need abstraction. Over-interfacing is real overhead.

---

## Relationship to Other Principles

| Principle | Relationship |
|---|---|
| SRP | SRP produces small, focused classes that are easier to close for modification |
| LSP | OCP relies on polymorphism; LSP ensures that polymorphism is safe and correct |
| ISP | Narrow interfaces (ISP) are easier to implement correctly, making OCP extensions cheaper |
| DIP | DIP is OCP at the architectural level — both invert the dependency direction toward abstractions |

---

## Cross-Perspective: HLD Connections

**HLD View — Where OCP Appears in Distributed Systems**

- **Plugin architectures** — Proxies and API gateways such as Kong (Lua and Go plugins) and Envoy (HTTP filters, including Wasm filters) support plugin models: new capabilities (rate limiting, auth, transformations) are added as plugins without modifying the gateway core. Adding a feature means deploying a plugin, not patching the gateway.
- **Feature flags** — New behavior is written and deployed behind a flag and enabled step by step. The flag check is one small edit at the branch point. The old code path stays in place and keeps serving traffic until the flag flips, which is OCP applied to rollout rather than to class design.
- **Event-driven extensibility** — Publishing domain events (OrderPlaced) allows new consumers to react (analytics, recommendations, email) without modifying the order service. The order service is closed for modification; the system is open for extension via new consumers.
- **Schema evolution** — Adding new optional fields to Protobuf/Avro schemas (in Avro, a new field needs a default value) extends the contract without breaking existing consumers — OCP applied to data contracts.

---

## Interview Questions and Answers

**Q: What does "open for extension, closed for modification" mean?**
**Short:** You add new behavior by writing new code rather than editing the existing, already-tested code.

A: It means you can add new behavior to a system by writing new code — new classes, new implementations — without changing the existing code that already works and is already tested. The stability of the existing code is protected while the system remains flexible.

---

**Q: How do you achieve OCP in Java?**
**Short:** OCP in Java is achieved through interfaces and polymorphism, so a new variant is a new implementation, not a client-code change.

A: Through interfaces and polymorphism. Define a stable interface representing the concept that varies (e.g., `Shape`, `PaymentGateway`, `NotificationSender`). When a new variant is needed, write a new implementation of that interface. The client code, which depends only on the interface, never needs to change.

---

**Q: Isn't it impossible to be completely closed for modification?**
**Short:** Yes — the realistic goal is strategic closure along the axes your system is most likely to change, not universal closure.

A: Yes — and that's acknowledged. The goal is strategic closure: identify the axes along which your system is most likely to change, and close for modification along those axes. You cannot close for all possible changes, so you prioritize the most likely ones.

---

**Q: What is the relationship between OCP and the Strategy pattern?**
**Short:** Strategy embodies OCP directly — the context class stays closed while a new strategy class is the extension point.

A: Strategy is one of the primary design patterns that embodies OCP. The context class (e.g., `PaymentProcessor`) is closed — it never changes. The strategy (e.g., `PaymentGateway`) is the extension point. Adding a new payment method means writing a new strategy class, not touching the processor.

---

**Q: Can you give an example of OCP violation and how you refactored it?**
**Short:** A switch-on-type notification service was refactored into one NotificationSender implementation per channel plus a registry.

A: The classic one is a notification service with a `switch (type)` over EMAIL, SMS, and PUSH, where every new channel means reopening the same method. Adding SLACK there meant editing a method that already had three tested branches, so the whole existing suite had to be re-run and any shared state in the method was a regression risk. The refactor extracted a `NotificationSender` interface with one implementation per channel and a registry keyed by type; SLACK then arrived as one new class plus one new test, with zero edits to the existing senders or the dispatcher. State the contrast explicitly in the interview: the switch version puts working code at risk on every addition, the interface version cannot.

---

**Q: How did Meyer's original 1988 formulation of OCP differ from Martin's modern version?**
**Short:** Meyer's OCP extended behavior via inheritance; Martin's modern OCP extends it via interfaces and polymorphism.

A: Meyer's original OCP (1988) treated implementation inheritance as the extension mechanism — you subclassed to extend behavior. Martin's modern OCP (1996 onward) uses polymorphism and interfaces as the primary mechanism instead. Modern Java OCP almost always means depending on interfaces, adding new implementations, and never touching the interface or its callers, rather than subclassing a concrete base. Knowing this history explains why "extension via inheritance" answers sound dated in an interview compared to "extension via interfaces."

---

**Q: What's the classic code smell that signals an OCP violation before you even read the logic?**
**Short:** instanceof checks and switch statements on type or enum inside business logic.

A: `instanceof` checks and `switch` statements on `getType()`, `getClass()`, or an enum value in non-trivial business logic are the textbook OCP smell — each new variant forces you to reopen and edit that same method. Other tells are a comment like `// Added for feature X` recurring in the same method, or a class that has been modified in every sprint for the past year. Spotting the smell early is cheaper than refactoring an established type-switch after a dozen cases have accumulated.

---

**Q: In the `AreaCalculator` `instanceof`-chain example, what specifically goes wrong as new shapes are added?**
**Short:** Every new shape forces reopening AreaCalculator, risking a break in an existing shape's calculation.

A: Every new shape — Hexagon, Pentagon, and so on — requires opening `AreaCalculator` and adding another branch, and the risk of accidentally breaking `Circle`'s calculation while adding `Triangle` is real because they now share one method body. The class also accumulates dead branches for deprecated shapes since it never shrinks, and unit tests for every existing shape must be re-run whenever a new one is added. The OCP-compliant fix extracts a `Shape` interface so `AreaCalculator` sums areas polymorphically and never needs to change again.

---

**Q: How does the Decorator pattern embody OCP?**
**Short:** Decorator wraps an existing object with new behavior while leaving the original class completely untouched.

A: Decorator adds new behavior by wrapping an existing object rather than modifying its class — the original implementation stays closed for modification while the system stays open for extension via new wrapper types. This is the same mechanism Java's I/O stream classes use (`BufferedInputStream` wrapping a `FileInputStream`). Contrast it with Strategy, which swaps out an entire algorithm rather than layering additional behavior on top of one.

---

**Q: What's YAGNI's role as the counterforce to OCP?**
**Short:** Don't build an abstraction for extension until you've seen the same kind of variation requirement twice.

A: YAGNI (You Aren't Gonna Need It) says: build the plain if-else first, and only refactor to an OCP abstraction once the second variant of that same kind of change actually arrives. Abstracting on the first occurrence risks guessing the wrong abstraction, since you don't yet know the real shape of the variation. This is the pragmatic answer to "isn't OCP over-engineering for small projects?" — OCP is earned by observed recurrence, not applied preemptively everywhere.

---

**Q: When is a sealed class hierarchy a better fit than an open OCP extension point?**
**Short:** When you intentionally want a closed, exhaustive set of types known and checked at compile time.

A: Sealed classes (Java 17+) are for when the set of types is meant to be *closed* by design — you want the compiler to force exhaustive handling of every known subtype via pattern matching, rather than leaving the hierarchy open for arbitrary future extensions. This is the opposite intent of OCP's usual "add new implementations freely" goal, and it is the right call whenever the domain genuinely has a fixed, known set of variants rather than an unbounded one. Choosing between sealed classes and an open interface hierarchy is itself a design decision, not a default.

---

**Q: Does OCP mean you should never modify existing code?**
**Short:** No — bug fixes and structural improvements are fine; OCP only forbids editing code to add new behavior.

A: No, that's a common misconception. You can and should modify code to fix bugs or make structural improvements. OCP specifically means that adding *new behavior* should not require modifying existing, already-correct, already-tested code — it says nothing about correcting code that was wrong to begin with. Conflating the two leads people to treat OCP as an excuse to avoid necessary refactoring, which was never the intent.

---

**Q: Does OCP require using inheritance?**
**Short:** No, modern practice prefers composition and interface implementation over inheritance for extension.

A: No — that's false in modern practice. Composition and interface implementation are the preferred mechanisms for achieving OCP today; inheritance can achieve it too, but it brings the risk of Liskov Substitution violations that composition avoids. A `Shape` interface implemented by independent classes is generally safer than a base `Shape` class extended by subclasses, because there's no shared mutable state or overridden-method contract to accidentally break.

---

**Q: How does event-driven architecture apply OCP at the HLD level?**
**Short:** Publishing a domain event lets new consumers react to it without modifying the publishing service.

A: Publishing a domain event like `OrderPlaced` lets new consumers — analytics, recommendations, an email service — subscribe and react without any change to the order service that publishes it. The order service stays closed for modification while the system as a whole stays open for extension via new event consumers. This is the same OCP mechanism as the `Shape` interface, applied at the scale of services communicating over an event bus instead of classes communicating over a method call.

---

**Q: How does schema evolution in Protobuf or Avro relate to OCP?**
**Short:** Adding optional fields extends a data contract without modifying or breaking any existing consumer.

A: Adding new optional fields to a Protobuf or Avro schema (in Avro, each new field needs a default so that old data still reads) extends the contract without breaking the consumers that were already reading the old shape — the schema is open for extension but closed for modification of the fields already in use. Existing consumers keep working unmodified against the new schema version, exactly as `AreaCalculator` keeps working unmodified when a new `Shape` implementation is added. This is OCP applied to data contracts rather than to classes.

---

**Interview Tip:** Many interviewers ask about OCP and expect "use interfaces." Go deeper — explain why the abstraction must be at the right level, mention YAGNI as the counterforce, and name specific design patterns (Strategy, Decorator). Candidates who mention tradeoffs are seen as senior-level thinkers.
