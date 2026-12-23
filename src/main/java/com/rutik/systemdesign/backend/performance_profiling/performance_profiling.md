# Performance Profiling

> **See also:** [Off-CPU & eBPF Analysis](../off_cpu_and_ebpf_analysis/off_cpu_and_ebpf_analysis.md) for time a thread spends blocked, which an on-CPU profile cannot show; [Performance Engineering Method](../performance_engineering_method/performance_engineering_method.md) for deciding what to profile before you attach a profiler.

## 1. Concept Overview

Performance profiling is the process of measuring where a Java application spends its time and memory. Without profiling, performance optimization is guesswork — you risk optimizing hot code that is not the bottleneck, or missing a subtle memory leak that only manifests after days of operation. Production-safe profiling is the art of gathering performance data without significantly impacting the running system.

Java has a rich profiling ecosystem: async-profiler for CPU and allocation profiling with low overhead, Java Flight Recorder (JFR) for continuous, production-safe telemetry, heap dump analysis for memory leaks, and thread dump analysis for concurrency issues. Reading a flamegraph and a GC log is a core skill for any senior backend engineer.

For profiling Rust binaries, see [Profiling and Benchmarking](../../rust/profiling_and_benchmarking/profiling_and_benchmarking.md) in `rust/`.

---

## 2. Intuition

> **One-line analogy**: Profiling a Java application is like giving a GPS tracker and a fitness monitor to every line of your code — you learn not just where it goes but how long it stays there and how much energy it burns.

**Mental model**: A CPU profiler takes samples of the call stack at regular intervals (e.g., every 1ms). The frequency with which a method appears in samples correlates with the time spent in that method. A flamegraph visualizes this: width proportional to time. Heap profilers track allocation sites — where objects are created. GC logs show how often the garbage collector runs and how long it pauses.

**Why it matters**: "My service is slow" needs a precise answer. Is it CPU-bound (tight computation loop)? IO-bound (waiting for database, external API)? Memory pressure (frequent GC pauses)? Lock contention (threads waiting)? Each diagnosis has different solutions. Profiling gives you the precise answer.

**Key insight**: The biggest profiling mistake is running intrusive profilers in production — JVM TI-based profilers like VisualVM use safepoints, which can pause the JVM for profiling overhead. Use async-profiler (it walks the stack from a timer signal, not at safepoints) for production profiling with < 5% overhead.

---

## 3. Core Principles

- **Sample-based vs instrumentation-based**: Sample profilers periodically snapshot the call stack (low overhead). Instrumentation profilers add code to every method entry/exit (accurate but high overhead, not for production).
- **Safepoint bias**: Traditional JVM profilers wait for safepoints to take stack samples. Code that runs frequently between safepoints (tight loops) appears to not consume CPU. async-profiler avoids safepoint bias because it walks the stack from a signal handler, using HotSpot's VMStructs by default since version 4.2. JFR's sampler is also asynchronous: from JDK 25 (JEP 518, cooperative sampling) it records the interrupted thread's program counter and stack pointer, then the thread rebuilds that stack at its next safepoint, so the sample location is not biased toward safepoints.
- **Heap allocation tracking**: Tracking every allocation is expensive. Use allocation sampling (track a sample of allocations) or allocation profiling (track allocations of specific types).
- **Production safety**: JFR is the only profiler designed specifically for continuous production use (~1-2% overhead). async-profiler is also production-safe at intervals > 1ms.

---

## 4. Types / Architectures / Strategies

### 4.1 Profiling Tool Comparison

| Tool | Type | Overhead | Production Safe | Use Case |
|------|------|---------|----------------|---------|
| async-profiler | CPU/alloc/lock (native) | < 5% | Yes | CPU hotspots, allocation profiling, lock contention |
| Java Flight Recorder | Event-based | 1-2% | Yes (designed for it) | Continuous telemetry, GC, I/O, method profiling |
| JFR CPU-time sampling (`jdk.CPUTimeSample`, JEP 509) | CPU-time sampler in the JVM | Low at the default 500 samples/s | Yes; JDK 25+, Linux only, experimental | Agent-free CPU flamegraphs that count CPU time spent in native code called from Java |
| JFR method timing and tracing (`jdk.MethodTiming`, `jdk.MethodTrace`, JEP 520) | JVM-injected bytecode for filtered methods | Scales with call rate of the matched methods | Yes, for a narrow filter | Call count and min/avg/max time, or a stack per call, for named methods |
| Java Mission Control (JMC) | JFR UI | None (analysis) | Yes | Analyzing JFR recordings |
| VisualVM | CPU/heap/thread | 5-30% | Dev/test only | Interactive exploration |
| YourKit | CPU/memory | 2-10% | Limited | Deep allocation analysis |
| Arthas (Alibaba) | Runtime diagnostics | Low | Yes | Dynamic tracing, method tracing |
| async-profiler flamegraph | Visualization | None | N/A | Identify hotspots from samples |

### 4.2 GC Algorithm Selection

| GC | Availability on Java 25 | Pause Target | Throughput | Use Case |
|----|-------------|-------------|------------|---------|
| Serial GC | `-XX:+UseSerialGC` | N/A | High | Single-threaded, tiny heap |
| Parallel GC | `-XX:+UseParallelGC` (was the JDK 8 default) | N/A | Highest | Batch processing |
| G1 GC | Default on server-class machines since JDK 9; through JDK 26 ergonomics pick Serial below 2 CPUs or 1792 MB, which many container limits hit, so set `-XX:+UseG1GC` explicitly. JDK 27 (JEP 523) makes G1 the default everywhere | 200ms (configurable) | High | Balanced latency/throughput |
| ZGC | `-XX:+UseZGC`; generational-only since JDK 24 (JEP 490) | Sub-millisecond (<1ms) | Good | Low-latency services |
| Shenandoah | `-XX:+UseShenandoahGC`; generational mode is a product feature since JDK 25 (JEP 521), opt in with `-XX:ShenandoahGCMode=generational` | Sub-millisecond | Good | Low-latency |

