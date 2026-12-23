# Visitor Pattern

## 1. Pattern Name & Category

**Pattern Name:** Visitor
**Category:** Behavioral
**GoF Classification:** Behavioral Design Pattern (Gang of Four, "Design Patterns: Elements of Reusable Object-Oriented Software", 1994)

---

## 2. Intent

Represent an operation to be performed on elements of an object structure, letting you define a new operation without changing the classes of the elements on which it operates.

---

## Intuition

> **One-line analogy**: Visitor is like a tax inspector visiting different types of businesses — the inspector (visitor) adapts their inspection process based on the business type (element), without the businesses needing to change for each inspector.

**Mental model**: You have a stable object structure (AST nodes, document elements, company departments) and want to add new operations over it without modifying the element classes. Visitor separates the operation (Visitor class) from the data (Element class). Each Visitor implements `visit(ConcreteElementA)`, `visit(ConcreteElementB)` etc. Elements implement `accept(Visitor)` which calls `visitor.visit(this)`. Adding a new operation = new Visitor class; element classes unchanged. This is "double dispatch."

**Why it matters**: Compilers use Visitor for AST traversals (type checking, code generation, optimization passes — each is a Visitor). Document export (export to PDF, HTML, Markdown — each is a Visitor over document elements). The pattern lets you add new operations to a class hierarchy without the Open/Closed Principle violation of modifying every class.

**Key insight**: Visitor is the "add operations without modifying classes" pattern, but it has the inverse weakness: adding new element types requires modifying every Visitor. Use it when element types are stable but operations change frequently; use other patterns when element types change frequently.

---

## 3. Problem Statement

### The Problem
You have a stable object structure (a class hierarchy — e.g., AST nodes, file system items, UI components) and you need to perform many distinct, unrelated operations on these objects. Adding each new operation as a method to every class pollutes the class hierarchy with unrelated concerns and forces you to modify all element classes every time a new operation is needed.

### Scenario 1: Compiler Abstract Syntax Tree (AST)
A compiler has AST node types: `NumberLiteral`, `BinaryOp`, `Variable`, `IfStatement`, `FunctionCall`. You need to perform multiple operations on this tree:
- Evaluate the expression (interpreter)
- Generate code (code generator)
- Pretty-print the AST (formatter)
- Perform type checking
- Compute cyclomatic complexity

Without Visitor, you'd add `evaluate()`, `generateCode()`, `prettyPrint()`, `typeCheck()`, and `computeComplexity()` to every AST node class. Every new analysis pass requires modifying all node classes. AST node classes become bloated with unrelated operations.

### Scenario 2: E-commerce order system
You have order items: `PhysicalProduct`, `DigitalProduct`, `Subscription`. You need operations: compute shipping cost, apply tax, generate invoice line, compute discount. Without Visitor, each new operation requires modifying all three product classes.

---

## 4. Solution

Separate the operations from the object structure by creating a **Visitor** interface with one `visit()` method for each element type in the hierarchy. Each concrete visitor implements all these methods, encapsulating one complete operation.

Each element in the hierarchy implements an `accept(Visitor v)` method that simply calls `v.visit(this)` — this is called **double dispatch**. The first dispatch selects the `accept()` method based on the element's runtime type. The second dispatch selects the visitor's implementation based on the visitor's runtime type. The overload itself is fixed at compile time, because `this` inside each `accept()` has the concrete element type.

New operations are added by creating new Visitor implementations — no modification to the element classes is required.

---

## 5. UML Structure

```mermaid
classDiagram
    class Visitor {
        <<interface>>
        +visitConcreteElementA(a)
        +visitConcreteElementB(b)
    }
    class ConcreteVisitor1 {
        +visitConcreteElementA(a)
        +visitConcreteElementB(b)
    }
    class ConcreteVisitor2 {
        +visitConcreteElementA(a)
        +visitConcreteElementB(b)
    }
    class Element {
        <<interface>>
        +accept(v Visitor) void
    }
    class ConcreteElementA {
        +accept(v Visitor) void
        +operationA()
    }
    class ConcreteElementB {
        +accept(v Visitor) void
        +operationB()
    }
    class ObjectStructure {
        -elements List~Element~
        +accept(v Visitor) void
    }
    class Client

    Visitor <|.. ConcreteVisitor1 : implements
    Visitor <|.. ConcreteVisitor2 : implements
    Element <|.. ConcreteElementA : implements
    Element <|.. ConcreteElementB : implements
    ObjectStructure "1" o-- "*" Element : holds
    Client ..> ConcreteVisitor1 : uses
    Client ..> ConcreteVisitor2 : uses
    Client ..> ObjectStructure : uses
```

