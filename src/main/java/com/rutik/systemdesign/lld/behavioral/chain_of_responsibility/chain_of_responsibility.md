# Chain of Responsibility Pattern
## 1. Pattern Name & Category

**Pattern:** Chain of Responsibility
**Category:** Behavioral (Gang of Four)
**Also Known As:** CoR, Chain of Command

---

## 2. Intent

Pass a request along a chain of handlers, where each handler either processes the request or forwards it to the next handler in the chain.

---

## Intuition

> **One-line analogy**: Chain of Responsibility is like a customer service escalation — your call goes to Level 1 support; if they can't help, it escalates to Level 2; then Level 3. Each level either resolves it or passes it up.

**Mental model**: When a request might be handled by one of several handlers, but you don't know which one at compile time, link handlers in a chain. Each handler checks "can I handle this?" — if yes, processes it; if no, passes to the next handler. The sender just submits to the first handler; it doesn't know who actually handles it. The chain can be configured dynamically and handlers can be added/removed without changing sender or other handlers.

**Why it matters**: Servlet Filters and Spring's interceptor pipeline are Chain of Responsibility. HTTP middleware chains (logging → rate limiting → authentication → routing) process every request through a configurable chain. Event bubbling in the DOM (click event propagates up the element hierarchy) implements CoR.

**Key insight**: Chain of Responsibility and Decorator are structurally similar (both wrap objects in a chain), but their intent differs. CoR stops propagation when a handler handles the request; Decorator always passes through and all decorators execute. CoR is for exclusive "first handler wins"; Decorator is for cumulative "all handlers apply."

---

## 3. Problem Statement

### The Problem
You have a system where a request must be processed by one (or potentially many) of several handlers, but you don't know in advance which handler is responsible. Hardcoding if-else chains or switch statements tightly couples the sender to all possible receivers, makes adding/removing handlers difficult, and violates the Open/Closed Principle.

### Scenario
Consider an HTTP request pipeline in a web application:
- Authentication: Is the user logged in?
- Authorization: Does the user have permission?
- Rate Limiting: Has the user exceeded request limits?
- Validation: Is the request body valid?
- Business Logic: Actual processing

Without CoR, you'd nest all this logic in one massive method. Every time a new concern is added (e.g., CORS, logging, caching), you modify the core handler. This creates a bloated, hard-to-test monolith.

### Another Scenario
A support ticket system:
- Level 1 support handles basic issues
- Level 2 support handles intermediate issues
- Level 3 support handles complex issues
- Manager handles escalated issues

Each level should only deal with what it can handle and pass the rest up the chain.

---

## 4. Solution

The Chain of Responsibility pattern solves this by:
1. Defining a common `Handler` interface with a method to handle requests and a reference to the next handler.
2. Each concrete handler decides: "Can I handle this? If yes, process it. If no, pass it to the next handler."
3. The client assembles the chain and sends a request to the first handler.
4. The chain can be reconfigured at runtime without changing the client or handlers.

This decouples the sender from receivers — the sender only knows about the first handler. Handlers are unaware of each other's existence (only the next one).

---

## 5. UML Structure

```mermaid
classDiagram
    direction LR

    class Client

    class Handler {
        <<interface>>
        +setNext(next) Handler
        +handle(request) void
    }

    class AbstractHandler {
        <<abstract>>
        -next Handler
        +setNext(h) Handler
        +handle(req) void
    }

    class ConcreteHandler1 {
        +handle(req) void
    }
    class ConcreteHandler2 {
        +handle(req) void
    }

    Client --> Handler : submits request to first handler
    Handler <|.. AbstractHandler : implements
    AbstractHandler <|-- ConcreteHandler1 : extends
    AbstractHandler <|-- ConcreteHandler2 : extends
    AbstractHandler "1" --> "0..1" Handler : next
```

*`AbstractHandler` supplies the default forwarding logic (`handle()` calls `next` unless a subclass short-circuits), so `ConcreteHandler1`/`ConcreteHandler2` only implement their own check-and-act step — the shared `next` reference (typed `Handler`) is what links arbitrary instances into a chain at runtime via `setNext()`.*

**Request flow:**
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    C([Client]) --> H1{"Handler1<br/>process?"}
    H1 -- yes --> D1(["handled"])
    H1 -- no --> H2{"Handler2<br/>process?"}
    H2 -- yes --> D2(["handled"])
    H2 -- no --> H3{"Handler3<br/>process?"}
    H3 -- yes --> D3(["handled"])
    H3 -- no --> E(["end of chain<br/>(unhandled)"])

    class C io
    class H1,H2,H3 mathOp
    class D1,D2,D3 train
    class E lossN
