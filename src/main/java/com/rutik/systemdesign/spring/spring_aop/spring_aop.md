# Spring AOP

## Deep Dive Files

| File | Topic | Q&As |
|------|-------|------|
| [pointcut_designators.md](pointcut_designators.md) | All ten designators — static vs dynamic matching, `args`/`@args`/`target`/`@target`/`this` binding, Spring-only `bean()`, and why unqualified type names silently match nothing | 20 |

---

## 1. Concept Overview

Aspect-Oriented Programming (AOP) is a programming paradigm that separates cross-cutting concerns — logging, security, transactions, metrics, retries — from business logic. Spring AOP implements this by wrapping beans in proxies that intercept method calls and execute advice code before, after, or around the target method.

Spring AOP is proxy-based (runtime weaving), which means it only works on Spring-managed beans and only intercepts method executions. It is not full AspectJ, which supports field access, constructor execution, and compile-time/load-time weaving.

---

## 2. Intuition

Think of AOP like airport security checks. Every passenger (method call) entering the terminal (bean) must pass through security (advice). The security process is written once and applied to all passengers without modifying the passenger's itinerary (business logic). When security rules change, only the checkpoint changes — no itinerary is modified.

**One-line analogy:** AOP lets you bolt behavior onto any method call without touching the method's source code.

**Why it matters:** `@Transactional`, `@Cacheable`, `@Async`, `@Retryable`, Spring Security's `@PreAuthorize`, and distributed tracing (Micrometer) are all implemented as AOP advice. Understanding AOP explains all their behaviors and limitations.

**Key insight:** Spring AOP joins points are limited to method executions on Spring beans. Any limitation (self-invocation, private methods, final methods) comes directly from the proxy-based implementation.

---

## 3. Core Principles

1. **Aspect:** A module encapsulating a cross-cutting concern (e.g., logging, timing).
2. **Join Point:** A point in program execution — in Spring AOP, always a method execution.
3. **Pointcut:** An expression selecting which join points an advice applies to.
4. **Advice:** The action taken at a join point (before, after, around).
5. **Weaving:** Applying aspects to create an advised object. Spring AOP uses runtime proxy weaving.
6. **Target Object:** The original bean being proxied.
7. **Proxy:** The object created by Spring that wraps the target and applies advice.

---

## 4. Types / Architectures / Strategies

### Advice Types

| Advice | Annotation | When It Runs |
|--------|------------|--------------|
| Before | `@Before` | Before the method executes; cannot stop execution (throw exception to abort) |
| After Returning | `@AfterReturning` | After method returns normally; has access to return value |
| After Throwing | `@AfterThrowing` | After method throws exception; has access to exception |
| After (finally) | `@After` | After method, regardless of outcome (like finally block) |
| Around | `@Around` | Wraps method; has full control over execution, return value, and exceptions |

### Pointcut Expression Types

| Designator | Matches |
|------------|---------|
| `execution(...)` | Method execution (most common) |
| `within(...)` | All methods within a type or package |
| `@annotation(...)` | Methods annotated with a specific annotation |
| `args(...)` | Methods with specific argument types |
| `@args(...)` | Methods where arguments are annotated |
| `bean(...)` | Bean with a specific name |
| `target(...)` | Target object is an instance of a type |
| `@target(...)` | Target class is annotated |
| `@within(...)` | Methods in a class annotated with a specific annotation |