### 4.3 Thread States for Diagnosis

| Thread State | Meaning | Likely Cause |
|-------------|---------|-------------|
| RUNNABLE | Running on CPU | CPU-bound work or OS I/O (in OS kernel) |
| BLOCKED | Waiting for monitor (synchronized) | Lock contention |
| WAITING | Waiting indefinitely (Object.wait, park) | Thread pool idle or deadlock |
| TIMED_WAITING | Waiting with timeout (sleep, wait(ms), join(ms)) | Sleeping, scheduled task idle |

Threads move through these states as they contend for locks, park, or sleep — a thread dump is really a snapshot sample of these transitions. BLOCKED and WAITING are the two states to search for first when diagnosing contention or a stuck pool (see Section 6.4):

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    [*] --> RUNNABLE: start()
    RUNNABLE --> BLOCKED: enter synchronized<br/>monitor held elsewhere
    BLOCKED --> RUNNABLE: monitor acquired
    RUNNABLE --> WAITING: Object.wait()<br/>LockSupport.park()
    WAITING --> RUNNABLE: notify()/notifyAll()<br/>unpark()
    RUNNABLE --> TIMED_WAITING: sleep(ms)<br/>wait(ms), join(ms)
    TIMED_WAITING --> RUNNABLE: timeout elapses<br/>or notified early
    RUNNABLE --> [*]: run() returns

    class RUNNABLE train
    class BLOCKED lossN
    class WAITING frozen
    class TIMED_WAITING mathOp
```

---

## 5. Architecture Diagrams

### Flamegraph Anatomy

```
Width = time spent (or allocation count)
Y-axis = call stack depth (bottom = thread root, top = leaf)

|                    main                          |
|         run()                         wait()     |
|  processRequest()           ...                  |
|  queryDB()  serialize()                          |
|  execute()  toJson()                             |
|  parse()    format()                             |

Reading: frames at the bottom are wide because every sample passes through them.
Self time sits in the frames at the top of each tower.
If "queryDB" is wide, DB calls dominate.
If "serialize" is wide, serialization dominates.
Icicle chart (inverted): same but top-down.

Hotspot identification:
  Look for wide plateau frames near the top of stacks.
  These are "hot" methods — they appear in many samples.
```

### GC Log Analysis

```
G1GC Log (-Xlog:gc*):
[1.234s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause)
                   15M->8M(128M) 12.123ms

Parse:
  1.234s     = time since JVM start
  GC(1)      = GC event #1
  Pause Young = collected young generation
  Normal      = normal evacuation (not humongous objects)
  15M->8M    = heap before -> heap after
  (128M)     = total heap committed
  12.123ms   = pause duration

Warning signs:
  Pause > 200ms → G1 missing its pause target (increase heap or tune regions)
  Frequent GCs (< 1 second between) → heap too small or allocation rate too high
  "To-space exhausted" → insufficient survivor space, increase -Xmx
  Full GC → G1 falling back to stop-the-world (very bad for latency)

Key metrics:
  GC throughput = time not in GC / total time. Target: > 95%
  Allocation rate = MB/s of new object allocation
  Promotion rate = MB/s of objects surviving to old gen
```

**What the formula is telling you.** "GC throughput answers *how much of your CPU did the
collector take*, and it is deliberately blind to *how it took it* — which is why a single
number can look healthy while every user is seeing pauses." Written out:

```
GC throughput = 1 - (pause_duration / interval_between_pauses)
```

| Symbol | What it is |
|--------|------------|
| `pause_duration` | Stop-the-world time for one collection. The `12.123ms` field in the log |
| `interval_between_pauses` | Wall-clock time between two GC events. Derived from the `1.234s` timestamps |
| `pause / interval` | Fraction of wall-clock spent stopped. The "GC tax" |
| `1 - tax` | GC throughput. The `> 95%` target above |

**Walk one example.** Two very different services, both with a 50ms pause:

```
                        pause    interval    tax = pause/interval    throughput
  batch job              50 ms     30 s      0.05 / 30  = 0.167%      99.83%
  latency-sensitive      50 ms      2 s      0.05 /  2  = 2.5%        97.50%

  Both clear the 95% target. Both have the SAME 50ms pause.
  But a request landing in a pause is delayed 50ms either way, and the second
  service opens that trap 15x more often -- 1,800 pauses/hour vs 120.
```

This is why the two numbers are not interchangeable. Throughput is the metric for a batch job,
where only total wall-clock matters and nobody is waiting on an individual response. **Pause
duration** is the metric for a request-serving service, because it lands directly in some
user's p99. Tuning `-XX:MaxGCPauseMillis` trades the first for the second: shorter pause targets
mean G1 collects smaller region sets more often, so total GC time — and therefore the
throughput number — gets *worse* while the tail latency you actually care about gets better.

**Reading the two rate metrics.** Allocation rate is what sets the interval in the formula
above: `interval ≈ young_gen_size / allocation_rate`. Netflix's 500 MB/s allocation from §7
against a 2 GB young generation gives `2048 / 500 = 4.1` seconds between young collections —
kill that allocation and the interval stretches, which is exactly the "GC frequency reduced by
80%" they reported. Promotion rate is the more dangerous one: objects surviving into old gen
are what eventually force a Full GC, so a steadily climbing promotion rate is a leak signature,
not a tuning problem.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Starting async-profiler

```bash
# Attach to running JVM (PID 12345) for 30 seconds
asprof -d 30 -f /tmp/flamegraph.html 12345

