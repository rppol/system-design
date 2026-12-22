# Spring Concurrency and Context Propagation

---

## 1. Concept Overview

A Spring request starts on one thread, and Spring stores much of its state on that thread. The logged-in user, the log fields, the trace, and the open transaction are all `ThreadLocal` values. When the code moves work to a second thread, none of them follow unless something copies them.

This page covers three linked topics:

- **Executors**: the `TaskExecutor` types, which one `@Async` picks, and what limits them.
- **Virtual threads**: what `spring.threads.virtual.enabled=true` changes in Tomcat and in the task executor, and why HikariCP becomes the next limit.
- **Context propagation**: how `SecurityContext`, MDC, and the current `Observation` cross to another thread, and what must not cross.

The versions here are Spring Boot 4.2, Spring Framework 7.1, Spring Security 7.2, and Micrometer context-propagation 1.2. Outputs marked "lab run" come from a small Boot 4.2.1 application on Java 25 with an H2 database.

Other pages own the neighbouring topics. For events and `@Scheduled`, read [Spring Events and Scheduling](../spring_events_and_scheduling/spring_events_and_scheduling.md). For the virtual thread scheduler, carriers, and pinning, read [Structured Concurrency and Loom](../../java/structured_concurrency_and_loom/structured_concurrency_and_loom.md). For pool sizing, read [Connection Pool Management](../../database/connection_pool_management/connection_pool_management.md).

---

## 2. Intuition

One-line analogy: a thread is a desk, and the context is the paper on it. If you send work to another desk, you must send copies of the papers with it. If you do not clear the desk afterwards, the next worker reads them.

Mental model: each handoff between threads has two questions. First, what limits how many tasks run at once? Second, which context values does the task need, and who copies them? `@Async` hides the handoff, so both questions are easy to miss.

Why it matters: both failures are silent. A missing `SecurityContext` shows up as an audit row with no user. A missing trace shows up as an orphan span. A missing limit shows up only under load, as connection timeouts in code that has no bug of its own.

Key insight: a platform thread pool did two jobs. It reused expensive threads, and it capped concurrency. Virtual threads make the first job unnecessary, and they remove the second one with it. So you must put the cap back, next to the resource that needs it.

---

## 3. Core Principles

1. **Each executor needs a bound.** A bound is a thread count, a queue length, or a concurrency limit. "Unbounded" means that memory or the database is the bound.
2. **Limit the scarce resource, not the threads.** The database, a partner API, and the CPU each have their own number.
3. **Capture on the submitting thread, restore on the worker, clean up after the task.** Each propagation tool does these three steps.
4. **Capture happens at submit time.** A change in the caller after submit does not have to reach the task, and you should not depend on it.
5. **Copy identity and correlation, not resources.** The user, the tenant, and the trace may cross. A transaction, a JDBC connection, and a JPA session must not.
6. **Use one mechanism.** One `TaskDecorator` that covers all registered context is easier to check than three wrappers in each executor.
7. **Name the executor.** `@Async("reportExecutor")` keeps its meaning when somebody adds a second executor bean.

---

## 4. Types / Architectures / Strategies

### TaskExecutor implementations

| Type | Threads | Limit | Use for |
|------|---------|-------|---------|
| `ThreadPoolTaskExecutor` | Pooled platform threads | Core size, queue, max size | CPU work, bounded blocking work |
| `SimpleAsyncTaskExecutor` | One new thread per task, virtual if set | None, unless you set `concurrencyLimit` | Blocking I/O on virtual threads |
| `ThreadPoolTaskScheduler` | Pooled platform threads | Pool size | `@Scheduled` |
| `SimpleAsyncTaskScheduler` | One scheduler thread plus one new thread per run | `concurrencyLimit` | `@Scheduled` on virtual threads |
| `SyncTaskExecutor` | The caller's thread | None by default | Tests |
| `ConcurrentTaskExecutor` | Adapts a JDK `Executor` | The delegate's | Existing `ExecutorService` beans |

### What Boot configures as applicationTaskExecutor

| Property group | Platform threads (default) | `spring.threads.virtual.enabled=true` |
|----------------|----------------------------|----------------------------------------|
| Bean type | `ThreadPoolTaskExecutor` | `SimpleAsyncTaskExecutor` |
| Size | 8 core threads, unbounded queue | One virtual thread per task, no limit |
| `spring.task.execution.pool.*` | Applies | Has no effect |
| `spring.task.execution.simple.concurrency-limit` | Not used | Applies, not set by default |
| Thread name | `task-1` ... `task-8` | `task-1`, `task-2`, ... per task |
| `propagate-context` | `false` by default | `false` by default |

With the default pool, `max-size` has no effect. A `ThreadPoolExecutor` adds threads above the core size only when its queue is full, and this queue holds up to 2,147,483,647 tasks.

### Context and the tool that carries it

| Context | Stored in | Crosses with the context-propagation decorator? |
|---------|-----------|-------------------------------------------------|
| Current `Observation`, and so the trace | Micrometer `ThreadLocal` | Yes |
| `traceId` and `spanId` in MDC | MDC | Yes, tracing writes them again when the scope opens |
| `SecurityContext` | `SecurityContextHolder` | Yes, Spring Security registers an accessor |
| Your own MDC keys, such as `tenant` | MDC | No, until you register an accessor for them |
| `LocaleContextHolder`, `RequestContextHolder` | Spring `ThreadLocal`s | No, pass the values as arguments |
| Transaction and JDBC connection | `TransactionSynchronizationManager` | No, and it must not |

---

## 5. Architecture Diagrams

