# Concurrency Memory Visibility Primitives

> **Two threads can look at the same variable and see different values — simultaneously.**  
> The Java Memory Model does not guarantee that one thread's write is immediately visible to
> another unless you use the correct visibility primitive. *Happens-before* is the contract;
> `volatile`, `synchronized`, `final`, `AtomicXxx`, and `VarHandle` are the tools.

---

## 1. Concept Overview

The Java Memory Model (JMM) is the formal specification in JLS §17.4 that defines when a
thread's write to a shared variable is guaranteed to be visible to another thread's read.
Without a visibility guarantee, the compiler and CPU can freely reorder instructions, cache
values in registers, and delay writes to main memory.

**Core vocabulary:**
- **Happens-before (HB)**: A partial order over memory operations. If action A *happens-before*
  action B, then the effects of A are guaranteed visible to B.
- **Data race**: Two threads access the same variable, at least one writes, and there is no
  HB ordering between them. Java has no undefined behaviour: a racy read still returns some
  value that some thread actually wrote (or the default), never a fabricated one. What you
  lose is ordering and freshness — arbitrarily stale values, and writes observed out of
  program order.
- **Sequential consistency**: The illusion that all memory operations execute in the order the
  program text specifies, and that all threads observe the same total order. JMM provides SC
  only for *data-race-free* (DRF) programs.

---

## 2. Intuition

Think of each CPU core as a chef in a kitchen. The **main memory** is the pantry (shared).
Each chef has a **L1/L2/L3 cache** — their personal workbench. A chef can work off their
workbench for a long time without going to the pantry. Another chef reading from the pantry
may see stale ingredients.

`volatile` is equivalent to a rule: "every write must go to the pantry immediately, and every
read must be fetched fresh from the pantry." Expensive — but guarantees freshness.

`synchronized` is a **pantry visit with a lock on the door**: at `monitorenter`, you grab
the key and read fresh from the pantry; at `monitorexit`, you write back everything and release
the key. Only one chef can hold the key at a time.

**Key insight:** The JMM does not specify nanoseconds — it specifies *orderings*. A correct
concurrent program must establish HB relationships on *every* shared variable access. There is
no "close enough" — a missing `volatile` is as broken as a completely absent synchronisation.

---

## 3. Core Principles

### 3.1 Happens-before rules (JLS §17.4.5)

The JMM defines HB by the following rules (each is transitive and composable):

| Rule | What establishes HB |
|------|-------------------|
| **Program order** | Action A before action B in the same thread → A HB B |
| **Monitor lock** | `monitorexit` (unlock) → next `monitorenter` (lock) of the same monitor |
| **Volatile write** | Volatile write to `v` → next volatile read of `v` by any thread |
| **Thread start** | `Thread.start()` in T1 → any action in T2 |
| **Thread join** | Any action in T2 → `Thread.join(T2)` returns in T1 |
| **`final` field freeze** | Write to `final` field in constructor (before constructor returns) → any read after object is published without a data race |
| **Transitivity** | A HB B and B HB C → A HB C |

### 3.2 Compiler and CPU reorderings

Without HB constraints, the JIT and CPU may apply:
- **Store–Load reordering**: A store may be delayed past a subsequent load (the most common
  reordering on x86 and ARM).
- **Load–Load reordering**: Two loads may execute in reverse order if independent (ARM).
- **Instruction elimination**: The JIT may eliminate a read by keeping a cached register value.

`volatile`, `synchronized`, and `Unsafe`/`VarHandle` memory fences prevent specific reorderings.

---

## 4. Primitives — Types and Semantics

### 4.1 `volatile`

```java
private volatile boolean running = true;

// Writer thread:
running = false;   // guaranteed visible to all threads that subsequently read 'running'

// Reader thread:
while (running) { doWork(); }   // always reads the freshest value
```

**Visibility guarantee:** A volatile write HB any volatile read that observes it.

**Ordering guarantee:** All writes *before* a volatile write (in program order) are visible to
all threads that read the volatile. This is the "volatile fence" effect — more than just
preventing cache of the volatile field itself.

**Atomicity:** `volatile` guarantees atomic read/write of `long` and `double` (JLS §17.7).
It does NOT make compound actions (read-modify-write like `count++`) atomic.

**Use `volatile` when:**
- One thread writes; one or more threads read (flag, state variable)
- You need the "fence" effect to publish a safely constructed object

**Do NOT use `volatile` for:**
- Counters or accumulators (`count++` is not atomic) — use `AtomicLong`
- Guarding multi-field invariants — use `synchronized`

---

### 4.2 `synchronized`

```java
private final Object lock = new Object();
private int balance = 0;

// Both methods must synchronize on the SAME lock to be thread-safe
public synchronized void deposit(int amount) {
    balance += amount;
}
public synchronized int getBalance() {
    return balance;
}
```

**Visibility guarantee:** On entering a `synchronized` block, the thread sees all writes made
by the last thread to exit that monitor. On exit, all writes are flushed and become visible to
the next thread to enter.

**Atomicity guarantee:** Only one thread at a time holds the monitor → mutual exclusion.

**Common mistake — different locks:**
```java
// BROKEN: different lock objects — no mutual exclusion, no visibility guarantee
public void deposit(int amount) {
    synchronized (new Object()) { balance += amount; }  // new lock each time!
}
```

---

### 4.3 `java.util.concurrent.atomic` (CAS-based)

```java
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.LongAdder;

AtomicLong counter = new AtomicLong(0);
counter.incrementAndGet();           // atomic read-modify-write via CAS
counter.compareAndSet(expected, upd); // CAS: only updates if current == expected

// LongAdder — striped accumulator; much better than AtomicLong under high contention
LongAdder hitCount = new LongAdder();
hitCount.increment();
long total = hitCount.sum();
```

**Mechanism:** `AtomicLong` uses `cmpxchg` (on x86) or `stlxr/ldaxr` (on ARM) — a hardware
instruction that atomically reads, compares, and conditionally writes. No kernel lock.