Two independent hierarchies meet only through `accept()`/`visit()`: adding a third `ConcreteVisitor` touches nothing in the Element hierarchy, but adding a third concrete element forces every existing `ConcreteVisitor` to grow a new method — the double-dispatch tradeoff made visible.

**Double Dispatch Flow:**
```mermaid
sequenceDiagram
    participant Client
    participant ObjectStructure as objectStructure
    participant ElementA as elementA
    participant Visitor as visitor

    Client->>ObjectStructure: accept(visitor)
    ObjectStructure->>ElementA: accept(visitor)
    Note right of ElementA: 1st dispatch — selects by element's runtime type
    ElementA->>Visitor: visitA(this)
    Note right of Visitor: 2nd dispatch — selects by visitor's type
    Note over Visitor: visitor's logic for element A executes
```

Two single dispatches compose into one double dispatch: `elementA.accept(visitor)` resolves by the element's runtime type, then `visitor.visitA(this)` resolves by the visitor's type — together picking the exact operation for that element without any `instanceof` check.

---

## 6. How It Works — Step-by-Step

1. **Define the Visitor interface** with one `visit(ConcreteElementX)` method for each element type. This is the key — the interface must enumerate all element types upfront.

2. **Define the Element interface** with `accept(Visitor v)`. Each concrete element implements `accept()` by calling `v.visit(this)`.

3. **Implement Concrete Elements:** Each element class implements `accept()` as `visitor.visitThisType(this)`. The element's own operations (unrelated to visitors) stay in the element class.

4. **Implement Concrete Visitors:** Each visitor class implements all `visit()` methods, one for each element type. This is where the operation logic lives.

5. **Client creates a visitor instance** (e.g., `new TaxCalculatorVisitor()`).

6. **Client traverses the object structure**, calling `element.accept(visitor)` on each element.

7. **Double dispatch occurs:** `accept()` on the element ensures the correct `visit()` overload is called on the visitor, based on the element's concrete type — even if the element is referenced via an interface.

8. **The visitor accumulates results** or performs side effects across all elements.

---

## 7. Key Components

| Component | Role |
|---|---|
| **Visitor (interface)** | Declares `visit()` methods for each concrete element type |
| **ConcreteVisitor** | Implements one complete operation across all element types |
| **Element (interface)** | Declares `accept(Visitor)` — the entry point for double dispatch |
| **ConcreteElement** | Implements `accept()` as `visitor.visitThisType(this)`; contains element data |
| **ObjectStructure** | Holds a collection of elements; provides a way to iterate and accept visitors |
| **Client** | Creates visitors and triggers traversal of the object structure |

---

## 8. When to Use

- **Stable class hierarchy, many operations:** When you have a fixed set of element types but frequently add new operations. Adding a new visitor is easy; adding a new element type is hard (requires updating all visitors).
- **Unrelated operations on an object structure:** When you want to avoid polluting element classes with operations that don't belong to their core responsibility.
- **Operations need to accumulate state:** When a visitor needs to collect data across multiple elements (e.g., total price, complexity score), it's natural to store that state in the visitor.
- **AST traversals in compilers:** Type checking, code generation, optimization passes — each is a visitor over the AST.
- **Document object models:** Rendering, serialization, validation of document trees.
- **Composite pattern + Visitor:** Visitor pairs naturally with Composite to traverse tree structures.
- **Reporting and analytics:** Computing metrics over a complex object graph without modifying the objects.

---

## 9. When NOT to Use

- **Frequently changing element hierarchy:** If you add/remove element types often, you must update every visitor for each change. This is the pattern's primary weakness.
- **Small, simple hierarchies:** If you have 2 element types and 1 operation, Visitor adds unnecessary complexity. Direct method calls or polymorphism suffice.
- **When elements need to be encapsulated:** Visitor requires elements to expose their internal state to the visitor (often through getters). This breaks encapsulation.
- **When operations belong to the elements:** If an operation is intrinsic to the element's identity (e.g., `draw()` on a shape), it should be a method on the element, not a visitor.
- **Languages with multi-methods or pattern matching:** In Scala, Haskell, or modern Java with pattern matching (`switch` on sealed types), Visitor is often unnecessary boilerplate.

---

## 10. Pros

- **Open/Closed Principle:** Add new operations (visitors) without modifying element classes. New functionality is isolated in new visitor classes.
- **Single Responsibility Principle:** Operations are separated from the objects they operate on. Each visitor class has one clear purpose.
- **Accumulate state across elements:** A visitor naturally accumulates results while traversing a structure (e.g., total sum, collected list).
- **Related behavior is co-located:** All logic for a single operation (e.g., tax calculation) lives in one visitor class, making it easy to find and modify.
- **Double dispatch:** Achieves type-based dispatch without `instanceof` checks. The type system selects the right `visit()` overload automatically.
- **Works well with Composite:** Naturally traverses tree structures when combined with the Composite pattern.
- **Clean separation of concerns:** Element classes remain focused on their data; visitor classes contain the operational logic.

