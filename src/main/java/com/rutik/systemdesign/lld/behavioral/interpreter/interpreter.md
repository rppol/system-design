# Interpreter Pattern

## 1. Pattern Name & Category

**Pattern Name:** Interpreter
**Category:** Behavioral
**GoF Classification:** Behavioral Design Pattern (Gang of Four, "Design Patterns: Elements of Reusable Object-Oriented Software", 1994)

---

## 2. Intent

Given a language, define a representation for its grammar along with an interpreter that uses the representation to interpret sentences in the language.

---

## Intuition

> **One-line analogy**: Interpreter is like a calculator reading a math expression — it parses "3 + 4 * 2" into a tree of operations and evaluates each node (multiply 4*2=8, then add 3+8=11).

**Mental model**: When you have a simple, domain-specific language (SQL WHERE clauses, regular expressions, search queries, configuration expressions), Interpreter builds a grammar in code. Each grammar rule becomes a class that implements `interpret(context)`. Complex expressions are trees of simpler expressions. Evaluation recursively evaluates the tree. The pattern makes the grammar explicit in the class hierarchy.

**Why it matters**: SQL query parsers, boolean expression evaluators, configuration DSLs, regular expression matchers — all use Interpreter at their core. It's the pattern behind any "evaluate an expression tree" scenario. More commonly, production systems use parser generators (ANTLR, JavaCC) instead of hand-coding Interpreter, but the pattern explains what those tools produce.

**Key insight**: Interpreter is only practical for small, simple grammars. For complex languages, use parser generators. The class hierarchy becomes unwieldy for grammars with many rules, which is why real language implementations rarely use the raw Interpreter pattern.

---

## 3. Problem Statement

### The Problem
You need to process sentences in a simple, domain-specific language (DSL) — a search query, a mathematical expression, a configuration rule, a boolean filter expression — and your processing logic is scattered across complex conditional statements or hard-coded string parsing.

### Scenario 1: Search Query Parser
A search engine supports queries like: `title:java AND (author:gosling OR tag:oop) NOT deprecated`. You need to parse and evaluate these queries against a document database. Each query can combine terms with `AND`, `OR`, `NOT`, parentheses, and field specifiers. Writing ad-hoc string parsing with nested conditionals is error-prone and hard to extend.

### Scenario 2: Business Rule Engine
An insurance system has rules like: `age > 25 AND income >= 50000 AND (creditScore > 700 OR hasCollateral = true)`. These rules are stored as strings and evaluated against customer profiles. Adding support for new operators or functions requires modifying a monolithic parser class.

### Scenario 3: Mathematical Expression Evaluator
A spreadsheet application needs to evaluate formulas like `(A1 + B2) * C3 / 100`. Each cell reference, number, arithmetic operation, and parenthesized group needs a representation that can be evaluated in context.

The common thread: you have a structured language with a grammar, and you need to evaluate/execute sentences in that language.

---

## 4. Solution

The Interpreter pattern maps each grammar rule directly to a class. The sentence is parsed into an **Abstract Syntax Tree (AST)** where each node is an instance of one of these grammar-rule classes. Evaluating the sentence means calling `interpret()` on the root of the AST, which recursively calls `interpret()` on its children.

**Grammar:** Define it formally (BNF or EBNF). Map each rule to a class.
**Terminal Expressions:** Leaf nodes representing the basic tokens (literals, identifiers). They don't have children.
**Non-Terminal Expressions:** Inner nodes representing grammar rules that combine sub-expressions. They hold references to child expression nodes.
**Context:** Holds global information needed during interpretation (variable values, symbol table, evaluation environment).

---

## 5. UML Structure

```mermaid
classDiagram
    class Expression {
        <<interface>>
        +interpret(ctx: Context) Object
    }
    class TerminalExpression {
        -value: Object
        +interpret(ctx: Context) Object
    }
    class AndExpression {
        -left: Expression
        -right: Expression
        +interpret(ctx: Context) Object
    }
    class OrExpression {
        -left: Expression
        -right: Expression
        +interpret(ctx: Context) Object
    }
    class Context {
        -variables: Map~String, Object~
        +lookup(name) Object
        +assign(name, value) void
    }
    class Client {
        +run() void
    }

    Expression <|.. TerminalExpression
    Expression <|.. AndExpression
    Expression <|.. OrExpression
    AndExpression o-- Expression : left / right
    OrExpression o-- Expression : left / right
    Client ..> Expression : builds & evaluates AST
    Client ..> Context : creates

    note for Expression "Terminal returns its own value. And returns left AND right (short-circuits). Or returns left OR right."
    note for Client "Builds the AST, creates Context, calls root.interpret(context)"
```

Expression is realized by one terminal leaf (`TerminalExpression`) and two composite non-terminals (`AndExpression`, `OrExpression`) whose `interpret()` recurses into `left`/`right`; `Client` builds the AST, wires a `Context`, and evaluates by calling `interpret()` on the root — the three responsibilities named in Section 4's Solution.

**Example AST for `a AND (b OR c)`:**
```mermaid
flowchart TD
    classDef mathOp fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef io     fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold

    AND["AndExpression"]
    OR["OrExpression"]
    A(["VariableExpr 'a'"])
    B(["VariableExpr 'b'"])
    C(["VariableExpr 'c'"])

    AND --> A
    AND --> OR
    OR --> B
    OR --> C

    class AND,OR mathOp
    class A,B,C io
```