# CPU profiling with 1ms interval (production-safe)
asprof -e cpu -i 1ms -d 60 -f /tmp/cpu.html 12345

# Allocation profiling (track allocations, every 512KB sample)
asprof -e alloc -i 512k -d 60 -f /tmp/alloc.html 12345

# Lock contention profiling
asprof -e lock -d 60 -f /tmp/lock.html 12345

# Wall clock profiling (includes threads waiting for I/O)
asprof -e wall -d 60 -f /tmp/wall.html 12345
# Useful for identifying latency from I/O, not just CPU hotspots
```

### 6.2 JFR Recording

```java
// Programmatic JFR recording
import jdk.jfr.Recording;
import jdk.jfr.consumer.RecordingFile;

// Start a recording
Recording recording = new Recording();
recording.enable("jdk.ExecutionSample").withPeriod(Duration.ofMillis(20));
recording.enable("jdk.GarbageCollection");
recording.enable("jdk.JavaMonitorWait");
recording.enable("jdk.SocketRead").withThreshold(Duration.ofMillis(10));
recording.enable("jdk.FileWrite").withThreshold(Duration.ofMillis(10));
recording.setDestination(Paths.get("/tmp/app.jfr"));
recording.setMaxSize(100 * 1024 * 1024);  // 100 MB ring buffer
recording.start();

// Command line equivalent:
// java -XX:StartFlightRecording=duration=60s,filename=app.jfr,
//          settings=profile MyApp

// Continuous recording (ring buffer, dump on demand):
// java -XX:StartFlightRecording=maxsize=200m,maxage=1d MyApp
// jcmd <pid> JFR.dump name=1 filename=/tmp/dump.jfr

// Custom JFR event
@Label("Database Query")
@Category("Application")
@StackTrace(true)
public class DatabaseQueryEvent extends Event {
    @Label("Query") String query;
    @Label("Duration MS") long durationMs;
    @Label("Rows Returned") int rows;
}

// Usage:
DatabaseQueryEvent event = new DatabaseQueryEvent();
event.begin();
ResultSet rs = statement.executeQuery(sql);
event.commit();  // records if duration > event threshold
```

**JDK 25 additions: CPU-time sampling and method timing.** `jdk.ExecutionSample` fires on wall-clock intervals, picks a subset of threads that are running Java code, and can drop samples without saying so. JEP 509 adds `jdk.CPUTimeSample`, driven by the Linux kernel's per-thread CPU-time timer, so a sample is taken only after a thread has burned CPU, native code called from Java is attributed to the Java caller, and dropped samples are counted in `jdk.CPUTimeSamplesLost`. JEP 520 adds `jdk.MethodTiming` (invocation count plus approximate min, average, and max duration) and `jdk.MethodTrace` (a stack trace per call) for methods named in a filter; the JVM injects the bytecode itself and removes it when the recording stops.

```bash
# CPU-time profile, Linux only, experimental in JDK 25.
# throttle=500/s (default) spreads 500 samples/s over all threads; throttle=10ms samples
# each thread per 10 ms of its own CPU time (the bundled profile.jfc uses 10ms).
java -XX:StartFlightRecording=jdk.CPUTimeSample#enabled=true,jdk.CPUTimeSample#throttle=10ms,filename=cpu.jfr -jar app.jar
jfr view cpu-time-hot-methods cpu.jfr

# Time every JAX-RS GET handler in a running JVM, no agent and no restart
jcmd <pid> JFR.start method-timing=@jakarta.ws.rs.GET
jcmd <pid> JFR.view method-timing

# Stack per call for one method; separate several targets with ';'
java -XX:StartFlightRecording:jdk.MethodTrace#filter=java.util.HashMap::resize,filename=trace.jfr -jar app.jar
```

JEP 520 states that it does not aim to stay within JFR's usual 1% overhead: every matched call pays for the injected event, so a filter that matches a hot method or a whole package slows the service. Time a handful of methods, and use sampling for anything broad.

**Redaction before a recording leaves the host.** A `.jfr` file carries the JVM command line (`jdk.JVMInformation`), every environment variable (`jdk.InitialEnvironmentVariable`), and every system property (`jdk.InitialSystemProperty`), so a recording attached to a ticket can leak a database password. From JDK 27 (JEP 536) JFR redacts these inside the JVM and writes `[REDACTED]`: by default any key matching patterns such as `*password*`, `*secret*`, `*token*`, `*api*key*`, or `*auth*`. Extend the lists with `-XX:FlightRecorderOptions:redact-key=+*dsn*` (key filters) and `redact-argument` (command-line filters); `none` turns a list off, and `-Xlog:jfr+redact=debug` shows which filter matched. On JDK 26 and earlier nothing is redacted, so scrub or restrict the file yourself.

### 6.3 Heap Dump Analysis

```bash
# Generate heap dump (add jmap to PATH)
jmap -dump:format=b,file=/tmp/heap.hprof <pid>

# Or trigger from application on OOM (add to JVM args):
-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/tmp/