```

*Each handler is asked in turn whether it can process the request; a "no" forwards to the next link, and falling off the end without a catch-all handler is exactly the "no fallback" pitfall described in Section 13.*

---

## 6. How It Works

**Step-by-step mechanics:**

1. **Define the Handler interface** with `handle(Request)` and `setNext(Handler)` methods.
2. **Create an AbstractHandler** that stores the next handler reference and provides a default `handle()` that simply delegates to the next handler if present.
3. **Implement ConcreteHandlers** that either:
   - Handle the request themselves (and optionally stop the chain), or
   - Call `super.handle(request)` to forward to the next handler.
4. **Client builds the chain** by linking handlers: `h1.setNext(h2).setNext(h3)`.
5. **Client sends a request** to the first handler (`h1.handle(request)`).
6. The request travels down the chain until a handler processes it or the chain ends.

The class diagram in Section 5 shows the static shape, but not the runtime call sequence implied by steps 4-6 — `h1.setNext(h2).setNext(h3)` followed by `h1.handle(request)`:

```mermaid
sequenceDiagram
    participant Client
    participant h1 as h1 : Handler
    participant h2 as h2 : Handler
    participant h3 as h3 : Handler

    Client->>h1: handle(request)
    activate h1
    h1->>h1: canHandle(request)?
    Note over h1: no match, forward
    h1->>h2: next.handle(request)
    activate h2
    h2->>h2: canHandle(request)?
    Note over h2: no match, forward
    h2->>h3: next.handle(request)
    activate h3
    h3->>h3: canHandle(request)?
    Note over h3: match, process and stop
    h3-->>h2: return
    deactivate h3
    h2-->>h1: return
    deactivate h2
    h1-->>Client: return
    deactivate h1
```

*Client only ever calls `h1`; each handler decides locally whether to act or forward. `h3` is the one that matches and stops the chain, but because `handle()` is a plain synchronous call, control still unwinds back through `h2` and `h1` — nothing downstream of `h3` is ever invoked, but everything upstream of it still returns.*

**Two variants:**
- **Pure CoR:** Only one handler processes the request (like event bubbling in DOM).
- **Impure CoR:** Multiple handlers can process the same request (like servlet filters — each one runs).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph PURE["Pure CoR - DOM event bubbling"]
        direction LR
        P1([request]) --> P2("h1<br/>can't handle, forwards") --> P3("h2<br/>handles it, chain stops")
    end

    subgraph IMPURE["Impure CoR - servlet filters"]
        direction LR
        I1([request]) --> I2("h1<br/>runs, forwards") --> I3("h2<br/>runs, forwards") --> I4("h3<br/>runs, forwards")
    end

    class P1,I1 io
    class P2 req
    class P3 train
    class I2,I3,I4 base
```

*In pure CoR the chain halts the instant a handler processes the request (a configured `h3` would simply never be invoked); in impure CoR every handler runs and forwards regardless of outcome — this is why servlet `FilterChain` and Spring `HandlerInterceptor` are impure CoR (see the interview Q&A below).*

---

## 7. Key Components

| Component | Role |
|-----------|------|
| **Handler** | Interface defining `handle()` and `setNext()` |
| **AbstractHandler** | Optional base class implementing chain-linking logic |
| **ConcreteHandler** | Implements actual handling logic; decides to handle or pass |
| **Client** | Assembles the chain and initiates the request |
| **Request** | The object being passed through the chain (may be a simple value or rich object) |

---

## 8. When to Use

- **Multiple handlers for a request** — and you don't know which will handle it at compile time.
- **Processing pipelines** — where each stage independently transforms or validates a request.
- **Decoupling sender from receivers** — when the set of handlers should be configurable.
- **Logging/Auditing middleware** — where every request should pass through logging, then rate limiting, then auth.
- **GUI event handling** — button click bubbles up through panels, windows, application.
- **Approval workflows** — expense approval going through team lead → manager → director.
- **Interceptor chains** — like Java Servlet filters or Spring HandlerInterceptor chains.
- **Command validation** — validating input through a series of validators.

**Concrete examples:**
- Java Servlet FilterChain
- Spring Security filter chain
- Netty ChannelPipeline
- Node.js Express middleware
- Java's logging handlers (Logger → parent Logger)

---

## 9. When NOT to Use

