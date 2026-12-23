# Clips, stills and page faults: java

Source: `src/main/java/com/rutik/systemdesign/java/`. Paths below are relative to it.
Strength: A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. A clip with an owner elsewhere is only named here.

## annotation_processing/annotation_processing.md

### Clips
- **generated-file-starts-a-new-round** (B): javac runs the processors again over the files that they wrote, until one round writes nothing, then one final round (the state diagram shows most of it).

### Page faults
- 5 "Walk one example": the row "@Builder -> UserBuilder.java (diagram above)" has D = 2 and 4 rounds. One generated file is D = 1 and 3 rounds. The diagram shows two files (Generated1, Generated2), not a builder.
- 5: "A processor that emits the same file on every round never converges ... D is unbounded" contradicts 3.5 "Generating the same file twice in one compilation is an error (`FilerException`)". The second write fails at once.
- 6.4: "A field that does not match generates a *compile error*" but 14 says to "Configure `unmappedTargetPolicy = ReportingPolicy.ERROR` so any unmapped target property is a compile error". The default is a warning (needs source). Same claim in the MapStruct Q&A.
- 14 code comment: "Native image: UnsatisfiedLinkError-style failures" for missing reflection data looks like the wrong error type (needs source).

## aot_startup_and_class_data_sharing/aot_startup_and_class_data_sharing.md

### Clips
- **each-rung-takes-a-bar-away** (B): startup is a row of bars (load, verify and link, static init, warm up), and default CDS, AppCDS, AOT cache, and profiles each remove one (the ASCII diagram "Where the startup clock goes" shows it as copies).
- **stale-cache-says-nothing** (B): a jar version changes, the JVM drops the cache, startup goes 2.6 s to 6.1 s and the 30 s health check stays green.
- **cache-holds-only-what-training-touched** (B): an empty database in training leaves about 400 classes to load on the first real request (11% gain, then 43% with seeded data).

### Stills
- 14, after step 6: bars of startup time: baseline 8.41 s (11,847 classes from disk), `--selftest` training 7.02 s (about 3,100), AppCDS 5.62 s (about 5,900), representative training 3.14 s (about 240).

### Page faults
- 6 "Broken": "The cache was generated in a nightly job. Ten weeks later a routine dependency bump changed `jackson-databind`" contradicts War Story 1: "Ten weeks after a `jackson-databind` bump, a service's startup had regressed".
- 6 and War Story 1: a nightly job would build a matching cache the next night, so four months of rejection does not follow from the story (doubt).
- 6 code comment blames layer order ("baked in an earlier layer than the dependencies"), and 13 rule 5 repeats it. Layer order does not change a file. The cause in the text is the nightly schedule.
- 6 invalidation table: "CPU/ISA mismatch ... invalidates" the cache, and the row below says a CPU feature difference drops "AOT code only ... classes and profiles still load". Say which JDK each row is for (needs source).
- 13 CI recipe greps for `shared objects file` but turns on only `-Xlog:aot`; the page says that text comes from `-Xlog:class+load`. The `Loaded .* classes from AOT cache` line needs source.
- 14: step 4 gives 3.94 s (-53%) for representative training, and the step 6 table gives 3.14 s for the same setup (63%). Step 5 says "3.9 s in CI".
- 4.2: "The single most useful row to internalise is the last column." Column, not row.
- 7: "4.1.1 is only the docs-site version selector, not a stated minimum" is an author note left in the page.

## build_tools_maven_gradle/build_tools_maven_gradle.md

### Clips
**two-caches-two-phases** (A)
- Place: 6.11, "Gradle's configuration cache vs. the build cache" (also 6.7)
- Idea: each run builds the task graph first and runs tasks second, and each of the two caches skips only one of the two parts.
- Rests on: "The **configuration cache** instead reuses the *configuration phase itself*"
- Steps: 1 two blocks: configure (read all scripts, make the graph) and execute (tasks). 2 first run: both do all work, 48 s. 3 one file changes: only stale tasks run, the rest UP-TO-DATE, 9 s, configure runs again. 4 clean checkout: task outputs come from the build cache, 2.1 s, configure still runs. 5 turn on the configuration cache: the graph is stored. 6 next run: configure is skipped. 7 a task reads `project` while it runs: the stored graph has no such value, the build fails. 8 fix: the value goes into an `@Input` at configure time.
- Numbers: 48, 9, 2.1 s from 6.7. No time is given for the configuration phase, so show none.
- Diagram: adds to the flowchart "configuration phase builds the graph". Keep it.

- **two-rules-two-winners** (B): one graph with two versions of common-utils, Maven takes 1.0.0, Gradle takes 2.4.0, and each breaks a different caller at run time (the ASCII tree in 5 shows most of it). Same idea: `python` or `typescript` dependency pages, if any.
- **undeclared-input-serves-old-output** (B): a task reads a variable that it did not declare, the hash stays the same, and the cache returns the output of the old value.
- **one-snapshot-name-three-jars** (B): three pipeline stages ask for `1.4-SNAPSHOT` and get three different builds.

### Stills
- 6.5: before and after of shading: two jars with `ImmutableList.class` at one path (one is lost), then relocation gives each its own path. Show the `META-INF/services` files joined by the transformer.
- 6.4: graph `common` to `service-a` to `service-b`, next to the `<modules>` list order (service-b, common, service-a).
- 6.10: source POM (4.1.0, plugins, parent) to build, and the flat consumer POM (4.0.0) to Maven Central.

### Page faults
- 14: Maven keeps one version of one artifact (section 1: "collapse that graph to one version per artifact"), so one module's shade step cannot see both Guava 19.0 and 33.2.1. "merged both Guava class trees into one" needs a second, pre-shaded module that the page does not show.
- 14: the fix relocates `<pattern>com.google.common</pattern>`, which moves all Guava classes and references, yet the output shows 1842 unrelocated Guava 19.0 entries and says only the HTTP client references the relocated copy.
- 14 design 3: "both Guava versions in `dependencyManagement`" cannot be done, one artifact has one managed version.
- 6.5, 10 and 14: "the last one the plugin processes silently overwrites the other". The shade plugin may keep the first copy and warn (needs source).
- 6.2: the default lifecycle table and "full 22-phase list" omit `process-test-classes`; Maven has 23 (needs source).
- 6.3 and 6.9: the `omitted for conflict` line and the second `common-utils` leaf show only with `-Dverbose` (needs source).
- 5: `h` is "the fraction of task executions served from the cache", but the blend `h x 2.1 + (1 - h) x 48` uses it as the fraction of whole builds.
- 10 pitfall 5 says `provided` may not reach your own test sources; the 4.2 table says `provided` is on the test classpath. Only `compileOnly` behaves as the pitfall says.
- 5 Gradle flowchart: no edge from `classes` to `compileTestJava`, so tests look independent of main code.

## bytecode_and_classfile/bytecode_and_classfile.md

### Clips
**first-call-builds-the-link** (A)
- Place: 5 "invokedynamic - Bootstrap-Method Linkage", and 6 "invokedynamic Deep Dive"
- Idea: a call site starts with no target, the first call runs a factory that makes the class and the link, and every later call goes straight there.
- Rests on: "The first execution runs the bootstrap method (BSM), which manufactures the implementation and returns a `CallSite`"
- Steps: 1 `Runnable r = () -> ...` in the class file: a call with no target and a private method with the body. 2 first call: the JVM goes to the bootstrap method. 3 it reads its arguments in the class file. 4 it makes a hidden class that calls `lambda$main$0`. 5 it returns a CallSite, the site is linked. 6 second call: straight to the target, the factory stays grey. 7 nothing was in the JAR for the lambda class.
- Numbers: none needed beyond first and later calls.
- Diagram: replaces the flowchart "invokedynamic #idx unlinked call site" (keep every label).
- Same idea elsewhere: `functional_programming` or `java8_features` lambda sections; `cs_fundamentals` first-call-asks-for-the-way is the linker form.

- **two-values-on-the-stack** (B): `iload_1`, `iload_2`, `iadd`, `ireturn` move values from slots to the operand stack and back to one (the ASCII step table shows it).
- **wide-constant-shifts-every-index** (B): a `long` takes two index numbers, so a parser that counts by one files every later entry one too low and reads past the pool.

### Stills
- 6 "BROKEN to FIX": a method before and after an added branch, with the `StackMapTable` frame at each jump target and the missing frame marked.

### Page faults
- 6 `javap` dump: the pool has 8 entries and no `add`, `(II)I`, or `Code` Utf8, so it cannot hold the method `add` that the dump shows. The 8-entry walk in 5 (58 bytes, byte 68) rests on it.
- 6: the source is `class Adder` (not public), but the dump says `public class Adder` with `ACC_PUBLIC`. Flags would be `ACC_SUPER` only. Same in the byte layout (0x0021).
- 5: the byte layout has `constant_pool_count` 31 with this_class #7 and super #2; the walk below says Adder has count 9.
- Case study "Broken first attempt" and attach text: the `AgentBuilder.Default()` code sets no redefinition strategy, so loaded classes are not retransformed on attach (needs source).
- 5 agent sequence diagram: "transform(...) again with current bytes". Retransform starts from the original class file bytes (needs source).
- Interview discussion: "Why does `@Advice` avoid runtime reflection while `MethodDelegation` doesn't?" but the answer says delegation is a normal method call, not reflection.
- 10 War Story 2 and 2 "each `mock()` may spin a new class": Mockito reuses one generated class per type, and Q16 says the default maker makes no subclass (needs source).

## case_studies/case_studies.md

No clips and no stills: an index of the case studies with a dependency tree and an order flowchart already.

## case_studies/cross_cutting/backpressure_and_bounded_resources.md

### Clips
**a-new-thread-each-time-no-brake** (A)
- Place: 10, "Pitfall 6 - CallerRunsPolicy with virtual threads" (also Q14)
- Idea: blocking the submitter slows intake only when submitters are few; with one new virtual thread per request nothing upstream feels it.
- Rests on: "the runtime mints a fresh virtual thread for the next request regardless of how many are blocked"
- Steps: 1 a fixed pool of 200 submitters, a full queue behind it. 2 one runs the task itself: 199 left to take requests. 3 more do the same, new requests wait outside. 4 start again with virtual threads. 5 one blocks, a new one appears for the next request. 6 blocked threads pile up. 7 the heap or the DB pool fails. 8 fix: a Semaphore at the door, requests over the limit wait there.
- Numbers: 200 and 1/200 from the text.
- Diagram: none for this case, new.
- Same idea elsewhere: `structured_concurrency_and_loom`, `concurrency` virtual threads, `spring` virtual threads. Related: backend caller-runs-moves-the-line.

- **slow-pool-ends-in-a-rebalance** (B): 10 connections where 100 are needed, the loop stops calling `poll()`, the group drops the consumer and the rest get its load. Close to hld rebalance-stops-the-group.
- Owned elsewhere: backend caller-runs-moves-the-line (5, first flowchart); hld full-queue-slows-the-sender (5, pipeline of three buffers).

### Stills
- 6 "Sizing a thread pool": one request of 200 ms as 10 ms CPU and 190 ms wait, then 100 threads and 5 busy cores of 8.

### Page faults
- 10 Pitfall 1 says a 2 GB heap is gone "in roughly 3 minutes" at 10,000 tasks/s; Q2 says at the same size and rate "the heap exhausts in seconds".
- Q8: "If permits become negative (via `release()` without `acquire()`)". A release adds a permit, it cannot make the count negative.
- 14 code: `release()` calls `pool.put(conn)` without catching `InterruptedException`, so it does not compile.
- 9 "Do NOT use blocking queues when" then advises a `BlockingDeque`; its last bullet says unbounded growth "is acceptable for a SHORT burst" and "never acceptable" in one sentence.
- 6 HikariCP comment rounds the formula's 17 up to 20, but Q4 says going over that formula makes throughput worse.
- 4.4: `submit()` blocks "if all subscribers are behind". It blocks when any one subscriber's buffer is full (needs source).
- 5 and 7: the thread that runs a `CallerRunsPolicy` task is called the Tomcat connector thread and blocks accepts. A servlet's submitter is a request worker thread (needs source).

## case_studies/cross_cutting/benchmarking_with_jmh.md

### Clips
- **unused-result-is-deleted** (B): the JIT sees that nobody reads the hash, removes the call, and the score drops from 3 ns to 0.1 ns; returning the value or a Blackhole keeps it.
- Owned elsewhere: cs_fundamentals one-writes-all-other-copies-die (14, one counter and more threads).

### Stills
- 14: line chart of ops/s by threads: 215M, 82M, 31M, 8.5M, 10M, 7.6M at 1, 2, 4, 8, 16, 32.