# Shallow sizes depend on the object header: JDK 27 turns on compact
# object headers by default (JEP 534), 12 -> 8 bytes per object.
# Compare dumps from the same JDK and header mode.

# Analyze with Eclipse MAT (Memory Analyzer Tool)
# Key views:
#   Dominator Tree: shows largest objects and what's preventing GC
#   Leak Suspects: automated analysis
#   OQL (Object Query Language): query heap like a database
#     SELECT * FROM java.util.HashMap WHERE size > 100000

# Common leak patterns:
#   1. ThreadLocal variables not removed: Map held by thread, thread in pool → leak
#      Fix: always call threadLocal.remove() in finally block
#
#   2. Static collections growing indefinitely
#      Fix: eviction policy, size limits, WeakHashMap for caches
#
#   3. Event listeners not deregistered
#      Fix: unregister on lifecycle events; use WeakReference for listeners
#
#   4. HttpSession storing large objects (web tier)
#      Fix: keep sessions lightweight; store IDs, not objects
```

Compact object headers cut the header of every object from 96 to 64 bits; JEP 534 reports 22% less heap on SPECjbb2015. A service upgraded from JDK 25 to 27 can show a smaller live set with no code change, so do not read the drop as a leak fix. Turn it off with `-XX:-UseCompactObjectHeaders`. Header layout is in [JVM internals](../../java/jvm_internals/jvm_internals.md).

### 6.4 Thread Dump Analysis

```bash
# Generate thread dump
jstack -l <pid> > /tmp/thread-dump.txt

# Or via kill signal on Unix:
kill -3 <pid>

# Or via JMX/Spring Boot Actuator:
GET /actuator/threaddump

# Deadlock detection (jstack highlights automatically):
Found 1 deadlock:
  Thread-1:
    waiting to lock <0x0000000787a5e440> (java.lang.Object)
    which is held by Thread-2
  Thread-2:
    waiting to lock <0x0000000787a5e430> (java.lang.Object)
    which is held by Thread-1

# High BLOCKED count = lock contention:
# 1. Many threads BLOCKED on same lock address = single hot lock
#    Fix: reduce synchronized scope, use striped locks, or lock-free structures

# All threads WAITING in pool queue = thread pool exhausted:
# Fix: increase pool size or reduce task duration

# Many threads in TIMED_WAITING with sleep()/Condition.await() = normal idle

# Thread dump patterns by problem:
# CPU spike: many threads RUNNABLE in the same method
# Deadlock: cyclic BLOCKED chains
# Thread pool exhaustion: WAITING in pool.take() + many tasks queued
# Slow dependency: many threads WAITING/BLOCKED in external call
```

The jstack excerpt above is a textbook circular wait: Thread-1 is BLOCKED on a lock held by Thread-2, while Thread-2 is BLOCKED on a lock held by Thread-1. Drawing the wait-for graph makes the cycle — and why neither thread can ever proceed — immediately obvious:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    T1(["Thread-1<br/>BLOCKED"]) -->|"waits for lock B<br/>held by"| T2(["Thread-2<br/>BLOCKED"])
    T2 -->|"waits for lock A<br/>held by"| T1
    T1 -.-> D{"Deadlock:<br/>no progress"}
    T2 -.-> D

    class T1,T2 lossN
    class D mathOp
```

jstack's automatic deadlock detector flags exactly this pattern — each thread holds the lock the other is waiting for, so the cycle never breaks without external intervention (thread kill or JVM restart).

---

## 7. Real-World Examples

**Netflix Hollow**: Netflix uses async-profiler in production to profile their Hollow data store service. They found a hot allocation in their delta application path using allocation profiling — a helper object created on every record update was causing 500 MB/s allocation rate, triggering frequent GCs. Eliminating the allocation reduced GC frequency by 80%.

**Disabling C2 JIT for profile consistency**: Some performance-sensitive code paths (trading systems, game servers) disable JIT compilation on specific methods to get predictable, non-JIT latency. JIT can introduce unexpected latency spikes during first-time compilation.

---

## 8. Tradeoffs

| Profiler | Accuracy | Overhead | Deployment |
|----------|---------|---------|-----------|
| async-profiler CPU | High (no safepoint bias) | Low (<5%) | Production |
| JFR | Very high (event-based) | Very low (1-2%) | Production |
| JFR `jdk.CPUTimeSample` (JDK 25) | High (CPU-time driven, counts lost samples) | Low | Production, Linux only |
| JFR method timing (JDK 25) | Exact counts for the filtered methods | Proportional to matched call rate | Production, narrow filters only |
| VisualVM | Medium (safepoint bias) | High (5-30%) | Dev/test |
| Allocation sampling | Approximation | Low | Production |
| Exact allocation | Perfect | Very high | Dev/test only |

---

## 9. When to Use / When NOT to Use

**async-profiler in production**: Use for targeted investigations (15-60 second profiling runs) when you have a known performance problem. Do not run continuously at high sampling rates — 1ms interval for 60 seconds is fine; 0.1ms interval continuously is risky.

**JFR continuous recording**: Enable on all production JVMs with a ring buffer (200 MB). Dump on demand when a problem occurs. The recording captures the last 1-24 hours of telemetry, invaluable for post-mortem analysis.

**Heap dump**: Use only when diagnosing a memory leak or OOM. Heap dumps of large heaps (>4 GB) can cause JVM pause during dump. Use `jmap -histo:live` for a quick object histogram without a full heap dump.

---

## 10. Common Pitfalls