---

## 11. Cons

- **Adding new element types is expensive:** Every new element type requires updating all existing Visitor interfaces and their implementations. This can break the Open/Closed principle from the element hierarchy's perspective.
- **Breaks encapsulation:** For visitors to operate on elements, elements must expose their internal state through public getters. This increases coupling.
- **Complexity and indirection:** The double-dispatch mechanism is non-obvious to developers unfamiliar with the pattern. The control flow is harder to trace.
- **Visitor interface becomes a bottleneck:** The `Visitor` interface is a central, frequently-changed artifact whenever element types are added or removed.
- **Circular dependency risk:** Visitors depend on concrete element types; elements depend on the Visitor interface. Tight coupling between the two hierarchies.
- **Can be overkill:** For simple use cases, a straightforward `instanceof` check or a `switch` statement is cleaner than the full Visitor infrastructure.
- **Verbose in Java/C#:** Each visitor must implement `visit()` for every element type, even if it only cares about a few. Default/no-op implementations help but add boilerplate.

---

## 12. Tradeoffs

| What You Gain | What You Lose |
|---|---|
| Easy to add new operations | Hard to add new element types |
| Operations separated from data | Element encapsulation (must expose state) |
| State accumulation in visitor | Clarity of control flow (double dispatch) |
| Single-responsibility visitors | Verbose visitor interface & implementations |
| No `instanceof` in operation code | Tight coupling between visitor and element hierarchies |

**The fundamental tension:** Visitor optimizes for adding new operations. It pessimizes for adding new element types. Before using it, ask: "What changes more often — the operations or the element types?"

---

## 13. Common Pitfalls

1. **Using Visitor when the element hierarchy changes often:** If you add element types frequently, you'll be updating every visitor constantly. The pattern becomes a maintenance burden instead of a benefit.

2. **Forgetting to call `accept()` recursively in composite elements:** If an element contains child elements (like AST nodes), its `accept()` must recursively call `accept(visitor)` on children — otherwise the visitor only sees the root.

3. **State leakage between traversals:** If a visitor accumulates state (e.g., a running total), you must reset or create a new visitor instance for each traversal. Reusing a stateful visitor without resetting leads to incorrect results.

4. **Visitor accessing private state:** The pattern works best when elements provide rich public getters. If the visitor needs to call package-private or internal methods, you have a design problem — the operation may belong on the element itself.

5. **Not making the Visitor interface comprehensive:** If the interface has a catch-all `visit(Node)` overload and you add a new element type without its own `visit()` method, the new element's `accept()` compiles against the catch-all and every visitor silently treats it as a generic node. Always update the interface AND all implementations.

6. **Using Visitor for single operations:** If you only have one operation, just add a method to the element interface. Visitor pays off when there are multiple, unrelated operations.

---

## 14. Real-World Usage

### Production Anchor: Tenant-Filter Visitor for SQL ASTs

A multi-tenant SaaS database layer must guarantee row-level isolation: every `SELECT` against shared tables silently gets a `WHERE tenant_id = ?` predicate. The naive approach (`String.format(" AND tenant_id=%d", id)`) is a SQL-injection disaster. The production approach: parse the user's SQL into an AST, run a `TenantFilterVisitor` that rewrites every `SelectNode`, then re-serialise. Vitess (and PlanetScale, which is built on it) does exactly this — its `sqlparser` package builds an AST and rewrites it with `Walk`/`Rewrite` visitors. Hibernate's `@Filter` reaches the same outcome by a different route: it injects the predicate during HQL-to-SQL translation rather than re-parsing emitted SQL. At the database layer, PostgreSQL row-level security enforces the same invariant without any rewriting at all.

Illustrative numbers for a B2B SaaS at 500 queries/sec sustained, 4k QPS burst (order-of-magnitude, not a published benchmark):
- AST parse: ~0.3 ms (JSqlParser).
- Visitor traversal + rewrite: **< 0.5 ms p99** for queries up to 200 tokens.
- Re-serialise + JDBC dispatch: ~0.4 ms.
- Cache hit on prepared statement skips parse entirely (~0.05 ms total visitor cost).
- The decisive win is structural, not numeric: with a Visitor the compiler forces every node type to be handled, so a new clause (UNION, CTE) cannot be silently skipped the way a missed `instanceof` branch is.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    sqlIn(["user SQL string"])
    parser(Parser)
    ast("Query AST<br/>SelectNode + FromNode<br/>+ WhereNode + JoinNode")
    visitorNode("TenantFilterVisitor<br/>rewrites every SelectNode")
    rewritten("Rewritten AST")
    sqlOut("SQL string")
    jdbc(["JDBC"])

    sqlIn --> parser --> ast --> visitorNode --> rewritten --> sqlOut --> jdbc

    class sqlIn,sqlOut io
    class jdbc frozen
    class ast base
    class parser,visitorNode mathOp
    class rewritten train