### Page faults
- 3 says JMH warm-up defaults are 5 iterations of 10 seconds; Pitfall 4 says "up from default 5×1s".
- 3 says C2 starts at 5,000 and calls 10,000 the old limit; Q1 says C2 needs "~10,000 invocations".
- 14 says "peak throughput is at **1 thread**" for the `AtomicLong` bucket; Q8 says its curve "often peaks at 4–8 threads".
- 10 Pitfall 3: both threads write both counters, so the "broken" code shows true sharing, not false sharing.
- 5 flowchart: warm-up and fork are two branches that join at measurement. Each forked JVM runs warm-up and then measurement.
- 6 LRU benchmark: the comment says "Zipf-like", the code picks keys uniformly.

## case_studies/cross_cutting/concurrency_memory_visibility_primitives.md

### Clips
None new. Owned elsewhere:
- cs_fundamentals address-given-out-before-the-house-is-built (5 producer and consumer chain, 6 double-checked locking).
- cs_fundamentals both-looked-before-the-news-arrived (6 Dekker, Q15, Q16).
- cs_fundamentals two-counters-on-one-line (6 and 10 false sharing).
- cs_fundamentals odd-number-means-look-again (Q13 StampedLock optimistic read, a close form).
- backend name-tag-left-on-the-worker (10 Pitfall 5 ThreadLocal).

### Page faults
- Q1: an access without happens-before makes behaviour "undefined"; 1 and Q11 say Java has no undefined behaviour.
- 5 first flowchart: both threads feed one "Store buffer (per-core)". A per-core buffer is not shared, and the reader does not read through the writer's buffer.
- 6 heading "Broken (Java 1–4 without volatile)": the code without `volatile` is broken on every Java version.
- 4.5 and Q9 say AArch64 gives `volatile` and acquire/release the same instructions; the SpinLock comment, the 8 table and 9 say acquire/release is cheaper than volatile on ARM.
- 6 false sharing "BROKEN": `@GroupThreads(2)` puts two threads on each counter, so true contention is mixed in. The heading names `-XX:+PrintCompilation`, which does not measure it.
- 4.5 and 7: `ConcurrentHashMap` and `ForkJoinPool` are said to use `VarHandle`; the JDK sources may use `jdk.internal.misc.Unsafe` there (needs source).

## case_studies/cross_cutting/jvm_tuning_and_gc_for_services.md

### Clips
- **big-object-skips-eden** (B): an object over half a region goes straight to old space and starts a young pause; a bigger region puts it back in Eden (4m to 16m, 2.3 MB object, 214 ms to 61 ms).
- **padding-eats-the-saving** (B): header shrinks 12 to 8 bytes; 2 int fields go 24 to 16, 3 int fields stay 24.
Owner for young/old object aging: `jvm_internals/` or `performance_and_tuning/` (doubt).

### Stills
- Section 6 container sizing: one bar of 4096 MiB: heap 3072, Metaspace 200, code cache 240, stacks 200, direct 256, GC 100, left 28.

### Page faults
- 6 tuning session: "G1 is meeting its own goal", but logged pauses 201.9 ms and 214.1 ms are over the 200 ms target.
- Q "When does G1GC fall back to a Full GC": "serial Full GC". G1 Full GC is parallel since JDK 10 (needs source).
- 4 matrix says SerialGC under 1.5 GB; 4 text says under ~1792 MB.
- Q Metaspace: "direct memory since Java 8". Metaspace is native memory, not direct memory.
- 6 AOT rung 5: "rungs 1+2 above collapse"; it means the two steps of rung 4.
- 14: heap sizing is said to stop cache entries from reaching Old Gen. A long-lived cache entry gets there anyway.
- 5: "object lifetime < 2 survivor copies" has no source on the page (default tenuring threshold is higher, needs source).
- 10 Pitfall 6: "the JVM never saw a healthy-looking heap coming close to its own limit" says nothing clear.

## case_studies/design_circuit_breaker_java.md

### Clips
- **window-drops-the-oldest-call** (B): the new result takes the oldest slot, the old one is taken off the count first, so the rate is never re-counted.
- **retry-knocks-on-an-open-breaker** (B): retry outside the breaker turns one refused call into 3.
Owned elsewhere:
- hld breaker-opens-and-tests (3 state diagram, Q1, Q8).
- hld slow-service-takes-all-threads (4.7, Pitfall 6 bulkhead, here with connections).
- cs_fundamentals ring-buffer-goes-round (4.3).

### Stills
- Section 4.6/4.7: nesting of bulkhead (50 permits), breaker, retry (2 attempts), client call; show where each refusal returns.

### Page faults
- 4.4: the thread that moves OPEN to HALF_OPEN probes without taking a slot; 3 more get slots. 4 probes, but Decision 3 says 3.
- 4.4: state becomes OPEN before `openedAt` is written. Another thread can read OPEN and call `openedAt.plus` on null (first trip) or on an old time.
- 4.5 and Pitfall 3: a negative probe count "never transitions to CLOSED". Closing counts successes, not probes, and the broken code never decrements.
- Runbook (a): "reduce `failureRateThreshold` to allow 1-in-3 probe failures". A lower threshold is stricter, and probes here trip on any failure.
- Runbook (a) calls `circuitBreaker.reset()`; the class has no such method.
- 3 flowchart: "HALF_OPEN to CLOSED" hangs under "threshold exceeded? yes".
- Pitfall 6: just under 4,000 calls, "each holding a connection from a 200-connection pool". At most 200 can hold one.
- Pitfall 2: rejected calls were "draining the `rejectedCalls` counter"; the counter goes up.

## case_studies/design_connection_pool.md

### Clips
**all-hold-one-and-want-one-more** (A)
- Place: War story 1
- Idea: each request keeps one connection and asks for a second. All connections are held by those who wait, so none comes back.
- Rests on: "each order request opens a new connection per line item while still holding the outer connection"
- Steps: 1 pool of 50, 50 requests. 2 each takes one. 3 pool is empty, DB idle. 4 each asks for a second and waits. 5 nobody can give one back. 6 50 ms pass, all fail. 7 fix: load all lines on the one connection. 8 50 requests, 50 connections, all served.
- Numbers: pool 50, 50 requests, 50 ms, up to 50 lines each (War story 1). Use 2 at a time per request, not 2,500 (see faults).
- Diagram: none on the page.
- Same idea elsewhere: `spring/` REQUIRES_NEW pool exhaustion, if it has it (doubt).

- **health-check-takes-all-connections-off-the-shelf** (B): the check drains the queue, so borrowers find it empty while idle ones are being tested.
- **two-threads-race-for-the-last-slot** (B): compare-and-set lets one take slot 10, the other goes to wait.
- **thread-cap-hid-the-pool-size** (B): 200 threads never open more than 200 of a pool set to 300; virtual threads open all 300.
Owned elsewhere:
- backend pool-serves-in-waves (3 data flow, 10).
- database slow-call-holds-the-connection and many-clients-one-server-connection (PgBouncer).

### Stills
- Section 3/4.1: decision path of `acquire`: free one in queue (validate), else below max (claim slot, create), else wait up to the timeout, then null.

### Page faults
- 4.4: `validateOrReplace` decrements `poolSize` when creation fails, then `healthCheck` decrements again. The count drops by 2, so the pool can pass `maxSize`.
- 3 flowchart: the pool creates and closes connections through the `ScheduledExecutorService`. In the code `acquire()` does it directly.
- War story 1: "~2,500 connections demanded". The inner borrow is returned on each loop turn, so at most 2 per request (100) at one time.
- War story 3: 19,991 threads wait on 9 connections at 5 ms per query (1,800/s), about 11 s each. With a 250 ms timeout they cannot be "successful peak traffic".
- War story 3 says waiters sat at 0 to 3 before the change; the 10 table says ~191 for platform threads.
- 4.3 and Q on `close()`: a parked thread can "receive a connection released by another thread", but after `closed` the release closes it and queues nothing.
- 1 says "no data loss"; `close()` also closes connections that are borrowed and in use.
- 6 FastList "removes from the tail first", "when resources close in the order they were opened". Tail-first helps the reverse order.
- 10: "~100 server connections" for 450 clients, then the hardware example says "~50 (5× multiplexing headroom)".
- 10 timeout: 30 ms of a 40 ms budget is called a 10% margin; it is 25%.
- Q1: "`LinkedBlockingQueue` is unbounded" (it takes a capacity), and the bound is "a compile-time impossibility" (it is a run-time limit).
- 2: HikariCP silently resets a timeout under 250 ms (needs source; the setter may throw).

## case_studies/design_di_container_java.md

### Clips
- **deepest-part-is-built-first** (B): `resolve` goes down the constructor parameters and builds on the way back, so `@PostConstruct` of a dependency runs first.
- **the-open-list-finds-the-circle** (B): A is open, B is open, A is asked again; the sequence diagram in 4.6 already shows it.
- **one-instance-forever-inside-a-singleton** (B): a prototype put into a singleton is made once; a `Supplier` makes a new one per call.
Owner for Spring's three-level early reference (Q8): `spring/`.

### Stills
- Section 4.5: object graph of the example (OrderService to PaymentGateway/StripeGateway to HttpClient; OrderService to InventoryService) with the build order.

### Page faults
- 3 component list names `LifecycleManager` and registration "with scope"; the code has no such class and the builder has no scope (all `singleton = true`).
- 9 Pitfall 1 and Q4 advise "scope = prototype"; this container cannot do it.
- 3 flowchart: "bindings: Map of Class to Binding"; the code keys by the string `type:name`.
- Q8 and Pitfall 2 say Spring allows circular references, with no word that Spring Boot 2.6+ refuses them by default (needs source).

## case_studies/design_event_bus.md

### Clips
**listener-gone-before-the-first-event** (A)
- Place: 4.2 WeakReference subscriber lifecycle
- Idea: the bus holds the handler only weakly. If no field holds it too, the collector takes it and the next event reaches nobody, with no error.
- Rests on: "an inline lambda `bus.subscribe(T.class, e -> doSomething())` stores the lambda only in the `WeakReference`"
- Steps: 1 `subscribe` with an inline lambda. 2 one dashed line from the bus to the handler. 3 post: it runs. 4 the collector runs: no solid line, so the handler goes. 5 post: nothing happens, no log. 6 fix: a field holds the handler. 7 collector runs: the handler stays. 8 the owner goes, then the handler goes.
- Numbers: none needed.
- Diagram: adds to "Subscription lifecycle" (subgraph 2).
- Same idea elsewhere: lld forgotten-listeners-pile-up is the opposite case (strong reference).

- **trace-id-stays-on-the-first-thread** (B): the value is set on the publisher's thread, the handler runs on a different one and reads nothing.
Owned elsewhere:
- lld one-throw-ends-the-loop (4.1), forgotten-listeners-pile-up (War story 1).
- hld slow-service-takes-all-threads (War story 2), full-queue-slows-the-sender (4.6).

### Stills
- Section 4.2/4.3: who holds what: map of type to list, list to entry, entry to handler by a weak line, subscriber field to handler by a solid line.

### Page faults
- 4.4 `subscribeIsolated` passes an inline wrapper lambda to `subscribe`, which holds it only weakly. The next collection removes the subscription: the bug of 4.2.
- War story 1: `this::capturePayment` handlers "accumulate" and charge 4 times, but this bus holds them weakly. The story needs a strong-reference bus.
- 5 row and Q "ScopedValue": a `ThreadLocal` value can leak between virtual threads on a reused carrier. A `ThreadLocal` belongs to the virtual thread, not the carrier.
- 4.6 uses `Semaphore(500)` to match the pool; 2 and 10 size it at 400.
- 10 queue sizing: 400,000 queued tasks and `CallerRunsPolicy`; the virtual-thread executor has no queue and no policy.
- 7 table calls Guava EventBus "unmaintained"; 6 says Guava remains maintained.
- 5 says the async path keeps priority order; the 7 benchmark table says async has no order across handlers.
- 1 promises priority order; `dispatch` sorts within one type only, so a supertype handler with priority 0 runs after a subtype handler with priority 5.
- 4.3: `unsubscribe` can remove from a list that a concurrent `subscribe` has already copied and replaced, so the handler stays.

## case_studies/design_low_latency_market_data_handler.md

### Clips
None new. Owned elsewhere:
- cs_fundamentals two-counters-on-one-line (4.3 padding, War story 1).
- cs_fundamentals address-given-out-before-the-house-is-built (4.4 publish order, War story 3).
- cs_fundamentals ring-buffer-goes-round (4.6 wrap). B idea on top of it: **writer-laps-the-slow-reader** (B): at 65,536 slots and 500,000 ticks/s the writer is back at an unread slot after 131 ms.

### Stills
- Section 4.1: byte strip of one slot: 0 timestamp (8), 8 instrument (4), 12 quantity (4), 16 price (8), 24 side, 25 flags, 26 venue (2), 28 to 32 pad. Add the wrong order that grows it (Q: side and flags before price).

### Page faults
- 1 and 8 say the record holds a local receive timestamp; the 4.1 layout has none.
- War story 1: a read every 100 ms by a monitor raised p99 from 2 to 3.5 us. Ten reads a second against 500,000 writes cannot cause that.
- 4.1/4.2 says each slot starts 32-byte aligned; the segment is allocated with 8-byte alignment.
- 4.6: the comment offers "drop-oldest (overwrite anyway)", but the code returns, so the newest tick is lost.
- 4.3: the fields are declared as padding between the cursors; the JVM does not promise field order (needs source).