### Where the queue forms

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph P["Platform threads"]
        c1([Clients]) --> t1(Tomcat<br/>200 threads)
        t1 -->|"at most 200 wait"| h1(HikariCP<br/>10 connections)
        h1 --> d1(Database)
    end
    subgraph V["Virtual threads"]
        c2([Clients]) --> t2(Tomcat<br/>8,192 connections)
        t2 -->|"up to 8,182 wait"| h2(HikariCP<br/>10 connections)
        h2 --> d2(Database)
    end
    subgraph L["Virtual threads and a limit"]
        c3([Clients]) --> t3(Tomcat<br/>8,192 connections)
        t3 --> g3(ConcurrencyLimit<br/>reject above 40)
        g3 -->|"at most 30 wait"| h3(HikariCP<br/>10 connections)
        h3 --> d3(Database)
    end

    class c1,c2,c3 io
    class t1,t3 train
    class t2 lossN
    class g3 mathOp
    class h1,h2,h3,d1,d2,d3 base
```

The database receives ten queries at a time in all three rows. What changes is the number of requests that wait for a connection, and so the number that time out.

### Capture, restore, and clean up

```mermaid
sequenceDiagram
    participant R as Request thread
    participant D as TaskDecorator
    participant W as Worker thread

    Note over R: user = alice, trace = T1, tenant = acme
    R->>D: execute(task)
    D->>D: captureAll() reads each registered accessor
    D->>W: wrapped task
    R-->>R: returns, request may end and clear its context
    W->>W: open scope, set captured values
    Note over W: user = alice, trace = T1
    W->>W: run task
    W->>W: close scope, restore the previous values
    Note over W: clean for the next task
```

The tenant does not appear on the worker, because no accessor is registered for that MDC key. Section 6.5 fixes this.

### Which executor @Async uses

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    a([Async call]) --> q{"Qualifier in<br/>the annotation?"}
    q -->|"yes"| named(Named bean)
    q -->|"no"| cfg{"AsyncConfigurer<br/>executor?"}
    cfg -->|"yes"| custom(Its executor)
    cfg -->|"no"| one{"One TaskExecutor<br/>bean?"}
    one -->|"yes"| only(That bean)
    one -->|"no"| te{"Bean named<br/>taskExecutor?"}
    te -->|"yes"| teb(That bean)
    te -->|"no"| bad(New SimpleAsync<br/>TaskExecutor<br/>no limit)

    class a io
    class q,cfg,one,te mathOp
    class named,custom,only,teb train
    class bad lossN
```

The last box is the trap: two executor beans and no name give you a new platform thread per call.

---

## 6. How It Works: Detailed Mechanics

### 6.1 Defining executors in Boot 4.2

Boot's `applicationTaskExecutor` disappears when the context has any other `Executor` bean. Three choices keep the result clear:

```java
@Configuration(proxyBeanMethods = false)
@EnableAsync
class ExecutorConfig {

    // defaultCandidate = false: Boot still creates applicationTaskExecutor,
    // and this bean is injected only by name or qualifier.
    @Bean(defaultCandidate = false)
    ThreadPoolTaskExecutor reportExecutor(ThreadPoolTaskExecutorBuilder builder) {
        return builder
            .corePoolSize(4)
            .maxPoolSize(4)
            .queueCapacity(100)
            .threadNamePrefix("report-")
            .customizers(e -> e.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy()))
            .build();
    }
}

@Service
class ReportService {

    @Async("reportExecutor")
    public CompletableFuture<Report> build(long id) { ... }
}
```

- The builder applies all `TaskDecorator` beans and the shutdown settings. A plain `new ThreadPoolTaskExecutor()` does not. It also starts with one core thread and an unbounded queue, so it runs tasks one at a time.
- `spring.task.execution.mode=force` is the other way to keep Boot's executor next to your own.
- Spring MVC, WebFlux, and GraphQL look for a bean named `applicationTaskExecutor` for their asynchronous work.

`@Async` methods may return `void`, `Future`, or `CompletableFuture`. Any other return type throws `IllegalArgumentException` on the call. An exception from a `void` method goes to the `AsyncUncaughtExceptionHandler`, which only logs it by default. As with each proxy annotation, a call through `this` runs on the caller's thread. See [Spring Proxies](../spring_proxies/spring_proxies.md).

### 6.2 What a full executor does

| Executor state | Default behavior | Alternative |
|----------------|------------------|-------------|
| `ThreadPoolTaskExecutor`, queue and threads full | Throws `TaskRejectedException` to the caller | `CallerRunsPolicy` slows the caller down |
| `SimpleAsyncTaskExecutor` at its limit | Blocks the submitting thread | `simple.reject-tasks-when-limit-reached=true` throws |
| `@ConcurrencyLimit` at its limit | Blocks the calling thread | `policy = REJECT`, or `accessTimeout` |

`CallerRunsPolicy` runs the task on the request thread. That is good back pressure for a request thread and bad for a scheduler thread or a Kafka consumer, where it stops the loop.

### 6.3 Virtual threads in Boot

```yaml
spring:
  threads:
    virtual:
      enabled: true
  main:
    keep-alive: true                  # virtual threads are daemon threads
  task:
    execution:
      propagate-context: true
      simple:
        concurrency-limit: 50         # without this, @Async has no limit
```

The flag has these effects:

- Tomcat runs each request on a new virtual thread. `server.tomcat.threads.max` (200) no longer has an effect. `server.tomcat.max-connections` (8,192) and `server.tomcat.accept-count` (100) still do.
- `applicationTaskExecutor` and the task scheduler change to the `SimpleAsync...` types.
- With the simple scheduler, fixed-delay tasks run on the one scheduler thread. A slow fixed-delay job then holds up other jobs.
- Virtual threads are daemon threads, so a service with only `@Scheduled` methods can exit after startup. `spring.main.keep-alive=true` prevents that.

The Boot reference requires Java 21 for this and strongly recommends Java 24 or later, where `synchronized` no longer pins a carrier thread.