```

Each stage maps to the latency budget above: parsing (~0.3 ms) builds the AST, `TenantFilterVisitor` rewrites every `SelectNode` (< 0.5 ms p99), and re-serialisation (~0.4 ms) hands a tenant-safe query to JDBC.

### Production-grade visitor + element

```java
public interface SqlNode {
    <R> R accept(SqlVisitor<R> v);                  // double dispatch entry
}

public interface SqlVisitor<R> {
    R visitSelect(SelectNode n);
    R visitFrom(FromNode n);
    R visitWhere(WhereNode n);
    R visitJoin(JoinNode n);
    R visitLiteral(LiteralNode n);
}

public final class SelectNode implements SqlNode {
    private FromNode from;
    private WhereNode where;                        // may be null
    private final List<JoinNode> joins = new ArrayList<>();
    @Override public <R> R accept(SqlVisitor<R> v) { return v.visitSelect(this); }
    public WhereNode where() { return where; }
    public void replaceWhere(WhereNode w) { this.where = w; }
    public FromNode from() { return from; }
    public List<JoinNode> joins() { return List.copyOf(joins); }   // read-only view for visitors
}
```

The visitor below elides the expression-node classes to keep the traversal readable: `EqualsExpr`,
`ColumnRef`, the static `WhereNode.and(WhereNode, WhereNode)` combinator, and `FromNode.tableName()`
are all assumed to exist with the obvious shapes. Only the visitor's own logic is shown.

```java
public final class TenantFilterVisitor implements SqlVisitor<SqlNode> {
    private final long tenantId;
    private final Set<String> sharedTables;         // tables that need filtering

    public TenantFilterVisitor(long tid, Set<String> shared) {
        this.tenantId = tid; this.sharedTables = shared;
    }

    @Override public SqlNode visitSelect(SelectNode n) {
        n.from().accept(this);
        for (JoinNode j : n.joins()) j.accept(this);
        if (touchesSharedTable(n)) {
            WhereNode tenant = new WhereNode(
                new EqualsExpr(new ColumnRef("tenant_id"),
                               new LiteralNode(tenantId)));
            n.replaceWhere(n.where() == null ? tenant : WhereNode.and(n.where(), tenant));
        }
        return n;
    }
    @Override public SqlNode visitFrom(FromNode n)    { return n; }
    @Override public SqlNode visitWhere(WhereNode n)  { return n; }
    @Override public SqlNode visitJoin(JoinNode n)    { return n; }
    @Override public SqlNode visitLiteral(LiteralNode n) { return n; }