## case_studies/design_lru_cache_java.md

### Clips
**evicted-node-comes-back-on-a-read** (A)
- Place: 4.5 ConcurrentLruCache
- Idea: a read finds a node without the list lock, another thread evicts it, then the read moves it to the front and breaks the list. A `linked` flag stops this.
- Rests on: "Relinking an unlinked node (its prev/next still dangle into the list) silently corrupts the chain"
- Steps: 1 map and list head, A, B, tail. 2 reader gets B from the map, not yet locked. 3 writer puts C, B is last, B is unlinked and leaves the map. 4 reader takes the lock. 5 no check: B's old arrows are written into the list. 6 the chain is broken. 7 with `linked` = false the move is skipped.
- Numbers: capacity 2 is `example`.
- Diagram: none for the list.
- Same idea elsewhere: cs_fundamentals use-moves-to-the-front shows the order only, not the race.

**two-reads-rewire-one-list** (A)
- Place: 4.1 Why LRU `get()` requires a write lock
- Idea: in access order a `get` moves a node. Two readers under a read lock change the same pointers at once and the list breaks.
- Rests on: "`get()` in LRU *modifies* the access-order list (moving the node to the head), so it is a write operation disguised as a read"
- Steps: 1 list of A, B, C. 2 `get(A)`: A goes to the end (one reader). 3 two readers under one read lock ask for A and B. 4 each changes `before` and `after`, taking turns. 5 one node drops out of the chain. 6 one lock for both: moves happen one after the other.
- Numbers: 53M ops/s at 1 thread, 15M at 32 (2) for the price of the lock.
- Diagram: none on the page.

- **two-loads-for-one-missing-key** (B): both miss, both call the loader, the second re-check keeps the first value.
Owned elsewhere:
- database, the InnoDB midpoint clip in the buffer pool page, for a scan that pushes hot entries out (War story 1; name to be checked).
- backend waiting-thread-leaves-its-carrier (War story 3).

### Stills
- Section 10 two-tier: L1 (500k keys, 250 MB), Redis (100M, 50 GB), DB; 100 req/s become 20, then 1.

### Page faults
- Q `getOrLoad`: "at most one DB call per key while all other threads wait". The code calls the loader outside the lock with no in-flight marker, so each thread that misses loads. Requirement "single-flight" is not met.
- War story 3 and 5: the "striped `ConcurrentLruCache` from §4.5" drops contention "by the stripe count". §4.5 has one `listLock` and no stripes, and every hit takes it.
- Q async loader: a queue of 100 tasks at 100 misses/s is 1 s of slack, not 10.
- 10 off-heap: a "G1 marking rate of roughly 1-2 GB/ms" is about 1000 times too high (needs source).
- 7: Guava Cache "~200k ops/sec" against 15M for one locked map (needs source).

## case_studies/design_rate_limiter_java.md

### Clips
**refill-writes-over-a-spent-token** (A)
- Place: 4.2 Lazy refill
- Idea: refill reads the count, a caller spends a token, refill writes its old sum back. The spent token is there again.
- Rests on: "any decrement landing between our get() and set() is silently erased"
- Steps: 1 count 5. 2 refill reads 5, adds 2. 3 a caller takes one: 4. 4 refill writes 7. 5 one token was given out twice. 6 with `accumulateAndGet` the add uses the value that is there: 4 plus 2 is 6.
- Numbers: 5, 2 are `example`.
- Diagram: none; fixes the data flow block in 3 (see faults).
- Same idea elsewhere: database lost-update-last-item has the same read then write.

- **clock-steps-back-refill-stops** (B): wall clock goes back 1.4 s, `elapsed` is negative, no tokens until the clock passes the old mark.
- **waiters-pile-up-with-no-cap** (B): 50,000 units/s come in, 50/s pass, each new one parks; a `Semaphore` of 600 holds the line.
Owned elsewhere:
- hld tokens-fill-the-bucket (1, 4.4), minute-edge-lets-double-through (Q fixed window).
- cs_fundamentals one-writes-all-other-copies-die (7, CAS against monitor).
- hld full-queue-slows-the-sender (War story 4).

### Stills
None. The 3 and 10 tables and diagrams carry the structure.

### Page faults
- War story 3: a 1.4 s step back "90 seconds later" caught up. It catches up after 1.4 s, as 4.5 says for its 1.2 s step. The 86 s and 8,600 calls rest on it.
- War story 3: a 25-token burst at 100 req/s drains "about 4 seconds in". It is 0.25 s.
- 5 table: `SCALE (1_000_000)`; the code uses 1,000,000,000 and Q `SCALE` says 1,000,000 never refills.
- 3 data flow: the winner does `tokens.set(min(max, current + earned))`, the lost update that 4.2 calls a bug.
- 3 two-tier flowchart: the request goes to both limiters side by side; the text has the local one shed first.
- 2 config is 11.6 tokens/s; the constructor takes `long tokensPerSecond`.
- Q leaky bucket: Guava `acquire()` returns "the wait time rather than blocking"; 6 says it blocks and returns the time slept.
- War story 4: "roughly 50,000 waiting at any moment" and a backlog that "grew without limit".

## case_studies/design_snowflake_id_generator_java.md

### Clips
**restored-machine-repeats-its-numbers** (A)
- Place: 9 pitfall 6, last Q in 11
- Idea: a restore takes the clock and the saved last time back together, so the clock check sees nothing and old IDs come out again.
- Rests on: "The clock and the process memory both return to the moment of the snapshot, so `lastTimestamp` goes back too."
- Steps: 1 clock and `lastTimestamp` move on, IDs go to the DB. 2 a snapshot is taken at time T. 3 more IDs go to the DB. 4 restore: clock and `lastTimestamp` are both T. 5 `now < lastTimestamp` is false. 6 the same IDs come out, the DB holds them already. 7 with a new node id they differ.
- Numbers: 90 s (last Q).
- Diagram: none.
- Same idea elsewhere: not the finished `id-clock-steps-back`, where the memory stays and the check fires.

- **spinning-wait-keeps-the-carrier** (B): a spinning virtual thread stays on its carrier, a sleeping one steps off.
Owned elsewhere:
- hld id-clock-steps-back, made (4.1, Decision 4, Runbook 1).
- hld two-nodes-one-number (pitfall 2, Runbook 2).
- hld next-block-before-the-first-is-empty (Decision 6).
- cs_fundamentals both-looked-before-the-news-arrived (4.2).

### Stills
None. The bit layout in 2 is enough.

### Page faults
- 4.1 class is `final`, the clock-test Q says to override `currentTimeMs()` "in a test subclass".
- 2 and the 3 diagram: `sequence (AtomicLong)`, lock-free. The code is `synchronized` with a plain `long`.
- 4.2 fix: "use a `LongAdder`/`AtomicLong` ... (see §4.3)". 4.3 is striped locks, and `LongAdder` cannot hand out unique numbers.
- Pitfall 3: `"90071992"` and `"90072000"` have the same length, so text order equals number order. A signed long has 19 digits at most, not 20.
- Pitfall 5: "1 split per ~100 rows instead of ~1 per 4000 rows" against 10, both orders split "once per 80 inserts".
- Pitfall 2 and Q same worker ID: "1 in 4096". Each generator starts every ms at sequence 0, so two nodes that write in one ms collide.
- Runbook 4: a later epoch makes new IDs smaller than old ones and they repeat old values in time, not one "transition millisecond". Option (b) also makes new IDs smaller.
- Pitfall 4: one `synchronized` generator lets one thread spin at a time, not every carrier. The fixed method throws `InterruptedException`, which `nextId()` does not declare.
- 4.3 says the monitor is a bottleneck over 500k IDs/s; the max-throughput Q says the lock is not the limit below 4.096M.
- Decision 1: "stripe IDs not interleaved by time". The time is in the high bits.
- Decision 2: a 2020 epoch "halves" the time value. It takes away about 50 of 56 years.
- 4.5 `ordinal % 32`: pods 0 and 32 get one worker id.

## case_studies/design_structured_concurrency_aggregator.md

### Clips
**siblings-run-on-after-the-timeout** (A)
- Place: 4.5 Broken and Fixed, War story 1
- Idea: with plain futures one timeout ends the handler and the other calls run on; a scope stops all of them before the block ends.
- Rests on: "`stockFuture` and `revFuture` are never cancelled"
- Steps: 1 handler starts price, stock, reviews. 2 it waits for price. 3 300 ms pass, it leaves with an error. 4 stock and reviews still hold their connections. 5 same three in a scope. 6 the time limit hits, each gets an interrupt. 7 the block ends when all are gone.
- Numbers: 300 ms, pool 50.
- Diagram: adds to the sequence in 3, which shows the hedge only.
- Same idea elsewhere: structured_concurrency_and_loom (this section); backend cancelled-request-still-runs is one call, not siblings.

- **stop-signal-goes-down-the-tree** (B): the outer time limit interrupts the inner `join()`, which cancels both regions (4.6).
- **binding-gone-when-the-late-task-runs** (B): `run()` returns, the detached task reads the `ScopedValue` and throws (War story 2).
Owned elsewhere:
- hld littles-law-shop (2).
- backend second-copy-after-a-short-wait (4.3, hedge).

### Stills
None.

### Page faults
- 4.2 and 4.3 comments: the others are stopped "before join() returns". The failure Q says `close()` is where the scope waits for them to end.
- War story 1: a leaked reviews call still ends at its normal speed, so it cannot by that fill the reviews pool. The slow recommendation calls are the ones that pile up.
- 4.5: "the executor's queue" creeps. A virtual-thread-per-task executor has no queue.
- Leak Q and 8 chaos test: a leaked virtual thread blocked on I/O holds no carrier, and `VirtualThreadSchedulerMXBean` has no count of live threads. Neither check sees it.
- 3 flowchart: replicas A and B sit in the one all-succeed scope with a "whichever won" merge. One scope has one policy (War story 5); 4.6 nests them.
- 4.4: `for (var subtask : scope.join())` over a JDK 25 `Stream` does not compile, and a timeout may throw there (needs source).
- 4.7: a stale `ThreadLocal` value if the executor "reuses a carrier". The value is held by the virtual thread, not the carrier.
- Q calls War story 6 a "`ScopedValue`-bound hedge"; the story has no `ScopedValue`. War stories run 1, 2, 6, 3, 4, 5.

## case_studies/design_thread_pool_java.md

### Clips
- **shutdown-wakes-only-the-idle** (B): `shutdown()` can lock and interrupt only parked workers, `shutdownNow()` interrupts all and hands back the queue (4.3).
Owned elsewhere:
- lld queue-fills-before-the-pool-grows (4.4, pitfall 2).
- lld parents-wait-for-children-in-the-queue (pitfall 5, Q5).
- java backpressure page a-new-thread-each-time-no-brake (pitfall 4, Q13).

### Stills
None.

### Page faults
- 3 state diagram: SHUTDOWN goes to STOP and RUNNING only to SHUTDOWN. An empty pool goes SHUTDOWN to TIDYING, and `shutdownNow()` goes RUNNING to STOP.
- Pitfall 2: the pool stayed at 4 "even at 100% queue fill because `LinkedBlockingQueue(500)` was still offering space". A full one refuses, and the pool grows. The fix, `ArrayBlockingQueue`, behaves the same.
- Pitfall 4 and Q13: admitted requests had a p99 of 240 ms. With 1,000 queued ahead and 500 done each second they wait about 2 s.
- 10: a DB connection is held "for only its 10ms of query time". In the same example 10 ms is CPU and 190 ms is DB wait.
- 4.2: if the state check under the lock fails, the code still starts the thread and returns true.
- Q11: `tryAcquire(200ms)` does not delay a normal task's try, so high tasks get no first turn.
- Q5: a thread in `Future.get()` with no timeout is `WAITING`, not `TIMED_WAITING`. The list jumps from (3) to (5).

## collections_internals/collections_internals.md

### Clips
- **doubling-splits-a-bucket-in-two** (B): at 16 to 32 each entry of bucket 1 tests the bit worth 16 and stays or goes to 17 (5, Q3).
- **dead-keys-pile-up-in-the-deque** (B): a `get` adds back a key that eviction just took, or two gets add it twice (14 stage 3).
Owned elsewhere:
- cs_fundamentals full-array-doubles (5, ArrayList).
- cs_fundamentals all-keys-one-slot (war story 1, hash flood).
- cs_fundamentals use-moves-to-the-front (5, LinkedHashMap).
- lld remove-trips-the-cursor-check (Q9, Q18).

### Stills
- 6 ConcurrentHashMap: a table with one empty bin (CAS), one full bin (lock on the head node), and a reader that takes no lock.