**`LongAdder` vs `AtomicLong`:**
- `AtomicLong`: single memory location; CAS fails under contention; O(1) space; use for
  counters with low contention or when exact current value is needed.
- `LongAdder`: internally a `Striped64` — up to `ncpus` cells spread across cache lines;
  under contention, each thread updates its own cell; `sum()` sums all cells. 10–100× better
  throughput at 16+ threads. Use for metrics accumulators. See
  [benchmarking_with_jmh.md](./benchmarking_with_jmh.md) for the concurrency scaling curve.

---

### 4.4 `final` fields and safe publication

```java
public class ImmutablePoint {
    public final int x;
    public final int y;

    public ImmutablePoint(int x, int y) {
        this.x = x;
        this.y = y;
    }
    // Safe to share across threads without any synchronization:
    // the JMM 'final field freeze' guarantees x and y are fully visible
    // to any thread that obtains the reference AFTER the constructor returns
}
```

**The `final` field freeze:** The JMM guarantees that if an object's `final` fields are written
only in the constructor, and the object reference is not *escaped* before the constructor
completes (i.e. not published via a race), then any thread that reads the reference will see
the fully-constructed `final` field values — even without synchronisation.

**Unsafe publication break:**
```java
// BROKEN: reference published before constructor finishes (or via data race)
public class UnsafePublication {
    public static UnsafePublication instance;   // no volatile, no sync
    public final int[] data;

    public UnsafePublication() {
        data = new int[]{1, 2, 3};
        UnsafePublication.instance = this;  // escape before constructor completes
        // Another thread reading instance.data may see null!
    }
}
```

---

### 4.5 `VarHandle` (Java 9+) — fine-grained memory ordering

```java
import java.lang.invoke.MethodHandles;
import java.lang.invoke.VarHandle;

class Node<V> {
    volatile Node<V> next;   // or use VarHandle for more control

    private static final VarHandle NEXT;
    static {
        try {
            NEXT = MethodHandles.lookup()
                .findVarHandle(Node.class, "next", Node.class);
        } catch (ReflectiveOperationException e) { throw new ExceptionInInitializerError(e); }
    }

    @SuppressWarnings("unchecked")
    boolean casNext(Node<V> expected, Node<V> update) {
        // compareAndSet has full sequential-consistency semantics (same as AtomicReference.CAS)
        return NEXT.compareAndSet(this, expected, update);
    }

    // Relaxed mode — no ordering guarantees; cheaper on weakly-ordered CPUs (ARM)
    @SuppressWarnings("unchecked")
    Node<V> getRelaxed() {
        return (Node<V>) NEXT.get(this);           // plain load
    }
    void setRelease(Node<V> value) {
        NEXT.setRelease(this, value);              // release store
    }
    @SuppressWarnings("unchecked")
    Node<V> getAcquire() {
        return (Node<V>) NEXT.getAcquire(this);   // acquire load
    }
}
```

**Memory access modes:**
| Mode | Semantics | Cost |
|------|-----------|------|
| `get` / `set` (plain) | No memory ordering — may be reordered freely | Cheapest |
| `getOpaque` / `setOpaque` | Coherence per variable, no cross-variable ordering | Slightly cheaper than volatile on ARM |
| `getAcquire` / `setRelease` | Acquire/release pairing — prevents reordering across the pair | Never more expensive than volatile; the gap is real only where a StoreLoad fence would be needed |
| `getVolatile` / `setVolatile` | Full sequential consistency (= volatile keyword) | Most expensive |
| `compareAndSet` | CAS with full SC semantics | HW atomic instruction |
| `weakCompareAndSet` | CAS may spuriously fail; weaker ordering | Allowed to be cheaper |

`VarHandle` replaced `sun.misc.Unsafe` field access in JDK internals (`ConcurrentHashMap`,
`ForkJoinPool`) in Java 9+. Use it when acquire/release is the semantics you actually mean
and you do not need the global ordering that `volatile` (sequential consistency) implies.
The cost difference is narrower than folklore suggests: on AArch64 HotSpot compiles both a
volatile load and `getAcquire` to `ldar`, and both a volatile store and `setRelease` to
`stlr`. The place the modes genuinely diverge is a store followed by a load of a *different*
variable — seq-cst must forbid that reordering (an `mfence`/`lock`-prefixed op on x86),
acquire/release need not.

---

## 5. Architecture Diagrams

### Memory visibility: CPU caches and the store buffer

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    T1["Thread 1 (CPU 0)\nwrites x = 1"] --> SB1["Store buffer of CPU 0\nx = 1 waits here"]
    T2["Thread 2 (CPU 1)\nits writes wait too"] --> SB2["Store buffer of CPU 1\nCPU 0 cannot see it"]
    SB1 -->|"drains later"| L3["L3 (shared)\nx = 0, not updated yet"]
    SB2 --> L3
    L3 -.->|"reads x = 0, stale"| T2
    L3 --> MM["Main memory"]

    class T1,T2 req
    class SB1,SB2,L3,MM base
```

Without a memory fence: Thread 2 may read x = 0 even after Thread 1 wrote 1. With
volatile / synchronized / release fence: store buffer flushed; Thread 2 sees x = 1.

### Happens-before chains in a producer-consumer pattern

```mermaid
sequenceDiagram
    participant P as Thread P (producer)
    participant C as Thread C (consumer)

    P->>P: write(data = payload)
    P->>C: volatile write(ready = true)  -- HB edge
    C->>C: volatile read(ready)
    C->>C: read(data) -- sees payload (via transitivity)
```

The single `volatile` write on `ready` creates an HB edge; the HB rule for program order
ensures all writes *before* the volatile write (including `data = payload`) are visible after
the corresponding volatile read.

---

## 6. How It Works — Detailed Mechanics

### Double-checked locking (DCL) — the classic broken/fixed example

**Broken (Java 1–4 without volatile):**
```java
// BROKEN: partially-constructed instance visible to other threads
public class Singleton_Broken {
    private static Singleton_Broken instance;