    private boolean touchesSharedTable(SelectNode n) {
        return sharedTables.contains(n.from().tableName());
    }
}
```

### Famous Java usages
- `javax.lang.model.element.ElementVisitor` — annotation processing in javac (visits `TypeElement`, `VariableElement`, `ExecutableElement`).
- `com.sun.source.tree.TreeVisitor` — javac AST visitor used by Error Prone, Lombok, NullAway.
- `org.eclipse.jdt.core.dom.ASTVisitor` — Eclipse JDT visitor powering refactorings, Quick Fixes, code formatting.
- `java.nio.file.FileVisitor` — `Files.walkFileTree()`; `SimpleFileVisitor` is the abstract base whose four methods already return `CONTINUE`, so you override only what you need.
- `org.apache.poi.xssf.eventusermodel.XSSFSheetXMLHandler.SheetContentsHandler` — POI's streaming (event) reader calls back per cell/row instead of materialising the sheet.
- `com.fasterxml.jackson.databind.jsonFormatVisitors.JsonFormatVisitorWrapper` — driven by `ObjectMapper.acceptJsonFormatVisitor()`; how JSON Schema generators walk a type without the type knowing about them.
- Hibernate `org.hibernate.query.sqm.SemanticQueryWalker` (and its `BaseSemanticQueryWalker` base, which walks the whole tree by default) — the visitor over Hibernate 6's SQM tree, which is what HQL and the JPA Criteria API both compile into.
- Checkstyle and PMD — every rule is a visitor over a Java source AST; SpotBugs is the same shape one level down, visiting compiled bytecode via ASM/BCEL detectors.

### Anti-pattern 1: Scattered instanceof instead of a Visitor

```java
// BROKEN: tenant logic sprinkled across 12 call sites. New node types
// require remembering all 12 locations; we missed UNION clauses for 6 months
// and leaked tenant data via UNION ALL across two SELECTs.
if (node instanceof SelectNode sn)         injectTenantFilter(sn);
else if (node instanceof InsertNode in)    injectTenantColumn(in);
else if (node instanceof UpdateNode un)    injectTenantPredicate(un);
// ... 9 more variants ...
```

```java
// FIX: one TenantFilterVisitor; adding a new node type forces an interface
// method update, which the compiler enforces across all visitors.
SqlNode rewritten = ast.accept(new TenantFilterVisitor(tid, sharedTables));
```

### Anti-pattern 2: Visitor demanding public fields on elements

```java
// BROKEN: every AST node field is public so the visitor can poke around.
// Encapsulation gone; any caller can corrupt AST state.
public final class SelectNode {
    public FromNode from;                           // public mutable state
    public WhereNode where;
    public List<JoinNode> joins;
}
class TenantFilterVisitor {
    void visit(SelectNode n) { n.where = newWhere; }   // direct field write
}
```

```java
// FIX: elements expose accept() + scoped mutators. Visitor works through API,
// not field access. Internal invariants stay enforceable.
public final class SelectNode implements SqlNode {
    private WhereNode where;
    public WhereNode where() { return where; }
    public void replaceWhere(WhereNode w) {
        if (w == null) throw new IllegalArgumentException();
        this.where = w;
    }
    @Override public <R> R accept(SqlVisitor<R> v) { return v.visitSelect(this); }
}
```

### Anti-pattern 3: Broken double dispatch

```java
// BROKEN: base class implements accept() generically; visitor only sees the
// static type SqlNode, so it always calls visitNode() and never visitSelect().
public abstract class SqlNode {
    public <R> R accept(SqlVisitor<R> v) { return v.visitNode(this); }  // wrong
}
public final class SelectNode extends SqlNode { /* no override */ }
// At runtime: visitor.visitNode(select) is called; select-specific logic dead.
```

```java
// FIX: EVERY concrete element overrides accept() and calls the visit-specific
// overload. This is the load-bearing half of double dispatch.
public final class SelectNode extends SqlNode {
    @Override public <R> R accept(SqlVisitor<R> v) { return v.visitSelect(this); }
}
public final class JoinNode extends SqlNode {
    @Override public <R> R accept(SqlVisitor<R> v) { return v.visitJoin(this); }
}
```

### Migration story

**Move TO Visitor when**: you have a stable element hierarchy and a growing set of operations over it (AST analysis, serialisation, validation, rewriting); you want each operation isolated in one class for testing; the compiler should enforce "every operation handles every element". We moved to Visitor when our `if (node instanceof ...)` chains reached 12 sites and a tenant-leak post-mortem traced to one site missing `UnionNode`.

**Move AWAY FROM Visitor when**: the element hierarchy churns frequently (each new element forces edits in N visitors); you only have one operation (just put a method on the elements); you need polymorphism over operations as well as elements (Visitor is awkward — consider pattern matching with sealed types in Java 21+, which gives compiler-enforced exhaustiveness without the boilerplate).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["New operation needed<br/>over the hierarchy"])
    q1{"How many unrelated<br/>operations, now + planned?"}
    q2{"Does the element hierarchy<br/>gain new types often?"}
    plain("Add a method directly<br/>on the elements")
    modern("Sealed interfaces + switch<br/>pattern matching<br/>Java 21+")
    visitorPick(["Use Visitor:<br/>one ConcreteVisitor per operation"])

    start --> q1
    q1 -->|"one or two"| plain
    q1 -->|"many, growing"| q2
    q2 -->|"yes, churns often"| modern
    q2 -->|"no, stable"| visitorPick

    class start io
    class q1,q2 mathOp
    class plain base
    class modern frozen
    class visitorPick train
```

The two axes that decide Visitor's fit — operation count and element-hierarchy churn — from the migration rules above: stable types with many operations favor Visitor, while frequent churn favors Java 21+ sealed types and pattern matching instead.

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Visitor vs Pattern Matching](../../pattern_comparisons/Visitor_vs_PatternMatching.md).

### Visitor vs Iterator
| Aspect | Visitor | Iterator |
|---|---|---|
| Purpose | Perform an operation across elements | Traverse elements sequentially |
| Type awareness | Type-specific logic per element type | Treats all elements uniformly |
| Element modification | Commonly yes — rewriting visitors mutate or rebuild nodes (the tenant-filter rewrite above) | No — traversal only |
| Best for | Multiple operations on heterogeneous types | Sequential access to homogeneous collection |

### Visitor vs Strategy
- Strategy replaces an algorithm within one object. Visitor applies an algorithm across many objects in a structure.
- Strategy is single-object; Visitor is multi-object traversal.

### Visitor vs Command
- Command encapsulates a single action as an object. Visitor encapsulates an action that applies to an entire object structure.
- Commands are executed independently; a Visitor is applied across all elements.