- **Only one possible handler** — use a simple Strategy or direct call instead.
- **Performance-critical tight loops** — chain traversal adds overhead; avoid for hot paths.
- **Guaranteed processing required** — CoR does not guarantee a handler will process the request (the chain might be exhausted). If every request MUST be handled, use a different pattern.
- **Simple conditional logic** — if a plain if-else or switch covers it cleanly, don't over-engineer.
- **When order doesn't matter** — if handlers are independent and order is irrelevant, use Observer/Mediator instead.
- **Deep chains** — very long chains (100+) can make debugging and tracing difficult.

---

## 10. Pros

- **Decouples sender and receiver** — the sender doesn't need to know which handler will process its request.
- **Single Responsibility Principle** — each handler focuses on one specific concern.
- **Open/Closed Principle** — add new handlers without modifying existing ones or the client.
- **Flexible chain configuration** — chains can be assembled, reordered, or swapped at runtime.
- **Reduced if-else complexity** — eliminates deeply nested conditionals.
- **Testability** — each handler is independently testable in isolation.
- **Reusability** — handlers can be reused across different chains.
- **Supports both variants** — can be used for single-handler-processes or all-handlers-process scenarios.

---

## 11. Cons

- **No guarantee of handling** — a request may reach the end of the chain unhandled (must explicitly handle this case).
- **Hard to debug** — tracing which handler processed a request requires logging or debugging through the chain.
- **Runtime assembly complexity** — the client is responsible for building the chain correctly; wrong order causes bugs.
- **Can be slow** — each handler is invoked in sequence; long chains with many checks degrade performance.
- **Breaks single-pass processing** — in pure CoR, once a handler processes the request, subsequent handlers are skipped, which can be unexpected.
- **Difficult to visualize** — the flow is not immediately obvious from reading code; requires understanding chain assembly.
- **Potential for infinite loops** — if handlers are misconfigured and create cycles.

---

## 12. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Flexibility to reconfigure chains | Predictability of request handling |
| Decoupling between sender/receiver | Guaranteed request processing |
| Clean, single-responsibility handlers | Visibility into which handler fires |
| Easy extension via new handlers | Performance (linear chain traversal) |
| Testable handlers in isolation | Simple code structure (adds abstraction) |

---

## 13. Common Pitfalls

1. **Forgetting to call the next handler** — a concrete handler that doesn't call `super.handle()` silently breaks the chain. Always be deliberate about whether to continue the chain.

2. **Wrong chain order** — authentication must come before authorization. If you assemble the chain incorrectly, security breaks silently.

3. **Mutable request objects** — if handlers mutate the request object, later handlers see modified state. Be explicit about whether modification is intentional.

4. **No fallback/default handler** — chains that exhaust without processing a request return nothing. Always add a catch-all handler at the end.

5. **Leaking chain assembly into business logic** — chain construction should be in a factory or configuration class, not scattered across the codebase.

6. **Overusing CoR for simple cases** — using CoR for a two-handler scenario adds complexity with no benefit.

7. **Circular chain** — if Handler A's next is Handler B and B's next is A, you get an infinite loop. Guard against this.

8. **Thread safety** — if handlers are stateful and shared across threads, ensure proper synchronization.

---

## 14. Real-World Usage

### Production Anchor: Spring Security FilterChainProxy at 50k req/sec

The canonical Java Chain of Responsibility in production is Spring Security's `FilterChainProxy`, which threads every HTTP request through 15+ filters in a strictly-ordered pipeline. A typical chain:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    REQ([HTTP Request]) --> SGA

    subgraph SGA["Context and Headers (1-4)"]
        direction LR
        F1("1 WebAsyncManager<br/>Integration") --> F2("2 SecurityContext<br/>HolderFilter")
        F2 --> F3("3 HeaderWriter<br/>(X-Frame, HSTS)")
        F3 --> F4("4 CorsFilter")
    end

    subgraph SGB["CSRF / Logout (5-6)"]
        direction LR
        F5("5 CsrfFilter") --> F6("6 LogoutFilter")
    end

    subgraph SGC["Authentication (7-9)"]
        direction LR
        F7("7 UsernamePassword<br/>(form login)") --> F8("8 BearerToken<br/>Authentication (JWT)")
        F8 --> F9("9 BasicAuthentication")
    end

    subgraph SGD["Post-Auth Context (10-13)"]
        direction LR
        F10("10 RequestCache<br/>Aware") --> F11("11 SecurityContext<br/>HolderAwareRequest")
        F11 --> F12("12 Anonymous<br/>Authentication")
        F12 --> F13("13 Session<br/>Management")
    end

    subgraph SGE["Authorization Decision (14-15)"]
        direction LR
        F14("14 ExceptionTranslation<br/>(AccessDenied to 403)") --> F15("15 AuthorizationFilter<br/>final authz decision")
    end

    SGA --> SGB
    SGB --> SGC
    SGC --> SGD
    SGD --> SGE
    SGE --> CTRL(["@Controller method"])

    class REQ,CTRL io
    class F1,F2,F3,F4 base
    class F5,F6 req
    class F7,F8,F9 mathOp
    class F10,F11,F12,F13 train
    class F14 lossN
    class F15 base
