# JVM Internals

## 1. Concept Overview

The Java Virtual Machine is the invisible engine under every Java program. It manages memory through garbage collection, compiles hot bytecode to native machine code (JIT), enforces the Java Memory Model to give multithreaded programs well-defined behavior, and loads/links/initializes classes dynamically.

Understanding JVM internals is what separates engineers who can explain *why* a production system is slow or leaking memory from those who can only guess. It's also a major differentiator in senior Java interviews: GC pauses, memory leaks, JIT deoptimization, volatile semantics — all are JVM-level phenomena.

---

## 2. Intuition

> **One-line analogy**: The JVM is a city infrastructure — the heap is real estate, GC is the demolition crew that clears unused buildings, the JIT compiler is the contractor who paves gravel roads into highways for the most-traveled routes, and the memory model is the zoning law that governs who can build what where.

**Mental model**: Every Java object lives in the heap. The JVM tracks which objects are reachable from live references (GC roots: stacks, static fields, JNI). Objects not reachable are garbage. GC algorithms differ in how they identify, move, and reclaim garbage — with tradeoffs between throughput (doing this rarely), latency (doing this fast), and memory overhead.

**Why it matters**: A 10-second GC pause in a financial system is a $100K+ incident. A memory leak that only appears after 12 hours in production is debuggable only with heap dumps. JIT deoptimization causing throughput regression after a code deploy is traced with async-profiler flame graphs. These are real scenarios where JVM knowledge is business-critical.

**Key insight**: The Java Memory Model (JMM) is a formal specification of how thread interactions work — it defines *happens-before* relationships that guarantee visibility and ordering. Violating it (e.g., double-checked locking without `volatile`) produces bugs that appear only in production under heavy load on multi-core systems.

---

## 3. Core Principles

- **Memory areas**: Heap (objects), stack (frames), metaspace (class metadata), PC register, native method stacks.
- **Object layout**: Every object has a mark word (8B) + class pointer (4 or 8B) + fields + padding to 8-byte alignment.
- **GC roots**: Thread stacks, static fields, JNI references — the roots of the reachability graph.
- **Generational hypothesis**: Most objects die young. Young generation collected frequently (minor GC), old generation collected rarely (major GC).
- **JIT compilation**: Hotspot interprets bytecode initially; hot methods are compiled to native code (C1, C2 tiers).
- **Happens-before (JMM)**: The only formal guarantee of inter-thread visibility. No happens-before = data race = undefined behavior.
- **Safe publication**: An object is safely published if its construction is complete before other threads see the reference.

---

## 4. Types / Architectures / Strategies

### 4.1 JVM Memory Areas

| Area | Contents | GC'd | Per-thread? |
|------|----------|------|-------------|
| Eden space | New objects (TLAB allocation) | Yes (minor GC) | No |
| Survivor S0/S1 | Objects surviving minor GC | Yes (minor GC) | No |
| Old generation | Long-lived objects (tenure threshold) | Yes (major/full GC) | No |
| Metaspace | Class metadata (the interned-string table lives on the heap) | On class unload | No |
| Stack | Method frames, local vars, operand stack | No (frame-based) | Yes |
| PC register | Current bytecode position | No | Yes |
| TLAB | Thread-local allocation buffer (sub-region of Eden) | Indirectly | Yes |

### 4.2 GC Algorithm Comparison

| GC | How to select | Pause Type | Best For |
|----|---------|-----------|---------|
| Serial GC | `-XX:+UseSerialGC` | Stop-the-world (single thread) | Single-core, small heap |
| Parallel GC | `-XX:+UseParallelGC` | Stop-the-world (multi-thread) | High throughput batch |
| G1 GC | `-XX:+UseG1GC` — the default heuristic picks G1 on a "server-class" machine (roughly 2+ cores and 1.8GB+ heap); a small or container-constrained machine can fall through to Serial GC instead. JEP 523 makes G1 the default in **every** environment starting in JDK 27, closing that heuristic gap | Concurrent marking + STW evacuation | Balanced latency/throughput |
| ZGC | `-XX:+UseZGC` — generational is the only mode (JEP 490, Java 24 removed the non-generational one) | Sub-millisecond STW | Ultra-low latency |
| Shenandoah | `-XX:+UseShenandoahGC` | Concurrent compaction | Low latency (alternative to ZGC) |

### 4.3 JIT Compilation Tiers

| Tier | Compiler | Trigger | Notes |
|------|---------|---------|-------|
| 0 | Interpreter | All code | Initial execution |
| 1 | C1, no profiling | Trivial methods only | Terminal tier — fully optimized C1 code, never re-profiled |
| 2 | C1, counters only | Used when the C2 queue is long | Invocation/back-edge counters, no type profile |
| 3 | C1, full profiling | `Tier3InvocationThreshold=200`, `Tier3CompileThreshold=2000` | The normal first compile; collects the profile C2 needs |
| 4 | C2 (server) | `Tier4InvocationThreshold=5000`, `Tier4CompileThreshold=15000` | Aggressive optimization (inlining, escape analysis) |

The common path is 0 -> 3 -> 4; tiers 1 and 2 are queue-pressure and trivial-method shortcuts, not steps everything walks through.

A hot loop does not wait for the next call of its method. After 60,000 loop turns (`Tier3BackEdgeThreshold`) the running loop moves into C1 code, and after 40,000 more (`Tier4BackEdgeThreshold`) into C2 code. This is called on-stack replacement (OSR).

<!-- clip counter-swaps-the-engine -->

---

## 5. Architecture Diagrams

### Heap Layout (G1 GC)
```
Traditional Heap:        G1 Heap:
+----------+            +--+--+--+--+--+--+--+
| Young:   |            |E |S |O |E |H |O |E |  Each region = 1-32MB
|  Eden    |            +--+--+--+--+--+--+--+
|  S0  S1  |            |O |E |S |E |O |H |S |  E=Eden, S=Survivor
+----------+            +--+--+--+--+--+--+--+  O=Old, H=Humongous
| Old Gen  |            Humongous = object > region/2
+----------+

G1 Mixed GC = Young collection + subset of old regions with most garbage
Target pause: -XX:MaxGCPauseMillis=200 (default)
```

**Stated plainly.** "G1 does not have a young half and an old half — it has about 2048 same-sized boxes, each labelled young or old at runtime, and it collects however many boxes it thinks it can finish inside your pause budget."

That is why `MaxGCPauseMillis` is a *goal* rather than a limit: G1 chooses the number of regions per collection from its own throughput history, so the knob you turn is "how much work per pause", not "how long the pause may last".

| Symbol | What it is |
|--------|------------|
| region size | Length of one G1 region; a power of two between 1MB and 32MB |
| `heap / 2048` | G1's default region-size heuristic, rounded to a power of two |
| region count | `heap / region size` — G1 targets roughly 2048 regions |
| humongous | An object larger than `region size / 2`; allocated straight into old regions |
| `MaxGCPauseMillis` | Soft pause goal (default 200) that sets how many regions a mixed GC picks |

**Walk one example.** The 32GB heap used in the case study below:

```
  heap                 = 32 GB           = 32,768 MB
  heap / 2048          = 16 MB           -> already a power of two, so region size = 16MB
  region count         = 32,768 / 16     = 2,048 regions
  humongous threshold  = 16 / 2          = 8 MB

  Forcing -XX:G1HeapRegionSize=32m instead:
    region count       = 32,768 / 32     = 1,024 regions
    humongous threshold= 32 / 2          = 16 MB   <- 8MB-16MB objects stop being humongous
```

Bigger regions raise the humongous threshold, which is the whole point of tuning the flag: a humongous object bypasses Eden, needs contiguous regions, and is only reclaimed by a marking cycle, so promoting a class of objects out of "humongous" removes both the fragmentation and the allocation-failure risk. The cost is fewer, coarser regions, which gives G1 less granularity when it tries to hit the 200ms goal.