### Visitor vs Composite
- These patterns are complementary. Composite defines the tree structure; Visitor traverses it.
- Composite's `accept()` calls `accept()` on children — the Composite pattern is the traversal mechanism; Visitor is the operation applied at each node.

---

## 16. Interview Questions with Answers

**Q: What problem does Visitor solve?**
**Short:** Visitor lets you add new operations over a fixed class hierarchy without modifying the element classes themselves.
A: Explain the "operations vs types" problem: when you have a fixed class hierarchy and need many unrelated operations, Visitor lets you add operations without modifying the element classes. The classic example is a compiler AST with multiple analysis passes.

**Q: What is double dispatch and why does Visitor need it?**
**Short:** Double dispatch lets Visitor pick behavior by both element type and visitor type through two chained method calls.
A: Java uses single dispatch — method selection based on the runtime type of the receiver object only. But Visitor needs behavior based on BOTH the element type AND the visitor type. Double dispatch achieves this: `accept()` on the element selects based on element type (1st dispatch), and `visitor.visit(this)` selects the implementation based on the visitor's runtime type (2nd dispatch). The overload is picked at compile time, since `this` inside each `accept()` already has the concrete element type.

**Q: What are the main limitations of Visitor?**
**Short:** Adding a new element type forces every existing visitor to be updated, and elements must expose internal state to visitors.
A: Adding new element types requires updating all visitors. It also requires elements to expose their internal state, breaking encapsulation. Best used when the element hierarchy is stable.

**Q: Where is Visitor used in the Java ecosystem?**
**Short:** java.nio.file.FileVisitor, ANTLR's generated visitors, and javac's tree visitor API all use the Visitor pattern.
A: `java.nio.file.FileVisitor`, ANTLR's generated visitor interfaces, Eclipse JDT's `ASTVisitor`, javac's tree visitor API.

**Q: How would you implement Visitor without the pattern?**
**Short:** Without Visitor you'd use instanceof chains or add operation methods directly to each element class.
A: You'd use `instanceof` chains or add operation methods to each element class. Both approaches lead to scattered code and force modification of existing classes for new operations.

**Q: How does Visitor relate to the Interpreter pattern?**
**Short:** Interpreter defines the AST class hierarchy, and Visitor implements operations over that AST without modifying its node classes.
A: They're often used together — Interpreter defines a grammar as a class hierarchy (an Abstract Syntax Tree of expression nodes), and Visitor is the natural way to implement *operations over that AST* (evaluation, pretty-printing, type-checking, optimization) without cramming all of them into the expression node classes themselves. Each AST node class (`NumberExpr`, `AddExpr`, `MultiplyExpr`) implements `accept(Visitor)`, and separate Visitor classes implement `EvaluatorVisitor`, `PrettyPrinterVisitor`, etc. This combination is exactly how compiler/interpreter front-ends are structured: the parser builds the Interpreter's tree, and every subsequent compiler pass is a Visitor over that tree.

**Q: When is Visitor overkill, and what would you use instead?**
**Short:** Visitor is overkill for a small, stable hierarchy with few operations, where a plain polymorphic method is simpler.
A: If the object structure is small and stable (rarely gains new element types) and you only have a handful of operations, adding a regular polymorphic method to each element class (`element.calculateArea()`, `element.render()`) is simpler, more discoverable, and avoids the double-dispatch boilerplate entirely. Visitor pays off specifically when operations multiply faster than element types — e.g., a shapes hierarchy with 4 shapes but 10 different export/analysis operations. Introducing Visitor for a 2-shape, 2-operation hierarchy is needless indirection; YAGNI applies.

**Q: Does the Visitor pattern break encapsulation?**
**Short:** Yes, to some degree, since elements must expose enough internal state via getters for external visitors to read.
A: To some degree, yes — for a Visitor to compute something about an element (e.g., a `Circle`'s area, a `File`'s size), the element must expose enough of its internal state via public getters for the external Visitor class to read, which can leak implementation details that would otherwise stay private inside the element. This is the explicit tradeoff GoF acknowledges: Visitor centralizes related operations at the cost of widening the element's public surface. Mitigate by exposing only the minimal data needed (e.g., a `getSizeInBytes()` accessor rather than raw internal buffers) rather than generic "give me everything" getters.

**Q: How would you design a Visitor interface to be extensible when new element types are rare but possible?**
**Short:** Provide default no-op visit() methods so adding an element type doesn't break every existing visitor's compilation.
A: Provide a default/no-op `visit()` method for each element type — in Java, this means either using an abstract base `Visitor` class with concrete default implementations (subclasses override only the types they care about) or, in Java 8+, default methods on a `Visitor` interface. When a new element type is added, you add a new default method to the base/interface so existing concrete visitors compile unchanged (they simply inherit the no-op default), while visitors that *do* care about the new type override it. This doesn't eliminate the core OCP tradeoff (you still touch the Visitor interface), but it avoids a compile break across every existing visitor implementation.