```

*Every filter only knows about forwarding to the next link (or short-circuiting by writing a response directly) — the strict order from 1 to 15 shown here is a security invariant, not an implementation detail (see the reordering anti-pattern below).*

Illustrative numbers for a 50k req/sec, 16-vCPU JVM cluster (order-of-magnitude, not a published benchmark):
- Full 15-filter traversal overhead: **< 2 ms p99** (most filters are no-ops on cache hit).
- Short-circuit on auth failure at filter 8: returns in **~0.4 ms** without traversing filters 9–15.
- Memory: filter chain is a singleton list; per-request state lives in `SecurityContextHolder` (ThreadLocal).
- Filter order is a security invariant, not an implementation detail: a misordered chain can authorize
  before authenticating, or log request bodies before auth has rejected them.

### Production-grade handler base + chain

```java
public abstract class Handler<C extends Context> {
    private Handler<C> next;
    public final Handler<C> setNext(Handler<C> n) { this.next = n; return n; }

    public final void handle(C ctx) {
        if (canHandle(ctx)) doHandle(ctx);
        if (ctx.isTerminated()) return;             // short-circuit
        if (next != null) next.handle(ctx);
        else terminateWithDefault(ctx);             // every chain has a terminal
    }
    protected abstract boolean canHandle(C ctx);
    protected abstract void doHandle(C ctx);
    protected void terminateWithDefault(C ctx) {
        ctx.respond(404, "no handler matched");
    }
}
```

```java
public final class RateLimitHandler extends Handler<HttpContext> {
    private final TokenBucket bucket;               // 10k tokens, 1k refill/sec
    @Override protected boolean canHandle(HttpContext c) { return true; }
    @Override protected void doHandle(HttpContext c) {
        if (!bucket.tryAcquire(c.clientId())) {
            // CRITICAL: runs BEFORE auth, so failed logins and token floods are counted too
            c.respond(429, Map.of("Retry-After", "1"));
            c.terminate();
        }
    }
}

public final class AuthHandler extends Handler<HttpContext> {
    private final JwtVerifier jwt;
    public AuthHandler(JwtVerifier jwt) { this.jwt = jwt; }
    @Override protected boolean canHandle(HttpContext c) { return true; }  // no header must get 401 too
    @Override protected void doHandle(HttpContext c) {
        String token = c.header("Authorization");
        Principal p = token == null ? null : jwt.verify(token);
        if (p == null) { c.respond(401); c.terminate(); return; }
        c.setPrincipal(p);
    }
}
```

### Famous Java/Spring usages
- `jakarta.servlet.FilterChain` — Jakarta EE servlet filter chain (`doFilter()` continues, no call terminates).
- `org.springframework.security.web.FilterChainProxy` — Spring Security's strictly-ordered 15+ filter pipeline.
- `org.springframework.web.servlet.HandlerInterceptor` chain — `preHandle/postHandle/afterCompletion` around MVC handlers.
- `org.springframework.web.filter.OncePerRequestFilter` — base for per-request filters.
- `io.netty.channel.ChannelPipeline` — inbound/outbound `ChannelHandler` chain.
- `okhttp3.Interceptor.Chain` — `chain.proceed(request)` continues; returning a `Response` short-circuits.
- `java.util.logging.Logger` parent chain — log records bubble up to parent loggers.
- Common stacks: `LoggingHandler -> RateLimitHandler -> AuthHandler -> BusinessHandler`.

### Anti-pattern 1: Chain with no terminal handler

```java
// BROKEN: a naive base handler with no terminal branch. When `next` is null the
// call just returns without writing a response; the client hangs until timeout.
public void handle(C ctx) {
    if (canHandle(ctx)) { doHandle(ctx); return; }
    if (next != null) next.handle(ctx);             // null next -> silent no-op
}

auth.setNext(authz).setNext(business);              // no fallback after business
auth.handle(ctx);                                   // if nothing matches, no response is written
```

```java
// FIX: give the base handle() an else-branch (terminateWithDefault, as in the
// production-grade Handler above) AND terminate the chain with a catch-all handler.
// setNext() returns the handler it was GIVEN, so the fluent expression evaluates to
// the TAIL of the chain -- keep the head in its own variable.
Handler<HttpContext> head = auth;
auth.setNext(authz).setNext(business).setNext(new NotFoundHandler());
head.handle(ctx);