-> Deep dive: [pointcut_designators.md](pointcut_designators.md) — this table names nine designators (plus Spring's `bean`), but only `execution`, `within`, `@within` and `@annotation` are developed below. The sub-file covers the other five, the static-vs-dynamic matching split that decides what each one costs per call, argument and annotation binding, and the `this()` vs `target()` proxy-type trap.

### Spring AOP vs AspectJ

| Aspect | Spring AOP | AspectJ |
|--------|------------|---------|
| Join points | Method execution only | Method, field, constructor, static initializer |
| Weaving | Runtime (proxy) | Compile-time (ajc), post-compile, load-time |
| Spring bean requirement | Yes (only Spring beans) | No (any Java object) |
| Performance | Proxy overhead per call | Near-zero after weaving |
| Private method interception | No | Yes (compile/load-time) |
| Field access interception | No | Yes |
| Setup complexity | Zero (built into Spring) | Requires AspectJ compiler or LTW agent |

---

## 5. Architecture Diagrams

**AOP Proxy Advice Chain**

```mermaid
sequenceDiagram
    participant Caller
    participant Proxy as AOP Proxy (CGLIB or JDK)
    participant Target as target.method()

    Caller->>Proxy: invoke method
    activate Proxy
    Note over Proxy: @Around advice start
    Proxy->>Proxy: @Before advice
    Proxy->>Target: target.method() (real bean method)
    Target-->>Proxy: return value or exception
    Proxy->>Proxy: @AfterReturning / @AfterThrowing
    Proxy->>Proxy: @After (finally)
    Note over Proxy: @Around advice end (return / rethrow)
    Proxy-->>Caller: result
    deactivate Proxy
```

Every advice type nests inside the single `@Around` wrapper around the real method call — this is why `@Around` alone can subsume `@Before`/`@AfterReturning`/`@AfterThrowing`/`@After`, and why forgetting to call `proceed()` inside it skips the target method entirely.

```
Pointcut Expression: execution() Breakdown
==========================================

  execution(modifiers? return-type declaring-type? method-name(params) throws?)

  execution(* com.example.service.*.*(..))
             |  |                    | |
             |  package              | any params
             |                       |
             any return type        any method name
             (including void)

  execution(public * com.example..UserService+.find*(Long, ..))
                     |                          |      |
                     any return type          find*   first param Long, rest any
                     .. = any subpackage      includes subclasses (+)

  @annotation(org.springframework.transaction.annotation.Transactional)
  -> matches any method annotated with @Transactional
```

---

## 6. How It Works — Detailed Mechanics

### Basic Aspect Definition

```java
@Aspect
@Component  // Must be a Spring-managed bean
public class ExecutionTimeAspect {

    // Pointcut declaration — reusable, named
    @Pointcut("execution(* com.example.service..*(..))")
    public void serviceLayer() {}  // empty method body, name used in advice

    @Pointcut("@annotation(com.example.annotation.Timed)")
    public void timedAnnotation() {}

    // Combine pointcuts
    @Pointcut("serviceLayer() || timedAnnotation()")
    public void monitoredMethods() {}

    // @Before advice
    @Before("serviceLayer()")
    public void logBefore(JoinPoint jp) {
        System.out.println("Calling: " + jp.getSignature().getName());
        System.out.println("Args: " + Arrays.toString(jp.getArgs()));
        System.out.println("Target: " + jp.getTarget().getClass().getSimpleName());
    }

    // @AfterReturning — access return value
    @AfterReturning(pointcut = "serviceLayer()", returning = "result")
    public void logAfterReturning(JoinPoint jp, Object result) {
        System.out.println("Returned: " + result);
    }

    // @AfterThrowing — access thrown exception
    @AfterThrowing(pointcut = "serviceLayer()", throwing = "ex")
    public void logException(JoinPoint jp, Exception ex) {
        System.out.println("Exception in " + jp.getSignature() + ": " + ex.getMessage());
    }

    // @Around — full control
    @Around("monitoredMethods()")
    public Object measureExecutionTime(ProceedingJoinPoint pjp) throws Throwable {
        long start = System.currentTimeMillis();
        try {
            Object result = pjp.proceed();  // call the real method
            long elapsed = System.currentTimeMillis() - start;
            System.out.println(pjp.getSignature() + " took " + elapsed + "ms");
            return result;
        } catch (Throwable ex) {
            long elapsed = System.currentTimeMillis() - start;
            System.out.println(pjp.getSignature() + " failed after " + elapsed + "ms");
            throw ex;  // re-throw — don't swallow exceptions in @Around
        }
    }
}
```

### @Around with Modified Return Value

```java
@Aspect
@Component
public class RetryAspect {

    @Around("@annotation(retryable)")
    public Object retry(ProceedingJoinPoint pjp, Retryable retryable) throws Throwable {
        int maxAttempts = retryable.maxAttempts();  // annotation attribute
        long delay = retryable.delayMs();
        Exception lastException = null;

        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                return pjp.proceed();  // success: return result immediately
            } catch (Exception e) {
                lastException = e;
                if (attempt < maxAttempts) {
                    System.out.println("Attempt " + attempt + " failed, retrying...");
                    Thread.sleep(delay * attempt);  // exponential backoff
                }
            }
        }
        throw lastException;  // all attempts failed
    }
}

// Custom annotation
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface Retryable {
    int maxAttempts() default 3;
    long delayMs() default 100;
}

// Usage
@Service
public class PaymentService {
    @Retryable(maxAttempts = 3, delayMs = 200)
    public PaymentResult charge(Payment payment) {
        return stripeClient.charge(payment);  // retried up to 3 times on failure
    }
}
```

### Advice Ordering with @Order

```java
// Multiple aspects applied to the same method — order matters
@Aspect
@Component
@Order(1)  // Runs first (outermost proxy layer)
public class SecurityAspect {
    @Before("serviceLayer()")
    public void checkPermissions(JoinPoint jp) {
        // runs first before method
    }
}

@Aspect
@Component
@Order(2)  // Runs second
public class TransactionAspect {
    @Around("serviceLayer()")
    public Object withTransaction(ProceedingJoinPoint pjp) throws Throwable {
        // begin transaction
        Object result = pjp.proceed();
        // commit transaction
        return result;
    }
}

@Aspect
@Component
@Order(3)  // Runs last (innermost before actual method call)
public class LoggingAspect {
    @Around("serviceLayer()")
    public Object log(ProceedingJoinPoint pjp) throws Throwable {
        System.out.println("Calling " + pjp.getSignature());
        return pjp.proceed();
    }
}

// Execution order for a method call:
// SecurityAspect.before -> TransactionAspect.begin -> LoggingAspect.log ->
//   target.method() ->
// LoggingAspect.return -> TransactionAspect.commit -> SecurityAspect.after
```

### Accessing Annotation Attributes in Advice

```java
@Aspect
@Component
public class AuditAspect {
    // Bind the annotation instance to a parameter
    @Around("@annotation(auditable)")
    public Object audit(ProceedingJoinPoint pjp, Auditable auditable) throws Throwable {
        String action = auditable.action();  // access annotation attribute directly
        String resource = auditable.resource();

        auditLog.record(action, resource, SecurityContextHolder.getContext());
        Object result = pjp.proceed();
        auditLog.recordSuccess(action);
        return result;
    }
}

@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface Auditable {
    String action();
    String resource() default "unknown";
}
```

### @EnableAspectJAutoProxy

```java
// Required to enable Spring AOP processing
@Configuration
@EnableAspectJAutoProxy  // registers AnnotationAwareAspectJAutoProxyCreator
public class AopConfig { }

// With proxyTargetClass (CGLIB for all)
@EnableAspectJAutoProxy(proxyTargetClass = true)

// Spring Boot auto-configures this via AopAutoConfiguration when:
// - spring-aop is on classpath
// - spring.aop.auto=true (default)
// spring.aop.proxy-target-class=true (default in Boot)
```

---

## 7. Real-World Examples

**Distributed tracing:** A single `@Around` aspect injects trace IDs into MDC and propagates them to HTTP headers, applied to all service and controller methods via `execution(* com.example..*(..))`. All log statements automatically include the trace ID without any code change in business logic.

**@Transactional is AOP:** Spring's `@Transactional` is implemented as an `@Around` advice by `TransactionInterceptor`. Understanding this explains why it doesn't work on private methods, self-invocations, or non-Spring-managed objects.

**Metrics collection:** A `@Around("serviceLayer()")` advice wraps every service method with a Micrometer `Timer`, recording method name, outcome (success/exception), and duration. One aspect, applied to 200 service methods, with zero code changes to business logic.

**Spring Framework 7 `@Retryable`:** the core `@Retryable` (`org.springframework.resilience.annotation`, switched on with `@EnableResilientMethods`) is applied through a proxy that retries annotated methods on specific exceptions. Internally it follows the same shape as the custom `RetryAspect` shown above, so it shares the same self-invocation limit.

---

## 8. Tradeoffs

| Aspect | Benefit | Drawback |
|--------|---------|----------|
| Centralization | Cross-cutting logic in one place | Can be hard to trace execution flow |
| Separation of concerns | Business logic is clean | Debugging requires understanding proxy chain |
| Declarative | `@Transactional` vs manual transaction code | Magic behavior; silent failures (private methods) |
| Runtime weaving | Zero build step | Proxy overhead per call; limited to Spring beans |
| Pointcut expressions | Powerful pattern matching | Can match unintended methods if too broad |

---

## 9. When to Use / When NOT to Use

**Use Spring AOP for:**
- Logging, metrics, auditing applied uniformly across layers
- Transaction management (`@Transactional`)
- Caching (`@Cacheable`)
- Retry logic (`@Retryable`)
- Security checks (`@PreAuthorize`)
- Rate limiting annotations

**Do NOT use Spring AOP for:**
- Logic that must apply to non-Spring objects
- Field access interception (use AspectJ compile-time weaving)
- Constructor interception
- Private or final method interception
- Very hot paths where proxy overhead is measurable (tight inner loops called billions of times)

---

## 10. Common Pitfalls

### Pitfall 1: Broad Pointcut Matching Infrastructure Beans

```java
// BROKEN: matches everything including Spring infrastructure beans
@Pointcut("execution(* com..*(..))")  // way too broad!
public void everything() {}

// This matches:
// - Your service beans (intended)
// - Spring BeanPostProcessors (causes recursive proxy creation)
// - Repository proxy beans (may cause issues)

// FIXED: be specific
@Pointcut("execution(* com.example.service..*(..))")
public void serviceLayer() {}

// Or use within() for a cleaner package-level scope
@Pointcut("within(com.example.service..*)")
public void withinService() {}
```

### Pitfall 2: @Around Not Calling proceed() — Method Silently Skipped

```java
// BROKEN: forgot to call pjp.proceed()
@Around("serviceLayer()")
public Object logAround(ProceedingJoinPoint pjp) throws Throwable {
    System.out.println("Before: " + pjp.getSignature());
    // BUG: forgot pjp.proceed() — method never executes!
    // Returns null for all methods
    return null;
}

// FIXED: always call proceed() and return its result
@Around("serviceLayer()")
public Object logAround(ProceedingJoinPoint pjp) throws Throwable {
    System.out.println("Before: " + pjp.getSignature());
    Object result = pjp.proceed();  // must call this!
    System.out.println("After: " + pjp.getSignature());
    return result;  // must return the result
}
```

### Pitfall 3: Swallowing Exceptions in @Around

```java
// BROKEN: swallowing exception — caller thinks method succeeded
@Around("serviceLayer()")
public Object safeExecute(ProceedingJoinPoint pjp) {
    try {
        return pjp.proceed();
    } catch (Throwable e) {
        log.error("Error in " + pjp.getSignature(), e);
        return null;  // BUG: @Transactional never sees the exception, doesn't rollback!
    }
}

// FIXED: re-throw after logging
@Around("serviceLayer()")
public Object safeExecute(ProceedingJoinPoint pjp) throws Throwable {
    try {
        return pjp.proceed();
    } catch (Throwable e) {
        log.error("Error in " + pjp.getSignature(), e);
        throw e;  // re-throw so callers and other advice (@Transactional) see it
    }
}
```

### Pitfall 4: Aspect Not Applied — Missing @EnableAspectJAutoProxy

```java
// BROKEN: @Aspect bean defined but AOP not enabled
@Configuration
// Missing: @EnableAspectJAutoProxy
public class AppConfig { }

@Aspect
@Component
public class LoggingAspect { ... }  // never invoked

// FIXED: enable AOP
@Configuration
@EnableAspectJAutoProxy
public class AppConfig { }
// OR: Spring Boot with spring-boot-starter-aspectj. AopAutoConfiguration turns on @Aspect
// support only when aspectjweaver is on the classpath; plain spring-aop gives no @Aspect proxies
```

---

## 11. Technologies & Tools

| Component | Role |
|-----------|------|
| `@EnableAspectJAutoProxy` | Enables Spring AOP / registers `AnnotationAwareAspectJAutoProxyCreator` |
| `@Aspect` | Marks a class as an aspect |
| `@Pointcut` | Declares a reusable pointcut expression |
| `ProceedingJoinPoint` | Passed to `@Around` advice; call `.proceed()` to invoke target |
| `JoinPoint` | Passed to non-Around advice; access target, args, signature |
| `AspectJExpressionPointcut` | Programmatic pointcut creation |
| `@Retryable` | Spring Framework 7 core retry (`org.springframework.resilience.annotation`), applied by a proxy |
| `spring-aspects` | AspectJ-based weaving for `@Configurable` and domain objects |
| `aspectjweaver` | AspectJ weaver: needed for `@Aspect` parsing in Spring AOP and for load-time weaving; Boot pulls it in with `spring-boot-starter-aspectj` |

---

## 12. Interview Questions with Answers

**Q: What is the difference between Spring AOP and AspectJ?**
**Short:** Spring AOP is proxy-based and limited to Spring beans; AspectJ weaves any object at compile or load time.

Spring AOP is proxy-based runtime weaving limited to method execution on Spring-managed beans. AspectJ is a full AOP framework supporting compile-time, post-compile, and load-time weaving, applicable to any Java object, including constructors, field access, and static initializers. Spring AOP is simpler (zero setup) but limited to Spring beans and public methods. AspectJ requires the AspectJ compiler or load-time weaving agent but can intercept anything. Most Spring applications use Spring AOP; AspectJ is reserved for cases requiring field interception or non-Spring object advice.

**Q: What are the five types of advice in Spring AOP?**
**Short:** Spring AOP offers Before, AfterReturning, AfterThrowing, After, and Around advice types.

`@Before` runs before the method (cannot prevent execution unless throwing an exception). `@AfterReturning` runs after normal return (can access return value). `@AfterThrowing` runs after an exception (can access the exception). `@After` runs always, like a finally block. `@Around` wraps the entire method, calling `pjp.proceed()` to invoke the target — most powerful and most error-prone. For most cases `@Around` is preferred because it handles both normal and exceptional flows in one place.

**Q: How do you write a pointcut expression for all public methods in a service package?**
**Short:** The execution pointcut designator with a package wildcard matches all public methods in that package tree.

`execution(public * com.example.service..*(..))` — matches: public methods (any return type, any method name) in any class within the `com.example.service` package and sub-packages, with any parameters. Alternatively, `within(com.example.service..*)` matches all method executions within those classes regardless of visibility (though Spring AOP only intercepts methods that can be overridden). `@annotation(com.example.Timed)` matches methods annotated with `@Timed` regardless of package.

**Q: What is a JoinPoint and what information can you access from it?**
**Short:** JoinPoint exposes the target, proxy, method arguments, and signature to non-Around advice.

`JoinPoint` is passed to non-`@Around` advice and provides: `getTarget()` (the target bean, not the proxy), `getThis()` (the proxy), `getArgs()` (method arguments as `Object[]`), `getSignature()` (method signature including name, declaring type, parameter types), `getKind()` (always "method-execution" in Spring AOP). For `@Around` advice, `ProceedingJoinPoint` extends `JoinPoint` with `proceed()` (invoke target with original args) and `proceed(Object[])` (invoke with modified args).

**Q: How does @Transactional use Spring AOP?**
**Short:** TransactionInterceptor is applied as Around advice through a proxy wrapped around @Transactional beans.

`@Transactional` is implemented by `TransactionInterceptor`, which is registered as an AOP `@Around` advice via `AnnotationTransactionAttributeSource`. When the container detects a `@Transactional` bean, `AnnotationAwareAspectJAutoProxyCreator` wraps it in a proxy. On each method call, `TransactionInterceptor.invoke()` checks the method's transaction attributes, starts/joins/suspends a transaction, calls `proceed()`, then commits or rolls back. This is why `@Transactional` on private methods is silently ignored — the proxy cannot intercept them.

**Q: What does the @Order / Ordered annotation control when multiple aspects match the same join point, and how do advice types nest?**
**Short:** Lower @Order values wrap aspects further outside, nesting them like stacked try-finally blocks.

`@Order` controls the *outer-to-inner* nesting of aspects: a lower order value wraps further outside, so its `@Around`/`@Before` runs first and its `@After`/`@AfterReturning` runs last (like nested try-finally blocks). Within a single aspect, the advice precedence is `@Around` (before `proceed`) → `@Before` → target method → `@AfterReturning`/`@AfterThrowing` → `@After`. Put `@Order(n)` on the aspect class, or implement `Ordered`. Without explicit ordering, the order of aspects is undefined and may differ across JVM runs, which causes subtle bugs — e.g. a transaction aspect and a caching aspect whose relative order changes whether the cache sees committed data. Spring's built-in interceptors follow the same rule: method security runs outside the transaction interceptor, which defaults to `Ordered.LOWEST_PRECEDENCE`, and application aspects fall where their order puts them. Use `Ordered.HIGHEST_PRECEDENCE` and `Ordered.LOWEST_PRECEDENCE` for clear semantics. Always order interacting aspects explicitly.

**Q: What is the difference between @Before and the "before" part of @Around?**
**Short:** @Before cannot block execution, but the pre-proceed code in @Around can skip or alter the call.

`@Before` runs before the method and cannot prevent execution (only throwing an exception aborts). The "before" part of `@Around` (code before `pjp.proceed()`) can prevent execution by not calling `proceed()`, by calling `proceed()` with modified arguments, or by returning a short-circuit value. `@Around` has full control: it can modify arguments, modify the return value, catch exceptions and return a fallback, or retry the call. Use `@Before` for simple pre-invocation logic; use `@Around` when you need control over execution.

**Q: Can a pointcut match beans in other Spring contexts (parent/child)?**
**Short:** Spring AOP proxies only apply within the single ApplicationContext that created them.

Spring AOP only operates within a single `ApplicationContext`. A `BeanPostProcessor` in the child context (servlet context) creates proxies for beans in the child context. Beans in the parent context (root context) are proxied by post-processors in the parent context. An aspect declared in the child context does NOT apply to parent context beans. This is why aspects for service beans should be defined in the root context, while aspects for MVC components are in the servlet context.

**Q: What happens if @Around advice does not call proceed()?**
**Short:** Skipping proceed() silently prevents the target method from ever executing.

The target method is never invoked. The advice return value (or null if no return statement) is returned to the caller. No exception from the method propagates. This silently breaks the application — all methods matching the pointcut return null and execute no business logic. This is a dangerous bug with no compile-time or startup warning. Always call `pjp.proceed()` in `@Around` advice unless intentionally short-circuiting (e.g., cache hit, circuit breaker open, circuit is returning cached response).

**Q: Can `@AfterThrowing` advice stop an exception from reaching the caller?**
**Short:** No, @AfterThrowing only observes the exception and can replace it by throwing another one, so only @Around can catch and swallow it.

`@AfterThrowing(pointcut = "serviceMethods()", throwing = "ex")` runs after the target throws, and the exception keeps propagating when the advice returns. The type of the `ex` parameter also filters the match: an advice method that takes `DataAccessException ex` runs only for that type and its subclasses. If the advice itself throws, that new exception replaces the original, which is how an exception-translation aspect turns a `SQLException` into a domain exception. To swallow the exception or return a fallback value, you need `@Around` with a `try`/`catch` around `pjp.proceed()`. Before you do that, remember that a swallowed exception never reaches the transaction interceptor, so the transaction commits.

**Q: How does Spring AOP handle exceptions thrown by @Around advice?**
**Short:** An uncaught exception from proceed() propagates normally and still triggers AfterThrowing advice.

If `@Around` advice calls `pjp.proceed()` and the target throws an exception, and the advice does not catch it (or re-throws), the exception propagates normally to the caller. Other advice types (`@AfterThrowing`, `@After`) are also triggered. If the `@Around` advice catches the exception and does not re-throw, the caller sees a normal return (or the advice's return value). `@AfterThrowing` advice only runs if the exception propagates past all `@Around` advice. To ensure proper `@Transactional` rollback, never swallow exceptions in `@Around` advice.

**Q: What is the `@within` pointcut designator and how does it differ from `within`?**
**Short:** within matches by package or class name, while @within matches classes carrying a given annotation.

`within(com.example.service..*)` matches all method executions in classes within the specified package. `@within(com.example.annotation.Monitored)` matches all method executions in classes that are annotated with `@Monitored`. The difference: `within` matches by package/class name; `@within` matches by annotation on the class. Similarly, `@annotation` matches by annotation on the method. Use `@within` when you want to apply advice to all methods of annotated classes (e.g., all methods in `@RestController` classes).

**Q: What is the performance cost of Spring AOP?**
**Short:** Spring AOP proxy dispatch costs only a few nanoseconds per call, not a real-world bottleneck.

Spring AOP adds two costs: proxy creation (one-time at startup, typically negligible) and per-call proxy dispatch overhead. Both CGLIB and JDK proxies dispatch to the target the same way today — `CglibAopProxy` no longer uses CGLIB's `MethodProxy`, it calls `AopUtils.invokeJoinpointUsingReflection()` and runs the advice through a `ReflectiveMethodInvocation`, exactly as the JDK proxy does. The cost is nanoseconds, not microseconds: measured on JDK 23, a single JDK dynamic proxy over a trivial method costs about 1 ns per call once the JIT inlines it, and a three-deep proxy chain (the shape of three stacked aspects) costs about 34 ns. Even at a million calls/second that is 3% of one core, so proxy dispatch only shows up in genuinely tight loops. Pointcut evaluation is the larger cost, but it is matched once per method and cached in `AbstractAutoProxyCreator`'s advised-bean map rather than re-evaluated per call. Mitigation for the rare hot path: AspectJ compile-time weaving, which removes the indirection entirely.

**Q: How would you implement method-level audit logging using AOP?**
**Short:** An @Around aspect matching a custom annotation can log every call with zero business-logic changes.

Define a custom `@Auditable` annotation with attributes for action and resource. Write an `@Aspect` with `@Around("@annotation(auditable)")`. In the advice: extract the annotation's action/resource attributes, capture the authenticated user from `SecurityContextHolder`, record the attempt, call `pjp.proceed()`, record success (including return value summary), catch exceptions to record failure. Annotate service methods with `@Auditable(action="CREATE_ORDER", resource="orders")`. This produces a complete audit trail for any method with zero change to business logic.

**Q: When should you prefer AspectJ weaving over Spring AOP?**
**Short:** AspectJ is needed for non-Spring objects, field or constructor interception, or private methods.

Use AspectJ when: (1) you need to advise non-Spring objects (domain objects, value objects); (2) you need to intercept field access or constructor execution; (3) private method interception is required; (4) per-call performance overhead of proxy dispatch is unacceptable (tight loops). AspectJ compile-time weaving requires the AspectJ compiler (`ajc`) in the build. Load-time weaving uses a JVM agent (`-javaagent:aspectjweaver.jar`). For `@Configurable` (DI into non-Spring domain objects), AspectJ load-time weaving with `@EnableSpringConfigured` is the standard approach.

**Q: What is the @EnableAspectJAutoProxy annotation and what does it do?**
**Short:** It registers the AnnotationAwareAspectJAutoProxyCreator post-processor that builds aspect proxies.

`@EnableAspectJAutoProxy` registers `AnnotationAwareAspectJAutoProxyCreator` as a `BeanPostProcessor`. This post-processor inspects every bean during initialization and, if any declared `@Aspect` matches the bean via a pointcut, creates a proxy (CGLIB or JDK) for that bean. Without this annotation, `@Aspect` classes are created as regular beans but their advice is never applied. Spring Boot's `AopAutoConfiguration` auto-configures this when `aspectjweaver` is on the classpath (Boot 4's `spring-boot-starter-aspectj` brings it) and `spring.aop.auto=true` (the default), so explicit `@EnableAspectJAutoProxy` is rarely needed in Boot applications. With only `spring-aop` on the classpath, Boot registers a proxy creator for infrastructure advisors such as `@Transactional`, but `@Aspect` classes are never applied.

**Q: Why does self-invocation bypass AOP advice, and how do you fix it?**
**Short:** Self-invocation bypasses AOP because internal calls run through the raw target, not the proxy.

Because the advice lives on the *proxy*, not on the target object. When method `a()` calls `this.b()` inside the same bean, `this` is the raw target instance, so a custom aspect on `b()` silently does not run. The cleanest fix is to move `b()` into a separate bean so the call crosses a proxy boundary. [Spring Proxies](../spring_proxies/spring_proxies.md) covers the mechanism and every other fix (self-injection, `AopContext.currentProxy()`, AspectJ weaving).

**Q: Can an aspect advise another aspect, and what happens with proxying of final classes or methods?**
**Short:** CGLIB cannot proxy final classes or final, private, or static methods, so advice on those never applies.

An aspect bean is itself a Spring bean and can in principle be matched by another aspect's pointcut, but you normally exclude aspects from pointcuts to avoid recursion and surprises. The proxying limitation is more important in practice: CGLIB subclasses the target, so it cannot proxy a `final` class or override a `final`/`private`/`static` method — advice on those simply does not apply (and a `final` class with no interface fails proxy creation). JDK dynamic proxies only proxy interface methods, so a `public` method not declared on an interface is not advised. Knowing these limits explains many "my aspect didn't fire" mysteries.

**Q: What is an introduction (`@DeclareParents`) in Spring AOP?**
**Short:** An introduction makes the proxy implement an extra interface, with a default implementation class, on beans that never declared it.

An introduction adds a new interface to advised beans instead of wrapping their methods. In an `@Aspect`, declare a static field: `@DeclareParents(value = "com.example.service.*+", defaultImpl = DefaultUsageTracked.class) public static UsageTracked mixin;`. Every matching bean's proxy now implements `UsageTracked`, and calls to its methods go to a `DefaultUsageTracked` instance. Spring creates one delegate per target object, so each bean keeps its own state. Advice can then bind the mixin with `@Before("serviceMethods() && this(usageTracked)")` and call `usageTracked.incrementUseCount()`, and other code can cast the bean to `UsageTracked`. The cost is that the type of a bean changes at runtime, which is hard to see when you read the code, so introductions are rare outside framework code.

**Q: What is the difference between a join point and a pointcut, and what can be a join point in Spring AOP?**
**Short:** A join point is one execution point; a pointcut is the expression that selects a set of join points.

A join point is a *specific point* during program execution where advice could be applied; a pointcut is a *predicate/expression* that selects a set of join points. In full AspectJ, join points include method calls, method executions, constructor calls, field reads/writes, and exception handlers. Spring AOP, being proxy-based, supports only *method-execution* join points on Spring-managed beans — no field access, no constructor interception, no advising of calls made from within the target. This restriction is why interview answers must distinguish "AspectJ can do X" from "Spring AOP can do X": when you need field or constructor join points you must drop to AspectJ weaving.

---

## 13. Best Practices

1. **Use `@Around` for most advice** — it handles both normal and exception paths in one method.
2. **Always call `pjp.proceed()` in `@Around`** — forgetting it silently drops all method calls.
3. **Never swallow exceptions in `@Around`** — always re-throw to allow `@Transactional` and other advice to see them.
4. **Name pointcuts clearly** — `@Pointcut("execution(* com.example.service..*(..))") public void serviceLayer(){}` is readable; anonymous inline expressions are not.
5. **Keep pointcuts narrow** — overly broad expressions match infrastructure beans and cause unexpected behavior.
6. **Use `@Order` for deterministic advice ordering** when multiple aspects apply to the same methods.
7. **Prefer `@annotation(myAnnotation)` over broad `execution()` pointcuts** for better control and performance.
8. **Profile AOP overhead** on hot paths — for methods called > 1M times/second, measure and consider AspectJ.
9. **Test aspects independently** with `AspectJProxyFactory` or an `ApplicationContext` slice test.
10. **Document aspects prominently** — code readers often don't realize a method has advice applied; comments in the aspect and on target methods improve maintainability.

---

## 14. Case Study

### Problem: Adding Distributed Tracing to 200 Service Methods Without Modifying Business Logic

**Context:** A microservices platform has 200 service methods. Operations needs trace IDs in all log lines to correlate logs across services.

**Naive approach (rejected):** Add `log.info("[traceId={}]", MDC.get("traceId"), ...)` to every log statement in every method. 200+ methods to modify, high error rate, ongoing maintenance burden.

**AOP solution:**

```java
// Step 1: Aspect to inject trace ID and log method entry/exit
@Aspect
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)  // outermost — wraps everything
public class TracingAspect {

    private static final String TRACE_ID_HEADER = "X-Trace-ID";

    @Pointcut("within(@org.springframework.stereotype.Service *) || " +
              "within(@org.springframework.web.bind.annotation.RestController *)")
    public void applicationLayer() {}

    @Around("applicationLayer()")
    public Object traceMethodExecution(ProceedingJoinPoint pjp) throws Throwable {
        String traceId = MDC.get("traceId");
        if (traceId == null) {
            traceId = UUID.randomUUID().toString().substring(0, 8);
            MDC.put("traceId", traceId);
        }

        String methodName = pjp.getSignature().toShortString();
        long start = System.currentTimeMillis();

        try {
            Object result = pjp.proceed();
            long elapsed = System.currentTimeMillis() - start;
            // Metric recorded via Micrometer (not shown)
            return result;
        } catch (Exception e) {
            long elapsed = System.currentTimeMillis() - start;
            log.warn("[traceId={}] {} FAILED after {}ms: {}",
                     traceId, methodName, elapsed, e.getMessage());
            throw e;
        } finally {
            // Only clear MDC at the outermost call level
            // (Check thread-local to avoid clearing in nested calls)
        }
    }
}

// Step 2: HTTP filter to extract trace ID from incoming requests
@Component
@Order(1)
public class TraceIdFilter extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                    FilterChain chain) throws IOException, ServletException {
        String traceId = req.getHeader("X-Trace-ID");
        if (traceId == null) traceId = UUID.randomUUID().toString().substring(0, 8);
        MDC.put("traceId", traceId);
        res.setHeader("X-Trace-ID", traceId);
        try {
            chain.doFilter(req, res);
        } finally {
            MDC.clear();
        }
    }
}

// Step 3: logback.xml uses MDC in pattern
// %d{HH:mm:ss} [%X{traceId}] %-5level %logger{36} - %msg%n
```

**Result:**
- Zero changes to 200 service methods
- All log lines automatically include `[traceId=abc12345]`
- Method durations tracked as Micrometer metrics
- Trace IDs propagated from HTTP headers
- New service methods automatically traced

**Lesson:** AOP is the right tool when a behavior must apply uniformly across many methods without polluting business logic. The key is defining a precise pointcut (`@Service` and `@RestController` classes), using `@Around` for full control, and ordering the aspect at `HIGHEST_PRECEDENCE` so it wraps all other advice.

---

**Expanded Case Study: Cross-Cutting Audit + Rate-Limiting Layer for a Financial API**

**Scenario:** A payment processing API handles 8,000 req/min across 40 controller methods. Compliance requires every write operation to be audit-logged (WHO called WHAT with WHICH arguments, and WHAT was the result). Security requires per-user rate limiting. Operations needs method-level latency metrics. Adding this individually to 40 methods is untenable — 3 cross-cutting concerns would pollute every business method.

**Scale:** 40 endpoints, 8k req/min peak, audit log must include user identity + request hash + response status, latency buckets reported to Prometheus every 10s.

AOP proxy chain (outermost first, highest `@Order` first):

```mermaid
sequenceDiagram
    participant Client
    participant RateLimit as RateLimitAspect (Order 1)
    participant Audit as AuditAspect (Order 2)
    participant Latency as LatencyAspect (Order 3)
    participant Service as PaymentService

    Client->>RateLimit: HTTP request
    RateLimit->>RateLimit: rejects before compute cost
    RateLimit->>Audit: proceed
    Audit->>Audit: logs entry
    Audit->>Latency: proceed
    Latency->>Latency: starts timer
    Latency->>Service: business logic
    Service-->>Latency: result
    Latency->>Latency: records elapsed
    Latency-->>Audit: result
    Audit->>Audit: logs result / exception
    Audit-->>RateLimit: result
    RateLimit->>RateLimit: pass-through on success
    RateLimit-->>Client: HTTP response
```

`@Order(1)` on `RateLimitAspect` makes it the outermost wrapper, so a rejected request never reaches `AuditAspect` or `LatencyAspect` — the same nesting shows up as before-logic running outside-in and after-logic running inside-out.

**Rate-limit aspect with Redis token bucket:**

```java
@Aspect
@Component
@Order(1)
public class RateLimitAspect {

    private final RedisTemplate<String, String> redis;
    private final long MAX_TOKENS = 100;          // per user per minute
    private final long REFILL_INTERVAL_MS = 60_000;

    @Around("@annotation(rateLimit)")
    public Object enforce(ProceedingJoinPoint pjp, RateLimit rateLimit) throws Throwable {
        String userId = SecurityContextHolder.getContext()
                           .getAuthentication().getName();
        String key = "rate:" + userId;

        // Lua script: atomic fixed-window check. The TTL is set ONLY when the counter is
        // created, so the window is anchored to the user's first call in it. Calling
        // EXPIRE on every request instead would slide the window forward on every hit and
        // the counter would never reset while the user kept calling.
        String script = """
            local tokens = tonumber(redis.call('GET', KEYS[1]))
            if tokens == nil then
              redis.call('SET', KEYS[1], 99, 'EX', 60)
              return 1
            end
            if tokens <= 0 then return 0 end
            redis.call('DECR', KEYS[1])
            return 1
            """;
        Long allowed = redis.execute(
            RedisScript.of(script, Long.class),
            List.of(key)
        );
        if (allowed == null || allowed == 0) {
            throw new RateLimitExceededException("Rate limit exceeded for user: " + userId);
        }
        return pjp.proceed();
    }
}
```

**Read it like this.** "Each user gets a bucket of 100 stamps. Every call spends one; the bucket is thrown away and rebuilt at 100 exactly 60 seconds after the user's first call. Spend them all early and you wait out the remainder of that minute."

Note what the Lua script actually implements: the TTL expiry is not a gradual refill, it is a *reset* of the whole window. That distinction is the difference between this fixed-window limiter and a true token bucket, and it is where the boundary burst comes from.

| Symbol | What it is |
|--------|------------|
| `MAX_TOKENS = 100` | Bucket capacity — calls allowed per user per window |
| `REFILL_INTERVAL_MS = 60_000` | Window length, 60 seconds |
| `GET KEYS[1]` returning nil | A missing key means a fresh window; the script seeds it at 99 and stamps the TTL |
| `DECR` | Spend one token. Atomic, so concurrent calls cannot double-spend |
| `SET ... 'EX' 60` | Sets the counter *and* its 60s TTL in one step, only on window creation |
| Redis Lua | Runs the whole check-and-decrement as one indivisible step |

**Walk one example.** One user against the stated `8,000 req/min` service load:

```
  budget = MAX_TOKENS / REFILL_INTERVAL_MS = 100 calls / 60,000 ms
         = 1 call every 600 ms sustained

  A user calling at 5 req/sec:
    t = 0 ms      key absent -> SET 99 with a 60s TTL, allow  (1st of 100 spent)
    t = 200 ms    tokens 99 -> 98
    ...
    t = 19,800 ms tokens  1 ->  0    (100 calls spent in 20 sec)
    t = 20,000 ms tokens  0 -> REJECT, 429 for the next 40 seconds
    t = 60,000 ms key expires (TTL was stamped at t=0) -> next call opens a new window

  Fleet check -- does 100/user/min fit the service budget?
    service load  = 8,000 req/min
    per-user cap  =   100 req/min
    8,000 / 100   = 80 users at full throttle saturates the stated load
```

The user is idle from second 20 to second 60 despite an average rate of only 1.67 req/sec — well under the 100/min cap. Fixed windows punish bursts, which is exactly the intent for abuse control and exactly the wrong behaviour for a legitimate client doing a batch import.

**Why `@Order(1)` on this aspect is arithmetic, not aesthetics.** The rate-limit aspect is ordered ahead of audit and latency, so a rejected call costs one Redis round-trip and nothing else — no audit write, no timer sample. Reverse the order and a user hammering a limit at 5 req/sec while capped generates a rejected-call audit row and a latency sample for every one of those calls, so the abuse traffic you are blocking still buys itself a database write. The boundary case makes it worse: a client can spend all 100 tokens in the last second of one window and 100 more in the first second of the next, so the true worst case is **200 calls in a two-second span** even though the configured limit reads 100 per minute. A sliding-window or true token-bucket refill removes that doubling; a fixed window never can.

**Audit aspect with structured logging:**

```java
@Aspect
@Component
@Order(2)
public class AuditAspect {

    private final AuditRepository auditRepository;

    // Annotation types in a pointcut must be FULLY QUALIFIED — AspectJ's parser has no
    // Java imports, and a lowercase simple name would be read as a binding variable.
    @Pointcut("@annotation(com.example.audit.Audited) || @within(com.example.audit.Audited)")
    public void auditedOperation() {}

    @Around("auditedOperation()")
    public Object audit(ProceedingJoinPoint pjp) throws Throwable {
        String user = SecurityContextHolder.getContext()
                         .getAuthentication().getName();
        String method = pjp.getSignature().toShortString();
        String argsHash = DigestUtils.sha256Hex(
            Arrays.toString(pjp.getArgs()));

        AuditEntry entry = AuditEntry.builder()
            .user(user).method(method).argsHash(argsHash)
            .timestamp(Instant.now())
            .build();

        try {
            Object result = pjp.proceed();
            auditRepository.save(entry.withStatus("SUCCESS"));
            return result;
        } catch (Exception e) {
            auditRepository.save(entry.withStatus("FAILURE:" + e.getClass().getSimpleName()));
            throw e;
        }
    }
}
```

**Latency aspect with Micrometer:**

```java
@Aspect
@Component
@Order(3)
public class LatencyAspect {

    private final MeterRegistry registry;

    @Around("@annotation(io.micrometer.core.annotation.Timed)")
    public Object time(ProceedingJoinPoint pjp) throws Throwable {
        String name = pjp.getSignature().toShortString();
        // Timer.Sample, not recordCallable: recordCallable would force us to wrap any
        // checked Throwable from proceed() in a RuntimeException, changing the exception
        // the caller sees and breaking @Transactional's rollback-for rules.
        Timer.Sample sample = Timer.start(registry);
        try {
            return pjp.proceed();
        } finally {
            sample.stop(registry.timer("api.method.latency", "method", name));
        }
    }
}
```

**BROKEN→FIX: Self-invocation bypasses AOP proxy**

```java
// BROKEN: internalProcess() is a self-call — not proxied, @RateLimit ignored
@Service
public class PaymentService {
    public void process(Payment p) {
        internalProcess(p);   // THIS bypasses AOP — called directly on 'this'
    }

    @RateLimit
    @Audited
    private void internalProcess(Payment p) { /* ... */ }
}

// FIX: inject the proxy via ApplicationContext or restructure to call through proxy
@Service
public class PaymentService implements ApplicationContextAware {
    private PaymentService self;   // proxy reference

    @Override
    public void setApplicationContext(ApplicationContext ctx) {
        this.self = ctx.getBean(PaymentService.class);
    }

    public void process(Payment p) {
        self.internalProcess(p);  // goes through CGLIB proxy → advice fires
    }

    @RateLimit
    @Audited
    public void internalProcess(Payment p) { /* ... */ }
}

// BETTER FIX: Extract into a separate Spring bean — no self-reference needed
@Service
public class PaymentProcessor {
    @RateLimit
    @Audited
    public void process(Payment p) { /* ... */ }
}
```

**BROKEN→FIX: @Transactional + @Audited ordering causes audit to see pre-commit state**

```java
// BROKEN: @Transactional wraps @Audited; audit save inside tx
// If the outer transaction rolls back, the audit entry also rolls back — silent data loss
@Service
public class PaymentService {
    @Transactional
    @Audited   // audit save is inside the same tx — rolled back on failure!
    public void transfer(Transfer t) {
        // ... business logic that might throw
    }
}

// FIX: Audit aspect uses REQUIRES_NEW — saves audit in a separate tx
@Transactional(propagation = Propagation.REQUIRES_NEW)
public void saveAudit(AuditEntry entry) {
    auditRepository.save(entry);  // committed immediately, independent of outer tx
}
```

**Components used from this module:**

| Section | Concept | Where in case study |
|---|---|---|
| § 3 Join Point types | Method execution join point | `@Around("auditedOperation()")` |
| § 4 Advice types | `@Around` for full control | All three aspects |
| § 5 Pointcut expressions | `@annotation`, `@within` | `auditedOperation()` pointcut |
| § 6 @Order | Aspect ordering | Rate → Audit → Latency |
| § 10 Self-invocation | CGLIB bypass | BROKEN→FIX section |
| § 10 @Transactional + AOP | Propagation.REQUIRES_NEW | Audit tx fix |
| § 11 AspectJ weaving | Spring proxy-based AOP | Runtime proxy chain |

**Metrics and results:**
- Zero business-method changes across 40 endpoints to add 3 cross-cutting concerns
- Audit log compliance: 100% write-operation coverage confirmed by log analysis
- Rate limiting: false-positive rate < 0.01% (Redis Lua atomicity prevents races)
- Latency overhead: the three aspects add ~0.3ms p99 per request (measured via JFR) — almost all of it the Redis round-trip and the audit row write, not proxy dispatch, which is tens of nanoseconds
- New endpoint auto-coverage: annotate class with `@Audited` once, all methods covered

**Interview discussion points:**

**Why is @Order important when you have multiple aspects on the same join point?** Without explicit ordering, Spring applies aspects in an undefined order. If the rate-limit aspect runs after the latency aspect, you measure latency for requests that will ultimately be rejected — inflating your metrics. `@Order(1)` on rate-limit ensures rejection happens first: fail fast, don't bill compute.

**How do you unit-test an aspect in isolation?** Use `@SpringBootTest(classes = {AuditAspect.class, TargetService.class})` with a mock `AuditRepository`. The Spring context creates the CGLIB proxy wrapping `TargetService`, so calling `targetService.method()` exercises the full advice chain. Alternatively, use `AspectJProxyFactory` in a plain JUnit test for faster feedback without a Spring context.

**What is the difference between compile-time AspectJ weaving and Spring's proxy-based AOP?** Spring AOP uses runtime CGLIB or JDK dynamic proxies — only works for Spring bean calls, cannot intercept `private` methods or self-invocations. AspectJ compile-time weaving modifies bytecode during compilation; it intercepts everything, including private methods, static calls, and field accesses, but requires a build plugin and more setup. Spring AOP is sufficient for 95% of cross-cutting concerns; AspectJ is needed when you must intercept non-proxied calls.

**How do you prevent the audit aspect from inadvertently logging sensitive PII in argsHash?** Hash the arguments with SHA-256 (as shown) rather than logging them verbatim. For regulatory compliance (GDPR), the hash satisfies "who did what" without exposing "what the arguments were". If specific arguments must be logged, use a custom `@AuditField` annotation and only extract annotated method parameters.

**What happens to aspect ordering when @Transactional is also on the target method?** `@Transactional` is itself an AOP aspect with a default order of `Integer.MAX_VALUE` (lowest precedence — innermost proxy). Your aspects with lower `@Order` values wrap the transactional proxy. This means your `@Audited` aspect runs outside the transaction; if you want audit saves inside the same transaction, use `Propagation.MANDATORY` in the audit save method.

---

## Related / See Also

- [Spring Proxies](../spring_proxies/spring_proxies.md) — JDK proxy vs CGLIB
- [Spring Transactions](../spring_transactions/spring_transactions.md) — @Transactional is AOP
- [Filters & Interceptors](../filters_and_interceptors/filters_and_interceptors.md) — filter vs AOP
- [Proxy Pattern](../../lld/structural/proxy/proxy.md) — the GoF pattern AOP proxies (JDK/CGLIB) are built on
- [Bytecode & Class-File Format](../../java/bytecode_and_classfile/bytecode_and_classfile.md) — how CGLIB generates a proxy subclass's bytecode at runtime