**Q: Walk through a concrete real-world use of Visitor.**
**Short:** A file-system tool with separate SizeCalculator, Search, and PermissionAudit visitors over the same FileNode tree is a concrete example.
A: A file-system traversal tool: `FileSystemElement` (interface with `accept(Visitor)`) is implemented by `FileNode` and `DirectoryNode`. A `SizeCalculatorVisitor` sums file sizes recursively to compute disk usage, a `SearchVisitor` collects paths matching a name pattern, and a `PermissionAuditVisitor` flags files with overly permissive ACLs — all three are separate classes that traverse the same tree without modifying `FileNode`/`DirectoryNode`. This mirrors `java.nio.file.FileVisitor`/`Files.walkFileTree()`, where you implement `visitFile`/`preVisitDirectory`/`postVisitDirectory` callbacks and the JDK handles the traversal (the "accept" side).

**Q: Does pattern matching for switch over a sealed hierarchy replace Visitor in modern Java?**
**Short:** Largely yes, because a sealed interface plus an exhaustive switch gives compile-time completeness without accept methods or double dispatch.
A: For a hierarchy you control, largely yes. Declaring `sealed interface Node permits Add, Mul, Literal` and switching over it with type patterns gives you the property Visitor was invented for — the compiler rejects the switch when a new subtype appears and no branch handles it — without adding an `accept` method to every element, without a visitor interface, and with the operation readable as one method instead of a class. Visitor still wins in three situations: the hierarchy is not sealed or not yours to modify, so exhaustiveness cannot be checked; you need the operation to be a first-class object that can be passed, composed, or configured; or the traversal itself is complex and belongs with the elements. Say the switch is the default in current Java and keep Visitor for the extensible and pluggable cases, rather than reciting the GoF version as though nothing changed.

**Q: Who owns the traversal — the elements or the visitor — and how do you skip a subtree?**
**Short:** Whoever recurses controls it, so put traversal in the visitor or return a control value if visitors must skip subtrees or change order.
A: If each element's `accept` recurses into its children, traversal is fixed by the structure and every visitor gets the same order, which is simple but means no visitor can prune. If the visitor recurses, each one chooses pre-order, post-order, or partial traversal, at the cost of duplicating walking code in every visitor — usually solved with an abstract base visitor that implements the default walk. The third option is the one the JDK chose: `java.nio.file.FileVisitor` methods return a `FileVisitResult`, so a visitor answers `CONTINUE`, `SKIP_SUBTREE`, `SKIP_SIBLINGS`, or `TERMINATE` and the walker obeys, which keeps traversal in one place while still giving control. Decide this before writing the interface, because retrofitting a return value onto `void visit(...)` touches every visitor you have.

**Q: Can one visitor instance be reused across traversals or shared between threads?**
**Short:** Not if it accumulates results in fields; a stateful visitor must be created per traversal or made to return values instead.
A: Not if it accumulates. The usual visitor collects into an instance field — a running total, a list of matches — which means a second traversal continues from the first one's numbers and two threads corrupt each other, so a stateful visitor is a per-traversal object, not a shared service. Two ways out: make the visitor stateless and generic, `interface Visitor<R> { R visit(Add n); ... }`, so each `visit` returns a value the caller combines and nothing is stored; or keep the accumulator but construct the visitor at the call site and discard it, treating it as a one-shot. The generic-return form composes far better, since results fold naturally over a tree, but it is awkward for operations that genuinely have no result. Document which one a given visitor is, because the two look identical from the outside and only one is safe to cache in a field.

**Q: What breaks when a Visitor runs over a graph or a DAG instead of a tree?**
**Short:** Shared nodes get visited once per path and a cycle recurses forever, so the visitor needs an identity-based visited set.
A: A node reachable by two paths is visited twice, which silently doubles counts in an aggregating visitor, and a genuine cycle recurses until the stack overflows. The fix is to carry a `Set<Node>` of already-visited nodes and return early on a repeat, using an identity set such as `Collections.newSetFromMap(new IdentityHashMap<>())` when distinct nodes may be `equals` to each other, as literal nodes in an AST often are. Whether double-visiting is a bug depends on the operation — a "print every path" visitor wants both visits, a "sum node sizes" visitor does not — so the visited set belongs in the specific visitor or in an explicit graph-walking base class rather than being forced on all of them. Deep but acyclic structures have the related problem of recursion depth, which an explicit stack solves if trees can reach thousands of levels.