**Safepoint bias in traditional profilers**: VisualVM and older profilers sample only at JVM safepoints. Tight loops without safepoints (character parsing, hash computation) appear to consume zero CPU in these profiles. async-profiler samples from a timer signal at any point in execution, so use it for accurate CPU profiling.

<!-- clip sampler-misses-the-hot-loop -->

**Off-heap memory leaks not visible in heap dumps**: Direct ByteBuffers (NIO, Netty), JNI-allocated memory, and memory-mapped files are not in the heap. A service leaking off-heap memory shows normal heap metrics but grows in system RSS. Use JFR's `jdk.DirectBufferStatistics` event or `/proc/<pid>/smaps` to measure off-heap usage.

**A 1-CPU pod silently runs SerialGC**: Through JDK 26, a JVM with no collector flag picks Serial when it sees one CPU or less than 1792 MB of memory, and container limits are what it sees. A Java 25 service in a pod with `cpu: 1` or a 1 Gi memory limit gets single-threaded stop-the-world collections and p99 spikes while the dashboard still says "G1 default". Check with `java -Xlog:gc -version` or `jcmd <pid> VM.flags` and set `-XX:+UseG1GC` explicitly. JDK 27 (JEP 523) picks G1 in every environment.

**GC pause time vs GC throughput confusion**: A GC with 50ms pause every 30 seconds (throughput = 1 - 0.05/30 = 99.83%) is very different from 50ms pause every 2 seconds (throughput = 97.5%). High throughput (low % of time in GC) is important for batch jobs. Low pause times are important for latency-sensitive services. G1's `-XX:MaxGCPauseMillis=50` targets pause time; Parallel GC maximizes throughput.

**Treating `jdk.ExecutionSample` as a CPU profile**: The classic JFR method sampler fires on elapsed-time intervals for a subset of threads running Java code, skips native frames, and can lose samples without reporting it, so a JNI-heavy or many-thread service looks different from its real CPU use. On JDK 25 on Linux, enable `jdk.CPUTimeSample` for CPU questions and check `jdk.CPUTimeSamplesLost` before trusting the flamegraph.

**Profiling the wrong thing**: A service is slow. The profiler shows 80% of CPU in `serialize()`. The developer optimizes serialization. But the actual slowness was 500ms DB query latency invisible to CPU profiling because the thread was WAITING (not RUNNABLE) during the query. CPU profilers only show CPU time — use wall-clock profiling (`-e wall`) to see where threads spend time including I/O waits.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| async-profiler | Low-overhead CPU/alloc/lock profiling |
| Java Flight Recorder | Continuous event recording |
| Java Mission Control | JFR recording analysis GUI |
| `jfr view` / `jcmd JFR.view` | Text views of a recording, for example `cpu-time-hot-methods` and `method-timing` (JDK 25) |
| JFR redaction (JEP 536, JDK 27) | Masks secrets in JVM args, env vars, and system properties inside the recording |
| Eclipse MAT | Heap dump analysis |
| `jstack` | Thread dump (diagnose deadlocks/contention) |
| `jmap` | Heap dump, heap histogram |
| `jstat` | JVM statistics (GC, class loading) |
| `jcmd` | JVM diagnostics (JFR control, thread dump, GC) |
| Arthas | Dynamic tracing (watch method args/return values) |
| Grafana + Micrometer | Production GC metrics, heap usage |

---

## 12. Interview Questions with Answers

**Q: How do you find the cause of high CPU usage in a Java application?**
**Short:** Take a CPU-time flamegraph (async-profiler, or JFR jdk.CPUTimeSample on JDK 25 Linux) and find the widest frames near the top of the stacks.

Take a 30-60 second CPU profile with async-profiler (`-e cpu`), or on JDK 25+ on Linux a JFR recording with `jdk.CPUTimeSample` enabled. Generate a flamegraph. The widest frames near the top of stacks are the CPU hotspots. Look for business logic (your code) vs framework code vs GC. If GC is wide, investigate allocation rate. If serialization or parsing is wide, optimize the data format. If a specific method is wide, inspect it for inefficiencies (unnecessary object creation, redundant computation, unoptimized algorithms).

**Q: What is safepoint bias and why does it matter?**
**Short:** A profiler that samples only at JVM safepoints never sees time inside a tight loop with no safepoint poll, so the hottest loop can look idle.

Traditional JVM profilers (VisualVM, JProfiler with some modes) take stack samples only at JVM safepoints — points where the JVM can pause all threads (method boundaries, loop back-edges, before allocations). Tight loops without safepoints appear to consume zero CPU in these profiles. async-profiler walks the stack from a signal handler (HotSpot VMStructs by default since 4.2), so it can sample at any point in execution, including inside tight loops. Safepoint bias matters when you have CPU-intensive tight loops — traditional profilers will incorrectly show them as not consuming CPU.

**Q: Why might a Java service in a small Kubernetes pod run SerialGC, and how do you stop it?**
**Short:** Through JDK 26, ergonomics pick Serial when the container shows one CPU or under 1792 MB; set `-XX:+UseG1GC` or move to JDK 27.

The JVM picks a collector from what it can see, and with container support it sees the pod's limits, not the node. Through JDK 26 the rule is: one CPU or less than 1792 MB of physical memory means a "constrained" machine, and the JVM picks SerialGC. So a pod with `limits.cpu: 1` or a 1 Gi memory limit runs a single-threaded stop-the-world collector even though the team believes it runs G1, and the symptom is long young-GC pauses that scale with heap size. Confirm with `jcmd <pid> VM.flags` (look for `UseSerialGC`) or the first `-Xlog:gc` line, which names the collector. Fix it by setting `-XX:+UseG1GC` explicitly in the image, or by upgrading to JDK 27, where JEP 523 makes G1 the default in all environments. A fractional CPU limit is rounded up for this count, so `cpu: 1.5` already gives 2 CPUs and G1.