### Object Memory Layout
```
+----------------+
| Mark Word (8B) |  GC age (4 bits), lock state, hash code, GC forwarding ptr
+----------------+
| Class Ptr (4B) |  Compressed oops (default): pointer to Klass in metaspace
+----------------+
| Field 1 (4B)   |  int field, placed at offset 12 to fill the header gap
+----------------+
| Field 2 (8B)   |  long field, 8-byte aligned at offset 16
+----------------+
Total: 8+4+4+8 = 24B -> already a multiple of 8, no padding needed
```

**In plain terms.** "An object costs you 12 bytes before you declare a single field, every field must start at an offset that is a multiple of its own width, and whatever is left over is rounded up to the next multiple of 8."

Those three rules are the whole of object sizing, and they explain the two numbers people find surprising: why an empty object is 16 bytes rather than 0, and why adding one `boolean` to a class can cost 8 bytes or nothing at all depending on where the padding already sat.

| Symbol | What it is |
|--------|------------|
| mark word | 8 bytes of per-object JVM state: hash code, lock bits, GC age, forwarding pointer |
| class pointer | Reference to the `Klass` in Metaspace. 4 bytes with compressed oops, 8 without |
| header | mark word + class pointer = 12 bytes on a normal (compressed-oops) JVM |
| alignment | Every field starts at an offset divisible by its size; 8 for `long`/`double` |
| padding | Filler bytes inserted to satisfy alignment, plus the tail pad to a multiple of 8 |
| object alignment | `-XX:ObjectAlignmentInBytes`, default 8 — why every object size ends in 0 or 8 |

**Walk one example.** A class with one `int` and one `long`, compressed oops on:

```
  offset  bytes  what
  0       8      mark word
  8       4      class pointer            -> header ends at offset 12
  12      4      int field                <- HotSpot slots it into the 4-byte gap
  16      8      long field               -> ends at offset 24

  total = 24 bytes, of which 12 are header and 0 are padding
  useful payload = 12 bytes out of 24 = 50 percent

  Drop the int and the gap becomes real padding:
    class with only a long -> 8 (mark) + 4 (class ptr) + 4 (gap) + 8 (long) = 24 bytes
    -> the int above was free; it cost nothing at all
```

HotSpot's field-layout algorithm deliberately fills the 4-byte hole left after the compressed class pointer, so declaration order does not matter here — an `int` declared after a `long` still lands at offset 12. That is why adding one small field to a class often costs zero bytes and adding the next one costs eight. The same arithmetic explains boxing overhead: an `Integer` is a 12-byte header plus a 4-byte `int` value, exactly 16 bytes with no padding, four times the 4 bytes an `int[]` slot costs — and that is before counting the 4-byte reference that has to point at it.

**Compact object headers (JEP 519, Release 25 — opt-in product feature; JEP 534, Release 27 —
default).** The 12-byte header above (8B mark word + 4B compressed class pointer) is being
replaced by a single packed **8-byte** header on 64-bit JVMs: the compressed class pointer is
folded into spare bits of the mark word instead of occupying its own word. `-XX:+UseCompactObjectHeaders`
made this a supported, opt-in feature in Java 25; JEP 534 flips the default to ON starting in
Java 27, disableable with `-XX:-UseCompactObjectHeaders` (the 12-byte layout is slated for
deprecation in a later release). JEP 534's own text cites Amazon running hundreds of production
services on it today, largely via backports to JDK 21 and 24 — the biggest win goes to workloads
dominated by many small objects, where 4 fewer header bytes times a very large object count is a
real fraction of the heap.

Re-run the `int`+`long` example from a 12-byte header down to 8:

```
  12-byte header (default on Java 25; opt-in earlier; the old layout from Java 27 on):
    offset  bytes  what
    0       8      mark word
    8       4      class pointer         -> header ends at offset 12
    12      4      int field             <- fills the header gap, as before
    16      8      long field            -> ends at offset 24
    total = 24 bytes, 0 padding

  8-byte compact header (-XX:+UseCompactObjectHeaders; default from Java 27):
    offset  bytes  what
    0       8      compact header (mark word + class pointer packed together)
    8       4      int field             <- now sits right after the header
    12      4      padding               <- long needs an 8-aligned offset; 12 is not one
    16      8      long field            -> ends at offset 24
    total = 24 bytes, 4 padding          <- SAME total as the 12-byte layout

  drop the int field entirely (class with only a long field):
    12-byte header: 8 (mark) + 4 (class ptr) + 4 (gap, free) + 8 (long) = 24 bytes
    8-byte header:  8 (compact)              + 8 (long)                = 16 bytes
    -> here the 4 saved header bytes are a full 8-byte win, because nothing
       was left to absorb them
```

That is the alignment trap in one pair of examples: the identical 4-byte header shrink saves
**zero** bytes on the `int`+`long` class (the freed bytes just move which field the padding sits
in front of) and a full **8** bytes on the `long`-only class (there was no gap to absorb them
into). Never claim a flat "4 bytes saved per object" — compute it per class. Do not guess either
number: **JOL** (`org.openjdk.jol`, `ClassLayout.parseClass(Foo.class).toPrintable()`) prints the
actual header size and field offsets for the JVM and flags genuinely in use.

### GC Tri-Color Marking (Concurrent GC)

```mermaid
stateDiagram-v2
    classDef white fill:#61afef,stroke:#2e86c1,color:#1a1a1a
    classDef gray fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef black fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef gone fill:#e06c75,stroke:#c0392b,color:#fff
    [*] --> WHITE: object allocated
    WHITE --> GRAY: Phase 1 (STW) - mark\nGC roots gray
    GRAY --> GRAY: Phase 2 (concurrent) - scan\nrefs, mark them gray
    GRAY --> BLACK: self fully scanned,\ndefinitely live
    WHITE --> Reclaimed: Phase 3 - still white\nat end = garbage
    BLACK --> [*]: retained, survives GC
    note right of GRAY
        A white object is lost when the program stores it in a black one
        and then removes the last gray path to it.
        G1: the pre-write barrier records the old target (SATB).
        ZGC: the store barrier does the same.
    end note
    class WHITE white
    class GRAY gray
    class BLACK black
    class Reclaimed gone
```

WHITE = not yet visited (candidate for collection); GRAY = visited but references not yet scanned; BLACK = visited with all references scanned (definitely live). The write barrier is what makes concurrent marking safe: without it, a mutator thread could point a BLACK object at a WHITE one mid-scan and the WHITE object would be wrongly collected even though it is still reachable. That happens when the mutator also removes the last GRAY path to the WHITE object, because then no scan reaches it. The G1 barrier runs before a reference is overwritten and records the old target, so the collector still marks it.

<!-- clip black-object-hides-a-white-one -->

### Java Memory Model — Happens-Before Edges

```mermaid
sequenceDiagram
    participant A as Thread A
    participant B as Thread B
    A->>A: write x = 42
    A->>A: volatile write flag = true
    Note over A,B: happens-before edge — volatile write hb subsequent volatile read
    B->>B: volatile read flag (sees true)
    B->>B: read x (guaranteed to see 42)
```

Happens-before edges: (1) Program order — each action hb the next in the same thread. (2) Monitor — unlock hb subsequent lock of the same monitor. (3) Volatile — volatile write hb subsequent volatile read. (4) Thread start — `Thread.start()` hb any action in the started thread. (5) Thread join — any action in a thread hb `Thread.join()` returning. (6) Constructor — object construction hb `finalize()` of the same object.

---

## 6. How It Works — Detailed Mechanics

### TLAB (Thread-Local Allocation Buffer)

Each thread has a private TLAB — a chunk of Eden pre-allocated for that thread's exclusive use. Object allocation inside a TLAB is a simple pointer bump (≈ 2 instructions, nearly free). When TLAB is full, a new one is requested. This eliminates synchronization for the common case. TLAB size is adaptive; tunable with `-XX:TLABSize`.