### Page faults
- 14 pitfall 2: about 10,000 adds cost "~30 reallocations". The walk in 5 shows 18.
- 14 stage 3: `recency.remove(key)` walks up to 200,000 nodes on each read, so "lock-free reads" at 85,000 ops/s does not fit. The code is not "sharded", and Caffeine is not "sharded LRU".
- 6 ConcurrentHashMap comment: "each segment tracks count". Q16 says Java 8 has no segments and uses counter cells.
- 6 PriorityQueue comment: "1-indexed, root at index 1... actually 0 in Java".
- 6 load factor: P(3+) "≈ 0.05"; the walk gives 0.0405.

## concurrency/concurrency.md

### Clips
**lock-losers-wait-in-line** (A)
- Place: 6 AQS internals, Q19
- Idea: one number says who holds the lock; each thread that loses joins a line, sleeps, and the release wakes the next one.
- Rests on: "if it fails, the thread is added to the CLH queue tail and parked"
- Steps: 1 state 0, line empty. 2 T1 swaps 0 to 1, it owns. 3 T2 fails, joins the tail, sleeps. 4 T3 joins behind. 5 T1 locks again: state 2. 6 two unlocks: state 0. 7 T2 is woken, swaps 0 to 1, leaves the line. T3 stays.
- Numbers: state 0, 1, 2 from 6.
- Diagram: none for AQS.
- Same idea elsewhere: cs_fundamentals free-lock-needs-no-kernel is the path with no waiter.

- **permit-waits-for-the-sleeper** (B): `unpark` before `park` is kept, `notify` before `wait` is lost (Q17).
- **old-load-removes-the-new-future** (B): a timed-out load is removed, a new one is added, then the old one ends and removes it (14).
Owned elsewhere:
- lld queue-fills-before-the-pool-grows (4.2, Q4, war story 2), parents-wait-for-children-in-the-queue.
- cs_fundamentals address-given-out-before-the-house-is-built (Q3), flag-changed-but-nobody-looks (volatile), woken-but-the-box-is-empty (Q16), same-address-other-story (ABA), readers-never-leave-a-gap (5 RW lock), odd-number-means-look-again (Q13 optimistic read), middle-one-holds-up-the-top-one (Q18), both-step-aside-forever (war story 4), empty-core-takes-the-oldest-task (Q9), one-writes-all-other-copies-die (LongAdder).
- backend name-tag-left-on-the-worker (Q10).
- hld cache-stampede-one-refill (14).

### Stills
- 3 Amdahl: `xychart-beta` of speedup against cores for S = 0.10 and 0.05 (1.00, 1.82, 3.08, 4.71, 6.40, 8.77 for S = 0.10; 5.93 at 8 cores for 0.05).

### Page faults
- 5 RW lock diagram: D is blocked, "prevents reader starvation". It prevents writer starvation, as the text below says.
- 6 LockSupport example: `unpark(worker)` then `LockSupport.park()` "returns without blocking". The permit went to `worker`; the calling thread blocks.
- 6 AQS: `SynchronousQueue` and `FutureTask` are listed as built on AQS. Neither is.
- 14 `computeIfAbsent` with `whenComplete(remove)`: a load that ends at once runs `remove` inside the mapping function (recursive update), and the done future can stay in the map.
- 14 `whenComplete` uses `remove(k)`, so after a timeout an old load can remove the newer future.
- 14: p99 of "10ms query + future wake = ~70ms" does not add up.

## core_language/core_language.md

### Clips
- **equal-keys-land-in-two-buckets** (B): `equals` without `hashCode`, the second equal key looks in another bucket and gets null (6, Q1).
- **changed-key-is-lost-in-its-old-bucket** (B): a field changes after `put`, the hash moves, the entry does not (14 pitfall 3).
- **queued-callback-keeps-the-outer-alive** (B): a queued inner object holds `this$0`, so the collector cannot free the outer one (5, war story 2).
Owned elsewhere:
- lld base-constructor-calls-child-too-early (Shape and Circle, 6 and Q17).

### Stills
None.

### Page faults
- Q JEP 513: `this` "may still be used to pass along as a value". The prologue cannot use `this` at all (needs source).
- Q17: a further subclass's fields "are still uninitialized". It can set them in its own prologue, which runs before the upper ones.
- War story 2: a request-scoped servlet, "thousands of servlet instances". A container keeps one instance of each servlet.
## design_patterns_in_java/design_patterns_in_java.md

### Clips
- **buffer-inside-or-outside-the-unzip** (B): swap the two wrappers and the buffer holds packed or unpacked bytes (9).
- **one-owner-thread-takes-the-requests-in-turn** (B): callers get a `Future` at once, one thread changes the balance (6 Active Object).
Owned elsewhere:
- hld saga-undoes-backwards (14).
- lld undo-redo-two-stacks (Q14), one-throw-ends-the-loop and forgotten-listeners-pile-up (14, war story 2), shared-buffer-mixes-two-searches (14 mutable Strategy), lazy-moves-the-failure (6 holder).
- cs_fundamentals address-given-out-before-the-house-is-built (6 DCL).

### Stills
None.

### Page faults
- 4.1 and Q4: Factory Method is "subclasses override" to pick the class, and the example is the static `Calendar.getInstance()`.
- 14 intro: a new price modifier touches "exactly one class and zero call sites". `placeOrder` builds the decorator chain by name.

## exceptions_and_io/exceptions_and_io.md

### Clips
**file-bytes-that-never-enter-your-program** (A)
- Place: 6 FileChannel, zero-copy
- Idea: a read and write loop carries each piece up into the program and down again; `transferTo` leaves it in the kernel.
- Rests on: "it means they never enter your process"
- Steps: 1 disk, page cache, your buffer, disk. 2 the loop reads 8 KB into the page cache. 3 copies it up to your buffer. 4 copies it back down. 5 writes to disk. 6 this repeats 131,072 times. 7 one `transferTo` call: the bytes go disk, cache, disk. 8 counts side by side.
- Numbers: 1 GB, 8 KB, 262,144 syscalls to 1, 4 copies to 2.
- Diagram: adds beside the text block "Copying a 1 GB file three ways".
- Same idea elsewhere: none in the lists so far.

- **close-runs-backwards-and-errors-ride-along** (B): r2 closes before r1, the body error stays first, close errors hang on it (5, Q4).
- **thrown-in-submit-stays-in-the-future** (B): `FutureTask` keeps the error, no handler fires, only `get()` sees it (6, Q14).
- **too-many-file-events-become-one-overflow** (B): 512 pending events are dropped and one OVERFLOW is left (6).

### Stills
- 6 uncaught handler: two paths, `execute` to the handler, `submit` into the `Future`.

### Page faults
- 14: only `ENTRY_MODIFY` is registered, and the operator updates by "atomic rename", which raises `ENTRY_CREATE`.
- 14: `load` can throw `ConfigNotFoundException`, the loop catches only `ConfigParseException`, so the watch thread ends.
- 14: a half-written properties file loads with no error, so "a bad file must not blank out live config" does not hold for it.
- War story 5: a field added "without updating `serialVersionUID`" gave `InvalidClassException`. With a declared, unchanged id an added field is compatible. It fails when none is declared.
- Q12: `WatchService` uses FSEvents on macOS. The JDK polls there (needs source).

## foreign_function_and_memory_api/foreign_function_and_memory_api.md

### Clips
- **close-the-arena-and-every-segment-dies** (B): three segments, one close, a later `set` throws (5, pitfall 1).
- **stride-short-by-the-tail-pad** (B): element 0 reads right, each later element drifts by 4 bytes (pitfall 3, 14).
- **c-sort-calls-back-into-java** (B): `qsort` calls the stub for each pair (6.6).

### Stills
- Pitfall 3 or 14: an array of structs, 28 against 32 byte stride, with element 1 at the wrong address.

### Page faults
- Q15: "At 1 million calls/second, JNI costs ~60 µs/sec". 1,000,000 x 60 ns = 60 ms. The 15 µs is 15 ms.
- 6.6: `compareInts` reads an `ADDRESS` argument that has no target layout, so it has length 0 and `get` throws.
- 7.3: `i < mapped.byteSize() - 4` skips the last int.
- 14: a 28 byte struct with 8 byte alignment in `sequenceLayout` is rejected by the API (needs source: javadoc).
- Pitfall 3: `structLayout` rejects an int at offset 1 when it builds, so the broken case is not silent (needs source).
- 14: "no padding needed" and, below it, `sizeof(TradeRecord) = 32`.
- Q11: `Errno.errno()` is not a Java API that I know (needs source).

## functional_programming/functional_programming.md

### Clips
- **threads-share-the-one-identity-list** (B): `reduce` hands the same `ArrayList` to each split and they write over each other (Q11).
- **split-changes-the-subtraction** (B): the same numbers, one box against two boxes, two answers (6 Collector).
- **midpoint-sum-wraps-negative** (B): the sum passes `Integer.MAX_VALUE`, `>>` and `>>>` read it two ways (6 Spliterator).
Owned elsewhere:
- lld snapshot-shares-the-live-list (Q10 view against copy).

### Stills
- Q10: `unmodifiableList` points at the live list, `List.copyOf` holds its own array.

### Page faults
- 6 currying: `between.apply(0)` on a `BiFunction` does not compile.
- War story 1 (14): `load.compose(filter)` does not compile, the types do not fit.
- 6 and Q2: "LinkedList has no SIZED" and `trySplit()` returns null early. Its spliterator is SIZED and splits by copying batches (needs source).
- Q12: once per key "unless two keys hash to the same bin". The call is atomic per key in that case too. A recursive call is not a lock deadlock, since the bin monitor is reentrant (needs source).
- 5: `unmodifiableList(hosts)` is called "defensive copy on output". Q10 says it is a view.
- Q4: `findFirst()` "may degrade to `findAny()`". `findFirst` keeps encounter order.
- 14: "once instead of five times" against a table of 4 passes.

## generics_and_type_system/generics_and_type_system.md

### Clips
**wrong-item-goes-in-quietly** (A)
- Place: 6 SafeVarargs and Heap Pollution
- Idea: a second name of a wider type lets a wrong list into the array; the failure comes later, at a line that looks safe.
- Rests on: "so the bad store slips through and the failure surfaces later at a compiler-inserted"
- Steps: 1 `lists` holds one list of strings. 2 the runtime array type is only `List[]`. 3 `raw` points at the same array. 4 `List.of(42)` goes into slot 0. 5 no error. 6 `lists[0].get(0)` hands out an Integer. 7 the cast to String throws there.
- Numbers: 42, slot 0.
- Diagram: adds beside the `store` code.
- Same idea elsewhere: none in the lists so far.

- **old-call-lands-on-the-bridge** (B): `set(Object)` casts and forwards to `set(String)` (5 Bridge Method).

### Stills
- 6 array covariance: one array with two names, against two generic lists that the compiler keeps apart.

### Page faults
- 2: a field's generic type argument needs "extra tricks". `Field.getGenericType()` gives it directly.
- 6: the `asList` comment says the array is "actually Object[] due to erasure". Below, the same page says javac would create an `Integer[]`.
- 6 array covariance: the store check is called `checkcast`. An array store is checked by `aastore`.
- 7: "Every `@Transactional` bean method goes through a JDK proxy". 6 says CGLIB when the bean has no interface.
- 14: the flowchart holds `Map<Class<?>, CopyOnWriteList<Consumer>>`, the `EventBus` code holds one `List`.
- 14 `UnsafeBus`: a `String` handler cannot get another class, since the lookup is by `event.getClass()`, unless the caller registers it under a wrong key.

## generics_and_type_system/type_inference_and_bounds.md

### Clips
**old-caller-asks-for-a-method-that-is-gone** (A)
- Place: 6.2 and 14
- Idea: the caller's class file keeps the old descriptor; swapping two bounds writes a new one, and nothing complains until the first call.
- Rests on: "the descriptor is the linkage key"
- Steps: 1 bounds `Comparable & Serializable`. 2 the JAR holds `pick(Comparable,Comparable)`. 3 the caller compiles and keeps that line. 4 a formatter swaps the bounds. 5 the new JAR holds `pick(Serializable,Serializable)`. 6 build green, classes load. 7 first call looks for the old line. 8 `NoSuchMethodError`.
- Numbers: none needed; 40 services from 14 if wanted.
- Diagram: adds; the text block "Bound list to class file" stays.
- Same idea elsewhere: none in the lists so far. build_tools_maven_gradle may share the error name, not the cause.

- **each-read-of-the-list-gets-a-new-type-name** (B): `CAP#1` and `CAP#2` from one variable, the helper captures once (6.6).

### Stills
None.

### Page faults
- War story 2: with `var cache`, a `get` assigned to `Session` is a compile error, not a `ClassCastException` weeks later.
- War story 4: a direct cast from `Map<String, Integer>` to `Map<String, Long>` does not compile (needs check).

## graalvm_native_image/graalvm_native_image.md