    public static Singleton_Broken getInstance() {
        if (instance == null) {           // check without lock — may see partial construction
            synchronized (Singleton_Broken.class) {
                if (instance == null) {
                    instance = new Singleton_Broken();  // three steps: allocate, init, assign
                    // JIT may reorder assign before init:
                    // Thread 2 sees non-null reference but uninitialized object fields
                }
            }
        }
        return instance;
    }
}
```

**Fixed (volatile write creates HB before the non-null read):**
```java
public class Singleton_Fixed {
    private static volatile Singleton_Fixed instance;  // volatile required

    public static Singleton_Fixed getInstance() {
        if (instance == null) {
            synchronized (Singleton_Fixed.class) {
                if (instance == null) {
                    instance = new Singleton_Fixed();
                    // volatile write creates HB: fully constructed before any thread
                    // can observe instance != null
                }
            }
        }
        return instance;
    }
}
```

The volatile write to `instance` creates an HB edge between the full constructor execution
and any thread that reads `instance != null`. Without `volatile`, the JIT may publish the
reference before the constructor body finishes initialising fields.

---

### CopyOnWriteArrayList — safe publication without volatile on reads

```java
// Simplified CopyOnWriteArrayList internals (matches the current JDK source)
public class CopyOnWriteArrayList<E> {
    // 'array' is volatile: guarantees that after a write, all subsequent reads
    // see the freshly copied array
    private transient volatile Object[] array;
    // A dedicated lock object, NOT 'this' — so a caller that synchronizes on the
    // list cannot deadlock against, or interfere with, the internal writer lock.
    final transient Object lock = new Object();

    public boolean add(E e) {
        synchronized (lock) {            // single writer at a time
            Object[] elements = getArray();
            int len = elements.length;
            Object[] newElements = Arrays.copyOf(elements, len + 1);
            newElements[len] = e;
            setArray(newElements);       // volatile write — publishes fully constructed array
            return true;
        }
    }

    public E get(int index) {
        return elementAt(getArray(), index);  // volatile read of array reference (lock-free)
    }
}
```

Pattern: write under lock + volatile publish; reads are lock-free volatile reads of the
reference. The new array is fully constructed before the volatile write, so all readers see
a consistent snapshot.

---

### False sharing — measuring with -XX:+PrintCompilation and JMH

```java
// BROKEN: counter0 and counter1 likely in same 64-byte cache line
@State(Scope.Group)
public class ContendedCounters {
    public long counter0 = 0;   // offset 16 (after object header)
    public long counter1 = 0;   // offset 24 — same cache line as counter0

    @Benchmark @Group("rw") @GroupThreads(2)
    public void write0() { counter0++; }

    @Benchmark @Group("rw") @GroupThreads(2)
    public void write1() { counter1++; }
}
```

```java
// FIXED: give each counter its own object so it lands on its own cache line.
// JMH does this for you: @State(Scope.Thread) allocates one state instance per
// thread, and the harness pads state objects, so independent counters cannot
// share a line.
@State(Scope.Thread)
public class UncontendedCounters {
    public long counter = 0;

    @Benchmark
    public void write() { counter++; }
}
```

The annotation route exists but is not application-callable. `sun.misc.Contended` was
removed in Java 9; the annotation now lives at `jdk.internal.vm.annotation.Contended` inside
`java.base`, which does not export that package. Using it outside the JDK needs
`--add-exports java.base/jdk.internal.vm.annotation=ALL-UNNAMED` at both compile and run
time *plus* `-XX:-RestrictContended` (the flag defaults to `true`, meaning the JVM honours
`@Contended` only on boot-classpath classes). When honoured, the padding width is
`-XX:ContendedPaddingWidth`, default 128 bytes. For application code prefer explicit spacer
fields or separate objects — both work with no VM flags at all.

---

### Spin lock with VarHandle acquire/release

```java
// Lightweight spin lock using acquire/release ordering (cheaper than volatile on ARM)
public class SpinLock {
    private static final VarHandle STATE;
    static {
        try {
            STATE = MethodHandles.lookup()
                .findVarHandle(SpinLock.class, "state", int.class);
        } catch (ReflectiveOperationException e) { throw new ExceptionInInitializerError(e); }
    }

    private int state = 0;  // 0 = unlocked, 1 = locked

    public void lock() {
        // Spin until CAS succeeds
        while (!STATE.compareAndSet(this, 0, 1)) {
            Thread.onSpinWait();    // Java 9+: hint to CPU to use PAUSE instruction (x86)
        }
        // acquire semantics: all subsequent reads/writes in this thread are ordered
        // AFTER this CAS — prevents reordering of critical-section code before lock
    }

    public void unlock() {
        STATE.setRelease(this, 0);  // release: all preceding writes are ordered BEFORE this
    }
}
```

On x86 the CAS compiles to a `lock cmpxchg`, which is a full fence, but `setRelease`
compiles to a plain `mov` — x86's TSO already forbids the store-store and load-store
reorderings a release store must prevent, so no fence instruction is emitted. That is
exactly why `setRelease` is the right mode here and a `setVolatile` would not be: a
sequentially-consistent store would force a StoreLoad fence that this unlock does not need.

---

### Dekker's idiom — the one place the access modes become observable

Section 4.5 ranks the four modes by cost, but every example above is correct in all of them.
Dekker's idiom is the shape that separates them: each thread **stores its own flag, then
loads the other's**. Forbidding "both read `false`" means ordering a store ahead of a later
load of a *different* variable — a **StoreLoad** barrier, which only sequential consistency gives you.

```java
class Dekker {
    static boolean flag1, flag2;      // plain fields -- the MODE at the call site decides
    private static final VarHandle F1, F2;
    static {
        try {
            MethodHandles.Lookup l = MethodHandles.lookup();
            F1 = l.findStaticVarHandle(Dekker.class, "flag1", boolean.class);
            F2 = l.findStaticVarHandle(Dekker.class, "flag2", boolean.class);
        } catch (ReflectiveOperationException e) { throw new ExceptionInInitializerError(e); }
    }