Virtual threads do not make a query or a computation faster. They raise the number of tasks that can wait at the same time. So they help when requests wait on slow remote calls, and they give nothing to CPU-bound code.

### 6.4 BROKEN -> FIX: virtual threads and a pool of ten connections

```java
// BROKEN: 500 tasks start at once. Each needs a connection for 100 ms.
@Async
@Transactional
public CompletableFuture<Integer> refresh(long accountId) {
    int rows = jdbc.sql("update balance set refreshed_at = now() where account_id = :id")
        .param("id", accountId).update();
    slowWorkInsideTheTransaction();       // 100 ms, and it holds the connection
    return CompletableFuture.completedFuture(rows);
}

accountIds.forEach(refreshService::refresh);
```

Lab run: 500 calls of an equivalent method, a HikariCP pool of 10, and `connection-timeout` at 2 seconds:

| Configuration | Succeeded | Failed | Total time | Distinct threads that got a connection |
|---------------|-----------|--------|-----------|------------------|
| Platform pool, 8 threads | 500 | 0 | 6.6 s | 8 |
| Virtual threads, no limit | 198 | 302 | 2.1 s | 198 |
| Virtual threads, `concurrency-limit: 10` | 500 | 0 | 5.3 s | 500 |
| Two executor beans, no name (section 5) | 198 | 302 | 2.1 s | 198 |

The failures are `CannotCreateTransactionException`, caused by a HikariCP timeout. The arithmetic is simple: 10 connections at 100 ms each serve 100 tasks per second. In 2 seconds about 200 tasks finish, and the others time out. With the default timeout of 30 seconds this run would pass, and the same fault would appear only at a higher load.

```java
// FIX: limit at the resource, and hold the connection only for the SQL.
@Service
class BalanceRefresher {

    @Async                                    // simple.concurrency-limit: 10
    public CompletableFuture<Integer> refresh(long accountId) {
        slowWorkOutsideTheTransaction();
        return CompletableFuture.completedFuture(balanceWriter.touch(accountId));
    }
}

@Service
class BalanceWriter {

    @Transactional
    public int touch(long accountId) {
        return jdbc.sql("update balance set refreshed_at = now() where account_id = :id")
            .param("id", accountId).update();
    }
}
```

Do not raise the pool to 500 instead. The database pays for each connection, and past a small number more of them reduce throughput.

For web requests there is no executor to limit, so put the limit on the method that uses the scarce resource:

```java
@Configuration
@EnableResilientMethods
class ResilienceConfig {}

@Service
class SearchService {

    // 40 callers at a time. The others fail at once with InvocationRejectedException.
    @ConcurrencyLimit(limit = 40, policy = ConcurrencyLimit.ThrottlePolicy.REJECT)
    public List<Hit> search(String query) { ... }

    // Or wait for a short time first (Framework 7.1.1+).
    @ConcurrencyLimit(limit = 40, accessTimeout = "200ms")
    public List<Hit> searchPatiently(String query) { ... }
}
```

Map `InvocationRejectedException` to HTTP 503 with a `Retry-After` header. The limit is per bean instance and per JVM: three pods give 120. [Spring Cloud Patterns](../spring_cloud_patterns/spring_cloud_patterns.md) compares it with Resilience4j bulkheads.

### 6.5 BROKEN -> FIX: context lost in @Async

```java
// BROKEN: with Boot's defaults, all three values are null on the worker.
@Async
public CompletableFuture<Void> audit(String action) {
    String user = SecurityContextHolder.getContext().getAuthentication().getName();   // NPE
    log.info("audit {} by {}", action, user);        // no traceId, no tenant
    return CompletableFuture.completedFuture(null);
}
```

```yaml
# FIX, part 1: Boot adds a ContextPropagatingTaskDecorator to its builders.
spring:
  task:
    execution:
      propagate-context: true
```

```java
// FIX, part 2: register your own MDC keys once at startup.
@Configuration(proxyBeanMethods = false)
class MdcPropagationConfig {

    @PostConstruct
    void registerTenantKey() {
        ContextRegistry.getInstance()
            .registerThreadLocalAccessor(new Slf4jThreadLocalAccessor("tenant"));
    }
}
```

Lab run of one `@Async` method that prints its context. The caller had user `alice`, an active observation, and `tenant=acme` in MDC:

| Configuration | user | trace | tenant |
|---------------|------|-------|--------|
| Boot defaults | null | null | null |
| `propagate-context: true` | alice | present | null |
| `propagate-context: true` plus the accessor | alice | present | acme |
| `DelegatingSecurityContextAsyncTaskExecutor` only | alice | null | null |
| `CompletableFuture.supplyAsync(task)` | null | null | null |

Pass only your own keys to `Slf4jThreadLocalAccessor`. Its no-argument form copies the full MDC, which includes `traceId` and `spanId`, and tracing already manages those two.

`propagate-context` needs `io.micrometer:context-propagation` on the classpath. Micrometer Tracing brings it. Without it, add the dependency.

### 6.6 How the decorator works

`ContextPropagatingTaskDecorator` is one line: `factory.captureAll().wrap(runnable)`. The parts behind it:

- **`ThreadLocalAccessor`** knows how to read, set, and clear one kind of context. Libraries register theirs through `ServiceLoader`. Micrometer Observation registers one, and so does Spring Security (since 6.5).
- **`ContextRegistry`** holds all accessors for the JVM.
- **`ContextSnapshotFactory.captureAll()`** reads each accessor on the current thread and makes a `ContextSnapshot`.
- **`snapshot.wrap(runnable)`** opens a scope on the worker, runs the task, and restores the earlier values.

A custom context takes a small accessor:

```java
public final class TenantAccessor implements ThreadLocalAccessor<String> {

    @Override public Object key() { return "tenant"; }
    @Override public String getValue() { return TenantContext.get(); }     // null = nothing to capture
    @Override public void setValue(String value) { TenantContext.set(value); }
    @Override public void setValue() { TenantContext.clear(); }
}
```