### Clips
**build-walk-stops-at-a-name-in-a-file** (A)
- Place: 2 mental model and 6.7
- Idea: the build walks from `main` and keeps what it reaches; a class named only in a text file is never reached and is left out.
- Rests on: "`Class.forName(aVariable)` is a wall the flood-fill cannot see through"
- Steps: 1 `main` lights up. 2 direct calls light more boxes. 3 `Class.forName(name)` lights, its target stays dark. 4 the walk ends. 5 dark boxes are cut from the image. 6 build green. 7 at run time the file names the Slack class, not found. 8 a hint lights it on the next build.
- Numbers: three redactors, one missing (6.7).
- Diagram: adds beside the build pipeline flowchart.
- Same idea elsewhere: spring native page, no list yet.

- **one-salt-baked-into-every-copy** (B): the field is set once on the build machine, 40 pods print it (6.6, war story 2).

### Stills
None.

### Page faults
- 6.6: run time is the default "except ... prove safe", yet the BROKEN class calls `new SecureRandom()` and is said to run at build time by default.
- 6.7: two redactors are in the image because "a unit test" constructs them. Tests are not an input of the main image build.
- 6.7: the trace shows `ClassNotFoundException`, the code wraps it in `IllegalStateException`.
- 14 discussion: the `Feature` class "cannot silently drift". It is a hand-kept list and drifts the same way.
- 2 against 8: memory improves "roughly an order of magnitude" against "often 3-5x smaller".

## grpc_protobuf/grpc_protobuf.md

### Clips
- **sender-never-waits-heap-does** (B): `onNext` returns at once, the window stays shut, the buffer grows until `isReady` gates the loop (5 flow control).
- **pings-too-fast-get-goaway** (B): 10 s pings against a 5 min rule, all calls on the line fail (pitfall 10).
Owned elsewhere:
- backend old-reader-steps-over-the-new-field (5 wire format), new-pods-get-no-calls (not on this page).
- hld time-budget-shrinks (5 deadline). backend second-copy-after-a-short-wait (6.7 hedging). backend reader-asks-for-three-more (6.7 `isReady`).

### Stills
None.

### Page faults
- 14 and 6.5: a `bool` at number 4 reads an old string as "garbage". A field with the wrong wire type is kept as an unknown field (needs source).
- 5: "no head-of-line blocking between streams". They share one TCP connection, so a lost packet stops all of them.
- 7: "`kubectl`'s watch is a server-streaming RPC". kubectl watches the API server over HTTP, not gRPC.
- Pitfall 6: streaming fixes the 200 MB reply at 1 MB per call. That holds only with the `isReady` gate of pitfall 9.
- 14: 12 workers every 2 s is 6 requests a second, called "hammering", and its removal drops the peak rate "by an order of magnitude".

## java22_to_26_features/java22_to_26_features.md

### Clips
- **window-slides-over-the-stream** (B): `windowSliding` and `windowFixed` cut the same row of items two ways (6 Gatherers).
No A: the page is about feature status, and its timeline, flowchart and header layout are stills that work.

### Stills
None.

### Page faults
- 2: "exactly three language features finalized" from 22 to 26. Unnamed variables and patterns (JEP 456) finalized in 22, and 4.1 itself lists four rows.
- 6 code comment says `--sun-misc-unsafe-memory-access=warn` is "gone on 26". 4.4 and Q say only `allow` goes (needs source).

## java8_features/java8_features.md

### Clips
- **empty-passes-down-the-optional-chain** (B): one missing link skips the other maps and lands on the default (14).
Owned elsewhere:
- java_streams page for lazy elements and `sorted()` as a wall (5, 6).
- hld slow-service-takes-all-threads (war story 3, 14 pitfall 2).

### Stills
None.

### Page faults
- 14 BROKEN code: "still NPE if address present but zip null". The line only assigns the null to `zip`.
- Small-collection limit: "< ~100" in 9, "~50" in Q8, "< ~10k" in 14.

## java9_to_21_features/java9_to_21_features.md

### Clips
- **pinned-carriers-stall-the-rest** (B): all 8 carriers hold a blocked thread, so ready threads wait (14 pitfall 1). The loom page may own it.
Owned elsewhere:
- backend waiting-thread-leaves-its-carrier (5 virtual thread diagram).
- backend pool-serves-in-waves (14 queueing walk).
- java siblings-run-on-after-the-timeout (6 StructuredTaskScope).
- lld snapshot-shares-the-live-list (14 pitfall 3).

### Stills
None.

### Page faults
- 5: `Object obj = getShape();` then "no default needed". A switch on `Object` needs a default.
- 5: the block labelled "Old (Java 14-)" uses `instanceof Circle c`, which 4.1 dates to Java 16.
- Q12: "over non-enum types, the compiler requires a `default` branch" contradicts Q3 on sealed types.
- 14: the queueing walk adds 3 x 60 ms = 180 ms, but the code forks the three calls. It says latency falls toward 180 ms, while the stated p99 after is 90 to 120 ms.

## java_interview_patterns/java_interview_patterns.md

### Clips
- **difference-wraps-past-the-top** (B): MAX - (-1) steps one past the top of a number line and lands at MIN, so the sort order flips (6).
Owned elsewhere:
- lld snapshot-shares-the-live-list (6 record Order, 14 pitfall).

### Stills
- 4.2 Integer cache: `valueOf(127)` twice points at one cached box, `valueOf(128)` twice points at two boxes.
- 6 String pool: `a`, `b` point at the pool entry; `c`, `d` are two heap objects that share the one byte array.

### Page faults
- Q16: "full 8-byte win (a class with no other 4-byte-aligned field ...)" is unclear next to the one-int class that gains nothing. Doubt.

## java_memory_model/java_memory_model.md

### Clips
**edge-follows-the-field-you-read** (A)
- Place: 10, War Story 3 (no diagram there).
- Idea: the happens-before edge comes from the volatile field the reader tests, and it carries the writes made before it.
- Rests on: "the happens-before edge is created by the field you *read to make the decision*, not by the field you are trying to protect"
- Steps: 1 writer holds `cachedValue` and `valid` in its own buffer. 2 volatile is on the value, the flag is plain. 3 the flag reaches memory first. 4 reader sees `valid` true and `cachedValue` null. 5 move `volatile` to the flag. 6 the flag write pushes the value out first. 7 the reader's flag read pulls in both.
- Numbers: none.
- Diagram: adds two time lines at War Story 3.
- Same idea elsewhere: cs_fundamentals stills the happens-before arrows. java concurrency can use this clip.

- **two-halves-make-a-third-number** (B): a reader between two 32-bit writes sees 5,294,967,296, a value nobody wrote (6).
- **listener-reads-the-field-before-it-is-set** (B): `bus.register(this)` runs before `this.id = 42`, so the reader gets 0 (5, Q6).
Owned elsewhere:
- cs_fundamentals address-given-out-before-the-house-is-built (6, 14 DCL).
- cs_fundamentals flag-changed-but-nobody-looks (10 War Story 1).
- cs_fundamentals both-looked-before-the-news-arrived (6 sequential consistency).
- database lost-update-last-item (Q17 count++).

### Stills
None.

### Page faults
- 5 says an unsafely published `SafePoint` with final fields may show `x == 0`. Q2 and 14 say final fields are visible with no synchronization.
- 6 broken DCL: `data` is `final` and filled in the constructor, yet "data may be partially filled". The final-field freeze covers that array.
- 4.2 gives release as `StoreStore + StoreLoad`. The fence table in 6 and Q21 give `releaseFence` as StoreStore + LoadStore.
- 2 and 6 call a data race "undefined behavior". Q18 says the JMM still limits what a racy read can return.

## java_platform_module_system/java_platform_module_system.md

### Clips
- **image-walk-misses-the-plugins** (B): jlink walks `requires` from the app, never reaches the three provider modules, and `--bind-services` adds them (14). Same shape as build-walk-stops-at-a-name-in-a-file.
No A: the grid and the two module graphs are stills that work.

### Stills
None.

### Page faults
- 3 says missing `requires` "fails module resolution at launch". Code that lacks the directive fails to compile; launch fails when a required module is absent.
- 4.5 says a module import beats an on-demand import. JEP 511 ranks the on-demand package import above the module import (needs source).
- 14 links with jlink while the PDF plugin `requires` the automatic module `pdftoolkit`. jlink rejects automatic modules (needs source).
- 14 Dockerfile compiles into `out` but links from `mods`. Doubt.
- 14 table says 6 own modules; the page shows spi, app, csv, json, and pdf.
- 5 grid prose uses an `ent-call` column that the grid does not have.

## java_streams/java_streams.md

### Clips
**pipeline-pulls-one-item-at-a-time** (A)
- Place: 5, "Short-Circuit Execution".
- Idea: one element goes through all stages before the next starts, `findFirst` stops the source, and `sorted()` makes all elements wait.
- Rests on: "it creates one pass through the data, applying filter then map to each element one at a time, never materializing the intermediate results as collections."
- Steps: 1 eight numbers wait at the source. 2 1 fails the filter. 3 2 passes and becomes 20. 4 `findFirst` takes 20; 3 to 8 never move. 5 run again with `sorted()` in the middle. 6 elements pile up at the wall. 7 the wall releases them only after the last one.
- Numbers: 1 to 8, filter even, times 10 (5).
- Diagram: adds to the output trace.
- Same idea elsewhere: java8_features uses this clip.

- **find-first-waits-for-the-left** (B): a right-hand task finds a match, but `findFirst` still waits for the tasks to its left; `findAny` cancels them (14 pitfall 3).
- **blocked-workers-stall-every-parallel-stream** (B): blocking lambdas hold the 7 common pool workers (9, Q17).
- **linked-list-splits-into-lopsided-batches** (B): prefixes of 1024 and 2048 leave one task with most of the list (Q7).
- **histogram-stays-small-while-lines-flow** (B): 100M lines pass and the state stays at about 40 keys (14).
- **window-slides-over-the-stream** (B): as in the java22 entry (4.1).
Owned elsewhere:
- lld shared-buffer-mixes-two-searches can show War Story 3 and 5 (one list, many writers).

### Stills
- 6 flatMap vs map: two lines give two arrays under `map` and one flat row of four words under `flatMap`.

### Page faults
- 14: the code runs one `LineSpliterator` with `parallel=true`, but its `trySplit` returns null, so one thread does the work. The diagram says it "splits on file regions".
- 14 pitfall 1: the fix `groupingByConcurrent(LogLine::host)` still keeps every line in lists, yet the text says memory stayed flat.
- Appendix: title and intro say `teeing`; the code does not call it.
- 5: execution arrows run from `sorted.Sink` to source; elements travel the other way. Doubt.

## java_time_datetime/java_time_datetime.md

### Clips
**clock-change-moves-the-job** (A)
- Place: 6, "Duration vs Period across a DST boundary". Name is from the hld list (B there); make one clip.
- Idea: `Period` keeps the wall clock and `Duration` keeps the elapsed time, and on the change night they land one hour apart.
- Rests on: "`Period.ofDays(1)` moved the wall clock; `Duration.ofHours(24)` moved real time."
- Steps: 1 a real-time line above a New York clock. 2 start 2026-03-08 01:00 -05:00. 3 the clock skips 02:00 to 03:00. 4 `Period` lands at 01:00 next day, 82,800 s later. 5 `Duration` lands 86,400 s later, at 02:00. 6 the offset is now -04:00.
- Numbers: 6 worked example.
- Diagram: adds to the xychart "1 day is not 24 hours".

- **hour-that-is-skipped-and-hour-that-repeats** (B): 02:30 slides to 03:30 in March; 01:30 happens twice in November (5).
Owned elsewhere:
- lld shared-buffer-mixes-two-searches is the same shape as the shared `SimpleDateFormat` (6).

### Stills
- 5 DST: a wall-clock axis with the March hole (02:00 to 03:00) and the November double hour (01:00 to 02:00).

### Page faults
- War Story 1 says `Duration.ofHours(24)` fires early in spring. The 6 example shows it lands one hour late in spring.
- War Story 1 and the 14 BROKEN code say `Duration` on a `LocalDateTime` drifts across DST. `LocalDateTime` has no zone, so it keeps the same wall time.
- 14 FIX: `nextFireUtc(r, now)` always returns a time after now, so `!now.isBefore(next)` never fires.
- 14: "non-null => wanted falls in a gap". `getTransition` is also non-null in an overlap.

## jdbc_and_database/jdbc_and_database.md

### Clips
- **each-failed-request-keeps-a-connection** (B): an exception skips `close()`, and the pool of 10 shrinks by one each time until all callers wait (War Story 1).
- **fifth-run-gets-a-server-plan** (B): the counter is per physical connection, so a recycled connection starts again at zero (6, Q2).
- **rows-come-one-page-at-a-time** (B): 5M rows with no fetch size fill 1 GB; pages of 1000 hold about 195 KB (6).
Owned elsewhere:
- database n-plus-one-round-trips (14, and batch round trips).
- database write-skew-doctors (War Story 3, 14 double charge).
- database skip-locked-workers (Q16).
- database setting-stays-on-the-connection (Q15).
- database slow-call-holds-the-connection (pool hold time).
- java all-hold-one-and-want-one-more (pool exhaustion).