public final class NotFoundHandler extends Handler<HttpContext> {
    @Override protected boolean canHandle(HttpContext c) { return true; }
    @Override protected void doHandle(HttpContext c) { c.respond(404); c.terminate(); }
}
```

### Anti-pattern 2: instanceof checks inside handlers

```java
// BROKEN: the *caller* is choosing the handler by type-checking.
// Adds coupling; every new request subtype edits every handler.
public void doHandle(Request r) {
    if (r instanceof SpecialRequest sr) { handleSpecial(sr); }
    else if (r instanceof OtherRequest or) { handleOther(or); }
    else if (next != null) next.handle(r);
}
```

```java
// FIX: each handler owns its own canHandle(); polymorphism, not instanceof ladders.
public abstract class Handler<C> {
    protected abstract boolean canHandle(C ctx);    // handler decides for itself
    protected abstract void doHandle(C ctx);
}
public final class SpecialHandler extends Handler<Request> {
    @Override protected boolean canHandle(Request r) { return r instanceof SpecialRequest; }
    @Override protected void doHandle(Request r) { /* ... */ }
}
```

### Anti-pattern 3: Re-ordering filters without understanding invariants

```java
// BROKEN: someone "optimised" by moving rate-limit AFTER auth so that
// only authenticated users count toward the quota. Now a request with a bad
// password or token gets its 401 from auth and never reaches the limiter, so a
// credential-stuffing run is unlimited and pays for a JWT or bcrypt check per try.
auth.setNext(rateLimit).setNext(business);
Handler<HttpContext> chain = auth;                  // head of the chain
```

<!-- clip bad-login-never-reaches-the-limiter -->

```java
// FIX: document ordering invariants and assert them in unit tests.
// Rate-limit MUST precede auth so failed auth attempts count toward the quota.
// NOTE: setNext() returns its ARGUMENT, so the fluent expression evaluates to the
// TAIL. Build the order list explicitly rather than assigning the expression.
List<Handler<HttpContext>> order = List.of(rateLimit, auth, business);
order.get(0).setNext(order.get(1)).setNext(order.get(2));