Two details matter:

- A missing value does not clear the worker. If the caller has no tenant and the worker still has a stale one, the task sees the stale value. Build the factory with `clearMissing(true)` if that is possible in your code, or make sure that nobody sets raw `ThreadLocal`s on pool threads.
- The security accessor makes a new `SecurityContext` on the worker and copies the `Authentication` into it. The copy happens when the task starts, not at submit. So never change the captured context object. To log out or switch user, set a new context: `SecurityContextHolder.setContext(...)` or `clearContext()`.

### 6.7 Handoffs that Spring does not see

Boot configures only its own builders. All other executors need a wrapper.

```java
private final ContextSnapshotFactory snapshots = ContextSnapshotFactory.builder().build();

@Bean(destroyMethod = "close", defaultCandidate = false)
ExecutorService partnerExecutor() {
    ExecutorService raw = Executors.newVirtualThreadPerTaskExecutor();
    return ContextExecutorService.wrap(raw, snapshots::captureAll);    // captures on each submit
}

// CompletableFuture: always pass an executor. The one-argument form uses
// ForkJoinPool.commonPool(), which copies nothing.
CompletableFuture<Quote> quote = CompletableFuture.supplyAsync(() -> client.quote(id), partnerExecutor);
```

`thenApply` runs on the thread that completes the stage, or on the caller. `thenApplyAsync` without an executor also uses the common pool. If a stage needs context, use `thenApplyAsync(fn, partnerExecutor)`.

Other handoffs:

| Handoff | What to do |
|---------|-----------|
| MVC `Callable` return value | Spring Security handles it through `WebAsyncManagerIntegrationFilter` |
| Reactor pipelines | Use Reactor `Context`, see [Observability and Tracing](../observability_and_tracing/observability_and_tracing.md) |
| `parallelStream()` | Do not use it for code that needs context or a transaction |
| `@Scheduled` | No caller, so nothing to copy. Set a service identity in the job |
| Kafka and HTTP | Context goes in headers, not in thread locals |

### 6.8 What must not cross: the transaction

A transaction is bound to one thread and one connection. No decorator copies it, and a connection is not safe for use by two threads at once.

```java
// BROKEN: the worker may read before the commit, and does not see the order.
@Transactional
public void place(Order order) {
    orderRepository.save(order);
    mailService.sendConfirmation(order.getId());     // @Async, starts now
}

// FIX: start the asynchronous work after the commit.
@Transactional
public void place(Order order) {
    orderRepository.save(order);
    events.publishEvent(new OrderPlaced(order.getId()));
}

@Async
@TransactionalEventListener              // AFTER_COMMIT by default
public void on(OrderPlaced event) {
    mailService.sendConfirmation(event.orderId());
}
```

Pass ids and values to an asynchronous method, not JPA entities. A lazy association fails on the worker, because its session belongs to the first thread. [Spring Transactions](../spring_transactions/spring_transactions.md) covers `@Async` with `@Transactional`.

### 6.9 Shutdown and metrics

```yaml
spring:
  task:
    execution:
      shutdown:
        await-termination: true
        await-termination-period: 20s
```

Without this, a deploy can interrupt queued work. A queue in memory is lost when the process dies in any case, so work that must happen belongs in a table or a broker.

Boot publishes `executor.*` metrics for `ThreadPoolTaskExecutor` and `ThreadPoolTaskScheduler` beans: active threads, queue size, and completed tasks. It does not do so for `SimpleAsyncTaskExecutor`, which has no pool to measure. After a move to virtual threads, watch `hikaricp.connections.pending` and the rejected calls instead.

---

## 7. Real-World Examples

**Netflix, 2024.** Netflix moved Spring Boot 3 services with embedded Tomcat to virtual threads on Java 21, and some instances stopped answering. Virtual threads waited for a lock inside `synchronized` blocks and pinned all carrier threads. The thread next in line for the lock had no carrier to run on. JDK 24 removed this kind of pinning. The incident explains why the Boot reference recommends Java 24 or later. Source: "Java 21 Virtual Threads: Dude, Where's My Lock?" on the Netflix Technology Blog.

**API aggregator.** An endpoint calls four partner APIs at the same time and joins the results. A virtual thread per call fits, since each one only waits. The service wraps the executor with `ContextExecutorService`, so the four client spans have the request span as parent. A `@ConcurrencyLimit` on each client protects each partner.

**Multi-tenant API.** The tenant id must reach `@Async` code, or a query runs against the wrong schema. [Design a Multi-Tenant API](../case_studies/design_multitenant_api.md) uses a `TaskDecorator` for that value.

**PDF rendering.** Rendering is CPU work. A fixed `ThreadPoolTaskExecutor` with one thread per core stays the correct tool, with virtual threads on or off.

---

## 8. Tradeoffs

### Platform pool against virtual threads

| Dimension | `ThreadPoolTaskExecutor` | `SimpleAsyncTaskExecutor`, virtual |
|-----------|--------------------------|-------------------------------------|
| Cost of a waiting task | A platform thread, about 1 MB of reserved stack | A few KB of heap |
| Limit | Built in | You must set one |
| Queue | Yes, with a length you can measure | No queue, submitters block at the limit |
| CPU-bound work | Good fit | No gain |
| Stale `ThreadLocal` risk | High, threads are reused | Low, each task has a new thread |
| Expensive `ThreadLocal` caches | Reused | Built again per task |
| Metrics | `executor.*` | None from Boot |

### Ways to propagate context

| Approach | Covers | Cost |
|----------|--------|------|
| `propagate-context: true` | All registered accessors, in Boot's executors | One property |
| `ContextExecutorService.wrap` | The same, for a JDK executor | One wrapper per executor |
| `DelegatingSecurityContextAsyncTaskExecutor` | The `SecurityContext` only | One wrapper, no Micrometer dependency |
| Hand-written `TaskDecorator` | What you write | You own the cleanup |
| Method arguments | What you pass | Visible in the signature, and works with any executor |