```
Without TLAB:
  Allocation = synchronized access to Eden top pointer
  High contention under many threads

With TLAB:
  Thread-local Eden region
  Allocation = ptr++  (no synchronization)
  Full TLAB -> get new one from shared Eden
```

### G1 GC Mechanics

```
1. Young-only phase:
   - Evacuate Eden + Survivors to new Survivor/Old regions
   - Stop-the-world pause (evacuation pause) — typically 10-200ms

2. Concurrent marking cycle (when heap % > threshold):
   - Initial mark (STW, piggybacked on evacuation)
   - Root region scanning (concurrent)
   - Concurrent marking (concurrent — tri-color)
   - Remark (STW — drain SATB buffers)
   - Cleanup (concurrent + STW — reclaim empty regions)

3. Mixed GC phase:
   - Evacuate Eden + Survivors + selected old regions
   - Old regions selected by "liveness" — most garbage first
   - Continues until heap stabilized

Humongous objects: objects > region_size/2 go directly to contiguous old regions
Remembered sets: each region tracks references from OTHER regions (for evacuation)
Card tables: 512-byte cards; dirty card = potential cross-region reference
```

### ZGC — Sub-Millisecond Pauses

```
Key innovation: colored pointers + load/store barriers
- Address in the high bits, 16 metadata bits in the low bits: 12 color bits (4 remapped,
  2 marked old, 2 marked young, 2 finalizable, 2 remembered) and 4 reserved
- Load barrier: every object reference READ checks the color bits
- If pointer stale (pre-relocation), update to new address on-the-fly
- Store barrier: marks the old target of a field, records old-to-young references
- Relocation is concurrent — mutator sees consistent view via the barriers

STW pauses: only the root-scanning pauses (a few hundred microseconds)
Concurrent: mark, relocate, remap — all happen while app runs
Practical result: sub-1ms pauses on multi-TB heaps (16TB maximum)
```

**What the formula is telling you.** "A 64-bit pointer has far more bits than any real heap needs, so ZGC spends spare bits on GC state and makes every reference read check that state — which buys concurrent relocation, and therefore a pause time that no longer depends on heap size."

The bit budget is the design. Everything ZGC can and cannot do follows from how the 64 bits are split, including its 16TB heap ceiling and why its pauses stay flat as the heap grows.

| Symbol | What it is |
|--------|------------|
| 44 address bits | The usable virtual-address portion of the pointer — sets the max heap |
| 12 color bits | 4 remapped, 2 marked old, 2 marked young, 2 finalizable, 2 remembered |
| colored pointer | An object reference carrying GC state inline instead of in a side table |
| load barrier | Code injected at every reference *read* that inspects and repairs the color |
| STW phases | Only the root-scanning pauses; they scan GC roots, not the heap |

**Walk one example.** The bit budget and what it implies for pause time:

```
  pointer width        = 64 bits
    address bits       = 44        -> 2^44 bytes = 17,592,186,044,416 B = 16 TiB max heap
    metadata bits      = 16        -> 12 color bits + 4 reserved, in the low bits

  Pause-time scaling, G1 vs ZGC on the same workload:
    G1  pause work  is proportional to live data evacuated  -> grows with heap
    ZGC pause work  is proportional to GC root count        -> flat in heap size

    32 GB heap:    G1 ~200 ms target      ZGC < 1 ms
    1 TB  heap:    G1 pause grows          ZGC still < 1 ms  (same root set)
```

The load barrier is what you pay for that flatness: every single reference read in the application executes a few extra instructions, costing roughly a low-single-digit percentage of throughput. That is the trade in one line — ZGC moves work off the pause and onto the mutator, so you give up a slice of throughput on every read to stop paying for heap size in latency.

### Class Loading: Load → Link → Initialize

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["bytecode source: filesystem, network, or JAR"]) --> load["1. Load\ncreate Class object in metaspace;\nBootstrap then Platform then App loader,\nparent delegation"]
    load --> verify["2a. Verify\nbytecode safety checks"]
    verify --> prepare["2b. Prepare\nallocate static fields, set defaults"]
    prepare --> resolve["2c. Resolve\nsymbolic refs to direct refs (optional)"]
    resolve --> init["3. Initialize\nrun clinit; thread-safe, at-most-once, lazy"]
    init --> ready(["class ready for use"])
    load -.->|"too many classes / leaked ClassLoader"| oom["OutOfMemoryError: Metaspace"]

    class start,ready io
    class load,verify,prepare,resolve mathOp
    class init train
    class oom lossN
```

Bootstrap ClassLoader loads `rt.jar`/JDK modules, Platform ClassLoader loads Java SE APIs not in bootstrap, App ClassLoader loads classpath JARs — parent delegation means each checks its parent first. The dashed edge shows the common production failure: a class generator (CGLIB, dynamic proxies) or a leaked ClassLoader piles up class metadata that never unloads, exhausting Metaspace.

### Double-Checked Locking — Broken vs Fixed

```java
// BROKEN: no volatile — object can be partially initialized
private static Singleton instance;
public static Singleton getInstance() {
    if (instance == null) {           // Thread A: sees non-null but partially init'd
        synchronized (Singleton.class) {
            if (instance == null) {
                instance = new Singleton();  // Thread B: 3 steps:
                // 1. allocate memory
                // 2. initialize fields
                // 3. assign to instance
                // JIT can reorder: 1 -> 3 -> 2 (assign before init complete)
            }
        }
    }
    return instance;
}

// FIXED: volatile ensures write happens-before read
private static volatile Singleton instance;
// volatile forbids reordering of write to instance across field initialization
```

### Escape Analysis and Stack Allocation

```java
// JIT can allocate on STACK (not heap) if object doesn't escape method
void process() {
    Point p = new Point(1, 2);  // JIT may stack-allocate
    int result = p.x + p.y;     // p never escapes; no reference stored outside
}                                // p freed with stack frame — zero GC overhead

// Scalar replacement: JIT may further eliminate the object entirely
void process() {
    int px = 1, py = 2;  // fields extracted to local variables
    int result = px + py;
}
```

### Vector API — Explicit SIMD, Still Incubating

`jdk.incubator.vector` lets code request SIMD execution explicitly instead of hoping C2's
auto-vectorizer finds it in a loop. It has now incubated **twelve times**: JEP 508 (Tenth
Incubator, Release 25), JEP 529 (Eleventh Incubator, Release 26), and **JEP 537 (Twelfth
Incubator, Release 27)** are the three most recent, all `Closed / Delivered` as incubating
features — none of them GA. The repeated incubation is not stalled design, it is a genuine
dependency: the API represents a vector as a value holding N lanes, and without Valhalla's
value types that vector either boxes on the heap (defeating the performance it exists for)
or every call site needs escape analysis to prove it never escapes. Finalizing the API now
would either lock in boxed-by-default semantics or make correctness depend on an
optimization succeeding, so it stays incubating until Valhalla supplies a real carrier type.

```java
import jdk.incubator.vector.*;

static final VectorSpecies<Float> SPECIES = FloatVector.SPECIES_PREFERRED;

// requires: --add-modules jdk.incubator.vector
static void vectorAdd(float[] a, float[] b, float[] result) {
    int i = 0;
    int upperBound = SPECIES.loopBound(a.length);
    for (; i < upperBound; i += SPECIES.length()) {
        var va = FloatVector.fromArray(SPECIES, a, i);
        var vb = FloatVector.fromArray(SPECIES, b, i);
        va.add(vb).intoArray(result, i);
    }
    for (; i < a.length; i++) {       // scalar tail for the remainder
        result[i] = a[i] + b[i];
    }
}
```

Contrast with what is free: C2's own auto-vectorization already turns simple countable
loops — a plain `for` summing two `int[]`s — into SIMD instructions with no API, no flag,
and no `--add-modules`, but only for loop shapes it can prove safe (no data-dependent
branches, no aliasing it cannot rule out). The Vector API exists for the cases
auto-vectorization gives up on: irregular loop bodies, masked/predicated lanes, or a
*guarantee* rather than a hope. Both paths need real hardware support for the requested
lane width — `SPECIES_PREFERRED` picks the widest one the running CPU actually has, while a
hardcoded 512-bit species silently falls back to scalar execution on hardware without
AVX-512.

### Safepoints — Definition and TTSP Latency

```
A safepoint is a point in program execution where the JVM can safely pause ALL Java threads
for operations that require a consistent heap state:
  - Stop-the-world GC pauses
  - Deoptimization
  - Class redefinition (via JVMTI)
  - Heap dump (jmap)
  - Thread dump (jstack)