### Stills
- 6 Savepoint: one transaction line with order, inventory, savepoint, and tax; the rollback removes only the part after the savepoint.

### Page faults
- Q15 says HikariCP rolls back on return, then calls the skipped-rollback code "connection returned dirty".
- 14 discussion says 10 per instance is the ceiling; 14 scenario and 6 give 9 (197 / 20).
- Q14 says move to `REPEATABLE_READ` for read-then-write; War Story 3 says it does not fix that on PostgreSQL.
- Q3 says threads awaiting a connection "should always be 0"; 6 and Q7 say thousands is normal on virtual threads.

## json_processing_jackson/json_processing_jackson.md

### Clips
- **one-record-at-a-time-stays-flat** (B): `readTree` fills the heap as the file grows; `MappingIterator` holds one record (War Story 2).
- **payload-names-the-class** (B): an `@class` field in the request picks what gets built; a closed subtype list rejects it (6, War Story 1). The security page may own it.
No A: the pipeline and the two flowcharts are stills that work.

### Stills
- War Story 2: `{"id":42}`, 9 bytes, beside its heap objects: `ObjectNode`, bucket array, `String` key, and `IntNode`.

### Page faults
- 14 pitfall 2: a manifest that "crossed 10 MB" went down the tree path, but sizes above the threshold go to streaming.
- 14 streaming code calls `readValues(parser)` on a JSON array. A parser-based `readValues` may not unwrap the array. Doubt (needs source).

## jvm_internals/jvm_internals.md

### Clips
**black-object-hides-a-white-one** (A)
- Place: 5 "GC Tri-Color Marking", Q3
- Idea: the program moves a reference while the collector marks, and a live object is missed unless a barrier records the write.
- Rests on: "without it, a mutator thread could point a BLACK object at a WHITE one mid-scan and the WHITE object would be wrongly collected even though it is still reachable."
- Steps: 1 roots turn gray, the rest white. 2 A is scanned: black; B gray; C white under B. 3 the program makes A point to C. 4 it removes B to C. 5 B turns black, nothing visits C. 6 C is freed while A points to it. 7 replay: a barrier records the write, C turns gray, C lives.
- Numbers: none.
- Diagram: adds to the tri-color state diagram.
- Note: step 4 is not on the page. Page faults below: barrier type for G1.

**regions-change-their-job** (A)
- Place: 6 "G1 GC Mechanics", Q2
- Idea: one grid of regions; live objects are copied out, emptied regions become free, and a mixed collection picks the old regions with the most garbage.
- Rests on: "After marking, a *mixed GC* evacuates both young regions AND a subset of old regions with the lowest liveness (most garbage)"
- Steps: 1 grid with E, S, O, H, free. 2 new objects fill E. 3 pause: live ones copy to S, E is free. 4 older survivors copy to O. 5 heap passes 45%, marking gives each O region a live share. 6 mixed pause takes young plus the emptiest O regions. 7 full O regions stay.
- Numbers: 2,048 regions, 16 MB, 45%, 200 ms goal.
- Diagram: adds to "Heap Layout (G1 GC)".

**moved-object-fixed-on-first-read** (A)
- Place: 6 "ZGC", Q4
- Idea: ZGC moves an object while the program runs; the first read of an old reference repairs it.
- Rests on: "When a thread reads a reference, the load barrier checks the color — if stale (pre-relocation), it transparently loads the new address."
- Steps: 1 two fields point to object X. 2 X is copied to a new place, both fields are old. 3 a thread reads field one, the barrier sees the old colour. 4 it looks up the new address. 5 it rewrites the field. 6 next read is direct. 7 field two is fixed by a read or by the collector.
- Numbers: pause under 1 ms. The forwarding lookup in step 4 is not on the page.
- Diagram: none for ZGC.
- Same idea elsewhere: `performance_and_tuning` (doubt).

**pause-waits-for-the-last-thread** (A)
- Place: 6 "Safepoints", Q14
- Idea: one thread in a loop with no poll holds every other thread stopped before the collection can start.
- Rests on: "GC pause = TTSP + actual pause time"
- Steps: 1 four threads run. 2 the JVM sets the flag. 3 three reach a poll and stop. 4 the fourth counts on. 5 the three wait. 6 the fourth polls and stops. 7 the collection runs. 8 the bar splits in wait and work.
- Numbers: 50-100 ms added (6).
- Diagram: none.
- Same idea elsewhere: hld safepoint bias clips show the profiler side only.

- **object-falls-apart-into-fields** (B): an object that never leaves its method becomes two local values, no heap use (6, Q16).
- **each-thread-bumps-its-own-pointer** (B): threads allocate in their own Eden slice and meet only for a fresh slice (6, Q1).
- **strong-map-fills-old-generation** (B): old space rises run after run until mixed pauses take 2 s; a bounded cache is flat (14).
Owned elsewhere:
- cs_fundamentals counter-swaps-the-engine (4.3, Q17 tiers).
- cs_fundamentals one-cat-stops-the-fast-road (Q7, Q19 deoptimization).
- cs_fundamentals address-given-out-before-the-house-is-built (6 DCL).
- backend name-tag-left-on-the-worker (War Story 1).
- java big-object-skips-eden and padding-eats-the-saving (5 humongous and compact headers).

### Stills
- 6 TLAB: Eden cut in one slice per thread, each with its own pointer, and one shared top pointer.
- Q13 class loading: a request goes up App, Platform, Bootstrap, then comes back down.
- War Story 4: code cache bar of 240 MB: 5.6, 117, 117.

### Page faults
- 5 state diagram note says "G1: incremental update (post-write barrier)"; Q3 says G1 uses SATB pre-write barriers, and 6 says "drain SATB buffers".
- 6 ZGC bit layout (44 address bits, marked0, marked1, remapped, finalizable) looks like the non-generational one that 4.2 says is gone (needs source).
- Q4 "The only STW phases are initial mark and remark" leaves out a relocate start pause (needs source).
- Q10 names "concurrent mode failure" for G1; that is a CMS term (needs source).
- 6 Safepoints lists "Biased lock revocation", and the next part says biased locking was removed in Java 18.
- 14 histogram shows `[C (char[])` dominating on Java 17, where `String` holds `byte[]`.
- 14 diagram says "Fix: WeakReference map"; the text prefers a bounded cache. Option B also never removes map entries.
- Q12 puts `-XX:MaxGCPauseMillis=10` in the ZGC flag set and says ZGC ignores it.

## logging/logging.md

### Clips
**queue-drops-info-first** (A)
- Place: 6 "Logback Internals", War Story pitfall 3, 14
- Idea: the disk stalls, the log queue fills, INFO lines vanish first, then the caller blocks.
- Rests on: "so the two numbers together decide, in advance, exactly which events you are willing to lose during an incident."
- Steps: 1 request threads put lines in, a worker takes them to disk. 2 the disk stalls. 3 the queue rises. 4 it passes the drop mark: INFO falls off, ERROR enters. 5 it is full: the caller waits. 6 the other switch, `neverBlock=true`: ERROR falls too. 7 the disk returns, the log has a hole.
- Numbers: queue 512, 500 events/s. The drop mark of 410 is in doubt, see page faults.
- Diagram: none for the loss rule.
- Same idea elsewhere: hld full-queue-slows-the-sender (blocking part only).

**logged-string-becomes-code** (A)
- Place: 6 "Log4Shell (CVE-2021-44228) — Mechanics"
- Idea: a header that the server only logs makes the server fetch and run a stranger's class.
- Rests on: "including when the substring originates from attacker-controlled input that an application logs verbatim"
- Steps: 1 a request with `${jndi:ldap://...}` as User-Agent. 2 the app logs it. 3 the formatter sees `${`. 4 it calls the attacker's LDAP server. 5 the server answers with a class address. 6 the class is loaded and runs inside the app. 7 fixed version: the text is written as text.
- Numbers: CVSS 10.0.
- Diagram: none.
- Same idea elsewhere: `security_and_cryptography` (doubt).

- **event-climbs-and-prints-twice** (B): an event goes up the logger tree and root writes it a second time (4.2, pitfall 2).
Owned elsewhere:
- backend name-tag-left-on-the-worker (5, 6 MDC across a pool).
- cs_fundamentals ring-buffer-goes-round (6 Disruptor).

### Stills
- 4.2: logger tree root, com.payflow, payments, OrderService, with appenders and the additivity arrow up.

### Page faults
- 6 reads `discardingThreshold=20` as 20 percent (drop at 410 of 512). Logback takes it as a count of free slots, so the drop mark would be near 492. The default is one fifth of the queue (needs source).
- 14 asks for under 1 ms on the request thread, but `neverBlock=false` blocks that thread when the queue is full.
- 6 and War Story offer `formatMsgNoLookups=true` as a mitigation; Apache later called it not enough (needs source).
- 5 carries an authoring note under the flowchart: "Nodes are intentionally left uncolored: the reader auto-tints an uncolored flowchart".

## microservices_patterns/microservices_patterns.md

### Clips
No new one; other pages own the moving parts.
Owned elsewhere:
- hld outbox-one-transaction (5 dual write, 6.1).
- hld saga-undoes-backwards (5, 6.2).
- hld idempotency-key-retry (6.3).
- hld slow-service-takes-all-threads (6.5 bulkhead).
- hld crash-before-offset-saved (5 relay replays 100 rows, a close form).
- backend name-tag-left-on-the-worker (6.4).
- database skip-locked-workers (6.1) and two-phase-commit-blocks (pitfall 7).
- backend or hld old-system-loses-one-route-at-a-time (strangler fig).

### Stills
- 6.5: two pools side by side, payments 4 threads and 16 slots, inventory 8 and 32; the 21st payment call is rejected.
- Strangler fig: a routing facade in front of the monolith and one new service.

### Page faults
- 14 says rejected payment calls were "retried via the saga"; the 6.2 orchestrator has no retry, it compensates.
- 14 says the saga state is persisted after every step, then runs the 6.2 `SagaOrchestrator`, which keeps it in memory.
- 6.3 treats every `SQLException` from the insert as a duplicate key.

## networking_and_http_client/networking_and_http_client.md

### Clips
No A: the moving ideas have owners.
- **receive-counter-stops-the-messages** (B): the WebSocket counter starts at 0, each callback uses one, and a missed `request(1)` stops delivery (6).
- **write-interest-spins-the-loop** (B): `OP_WRITE` left on makes `select()` return at once, again and again (Q12).
Owned elsewhere:
- cs_fundamentals ask-everyone-or-read-the-short-list (5 Selector) and task-waits-thread-works-on (Q8).
- python event-loop-freeze (War Story 3).
- backend one-lost-packet-stops-every-answer (6 QUIC).
- backend pool-serves-in-waves (5, War Story 4).
- backend waiting-thread-leaves-its-carrier (14 blocking `send`).
- backend sender-ports-run-out (14 TIME_WAIT).

### Stills
- Q10 and 14: one time line of a call, `connectTimeout` over TCP and TLS setup, request `timeout` over the whole exchange.

### Page faults
- War Story 3 says 100 ms per query gives 2 requests/s, and an authoring note below it says 100 ms gives 10.
- War Story 2 code is `new HttpClient.newHttpClient()`, which is not Java.
- 2 says 10,000 virtual threads take "~few MB total"; 5 computes 39.1 MB.
- 14 says `HttpURLConnection` opens one TCP+TLS connection per call, then says a closed stream returns the socket to the keep-alive pool.
- 14 says TIME_WAIT ports are the mechanism behind `Too many open files`; a TIME_WAIT socket holds no file descriptor (needs source).
- 14 says HTTP/2 removes head-of-line blocking "at the connection level"; 6 says TCP loss still stalls every stream.
- 2 and 7 say Netty powers Kafka's network layer (needs source).
- Q1 says the default executor is `ForkJoinPool.commonPool()` (needs source).

## performance_and_tuning/jfr_and_production_diagnostics.md

### Clips
No A: the page's ideas read well as time lines.
- **size-limit-drops-the-spike-first** (B): chunks age out by time and by size, and the small size limit removes the spike long before 6 hours (2, pitfall 3).
- **sampler-asks-the-thread-to-walk-itself** (B): the sampler leaves a request, and the thread takes its own stack at the next safepoint (5, JEP 518). The text diagram already shows it.
Owned elsewhere:
- hld sampler-misses-the-hot-loop (5 safepoint bias).
- java lock-losers-wait-in-line (14, one lock during an eviction sweep).

### Stills
- 6 "Broken → fix": one time line, spike at 14:32, late recording from 14:41, and the 6 hour window that holds the spike.

### Page faults
- Q "`@StackTrace` annotation default to off": custom JFR events capture stack traces by default; the page's own example turns it off by hand (needs source).
- 6 calls `Recording.getConfiguration("profile")`; the method is on `jdk.jfr.Configuration` (needs source).
- 6, 14 and 13 dump with `name=0`; recording ids start at 1 (needs source).
- 14 says the p99 spike was 2-3 s, then gives 2,100-3,400 ms.