@Test void rateLimitMustPrecedeAuth() {
    assertTrue(order.indexOf(rateLimit) < order.indexOf(auth),
        "rate limiter must run before auth so failed logins are limited too");
}
```

### Migration story

**Move TO Chain of Responsibility when**: you have 4+ cross-cutting concerns layered around request/message processing (logging, auth, rate-limit, validation, business); you want to add/remove concerns without recompiling business handlers; concerns are independently testable. We migrated a custom dispatcher to a chain after the dispatcher's `if/else` ladder hit 14 branches and engineers kept forgetting to add new ones.

**Move AWAY FROM Chain when**: the chain has only 2 nodes (just inline); ordering invariants are non-local and hard to test; the chain is being abused as a workflow engine (use a state machine or a saga instead). Once a chain exceeds ~20 nodes, debugging becomes a stack-walk nightmare — split into named sub-chains or move to a pipeline DAG.

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Chain of Responsibility vs Command](../../pattern_comparisons/ChainOfResponsibility_vs_Command.md).

| Pattern | Key Difference |
|---------|---------------|
| **Decorator** | Also chains objects, but Decorator always calls the next (wrapping behavior), whereas CoR may stop the chain. Decorator focuses on adding behavior, CoR on routing/processing. |
| **Command** | Command encapsulates a request as an object. CoR routes that request through handlers. They are complementary. |
| **Strategy** | Strategy selects one algorithm. CoR may involve multiple handlers, and the selection is dynamic as the request traverses the chain. |
| **Observer** | All observers are notified. CoR stops when a handler processes the request (in pure CoR). |
| **Mediator** | Mediator centralizes communication between objects. CoR distributes responsibility along a linear sequence. |

---

## 16. Interview Questions with Answers

### Common interview questions

**Q: What is the Chain of Responsibility pattern?**
**Short:** Chain of Responsibility passes a request along a chain of handlers, decoupling the sender from any specific receiver.
A: It's a behavioral pattern where a request is passed along a chain of handlers. Each handler decides to process it or pass it to the next. It decouples the sender from receivers.

**Q: How does it differ from a simple if-else chain?**
**Short:** CoR externalizes decision logic into separate handler objects instead of a hard-coded if-else chain.
A: CoR externalizes the decision logic into separate handler objects, enabling runtime reconfiguration, independent testability, and adherence to OCP. A hard-coded if-else cannot be reordered or extended without modification.

**Q: Where have you seen this in production?**
**Short:** Servlet FilterChain, Spring Security, OkHttp interceptors, Netty ChannelPipeline, and Express middleware all use it.
A: Servlet FilterChain, Spring Security, OkHttp interceptors, Netty ChannelPipeline, Express middleware.

**Q: What's the risk of using CoR?**
**Short:** The main risk is a request falling off the end of the chain unhandled without a default handler.
A: No guarantee a request is handled. Must add a default handler. Chain order must be carefully managed. Debugging traversal is harder than direct dispatch.

**Q: Can multiple handlers process the same request?**
**Short:** Yes in impure CoR every handler runs, while pure CoR stops at the first handler that can process the request.
A: Yes — in "impure" CoR (e.g., servlet filters), all handlers execute and each calls the next. In "pure" CoR, the first handler that can process the request stops the chain.

**Q: How is Chain of Responsibility different from Decorator? They both wrap objects in a chain.**
**Short:** CoR routes and may stop at the first matching handler, while every Decorator in the stack always runs.
A: CoR's intent is routing — each handler decides whether to process the request and may stop the chain, so not every node necessarily runs. Decorator's intent is cumulative behavior augmentation — every decorator in the stack always delegates to the wrapped object, so all of them run on every call. If you removed a node from the middle of a CoR chain, behavior for some requests would simply not execute at all; removing a Decorator just removes one layer of added behavior while the wrapped call still happens. In practice: a validation chain that short-circuits on the first failing validator is CoR; `BufferedInputStream` wrapping a `FileInputStream` (both always read) is Decorator.

**Q: Is a servlet `FilterChain` or Express.js middleware "really" Chain of Responsibility?**
**Short:** Yes, but as the impure variant, since every filter runs and none knows about the others' identities or order.
A: Yes, but it's the impure variant — every middleware/filter runs (unless one explicitly short-circuits), so it behaves more like a pipeline than "first handler wins." The key CoR property that's preserved is that each filter only knows about calling `chain.doFilter()` (the next link), not about the other filters' identities or the full pipeline order. This is why Spring's `HandlerInterceptor` and `OncePerRequestFilter` are described as CoR even though, in normal operation, all of them execute — the pattern is about decoupled sequential delegation, not exclusivity. See also `../../structural/proxy/` for how interceptor-style wrapping relates to Proxy/Decorator at the AOP layer.

**Q: What happens if no handler in the chain can process the request?**
**Short:** Without a terminal handler the request silently falls off the chain, producing a hang or an empty response.
A: Without a terminal handler, the request silently falls off the end of the chain and nothing responds — a classic CoR bug that manifests as a hung client connection or a default 200 with an empty body. The fix is to always terminate the chain with a catch-all/default handler (e.g., a `NotFoundHandler` that responds 404, or a default discount handler that returns "no discount applies"). This must be a deliberate design decision, not an afterthought — code review should treat "what does this chain do when nothing matches" as a required question for every CoR chain.

**Q: How do you decide the order of handlers in a chain — hardcoded vs. configurable?**
**Short:** Hardcode order for small stable chains; use priority-based configurable ordering for chains that grow via plugins.
A: For small, stable chains (3-5 handlers with well-understood dependencies, like auth before authz), hardcoding the order in a factory method is simplest and makes the invariant visible in one place. For chains that grow over time or are extended by plugins (logging interceptors, feature-flag-gated validators), use a priority-based or config-driven ordering — each handler declares an `order` value (similar to Spring's `@Order` / `Ordered` interface) and the chain is assembled by sorting. The tradeoff is debuggability: hardcoded chains are easy to trace by reading one factory method, while priority-based chains require inspecting each handler's declared priority to understand the effective order, so document the ordering contract explicitly either way.

**Q: How does Chain of Responsibility relate to the Single Responsibility Principle, and what's the performance cost of long chains?**
**Short:** CoR applies SRP to request processing, at the cost of every request traversing up to N handler hops.
A: CoR is essentially SRP applied to request processing — each handler owns exactly one concern (auth, rate-limiting, validation), so adding or changing a concern means touching exactly one class instead of a monolithic conditional. The cost is that every request traverses up to N handlers even if only one of them actually does meaningful work, and each hop is a virtual method call plus whatever bookkeeping the handler does (logging, metric increments). For latency-sensitive chains, order handlers so the cheapest/most-likely-to-short-circuit checks (rate limiting, cache hits) run first, and keep chains under roughly 10-15 handlers — beyond that, traversal overhead and debugging cost both grow, and it's often a sign the chain is being used as a workflow engine rather than a request pipeline.

**Q: Does a Chain of Responsibility built from recursive handler calls risk a StackOverflowError?**
**Short:** Yes, each hop is a live stack frame, so a very deep or accidentally cyclic chain overflows the thread stack.
A: Yes, whenever the chain is expressed as "handler calls next handler" rather than as a loop. In the wrapping form the frames stay live until the innermost handler returns, which is exactly why a stack trace thrown inside a servlet shows one `ApplicationFilterChain.internalDoFilter` frame per filter. With a default thread stack around 512 KB to 1 MB (`-Xss`), a few dozen handlers cost nothing; the real killer is a cycle introduced when the chain is assembled from configuration and someone points a handler's `next` at a handler already upstream, which recurses until the stack dies. The iterative form — a `List<Handler>` plus an index, which is how most modern middleware runners work — has flat stacks and gives far more readable traces. Prefer the iterative form for chains built dynamically, and validate for cycles at assembly time rather than at request time.

**Q: If a handler throws midway through the chain, does the rest of the chain still run?**
**Short:** No, the exception unwinds every handler, so post-processing after the downstream call runs only if it sits in a finally block.
A: No — the exception propagates straight up through every caller and skips all remaining work, both downstream handlers and the post-processing code of every upstream one. In a wrapping chain the code before `chain.doFilter(request, response)` is the pre-phase and the code after it is the post-phase, and the post-phase is ordinary sequential code with no special protection. This produces two classic production bugs: a latency-metrics filter that times `doFilter` loses every failed request from its histogram — precisely the requests worth measuring — and an MDC or SLF4J context filter that clears the thread-local after `doFilter` leaks that context into the next request served by the same pooled thread. Put every post-phase action in a `finally`, and decide explicitly per handler whether it swallows, translates, or rethrows.

**Q: Is it safe to share one handler instance across concurrent requests?**
**Short:** Only if the handler is stateless; a singleton handler that keeps per-request data in a field corrupts data under load.
A: Only if the handler holds no mutable per-request state. Servlet `Filter`s, Spring Security filters, and OkHttp `Interceptor`s are all effectively singletons — one instance serves every concurrent request — so an instance field is shared memory. The failure mode is subtle: a field assigned in the pre-phase and read in the post-phase gets overwritten by another request in between, so the handler logs or bills the wrong user, and it only shows up under concurrency. Keep per-request state in the request object itself (`ServletRequest.setAttribute`) or in a local variable whose scope spans the downstream call, and if you must use a `ThreadLocal`, clear it in a `finally`. Fields set once at construction, such as configuration or collaborators, are fine and expected.

**Q: What changes when the chain is asynchronous rather than blocking?**
**Short:** Each hop returns a future instead of a value, so short-circuiting means completing that future early rather than simply returning.
A: The handler signature becomes something like `CompletionStage<Response> handle(Request req, Chain next)` and each hop composes with `thenCompose` instead of calling down and waiting. Two things that worked in the blocking chain stop working: `try/finally` no longer sees downstream failures, because the method returns before the work completes, so post-processing must move into `whenComplete` or `handle` on the returned stage; and `ThreadLocal` context evaporates across the async boundary, because the continuation may run on a different pool thread, so context must be passed explicitly or carried by a context-propagating executor. Netty's `ChannelPipeline` avoids the composition problem entirely by making handlers void and pushing events forward with `ctx.fireChannelRead`, with the response written back down the pipeline rather than returned. Pick one shape for the whole chain — a single blocking handler in an async chain reintroduces thread blocking exactly where you were trying to remove it.

**Q: How is Chain of Responsibility different from Observer, given both hand one request to many objects?**
**Short:** Observer notifies every listener unconditionally with no ordering or veto, while a chain is ordered and any handler can stop it.
A: Observer broadcasts a fact — order among listeners is unspecified, no listener can prevent delivery to the others, and the publisher ignores what they return. Chain of Responsibility delegates a responsibility — order is explicit and load-bearing, a handler may consume the request, mutate it for those downstream, or reject it outright, and the caller does care about the outcome. The diagnostic question is whether you would be upset if one participant did not run, or whether participant two depends on what participant one did: either "yes" means you have a chain, not an observer set. Real systems use both for different jobs — Spring's `ApplicationEventPublisher` is Observer, while its `SecurityFilterChain` is Chain of Responsibility — so name the one you mean rather than saying "the request is passed around".

---

### Follow-up traps
- Be ready to draw the UML and explain the setNext() fluent chaining idiom.
- Know the difference between `doFilter` (continues chain) vs. not calling it (stops chain) in servlet context.

---

## Cross-Perspective: HLD Connections

**HLD View — Where Chain of Responsibility Appears in Distributed Systems**

- **HTTP middleware pipeline** — The server-side request pipeline (rate limit → auth → input validation → business logic → response serialization) is Chain of Responsibility. Each middleware decides to process or reject with an error code, or pass to the next handler.
- **WAF / DDoS processing** — Network traffic passes through a chain of filters: IP allowlist → geo-blocking → bot detection → rate limiting → request inspection → forward to origin. Each filter processes or drops; surviving requests reach the origin.
- **Exception handling in distributed systems** — Retry → circuit breaker → fallback → dead-letter queue is a chain: each handler attempts to recover from failure; if it can't, it passes to the next recovery mechanism.
- **IAM authorization** — AWS IAM evaluates policy statements as a chain: explicit Deny → SCPs → resource policies → identity policies → session policies. Each layer gets a chance to deny or allow before the final decision.

**Worked in an LLD problem:** [URL Shortener](../../system_design_problems/UrlShortener.md) validates each long URL with a list of rules (length, scheme, no self-redirect, blocklist) where every handler runs and any one can reject, with the cheap checks first.

---

## 17. Best Practices

1. **Use a fluent `setNext()` that returns the handler** — enables readable chain assembly: `rateLimit.setNext(auth).setNext(validate)`.
2. **Provide an AbstractHandler base class** — eliminates boilerplate chain-linking from every concrete handler.
3. **Always add a default/fallback handler** — handles unprocessed requests with a sensible default (e.g., 404 response, exception).
4. **Keep handlers stateless when possible** — stateless handlers are thread-safe and easier to test.
5. **Separate chain construction from handler logic** — use a factory or builder to assemble chains.
6. **Log at chain boundaries** — log when a handler receives and when it passes a request to simplify debugging.
7. **Document the expected chain order** — the chain order is a critical invariant; document it clearly.
8. **Favor composition over inheritance** — prefer interface-based handlers over deep class hierarchies.
9. **Use immutable request objects** — prevents accidental state corruption as the request traverses handlers.
10. **Test each handler in isolation** with a mock "next" handler to verify both the handle-and-stop and pass-through behaviors.

---

## 18. Technologies and Tools

You almost never write the chain infrastructure yourself in a Java service — every layer already ships one. The work is choosing which chain to hook into and pinning the order.

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| `jakarta.servlet.Filter` + `FilterChain` (Jakarta EE 11 / Servlet 6.1) | The canonical CoR in Java web apps: each filter may handle, transform, or call `chain.doFilter()` | Cross-cutting concerns on every HTTP request — correlation IDs, compression, CORS |
| Spring Security `SecurityFilterChain` | An ordered, container-managed filter chain with a declarative lambda DSL and per-path `securityMatcher` | Authentication and authorization; multiple chains for API vs UI paths |
| Spring MVC `HandlerInterceptor` | `preHandle` / `postHandle` / `afterCompletion` hooks that run inside the DispatcherServlet, after handler mapping | Concerns that need the resolved handler (method-level annotations, per-controller metrics) |
| Netty `ChannelPipeline` + `ChannelHandler` | A doubly-linked, dynamically reconfigurable inbound/outbound handler chain per connection | Custom protocol servers where decode, framing, and business handling are separate stages |
| OkHttp `Interceptor` | Two chains — application interceptors (once per call) and network interceptors (once per redirect/retry) | Outbound HTTP: auth headers, retry, request/response logging |
| gRPC `ServerInterceptor` / `ClientInterceptor` | Chain around every RPC, with access to metadata and the call lifecycle | Deadline propagation, tracing, auth on gRPC services |
| Spring Cloud Gateway `GlobalFilter` / `GatewayFilter` | Reactive filter chain with explicit `Ordered` values and a pre/post split around the proxied call | API-gateway concerns: rate limiting, header rewriting, circuit breaking |
| Logback `Filter` / `TurboFilter` | An accept/deny/neutral chain evaluated before an event is written | Suppressing noisy log events without changing logger levels |

The one rule that matters across all of them: **make the order explicit and test it**. Spring Security orders its filters internally, but any filter you add via `addFilterBefore` / `addFilterAfter` or an `@Order`-annotated `GlobalFilter` is ordered by you, and an authentication filter placed after `AuthorizationFilter` never gets a say: the request is judged as anonymous, so valid users get 401s, and any rule that permits anonymous access lets the request through with no identity.