Method arguments are the most honest choice for business data. A tenant id that decides which rows change should be a parameter. A tenant id for log lines may be ambient.

---

## 9. When to Use / When NOT to Use

### Use @Async when
- The caller does not need the result, or can wait on a `CompletableFuture`.
- Loss of the task at a crash is acceptable.
- The method has a named executor with a limit.

### Use virtual threads when
- Requests spend most of their time in blocking I/O.
- Thread count, not the database, is the limit you hit first.
- You run Java 24 or later, and each scarce resource has its own limit.

### Use a fixed platform pool when
- The work is CPU-bound.
- You want a queue with a known length and metrics.

### Do NOT use
- `@Async` for work that must survive a restart. Use an outbox, a broker, or [Spring Batch](../spring_batch/spring_batch.md).
- `@Async` only to make a slow endpoint look fast. The load on the database is the same.
- Virtual threads to fix slow queries or a saturated connection pool.
- `MODE_INHERITABLETHREADLOCAL` with a pool. A pool thread inherits once, when it is created, and keeps that user.

---

## 10. Common Pitfalls

### Pitfall 1: a second executor bean changes every @Async method

A team added `mailExecutor` next to an existing `reportExecutor`. Methods with a plain `@Async` had used the only executor bean. With two candidates and none named `taskExecutor`, Spring made a `SimpleAsyncTaskExecutor` that starts one platform thread per call. The only sign was one INFO line: `More than one TaskExecutor bean found within the context, and none is named 'taskExecutor'`. Name the executor in each `@Async`, or mark extra beans with `defaultCandidate = false`.

### Pitfall 2: the connection limit was the thread pool

A service turned on virtual threads for a slow partner API. That endpoint improved. An unrelated search endpoint began to fail at peak with HikariCP timeouts, because the old 200-thread limit no longer held requests back. Before you turn the flag on, list each pool and partner that sits behind the web layer, and give each one a limit.

### Pitfall 3: context leaks from a pool thread

```java
// BROKEN: an exception skips the remove, and the thread returns to the pool with the tenant.
executor.execute(() -> {
    MDC.put("tenant", tenant);
    process();
    MDC.remove("tenant");
});

// FIX: putCloseable removes the key on every path.
executor.execute(() -> {
    try (var ignored = MDC.putCloseable("tenant", tenant)) {
        process();
    }
});
```

A leak is worse than a loss. A missing tenant gives an empty log field, and a stale one gives a wrong one.

### Pitfall 4: capture in the wrong place

```java
// BROKEN: captureAll() runs on the worker, so it captures an empty context.
executor.execute(() -> snapshots.captureAll().wrap(task).run());

// FIX: capture on the caller.
executor.execute(snapshots.captureAll().wrap(task));
```

### Pitfall 5: an exception that nobody sees

A `void` `@Async` method that throws reaches a log line and nothing else. `execute()` on a raw executor prints a stack trace, and `submit()` stores the exception in a `Future` that nobody reads. Return a `CompletableFuture` and handle it, or register an `AsyncUncaughtExceptionHandler` that increments a counter.

### Pitfall 6: a nested wait on the same pool

A task in an 8-thread pool submits a subtask to the same pool and calls `join()`. When eight parents run at once, each waits for a child in the queue, and no thread is free to run it. The pool stops for good. Use a separate executor for the children, or combine the futures without a blocking wait.

### Pitfall 7: tests that hide the problem

`@SpringBootTest` with `SyncTaskExecutor` runs `@Async` code on the test thread, so all context is present. The test passes, and production logs show a null user. Keep one test per executor that runs with the real bean and asserts the user and the trace on the worker.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `ThreadPoolTaskExecutorBuilder`, `SimpleAsyncTaskExecutorBuilder` | Boot builders with the shared decorators and settings |
| `io.micrometer:context-propagation` | `ContextRegistry`, `ContextSnapshotFactory`, `ContextExecutorService` |
| `ContextPropagatingTaskDecorator` | Spring adapter for a context snapshot |
| `Slf4jThreadLocalAccessor` | Accessor for chosen MDC keys |
| `DelegatingSecurityContext*` classes | Spring Security wrappers for `Runnable`, `Callable`, and executors |
| `@ConcurrencyLimit` | Concurrency cap on a method, in Spring Framework |
| Resilience4j `Bulkhead` | Concurrency cap with metrics and events |
| HikariCP metrics | `hikaricp.connections.pending` and `.timeout` show the hidden queue |
| JFR `jdk.VirtualThreadPinned` | Finds virtual threads that hold a carrier |
| `jcmd <pid> Thread.dump_to_file` | Thread dump that includes virtual threads |

---

## 12. Interview Questions with Answers

**Q: What happens to HikariCP when you enable virtual threads in a Spring Boot service?**
**Short:** The pool stays at 10 connections while thousands of requests can now wait for one, so connection timeouts replace the old thread-pool queue.
With platform threads, Tomcat ran at most 200 requests, so at most 190 waited for a default pool of 10. With virtual threads the bound is `max-connections`, 8,192 by default. Throughput at the database does not change, but more callers reach the 30-second `connectionTimeout`. Add a limit in front of the pool with `@ConcurrencyLimit` or a bulkhead, shorten transactions, and set a shorter connection timeout. Do not raise the pool to match the thread count.

**Q: Is the SecurityContext available in an @Async method?**
**Short:** Not by default: it is a ThreadLocal, so you must turn on context propagation or wrap the executor with a DelegatingSecurityContext class.
Set `spring.task.execution.propagate-context=true` with context-propagation on the classpath. Spring Security registers a `ThreadLocalAccessor`, so Boot's decorator then carries the user with the trace. Without Micrometer, use `DelegatingSecurityContextAsyncTaskExecutor`. Do not use `MODE_INHERITABLETHREADLOCAL` with a pool, because a pool thread keeps the user who was active when it was created. Test it on the real executor, since a synchronous test executor hides the loss.