## performance_and_tuning/jmx_and_management.md

### Clips
No A: the page is static wiring.
- **second-port-is-blocked** (B): the handshake passes on 9010, the data channel picks a random port, the firewall drops it, and JConsole hangs (6.5).
- **probe-finds-the-lock-circle** (B): two paths lock in opposite order, the HTTP probe stays green, a deadlock check fails and the pod restarts (14).
Owned elsewhere:
- database deadlock-two-transfers (6.2, 14 lock circle).

### Stills
- 6.5: client, firewall, JVM; port 9010 open, a random data port blocked; then both channels on 9010.

### Page faults
- 6.5 and Q1 give MLet as the code-loading route; `javax.management.loading.MLet` was removed in a recent JDK (needs source).
- 5 and Q "without opening any remote JMX port" say `jcmd` and `jstack` read the MBeanServer; they use attach commands that may bypass it (needs source).

## performance_and_tuning/jvm_in_containers.md

### Clips
**shell-at-pid-1-eats-the-stop-signal** (A)
- Place: 6 "Broken → fix: the `ENTRYPOINT` that swallows `SIGTERM`", War Story 2
- Idea: with a shell as process 1 the stop signal ends at the shell, the JVM runs on until it is killed.
- Rests on: "The JVM never learns the pod is terminating."
- Steps: 1 `sh` is PID 1, `java` is its child with 3 open requests. 2 SIGTERM reaches `sh`. 3 nothing passes down, a 30 s bar runs. 4 SIGKILL: requests break, exit 137. 5 again with exec form: `java` is PID 1. 6 SIGTERM, requests finish. 7 exit 143.
- Numbers: 30 s, 137, 143.
- Diagram: adds to the termination sequence diagram.
- Same idea elsewhere: `spring/spring_boot_containers_and_kubernetes`, `devops/`.

- **pools-keep-the-startup-size** (B): the CPU limit goes 2 to 4, the count call returns 4, every pool stays at 2 (5, War Story 4).
Owned elsewhere:
- backend quota-used-up-then-wait (5 CFS throttling).
- backend keep-serving-until-the-news-arrives (5 endpoint removal and preStop).
- backend database-down-restarts-every-pod (6 probes).
- hld next-region-falls-too (War Story 1 restart cascade, same shape).

### Stills
- 6 graceful shutdown: one bar of 45 s grace: 5 s preStop, 20 s drain, the rest spare; a second bar with a 40 s drain cut at 30 s.

### Page faults
- 5 drawing: 4 threads use the whole 100 ms quota and the text says "Observed CPU utilisation: 25%". Against the 1 CPU limit that is 100%; 25% is against 4 cores.
- War Story 5 says "Roughly 200 additional platform threads"; its own deltas give 56 + 28 + 19 = 103.
- 4.1 gives 40 GC threads at N=64; its formula gives 43.
- 6 hook calls `server.stop(0)`, which cuts open exchanges before the drain (needs source).
- 6 hook calls `LoggerFactory.flushAll()`, which SLF4J does not have (needs source).
- War Story 3 title says 6× slower; 4 s to 28 s is 7×.
- 14 shows `ParallelGCThreads` 1 on one CPU and 2 GiB; the JVM would pick Serial GC there (needs source).
- 14 says removing the limit "cost nothing", but the CPU request went from 500m to 2 per pod (12 to 32 cores in total).

## performance_and_tuning/performance_and_tuning.md

### Clips
**one-fetch-brings-the-neighbours** (A)
- Place: 6 "CPU Cache Architecture and Memory Access Patterns", 14 Step 2
- Idea: memory arrives 64 bytes at a time; an array walk finds the next items already there, a linked walk and a fat object pay again.
- Rests on: "When you read one byte, the entire 64-byte cache line is loaded into L1."
- Steps: 1 the loop asks for one value. 2 a long trip brings 64 bytes. 3 the next values in an array are ready. 4 linked list: each `next` is a new trip. 5 fat object: the line holds 2 useful fields and much else. 6 split arrays: the line holds 8 useful values. 7 compare the trip counts.
- Numbers: 4 and 200 cycles, 64 bytes, 16 refs per line, 8 longs, 38% to 4% misses.
- Diagram: none.
- Same idea elsewhere: cs_fundamentals memory pages, database column storage (doubt).

- **third-type-ends-the-inlining** (B): a call site sees one type, then two, then three, and stops pasting the method in (6).
- **each-turn-copies-the-whole-string** (B): `+=` copies all text so far on each turn (6, Q5).
Owned elsewhere:
- cs_fundamentals two-counters-on-one-line (6 false sharing).
- backend one-core-serves-eleven-waiters (4.2 pool size).
- cs_fundamentals counter-swaps-the-engine (6 tiers).
- java pause-waits-for-the-last-thread (Q15).

### Stills
None.

### Page faults
- 14 Step 3 groups positions by class and calls `x.price()` in one loop, "monomorphic per loop". It is one call site, so it still sees all types.
- 6 puts `@Contended` on the class and says the two fields get separate lines; class level keeps them in one group (needs source).
- 6 says the `ArrayList<Integer>` walk costs about 4 cycles per element; each element is a reference to an `Integer` elsewhere.
- 6 calls `map.merge` on a `HashMap` an "atomic merge".
- 6 state diagram walks tiers 0-1-2-3-4 and ties tier 4 to `-XX:CompileThreshold`; `jvm_internals` says 0-3-4, and tiered mode ignores that flag (needs source).
- War Story 1: 8 to 320 threads uses 0.8 then 32 cores, but the story says 4× throughput.
- Q15 says a counted loop polls only at exit and uses `-XX:+PrintSafepointStatistics`; both are old JVM behaviour (needs source).
- 14 gives full-GC stalls of 2.5 s every 10 min a 1.34× factor on a 45 s batch.
- 8 says `String.intern()` causes metaspace pressure; `jvm_internals` 4.1 says the string table is on the heap.

## reactive_programming/reactive_programming.md

### Clips
**demand-goes-up-items-come-down** (A)
- Place: 2, 5 subscribe handshake
- Idea: nothing moves until the reader asks for n; the source sends at most n and stops.
- Rests on: "The `subscribe()` call sends a `request(n)` signal *backwards* up the chain"
- Steps: 1 chain built, all still. 2 subscribe walks up. 3 request(3) walks up. 4 three items come down, each changed by map. 5 credit is 0, source stops. 6 reader asks 2 more. 7 two come down. 8 without this a queue would grow.
- Numbers: 3 and 2 as example values.
- Diagram: replaces the handshake sequence.
- Same idea elsewhere: backend reader-asks-for-three-more (B), one clip serves both.

**one-thread-change-per-operator** (A)
- Place: 5 "subscribeOn vs publishOn", Q2
- Idea: subscribe walks up, so subscribeOn picks the source thread from any place; publishOn moves only what comes after it.
- Rests on: "`subscribeOn` sets the thread for the *whole source*; `publishOn` switches threads for everything *downstream of it*."
- Steps: 1 source, map A, publishOn, map B, subscribeOn last. 2 subscribe walks up. 3 at subscribeOn it jumps to an elastic thread. 4 source and map A run there. 5 at publishOn the item jumps to a parallel thread. 6 move subscribeOn to the top: same colours. 7 move publishOn up: map A changes colour.
- Numbers: none.
- Diagram: replaces the two-box flowchart, which draws no subscribeOn node.

**short-job-passes-the-long-one** (A)
- Place: 4.2, Q4, Q17
- Idea: flatMap lets a quick inner job finish first, concatMap waits its turn, switchMap drops the old job.
- Rests on: "`flatMap` interleaves up to 256 inner publishers concurrently"
- Steps: 1 entries 1, 2, 3 with job times long, short, middle. 2 flatMap starts all. 3 they land 2, 3, 1, balance is wrong. 4 concatMap runs one by one, lands 1, 2, 3, takes longer. 5 switchMap: a new letter typed cancels the old search. 6 only the last answer lands.
- Numbers: example times.
- Diagram: adds to the 4.2 table.

- **late-reader-misses-the-start** (B): cold replays for each reader, hot does not (6.2).
- **keep-only-the-newest-price** (B): buffer, drop, and latest on the same fast source (4.3, 14).
Owned elsewhere:
- python event-loop-freeze (6.3 blocking on the event loop).
- backend name-tag-left-on-the-worker (6.6 ThreadLocal after a thread hop).

### Stills
- 4.3 or 6.5: merge and concat on one time axis (longest source against sum of both).

### Page faults
- 6.7 puts `onBackpressureBuffer(1024)` above `publishOn(64)`. The buffer asks its source for everything, so the 20,833 `request` calls and the "strict 64-element sliding window" do not reach `Flux.range` (needs source).
- 14 comment says "unbounded buffer + flatMap fan-out"; the broken code has neither.
- 14 calls `onBackpressureLatest` after `refCount` "global"; each subscriber gets its own.
- 14 puts `onBackpressureLatest` before `sample`; `sample` asks for everything, so the client's demand does not reach it (needs source).
- 14 gives a 92% message cut, then computes 60% and explains the gap.
- 5 handshake sends `request(n)` before any `onSubscribe`, and `subscribe()` stops at the filter.
- 6.2 says `share()` gives a `ConnectableFlux`; it returns a `Flux` (needs source).
- 6.1 calls `Flux.interval` "hot-ish"; it starts again for each subscriber (needs source).

## reference_types_and_cleaners/reference_types_and_cleaners.md

### Clips
**four-holds-let-go-in-turn** (A)
- Place: 4.2, 5 ladder
- Idea: four objects, each held in one way, leave at different collections as the heap fills.
- Rests on: "an object is only as weakly held as its *strongest* current path"
- Steps: 1 four objects: strong, soft, weak, phantom-watched. 2 program drops its own lines. 3 collection with free heap: weak goes, soft stays. 4 the watched one is gone and a note lands in the queue. 5 heap gets tight: soft goes. 6 the strong one stays. 7 add one strong line to a soft one: tight heap cannot take it.
- Numbers: 200 MB free gives 200 s of idle time (6).
- Diagram: replaces the state diagram.

**freed-while-the-method-still-runs** (A)
- Place: 6 "`Reference.reachabilityFence`"
- Idea: after the last read of `this`, a collection can run the cleaner and free the handle that the method still uses.
- Rests on: "C2 loads `this.handle` into a register, then marks `this` dead in the GC map of every later safepoint."
- Steps: 1 `encode` runs on an object. 2 it copies the handle. 3 nothing needs the object now. 4 collection. 5 cleaner frees the handle. 6 native code reads freed memory, crash. 7 again with the fence: the object stays until the call ends.
- Numbers: none.
- Diagram: replaces the sequence.

**dead-key-leaves-a-live-value** (A)
- Place: 5 `ThreadLocalMap.Entry`, War Story 1
- Idea: a new ThreadLocal on each request leaves a value behind on the pooled thread, and the values add up.
- Rests on: "The *value*, however, survives as a stale entry until some future `set()`/`get()`/`rehash()` on that exact thread"
- Steps: 1 one pool thread, its table. 2 request makes a key and a 1 MB value. 3 request ends. 4 collection takes the key only. 5 next requests add more. 6 a later touch of one slot sweeps it, others stay. 7 one static key with `remove()`: the table stays empty.
- Numbers: 128 threads, 1 MB, 3.4 GB against 128 MB (War Story 1).
- Diagram: adds to the entry box.
- Same idea elsewhere: backend name-tag-left-on-the-worker is a different fault (old value read).

**small-wrappers-hold-big-buffers** (A)
- Place: 14
- Idea: native memory waits for a collection, and a calm heap rarely runs one.
- Rests on: "A `Cleaner`-guarded native buffer cannot be freed until the GC has proven its wrapper unreachable"
- Steps: 1 each request makes a small wrapper with a big native buffer. 2 heap bar barely moves. 3 memory bar climbs. 4 no collection, dead wrappers keep buffers. 5 forced collection: memory drops. 6 `close()` per request: memory stays flat.
- Numbers: 32 B and 2 MB, 13,000, 26 GB, 2 to 28 GB.
- Diagram: replaces the two-line ASCII.

- **cleanup-holds-what-it-must-free** (B): the lambda holds `this`, so the object never dies and the action never runs.
- **dead-entry-waits-for-the-next-call** (B): WeakHashMap keeps the slot until `get`, `put`, or `size` (6).
Owned elsewhere:
- java listener-gone-before-the-first-event (weak listeners).

### Stills
- 6 broken Cleaner: chain cleaner, action, `this`, socket, beside the static state class.
- War Story 4: map to value, value back to key.