How it works:
  JVM requests a safepoint -> sets a "safepoint flag" in a polling page
  Each thread polls the page at safepoint poll points (method returns, loop back edges)
  When thread sees the flag: saves state, blocks at safepoint
  JVM waits until ALL threads are at a safepoint ("TTSP" = Time To Safepoint)
  Performs STW operation -> releases all threads

TTSP latency problem:
  A thread in a tight long loop (e.g., counting to 1 billion with no method calls)
  may not reach a safepoint poll for millions of instructions
  -> GC pause = TTSP + actual pause time
  -> Measured on JDK 17 (Apple silicon), 1 thread in an int loop of 2 billion rounds, System.gc():
       SerialGC  reaching safepoint 2,064 ms   collection 0.8 ms   (no poll in the loop)
       G1        reaching safepoint 0.05 ms    collection 0.8 ms   (strip-mined loop)

Mitigation:
  Java 10+: JEP 312 "Thread-Local Handshakes" — the JVM can stop single threads instead of all
  Java 10+: loop strip mining (JDK-8186027) - a counted loop polls every 1,000 iterations,
            on by default with G1, ZGC and Shenandoah, off with Serial and Parallel
  -XX:+UseCountedLoopSafepoints: keeps a poll in counted loops, for Serial and Parallel
  Diagnostic: -Xlog:safepoint+stats=info (per-safepoint TTSP and pause breakdown)
              -Xlog:safepoint (one line per safepoint, cheaper)
```

<!-- clip pause-waits-for-the-last-thread -->

### Biased Locking (disabled in Java 15, removed in Java 18)

```
Biased locking was an optimization where the JVM stored the locking thread's ID
in the object's mark word. A subsequent lock() by the SAME thread required only
a mark word check — no CAS, no memory barrier, essentially free.

Object header mark word in biased state:
+--[thread ID : 54 bits]--[epoch : 2]--[bias flag : 1]--[lock state : 2]--+
                                                           ^1 = biased

When a DIFFERENT thread tries to lock:
  JVM must "revoke" biased lock — requires stopping the owning thread at a safepoint
  Revocation is expensive (STW); biased locking saved time only when one thread held long

Why it went away (JEP 374 disabled and deprecated it in Java 15;
JDK-8256425 obsoleted the flags and deleted the code in Java 18):
  Modern multi-threaded apps have many short-lived locks with multiple threads
  Contention is now common -> frequent revocations -> safepoint storms
  CAS (compare-and-swap) for thin locks is fast enough on modern hardware
  Benefit no longer exceeded the complexity and safepoint overhead cost

Effect of removal:
  Uncontended locking now always takes the thin-lock CAS path
  Safepoint pauses become more predictable (no revocation safepoints at all)
  Startup slightly faster (no biased locking initialization)
```

### Memory Barrier Types Mapped to Java Constructs

```
Four barrier types (prevent CPU reordering across the barrier):

  LoadLoad  barrier: loads before barrier cannot be reordered with loads after
  StoreStore barrier: stores before cannot be reordered with stores after
  LoadStore  barrier: loads before cannot be reordered with stores after
  StoreLoad  barrier: stores before must complete AND be visible to all CPUs
                      before any subsequent load executes
                      (most expensive: requires memory serialization, MFENCE on x86)

Java construct → barrier mappings:

  volatile write:
    [StoreStore]  // all prior stores committed before this write
    store(volatileField)
    [StoreLoad]   // this write visible to all, no subsequent load can float above

  volatile read:
    [LoadLoad]    // no subsequent load can float above this read
    load(volatileField)
    [LoadStore]   // no subsequent store can float above this read

  synchronized exit (monitorexit):
    [StoreStore]  // all writes in critical section flushed
    monitorexit
    [StoreLoad]   // release: subsequent locks in other threads see all writes

  synchronized entry (monitorenter):
    [LoadLoad]    // acquire: see all writes from thread that did monitorexit
    [LoadStore]   // subsequent stores not reordered before the acquire

  final field (in constructor):
    [StoreStore before freeze action]  // ensures all final field writes visible
    // freeze action after constructor completes
    [StoreLoad]  // reference write visible only after freeze
```

---

## 7. Real-World Examples

- **G1 GC pause spike**: A trading system saw multi-second GC pauses at market open. Investigation: 10MB batch buffers were being allocated repeatedly on a 32GB heap, where G1's default 16MB region makes anything above 8MB humongous — so every buffer bypassed Eden, needed contiguous regions, and was only reclaimable by a marking cycle. Fix: `-XX:G1HeapRegionSize=32m` raises the humongous threshold to 16MB, so the 10MB buffers allocate normally. Note the limit of this knob: an object larger than 16MB is still humongous, and the maximum region size is 32MB, so objects above 16MB can never be de-humongous-ified by tuning alone.
- **Metaspace OOM**: A hot-deploy application kept redeploying wars without restarting the JVM. Each deploy loaded new class versions but old classloaders weren't GC'd (ClassLoader leak via thread-local or static reference). Fix: `jmap -clstats` to count classloaders; hunt the reference chain.
- **JIT deoptimization**: After a new version deployed, latency spiked for 2 minutes then recovered. Cause: JIT had compiled a method based on a type profile (only `ConcreteA` seen); new version introduced `ConcreteB` causing deoptimization and recompilation. Profiling with async-profiler confirmed.

---

## 8. Tradeoffs

| GC | Throughput | Latency | Overhead | When to Use |
|----|-----------|---------|----------|-------------|
| Serial | Low | High | Low | Tiny JVMs |
| Parallel | High | Medium (100ms-2s pauses) | Low | Batch processing |
| G1 | High | Low (10-200ms) | Medium | General use (default) |
| ZGC | High | Ultra-low (<1ms) | Higher (colored pointers overhead) | Latency-critical |
| Shenandoah | High | Ultra-low | Higher | Alternative to ZGC |

---

## 9. When to Use / When NOT to Use

**Use ZGC when**:
- Service has strict latency SLAs (sub-10ms P99)
- Large heaps (>32GB)
- ZGC is available on your platform

**Use G1 (default) when**:
- General-purpose server application
- Heap 4GB–64GB
- Can tolerate 10-200ms pauses

**Use Parallel GC when**:
- Batch processing where throughput matters, not latency
- Can tolerate long STW pauses

**Do NOT tune GC blindly**: Always measure with GC logs before and after. `-Xlog:gc*:file=gc.log:time,uptime:filecount=5,filesize=20m`

---

## 10. Common Pitfalls

### War Story 1: ThreadLocal leak in thread pools
A servlet used `ThreadLocal` to store a `Connection`. When the thread was returned to the pool, `ThreadLocal.remove()` was not called. Over days, each thread held an open database connection permanently. The pool grew to 50 threads, each with a leaked connection, exhausting the DB connection pool. **Fix**: Always call `threadLocal.remove()` in a `finally` block when using `ThreadLocal` with pooled threads.

### War Story 2: `finalize()` causing long GC pauses
A legacy class implemented `finalize()` for cleanup. The JVM processes finalizable objects in a special finalizer thread — they survive one extra GC cycle (put in finalizer queue), delaying their collection. Under load, the queue backed up, old gen filled, and full GC was triggered repeatedly. **Fix**: Remove `finalize()`; use `try-with-resources` and `Cleaner` instead.

### War Story 3: OutOfMemoryError: Metaspace in dynamic proxy heavy code
A service using heavy reflection-based frameworks (Hibernate, Spring proxies) ran for 2 weeks then crashed with `OutOfMemoryError: Metaspace`. Each CGLIB proxy class was loaded into a classloader that was never GC'd. **Fix**: Set `-XX:MaxMetaspaceSize=512m` to cap it and trigger OOME earlier for diagnostics; investigate classloader leaks with `jmap -clstats`.

### War Story 4: Code cache exhaustion silently disabled the JIT
A service using heavy runtime code generation (dynamic proxies, scripting, a large annotation-driven framework) logged `CodeCache is full. Compiler has been disabled.` after a few hours, and throughput collapsed to roughly interpreted speed with no GC anomaly and no heap growth to explain it. JIT-compiled code does not live in the heap — it lives in a separate native region, the **code cache**, and when that region fills, HotSpot stops compiling entirely. The code cache is *segmented* (`SegmentedCodeCache` is on by default) into three heaps, sized ergonomically on a 64-bit server VM:

```
  CodeHeap 'non-nmethods'          ~5.6 MB    interpreter, stubs, adapters
  CodeHeap 'profiled nmethods'     ~117 MB    tier 2/3 C1 code carrying profiles
  CodeHeap 'non-profiled nmethods' ~117 MB    tier 1/4 code (C1 terminal, C2)
  ReservedCodeCacheSize             240 MB    the total of the three