**Q: Which executor does @Async use when you do not name one?**
**Short:** An AsyncConfigurer's executor, else the only TaskExecutor bean, else the bean named taskExecutor, else a new unbounded SimpleAsyncTaskExecutor.
In a plain Boot application the only bean is `applicationTaskExecutor`, so that one is used. When you define your own `Executor` bean, Boot's bean goes away and yours takes its place. With two beans and no `taskExecutor` name, Spring falls back to a new thread per call and logs one INFO line. Name the executor in the annotation, or declare extra beans with `@Bean(defaultCandidate = false)`.

**Q: Why does max-size have no effect on Boot's default task executor?**
**Short:** The default queue is unbounded, and a ThreadPoolExecutor adds threads above the core size only after the queue is full.
Boot's defaults are 8 core threads, an unlimited maximum, and an unlimited queue. So the ninth concurrent task waits in the queue, and the pool stays at 8 threads. Under overload the queue grows until memory runs out, and callers see latency but no error. Set `spring.task.execution.pool.queue-capacity` to a real number, set `max-size`, and choose a rejection policy.

**Q: Why does a worker thread lose the MDC, and how do you carry it over?**
**Short:** MDC is a ThreadLocal map, so a new thread starts empty; register an Slf4jThreadLocalAccessor for your keys and enable context propagation.
`traceId` and `spanId` come back without that accessor, because the tracing handler writes them when the observation scope opens on the worker. Your own keys, such as `tenant`, do not. Register the accessor for those keys only, since a copy of the full MDC competes with tracing. If you copy MDC by hand, remove the keys in a `finally` block. [Java Logging](../../java/logging/logging.md) covers MDC itself.

**Q: How does the trace continue in an @Async method?**
**Short:** The decorator captures the current Observation on the caller and opens its scope on the worker, so new spans get the correct parent.
Micrometer Observation registers an `ObservationThreadLocalAccessor`. When the scope opens on the worker, the tracing handler restores the span and writes the trace id to MDC. The observation itself is not restarted. If the request ends first, the child span still has the same trace id and can end after its parent, which is normal in a trace view. Without propagation, each asynchronous call starts a trace of its own.

**Q: Does a transaction propagate to an @Async method?**
**Short:** No: a transaction is bound to one thread and one connection, so the async method runs without it or starts its own.
`@Transactional` on the `@Async` method opens a new transaction on the worker, and the caller's rollback does not affect it. The common bug is a race: the worker reads before the caller commits and does not find the row. Publish an event and handle it with `@TransactionalEventListener`, which runs after the commit. Pass ids and not entities, because a lazy association cannot load on another thread.

**Q: What does spring.threads.virtual.enabled=true change?**
**Short:** Tomcat runs each request on a virtual thread, and the task executor and scheduler become SimpleAsync types without pooling or a limit.
`server.tomcat.threads.max` and `spring.task.execution.pool.*` stop having an effect. `max-connections` and `accept-count` still apply. Virtual threads are daemon threads, so set `spring.main.keep-alive=true` for a service that has only scheduled work. Boot does not change your own `ThreadPoolTaskExecutor` beans. Review each place where a thread count was used as a limit before you turn the flag on.

**Q: Should you pool virtual threads?**
**Short:** No: create one per task, and limit concurrency with a semaphore, a concurrency limit, or the resource's own pool.
A pool exists to reuse something expensive, and a virtual thread costs a few KB. A pool of them brings back stale `ThreadLocal` values and gives nothing. `SimpleAsyncTaskExecutor` with `setVirtualThreads(true)` creates one per task, and `setConcurrencyLimit` adds a semaphore-like cap. The connection pool stays, because connections are still expensive. Think of the limit as a property of the resource, not of the threads.

**Q: How does ContextPropagatingTaskDecorator work inside?**
**Short:** It calls ContextSnapshotFactory.captureAll() on the submitting thread and wraps the task so that the values are set before it and restored after it.
`captureAll()` asks each `ThreadLocalAccessor` in the `ContextRegistry` for its value. On the worker, the wrapper opens a scope that sets the values, runs the task, and closes the scope. The old values come back even if the task throws. The set of contexts is open: a library or your own code can register an accessor. Boot adds the decorator when `propagate-context` is true, but only to executors made with its builders.

**Q: CompletableFuture.supplyAsync() loses the user and the trace. Why, and what is the fix?**
**Short:** Without an executor argument it runs on ForkJoinPool.commonPool(), which Spring does not decorate, so pass a context-aware executor.
The property `propagate-context` affects Boot's executors only. Inject `applicationTaskExecutor`, or wrap a JDK executor with `ContextExecutorService.wrap(raw, factory::captureAll)`, and pass it as the second argument. The later `...Async` stages need the same argument, or they return to the common pool. The common pool is also shared by all parallel streams in the JVM, so blocking calls there slow down unrelated code.

**Q: How do you apply back pressure when an executor is full?**
**Short:** Bound the queue, then choose: reject with an error, run on the caller with CallerRunsPolicy, or block the submitter with a concurrency limit.
Rejection is best at the edge, where a 503 lets the client back off. `CallerRunsPolicy` slows a request thread and needs no new code, but on a scheduler or consumer thread it stops the loop. `SimpleAsyncTaskExecutor` blocks the submitter at its limit unless you set `reject-tasks-when-limit-reached`. An unbounded queue is the one wrong answer, because it turns overload into memory growth and very old work.