**Q: Can a Visitor modify the structure it is visiting?**
**Short:** Not in place during traversal without corrupting it; return replacement nodes and rebuild the tree, which is how compiler transforms work.
A: Not safely in place. Removing a child while the parent is iterating its list throws `ConcurrentModificationException`, replacing a node mid-walk means the visitor may process the new node, the old one, or neither depending on traversal order, and the result depends on implementation details no caller can see. The standard alternative is a transformer visitor whose methods return a node — `Node visit(Add n)` returns either `n` unchanged or a new node built from transformed children — so the traversal produces a fresh tree and the original is untouched, which is exactly how compiler and query-plan rewriters work and why it makes optimisation passes composable. If mutation is unavoidable, collect the intended edits into a list during the read-only pass and apply them afterwards. Immutable node classes make the whole question moot and are worth the constructor boilerplate in an AST.

---

## Cross-Perspective: HLD Connections

**HLD View — Where Visitor Appears in Distributed Systems**

- **Static analysis in CI/CD** — Linters, security scanners (SonarQube, Semgrep), and code coverage tools traverse ASTs using Visitor. Each analysis pass (null check, SQL injection detection, complexity scoring) is a separate Visitor that traverses the same tree.
- **Query optimizer** — Database query optimizers traverse the query plan tree with multiple Visitor passes: selectivity estimation, join reordering, index selection, and cost estimation are separate visitors on the same plan representation.
- **Serialization frameworks** — Jackson, Protobuf serializers, and Avro use Visitor-like dispatch: the serializer visits each node of an object graph, dispatching to type-specific serialization logic without the object knowing how it's being serialized.
- **Infrastructure cost calculator** — Terraform plan output is a resource graph. A cost estimation visitor traverses it, dispatching to type-specific pricing logic (`visitEC2Instance`, `visitRDSInstance`) to produce a total cost estimate.

---

## 17. Best Practices

1. **Use when the element hierarchy is stable:** Commit to Visitor only when you're confident the set of element types won't change frequently.

2. **Provide a default visitor with no-op implementations:** Create an `AbstractVisitor` or default adapter class that implements all `visit()` methods as no-ops. Concrete visitors only override the types they care about.

3. **Handle recursive structures in `accept()`:** In composite elements, `accept()` should call `accept(visitor)` on all children before or after calling `visitor.visit(this)`, depending on whether you want pre-order or post-order traversal.

4. **Use visitor for accumulation with clear reset semantics:** If a visitor maintains state (running total, collected errors), document clearly that it should not be reused across traversals without resetting. Consider making visitors immutable or providing a factory.

5. **Consider sealed interfaces + pattern matching in modern Java:** Java 21+ sealed interfaces with `switch` pattern matching can replace Visitor in many cases with less boilerplate and better compiler-enforced exhaustiveness.

6. **Keep visitors focused:** Each visitor should implement exactly one concern. If a visitor does two things (e.g., type check AND pretty print), split it into two visitors.

7. **Separate visitor interface from traversal:** The visitor handles per-element logic; the object structure or a separate traverser handles the traversal order. Don't mix these concerns.

8. **Name visitors after the operation:** `TaxCalculatorVisitor`, `HtmlRenderVisitor`, `TypeCheckVisitor` — the name should describe the operation, not the elements it visits.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| Sealed interfaces + pattern matching for `switch` (Java 21+) | Exhaustive dispatch over a closed hierarchy, checked by the compiler, with no `accept` method and no visitor interface | New Java code — this is the modern replacement for double dispatch and should be your first consideration |
| `java.nio.file.FileVisitor` / `SimpleFileVisitor` + `Files.walkFileTree` | A visitor over a directory tree with pre/post directory hooks and a `FileVisitResult` to prune or terminate the walk | Filesystem traversal with per-node logic |
| `javax.lang.model.element.ElementVisitor` / `TypeVisitor` | Visitors over the Java language model during annotation processing, with versioned `AbstractElementVisitor` base classes | Writing an annotation processor |
| ASM `ClassVisitor` / `MethodVisitor` / `FieldVisitor` | Streaming visitors over bytecode, chainable so each visitor transforms and delegates | Bytecode inspection or instrumentation |
| JavaParser `VoidVisitorAdapter` / `GenericVisitorAdapter` | Visitors over a Java source AST with adapters that default to recursing | Source-level analysis and codemods |
| ANTLR 4 generated `BaseVisitor` / `BaseListener` | Visitor (you control recursion, returns a value) and listener (the walker recurses, you react) over a parse tree | Anything built on an ANTLR grammar |
| Jackson `JsonNode` traversal | A concrete object structure over which visitor-shaped operations are written | Ad-hoc structural operations on JSON |

The tradeoff Visitor is famous for still holds and is the interview answer: it makes **adding an operation** cheap and **adding a node type** expensive, because every new element forces a new method on every visitor. Sealed hierarchies plus `switch` patterns keep the same benefit — the compiler now flags every non-exhaustive switch when you add a subtype — while removing the `accept` boilerplate from the element classes, which is why new code rarely needs the classical form.