    // BROKEN -- release/acquire. Both threads can read false and both proceed.
    static boolean t1Broken() { F1.setRelease(true);  return (boolean) F2.getAcquire(); }
    static boolean t2Broken() { F2.setRelease(true);  return (boolean) F1.getAcquire(); }

    // FIXED -- sequential consistency. "Both read false" is not a legal execution.
    static boolean t1Fixed()  { F1.setVolatile(true); return (boolean) F2.getVolatile(); }
    static boolean t2Fixed()  { F2.setVolatile(true); return (boolean) F1.getVolatile(); }

    // ALSO FIXED -- keep the cheap modes, buy the barrier explicitly.
    static boolean t1Fenced() { F1.setRelease(true); VarHandle.fullFence();
                                return (boolean) F2.getAcquire(); }
}
```

Doug Lea's JMM9 cookbook states the outcome for this exact program: under Volatile mode at
least one of the two reads must be true, but "under some of the executions allowed in RA mode,
both may be 0" — and it prescribes the third variant, "a Release mode write, followed by an
explicit `fullFence`, followed by an Acquire mode read".

**Do not expect to reproduce the failure in a hand-written loop.** StoreLoad is precisely the
reordering x86's TSO still permits, so the broken pair really can fail on x86 — the release
store sits in the store buffer while the acquire load completes — but the window is narrow,
the JIT is the other reorderer, and a naive harness usually runs for hours and prints nothing.
OpenJDK `jcstress` (see Q11) is the only tool that classifies these outcomes reliably.

---

## 7. Real-World Examples

### OpenJDK ConcurrentHashMap — table head CAS

`ConcurrentHashMap` uses `VarHandle` to CAS the head node of each bucket without a global lock.
Each bucket is an independent lock domain. The `casTabAt()` internal method performs a
`VarHandle.compareAndSet` on the `table[i]` slot. This gives O(1) concurrent get (no lock) and
O(1) concurrent put (only locks the single bucket). The `volatile` read of `table` itself
ensures that a thread that observes the table array after a resize sees all the new entries.

### OpenJDK `ForkJoinPool` — work-stealing with `getAcquire`

`ForkJoinPool`'s `WorkQueue` uses `VarHandle` with `getAcquire`/`setRelease` to read and write
the deque `top`/`base` indices. The choice is about stating the exact ordering the algorithm
needs, not about shaving a fence: a stealer must see the slot contents that were published
before the index was advanced (release/acquire is precisely that guarantee), and nothing in
the protocol depends on a global total order across both indices. On AArch64 those modes
compile to `ldar`/`stlr` — the same instructions HotSpot emits for `volatile` — so the win
is that the code documents its own memory contract and does not silently rely on
sequential consistency it never needed.

### Java `String` — `hash` field lazy init with racy but correct pattern

```java
// From String.java — JDK 17 source
public int hashCode() {
    int h = hash;
    if (h == 0 && !hashIsZero) {
        h = isLatin1() ? StringLatin1.hashCode(value)
                       : StringUTF16.hashCode(value);
        if (h == 0) {
            hashIsZero = true;
        } else {
            hash = h;    // benign data race: worst case multiple threads compute same hash
        }
    }
    return h;
}
```

`hash` is a non-volatile `int`. The benign data race is safe because: (1) `int` reads/writes
are atomic per JLS §17.7; (2) all threads compute the same result; (3) the worst case is
recomputing the hash twice. This is a rare case where an intentional data race is justified
by immutability of the input.

### Snowflake ID generator — why a `volatile` clock guard is not enough

A snowflake generator keeps a `lastTimestamp` and a `sequence` and must decide, per call,
whether the clock advanced. Twitter's original implementation guarded this with a
`synchronized nextId()`, and that is the correct choice: making `lastTimestamp` `volatile`
instead fixes visibility but not atomicity. Reading `lastTimestamp`, comparing it to `now`,
incrementing `sequence`, and writing `lastTimestamp` back is a compound check-then-act — two
threads can both read the same millisecond and both increment `sequence` from the same value,
producing identical IDs. This is the standard "volatile is not a lock" trap in its most
expensive form: a duplicate primary key. See
[../design_rate_limiter_java.md](../design_rate_limiter_java.md) for a similar pattern in the
sliding-window counter.

### Ring-buffer publication — the general acquire/release shape

The commit-log / journal pattern found in Cassandra, Kafka and the LMAX Disruptor is the
canonical acquire/release use: a producer fills a slot, then does one `setRelease` of the
sequence number; a consumer does one `getAcquire` of that sequence and, if it has advanced,
reads the slot with plain loads. The single release/acquire pair carries every preceding
plain write in the producer across to the consumer, so no field inside the slot needs to be
`volatile`. Getting this wrong in the other direction — plain stores on both sides — is the
classic "the consumer saw the new sequence but the old payload" bug.

---

## 8. Tradeoffs

| Primitive | Mutual exclusion | Visibility | Atomicity (RMW) | Throughput (high contention) | Use case |
|-----------|-----------------|-----------|-----------------|------------------------------|----------|
| `volatile` | No | Yes (write→read) | No | High (no lock) | Flags, published references |
| `synchronized` | Yes | Yes (exit→enter) | Yes (within block) | Low (serialised) | Multi-field invariants, complex state |
| `AtomicLong` / `AtomicReference` | No | Yes (CAS) | Yes (CAS) | Medium (CAS contention) | Single-variable counters, head pointers |
| `LongAdder` | No | Yes (CAS per cell) | Yes (per cell) | Very high (striped) | Metrics counters, hit rates |
| `ReentrantLock` | Yes | Yes (unlock→lock) | Yes (within block) | Low–medium (lock + condition) | Timed waits, multiple conditions |
| `StampedLock` | Read–write | Yes | Yes | High for read-heavy | Read-mostly data structures |
| `VarHandle` acquire/release | No | Yes (acquire→release) | Yes (CAS) | High (cheaper than volatile on ARM) | JDK internals, high-perf data structures |

---

## 9. When to Use / When NOT to Use

### Use `volatile` when:
- A single thread writes, one or more threads read (stop flag, status indicator)
- You need to safely publish an immutable object to other threads (the reference itself is volatile)
- The JMM fence effect is needed to prevent reordering of earlier writes (outbox pattern, lazy init)

### Use `synchronized` when:
- Multiple fields must be updated atomically as a group
- You need `wait()`/`notify()` semantics
- The critical section is complex and contention is low (few hundred ops/sec or less)

### Use `AtomicXxx` when:
- A single variable needs read-modify-write atomicity (counter, pointer swap)
- Contention is moderate (up to ~8 threads at 10M ops/s)

### Use `LongAdder` / `LongAccumulator` when:
- The variable is a pure accumulator (you care about the sum, not intermediate exact values)
- Contention is high (16+ threads, 100M+ ops/s)

### Use `VarHandle` when:
- You are writing a high-performance data structure (queue, stack, ring buffer) for library code
- You need acquire/release semantics without the full volatile cost (relevant on ARM)
- You are replacing `Unsafe` in code that targets Java 9+

### Do NOT use `volatile` when:
- You need compound atomicity (`count++`, check-then-act) — use `AtomicLong` CAS
- You need mutual exclusion over multiple statements — use `synchronized` or `ReentrantLock`

---

## 10. Common Pitfalls

### Pitfall 1 — `volatile` does not make compound actions atomic

**Broken:**
```java
volatile int count = 0;