**Q: How do you diagnose a memory leak in a Java application?**
**Short:** Diagnose a memory leak by comparing heap histograms over time and analyzing a full heap dump's dominator tree for growth.

(1) Take a heap histogram: `jcmd <pid> GC.class_histogram` or `jmap -histo:live <pid>` (`GC.heap_info` is a different command — it prints generation capacity and occupancy, not per-class counts). Look for unexpected object counts growing over time. (2) Compare two heap histograms taken minutes apart — objects growing are suspects. (3) Take a full heap dump and analyze in Eclipse MAT: the Dominator Tree shows which objects hold the most memory; Leak Suspects report automates analysis. (4) Look for classic patterns: static collections growing, ThreadLocal not removed, listeners not unregistered, session objects accumulating.

**Q: How do you read a flamegraph?**
**Short:** A flamegraph's x-axis is time spent, and its widest top-of-stack frames reveal the hottest executing methods.

The x-axis represents time (or sample count) — width means how much time was spent. The y-axis is call stack depth — bottom is the thread entry point, top is the currently executing method. Wide frames near the top are hot methods. To find the bottleneck: identify the widest frame in the visible stack area. If many narrow top frames converge to a wide bottom frame, the bottleneck is that common ancestor. Colors (in async-profiler) represent frame types: green = JIT-compiled Java, aqua = inlined Java, yellow = C++ JVM code, red = native user code, orange = kernel.

**Q: What are the JVM flags for GC logging in production?**
**Short:** Enable unified JVM GC logging with -Xlog:gc* and log rotation to capture pause duration and heap occupancy trends.

Use unified logging: `-Xlog:gc*:file=/tmp/gc.log:time,uptime,level,tags:filecount=10,filesize=20m`. This logs all GC events with timestamps, rotates after 20MB, keeping 10 files. Key events to watch: Pause duration (> MaxGCPauseMillis is a warning), Full GC events (severe latency impact), heap occupancy after GC (approaching heap limit means memory pressure). For G1: also log `-Xlog:gc+phases*` for detailed phase breakdown.

**Q: How do you profile memory allocation rate?**
**Short:** Profile allocation with async-profiler's alloc event or JFR to find which code paths allocate the most and drive young GC.

Use async-profiler with `-e alloc`: samples allocation sites, showing which code paths allocate the most. Alternatively, JFR with the ObjectAllocationInNewTLAB event records allocations. Key metrics: allocation rate (MB/s), top allocation sites, largest allocated types. A high allocation rate (>500 MB/s for typical workloads) causes frequent young GC pauses. Fix: reduce object creation in hot paths (use primitives, reuse objects, use object pools for expensive-to-create objects).

**Q: What is the difference between heap dump and heap histogram?**
**Short:** A heap histogram is a fast, low-impact object-count snapshot; a full heap dump captures every object reference for deep analysis.

A heap histogram (`jmap -histo` or `jcmd <pid> GC.class_histogram`) lists object counts and sizes by class — fast (seconds), low impact. Good for initial diagnosis. A full heap dump (jmap -dump or -XX:+HeapDumpOnOutOfMemoryError) captures the entire heap with object references — can take seconds to minutes for large heaps, requires significant disk space (heap size bytes), and pauses the JVM during the dump (`jmap` and `jcmd GC.heap_dump` both do; JFR takes no heap dumps, but its `jdk.OldObjectSample` event tracks leak candidates without one). Use histogram first; full dump for deep investigation.

**Q: How do you diagnose thread contention?**
**Short:** Diagnose thread contention with a thread dump's BLOCKED count and async-profiler's lock event to find the hot lock.

Take a thread dump with jstack. Count threads in BLOCKED state — high BLOCKED count indicates lock contention. Multiple threads BLOCKED on the same object address indicate a hot lock. Use async-profiler with `-e lock` to identify which locks cause the most contention and which methods hold them. Fix: reduce synchronized scope, replace synchronized with ReentrantLock (tryLock with timeout), use concurrent data structures (ConcurrentHashMap), or striped locks (Guava Striped).

**Q: What JVM flags do you set for a production Spring Boot service?**
**Short:** A production Spring Boot JVM sets heap sizing, G1 with a pause target, OOM heap dumps, GC logging, and continuous JFR.

```bash
java \
  -Xms512m -Xmx2g \                          # heap sizing
  -XX:+UseG1GC \                             # G1 GC (the JVM default; stated explicitly)
  -XX:MaxGCPauseMillis=200 \                 # G1 pause target
  -XX:+HeapDumpOnOutOfMemoryError \          # capture OOM heap dump
  -XX:HeapDumpPath=/var/log/app/heap.hprof \ # heap dump location
  -XX:+ExitOnOutOfMemoryError \              # restart on OOM (let k8s restart pod)
  -Xlog:gc*:file=/var/log/app/gc.log:time,uptime:filecount=5,filesize=20m \
  -XX:StartFlightRecording=maxsize=200m,maxage=1h \ # continuous JFR
  -Dfile.encoding=UTF-8 \
  -jar app.jar
```

**Q: On JDK 25, why would you profile CPU with JFR's jdk.CPUTimeSample instead of the default jdk.ExecutionSample?**
**Short:** ExecutionSample fires on wall-clock intervals for some Java-running threads and loses samples silently; CPUTimeSample fires on each thread's CPU time and counts native code.