**Q: What is the difference between @ConcurrencyLimit and a bounded executor?**
**Short:** @ConcurrencyLimit caps callers of a method on their own threads, while a bounded executor moves the work to its own threads and adds a queue.
With `@ConcurrencyLimit` nothing changes thread, so the transaction, the user, and the trace stay in place. That makes it the better tool for web requests on virtual threads. It blocks by default, so use `policy = REJECT` or an `accessTimeout` to stop a long wait. It needs `@EnableResilientMethods` and works through a proxy, so a self-call skips it. A bounded executor fits when the caller must not wait at all.

**Q: Why can a stale context be worse than a missing one, and how do you prevent it?**
**Short:** A stale tenant or user on a reused pool thread assigns work to the wrong person, so always restore the thread in a finally block or a scope.
A missing user fails with a null check. A stale user passes each check and writes a wrong audit row. Leaks come from code that calls `MDC.put` or `ThreadLocal.set` on a pool thread and does not clean up after an exception. Snapshot scopes restore the thread for you. By default a snapshot does not clear a value that the caller lacks, so use `clearMissing(true)` when a stale value would do harm.

**Q: Can a user change or logout after submit affect the async task?**
**Short:** Yes, if the code mutates the captured SecurityContext object; it is safe if the code sets a new context or clears the holder.
The snapshot holds a reference to the `SecurityContext`, and the worker copies the `Authentication` from it when the task starts. In a lab run, a queued task saw no user after the caller ran `getContext().setAuthentication(null)`. `SecurityContextHolder.clearContext()`, which the filter chain uses at the end of a request, only detaches the object from the thread. So create an empty context and set it whenever you change the user. For audit data, pass the user name as an argument.

**Q: How do @Async exceptions reach you?**
**Short:** A CompletableFuture return carries the exception to the caller, and a void method sends it to AsyncUncaughtExceptionHandler, which only logs by default.
The caller's `try`/`catch` around a `void` call catches nothing from the task. It can catch a `TaskRejectedException`, since that is thrown on submit. Implement `AsyncConfigurer.getAsyncUncaughtExceptionHandler()` to count failures and raise an alert. For work that needs a retry, put `@Retryable` on the method that the worker calls, or use a broker with a dead letter queue. A fire-and-forget method with no metric is a failure that nobody will see.

**Q: How do scheduled tasks behave with virtual threads on?**
**Short:** Boot uses SimpleAsyncTaskScheduler, which starts a virtual thread per cron or fixed-rate run but keeps fixed-delay runs on one scheduler thread.
The pool size property for scheduling has no effect. So two slow fixed-delay jobs delay each other, and cron jobs do not. Change a slow fixed-delay job to hand its work to an executor, or define a `ThreadPoolTaskScheduler`. A scheduled run has no caller, so there is no user or tenant to copy. Set a service identity in the job if security checks need one. The [events and scheduling page](../spring_events_and_scheduling/spring_events_and_scheduling.md) covers multi-instance locks.

**Q: How do you find out that an executor or pool is the bottleneck?**
**Short:** Compare queue metrics: executor.queued for platform pools, hikaricp.connections.pending for the database, and rejected calls for limits.
A growing `executor.queued` with idle database connections means that the executor is too small or its tasks wait on something else. A high `pending` value with low database CPU usually means long transactions, not a small pool. Virtual thread executors publish no queue metric, so the wait moves to the next resource. A thread dump from `jcmd <pid> Thread.dump_to_file` shows where virtual threads park. Alert on wait time, because thread counts say little after the move.

**Q: When does @Async give no benefit in a web request?**
**Short:** When the caller joins the result at once, or when the async work needs the same scarce resource as the request thread.
`service.load().join()` uses two threads for one task. It adds a handoff and loses context for no gain. It also does nothing for a full connection pool, since the task needs a connection too. Asynchronous calls pay off when several independent waits overlap, such as four partner calls in parallel, or when the response does not need the result. Measure the total time of the waits before you add an executor.

**Q: How do you test that context reaches the worker?**
**Short:** Run the async bean with the real executor, set a user, MDC key, and observation in the test, and assert the values the worker returns.
Return a small record from an `@Async` probe method and `join()` it. Assert that the thread name differs from the test thread, or the test may pass on a synchronous executor. Add a second case with an empty caller context after the first one. That case finds a leak on a pool thread. One such test per executor bean is enough, and it fails on the day that somebody adds an executor without the decorator.

---

## 13. Best Practices

1. **Name the executor in every `@Async`,** and declare extra executors with `defaultCandidate = false`.
2. **Build executors with Boot's builders,** so decorators and shutdown settings apply.
3. **Set a queue capacity or a concurrency limit on each executor.**
4. **Turn on `spring.task.execution.propagate-context`** in each service that uses `@Async`.
5. **Register an accessor for your own MDC keys,** and pass only those keys.
6. **List the limits behind the web layer** before you turn on virtual threads. Give each scarce resource its own.
7. **Run virtual threads on Java 24 or later.**
8. **Keep remote calls out of transactions.** This matters more when the thread limit is gone.
9. **Lower HikariCP's `connection-timeout`** to a few seconds, so overload fails fast.
10. **Pass ids and business values as arguments.** Use ambient context for logs, traces, and identity.
11. **Start asynchronous work after the commit** with `@TransactionalEventListener`.
12. **Configure `await-termination`,** and put work that must survive in a durable store.
13. **Never call `supplyAsync` or a `...Async` stage without an executor.**

---

## 14. Case Study

### Problem: a dashboard endpoint and an audit trail with no users

A customer portal on Boot 4.2 has `GET /dashboard`. It calls four internal services one after the other, then writes an audit row with `@Async`. The numbers are a worked example.

| Call | Time |
|------|------|
| Profile | 80 ms |
| Orders | 120 ms |
| Recommendations | 200 ms |
| Notifications | 60 ms |
| Total, in sequence | 460 ms |