### Page faults
- 5 state diagram walks one object from soft to weak to phantom; a cleared soft reference does not leave a weak one.
- 6 says "Two orders of magnitude" for 33 minutes to 2 s; 2,000 s / 2 s is 1,000.
- 6 says `cleanSomeSlots` runs "on the way to a resize" and a thread under 10 entries never sweeps; `set` calls it on a new entry (needs source).
- War Story 1 needs 27 dead entries per thread; 6 says the table rehashes and sweeps at 10 (doubt).
- 6 fixed code comment: `clean()` is "safe to call exactly once"; it is safe to call many times.
- 14 `compress` passes the handle to native code with no `reachabilityFence`, against best practice 13.
- 14 interview point says memory "grew 13x"; 28 / 2 is 14 (14 notes this itself).

## security_and_cryptography/post_quantum_and_modern_jca.md

### Clips
**recorded-today-opened-years-later** (A)
- Place: 1, 5.1
- Idea: saved traffic can be opened by a later machine, but a later forged signature comes too late.
- Rests on: "An adversary who **records encrypted traffic today and decrypts it once the machine arrives**"
- Steps: 1 two sides agree a key and check a signature. 2 a watcher stores the bytes. 3 years pass. 4 the machine breaks the old key, the stored data opens. 5 it can forge the signature, the check is long done. 6 replay with a hybrid key: one lock falls, the other holds. 7 a short token is already worthless.
- Numbers: 7-year records, 10-minute token (1).
- Diagram: none, new.

- **one-public-key-makes-box-and-secret** (B): encapsulate needs only the receiver's key, key agreement needs both (6.1).
- **new-key-old-reader-cannot-load** (B): a rotated seed-form key breaks older JDKs weeks after the upgrade (10).
- **big-hello-stops-at-the-old-proxy** (B): a 1216-byte share splits the first message and an old middlebox resets it.

### Stills
None. 5.1, 5.2, and 5.4 cover the shapes.

### Page faults
- 5.4 puts the code-signing root at [0.98, 0.15], bottom right, "Migrate soon"; the text says it earns "plan, not urgent".
- 6.5 says the team that ships the fixed version finds the `BINARY(32)` columns later; that is the broken version.
- 6.5 fixed method returns only the encapsulation and drops the shared secret.
- 6.5 and 6.6 pass "ECDH" names to `KEM.getInstance`; the JDK KEM name is "DHKEM" (needs source).
- 5.1 writes X25519 first for `X25519MLKEM768`; the draft puts ML-KEM first in this group (needs source).
- 3 and 12 call ML-KEM "four-year-old"; 1 dates FIPS 203 to August 2024.
- 8 says an ML-DSA certificate adds 2-4 KB; 4.4 gives a 3,309 B signature plus a 1,952 B key.
- 14 Phase 3 says all 40 services are on JDK 17; Phase 1 finds some of 6 on JDK 11.
- 6.7 comment says PQ groups are listed "only where the JDK supports them"; the code adds them always.

## security_and_cryptography/security_and_cryptography.md

### Clips
**yes-or-no-on-padding-opens-the-text** (A)
- Place: 6 "AES-CBC done correctly", Q7
- Idea: the attacker changes one byte, asks, and learns one byte of the text each time the server says the padding is good.
- Rests on: "letting an attacker decrypt ciphertext byte-by-byte without the key"
- Steps: 1 two cipher blocks on the wire. 2 attacker changes the last byte of the first. 3 server decrypts: bad padding. 4 many tries, one says good. 5 that gives the last text byte. 6 next byte the same way. 7 with a MAC checked first: every change gets the same "no".
- Numbers: at most 256 tries for a byte (example, not on the page).
- Diagram: none, new.
- Same idea elsewhere: cs_fundamentals cryptography has no such clip.

**new-master-key-rewraps-small-keys** (A)
- Place: 5 envelope, Q22, 14
- Idea: a new master key opens and re-locks only the small row keys; the data does not move.
- Rests on: "rotation only re-wraps the small DEK under the new KEK. Ciphertext is untouched."
- Steps: 1 rows of locked data, each with a locked row key. 2 master key v2 opens them. 3 v3 arrives, new rows use it. 4 one row key is opened with v2 and locked with v3. 5 the data block stays still. 6 old rows still read by version number. 7 no row points at v2, retire it.
- Numbers: 40 million rows, 60 B wrapped key.
- Diagram: adds to the envelope flowchart.

- **same-block-gives-same-cipher-block** (B): ECB shows the repeats; the ASCII at 5 covers most.
- **first-flight-sent-twice** (B): a saved 0-RTT request is accepted again behind a proxy (Q16).
Owned elsewhere:
- cs_fundamentals same-noise-twice-gives-it-away (War Story 2).
- cs_fundamentals early-no-gives-the-letter-away (War Story 6).
- cs_fundamentals two-secrets-one-key (ECDH), one-list-opens-many-doors (salt), go-on-where-the-hash-stopped (Q11), stolen-key-opens-nothing-old (6 TLS 1.3).

### Stills
None.

### Page faults
- 14 rotation code allocates an empty array for `newWrapped`, so the wrapped key and the new nonce are lost.
- 14 says rewrap changes the cost from data size to key count; there is one key for each row, so both are one pass over 40M rows. 4 operations against 2 does not give 30×.
- 14 counts 8,000 reads a second against the GCM nonce limit; only encryption uses a nonce.
- 6 says 28 bytes "triples" a 9-byte SSN; 37 / 9 is 4.1×.
- 5 says PBKDF2-600k makes the attacker 1,000,000× slower and the login 600,000× slower; one factor cannot give both (doubt).

## strings_and_text/regex_engine_and_redos.md

### Clips
**one-more-letter-doubles-the-walk** (A)
- Place: 5 blowup, 7 "The blowup, measured"
- Idea: the engine tries each way to cut the run into groups before it says no, so one more letter doubles the work.
- Rests on: "each extra pair of characters roughly quadruples the time"
- Steps: 1 four letters and a `!`. 2 the engine takes all, end fails. 3 it gives one back and cuts again. 4 the tree shows 8 cuts. 5 add one letter: 16. 6 the counter climbs, 56 ms to 3878 ms. 7 possessive form: takes all, never gives back, one try, no.
- Numbers: 8 cuts for n = 4; n = 22 to 28 times from the page.
- Diagram: replaces the blowup flowchart, which draws 5 of the 8 cuts.

- **failed-start-is-written-down** (B): HotSpot keeps the positions where a loop failed; a nested group clears the note (7).
- **slow-page-fails-the-health-check** (B): one long comment, the home page stalls, the balancer drops each server (14).
- **two-stars-try-every-cut** (B): `.*.*=` tries each split point (14 Cloudflare).

### Stills
None.

### Page faults
- 4 code comment: `<.+>` on `<a><b>` matches all, "then backtracks to `<a>`". A greedy match keeps `<a><b>`.
- 5 blowup diagram draws 5 splits of `aaaa`; the walk below counts 8.
- 7 calls `(\w+\s?)*` a quadratic pattern that a 256 cap makes free; the same section lists it as a ReDoS shape.
- 8 table says RE2 is leftmost-longest; RE2 gives leftmost-first unless set (needs source).

## strings_and_text/strings_and_text.md

### Clips
No A clip: layouts and tables show these, and the loop copy is listed above.
- **one-wide-character-widens-the-whole-string** (B): one code point above 255 doubles the whole array (6.10).
- **cut-splits-the-flag** (B): a code-point cut leaves half a flag (6.8, Pitfall 6).
- **same-look-two-buckets** (B): NFC and NFD keys land in two map slots (6.9).
- **equal-strings-end-up-sharing-one-array** (B): the collector points two strings at one array, `==` stays false (6.2).
Owned elsewhere:
- java each-turn-copies-the-whole-string (`performance_and_tuning`, Pitfall 1 and 6.3).

### Stills
None.

### Page faults
- 6.10 and Q19 say `"user-agentµ"` is UTF16 at 22 bytes. `µ` is U+00B5, checked in the file, so it stays Latin-1 at 11 bytes.
- Q15 says `"polygenelubricants"` hashes to 0; it is the known `Integer.MIN_VALUE` example.
- 5 says the saving "varies between roughly 40 and 50 percent"; the walk under it gives 14% and 33%.
- 6.11 zero-copy code uses `regionMatches(c3 + 1, "OK", 0, 2)`, which also accepts `OKAY`; the first version uses `equals`.
- Q3 says `MH_INLINE_COPY` by default; 6.4 says the strategy menu is gone.
- 14 gives 18% CPU for 50,000 calls of 412 ns a second; that is about 2% of one core (doubt).
- 3 dates the heap string table to Java 7u40; `jvm_internals` says Java 7 (needs source).

## structured_concurrency_and_loom/structured_concurrency_and_loom.md

### Clips
**pinned-carriers-stall-the-rest** (A)
- Place: 6.2 "The Pinning Problem", Q2, Q13
- Idea: a thread blocked inside native code keeps its carrier, so only as many calls run as there are cores.
- Rests on: "your concurrency ceiling silently drops from 'as many as memory allows' to 'exactly the number of carrier threads,'"
- Steps: 1 8 carriers, 64 virtual threads. 2 a normal wait: thread steps off, carrier takes the next. 3 all 64 wait together, done in 105 ms. 4 native wait: thread stays on the carrier. 5 8 carriers full, 56 threads queue. 6 done in waves, 840 ms. 7 move native calls to a side pool: carriers free again.
- Numbers: 8, 64, 100 ms, 105 ms, 840 ms, 32 side threads.
- Diagram: none for pinning.
- Same idea elsewhere: replaces the B entry of this name under `java9_to_21_features`. Make it here.

- **one-buffer-per-thread-times-100000** (B): a ThreadLocal copy for each virtual thread, 12.5 MiB against 6.4 GB (6.7).
- **permits-instead-of-a-small-pool** (B): each task has a thread and waits for one of 10 permits (6.9).
Owned elsewhere:
- backend waiting-thread-leaves-its-carrier (5 scheduling, 6.6, Q6).
- java siblings-run-on-after-the-timeout (6.3 scope fan-out).
- java binding-gone-when-the-late-task-runs (6.5).

### Stills
None.

### Page faults
- 6.8 says time blocked inside a native call never shows in `jdk.VirtualThreadPinned`; Q13 finds its JNI pinning with that event.
- 6.5 broken code says a "virtual thread from pool" may carry the old ThreadLocal value; virtual threads are not pooled, and a new one does not see it.
- 14 lesson says "the 97% reduction in code complexity was not" acceptable; it was the gain.
- Q13 gives 4 s latency for 100 requests on 8 carriers; 12.5 waves of 100 ms is 1.25 s.
- 6.2 says a higher `maxPoolSize` gives more carriers to pinned work; `parallelism` sets that (needs source).
- Q6 says file reads unmount; most file calls keep the carrier (needs source).

## testing_junit_mockito/testing_junit_mockito.md

### Clips
**sleep-guesses-awaitility-looks-again** (A)
- Place: 6 "Async Assertions with Awaitility", Q6
- Idea: a fixed sleep checks once at a guessed time; polling checks often and stops at the first success.
- Rests on: "The sleep has to cover the slowest CI run, so every run pays the worst case, and a loaded build agent still fails it."
- Steps: 1 the test submits an order, a listener works on another thread. 2 sleep 2000 ms: fast run, the order ships early, the test still waits. 3 slow run: it ships after 2 s, the check fails. 4 polling: one look each 50 ms. 5 fast run: passes at once. 6 slow run: keeps looking, passes before 5 s.
- Numbers: 2000 ms, 50 ms, 5 s from the page; listener times are example values.
- Diagram: none, new.
- Same idea elsewhere: any async test page; one clip.

- **start-gate-releases-all-threads** (B): ten threads wait on one latch, start together, the test waits on a second latch (6, Q5).
- **delete-on-exit-never-runs** (B): the CI job is killed, the temp file stays; `@TempDir` removes its own (6).
- **stubbing-a-spy-runs-the-real-method** (B): `when(spy.x())` calls the real method first, `doReturn` does not (6, war story 3).
Owned elsewhere:
- backend planted-bug-survives-a-weak-test (6 Mutation Testing, Q20).
- backend random-input-shrinks-to-one (6 jqwik, Q23).

### Stills
- Section 3 or Q4: test pyramid beside the ice-cream cone; 1,200 / 225 / 75 tests against 75 unit and 1,200 end-to-end (section 14).

### Page faults
- War story 1 says field injection needs the field name to match the mock name; Mockito matches by type first and uses the name only for two of one type (needs source).
- 14 says an unmatched constructor falls back to field or setter injection; Mockito passes null to the constructor and does not fall back (needs source).
- Q18 Short line says strict stubbing fails a stub that "no test in the class ever calls"; the check is per test, which is why 6 offers `lenient()` for a shared `@BeforeEach`.
- 6 PIT: "reruns the suite once per surviving mutation candidate"; it runs tests for each mutant, not only survivors.
- Q19 says the static mock is per thread and a leak "corrupts every later test in that JVM"; only later tests on that thread.
- Q1 and Q15 ask the same question.

## TOTALS

- Pages: 56, none left.
- A clips: 39.
- B clips: 103 names. `pinned-carriers-stall-the-rest` had a B line first and is A now.
- Missing stills: 40.
- Page fault lines: 317.