Orange nodes are the non-terminal boolean operators; blue nodes are the terminal variable lookups they combine — the same two node categories walked in Section 6's steps 3–4.

---

## 6. How It Works — Step-by-Step

1. **Define the grammar** (formally or informally). Identify terminal symbols (literals, identifiers, keywords) and non-terminal rules (combinations like `AND`, `OR`, `NOT`, arithmetic operators).

2. **Create an `Expression` interface** with `interpret(Context ctx)` returning the evaluation result (boolean, integer, string, etc.).

3. **Create Terminal Expression classes** for each literal/token type: `NumberExpression`, `VariableExpression`, `BooleanLiteralExpression`. Their `interpret()` returns the literal value or looks up the variable in the context.

4. **Create Non-Terminal Expression classes** for each grammar rule that combines sub-expressions: `AddExpression`, `AndExpression`, `OrExpression`, `NotExpression`. They hold references to child `Expression` objects and their `interpret()` evaluates children and combines results.

5. **Parse the input sentence** into an AST. The Parser reads tokens and constructs the tree of expression objects. (The Parser itself is not part of the pattern; it's the mechanism that builds the AST.)

6. **Create a `Context`** object populated with any variable bindings or state the interpreter needs.

7. **Call `interpret(context)` on the root expression.** Evaluation propagates recursively down the tree, with results bubbling back up.

8. **The root expression returns the final result** of evaluating the entire sentence.

**Runtime collaboration for `a AND (b OR c)`** with `a=true, b=false, c=true` — steps 5–8 traced as calls over time:

```mermaid
sequenceDiagram
    participant Client
    participant Parser
    participant Context
    participant AE as AndExpression
    participant OE as OrExpression
    participant VA as VariableExpr("a")
    participant VB as VariableExpr("b")
    participant VC as VariableExpr("c")

    Client->>Parser: parse("a AND (b OR c)")
    Parser-->>Client: root = AndExpression(a, OrExpression(b, c))
    Client->>Context: assign a=true, b=false, c=true
    Client->>AE: interpret(ctx)
    AE->>VA: interpret(ctx)
    VA-->>AE: true
    Note over AE: left is true, so no short-circuit -- must still evaluate right
    AE->>OE: interpret(ctx)
    OE->>VB: interpret(ctx)
    VB-->>OE: false
    OE->>VC: interpret(ctx)
    VC-->>OE: true
    OE-->>AE: false OR true = true
    AE-->>Client: true AND true = true
    Note over AE,OE: If a were false, AndExpression short-circuits and OrExpression.interpret() never runs
```

The recursion ends at the three `VariableExpr` leaves before bubbling results back up through `OrExpression` and `AndExpression`; the short-circuit note is exactly the early `return Boolean.FALSE;` line in the production `AndExpression.interpret()` code in Section 14, and it's the concrete case behind Pitfall #4's warning that evaluation order matters.

---

## 7. Key Components

| Component | Role |
|---|---|
| **AbstractExpression (interface/abstract class)** | Declares `interpret(Context)` — the common interface for all nodes |
| **TerminalExpression** | Leaf node; interprets a basic grammar symbol (literal, variable) |
| **NonTerminalExpression** | Inner node; holds child expressions and combines their results |
| **Context** | Stores global state/variables needed during evaluation |
| **Client / Parser** | Builds the AST from input; calls `interpret()` on the root |
| **AST (Abstract Syntax Tree)** | The tree of `Expression` objects representing the parsed sentence |

---

## 8. When to Use

- **Simple, well-defined grammar:** When the language has a clear, limited grammar that doesn't require a full parser generator (e.g., ANTLR, JavaCC).
- **Repeated interpretation:** The same sentence (or many sentences) will be interpreted many times. Building an AST once and re-evaluating it is efficient.
- **Grammar rules map cleanly to classes:** When the grammar is compositional (expressions contain sub-expressions), the recursive structure maps naturally to the composite pattern.
- **DSL for configuration or rules:** Business rules, query languages, filter expressions, configuration DSLs that need runtime evaluation.
- **Mathematical/logical expression evaluation:** Calculators, spreadsheet formula engines, rule engines.
- **Small languages with ~10 grammar rules:** Beyond that, a proper parser generator is more appropriate.
- **When you want to extend the language:** Adding a new expression type is as simple as adding a new class.

---

## 9. When NOT to Use

- **Complex grammars:** If the grammar has dozens of rules or complex precedence/associativity rules, maintaining one class per rule becomes unmanageable. Use ANTLR, JavaCC, or PEG parsers instead.
- **Performance-critical interpretation:** Recursive tree traversal with virtual dispatch is slow for hot paths. Consider compiling to bytecode or using a more efficient evaluator.
- **When a library exists:** If you need SQL parsing, JSON evaluation, XPath, or regular expressions, use a dedicated library. Don't reimplement them with Interpreter.
- **Infrequent evaluation of changing sentences:** If each sentence is evaluated only once and sentences change often, the overhead of building and discarding ASTs is wasteful.
- **When grammar changes frequently:** If the grammar rules evolve rapidly, the class-per-rule structure means frequent class additions/modifications across the hierarchy.

---

## 10. Pros

- **Grammar is explicit and maintainable:** Each grammar rule is encapsulated in its own class. The grammar is self-documenting through the class structure.
- **Easy to extend the language:** Add a new grammar rule by adding a new `Expression` class. No modification to existing code (Open/Closed Principle).
- **Composable by nature:** Expressions are naturally composable (they hold references to other expressions), making complex expressions easy to build.
- **Separates parsing from evaluation:** The AST separates the structure of the sentence from how it's evaluated. You can have multiple visitors or evaluation strategies over the same AST.
- **Reusable sub-expressions:** The same sub-expression object can be shared in the AST (flyweight), reducing memory for repeated sub-expressions.
- **Testable in isolation:** Each `Expression` class can be unit-tested independently by constructing it with mock children and a test context.
- **Leverages the Composite pattern:** The tree of expressions naturally follows the Composite pattern, giving you all its benefits (recursive structure, uniform interface).

---

## 11. Cons

- **Class explosion for complex grammars:** A grammar with 30 rules requires at least 30 classes. This becomes very hard to navigate and maintain.
- **No error recovery:** The basic pattern doesn't provide mechanisms for handling malformed input gracefully. Adding error recovery significantly complicates the implementation.
- **Performance overhead:** Recursive tree traversal with polymorphic dispatch is slower than a direct evaluation loop or a compiled approach.
- **Hard to optimize:** Optimizations like constant folding, common subexpression elimination, and short-circuit evaluation must be manually added to each non-terminal class.
- **Parser not included:** The pattern defines how to evaluate; it doesn't define how to parse the input into an AST. Building a robust parser is often the harder problem.
- **Debugging complexity:** Tracing through a deep recursive tree of polymorphic calls is harder than debugging a simple loop-based evaluator.
- **Memory overhead:** Representing a sentence as a tree of objects is much more memory-intensive than a flat string or token array.

---

## 12. Tradeoffs

| What You Gain | What You Lose |
|---|---|
| Clean grammar representation | Class count grows with grammar size |
| Easy to add new expressions | Complex grammars become unmanageable |
| Composable, testable structure | Performance (recursive dispatch overhead) |
| Separation of parsing and evaluation | No built-in error recovery |
| Open for extension | Hard to optimize hot paths |

**Interpreter vs Parser Generators:** Interpreter is appropriate for grammars with ~5-15 rules. For larger grammars, tools like ANTLR generate optimized parsers and tree walkers automatically, with better error handling and performance.

---

## 13. Common Pitfalls

1. **Using Interpreter for complex grammars:** The pattern works for simple DSLs. For anything with complex precedence rules, multiple levels of statements/expressions, or error recovery, use a dedicated parser. Drawing the line at ~10-15 grammar rules is a reasonable heuristic.

2. **Mixing parsing and interpretation in the same class:** The parser (input → AST) and the interpreter (AST → result) are separate concerns. Mixing them creates tangled code that's hard to test and extend.

3. **Not handling operator precedence correctly:** In expression languages, multiplication binds tighter than addition. Your parser must construct the AST with correct precedence. A common mistake is building a left-associative tree for right-associative operators.

4. **Mutable context causing bugs:** If `interpret()` calls modify the context (e.g., variable assignments), the order of evaluation matters. Side effects in sub-expressions can cause non-obvious bugs when expressions are shared or evaluated out of order.

5. **Forgetting null-checks for optional sub-expressions:** Some grammar rules have optional parts (e.g., the `ELSE` in `IF-THEN-ELSE`). If the optional child is null and `interpret()` doesn't handle it, you get NullPointerExceptions.

6. **Infinite recursion in left-recursive grammars:** Left-recursive grammar rules (e.g., `expr := expr '+' term`) map to infinite recursion if naively implemented. A recursive-descent parser enters `expr()`, and the first part of the rule is `expr` again, so it calls itself before it reads a token, until the stack overflows. Write the rule as `expr := term ('+' term)*`: read a term first, then read each `'+' term` in a loop that puts the tree so far on the left. ANTLR 4 accepts a rule that starts with itself, because it rewrites the rule in this way.

<!-- clip parser-recurses-before-reading -->

7. **Building the AST manually in production code:** Real applications parse user input, not hardcoded expressions. Make sure you have a proper tokenizer and parser before the AST-building phase.

---

## 14. Real-World Usage

### Production Anchor: Spring Security SpEL @PreAuthorize at 200k checks/sec

`@PreAuthorize("hasRole('ADMIN') and #userId == authentication.principal.id")` is the canonical Java Interpreter in production. Spring Security parses the SpEL string into an AST (`OpAnd`, `OpEQ`, `MethodReference`, `VariableReference`, `PropertyOrFieldReference`, `StringLiteral`) and evaluates it against an `EvaluationContext` populated with method arguments and the current authentication.

Illustrative numbers for a high-throughput API gateway at 200k authorization checks/sec (order-of-magnitude, not a published benchmark):
- First parse + evaluate: ~12 µs (tokenize + AST build + eval).
- Cached compiled expression (warm): **< 0.1 µs** per evaluation — pure tree walk.
- Without caching: the parser allocates ~40 short-lived objects per parse; at 200k parses/sec that is ~8M objects/sec, on the order of 400 MB/sec of young-gen garbage and a measurable G1 young-GC bump.
- Result-cache for time-invariant expressions (no method calls): another ~5x reduction on hot paths.
- A single missing cache layer once caused a 4x CPU regression in production; fix was 8 lines (ConcurrentHashMap of parsed expressions).

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a

    EXPR(["hasRole('ADMIN') and<br/>#userId == authentication.principal.id"])
    PARSER["Parser<br/>(once, cached)"]

    subgraph AST["AST: Composite of Expression nodes"]
        OPAND["OpAnd"]
        METHREF["MethodReference<br/>hasRole(ADMIN)"]
        OPEQ["OpEQ"]
        VARREF["VarRef(userId)"]
        PROPREF["PropertyRef<br/>(auth.principal.id)"]
        OPAND --> METHREF
        OPAND --> OPEQ
        OPEQ --> VARREF
        OPEQ --> PROPREF
    end

    RESULT(["interpret(EvaluationContext)<br/>returns boolean"])

    EXPR --> PARSER --> OPAND
    OPAND --> RESULT

    class EXPR io
    class PARSER mathOp
    class OPAND,OPEQ mathOp
    class METHREF,VARREF,PROPREF req
    class RESULT train
```

The cached `Parser` step is the one-time cost; every one of the 200k/sec checks re-walks the already-built `OpAnd`/`OpEQ` composite tree via `interpret()`, which is why the single missing cache layer above caused a 4x CPU regression.

### Production-grade interpreter with caching and sandbox

```java
public interface Expression {
    Object interpret(Context ctx);
}

// AST nodes are records: immutable, final, with equals/hashCode/toString for free —
// which is exactly what an expression node needs (sharing sub-trees, caching, testing).
public record AndExpression(Expression left, Expression right) implements Expression {
    @Override public Object interpret(Context ctx) {
        // short-circuit: pattern matching for instanceof binds the unboxed value
        if (!(left.interpret(ctx) instanceof Boolean lv) || !lv) return Boolean.FALSE;
        return right.interpret(ctx);
    }
}

public record VariableExpression(String name) implements Expression {
    @Override public Object interpret(Context ctx) { return ctx.lookup(name); }
}

public record HasRoleExpression(String role) implements Expression {
    @Override public Object interpret(Context ctx) {
        return ctx.lookup("authentication") instanceof Authentication a
                && a.getAuthorities().stream()
                    .anyMatch(g -> g.getAuthority().equals("ROLE_" + role));
    }
}
```

```java
// Local parser abstraction: String -> Expression (the AST built in the block above).
@FunctionalInterface
public interface ExpressionParser { Expression parse(String source); }

public final class CachingExpressionEngine {
    // 200k req/sec * cold parse = catastrophic. Cache compiled ASTs.
    private static final int MAX_ENTRIES = 10_000;
    private final Map<String, Expression> cache = new ConcurrentHashMap<>();
    private final ExpressionParser parser;

    public boolean evaluate(String expr, Context ctx) {
        Expression compiled = cache.get(expr);
        if (compiled == null) {
            // Bound the cache OUTSIDE computeIfAbsent: ConcurrentHashMap forbids the
            // mapping function from touching the map (it can deadlock or throw
            // IllegalStateException on a recursive update).
            if (cache.size() >= MAX_ENTRIES) cache.clear();
            compiled = cache.computeIfAbsent(expr, parser::parse);
        }
        return (Boolean) compiled.interpret(ctx);
    }
}
```

### Famous Java/Spring usages
- `org.springframework.expression.ExpressionParser` / `SpelExpressionParser` — SpEL, full Interpreter with operators, method invocation, projection, selection.
- `org.springframework.expression.spel.support.SimpleEvaluationContext` — sandboxed SpEL context for untrusted expressions.
- `java.util.regex.Pattern` — regex compiled to a linked chain of `Node` objects walked by a backtracking NFA engine (the javadoc: "traditional NFA-based matching with ordered alternation as occurs in Perl 5").
- `jakarta.el.ExpressionFactory` — Jakarta Expression Language for Jakarta Faces / JSP (`${user.name}`).
- `java.sql.PreparedStatement` — SQL is parsed and interpreted by the DB engine.
- `ognl.OgnlContext` — OGNL used by Struts/MyBatis for property navigation.
- `org.apache.commons.jexl3.JexlEngine` — Apache Commons JEXL expression engine.
- `org.mvel2.MVEL` — MVEL embedded expression language.
- Drools rules engine — rule conditions (the `when` side) compiled into a Phreak network, Drools' successor to Rete, evaluated over working memory.

### Anti-pattern 1: Hand-rolled Interpreter for a non-trivial grammar

```java
// BROKEN: a hand-coded Interpreter with 50+ Expression subclasses to parse
// and evaluate a SQL-like DSL. Recursive descent parsing intermixed with AST
// nodes; left-recursion bugs; operator precedence wrong for ~6 cases. The
// codebase grew to 8k LOC and still failed on nested CASE expressions.
public final class SqlInterpreter {
    public Expression parse(String sql) { /* 2000 lines of nested if/else */ }
}
// 50 Expression classes, each tangled with parser state.
```

```java
// FIX: use a parser generator (ANTLR / JavaCC) for grammars with > ~10 rules.
// Hand-write Interpreter only for trivial DSLs (boolean expressions,
// arithmetic, simple property access).
grammar Sql;
selectStmt : 'SELECT' columnList 'FROM' tableRef whereClause? ;
// ANTLR generates parser + listener; you walk the tree with a visitor.
// Interpreter pattern survives at the *evaluation* layer; parsing is delegated.
```

### Anti-pattern 2: No expression-result caching

```java
// BROKEN: parses "hasRole('ADMIN')" 200,000 times per second. Profile showed
// SpelExpressionParser.parseRaw allocating 30% of heap traffic. CPU spent
// ~22% of total time inside the parser.
public boolean authorize(String exprStr, Context ctx) {
    Expression e = parser.parseExpression(exprStr);     // <-- every call
    return (Boolean) e.getValue(ctx);
}
```

```java
// FIX: cache compiled Expression objects keyed by the source string.
// Spring's StandardEvaluationContext + SpelCompilerMode.MIXED takes this further
// by JIT-compiling the AST to bytecode after a warm-up threshold.
private final Map<String, Expression> compiled = new ConcurrentHashMap<>();
public boolean authorize(String exprStr, Context ctx) {
    return (Boolean) compiled
        .computeIfAbsent(exprStr, parser::parseExpression)
        .getValue(ctx);
}
```

### Anti-pattern 3: User-supplied expressions executed without a sandbox

```java
// BROKEN: REST endpoint accepts a SpEL filter from a query string.
// Attacker sends: ?filter=T(java.lang.Runtime).getRuntime().exec('rm -rf /')
// SpEL T() type-reference operator allows arbitrary static method calls.
// This is the class of bug behind CVE-2022-22963 (Spring Cloud Function)
// and CVE-2022-22950 (Spring Framework SpEL DoS).
String filter = request.getParameter("filter");
Object result = new SpelExpressionParser()
        .parseExpression(filter)
        .getValue(new StandardEvaluationContext(model));   // FULL access
```

```java
// FIX: use SimpleEvaluationContext — disables type references, constructor
// calls, bean references, and limits property access to a whitelist.
EvaluationContext sandbox = SimpleEvaluationContext
        .forReadOnlyDataBinding()
        .withInstanceMethods()                  // optional: allow user.getName()
        .build();
Object result = parser.parseExpression(filter).getValue(sandbox, model);
// Also: validate the expression string against an allow-list of operators
// before parsing; cap evaluation time and expression size with a watchdog.
// A crafted SpEL expression really can exhaust resources — CVE-2022-22950 is
// classified CWE-770 (allocation without limits), not a regex-style backtrack.
```

### Migration story

**Move TO Interpreter when**: you have a small, stable grammar (< 10 rules) used heavily inside the application (authorization rules, business filters, simple templating); you need expressions composable by non-developers; the AST will be evaluated many more times than parsed (so caching dominates). We added an Interpreter for tenant-customisable alerting rules ("severity > 7 AND tag contains 'prod'") — 6 grammar rules, 8 expression classes, 200 LOC.

**Move AWAY FROM Interpreter when**: the grammar exceeds ~10 rules or develops left-recursion/operator-precedence demands (switch to ANTLR/JavaCC); evaluation hot-paths matter more than flexibility (compile the AST to bytecode, like SpEL's `SpelCompilerMode.MIXED` mode, or hand-translate to Java predicates); expressions come from untrusted users without a sandbox you can rely on (prefer a fixed DSL with a tiny allow-list, not a Turing-complete language).

---

## 15. Comparison with Similar Patterns

### Interpreter vs Composite
- Interpreter IS a specialized application of Composite. The expression tree IS a composite structure where leaf nodes are TerminalExpressions and inner nodes are NonTerminalExpressions.
- Composite provides the structural pattern; Interpreter adds semantic meaning (the `interpret()` operation).

### Interpreter vs Visitor
- These are complementary. You can add new operations to an existing Interpreter's AST by applying the Visitor pattern to the AST nodes.
- Interpreter defines the AST structure and one built-in operation (interpret). Visitor lets you add more operations (type-check, pretty-print, optimize) without modifying the AST classes.

### Interpreter vs Strategy
- Strategy replaces an algorithm in one step. Interpreter evaluates a composed, recursive structure.
- Strategy is flat (swap one algorithm); Interpreter is recursive (evaluate a tree).

### Interpreter vs Template Method
- Template Method defines how an algorithm's steps are orchestrated. Interpreter defines how a sentence's sub-expressions are composed and evaluated.
- Template Method is linear/sequential; Interpreter is recursive/tree-structured.

**Quick decision guide** — which of the four patterns above actually fits the problem in front of you:

```mermaid
flowchart TD
    classDef io     fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef mathOp fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef train  fill:#98c379,stroke:#27ae60,color:#1a1a1a

    ROOT{"What's the shape<br/>of your problem?"}
    Q2{"Need more than one operation<br/>over that same tree?"}

    STRATEGY(["Strategy"])
    TEMPLATE(["Template Method"])
    BOTH(["Interpreter + Visitor"])
    INTERPRETER(["Interpreter alone"])

    ROOT -->|"one algorithm,<br/>swapped at runtime"| STRATEGY
    ROOT -->|"fixed skeleton,<br/>overridable steps"| TEMPLATE
    ROOT -->|"recursive, composed<br/>expression tree"| Q2
    Q2 -->|"yes: print, optimize,<br/>type-check, evaluate"| BOTH
    Q2 -->|"no: just evaluate"| INTERPRETER

    class ROOT io
    class Q2 mathOp
    class STRATEGY,TEMPLATE,BOTH,INTERPRETER train
```

Composite doesn't appear as a leaf here because it isn't a competing choice — it's the structural skeleton every recursive-tree branch above (both `Interpreter alone` and `Interpreter + Visitor`) is already built on.

---

## 16. Interview Questions with Answers

**Q: What is the Interpreter pattern?**
**Short:** Interpreter maps grammar rules to classes so parsing a sentence produces an AST evaluated via interpret().
A: Describe it as "grammar rules mapped to classes." Each rule in the grammar becomes a class; parsing a sentence produces an AST of those classes; evaluating the sentence means calling `interpret()` on the root. Give a concrete example: SQL WHERE clause, SpEL, or a boolean filter expression.

**Q: What is an AST and how does it relate to Interpreter?**
**Short:** An AST is the tree of expression objects that Interpreter evaluates by recursively calling interpret() from the root.
A: AST (Abstract Syntax Tree) is the tree of expression objects produced by parsing. In Interpreter, each node of the AST is an `Expression` object. Evaluating the sentence = traversing the AST by calling `interpret()` recursively from the root.

**Q: When would you NOT use the Interpreter pattern?**
**Short:** Skip hand-rolled Interpreter for complex grammars, performance-critical paths, or languages a library already handles.
A: When the grammar is complex (use ANTLR/JavaCC), when performance is critical (compile to bytecode), or when a library already exists for the language (regex, SQL, JSON).

**Q: How does Interpreter relate to Composite?**
**Short:** Interpreter is Composite applied to grammar, with NonTerminalExpressions as composites and TerminalExpressions as leaves.
A: Interpreter IS Composite applied to grammar. NonTerminalExpressions are composite nodes; TerminalExpressions are leaves. The `interpret()` method traverses the composite tree recursively.

**Q: What is the Context in the Interpreter pattern?**
**Short:** Context stores the global evaluation state, typically a variable-name-to-value map nodes look up during interpret().
A: Context stores the global state needed during evaluation — typically a map of variable names to values. When a VariableExpression evaluates itself, it looks up its name in the context to get the current value.

**Q: Where is Interpreter used in real frameworks?**
**Short:** SpEL, java.util.regex, Jakarta EL, OGNL, and SQL query evaluation engines all use the Interpreter pattern.
A: Spring Expression Language (SpEL), Java's regex engine (`java.util.regex`), Jakarta Expression Language (`jakarta.el`), OGNL in MyBatis/Struts, SQL query evaluation engines.

**Q: How does Interpreter relate to Visitor — are they the same thing?**
**Short:** No, they're complementary: Interpreter bakes interpret() into each node while Visitor adds operations externally.
A: No — they're complementary and frequently combined. Interpreter defines the AST node classes and one built-in operation, `interpret()`, baked directly into each node. Visitor instead keeps the AST node classes free of operation-specific code and lets you add new operations (pretty-print, type-check, optimize, evaluate) as separate `Visitor` implementations that each node's `accept(visitor)` dispatches to. A common production pattern is: build the AST once using Interpreter-style node classes, then implement `EvaluatingVisitor`, `PrettyPrintVisitor`, and `OptimizingVisitor` as separate classes over that same tree — this avoids cramming every new requirement into each node's `interpret()` method (which violates OCP once you need a third or fourth operation).

**Q: When should you NOT hand-roll an Interpreter, and what should you use instead?**
**Short:** Past roughly 10-15 grammar rules, switch to a parser generator like ANTLR instead of hand-coding Interpreter classes.
A: Once a grammar grows past roughly 10-15 rules, or needs correct operator precedence/associativity, left-recursion handling, or error recovery, hand-coding Interpreter classes becomes a maintenance trap — you end up debugging your own ad-hoc recursive-descent parser instead of the actual problem. At that point, use a parser generator like ANTLR or JavaCC: it generates the parser and a tree-walker/visitor scaffold for you, with proper precedence handling and much better error messages. The Interpreter pattern still describes the *evaluation* layer (what ANTLR's generated visitor does when it walks the tree) — the pattern doesn't disappear, but you stop hand-writing the parsing half of it.

**Q: What's the performance difference between recursive tree-walking interpretation and compiling to bytecode?**
**Short:** Tree-walking re-traverses the AST every call, while compiling to bytecode does the traversal once for faster repeated execution.
A: A tree-walking interpreter re-traverses the AST on every evaluation, paying virtual-dispatch cost at every node each time — fine for infrequent evaluation but expensive at high call volumes (this is why Spring caches and then JIT-compiles SpEL expressions via `SpelCompilerMode.MIXED` after a warm-up threshold). Compiling to bytecode (or to a flat instruction array) does the tree traversal once, up front, producing a linear sequence of operations that a simple loop executes — eliminating repeated dispatch and enabling further optimizations like constant folding. The practical guidance: if the same expression is evaluated thousands of times (authorization checks, hot rule evaluation), invest in caching the parsed AST at minimum, and consider compiling to bytecode/lambdas if profiling shows interpretation overhead dominates; if expressions are evaluated rarely, the simplicity of tree-walking interpretation isn't worth optimizing away.

**Q: Give concrete real-world examples beyond SpEL where Interpreter shows up.**
**Short:** SQL WHERE clause evaluators, regex engines, and rule engines like Drools are all real-world Interpreter implementations.
A: A SQL `WHERE` clause evaluator is a textbook case — `age > 25 AND (status = 'ACTIVE' OR vip = true)` parses into a tree of `ComparisonExpression` and `AndExpression`/`OrExpression` nodes, each implementing `interpret(Row)` to return true/false for a given row. Regular expression engines (`java.util.regex.Pattern`) compile a regex string into an internal representation (an NFA) that is then "interpreted" against input characters — each regex construct (`*`, `|`, character classes) corresponds conceptually to a node type. Business rule engines like Drools represent rule conditions as Interpreter trees evaluated against working-memory facts; Elasticsearch's Query DSL and Lucene's query parser similarly parse JSON/string queries into expression trees evaluated against the inverted index.

**Q: What is the security risk of exposing an expression language to users, and how do you contain it?**
**Short:** A user-supplied expression is code execution unless sandboxed, so restrict the grammar, forbid method and type access, and bound time and memory.
A: An interpreter evaluates whatever it is given, so any user-controlled expression is untrusted code running with your process's privileges — the well-documented failure mode is an expression language that permits method invocation and type references, letting an input reach runtime facilities and execute arbitrary commands. Containment is layered: prefer a purpose-built grammar that has no notion of method calls, field access, or class literals over a general-purpose engine with features disabled; evaluate against a whitelist of variables in the Context rather than exposing live domain objects whose getters can be chained; and bound the evaluation with a timeout and a recursion or node-count limit, since even an arithmetic-only grammar can express an expression that never finishes or that allocates enormous intermediate values. Never build the expression by concatenating user input into a template, which is the string-injection version of the same bug, and log the expression source with every evaluation so an abusive input is attributable.

**Q: What goes wrong if an AndExpression evaluates both of its children?**
**Short:** Short-circuiting is lost, so the right side runs even when the left is false, producing avoidable errors and unwanted side effects.
A: You lose short-circuit semantics, and with it the idiom every user of the language relies on: `user != null && user.isActive()` throws a null-pointer error because the right child is evaluated regardless. The naive `interpret()` that computes `left.interpret(ctx) && right.interpret(ctx)` in Java actually short-circuits by accident, but the moment you evaluate into locals first, or add logging, tracing, or a uniform "evaluate all children then combine" base class, the behaviour silently changes. The same rule governs a conditional node, which must evaluate its test and then exactly one branch, never both — an eager conditional in a language with side effects, or with expensive subexpressions, is both a correctness and a performance bug. Write the laziness into those node classes explicitly and unit-test it with a child that throws when evaluated, so a later refactor cannot quietly remove it.

**Q: Does the Interpreter pattern cover parsing, and where do precedence and associativity live?**
**Short:** No, Interpreter only evaluates an existing AST; precedence and associativity are decided by the parser that builds the tree's shape.
A: No — GoF's Interpreter starts from an AST that already exists and says nothing about how to build it, which is the single most common misunderstanding of the pattern. Precedence and associativity are entirely properties of the tree's shape: once `2 + 3 * 4` has been parsed into an addition whose right child is a multiplication, evaluation is a trivial post-order walk with no precedence logic anywhere, and if the parser built it the other way the interpreter would happily compute the wrong answer. That is why hand-written interpreters usually pair with a recursive-descent parser with one method per precedence level, and why the honest answer to "implement a calculator" in an interview is to describe both halves and name which one is Interpreter. Keep the two separable, because you will replace the parser long before you replace the evaluator.

**Q: Is a parsed AST safe to evaluate from multiple threads, and should you cache it?**
**Short:** Yes if nodes are immutable and all mutable state lives in a per-evaluation Context, and caching the parsed tree is where the real speedup is.
A: Yes, provided the node objects are immutable after parsing and every piece of evaluation state — variable bindings, accumulators, output buffers — lives in the Context passed into `interpret()`, so concurrent evaluations share only read-only structure. The bug is caching a partial result or the last value on the node itself as a micro-optimisation, which turns a thread-safe tree into shared mutable state and produces wrong answers under load rather than an exception. Caching is worth it in the other direction: parsing usually dominates a single evaluation, so parse each distinct expression once, keep the tree in a bounded map keyed by the source string, and reuse it — the same reason expression-language integrations advise holding the parsed expression rather than re-parsing per call. Bound that cache, because keying on user-supplied strings is an unbounded-growth risk.

**Q: How do you produce useful error messages from a tree-walking interpreter?**
**Short:** Record the source line and column on every node at parse time, then wrap evaluation failures in an error that reports that position.
A: By carrying source positions through the AST: the parser stamps each node with the line, column, and source text span it came from, and `interpret()` catches low-level failures and rethrows them as a domain error naming the position and the offending subexpression. Without that, users get a bare `NullPointerException` or `ClassCastException` from deep inside the tree with a stack trace of internal node classes, which tells them nothing about which part of their expression was wrong. Two refinements pay for themselves: run a separate validation pass over the tree before evaluation to catch unbound variables and type mismatches statically, so an obviously broken expression fails at save time rather than at 3am in a scheduled job; and include the full expression with a caret under the failing span, the convention compilers use because it is the fastest thing for a human to read. Budget for this from the start — retrofitting positions onto an existing node hierarchy touches every class.

---

## Cross-Perspective: HLD Connections

**HLD View — Where Interpreter Appears in Distributed Systems**

- **SQL/query language parsers** — Database gateways and ORMs parse SQL or query DSLs using an Interpreter: each grammar rule maps to an expression class (`SelectExpression`, `WhereExpression`, `JoinExpression`). The interpreter tree is evaluated against the schema and data.
- **Config DSLs** — Terraform HCL, Kubernetes CEL (Common Expression Language), and Open Policy Agent Rego are interpreted languages embedded in infrastructure tools. The interpreter evaluates policy expressions to make routing, admission, or authorization decisions.
- **Rule engines** — Business rule engines such as Drools represent rules as Interpreter trees. Adding a new rule means adding a new expression node; the engine evaluates the tree against incoming facts to fire matching rules.
- **Search query parsing** — Elasticsearch's Query DSL and Lucene's query parser are Interpreter implementations: JSON or string queries are parsed into query trees and evaluated against the inverted index. Painless, the Elasticsearch scripting language, takes the other route and compiles each script to JVM bytecode.

---

## 17. Best Practices

1. **Keep the grammar simple:** Use Interpreter only for grammars with ~5-15 rules. If the grammar grows beyond that, invest in a proper parser generator (ANTLR, JavaCC).

2. **Separate the parser from the interpreter:** The parser (String → AST) and the interpreter (AST → result) are separate concerns. Keep them in separate classes. This enables you to swap parsers or add new interpreters over the same AST.

3. **Make the Context immutable or explicitly document mutation:** If interpretation has side effects (variable assignments, counter increments), make these explicit and document evaluation order carefully.

4. **Design the Context API carefully:** The context is shared across the entire expression tree during one evaluation. It should provide a clean API for expression nodes to use — lookups, assignments, error reporting.

5. **Use the Visitor pattern for multiple operations over the AST:** If you need more than one thing from the AST (evaluate, pretty-print, type-check, optimize), use Visitor to add operations without modifying the expression classes.

6. **Handle errors gracefully:** Define a clear error-handling strategy. Options include: throw a descriptive exception, return a sentinel value, or accumulate errors in the Context. The last option enables reporting multiple errors instead of failing on the first.

7. **Test each expression class in isolation:** Each `TerminalExpression` and `NonTerminalExpression` should have unit tests that construct the expression with known children/values and verify `interpret()` returns the expected result.

8. **Consider caching for repeated evaluation:** If the same AST is evaluated many times with the same context, consider caching results in nodes that don't depend on mutable context state (constant folding at build time).

9. **Document operator precedence and associativity:** In expression languages, operators have precedence (multiplication before addition) and associativity (left or right). Document these clearly and ensure the parser constructs the AST correctly.

10. **Use builder or factory methods for common expressions:** For frequently used expression types, provide static factory methods (`Expression.and(left, right)`, `Expression.not(child)`) to make AST construction in tests and application code more readable.

---

## 18. Technologies and Tools

Interpreter is the GoF pattern most often replaced by a tool. Hand-write it only for a small, frozen grammar; past roughly ten production rules a parser generator wins on every axis.

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| ANTLR 4 | A lexer, parser, and generated parse tree from a `.g4` grammar, plus generated visitor and listener base classes | Any real grammar — DSLs, query languages, config formats. This is the default answer |
| JavaCC / JFlex + CUP | LL(k) and LALR parser generation with grammar embedded in Java actions | Legacy grammars already written for these tools |
| Spring Expression Language (SpEL) | A ready-made expression interpreter — property access, method invocation, collection projection — via `SpelExpressionParser` and `EvaluationContext` | Expressions inside a Spring application: `@Value`, `@PreAuthorize`, `@Cacheable(condition=...)` |
| Jakarta Expression Language (6.0) | The standard `${...}` expression grammar with a pluggable `ELResolver` | Jakarta EE and templating contexts |
| Apache Commons JEXL 3 | A small scripting/expression engine with a sandbox (`JexlPermissions`) | User-supplied expressions that must be constrained |
| MVEL 2 | A fast expression language with compiled expressions | Rule conditions evaluated in a hot loop |
| Drools | A production rule engine — a DSL plus a Rete-based evaluator, working memory, and agenda | Hundreds of business rules that change independently of the code |
| GraalVM Polyglot (`org.graalvm.polyglot.Context`) | Embedding a full language (JavaScript, Python) with resource limits and host-access control | You genuinely need a general-purpose language, not a DSL |
| JSONPath / JMESPath | An interpreter for path expressions over JSON documents | Extracting values from JSON with a user-supplied selector |

The security note is not optional: an interpreter over untrusted input is an execution engine for that input. SpEL, JEXL, MVEL, and Graal all expose sandboxing controls (`SimpleEvaluationContext`, `JexlPermissions`, `Context.newBuilder().allowAllAccess(false)`), and every one of them is dangerous with the defaults left wide open. Cap expression length and evaluation time as well as capability.