Two complaints arrive. The page is slow, and since the audit write became asynchronous its rows have `user = null`.

### First attempt

```java
// BROKEN
CompletableFuture<Profile> profile = CompletableFuture.supplyAsync(() -> profiles.get(userId));
CompletableFuture<List<Order>> orders = CompletableFuture.supplyAsync(() -> orderClient.recent(userId));
// ... two more
```

The page time falls to about 200 ms in a test with one user. In production, three things go wrong:

- The four client spans are not under the request in the trace, because the common pool has no context.
- Token relay fails with 401, because the HTTP client interceptor reads the `SecurityContext` on the worker.
- On a pod with 4 cores the common pool has 3 threads. At 20 requests per second, 80 blocking calls per second wait for those 3 threads.

The third point is arithmetic. The four calls add up to 460 ms of blocking per request. At 20 requests per second that is 9.2 seconds of blocking per second, so about 9.2 calls are in progress on average. Three threads cannot serve that, and the queue grows without end.

### Solution

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    r([GET /dashboard]) --> f(fanOutExecutor<br/>virtual + context)
    f --> p(Profile)
    f --> o(Orders)
    f --> rec(Recommendations<br/>limit 30)
    f --> n(Notifications)
    r --> a(auditExecutor<br/>2 threads, queue 1,000)
    a --> db(Audit table)

    class r io
    class f,a mathOp
    class p,o,n req
    class rec train
    class db base
```

The fan-out waits on I/O, so it gets virtual threads. The audit write needs a connection, so it gets a small pool with a queue.

```java
@Configuration(proxyBeanMethods = false)
@EnableAsync
@EnableResilientMethods
class DashboardExecutors {

    // spring.task.execution.propagate-context=true makes both builders add the decorator.
    @Bean(defaultCandidate = false)
    SimpleAsyncTaskExecutor fanOutExecutor(SimpleAsyncTaskExecutorBuilder builder) {
        return builder.virtualThreads(true).concurrencyLimit(200).threadNamePrefix("fanout-").build();
    }

    @Bean(defaultCandidate = false)
    ThreadPoolTaskExecutor auditExecutor(ThreadPoolTaskExecutorBuilder builder) {
        return builder.corePoolSize(2).maxPoolSize(2).queueCapacity(1_000)
            .threadNamePrefix("audit-").build();
    }
}

@Service
class DashboardService {

    private final AsyncTaskExecutor fanOut;
    // clients omitted

    DashboardService(@Qualifier("fanOutExecutor") AsyncTaskExecutor fanOut) {
        this.fanOut = fanOut;
    }

    Dashboard load(long userId) {
        var profile = fanOut.submitCompletable(() -> profiles.get(userId));
        var orders = fanOut.submitCompletable(() -> orderClient.recent(userId));
        var notes = fanOut.submitCompletable(() -> notifications.unread(userId));
        var recs = fanOut.submitCompletable(() -> recommendations.forUser(userId))
            .completeOnTimeout(List.of(), 300, TimeUnit.MILLISECONDS)   // optional part of the page
            .exceptionally(e -> List.of());
        return new Dashboard(profile.join(), orders.join(), notes.join(), recs.join());
    }
}

@Service
class AuditService {

    // The user is business data here, so it is an argument.
    @Async("auditExecutor")
    public void record(String user, String action) {
        jdbc.sql("insert into audit (username, action, at) values (:user, :action, now())")
            .param("user", user).param("action", action).update();
    }
}
```

### Checks

| Check | How |
|-------|-----|
| Context reaches the workers | A test asserts user and trace id on each executor |
| The fan-out does not overload a service | `@ConcurrencyLimit(limit = 30, policy = REJECT)` on the recommendations client |
| Audit keeps up | Alert on `executor.queued` for `auditExecutor` above 500 |
| A deploy does not lose audit rows | `await-termination-period: 20s`, below the pod's grace period |

### Discussion points

- **What is the new response time?** About 200 ms, the slowest call. The gain comes from overlap, not from virtual threads. A platform pool of the correct size gives the same result at this load.
- **Is an in-memory audit queue acceptable?** Not for a regulated audit. A crash loses up to 1,000 rows. Then write the audit row in the business transaction, or use an outbox.
- **Why not `StructuredTaskScope`?** It cancels the sibling calls when one fails, which this code does not do. Check its status in your JDK first, and note that its forks do not copy `ThreadLocal` context. The [Loom page](../../java/structured_concurrency_and_loom/structured_concurrency_and_loom.md) covers it.
- **What changes when a service is split out of the monolith?** Local calls become remote calls, so context moves from thread locals to headers. See [Extracting a service from a Modulith](../case_studies/design_modulith_to_microservices_extraction.md).

---

## Related / See Also

- [Spring Events and Scheduling](../spring_events_and_scheduling/spring_events_and_scheduling.md): `@EventListener`, `@Scheduled`, and ShedLock
- [Spring Transactions](../spring_transactions/spring_transactions.md): thread-bound transactions and connection hold time
- [Spring Security Architecture](../spring_security_architecture/spring_security_architecture.md): `SecurityContextHolder` and its strategies
- [Observability and Tracing](../observability_and_tracing/observability_and_tracing.md): the Observation API and Reactor context
- [Spring Performance](../spring_performance/spring_performance.md): Tomcat, HikariCP, and JVM tuning
- [Spring Data JDBC and JdbcClient](../spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md): short, explicit SQL inside a transaction
- [Structured Concurrency and Loom (Java)](../../java/structured_concurrency_and_loom/structured_concurrency_and_loom.md): carriers, pinning, and scoped values
- [Connection Pool Management (Database)](../../database/connection_pool_management/connection_pool_management.md): pool sizing
- [Upgrading a fleet to Boot 4](../case_studies/design_boot4_fleet_upgrade.md): when to turn on virtual threads in an upgrade