```

Because the segments are sized separately, one segment can fill while the total still shows free space — a profiled-heap exhaustion looks like "plenty of code cache left" if you only read the total. **Fix**: watch `jcmd <pid> Compiler.codecache` (`full_count` and per-heap `free`) and `-Xlog:codecache+sweep`, then raise `-XX:ReservedCodeCacheSize` (segments scale with it) or cut the generated-class churn. `UseCodeCacheFlushing` is on by default and evicts cold methods first, so exhaustion means genuinely too much *live* compiled code, not merely accumulated garbage.

### War Story 5: Volatile not preventing reordering in DCL
A developer "fixed" DCL by adding `synchronized` on the inner check but not making the field `volatile`. The outer check without synchronization could see a non-null but partially constructed object due to JIT reordering. This only manifested on multi-core x86 under specific compiler optimization passes. **Fix**: The field must be `volatile` — volatile write establishes a happens-before with the volatile read.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `jmap -dump:format=b,file=heap.dmp` | Take heap dump |
| Eclipse MAT | Heap dump analysis (dominator tree, leak suspects) |
| `jstack <pid>` | Thread dump — identify deadlocks, BLOCKED threads |
| `jstat -gcutil <pid> 1s` | Live GC stats |
| `-Xlog:gc*:file=gc.log` | Structured GC logging (Java 9+) |
| async-profiler | CPU/allocation flame graphs, wall-clock profiling |
| VisualVM / JConsole | Live JVM monitoring |
| `-XX:+PrintCompilation` | See JIT compilation events |
| `-XX:+UnlockDiagnosticVMOptions -XX:+PrintInlining` | See JIT inlining decisions |

---

## 12. Interview Questions with Answers

**Q1: What is a TLAB and why does it exist?**
**Short:** A Thread-Local Allocation Buffer lets each thread allocate via lock-free pointer bump in its own Eden slice.

Thread-Local Allocation Buffer: a private sub-region of Eden space allocated to each thread. Object allocation inside the TLAB is a simple pointer bump — O(1) with no synchronization. Without TLAB, every allocation would require synchronized access to the shared Eden pointer, creating contention under many threads. When a TLAB is exhausted, the thread requests a new TLAB from shared Eden (synchronized, but rare). TLAB size adapts based on allocation rate.

**Q2: Describe G1 GC regions and how mixed GC works.**
**Short:** G1 splits the heap into fixed-size regions, and mixed GC evacuates young regions plus the least-live old ones.

G1 divides the heap into equal-sized regions (1-32MB each). Each region is dynamically assigned as Eden, Survivor, Old, or Humongous. A *young GC* evacuates Eden and Survivor regions to new Survivor/Old regions (STW pause). When the heap occupancy exceeds a threshold (default 45%), G1 starts a *concurrent marking cycle* to identify live objects in old regions. After marking, a *mixed GC* evacuates both young regions AND a subset of old regions with the lowest liveness (most garbage) — hence "mixed." This continues until old region occupancy drops below a threshold.

**Q3: What is tri-color marking and why does it need write barriers?**
**Short:** Write barriers stop a running program from hiding a live white object behind a black one during concurrent marking.

Tri-color marking classifies objects: white (unvisited), gray (visited but references unscanned), black (fully scanned). GC scans gray objects, marks their references gray, marks them black. When marking is concurrent, the mutator can store a reference to a white object in a black one and then remove the last path from a gray object to it. No scan reaches the white object any more, so it would be collected although the black object points to it. A write barrier prevents this: G1 uses SATB (snapshot-at-the-beginning) barriers that record the old value of a field before each overwrite, and the collector marks what they recorded. ZGC does the same marking in its store barriers, while its load barriers repair references to moved objects.

**Q4: Why does ZGC achieve sub-millisecond pauses?**
**Short:** ZGC uses colored pointers and load barriers so object relocation happens concurrently with the mutator.

ZGC uses *colored pointers* (metadata bits in the 64-bit address) and *load barriers* (code executed on every object reference read). When ZGC relocates an object, it updates the color bits. When a thread reads a reference, the load barrier checks the color — if stale (pre-relocation), it transparently loads the new address. This means relocation can happen concurrently with the mutator. The only STW phases are initial mark and remark — both bounded by GC root count, not heap size, giving sub-1ms pauses even on TB heaps.

**Q5: What happens during class initialization (`<clinit>`)?**
**Short:** The JVM runs static initializers and field assignments exactly once, in textual order, on first use.

The JVM executes static initializer blocks and static field assignments in textual order. It's guaranteed to run at most once (JVM serializes it). Triggered by: first instance creation, first static method call, first static field access (except constants). A class initialization cycle (A initializes B which initializes A) results in A seeing B partially initialized — a subtle ordering bug. Always prefer lazy-initialized holders or enum-based singletons to avoid class initialization ordering issues.

**Q6: How does escape analysis enable stack allocation?**
**Short:** Escape analysis lets the JIT stack-allocate or scalar-replace objects that never escape their method.

Escape analysis determines whether an object's reference escapes the current method (assigned to a static field, passed to a method, returned, etc.). If an object doesn't escape, the JIT can: (1) allocate it on the stack instead of the heap (no GC overhead); (2) apply scalar replacement — decompose the object into its constituent fields, which may be kept in registers. Enabled by default in HotSpot. To verify: use `-Xlog:gc+heap+exit` allocation totals, JFR's `jdk.ObjectAllocationSample`, or async-profiler allocation profiling — the escape-analysis trace flags are develop-only and exist solely in debug JVM builds.

**Q7: What is deoptimization and when does it happen?**
**Short:** Deoptimization discards compiled code and falls back to interpretation when a JIT assumption is violated.

Deoptimization is the JIT discarding compiled native code and falling back to interpretation (or lower-tier compilation) when assumptions embedded in the compiled code are violated. Common triggers: a method was compiled assuming only one concrete type was seen (monomorphic dispatch), then a second type appears (bimorphic/megamorphic); a speculated null check is violated; a final field was changed via reflection. Deoptimization causes a latency spike followed by recompilation. Detected via `-Xlog:deoptimization` or async-profiler.

**Q8: Explain happens-before with a volatile example.**
**Short:** A volatile write happens-before any subsequent volatile read of the same field that observes it.

The JMM guarantees: a *volatile write* to a field happens-before any subsequent *volatile read* of the same field. "Subsequent" means observed to have read the write's value. So: Thread A writes `x = 42; volatile flag = true;` and Thread B reads `volatile flag; read x;` — if Thread B sees `flag == true`, it is guaranteed to see `x == 42`. The volatile write on `flag` establishes the happens-before edge across all preceding writes by Thread A. Without `volatile` on `flag`, Thread B might see `flag == true` but `x == 0` (stale cache line).

**Q9: What is safe publication and what are the 4 ways to achieve it in Java?**
**Short:** Safe publication is making a fully constructed object's state visible to every thread that observes it.

Safe publication ensures all threads see the fully constructed state of an object. An object is *unsafely published* if a reference is made visible before construction is complete (partial initialization). The 4 safe publication mechanisms: (1) Static initializer: `static final Foo f = new Foo();` — JVM class initialization guarantees. (2) `final` field in constructor: constructors establish happens-before between writing final fields and any thread that observes the reference. (3) `volatile` field: storing reference to `volatile` field. (4) Thread-safe collection (AtomicReference, ConcurrentHashMap, etc.).

**Q10: What is the difference between minor GC, major GC, and full GC?**
**Short:** Minor GC collects only the young generation, major GC collects old, and full GC collects everything.

Minor GC collects only the young generation (Eden + Survivors) — typically fast (< 100ms), STW. Major GC collects the old generation — can be concurrent (G1, ZGC) or STW (Parallel GC). Full GC collects everything (young + old + metaspace) — always STW, always slow. Full GC is triggered when: concurrent collection fails to keep up (G1 "concurrent mode failure"), explicit `System.gc()`, metaspace exhausted, or JVM cannot allocate in any region.

**Q11: What causes OutOfMemoryError: Metaspace?**
**Short:** It usually comes from runaway dynamic class generation or from a leaked classloader pinning classes.

Metaspace stores class metadata. It grows unbounded by default (unlike PermGen which was fixed size). OOM:Metaspace occurs when: (1) a class generator (CGLIB, ASM, dynamic proxies) creates classes faster than old classloaders are GC'd; (2) ClassLoader leak — a classloader is referenced from a static field, preventing GC of all its loaded classes. Every class loaded by a leaked classloader occupies metaspace permanently. Fix: set `-XX:MaxMetaspaceSize` to cap it; hunt classloader leaks with `jmap -clstats`.

**Q12: What GC flags would you set for a low-latency Java service?**
**Short:** Use ZGC with a fixed, pre-touched heap and structured logging, tuning only what the logs prove necessary.

Start with ZGC, a fixed pre-touched heap, and structured GC logging, then tune only what the logs prove is a problem.

```
-XX:+UseZGC                    # Sub-millisecond pauses
-Xms4g -Xmx4g                  # Pre-allocate heap (avoid resize pause)
-XX:+AlwaysPreTouch             # Touch all pages at startup (avoid fault latency)
-XX:+UseTransparentHugePages    # Reduce TLB misses (Linux)
-Xlog:gc*:file=gc.log:time,uptime:filecount=5,filesize=20m
-XX:MaxGCPauseMillis=10         # Target pause goal (G1 only; ZGC ignores this)
```
For G1 (if ZGC not available):
```
-XX:+UseG1GC -XX:MaxGCPauseMillis=50
-XX:G1HeapRegionSize=16m        # For large heaps
-XX:InitiatingHeapOccupancyPercent=35  # Start marking earlier (-XX:G1IHOP on JDK 27+)
```

**Q13: How does the JVM class loader hierarchy work?**
**Short:** Each classloader delegates to its parent first, so bootstrap and platform loaders resolve core classes.

Bootstrap ClassLoader (JDK built-in, C++) loads core JDK classes. Platform ClassLoader loads Java SE APIs not in bootstrap. App ClassLoader loads application classpath. Parent delegation model: when asked to load a class, each classloader first delegates to its parent; only loads itself if parent returns null. This prevents user code from replacing `java.lang.String`. Custom classloaders for hot-deploy or isolation can override `loadClass()` to invert delegation (load own classes first).

**Q14: What is a safepoint and why can it cause latency spikes?**
**Short:** A safepoint pauses all JVM threads for GC or deopt, and a thread stuck in a tight loop can delay it.

A safepoint is a program execution point where all JVM threads are paused for operations requiring a consistent heap state: GC, deoptimization, heap dumps, thread dumps. The JVM sets a safepoint request flag; threads poll this flag at safepoint poll points (method returns, loop back edges). Time-to-safepoint (TTSP) is the latency from request to all threads reaching safepoints. TTSP causes latency spikes because: a thread in a tight loop without poll points may not reach a safepoint for millions of instructions. With the Serial or Parallel collector, C2 removes the poll from a counted loop like `for (int i = 0; i < 1_000_000_000; i++)`, so the GC request waits until the loop completes. Diagnosis: `-Xlog:safepoint` (Java 9+). Mitigation: with G1, ZGC, or Shenandoah, loop strip mining makes such a loop poll every 1,000 iterations; for the other collectors set `-XX:+UseCountedLoopSafepoints`. Thread-Local Handshakes (Java 10) let the JVM stop single threads for work that does not need all of them.

**Q15: What is the `StoreLoad` memory barrier and what Java operation requires it?**
**Short:** StoreLoad is the most expensive memory barrier, required by a volatile write and by synchronized exit.

`StoreLoad` is the most expensive memory barrier: it ensures all stores before the barrier complete and are visible to all CPUs before any subsequent load executes. It requires flushing the store buffer and preventing speculative loads from executing before preceding stores are committed — requiring a full memory fence (`MFENCE` or locked instruction on x86). In Java, a volatile write requires `StoreLoad` (plus `StoreStore`): the volatile write must be visible to all threads before any subsequent load by the same thread can execute. `synchronized` exit also requires `StoreLoad`. This is why volatile writes are more expensive than volatile reads — reads only need `LoadLoad + LoadStore`, while writes need the full `StoreStore + StoreLoad` pair.

**Q16: What is escape analysis and how can it eliminate heap allocation entirely?**
**Short:** Escape analysis can let C2 scalar-replace a non-escaping object entirely, avoiding heap allocation.

Escape analysis is a JIT (C2) optimization that determines whether an object "escapes" the method that created it — i.e. whether a reference to it can be seen by another thread or outlive the method. If an object provably does not escape, the JIT can apply scalar replacement: it decomposes the object into its individual fields and keeps them in registers/stack slots, so *no heap allocation happens at all* and there is no GC pressure for that object. A classic case is a short-lived `new Point(x,y)` used only locally inside a hot method. The gotchas: escape analysis only fires after JIT compilation (interpreted/cold code still allocates), it is fragile — storing the reference in a field, returning it, or passing it to a non-inlined method makes it escape — and it is why microbenchmarks must use a sink (e.g. JMH `Blackhole`) or the "allocation" they measure may have been optimized away. Inlining enables it: the more the JIT inlines, the more allocations it can prove non-escaping.

**Q17: What is the difference between C1 and C2 compilers, and what is tiered compilation?**
**Short:** C1 compiles fast and lightly, C2 compiles slowly but aggressively, and tiered compilation runs both.

C1 compiles fast but optimizes lightly, C2 compiles slowly but optimizes aggressively, and tiered compilation runs both so you get quick startup and high peak throughput from the same code. C1 (client) produces moderately optimized code carrying profiling instrumentation; C2 (server) consumes that profile to drive aggressive inlining, escape analysis, loop unrolling, and speculative optimizations. Tiered compilation (default since Java 8) combines them across 5 levels: code starts interpreted (level 0), gets compiled by C1 with increasing profiling (levels 1–3), and once it is proven hot via invocation/back-edge counters it is recompiled by C2 (level 4). This gives fast startup (C1) *and* high peak throughput (C2). It also explains JVM "warmup": peak performance is only reached after enough executions trigger C2, which is exactly the throughput that GraalVM native image gives up by having no runtime JIT.

**Q18: What is the JVM code cache, and what happens when it fills up?**
**Short:** When the code cache fills, the JVM disables the compiler and silently falls back to interpretation.

The code cache is the native memory region holding JIT-compiled methods, and when it fills the JVM logs `CodeCache is full. Compiler has been disabled.` and falls back to interpretation. It is separate from the heap, so exhaustion shows up as a throughput collapse with no GC or heap symptom at all — the classic misdiagnosis. On a 64-bit server VM `ReservedCodeCacheSize` defaults to 240MB and `SegmentedCodeCache` splits it into three heaps (non-nmethods ~5.6MB for stubs and adapters, profiled nmethods ~117MB for tier 2/3 C1 code, non-profiled nmethods ~117MB for tier 1 and C2 code); because the segments are sized independently, one can fill while the total still reports free space. `UseCodeCacheFlushing` is on by default and sweeps cold methods, so a genuine exhaustion means too much *live* compiled code — usually runtime class generation (proxies, scripting engines, heavy framework codegen). Diagnose with `jcmd <pid> Compiler.codecache`, watching `full_count` and the per-heap `free` figures rather than the aggregate.

**Q19: What is deoptimization and why does the JIT speculatively optimize code it may have to throw away?**
**Short:** The JIT optimizes for the observed common case, then deoptimizes back to the interpreter if that guess breaks.

Deoptimization is the JVM discarding compiled (C2) code and falling back to the interpreter for a method, then potentially recompiling later. C2 makes *speculative* optimizations based on the profile it has observed — e.g. assuming a branch is never taken, a type is always the same (monomorphic call → inlined), or a class is never loaded. These assumptions are guarded by cheap checks (uncommon traps); if an assumption is later violated (the rare branch is taken, a new subclass is loaded), the guard fires, the optimized frame is deoptimized back to the interpreter at a safepoint, and execution continues correctly. This lets the JIT optimize aggressively for the common case while staying correct. The cost: a sudden deopt storm (e.g. a new implementation class loaded into a hot megamorphic call site) can cause a latency spike as hot code reverts to interpreted speed until recompiled — visible with `-XX:+PrintCompilation` / `-Xlog:deoptimization`.

**Q20: Why has the Vector API (`jdk.incubator.vector`) incubated twelve times without reaching GA?**
**Short:** It is blocked on Valhalla: without value types a vector either boxes on the heap or needs escape analysis to avoid it.

The Vector API represents a SIMD vector as an object holding N lanes, and Java has no way today to give that object heap-free, identity-free semantics: it either allocates and boxes like any other object (destroying the performance the API exists to deliver) or the JIT must prove via escape analysis that every instance never escapes, call site by call site, which is an optimization guarantee, not a language guarantee. JEP 508 (Tenth Incubator, Java 25), JEP 529 (Eleventh Incubator, Java 26), and JEP 537 (Twelfth Incubator, Java 27) are all `Closed / Delivered` as *incubating*, not GA. The repeated incubation is OpenJDK declining to lock in a boxed-by-default API while Project Valhalla's value types are still in progress (Valhalla's own JEP 401 only integrated to mainline as a preview in July 2026, targeting Java 28). Once value types land, a `Vector` can be a true flat, identity-free value with no header and no boxing, which is the carrier type the API was designed for from the start. Until then, the API is fully usable behind `--add-modules jdk.incubator.vector` and delivers real speedups on hardware with wide SIMD registers; it is the finalization, not the functionality, that is waiting on Valhalla.

---

## 13. Best Practices

1. **Set `-Xms` equal to `-Xmx`** to avoid heap resize pauses in production.
2. **Enable GC logging** in production: `-Xlog:gc*:file=gc.log:time,uptime`.
3. **Prefer ZGC or Shenandoah** for latency-sensitive services on Java 15+.
4. **Always call `threadLocal.remove()`** in `finally` blocks when using thread pools.
5. **Make DCL fields `volatile`** — no exceptions.
6. **Avoid `finalize()`** — use `Cleaner` or `try-with-resources` instead.
7. **Avoid `System.gc()`** in production code — triggers full GC.
8. **Use `jmap`/MAT** for memory leak diagnosis; `jstack` for thread/deadlock analysis.
9. **Set `-XX:MaxMetaspaceSize`** to prevent unbounded metaspace growth in classloader-heavy apps.
10. **Use async-profiler** (not VisualVM) for low-overhead production profiling.

---

## 14. Case Study

### Diagnosing a G1GC Mixed-GC Pause Storm in a 32GB-Heap Service (Java 17 LTS)

**Scenario.** A config-aggregation service on Java 17 (LTS) runs with `-Xmx32g` using G1GC. After ~6 hours of uptime, it enters a **mixed-GC pause storm**: 2-second stop-the-world pauses every ~5 minutes, blowing the 200ms pause target and tripping the load balancer's health timeout. Restarts clear it for another 6 hours: the signature of a slow leak filling the old generation until G1 thrashes trying to reclaim it. The service handles ~3,000 config lookups/sec; each lookup parses and *caches* a config object in a `static Map` that is never evicted.

```
  heap (32GB)
  old gen fill -->  [#########################........]  -> mixed GC churns, 2s pauses
                            ^ static Map<String,Config> grows unbounded
  Fix: WeakReference map -> old gen plateaus -> pauses < 200ms
```

#### Investigation commands

```bash
# 1. Confirm GC behavior live (Java 17): unified logging.
java -Xlog:gc*:file=gc.log:time,uptime,level,tags -Xmx32g ... 
#    grep for "Pause Young (Mixed)" durations > 1000ms

# 2. Low-overhead flight recording in production (continuous, ~1% overhead).
jcmd <pid> JFR.start name=leak settings=profile maxsize=512m
jcmd <pid> JFR.dump  name=leak filename=leak.jfr
#    Open in JDK Mission Control -> Memory -> "Old Object Sample" shows leaking type

# 3. Live heap histogram - which class is growing?
jcmd <pid> GC.class_histogram | head -20
#    -> [C (char[]) and Config dominate; Config count climbs every snapshot

# 4. Full heap dump for MAT dominator-tree confirmation.
jmap -dump:live,format=b,file=heap.hprof <pid>
```

MAT's dominator tree showed a single `static final Map<String,Config> CACHE` retaining 24GB — every distinct config key ever seen, held by a strong reference, pinned in old gen forever.

#### Broken cache, then fix

```java
// BROKEN: unbounded static strong-reference cache. Entries never leave old gen.
public final class ConfigCache {
    private static final Map<String, Config> CACHE = new ConcurrentHashMap<>();
    public static Config get(String key) {
        return CACHE.computeIfAbsent(key, ConfigCache::parse);   // grows forever
    }
}
```

```java
// FIX: bound the cache so the GC can reclaim cold entries.
// Option A - size+TTL bounded cache (preferred; predictable footprint):
private static final Cache<String, Config> CACHE = Caffeine.newBuilder()
        .maximumSize(50_000)
        .expireAfterWrite(Duration.ofMinutes(10))
        .build();

// Option B - WeakReference values: GC may evict when memory is tight.
private static final Map<String, WeakReference<Config>> CACHE = new ConcurrentHashMap<>();
```

After deploying the bounded cache, old-gen occupancy plateaued, mixed GCs returned to **sub-200ms** (G1's default `-XX:MaxGCPauseMillis=200`), and the 6-hour restart cycle disappeared.

**Sizing reference numbers:** G1 default pause target 200ms; ZGC delivers sub-1ms pauses at the cost of throughput and is the alternative when 200ms is still too high on a 32GB+ heap. For comparison, a virtual thread stack is ~few KB versus a platform thread's ~1MB; an unrelated HikariCP pool defaults to 10 connections — none of these were the leak, which is why the histogram, not intuition, found it.

### Common Pitfalls (production war stories)

**1. `System.gc()` in production triggered full STW pauses.** A "cleanup" endpoint called `System.gc()`, forcing a full stop-the-world collection on the 32GB heap (multi-second). Removed it and added `-XX:+DisableExplicitGC` so library calls cannot trigger it either.

**2. `-Xmx` set larger than physical RAM minus OS headroom.** A node with 32GB RAM ran `-Xmx30g`; with off-heap (Metaspace, thread stacks, direct buffers) the process exceeded RAM and the OS began swapping. GC pauses ballooned to 10s+ because the collector touched swapped-out pages. Fix: leave ~25% headroom (`-Xmx24g` on 32GB).

**3. `finalize()` resurrected objects and delayed reclamation.** A legacy class overrode `finalize()`, which moves objects onto a single finalizer queue and defers their collection by at least one GC cycle, bloating old gen. Replaced with `Cleaner` / try-with-resources (`AutoCloseable`).

**4. ClassLoader leak filling Metaspace.** A plugin system loaded classes with new ClassLoaders but a static listener held a reference to each, so the loaders (and their classes) never unloaded. Metaspace grew until `OutOfMemoryError: Metaspace`. Found via `jcmd <pid> VM.classloader_stats` (and `VM.metaspace` for the arena breakdown); fixed by clearing the listener on undeploy.

#### Tuning flags applied and what they did

```bash
# G1 baseline for the 32GB service (Java 17 LTS):
-Xms32g -Xmx32g                 # fixed heap: avoid resize pauses + OS commit churn
-XX:MaxGCPauseMillis=200        # G1's soft pause goal (default 200ms)
-XX:+UseG1GC                    # default since Java 9, explicit for clarity
-XX:+DisableExplicitGC          # neutralize stray System.gc() calls
-XX:InitiatingHeapOccupancyPercent=35  # below the 45 default: start concurrent mark earlier (-XX:G1IHOP on JDK 27+)
-Xlog:gc*:file=gc.log:time,uptime,level,tags:filecount=5,filesize=20m

# Heap and GC headroom math for this node:
#   48GB physical RAM
#   - 32GB -Xmx (about 67%, leaving room for off-heap and the OS)
#   - Metaspace (~256MB), thread stacks (platform ~1MB each), direct buffers
#   An earlier build ran -Xmx46g on the same box and swapped; -Xmx32g eliminated it.
```

**What it means.** "`-Xmx` is not the JVM's memory budget, it is only the *heap* slice of it — the process also needs Metaspace, one stack per thread, direct buffers, code cache and GC structures, and the machine still needs room for the OS."

Getting this wrong does not fail loudly; it fails as swapping, which turns a 200ms pause into a 10-second one because the collector faults pages back in one at a time. That is why the fix here was arithmetic, not a GC flag.

| Symbol | What it is |
|--------|------------|
| physical RAM | What the node actually has — 48GB here |
| `-Xmx` | Maximum *heap* size only; excludes everything below |
| Metaspace | Class metadata, roughly 256MB for a typical service |
| thread stacks | ~1MB per platform thread (a virtual thread's stack is only a few KB) |
| off-heap | Direct `ByteBuffer`s, code cache, GC remembered sets, JVM native structures |
| headroom | `RAM - Xmx - off-heap` — the OS page cache and safety margin |

**Walk one example.** The 48GB node, before and after:

```
  BROKEN: -Xmx46g on 48 GB RAM
    heap                                       46.00 GB
    Metaspace                                   0.25 GB
    200 platform threads x 1MB stack            0.20 GB
    direct buffers + code cache + GC structs   ~0.50 GB
    ---------------------------------------------------
    process footprint                          46.95 GB   of 48 GB
    left for the OS                             1.05 GB   -> swapping under load

  FIXED: -Xmx32g on 48 GB RAM
    32 / 48 = 67 percent of RAM to heap
    off-heap as above                          ~0.95 GB
    process footprint                          32.95 GB
    left for the OS                            15.05 GB   -> no swap, pauses back to 60-150 ms
```

Notice how cheap the thread stacks look and how quickly that changes: those same 200 threads at 1MB cost 0.2GB, but a thread-per-request service running 10,000 platform threads would need 10GB of stack — which is precisely the constraint virtual threads remove by making a stack a few KB of heap-resident continuation rather than a reserved 1MB of native stack.

Before the cache fix, GC logs showed `Pause Young (Mixed)` events of 1,800-2,100ms every ~5 min. After the bounded cache, the same log line read 60-150ms and mixed collections became infrequent because old-gen occupancy stopped climbing.

#### Verifying the fix

```bash
# Re-run the soak test for 12 hours and confirm old-gen plateaus.
jstat -gcutil <pid> 5s            # watch O (old %) stop trending upward
jcmd <pid> GC.class_histogram | grep Config   # Config count should stabilize, not grow
```

The success criterion is not "no GC" but "old-gen occupancy is flat over the soak window" — a leak is a *trend*, and only a sustained run proves it is gone.

### Interview Discussion Points

**What is a G1 mixed GC and why does it pause longer over time?** Mixed GC collects young regions plus a selection of old regions in one pause. As the old gen fills with live (un-reclaimable) data, each cycle must scan and evacuate more, so pauses lengthen and frequency rises — the classic leak signature.

**Heap dump vs JFR — when do you use each?** JFR (Old Object Sample) is continuous and low-overhead (~1%), good for catching the leaking allocation site in production without a pause. A heap dump is a full snapshot you analyze in MAT for the dominator tree and retained sizes — heavier, taken when you already suspect a leak.

**What is the difference between retained heap and shallow heap?** Shallow heap is the memory of the object itself; retained heap is everything that would be freed if that object were collected (the object plus all it exclusively dominates). The leak culprit is usually whatever has the largest *retained* heap.

**When would you switch from G1 to ZGC?** When even a well-tuned 200ms G1 pause violates your latency SLA on a large heap. ZGC keeps pauses sub-1ms regardless of heap size, trading some throughput and more CPU/memory overhead for concurrent collection.

**Why is `WeakReference` not a complete fix on its own?** Weak entries are reclaimed only at the GC's discretion and only under memory pressure, giving unpredictable hit rates and no upper bound on entry count between collections. A size+TTL bounded cache gives a deterministic footprint, which is usually what production wants.

**Why fix `-Xms` equal to `-Xmx`?** A growing heap incurs resize pauses and lazily commits OS pages, causing latency jitter as the heap expands under load. Fixing both to the same value commits the full heap at startup, trading a slower boot for predictable steady-state behavior — standard for latency-sensitive services.

**What is the difference between `OutOfMemoryError: Java heap space` and `: Metaspace`?** Heap-space OOM means live objects exceed `-Xmx` (a data leak like our cache). Metaspace OOM means class metadata exceeds the Metaspace limit, almost always a ClassLoader leak where loaded classes can never unload. They have different root causes and different diagnostics (`jcmd GC.class_histogram` vs `jcmd VM.classloader_stats`).

**Why is `InitiatingHeapOccupancyPercent` relevant to a pause storm?** IHOP controls when G1 starts the concurrent marking cycle. If it starts too late, the old gen fills before marking completes and G1 falls back to a costly full GC (evacuation failure). Lowering it starts reclamation earlier, smoothing pauses while the leak is being fixed. JDK 27 renamed the flag to `-XX:G1IHOP` (JDK-8227106); the old name still starts the JVM there but prints a deprecation warning.

---

## Related / See Also

- [Java Memory Model](../java_memory_model/java_memory_model.md) — memory barriers, happens-before rules that underpin JVM memory guarantees
- [Performance & Tuning](../performance_and_tuning/performance_and_tuning.md) — GC tuning flags, JIT profiling, JMH methodology
- [Foreign Function & Memory API](../foreign_function_and_memory_api/foreign_function_and_memory_api.md) — MemorySegment, off-heap allocation, replacing Unsafe
- [Memory Management & Virtual Memory](../../cs_fundamentals/memory_management_and_virtual_memory/memory_management_and_virtual_memory.md) — paging, virtual address translation, and OS-level memory concepts beneath heap/Metaspace
- [Performance Profiling](../../backend/performance_profiling/performance_profiling.md) — async-profiler, flame graphs, and JFR methodology for diagnosing the GC/JIT issues in this module