// Thread 1:
count++;    // NOT atomic — reads count (volatile read), increments, writes back (volatile write)
            // Two threads doing count++ can both read 0, both write 1 → final value = 1, not 2
```

**Fixed:**
```java
AtomicInteger count = new AtomicInteger(0);
count.incrementAndGet();    // single CAS instruction — truly atomic
```

---

### Pitfall 2 — Synchronizing on different locks

**Broken:**
```java
class BrokenCounter {
    private int count = 0;

    public synchronized void increment() { count++; }  // locks on 'this'
    public void get() {
        synchronized (BrokenCounter.class) {            // locks on Class — DIFFERENT monitor!
            System.out.println(count);
        }
    }
}
```

**Fixed:** Both methods must use the same monitor object for visibility and mutual exclusion.

---

### Pitfall 3 — Publishing a mutable object via `volatile` reference

```java
// BROKEN: volatile reference guarantees visibility of the REFERENCE,
// not thread-safety of the mutable object it points to
volatile List<String> items = new ArrayList<>();
items.add("x");  // add() is not thread-safe on ArrayList
```

`volatile` makes the reference itself visible; the pointed-to object (`ArrayList`) has no
thread-safety guarantee. Use `CopyOnWriteArrayList`, `Collections.synchronizedList()`, or
synchronise all access to `items` externally.

---

### Pitfall 4 — Assuming `synchronized` on different objects provides happens-before

```java
Object lockA = new Object();
Object lockB = new Object();

// Thread 1:
synchronized (lockA) { sharedData = 42; }