`jdk.ExecutionSample` takes stack samples at fixed elapsed-time intervals, picks a subset of threads at each tick, sees only threads executing Java code, and can miss samples without reporting how many, so it under-weights JNI, compression, and crypto work. JEP 509 (JDK 25, Linux only, experimental) adds `jdk.CPUTimeSample`, driven by the kernel's per-thread CPU-time timer: a thread is sampled only after it has used CPU, CPU time in native code called from Java is attributed to the calling Java method (native frames are not shown), and drops are reported in `jdk.CPUTimeSamplesLost`. Enable it with `jdk.CPUTimeSample#enabled=true`, set `throttle=10ms` (per thread CPU time) or `500/s` (the default, across all threads), and read it with `jfr view cpu-time-hot-methods` or a JMC flamegraph. It builds on JEP 518, which makes the sampler record PC and SP and walk the stack at the next safepoint, so it keeps async-profiler's freedom from safepoint bias without attaching an agent. async-profiler still covers kernel frames, lock and allocation modes, and non-Linux hosts.

**Q: How do you measure how often a specific method runs and how long it takes in production, without an agent or a code change?**
**Short:** On JDK 25, start JFR with a method-timing filter (JEP 520); the JVM injects timing bytecode for just those methods and removes it when recording stops.

JEP 520 adds two JFR events. `jdk.MethodTiming` reports invocation count and approximate min, average, and max duration per filtered method; `jdk.MethodTrace` records a stack trace for every call, which answers "who calls this". Filters name a class, a `Class::method`, a bare method such as `::<clinit>`, or an annotation, for example `jcmd <pid> JFR.start method-timing=@jakarta.ws.rs.GET` followed by `jcmd <pid> JFR.view method-timing`. The JVM rewrites bytecode for the matched methods only and restores it afterwards, so no `-javaagent`, Arthas, or redeploy is needed. The cost is per matched call and the JEP says it does not try to stay within JFR's 1% target, so filter a few methods; tracing a hot method or a whole package will slow the service, and a sampling profile is the right tool for broad questions.

**Q: What is async-profiler and how does it avoid safepoint bias?**
**Short:** async-profiler walks the Java stack from a timer signal handler at any point in execution, so its samples carry no safepoint bias.

async-profiler is a low-overhead profiler for Java that samples call stacks from a signal handler driven by Linux perf_events or a timer. Since version 4.2 it walks the Java stack itself with HotSpot's VMStructs (the `--cstack vm` mode), which works at any instruction, not just at JVM safepoints. This eliminates safepoint bias. async-profiler also uses perf_events to sample native and kernel frames, giving a complete picture including time spent in system calls and native libraries — which traditional JVM profilers miss entirely.

**Q: How do you find the root cause of a garbage collection spike?**
**Short:** Find a GC spike's cause by checking the GC log's event type and heap occupancy, then profiling allocation for a young GC spike.

(1) Check GC logs for the spike: what GC event type (Young, Mixed, Full)? What was the heap occupancy before and after? (2) Full GC: old generation full — memory pressure, possibly a leak. (3) Young GC spike: high allocation rate, possibly a hot code path creating many objects. Use async-profiler `-e alloc` to find the allocation site. (4) Check promotion rate — if young objects are surviving to old gen quickly, the survivor spaces are too small — **lower** `-XX:SurvivorRatio`, which is the eden-to-survivor size ratio, so a smaller value means larger survivor spaces (raising it shrinks them) — or objects genuinely live too long, in which case raise `-XX:MaxTenuringThreshold`. (5) Check for humongous object allocations (objects of at least half a G1 region, which is 512 KB when the region size is 1 MB, as it is on heaps up to about 2 GB) — these bypass young gen and go directly to old gen.

**Q: What is the difference between wall-clock profiling and CPU profiling?**
**Short:** CPU profiling samples only running threads, while wall-clock profiling also captures threads blocked or waiting on I/O.

CPU profiling (`-e cpu`) samples threads only when they are running on CPU (RUNNABLE state). It shows where CPU time is spent. Wall-clock profiling (`-e wall`) samples all threads regardless of state — including threads waiting for I/O, blocked on locks, or sleeping. For latency investigations where a request is slow but CPU usage is low (waiting for database, waiting for network, waiting for a lock), wall-clock profiling reveals where the wall time is spent. CPU profiling would show almost nothing for a primarily I/O-bound request.

**Q: How do you detect and fix high allocation pressure?**
**Short:** Detect high allocation with async-profiler's alloc event, then fix it with object pooling and primitives in hot paths.

Detection: async-profiler `-e alloc` shows top allocation sites. JFR's jdk.ObjectAllocationInNewTLAB shows allocations per code path. GC frequency > once every 5 seconds for a typical service indicates high allocation. Fix strategies: (1) Object pooling for frequently created/destroyed objects (e.g., StringBuilder, ByteBuffer, database result objects). (2) Replace boxed types with primitives in hot paths (Integer → int, HashMap<Long,Long> → use a primitive map library). (3) Reduce intermediate object creation in streams/lambdas (use traditional for-loops for allocation-sensitive code). (4) Escape analysis: the JVM may already eliminate short-lived non-escaping allocations by scalar replacement, and an eliminated allocation is emitted by no JFR event at all — so a path that looks allocation-heavy in source but never appears under `jdk.ObjectAllocationSample` is most likely already optimized away, and adding a pool there buys nothing.

