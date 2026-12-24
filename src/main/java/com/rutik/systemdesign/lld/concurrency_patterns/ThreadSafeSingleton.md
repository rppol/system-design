# Thread-Safe Singleton Pattern
## Table of Contents
1. [What is Singleton?](#what-is-singleton)
2. [Why Thread Safety Matters](#why-thread-safety-matters)
3. [Comparison of All 5 Approaches](#comparison-of-all-5-approaches)
4. [Approach Deep-Dives](#approach-deep-dives)
   - [Eager Initialization](#1-eager-initialization)
   - [Synchronized Method](#2-synchronized-method)
   - [Double-Checked Locking](#3-double-checked-locking-dcl)
   - [Bill Pugh Holder Idiom](#4-bill-pugh-holder-idiom)
   - [Enum Singleton](#5-enum-singleton)
5. [Why DCL Needs volatile](#why-dcl-needs-volatile)
6. [Why Holder Idiom Works](#why-holder-idiom-works)
7. [When to Use Enum Singleton](#when-to-use-enum-singleton)
8. [Common Mistakes](#common-mistakes)
9. [Testing Thread-Safe Singletons](#testing-thread-safe-singletons)
10. [Spring's Alternative](#springs-alternative)
11. [Interview Questions](#interview-questions)

**Full runnable implementation:** [`ThreadSafeSingleton.java`](ThreadSafeSingleton.java) — 449 lines, one file, `main()` at the bottom. It demonstrates all five idioms side by side — eager, `synchronized` accessor, double-checked with `volatile`, holder class, and enum — with a `main()` that races threads at each so the difference is observable, not just argued.

---

## Intuition

> **One-line analogy**: Thread-Safe Singleton is like ensuring only one president is inaugurated even if two election processes run simultaneously — you need coordination mechanisms to prevent two simultaneous "winners."

**Mental model**: In single-threaded code, lazy Singleton is simple: check if instance is null, create if so, return it. With multiple threads, two threads can simultaneously pass the null check, both create instances, and return different objects — breaking the guarantee. The solutions range from eager initialization (create instance at class loading, before threads start) to double-checked locking with volatile (minimize synchronization overhead).

**Why it matters**: Thread safety is invisible until it causes a production bug — often intermittent, hard to reproduce. Understanding the five thread-safe Singleton implementations (eager, synchronized method, DCL + volatile, Bill Pugh holder, enum) is a core Java concurrency interview topic.

**Key insight**: The enum Singleton is the default (Effective Java Item 3): the JVM makes it thread-safe, serialization-safe and reflection-safe. When the class cannot be an enum, the Bill Pugh Holder Idiom gives lazy initialization through a nested class, with no synchronization overhead, because the JVM's class-loading lock makes it thread-safe.

---

## What is Singleton?

The Singleton pattern ensures a class has **exactly one instance** throughout the application's lifetime and provides a **global access point** to it.

**Real-world use cases:**
- Database connection pools
- Logger instances
- Configuration managers
- Thread pools
- Cache managers
- Service registries

---

## Why Thread Safety Matters

In a single-threaded application, a naive lazy singleton works fine:

```java
// BROKEN in multi-threaded environments
class NaiveSingleton {
    private static NaiveSingleton instance;
    public static NaiveSingleton getInstance() {
        if (instance == null) {          // Thread A checks: null
            instance = new NaiveSingleton(); // Thread B also checks: null, both create!
        }
        return instance;
    }
}
```

**The race condition:**

```mermaid
sequenceDiagram
    participant A as Thread A
    participant S as instance (static field)
    participant B as Thread B
    A->>S: read instance
    Note right of A: sees null, check passes
    B->>S: read instance
    Note right of B: sees null too (A hasn't written yet)
    A->>S: write new Singleton()
    Note over S: now holds instance #35;1
    B->>S: write new Singleton()
    Note over S: overwritten with instance #35;2
    S-->>A: return instance #35;1
    S-->>B: return instance #35;2
```

Both threads get different instances. All state managed by the "singleton" is now split across two objects. This leads to subtle, hard-to-reproduce bugs in production.

---

## Comparison of All 5 Approaches

| Approach               | Thread-Safe | Lazy Init | Performance | Serialization-Safe | Reflection-Safe | Complexity |
|------------------------|:-----------:|:---------:|:-----------:|:------------------:|:---------------:|:----------:|
| Eager Initialization   | YES         | NO        | Fast        | NO (needs readResolve) | NO          | Low        |
| Synchronized Method    | YES         | YES       | Slow        | NO                 | NO              | Low        |
| Double-Checked Locking | YES*        | YES       | Fast        | NO                 | NO              | Medium     |
| Bill Pugh Holder       | YES         | YES       | Fast        | NO                 | NO              | Medium     |
| Enum Singleton         | YES         | On first use** | Fast        | YES (built-in)     | YES (built-in)  | Low        |

\* Only with `volatile` keyword — without it, DCL is broken.
\*\* Enum constants are created when the enum class is initialized, and the JVM initializes a class on first use (JLS 12.4.1), so `INSTANCE` is built on the first access to the enum, not at JVM start. It is less lazy than Holder only when other static members of the enum are touched first.

**Default: Enum Singleton** (Effective Java Item 3). It is thread-safe, serialization-safe and reflection-safe with no extra code, and an enum can implement any number of interfaces.
**Use the Holder idiom when the class cannot be an enum:** it must extend another class or take constructor arguments. Add `readResolve()` and a constructor guard if it is `Serializable` or exposed to reflection.

`LazyConstant` (preview, JEP 531 in JDK 27, earlier `StableValue` in JDK 25) is a JDK API for the same lazy, once-only init: it works for instance fields as well as static ones, needs no holder class per field, and is constant-folded in a `static final` field, which DCL's `volatile` field never is. It needs `--enable-preview`; see [Singleton](../creational/singleton/singleton.md) for the comparison table.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["Need a thread-safe singleton"]) --> Q1{"Must extend a class or<br/>take constructor arguments?"}
    Q1 -->|no| EnumS["Enum Singleton<br/>(default)"]
    Q1 -->|yes| Q2{"Need lazy<br/>initialization?"}
    Q2 -->|no| Eager["Eager Initialization"]
    Q2 -->|yes| Holder["Bill Pugh Holder Idiom"]
    Eager --> Q3{"Serializable or exposed<br/>to reflection?"}
    Holder --> Q3
    Q3 -->|yes| Guard["Add readResolve +<br/>constructor guard"]

    class Start io
    class Q1,Q2,Q3 mathOp
    class Eager base
    class Holder,Guard train
    class EnumS frozen
```

A decision guide built from the table above: start from the enum, and move to the Holder idiom (lazy) or eager initialization only when the class must extend another class or take constructor arguments. Those two then need `readResolve()` and a constructor guard if serialization or reflection can reach them. The synchronized method is correct but takes a lock on every call, so it is not on the chart.

---

## Approach Deep-Dives

### 1. Eager Initialization

```java
class EagerSingleton {
    private static final EagerSingleton INSTANCE = new EagerSingleton();
    private EagerSingleton() {}
    public static EagerSingleton getInstance() { return INSTANCE; }
}
```

**How it works:** JVM initializes the static field when the class is initialized, on its first active use. Class initialization is thread-safe (per JLS §12.4.2), so INSTANCE is created exactly once, before any thread can call getInstance().

**When to use:** When the singleton is always needed and cheap to create.

---

### 2. Synchronized Method

```java
class SynchronizedSingleton {
    private static SynchronizedSingleton instance;
    public static synchronized SynchronizedSingleton getInstance() {
        if (instance == null) instance = new SynchronizedSingleton();
        return instance;
    }
}
```

**Problem:** The lock is acquired on every call. After startup, `getInstance()` might be called millions of times per second. Each call pays for the lock: a few tens of nanoseconds uncontended, and far more once threads contend and park. That cost is unnecessary after the first call.

**When to use:** Almost never. Use only when simplicity is paramount and getInstance() is rarely called.

---

### 3. Double-Checked Locking (DCL)

```java
class DoubleCheckedSingleton {
    private static volatile DoubleCheckedSingleton instance;  // volatile is REQUIRED
    public static DoubleCheckedSingleton getInstance() {
        if (instance == null) {                     // First check (no lock)
            synchronized (DoubleCheckedSingleton.class) {
                if (instance == null) {             // Second check (with lock)
                    instance = new DoubleCheckedSingleton();
                }
            }
        }
        return instance;
    }
}
```

See [Why DCL Needs volatile](#why-dcl-needs-volatile) for the deep explanation.

---

### 4. Bill Pugh Holder Idiom

```java
class HolderSingleton {
    private HolderSingleton() {}
    private static class SingletonHolder {
        private static final HolderSingleton INSTANCE = new HolderSingleton();
    }
    public static HolderSingleton getInstance() {
        return SingletonHolder.INSTANCE;
    }
}
```

See [Why Holder Idiom Works](#why-holder-idiom-works) for the deep explanation.

---

### 5. Enum Singleton

```java
enum EnumSingleton {
    INSTANCE;
    public void doSomething() { ... }
}
// Usage: EnumSingleton.INSTANCE.doSomething();
```

See [When to Use Enum Singleton](#when-to-use-enum-singleton) for details.

---

## Why DCL Needs volatile

This is one of the most important Java memory model subtleties. Without `volatile`, DCL has a subtle, platform-dependent bug.

### Object Construction is Not Atomic

The line `instance = new DoubleCheckedSingleton()` compiles to roughly:

```
1. memory = allocate(sizeof(DoubleCheckedSingleton))   // Allocate raw memory
2. DoubleCheckedSingleton.<init>(memory)               // Run constructor (initialize fields)
3. instance = memory                                   // Assign reference to static field
```

### The Reordering Problem

The JVM and CPU are allowed to reorder steps 2 and 3 (as long as the result is equivalent within a single thread). So the actual execution might be:

```
1. memory = allocate(sizeof(DoubleCheckedSingleton))   // Allocate memory
3. instance = memory                                   // Assign (BEFORE constructor runs!)
2. DoubleCheckedSingleton.<init>(memory)               // Constructor runs
```

### The Race Condition

```mermaid
sequenceDiagram
    participant A as Thread A (creating)
    participant S as instance (static field)
    participant B as Thread B (reading)
    A->>S: memory = allocate(...)
    A->>S: instance = memory (write reordered before init!)
    B->>S: check instance == null
    Note right of B: sees non-null, check fails
    S-->>B: return instance
    Note right of B: partially constructed object!
    A->>A: run constructor, initialize fields
    Note right of A: too late -- B already returned the object
```

Thread B gets a reference to an object whose constructor hasn't finished yet. Its fields may contain default values (0, null, false). This causes `NullPointerException` or `ClassCastException` downstream — bugs that appear randomly under load.

<!-- clip address-given-out-before-the-house-is-built -->

### How volatile Fixes It

`volatile` provides the **happens-before** guarantee via the Java Memory Model (JMM):

- **Volatile write**: All writes performed before a volatile write are visible to any thread that subsequently reads the volatile variable.
- **Volatile read**: After reading a volatile variable, the reading thread sees all writes that happened before the volatile write.

This means: the constructor completing (step 2) happens-before the volatile write (step 3), which happens-before Thread B's volatile read. Thread B is guaranteed to see a fully constructed object.

Additionally, `volatile` **prevents the compiler from reordering** steps 2 and 3, eliminating the problem entirely.

### Memory Visibility Without volatile

Even if reordering didn't happen, without `volatile`, Thread B might read a stale value of `instance`: the JIT may keep it in a register or hoist the read out of a loop, so the thread never re-reads the field. `volatile` forbids that, so every read sees the latest write to the field.

---

## Why Holder Idiom Works

The Holder idiom relies on a fundamental JVM guarantee from the Java Language Specification (JLS §12.4.1):

> "A class or interface T will be initialized immediately before the first occurrence of any one of the following: T is a class and an instance of T is created. A `static` method declared by T is invoked. A `static` field declared by T is assigned. A `static` field declared by T is used and the field is not a constant variable."

`SingletonHolder` declares no static method and nobody creates an instance of it, so the only trigger is the read of `SingletonHolder.INSTANCE` inside `getInstance()`. Loading or initializing the outer class does not initialize the holder.

More specifically, JLS §12.4.2 specifies that class initialization is synchronized using a **per-class initialization lock (LC)**. Only one thread can run the initialization procedure at a time. Other threads wait until initialization completes.

### Step-by-Step for Holder Idiom

1. Thread A calls `HolderSingleton.getInstance()`.
2. JVM detects `SingletonHolder` has not been initialized. Acquires `LC` for `SingletonHolder`.
3. Thread A runs `SingletonHolder`'s static initializer: `INSTANCE = new HolderSingleton()`.
4. Thread B calls `getInstance()` concurrently. JVM sees `SingletonHolder` is being initialized. Thread B **blocks** on `LC`.
5. Thread A finishes initialization. Releases `LC`. `INSTANCE` is fully constructed and `final`.
6. Thread B acquires `LC`, sees initialization is done, proceeds. Returns the same `INSTANCE`.

```mermaid
sequenceDiagram
    participant A as Thread A
    participant JVM as JVM class-init lock (LC)
    participant B as Thread B
    A->>JVM: getInstance() touches SingletonHolder
    JVM-->>A: not yet initialized, LC granted
    A->>A: run static initializer
    Note right of A: INSTANCE = new HolderSingleton()
    B->>JVM: getInstance() touches SingletonHolder (concurrently)
    JVM-->>B: initialization in progress, block on LC
    A->>JVM: static initializer finished, release LC
    Note over JVM: INSTANCE is final and fully constructed
    JVM-->>B: LC granted, init already done
    B-->>B: return the same INSTANCE
```

The six steps above as a timeline: Thread B's `getInstance()` call blocks on the JVM's per-class init lock (`LC`) until Thread A's static initializer finishes, so it can never observe a half-built `INSTANCE`.

### Why `final` Matters

`INSTANCE` is declared `final`. The JMM guarantees that **a final field is visible to all threads once the constructor completes**, without any synchronization. Combined with the class initialization guarantee, every thread will always see the fully constructed `INSTANCE`.

### After Initialization

Once `SingletonHolder` is initialized, `getInstance()` becomes a simple read of a final static field — faster than any locking or volatile read.

---

## When to Use Enum Singleton

### Serialization Attack Prevention

A regular singleton can be broken by serialization/deserialization:

```java
// Attack on a regular singleton
ObjectOutputStream oos = new ObjectOutputStream(new FileOutputStream("singleton.ser"));
oos.writeObject(NormalSingleton.getInstance());
ObjectInputStream ois = new ObjectInputStream(new FileInputStream("singleton.ser"));
NormalSingleton deserialized = (NormalSingleton) ois.readObject();

// deserialized != NormalSingleton.getInstance() — TWO INSTANCES!
```

Fix for regular singletons: implement `readResolve()`:
```java
protected Object readResolve() { return getInstance(); }
```

**Enum doesn't need this fix** — the JVM's serialization mechanism automatically handles enum constants. Only the name is serialized; on deserialization, `Enum.valueOf()` is used to retrieve the existing constant.

### Reflection Attack Prevention

```java
// Attack on a regular singleton
Constructor<NormalSingleton> c = NormalSingleton.class.getDeclaredConstructor();
c.setAccessible(true);
NormalSingleton second = c.newInstance(); // Creates a second instance!
```

For enums, `Constructor.newInstance()` throws `IllegalArgumentException` for enum types. The reflection library itself refuses the call.

### When NOT to use Enum

- When the instance must be built from runtime arguments or replaced in tests: the JVM creates enum constants with fixed arguments, and mocking frameworks cannot subclass an enum.
- When the class needs to extend another class (enums implicitly extend `java.lang.Enum`).

Implementing several interfaces is not a reason to avoid an enum: an enum can implement any number of interfaces.

---

## Common Mistakes

### Mistake 1: Missing volatile in DCL

```java
// BROKEN - looks correct but has subtle bug on multi-core systems
private static DoubleCheckedSingleton instance; // Missing volatile!
```

This compiles and often works in testing (single-core machines, lucky scheduling) but fails randomly in production under high load.

### Mistake 2: Using String Interning as a Lock

```java
// DANGEROUS - do not do this
synchronized ("SINGLETON_LOCK") { ... }
```

String literals are interned (shared across the JVM), so any class using the same string literal will share the lock. This causes unintended coupling and potential deadlocks.

### Mistake 3: Ignoring Serialization

Implementing `Serializable` on a regular singleton without `readResolve()` silently creates multiple instances when the singleton is persisted and restored (e.g., in distributed caches or RMI).

### Mistake 4: Making Singleton a Superclass

Subclassing a singleton defeats the entire pattern. The subclass constructor calls `super()`, creating an instance of the parent, potentially creating multiple "singletons."

### Mistake 5: Using Class-Level Lock When Instance-Level Lock Suffices

```java
// Heavy-handed: locks the class even for unrelated operations
public static synchronized void doSomething() { ... }

// Better: use instance-level or field-level locks if the singleton
// has independent components
```

---

## Testing Thread-Safe Singletons

Testing that a singleton is truly thread-safe requires simulating concurrent access:

```java
@Test
public void testSingletonUnderConcurrency() throws InterruptedException {
    int threadCount = 100;
    Set<Integer> instanceHashCodes = Collections.synchronizedSet(new HashSet<>());
    CountDownLatch startLatch = new CountDownLatch(1);
    CountDownLatch endLatch = new CountDownLatch(threadCount);

    for (int i = 0; i < threadCount; i++) {
        new Thread(() -> {
            try {
                startLatch.await(); // Maximize contention by starting all at once
                instanceHashCodes.add(System.identityHashCode(MySingleton.getInstance()));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                endLatch.countDown();
            }
        }).start();
    }

    startLatch.countDown(); // Release all threads simultaneously
    endLatch.await(5, TimeUnit.SECONDS);

    assertEquals(1, instanceHashCodes.size(), "Only one instance should exist");
}
```

**Key testing tips:**
- Use `CountDownLatch` to maximize contention (all threads start simultaneously).
- Use `System.identityHashCode()` to distinguish instances (not `equals()` or `hashCode()` which may be overridden).
- Run the test multiple times — race conditions are not always reproducible.
- Use tools like `jcstress` (Java Concurrency Stress Tests) for thorough memory model testing.

---

## Spring's Alternative

In Spring applications, the framework manages bean lifecycle and eliminates the need for manual singleton patterns.

### Spring's `@Scope("singleton")` (Default)

```java
@Component  // or @Service, @Repository, etc.
// @Scope("singleton") is implicit — Spring creates one instance per ApplicationContext
public class MyService {
    // No getInstance() needed — Spring injects the same instance everywhere
}

// Usage:
@Autowired MyService myService; // Always the same instance within the ApplicationContext
```

**Spring singleton vs. classic Singleton pattern:**
- Spring's singleton scope means one instance per **ApplicationContext**, not per JVM. In tests, the TestContext framework caches a context and reuses it across test classes with the same configuration; a test class with a different configuration gets a new context and new singletons.
- Classic Singleton pattern means one instance per **JVM ClassLoader**.

### When to Use Classic Singleton in a Spring App

Generally, you should not. Let Spring manage all beans as singletons. However, classic singletons (especially Enum singletons) are appropriate for:
- Utility classes that are not Spring-managed (e.g., in library code).
- Enums serving as strategy/strategy registries.
- Static contexts where DI is not available.

---

## Cross-Perspective: HLD Connections

**HLD View — Where Thread-Safe Singleton Appears in Distributed Systems**

- **Connection pool managers** — A HikariCP `HikariDataSource` is usually created once per JVM: as a Spring singleton bean, or in plain Java behind a holder-idiom field. The Bill Pugh Holder idiom ensures that under concurrent startup (multiple threads calling `getPool()` simultaneously), only one pool is created.
- **Distributed configuration clients** — Config clients (Consul client, etcd client, Spring Cloud Config client) are Singletons: one instance holds the live config snapshot and propagates changes to all in-process subscribers. Thread safety is critical because config can be updated concurrently with reads.
- **API gateway rate-limiter registry** — A `RateLimiterRegistry` Singleton manages per-client token buckets. Thread safety is required as hundreds of threads check and decrement counters simultaneously.
- **Scaling caveat** — At system scale, a Singleton guarantees one instance per JVM process. With 20 replicas, you have 20 singletons. State that must be globally unique requires a distributed coordination layer (Redis, etcd), not a local Singleton.

---

## Interview Questions

**Q: Why is DCL broken without volatile?**
**Short:** Without volatile, the JVM can reorder construction so another thread sees a partially built Singleton reference.

Without `volatile`, the JVM can reorder object construction steps so the reference is published before the constructor runs. Another thread reading the non-null reference gets a partially constructed object.

**Q: What makes the Holder idiom better than DCL?**
**Short:** Holder relies on the JVM's inherently synchronized class loading, achieving thread safety with zero runtime overhead.

Holder relies on JVM class loading (which is inherently synchronized) rather than explicit `synchronized` blocks or `volatile`. It achieves the same thread safety with no runtime overhead and is harder to implement incorrectly.

**Q: How does Enum prevent serialization attacks?**
**Short:** Enum deserialization uses Enum.valueOf instead of the constructor, always returning the existing singleton constant.

Java's serialization mechanism uses `Enum.valueOf(enumClass, name)` to deserialize enum constants instead of calling the constructor. This ensures the existing constant is returned, never creating a new instance.

**Q: Can you break an Enum singleton via reflection?**
**Short:** No, Constructor.newInstance() explicitly checks for enum classes and throws IllegalArgumentException.

No. `Constructor.newInstance()` explicitly checks if the class is an enum and throws `IllegalArgumentException`. This is enforced in `java.lang.reflect.Constructor` itself, not in user code.

**Q: What is the happens-before guarantee provided by volatile?**
**Short:** A volatile write happens-before all later reads of it, making everything written before it visible to those readers.

A write to a volatile variable happens-before all subsequent reads of that variable. All actions before a volatile write are visible to all threads after they read the volatile variable. This establishes a memory barrier that prevents both reordering and stale reads.

**Q: How would you implement a singleton that supports lazy initialization AND is safe under serialization AND reflection?**
**Short:** An Enum singleton natively satisfies lazy initialization, serialization safety, and reflection safety all at once.

Use an Enum singleton. It satisfies all three requirements natively. Alternatively, use the Holder idiom with `readResolve()` for serialization safety (but reflection safety requires additional checks in the constructor: `throw new IllegalStateException("Already instantiated")`).

---

**Q: Why is the Synchronized Method singleton correct but a poor production choice?**
**Short:** It takes the lock on every call, a few tens of nanoseconds uncontended and far more under contention, though only the first call needs synchronization.

Every call to `getInstance()` acquires the method-level lock, including the millions of calls after the instance already exists and no synchronization is needed at all. Each acquisition costs a few tens of nanoseconds uncontended and much more once threads contend and park, which adds up under high call volume even though the actual work being protected — the null check and the one-time construction — happens exactly once. It is correct, but Double-Checked Locking, the Holder idiom, or Enum all achieve the same safety with far less overhead on the hot path.

---

**Q: Why is class loading in Eager Initialization considered thread-safe without any explicit lock?**
**Short:** Per JLS 12.4.2, class initialization, including static field initializers, is synchronized by the JVM through a per-class lock.

The JVM initializes a class's static fields when the class is first initialized, on its first active use, and JLS 12.4.2 guarantees that class initialization itself is thread-safe — the JVM uses a per-class initialization lock so only one thread can run a class's static initializers, and every other thread requesting that class blocks until initialization completes. This means `private static final EagerSingleton INSTANCE = new EagerSingleton();` is created exactly once, before any thread can observe a partially-constructed instance, with zero explicit synchronization code required. It's the same underlying JVM guarantee that makes the Holder idiom work for lazy initialization.

---

**Q: What does readResolve() do for a Serializable singleton, and why doesn't Enum need it?**
**Short:** readResolve() returns the existing instance instead of a deserialized copy; Enum deserialization never creates a new instance.

A regular `Serializable` singleton, deserialized via `ObjectInputStream.readObject()`, produces a brand-new object by default — a second instance distinct from the one returned by `getInstance()`. Implementing `protected Object readResolve() { return getInstance(); }` intercepts that process and substitutes the existing singleton, discarding the newly deserialized copy. Enum constants never need this fix because Java's serialization mechanism for enums uses `Enum.valueOf(enumClass, name)` on deserialization instead of calling a constructor, which always resolves back to the one existing constant by name.

---

**Q: When should you NOT use Enum Singleton?**
**Short:** When the class must extend another class, needs runtime constructor arguments, or must be mocked or replaced in tests.

Enum is unsuitable when the singleton needs constructor arguments known only at runtime, since the JVM creates enum constants with fixed arguments, or when tests must mock or replace it, since mocking frameworks cannot subclass an enum. Laziness alone is not a reason: an enum constant is created when the enum class is initialized, which happens on first use, not at JVM start. It's also unsuitable when the class needs to extend another class, because Java enums implicitly extend `java.lang.Enum` and cannot extend anything else. A third case is when the singleton needs to implement several interfaces and the enum syntax would obscure that intent — the Holder idiom is the more readable choice there.

---

**Q: Why is `synchronized("SINGLETON_LOCK")` on a string literal a dangerous mistake?**
**Short:** String literals are interned JVM-wide, so any other class synchronizing on the same literal shares the same lock.

String literals in Java are interned — the JVM guarantees that identical literal text refers to the exact same `String` object across the entire application, in any class. So `synchronized("SINGLETON_LOCK")` in one class acquires the identical lock object as any other class in the codebase that happens to synchronize on the same literal string, creating an unintended coupling between completely unrelated pieces of code. This can silently serialize operations that have nothing to do with each other, or in the worst case, contribute to a deadlock between two classes that never intended to share any lock at all. Always synchronize on a private, dedicated object instead of a string literal.

---

**Q: Why does subclassing a Singleton defeat the entire pattern?**
**Short:** The subclass constructor calls super(), which can construct another instance of the parent, breaking the one-instance guarantee.

Subclassing a singleton class means the subclass's constructor implicitly or explicitly calls `super()`, which runs the parent's constructor and produces another instance of the singleton's state — directly contradicting the "exactly one instance" guarantee the pattern exists to provide. Even if the subclass itself is only ever instantiated once, the pattern has already been broken in spirit: there are now two distinct construction paths into what was supposed to be a single, globally-controlled object. This is why singleton classes should be declared `final`, preventing subclassing entirely rather than relying on convention to avoid it.

---

**Q: How do you correctly test that a singleton is truly thread-safe under real contention?**
**Short:** Release all threads simultaneously with a CountDownLatch and compare System.identityHashCode() values.

Spin up many threads (100 is a reasonable count), each waiting on a shared `CountDownLatch` before calling `getInstance()`, then release the latch once to make every thread attempt the call at essentially the same instant — this maximizes contention rather than letting threads trickle in one at a time. Collect `System.identityHashCode()` of the returned instance from each thread into a thread-safe `Set`, since `identityHashCode()` distinguishes actual object identity even if `equals()`/`hashCode()` are overridden. A truly thread-safe singleton produces a set of size exactly one; run the test multiple times, since race conditions are not always reproducible on a single run.

---

**Q: How does Spring's "singleton" scope differ from the classic Singleton pattern?**
**Short:** Spring's singleton scope means one instance per ApplicationContext, while the classic pattern means one instance per JVM class loader.

Spring's default `@Scope("singleton")` guarantees exactly one bean instance per `ApplicationContext`, not per JVM — test classes with different configurations get separate contexts and therefore separate "singleton" instances (the TestContext framework caches and reuses a context across classes that share one configuration), and an application that creates multiple contexts (unusual, but possible) gets multiple instances of the same "singleton" bean. The classic Singleton pattern, by contrast, guarantees one instance per JVM class loader regardless of any framework context. In ordinary Spring applications this distinction rarely matters, but it explains why a Spring "singleton" bean is not the same guarantee as a classic `getInstance()` singleton.

---

**Q: At system scale, why doesn't a classic Singleton guarantee global uniqueness across a fleet of service replicas?**
**Short:** A Singleton only guarantees one instance per JVM process, so 20 replicas produce 20 separate singletons.

A Singleton's guarantee is scoped to a single JVM process — with 20 horizontally-scaled service replicas, each running its own JVM, you have 20 independent singleton instances, not one shared instance across the fleet. State that genuinely must be globally unique — a distributed lock, a global counter, a single source of truth for configuration — requires a distributed coordination layer like Redis or etcd, because no in-process pattern can enforce uniqueness across process boundaries. This is the scaling caveat every connection-pool-manager or rate-limiter-registry Singleton example in this module implicitly assumes: correct within one JVM, and only within one JVM.