// Thread 2:
synchronized (lockB) { System.out.println(sharedData); }  // may print 0, not 42!
```

HB through `synchronized` requires both threads to use the *same* monitor object. Different
monitors provide no ordering between threads.

---

### Pitfall 5 — ThreadLocal leaks in thread-pool threads

`ThreadLocal` is visible only within one thread, so it provides isolation — not visibility.
The pitfall: thread-pool threads are reused, so a `ThreadLocal` set in one request is
still present when the thread handles the next request. A security context `ThreadLocal`
with a tenant ID can leak across requests.

```java
// BROKEN: token not removed after request → next request on same thread sees stale token
ThreadLocal<String> tenantId = new ThreadLocal<>();
tenantId.set("tenant-123");
// request processing...
// MISSING: tenantId.remove()
```

**Fix:** Always call `ThreadLocal.remove()` in a `finally` block or use a servlet filter
that cleans up after each request.

---

### Pitfall 6 — `final` field freeze broken by unsafe publication

The JMM `final` freeze guarantee only holds if the object reference is not published via a
data race. If `instance` is assigned before the constructor returns (e.g., in a static
initialiser that stores `this`), other threads may observe `null` `final` fields. See the
Singleton DCL example in §6 for the production pattern.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|------|------|-------|
| `java.util.concurrent.atomic` | Lock-free primitives | `AtomicLong`, `AtomicReference`, `LongAdder`, `LongAccumulator` |
| `java.lang.invoke.VarHandle` | Fine-grained memory ordering | Java 9+; replaces `sun.misc.Unsafe` field access |
| `java.util.concurrent.locks` | Explicit locks | `ReentrantLock`, `ReentrantReadWriteLock`, `StampedLock` |
| JMH `-prof gc` | Measure allocation alongside contention | Reveals whether CAS-retry allocation inflates GC pressure |
| JMH `@Threads` | Concurrency scaling curves | See [benchmarking_with_jmh.md](./benchmarking_with_jmh.md) |
| async-profiler | CPU flame graph showing lock contention | `-e lock` mode shows blocked-on-monitor hotspots |
| JFR (Java Flight Recorder) | Thread synchronisation events | `jdk.JavaMonitorWait`, `jdk.JavaMonitorEnter` events |
| jcstress | Conformance testing of concurrent code | OpenJDK tool; runs millions of interleaved executions |
| ThreadSanitizer (OpenJDK integration, JDK-8208520) | Data race detection at runtime | Needs a TSan-enabled JVM build; Valgrind-class overhead — debugging builds only |
| Error Prone `@GuardedBy` | Compile-time annotation checking | Enforces that annotated fields are only accessed under the specified lock |

---

## 12. Interview Questions with Answers

**Q1. What is the Java Memory Model and why does it matter for concurrent code?**
The Java Memory Model (JMM) is the formal specification in JLS §17.4 that defines when writes
by one thread are guaranteed visible to reads by another. Without the JMM, the compiler and CPU
are free to reorder operations, cache values in registers, and delay writes — meaning two threads
can observe the same variable differently at the same moment. The JMM defines *happens-before*
(HB) as the ordering primitive: if action A happens-before B, then B is guaranteed to see A's
effects. The practical implication is that every shared variable access must be covered by a
happens-before relationship (via `volatile`, `synchronized`, or `java.util.concurrent`) or the
behaviour is undefined.

**Q2. What is the difference between `volatile` and `synchronized` in terms of memory visibility?**
Both establish happens-before relationships, but with different granularity. `volatile` on a
single field establishes HB between the write to that field and the subsequent read by any
other thread — and also ensures that all writes *before* the volatile write are visible after
the corresponding volatile read (the "fence" effect). `synchronized` establishes HB between
monitor exit (unlock) and the subsequent monitor enter (lock) on the same monitor object —
covering all writes made inside the block. `volatile` provides visibility but not mutual
exclusion; `synchronized` provides both but serialises all callers. Use `volatile` for flags
and single-reference publication; use `synchronized` when you need compound atomicity across
multiple statements or fields.

**Q3. Why is double-checked locking (DCL) broken without `volatile`?**
DCL without `volatile` allows the JIT to reorder the assignment `instance = new Singleton()`
so that the reference is published before the object's constructor has finished initialising
its fields. This is possible because the JMM permits reordering of a store to `instance` (the
reference) relative to stores to the object's fields, as long as the program appears correct
in a single thread. A second thread observing `instance != null` but reading a partially
initialised object can see default values (`0`, `null`, `false`) for fields that were set in
the constructor. Adding `volatile` to `instance` creates a happens-before edge: the volatile
write of the reference (after full construction) HB any thread that reads `instance != null`.

**Q4. When should you use `LongAdder` instead of `AtomicLong`?**
Use `LongAdder` when you have many threads performing high-frequency increments and you need
the sum value infrequently (e.g., a Micrometer counter or cache hit rate). `LongAdder` uses a
`Striped64` structure — up to one cell per CPU, spread across cache lines — so each thread
mostly increments its own cell without contention. Under 16-thread load, `LongAdder` can be
10–100× higher throughput than `AtomicLong` (which suffers exponentially growing CAS failure
rates). Use `AtomicLong` when: (a) contention is low, (b) you need the exact current value
(not just the sum), or (c) you perform compound operations like `compareAndSet` that have no
`LongAdder` equivalent.

**Q5. What is false sharing and how does it affect concurrent performance?**
False sharing occurs when two logically independent variables reside on the same CPU cache
line (64 bytes on x86/ARM). Every write by thread A to its variable invalidates the cache
line in all other CPUs — even if thread B's variable on the same line was not written. This
causes cache-miss traffic proportional to write frequency, inflating measured latency 3–10×
for `volatile` writes. The fix available to application code is padding by hand: declare
spacer fields, or give each contended value its own object so the allocator separates them.
The JVM's automatic 128-byte padding is `jdk.internal.vm.annotation.@Contended`, and it is
not application-callable — `java.base` does not export that package, so using it needs
`--add-exports java.base/jdk.internal.vm.annotation=ALL-UNNAMED` at both compile and run
time *and* `-XX:-RestrictContended` (which defaults to `true`, ignoring the annotation
outside the JDK). Treat it as a JDK-internal tool, not a design option. JMH
`@State(Scope.Thread)` avoids false sharing between thread-local state objects because each
thread gets its own object at a separate allocation address.

**Q6. Describe the `final` field freeze guarantee and when it can be violated.**
The JMM `final` field freeze guarantees that any thread that obtains a reference to an
object after its constructor completes (i.e., without a data race on the reference itself)
will see the fully-written `final` field values, even without synchronisation. This is the
basis for thread-safe immutable objects: `ImmutablePoint`, `String`, and `Integer` are all
safely shareable because their fields are `final`. The guarantee is violated if the reference
escapes before the constructor returns — e.g., if the constructor registers `this` in a
static collection, or if the reference is written to a non-volatile field without a fence.
In such cases, another thread may see the reference point to an object with `final` fields
still at their default values (`0`, `null`).

**Q7. What is the ordering guarantee of `volatile` beyond the field itself?**
A `volatile` write establishes happens-before with all subsequent reads of that volatile
variable. Crucially, by the transitivity and program-order rules of the JMM, all writes that
*precede* the volatile write in program order in thread T1 are also visible to any thread T2
that subsequently reads the volatile and then reads those earlier-written variables. This
"piggybacking" effect is how `volatile` is used as a safe publication fence: write the data
fields first, then perform a volatile write to a `ready` flag. Thread T2 reads `ready = true`
(volatile read), which guarantees it now sees the data fields written before the volatile write,
without declaring the data fields themselves as volatile.

**Q8. What happens-before guarantees does `Thread.start()` provide?**
The JMM specifies that `Thread.start()` in thread T1 happens-before any action in the newly
started thread T2. This means all writes by T1 before calling `t2.start()` are guaranteed
visible to T2 from its first instruction — even if those variables are plain (non-volatile,
non-synchronised). Symmetrically, `Thread.join()` establishes that all actions in T2
happen-before the `join()` call returning in T1, so T1 sees all writes T2 made before
terminating. This is why it is safe to create a thread with data fields, start it, and have
the thread read those fields without declaring them volatile — as long as the fields are not
modified after start.

**Q9. Explain the `VarHandle` access modes and when you would use acquire/release instead of volatile.**
`VarHandle` exposes four memory ordering modes: plain (no ordering), opaque (coherence per
variable), acquire/release (ordered relative to each other but not globally), and
volatile/sequential-consistent (full global ordering). The real difference is semantic, not
a fixed percentage. On x86, a release store compiles to a plain `mov` while a volatile store
needs a StoreLoad fence (`mfence` or a `lock`-prefixed op) — that is the one place the modes
cost different instructions. On AArch64, HotSpot emits `ldar` for both `getAcquire` and a
volatile load, and `stlr` for both `setRelease` and a volatile store, so on that target they
are usually identical machine code. Choose by meaning: for a producer–consumer queue where
the producer does `setRelease(seq)` after filling a slot and the consumer does
`getAcquire(seq)` before reading it, acquire/release is exactly the guarantee the algorithm
needs, and using `volatile` there quietly asserts a global total order the code never relies
on. Use `volatile` in application code where the simpler mental model is worth more than the
precision.

**Q10. How do you safely publish a mutable object to multiple threads?**
Safe publication requires that the reference to the object is made visible through a
happens-before relationship, AND that subsequent access to the object is thread-safe (either
the object is immutable, fully constructed before publication, or access is synchronised).
The standard patterns: (1) Store in a `volatile` field after construction is complete.
(2) Publish via `synchronized` block exit. (3) Use a `ConcurrentHashMap.put()` or
`BlockingQueue.put()` (JUC collections provide HB on put→take). (4) Store in a `final` field
(freeze guarantee). A common mistake is publishing a mutable `ArrayList` via a `volatile`
reference: the reference is safely published, but mutations to the list require their own
synchronisation because the `ArrayList` itself is not thread-safe.

**Q11. What is a data race and how do you detect one at runtime?**
A data race occurs when two threads access the same variable, at least one access is a write,
and there is no happens-before relationship between the accesses. Data races are not
"undefined behaviour" in the C/C++ sense — the JMM guarantees that reads will return some value
written by some thread, never a value that was never written (except default zero). Word
tearing is explicitly *forbidden* (JLS §17.6): updating one field or array element must never
disturb a neighbour. What the JMM does permit (JLS §17.7) is treating a non-volatile
`long`/`double` write as two separate 32-bit writes, so a racy reader can observe a half-written
64-bit value — declaring the field `volatile` removes that. Non-volatile fields may also be
read arbitrarily stale. Detection: (1) the OpenJDK `jcstress` harness, which runs millions of
interleavings and classifies the outcomes — this is the only tool that reliably finds JMM bugs;
(2) `java.util.concurrent` conformance tests plus stress tests with `-XX:+StressLCM
-XX:+StressGCM` to shake loose reorderings the JIT normally does not perform; (3) Error Prone's
`@GuardedBy` at compile time, which catches the large class of races that are simply "someone
forgot the lock". A runtime detector does exist — the OpenJDK ThreadSanitizer integration
(JDK-8208520) instruments both Java and JNI accesses — but it needs a specially built
TSan-enabled JVM and carries Valgrind-class overhead, so it is a debugging build, not
something you run in production.

**Q12. Explain the `ThreadLocal` memory model and the leak risk in thread-pool applications.**
`ThreadLocal` values are stored in a `ThreadLocalMap` held by the `Thread` object itself
(not by the `ThreadLocal` instance). This means the value persists as long as the thread
exists — and thread-pool threads live forever. A `ThreadLocal` value set during one request
is still present when the same thread handles the next request. This causes three problems:
(1) Stale security context (e.g., tenant ID, user JWT) leaking across requests — a critical
security vulnerability. (2) Class loader leaks in application servers: if the `ThreadLocal`
holds a reference to a class loaded by the app's ClassLoader, the ClassLoader cannot be GC'd
on undeploy. (3) Memory leaks: `ThreadLocalMap` uses `WeakReference` keys for the
`ThreadLocal` object, but the value is a strong reference — so if the `ThreadLocal` key is
GC'd, the value becomes unreachable via the key but is still strongly referenced by the map.
Fix: always call `ThreadLocal.remove()` in a `finally` block or in a filter/interceptor.

**Q13. What is the `StampedLock` and how does its optimistic read mode work?**
`StampedLock` (Java 8) is a lock with three modes: write (exclusive), read (shared), and
optimistic read (non-blocking read). Optimistic read acquires no actual lock — it just records
a stamp (the current version). After reading shared data, you call `validate(stamp)`: if the
stamp is still valid (no write occurred), the reads are consistent and no lock was needed. If
the stamp is invalid, you must re-read under a real read lock. This provides near-zero overhead
for read-heavy workloads where writes are rare. `StampedLock` is not reentrant — a thread
holding a write lock that tries to acquire any lock on the same `StampedLock` deadlocks.
Use it for frequently-read, rarely-written data structures (routing tables, config maps) where
`ReadWriteLock` read-lock overhead is visible in profiling.

**Q14. How does `compareAndSet` on `AtomicReference` establish happens-before?**
`compareAndSet` is a volatile read-modify-write operation: it performs a volatile read of the
current value, then atomically replaces it with the new value if the current matches expected.
The JMM specifies that a successful CAS establishes happens-before in the same way as a
volatile write: all actions in the CAS-winning thread that precede the CAS happen-before all
actions in any thread that subsequently reads the modified reference (via `get()`, `CAS`, or
`getAndSet()`). This is the basis for all lock-free data structures: the CAS on the head
pointer of a linked queue both atomically updates the pointer and publishes all prior writes
(to `next`, `value`, etc.) to the next thread that reads the head.

**Q15. Describe the Dekker-like pattern, and say which memory mode makes it break.**
Thread 1 writes `flag1 = true` then reads `flag2`; Thread 2 writes `flag2 = true` then reads
`flag1`. The question is whether both can read `false` and both enter the critical section.
With `volatile` fields the answer is no, and this is the key thing to get right about Java:
volatile accesses are *synchronization actions* and the JMM places all of them in a single
total synchronization order (JLS §17.4.4). A program whose shared accesses are all volatile
is data-race-free, so it gets sequential consistency, and under SC "both read false" is not a
legal execution. This guarantee is exactly why a volatile store is expensive — the compiler
must emit a StoreLoad fence (`mfence` or a `lock`-prefixed op on x86) after it, precisely to
stop the store from being reordered past the following load. Where the pattern genuinely
breaks is with weaker modes: swap the fields for `VarHandle` `setRelease`/`getAcquire` and
both threads *can* read `false`, because acquire/release orders each thread's own accesses
but imposes no global order across the two independent variables. Same for plain fields.
The lesson is not "two volatiles are not enough" — they are — but "acquire/release is not
volatile", and reaching for the cheaper mode silently deletes the property Dekker depends on.

**Q16. Which `VarHandle` access mode is the weakest one that still makes Dekker's idiom correct, and why is acquire/release not enough?**
`getVolatile`/`setVolatile` — sequential consistency — is the weakest mode that works, and the
plain `volatile` keyword buys you the same thing. Dekker's idiom has each thread store its own
flag and then load the other thread's, so making "both read false" illegal requires ordering a
store ahead of a *later load of a different variable*: a StoreLoad barrier. Release/acquire
deliberately does not provide one — a release write only orders the accesses that precede it,
and an acquire read only orders the accesses that follow it, so nothing forbids each thread's
store from sliding past its own load. Doug Lea's JMM9 cookbook states the outcome for exactly
this program: under Volatile mode at least one read must be true, while "under some of the
executions allowed in RA mode, both may be 0". Two practical consequences follow. First, this
is not a compiler-only artefact — StoreLoad is precisely the reordering x86's TSO still
permits, so the release store can sit in the store buffer while the acquire load completes and
the failure is reachable on real hardware; it is simply rare enough that a hand-written loop
will not find it and `jcstress` will. Second, if you want to keep the cheaper modes the fix is
explicit rather than implicit: a release write, `VarHandle.fullFence()`, then an acquire read,
which is what the cookbook prescribes. The general rule is that acquire/release is the right
default for producer-consumer publication — one thread writes a variable, another reads that
same variable — and the wrong default for mutual exclusion, where two threads race on two
different variables.

---

## 13. Best Practices

- **Immutable by default** — prefer `final` fields and immutable objects; they require no
  synchronisation. `record` types in Java 16+ are immutable by construction.
- **Minimal locking scope** — hold a `synchronized` block only for the operations that
  actually require mutual exclusion; don't compute under a lock.
- **Use `java.util.concurrent` over rolling your own** — `ConcurrentHashMap`,
  `CopyOnWriteArrayList`, `BlockingQueue`, `CompletableFuture` have been battle-tested.
- **Use `volatile` for single-field flags** — clearly signals intent; avoids `synchronized`
  overhead for simple state changes.
- **Use `LongAdder` for metrics, `AtomicLong` for CAS sequences** — match primitive to usage
  pattern (accumulate vs check-then-act).
- **Always call `ThreadLocal.remove()`** in a try-finally or a Servlet filter.
- **Annotate shared fields with `@GuardedBy`** — documents the locking discipline; Error Prone
  can enforce it at compile time.
- **Never publish `this` from a constructor** — store in a field only after construction completes.
- **Use `jcstress` for custom concurrent data structures** — unit tests with sequential
  semantics cannot expose JMM visibility bugs.

---

## 14. Case Study

### Visibility bug in the event bus — design_event_bus.md

Reference case study: [../design_event_bus.md](../design_event_bus.md)

The `EventBus` uses a `Map<Class<?>, List<Object>>` of listeners. A simplified broken version:

**Broken:**
```java
public class EventBus_Broken {
    // No visibility guarantee: listeners added in main thread
    // may not be seen by the dispatch thread
    private final Map<Class<?>, List<Object>> listeners = new HashMap<>();