**Q: What production signals indicate a need for profiling?**
**Short:** High CPU without high throughput, growing heap usage, low GC throughput, and a widening p99-to-p50 gap all signal profiling is needed.

High CPU utilization without high throughput (CPU-intensive processing). Increasing heap usage over time (memory leak). GC throughput < 95% (too much time in GC). Latency p99 >> p50 (long-tail latency from GC pauses, lock contention, or occasional slow I/O). Thread pool rejection or queue depth growing (thread pool exhaustion or slow tasks). JVM OOM errors in logs. Service response time degrading after running for hours (heap pressure, leak, fragmentation).

**Q: How do you diagnose off-heap memory leaks that don't show up in a heap dump?**
**Short:** Off-heap leaks like direct ByteBuffers grow process RSS without appearing in a heap dump, since they sit outside the managed heap.

Off-heap leaks live outside the JVM heap entirely, so a heap dump shows normal usage while the process's system RSS keeps growing. Direct ByteBuffers (NIO, Netty), JNI-allocated native memory, and memory-mapped files are the usual sources, and none of them appear in `jmap` or Eclipse MAT because those tools only inspect the managed heap. Use JFR's `jdk.DirectBufferStatistics` event to track direct buffer allocation over time, or inspect `/proc/<pid>/smaps` on Linux to see the process's actual memory map segment by segment. A service whose heap metrics look flat but whose container gets OOM-killed by the kernel is the classic symptom — check off-heap sources before assuming the heap dump tool missed something.

**Q: How do you choose between G1, ZGC, and Shenandoah for a production service?**
**Short:** Choose G1 by default, and move to ZGC or Shenandoah when sub-millisecond pauses matter more than raw throughput.

Choose G1 as the default for most services, and move to ZGC or Shenandoah when the requirement is sub-millisecond pauses regardless of heap size. G1 targets a configurable pause goal (default 200ms), which scales acceptably for typical heap sizes but grows less predictable as heaps reach tens of gigabytes. ZGC and Shenandoah — both production collectors since JDK 15, and both generational on Java 25 (ZGC generational-only since JDK 24 per JEP 490; Shenandoah's generational mode a product feature since JDK 25 per JEP 521, opt in with `-XX:ShenandoahGCMode=generational`) — hold pause times under 1ms independent of heap size by doing most collection work concurrently with application threads, at the cost of somewhat lower throughput and higher CPU overhead. ZGC scales especially well on very large heaps because, unlike G1, its pause time does not grow with heap size — pick it when p99 latency requirements are tighter than G1's pause target can reliably hit.

---

## 13. Best Practices

- Enable continuous JFR recording on all production JVMs with a 200 MB ring buffer.
- Before a `.jfr` file leaves the host, confirm redaction: JDK 27 masks secrets by default (JEP 536); on older JDKs scrub env vars and system properties yourself.
- Set the collector explicitly (`-XX:+UseG1GC`) on JDK 26 and earlier; small pods otherwise get SerialGC.
- For production CPU investigations on JDK 25+ on Linux, start with JFR `jdk.CPUTimeSample` (no agent to attach); use async-profiler for allocation, lock, and kernel-frame profiles, on macOS, or on older JDKs. Never use VisualVM in production.
- Time a specific method with JFR `method-timing` (JDK 25) instead of adding timers to the code or attaching a bytecode agent; keep the filter narrow.
- Set -XX:+HeapDumpOnOutOfMemoryError and -XX:+ExitOnOutOfMemoryError on all services.
- Always enable GC logging with rotation in production.
- Use wall-clock profiling to diagnose latency issues, not just CPU profiling.
- Establish a GC throughput baseline (target >98% for latency-sensitive services).
- Profile allocation rate during load tests — high allocation rate is a warning sign before it becomes a production problem.
- Look for ThreadLocal leak patterns in code review — missed remove() calls are a common source of memory leaks in thread pool environments.

---

## 14. Case Study

**Problem**: A Spring Boot microservice handling product search was experiencing p99 latency of 800ms while p50 was 50ms. The service was not CPU-bound (40% CPU utilization). No errors in logs.

**Investigation**:
1. Thread dump during a slow period: 12 threads in WAITING state inside `GarbageFirstHeapRegionManager.allocateContiguous()`. These were threads waiting for GC.
2. GC log showed: Young GC happening every 1.2 seconds, Mixed GC every 8 seconds, each Mixed GC pausing for 400-600ms.
3. JFR recording showed allocation rate of 800 MB/s — extremely high.
4. async-profiler allocation profile: top allocator was `JsonNode.deepCopy()` — the service was deep-copying the entire product catalog JSON (2 MB) for every search request to avoid mutation.

**Root Cause**: Each of the 50 concurrent search requests was allocating 2 MB of JSON nodes per request = 100 MB/request-batch = 800 MB/s allocation rate. G1 could not keep up, causing Mixed GC pauses that blocked all threads.

**Fix**:
```java
// BEFORE: deep copy to avoid mutation — 2MB allocation per request
JsonNode productData = productCache.get(productId).deepCopy();
processSearchResult(productData);

// AFTER: design the processor to be read-only, no mutation needed
JsonNode productData = productCache.get(productId);  // no copy
processSearchResultImmutable(productData);
// OR: project only needed fields using a streaming approach
```

**Results**: Allocation rate dropped from 800 MB/s to 15 MB/s. Young GC from every 1.2s to every 3 minutes. Mixed GC eliminated. p99 dropped from 800ms to 45ms.