    public void register(Object listener) {
        // HashMap is not thread-safe; addAll may corrupt list internals under concurrency
        Class<?> eventType = getEventType(listener);
        listeners.computeIfAbsent(eventType, k -> new ArrayList<>()).add(listener);
    }

    public void dispatch(Object event) {
        List<Object> subs = listeners.get(event.getClass());
        if (subs != null) subs.forEach(l -> invoke(l, event));
    }
}
```

**Issues:**
1. `HashMap.computeIfAbsent()` is not thread-safe: concurrent registrations corrupt the map.
2. `ArrayList` is not thread-safe: concurrent `add()` calls may lose entries.
3. Even if registration is single-threaded before dispatch starts, without a HB edge the
   dispatch thread may see a stale empty `listeners` map.

**Fixed:**
```java
public class EventBus_Fixed {
    private final ConcurrentHashMap<Class<?>, CopyOnWriteArrayList<Object>> listeners
        = new ConcurrentHashMap<>();

    public void register(Object listener) {
        Class<?> eventType = getEventType(listener);
        // computeIfAbsent is atomic in ConcurrentHashMap
        listeners.computeIfAbsent(eventType, k -> new CopyOnWriteArrayList<>()).add(listener);
        // CopyOnWriteArrayList.add() does a volatile write of the backing array —
        // dispatch() is guaranteed to see the new listener
    }

    public void dispatch(Object event) {
        CopyOnWriteArrayList<Object> subs = listeners.get(event.getClass());
        if (subs != null) subs.forEach(l -> invoke(l, event));
        // CopyOnWriteArrayList.get() is a volatile read — sees the most recently published list
    }
}
```

This uses `ConcurrentHashMap` for atomic bucket-level CAS and `CopyOnWriteArrayList` for
lock-free reads during dispatch (typically 1000:1 read:write ratio in an event bus). The
volatile array reference in `CopyOnWriteArrayList` provides the happens-before chain between
`register()` and `dispatch()`.

See also: [benchmarking_with_jmh.md](./benchmarking_with_jmh.md) for how to measure the
concurrency scaling of the fixed `EventBus` dispatch path.
