# Iterator Pattern
## 1. Pattern Name & Category

**Pattern:** Iterator
**Category:** Behavioral (Gang of Four)
**Also Known As:** Cursor

---

## 2. Intent

Provide a way to sequentially access elements of an aggregate object without exposing its underlying representation.

---

## Intuition

> **One-line analogy**: Iterator is like a conveyor belt at a factory — items come out one at a time in order; you don't need to know the factory's internal layout to get the next item.

**Mental model**: Different collections (arrays, linked lists, trees, hash maps) store data differently internally. Without Iterator, client code must know the internal structure to traverse — tightly coupling client to implementation. Iterator provides a uniform `hasNext()` / `next()` interface regardless of the underlying structure. Swap an ArrayList for a LinkedList and the traversal code doesn't change.

**Why it matters**: Iterator is built into most programming languages (Java's Iterable/Iterator, Python's `__iter__`/`__next__`, C++ iterators). Every for-each loop uses Iterator under the hood. It's one of the most fundamental patterns because iteration is ubiquitous — understanding it explains how language constructs work internally.

**Key insight**: External iterators (client controls iteration via next()) are flexible; internal iterators (collection controls iteration, you pass a function) are simpler. Java streams and Python generators extend the Iterator concept with lazy evaluation — elements are computed on demand, not pre-loaded.

---

## 3. Problem Statement

### The Problem
Collections (lists, trees, graphs, sets) have different internal structures, but clients often need to traverse them in a uniform way. If traversal logic is embedded in the collection class, it bloats the class with multiple traversal algorithms (forward, backward, depth-first, breadth-first). If clients traverse directly (via index, pointer, or knowledge of internal structure), they are tightly coupled to the collection's implementation.

The problem compounds when you need to support multiple simultaneous traversals of the same collection, or when the traversal algorithm must vary independently from the collection.

### Scenario: File System Navigator
A file system tool must traverse directories in multiple ways:
- List files alphabetically
- List files by modification date
- Traverse recursively depth-first
- Traverse recursively breadth-first

If the traversal logic lives in the `Directory` class, it becomes a god class with multiple traversal methods. If UI code manipulates the directory tree directly (using `children[i]`), the UI is coupled to the tree structure. Any change to the internal representation breaks the UI.

### Scenario: Social Network Feed
A social network's feed can be ordered chronologically, by relevance, or by trending topics. The `FeedCollection` shouldn't need to know about all these orderings. Instead, different iterator implementations encapsulate each ordering strategy.

---

## 4. Solution

The Iterator pattern separates the traversal logic from the collection:
1. Define an `Iterator` interface with `hasNext()` and `next()` methods (and optionally `remove()`, `reset()`).
2. Each collection implements an `Iterable` interface (or equivalent) with a `createIterator()` method.
3. Concrete iterators encapsulate the traversal logic and maintain the current traversal position.
4. Clients use only the Iterator interface — they never access the collection's internal structure directly.

Now the collection can have multiple iterator types (e.g., `AlphabeticIterator`, `RecursiveDepthFirstIterator`) without changing the collection class or the client code.

---

## 5. UML Structure

```mermaid
classDiagram
    class Iterable {
        <<interface>>
        +iterator() Iterator~T~
    }
    class Iterator~T~ {
        <<interface>>
        +hasNext() bool
        +next() T
        +remove() void
    }
    class ConcreteAggregate {
        -elements
        +iterator() Iterator~T~
    }
    class ConcreteIterator {
        -aggregate
        -int position
        +hasNext() bool
        +next() T
    }
    class Client

    Iterable <|.. ConcreteAggregate : implements
    Iterator~T~ <|.. ConcreteIterator : implements
    ConcreteAggregate ..> ConcreteIterator : creates
    ConcreteIterator --> ConcreteAggregate : aggregate
    Client ..> Iterator~T~ : uses only
```

*`Client` depends only on the `Iterator` interface — it never sees `ConcreteAggregate` or `ConcreteIterator` directly. `ConcreteIterator` realizes `Iterator`, holds the `aggregate` reference, and walks it via `position`, so the aggregate's `elements` stay hidden from the client.*

**Java's built-in structure:**
```mermaid
classDiagram
    direction LR
    class Iterable~T~ {
        <<interface>>
    }
    class Collection~T~ {
        <<interface>>
    }
    class ArrayList~T~ {
        +iterator() Iterator~T~
    }
    class Iterator~T~ {
        <<interface>>
    }
    class ArrayListItr["ArrayList.Itr"]
    ArrayListItr : +hasNext() bool
    ArrayListItr : +next() T
    ArrayListItr : +remove() void

    Iterable~T~ <|-- Collection~T~ : extends
    Collection~T~ <|.. ArrayList~T~ : implements
    Iterator~T~ <|.. ArrayListItr : implements
    ArrayList~T~ ..> ArrayListItr : creates
```

*`ArrayList` never implements `Iterator` itself — `iterator()` hands back a fresh `ArrayList.Itr`, the private inner class that actually implements `hasNext()`/`next()`/`remove()`, so two independent loops over the same list never share cursor state.*

---

## 6. How It Works

1. **Client calls** `aggregate.iterator()` to get an Iterator.
2. The **ConcreteAggregate** creates a `ConcreteIterator`, typically passing `this` (the collection) to it.
3. The **ConcreteIterator** stores the collection reference and initializes its position (e.g., `index = 0`).
4. **Client calls** `iterator.hasNext()` to check if more elements remain.
5. **Client calls** `iterator.next()` to get the current element and advance the position.
6. The iterator uses its position + the collection to retrieve elements without exposing internal structure.
7. **Multiple iterators** can exist simultaneously on the same collection, each maintaining independent state.

**Runtime collaboration:**

```mermaid
sequenceDiagram
    participant Client
    participant Agg as ConcreteAggregate
    participant Iter as ConcreteIterator

    Client->>Agg: iterator()
    Agg->>Iter: new ConcreteIterator(this)
    activate Iter
    Agg-->>Client: iterator
    loop until exhausted
        Client->>Iter: hasNext()
        Iter-->>Client: true
        Client->>Iter: next()
        Iter->>Agg: read element at position
        Agg-->>Iter: element
        Iter-->>Client: element
    end
    Client->>Iter: hasNext()
    Iter-->>Client: false
    deactivate Iter
    Note over Agg,Iter: A second iterator() call returns a new ConcreteIterator<br/>with its own position — independent, simultaneous traversal.
```

*`Client` only ever calls `hasNext()`/`next()` on `ConcreteIterator` — it never touches `ConcreteAggregate` directly. Each `next()` reads through the stored `aggregate` reference at the iterator's own `position`, so two iterators over the same collection never interfere.*

**For external vs internal iterators:**
- **External iterator** (most common): Client controls the loop (`while(it.hasNext()) it.next()`).
- **Internal iterator**: Collection controls the loop, client provides a callback (`collection.forEach(elem -> ...)`).

### JDK answers before a custom iterator: `SequencedCollection` and Stream Gatherers

Two JDK additions remove most of the reasons to hand-write an iterator class.

**`SequencedCollection` (JEP 431, JDK 21)** gives every collection with a defined encounter order one interface: `getFirst()`, `getLast()`, `addFirst()`, `addLast()`, `removeFirst()`, `removeLast()` and `reversed()`. `List`, `Deque`, `LinkedHashSet` and `SortedSet` sit under it, and `SequencedMap` (`LinkedHashMap`, `SortedMap`) adds `firstEntry()`, `lastEntry()`, `pollFirstEntry()`, `putFirst()`, `putLast()` and `sequencedKeySet()`. `reversed()` returns a **view**, not a copy: a reverse iterator over an `ArrayList` of 10 million elements costs one small object, and writes through the view land in the backing list. Before JDK 21 a reverse traversal of a `LinkedHashSet` needed a copy into a list, which is exactly the "multiple traversal algorithms" case this pattern was used for. `SortedSet.addFirst()` throws `UnsupportedOperationException`, because the comparator, not the caller, decides position.

```java
SequencedSet<String> recent = new LinkedHashSet<>(List.of("a.txt", "b.txt", "c.txt"));
for (String f : recent.reversed()) { ... }          // c.txt, b.txt, a.txt, no copy
String newest = recent.getLast();                     // replaces an iterate-to-end loop
SequencedMap<String, Integer> lru = new LinkedHashMap<>(16, 0.75f, true);
Map.Entry<String, Integer> eldest = lru.pollFirstEntry();
```

**Stream Gatherers (JEP 485, final in JDK 24)** add one intermediate operation, `Stream.gather(Gatherer)`, for stateful stages that `map`/`filter`/`flatMap` cannot express: windows, running state, dedupe of runs, early stop. A `Gatherer` has an optional initializer (private state), an integrator (called per element, pushes zero or more results downstream, returns `false` to short-circuit), an optional combiner (for parallel streams) and an optional finisher (flushes state at end of input). `java.util.stream.Gatherers` ships five: `windowFixed(int)`, `windowSliding(int)`, `fold(Supplier, BiFunction)`, `scan(Supplier, BiFunction)` and `mapConcurrent(int, Function)`, the last running the mapper on virtual threads up to the limit while keeping encounter order. Gatherers compose with `andThen`, so `s.gather(a).gather(b)` equals `s.gather(a.andThen(b))`.

```java
// Custom stage: drop consecutive duplicates (Unix `uniq`), lazily, one element of state
static <T> Gatherer<T, ?, T> uniq() {
    class Last { T value; boolean seen; }
    return Gatherer.ofSequential(
        Last::new,
        Gatherer.Integrator.ofGreedy((state, element, downstream) -> {
            if (state.seen && Objects.equals(state.value, element)) return true;
            state.seen = true;
            state.value = element;
            return downstream.push(element);
        }));
}

Stream.of(1, 1, 2, 2, 2, 3, 1).gather(uniq()).toList();             // [1, 2, 3, 1]
Stream.of(1, 2, 3, 4, 5).gather(Gatherers.windowFixed(2)).toList(); // [[1, 2], [3, 4], [5]]
Stream.of(1, 2, 3).gather(Gatherers.windowSliding(6)).toList();     // [[1, 2, 3]]
```

The same `uniq` as a decorator iterator needs a lookahead field, a `hasNext()` that must stay free of side effects, and a wrapper `Iterable`. Keep a custom `Iterator` or `Spliterator` for the **source** (a tree, a paged cursor, a ring buffer); write a `Gatherer` for a **stage** applied to any source.

---

## 7. Key Components

| Component | Role |
|-----------|------|
| **Iterator** | Interface with `hasNext()`, `next()`, optional `remove()` and `reset()` |
| **ConcreteIterator** | Maintains traversal state (position); implements the traversal algorithm |
| **Aggregate (Iterable)** | Interface with `iterator()` factory method |
| **ConcreteAggregate** | Creates the appropriate ConcreteIterator; contains the actual data |
| **Client** | Uses Iterator interface; never touches the aggregate's internal structure |

---

## 8. When to Use

- **Uniform traversal** — when multiple collection types must be traversable with identical client code.
- **Multiple traversal algorithms** — when the same collection needs to be traversed in different orders (sorted, reversed, filtered).
- **Hiding internal structure** — when you want to expose traversal without exposing the collection's data structure.
- **Concurrent traversal** — when multiple clients need to traverse the same collection simultaneously with independent positions.
- **Lazy evaluation** — when generating elements on demand (e.g., infinite sequences, paged API results, database cursors).
- **Custom data structures** — trees, graphs, tries, rings — non-standard structures that benefit from a standard traversal API.
- **Infinite sequences** — iterators can generate Fibonacci numbers, prime numbers, etc. without pre-computing all values.

**Concrete examples:**
- Java's `Iterable`/`Iterator` — every `Collection` implements this.
- Java's `Scanner` — iterates over tokens in a stream.
- Database `ResultSet` — iterates over query results.
- Java `DirectoryStream` — iterates over file system entries.
- Java `Stream` — lazy pipeline built on top of iterators/spliterators.

---

## 9. When NOT to Use

- **Simple array/list traversal** — Java's for-each loop and indexed access are cleaner for simple cases.
- **When the collection is accessed only once** — the abstraction overhead is unnecessary.
- **Performance-critical tight loops** — iterator abstraction adds overhead vs. direct index access.
- **When Java's built-in iteration suffices** — don't re-implement what `java.util.Iterator` and for-each already provide.
- **Functional pipelines** — Java Streams (`stream().filter().map()`) are more expressive for transformation pipelines than custom iterators.
- **Random access patterns** — iterators are sequential; if you need random access, use indexed collections directly.

---

## 10. Pros

- **Single Responsibility Principle** — traversal logic lives in the iterator, not the collection.
- **Open/Closed Principle** — add new traversal algorithms (new iterators) without modifying the collection.
- **Uniform interface** — clients traverse arrays, linked lists, trees, and graphs with identical code.
- **Multiple simultaneous traversals** — independent iterators maintain independent positions.
- **Lazy evaluation** — elements can be generated or fetched on demand (useful for large datasets, infinite sequences).
- **Hides implementation** — clients don't depend on array indices, node pointers, or hash buckets.
- **Language integration** — implementing `Iterable`/`Iterator` enables Java for-each loops.
- **Composability** — iterators can be stacked (FilteringIterator wrapping a CollectionIterator).

---

## 11. Cons

- **Overhead** — for simple indexed collections, iterator abstraction is slower than direct index access.
- **Not suitable for random access** — iterators are strictly forward (or bidirectional); arbitrary access requires resetting.
- **Concurrent modification** — if the collection is modified during iteration, most iterators throw `ConcurrentModificationException`.
- **Verbosity** — explicitly creating and using an iterator is more verbose than a for-each loop.
- **Stateful complexity** — complex iterators (e.g., for trees or graphs) must track significant traversal state.
- **Forced order** — once you choose an iterator, you're locked into its traversal order for that pass.
- **Resource management** — iterators over external resources (DB connections, file handles) must be closed; forgetting causes leaks.

---

## 12. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Uniform traversal API | Performance vs. direct access |
| Hidden collection internals | Random access capability |
| Independent simultaneous traversal | Simplicity (for trivial cases) |
| New algorithms without modifying collection | Complexity for concurrent modification handling |
| Lazy/on-demand element generation | Extra object allocation per iteration |

---

## 13. Common Pitfalls

1. **`ConcurrentModificationException`** — modifying a collection while iterating it (adding/removing elements) causes this exception. Use `iterator.remove()` instead of `collection.remove()` during iteration, or use a `CopyOnWriteArrayList`.

2. **Not closing resource iterators** — iterators over databases, files, or network streams must be closed. A for-each loop does NOT close anything; wrap the resource in try-with-resources and iterate inside it: `try (DirectoryStream<Path> ds = Files.newDirectoryStream(dir)) { for (Path p : ds) { ... } }`.

3. **Implementing `next()` without checking `hasNext()`** — if the client calls `next()` when exhausted, it should throw `NoSuchElementException`, not return null (null return is ambiguous).

4. **Forgetting `remove()` semantics** — `remove()` removes the element returned by the LAST `next()` call, not the current position. Many custom iterators implement it incorrectly.

5. **Making the iterator heavy** — complex iterators that eagerly load or compute all results lose the lazy evaluation benefit. Compute elements on demand in `next()`.

6. **Exposing the backing collection through the iterator** — if the iterator exposes a setter or direct reference, encapsulation is broken.

7. **Not implementing `Iterable`** — in Java, implementing `Iterator` without making your aggregate `Iterable` means it can't be used in for-each loops.

8. **Stateless iterator on mutable collection** — if the collection changes between `hasNext()` and `next()` calls, results are undefined. Store a snapshot or use fail-fast checks.

---

## 14. Real-World Usage

### Production Scenario: Custom Spliterator for Lazy Paginated Database Cursor (50M records)

A data export pipeline must stream 50 million order records from PostgreSQL without loading all
rows into heap memory. Loading all 50M rows at once would require ~25 GB heap (500 bytes/row);
a paginated cursor fetches 1,000 rows per page, keeping heap usage to ~500 KB for each reading thread.

The implementation is a custom `Spliterator<Order>` that runs one JDBC query for each page, and
only when `tryAdvance()` needs it. This plugs directly into `StreamSupport.stream()`, enabling
Java Stream operations (filter, map, collect) over the 50M-row dataset, and a page is fetched only on demand.
`trySplit()` partitions the key range for parallel stream processing: 8 parallel threads each
own a non-overlapping `(lo, hi]` id range. One thread reads ~500k records/sec; eight reach ~4M/sec
only when the database keeps up.

**Scale numbers** — illustrative for this one hypothetical export pipeline (order-of-magnitude,
not a published benchmark; the parallel figure in particular assumes the database is not the
bottleneck, which on a single local PostgreSQL it usually is):
- 50M records; page size 1,000 rows; 50,000 JDBC fetches total
- Memory footprint: ~500 KB for one thread (one page at a time), ~4 MB for 8 threads (one page each)
- Throughput: 500,000 records/sec at p99 < 2 ms per page fetch from local PostgreSQL
- Parallel stream with 8 threads: ~4,000,000 records/sec (linear scaling to thread count)
- `Spliterator.trySplit()` overhead: ~0.1 ms per split (range arithmetic only)
- `ConcurrentModificationException` from modifying a list during for-each: thrown in < 1 us

**Paginated DB Spliterator — Iterator in Production**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PG@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL<br/>50M orders table", pos: "b", h: 44 }
    PG -->|"JDBC keyset query<br/>(id after cursor, LIMIT 1000)"| SPL["OrderPageSpliterator<br/>currentPage, pageIndex,<br/>lastId, minId / maxId"]
    SPL -->|"StreamSupport.stream<br/>(parallel = true)"| STR["Java Stream<br/>filter / map / collect"]
    STR --> S3@{ icon: "logos:aws-s3", form: "square", label: "S3 CSV export", pos: "b", h: 44 }
    STR --> KAFKA@{ icon: "logos:kafka", form: "square", label: "Kafka producer", pos: "b", h: 44 }
    STR --> AGG(["aggregate count"])

    class SPL mathOp
    class STR train
    class AGG req
```

*`OrderPageSpliterator` lazily pages the 50M-row table into a parallel `Stream`, holding only ~500 KB (one page) in heap for each thread instead of the ~25 GB a full load would need; `trySplit()` then hands each of 8 threads a disjoint key range.*

```java
// Java 25 LTS — Custom Spliterator for lazy paginated PostgreSQL cursor
// Streams 50M records with ~500 KB of heap for each thread

public class OrderPageSpliterator implements Spliterator<Order> {

    private static final int PAGE_SIZE = 1_000;

    private final JdbcTemplate jdbc;
    private final long minId;
    private final long maxId;

    private List<Order> currentPage = Collections.emptyList();
    private int pageIndex = 0;
    private long lastSeenId;            // trySplit() moves it past the range that it gives away

    public OrderPageSpliterator(JdbcTemplate jdbc, long minId, long maxId) {
        this.jdbc = jdbc;
        this.minId = minId;
        this.maxId = maxId;
        this.lastSeenId = minId - 1;
    }

    @Override
    public boolean tryAdvance(Consumer<? super Order> action) {
        if (pageIndex >= currentPage.size()) {
            // Fetch next page lazily — only when current page is exhausted
            currentPage = fetchPage(lastSeenId);
            pageIndex = 0;
            if (currentPage.isEmpty()) return false;  // no more data
        }
        Order order = currentPage.get(pageIndex++);
        lastSeenId = order.id();
        action.accept(order);
        return true;
    }

    private List<Order> fetchPage(long afterId) {
        // Keyset pagination — avoids OFFSET performance degradation on large tables
        return jdbc.query(
            "SELECT * FROM orders WHERE id > ? AND id <= ? ORDER BY id LIMIT ?",
            ORDER_MAPPER,
            afterId, maxId, PAGE_SIZE
        );
    }

    @Override
    public Spliterator<Order> trySplit() {
        // A buffered page may hold rows that the split would emit too
        if (pageIndex < currentPage.size()) return null;
        long remaining = maxId - lastSeenId;
        if (remaining < PAGE_SIZE * 2) return null;  // too small to split further
        long midId = lastSeenId + remaining / 2;
        // An ORDERED spliterator must return the prefix: the split takes (lastSeenId, midId],
        // and this half keeps (midId, maxId]. No row comes twice, because the constructor
        // sets lastSeenId = minId - 1 and fetchPage uses `id > ?`.
        Spliterator<Order> split = new OrderPageSpliterator(jdbc, lastSeenId + 1, midId);
        this.lastSeenId = midId;   // shrink our range
        return split;         // parallel stream processes the split independently
    }

    @Override
    public long estimateSize() {
        return (maxId - lastSeenId) / 2;  // rough estimate for ForkJoinPool work stealing
    }

    @Override
    public int characteristics() {
        return ORDERED | NONNULL | IMMUTABLE;
    }
}

// Usage — parallel stream over 50M rows with constant memory
public class OrderExportService {

    public void exportAllOrders(long minId, long maxId) {
        Spliterator<Order> spliterator = new OrderPageSpliterator(jdbc, minId, maxId);
        StreamSupport.stream(spliterator, /* parallel= */ true)
            .filter(o -> "DELIVERED".equals(o.status()))
            .map(orderCsvMapper::convert)
            .forEach(s3Writer::write);
        // 8 ForkJoinPool threads; each owns a disjoint (lo, hi] id range; ~4M records/sec
    }
}
```

### Famous Codebase Usages

- **`java.util.Iterator<E>`**: foundational interface; `hasNext()` + `next()` + `remove()`.
  `ArrayList.Itr`, `HashMap.KeyIterator`, `TreeMap.KeyIterator` are inner-class implementations
  with fail-fast `modCount` checks.
- **`java.util.Spliterator<T>`**: parallel-aware splittable iterator driving all Java Streams.
  `ArrayList.ArrayListSpliterator` carries `SIZED | SUBSIZED | ORDERED`; `trySplit()` halves
  the index range — the `ForkJoinPool` uses this to steal work across threads.
- **`java.util.Scanner`**: implements `Iterator<String>`; tokenizes `InputStream`, `File`, or
  `String` lazily — `next()` fetches the next token on demand.
- **`java.nio.file.DirectoryStream<Path>`**: lazy iterator over filesystem directory entries;
  closing the stream is mandatory (implements `Closeable`) to release the OS directory handle.
- **`java.sql.ResultSet`**: forward-only database cursor; `next()` advances the row pointer
  one row at a time. Whether rows really stream depends on the driver: the PostgreSQL driver
  loads the whole result into memory unless autocommit is off and `setFetchSize` is set, and
  MySQL Connector/J needs a fetch size of `Integer.MIN_VALUE`, or `useCursorFetch=true` plus a
  positive fetch size.
- **Guava `AbstractIterator<T>`** (`com.google.common.collect`): abstract base that requires
  only `computeNext()` — handles `hasNext()` caching and `endOfData()` termination.
- **Spring Data `Streamable<T>`**: extends `Iterable<T>`; `stream()` converts to a Java Stream;
  used by Spring Data repository return types for lazy collection processing.
- **Spring Batch `ItemReader<T>`**: `read()` returns one item at a time (null = end of input) —
  an iterator contract without `hasNext()`, relying on null-termination instead.

---

### Anti-Pattern 1: ConcurrentModificationException — Modifying During For-Each

```java
// BROKEN — removing elements from a List while iterating with for-each (enhanced for loop).
// ArrayList.Itr checks modCount on every next(); structural modification increments modCount.
// Result: the next() after the first remove() throws. Removing the second-last element
// ends the loop early instead, with no exception: hasNext() is only `cursor != size`.

List<Order> orders = new ArrayList<>(loadOrders());
for (Order order : orders) {
    if ("CANCELLED".equals(order.status())) {
        orders.remove(order);  // BROKEN — modifies list while Itr is live
        // next() throws ConcurrentModificationException: expectedModCount is 0, modCount is 1
    }
}
```

<!-- clip remove-trips-the-cursor-check -->

```java
// FIX Option A — use Iterator.remove() which is structurally safe (updates modCount internally)
Iterator<Order> it = orders.iterator();
while (it.hasNext()) {
    Order order = it.next();
    if ("CANCELLED".equals(order.status())) {
        it.remove();   // safe — Iterator updates its own modCount expectation
    }
}

// FIX Option B — Java 8+ Collection.removeIf() (no loop of your own)
orders.removeIf(o -> "CANCELLED".equals(o.status()));

// FIX Option C — Stream filter into a new list (immutable source, no CME possible)
List<Order> active = orders.stream()
    .filter(o -> !"CANCELLED".equals(o.status()))
    .collect(Collectors.toList());
```

<!-- clip last-item-slips-behind-the-cursor -->

---

### Anti-Pattern 2: External Iterator State Leaking — Shared Across Threads

```java
// BROKEN — Iterator is created in one thread and shared with another.
// ArrayList.Itr is NOT thread-safe; concurrent next() calls produce wrong elements or NPE.
// No synchronization; race condition on cursor (int cursor) field.

// Thread A and Thread B both received the SAME iterator reference
Iterator<Order> sharedIterator = orders.iterator();

// Thread A:
while (sharedIterator.hasNext()) {
    Order o = sharedIterator.next();   // Thread B also calls next() concurrently
    process(o);                        // Both threads read cursor, race on increment
}
```

```java
// FIX — each thread creates its own Iterator; OR use Spliterator.trySplit() for parallel work.
// Iterator is a local variable — never shared between threads.

// Option A: each thread gets its own iterator (partition data beforehand)
List<List<Order>> partitions = Lists.partition(orders, Math.max(1, orders.size() / 8));
partitions.parallelStream().forEach(partition -> {
    Iterator<Order> localIterator = partition.iterator();  // thread-local iterator
    while (localIterator.hasNext()) process(localIterator.next());
});

// Option B: use Spliterator.trySplit() — the correct parallel iteration API
Spliterator<Order> root = orders.spliterator();
Spliterator<Order> split = root.trySplit();  // splits ownership — no shared state
// root and split are now independent; safe for parallel ForkJoinPool execution
```

---

### Anti-Pattern 3: Fail-Fast Iterator on Shared Collection in Long Transaction

```java
// BROKEN — iterating a MANAGED entity's lazily-loaded persistent collection
// (a Hibernate PersistentBag/PersistentSet, not a detached query result) while the
// loop mutates that same collection. The fail-fast iterator throws
// ConcurrentModificationException inside the transaction; the transaction rolls back.
// NOTE: the list from repository.findAll() is no managed collection, so a remove on it deletes
// no rows. A remove inside for-each on it still throws or skips an item (Anti-Pattern 1).

@Transactional
public void cancelBackorderedLines(long orderId) {
    Order order = orderRepo.findById(orderId).orElseThrow();
    for (LineItem line : order.getLineItems()) {   // live PersistentBag, fail-fast iterator
        if (line.isBackordered()) {
            order.getLineItems().remove(line);      // structural change during iteration -> CME
        }
    }
}
```

```java
// FIX Option A — mutate through the iterator, or snapshot before iterating
@Transactional
public void cancelBackorderedLines(long orderId) {
    Order order = orderRepo.findById(orderId).orElseThrow();
    order.getLineItems().removeIf(LineItem::isBackordered);   // Iterator.remove() under the hood
    // Equivalent: for (LineItem l : new ArrayList<>(order.getLineItems())) { ... }
}

// FIX Option B — use CopyOnWriteArrayList when read-heavy, write-rare, and thread contention exists
// CopyOnWriteArrayList iterator is a snapshot; structural modifications create a new array.
// Note: CopyOnWriteArrayList iterator.remove() throws UnsupportedOperationException.
// Suitable for: event listener lists, configuration lists. NOT for high-write collections (O(n) writes).

// FIX Option C — use Spring Batch ItemReader for 50M-record scenarios (page-by-page, no full load)
```

---

### Performance and Correctness Numbers

| Iterator Type | Thread Safety | Modification During Iteration | Memory Cost |
|---|---|---|---|
| `ArrayList.Itr` (fail-fast) | None | `ConcurrentModificationException` | ~32 bytes |
| `CopyOnWriteArrayList` iterator | Safe (snapshot) | Allowed (new array created) | O(n) per write |
| `Spliterator` (parallel) | Safe via `trySplit()` ownership | Not allowed post-split | ~64 bytes |
| Custom paginated Spliterator | Safe per thread | N/A (reads from DB) | ~500 KB (1 page) per thread |
| `java.sql.ResultSet` (JDBC) | Not thread-safe | N/A (DB cursor) | Controlled by fetchSize |

### Migration Story

**Move TO custom Spliterator when:**
- You need to stream data larger than available heap (database cursors, file streams,
  external API pagination) and want to use standard Java Stream operations.
- You need parallel processing of a large dataset without loading all data into memory.

**Move AWAY FROM custom Iterator/Spliterator (to Reactor/RxJava) when:**
- The data source is inherently reactive (HTTP/2 push, WebSocket, Kafka consumer) — a
  pull-based Iterator does not model backpressure; use `Publisher<T>` (Project Reactor) instead.
- Iteration involves async I/O — blocking `next()` calls inside a virtual thread pool are
  acceptable (Java 21+), but reactive pipelines give finer backpressure control.

**Which iteration approach for a given data source:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START(["Choose an<br/>iteration approach"]) --> Q1{"data larger than<br/>available heap?"}
    Q1 -->|Yes| SPLIT["custom Spliterator<br/>+ Stream ops"]
    Q1 -->|No| Q2{"source is push-based<br/>(WebSocket, Kafka, HTTP/2)?"}
    Q2 -->|Yes| REACTIVE["reactive Publisher<br/>(Reactor / RxJava)"]
    Q2 -->|No| STD["standard Iterator<br/>/ Iterable"]

    class START io
    class Q1,Q2 mathOp
    class SPLIT train
    class REACTIVE req
    class STD base
```

*Reach for a custom `Spliterator` once data outgrows the heap; hand off to a reactive `Publisher` once the source itself is push-based (Kafka, WebSocket, HTTP/2) — a pull-based `Iterator`/`Spliterator` has no way to model backpressure.*

---

## 15. Comparison with Similar Patterns

| Pattern | Key Difference |
|---------|---------------|
| **Composite** | Composite structures the aggregate (tree). Iterator traverses it. They are complementary — you iterate over a Composite. |
| **Visitor** | Visitor defines an operation over elements while traversing. Iterator only provides traversal; the client decides what to do with each element. |
| **Factory Method** | `createIterator()` on the aggregate IS a Factory Method — it creates the right iterator for the collection. |
| **Strategy** | An iterator IS a strategy for traversal. Different iterators represent different traversal strategies for the same collection. |
| **Memento** | An iterator's state (position) can be captured as a Memento, enabling "bookmark" functionality in a traversal. |

---

## 16. Interview Questions with Answers

### Common interview questions

**Q: What is the Iterator pattern and why does Java use it?**
**Short:** Iterator lets Java traverse any collection uniformly via hasNext()/next() without exposing its internal structure.
A: Iterator provides a uniform way to traverse collections without exposing their internal structure. Java uses it so that arrays, linked lists, trees, and hash sets are all traversable with identical `hasNext()`/`next()` code, and for-each loops work with any `Iterable`. The enhanced for-each desugars to `Iterator<T> it = collection.iterator(); while (it.hasNext()) { T e = it.next(); ... }`. Because the traversal state lives in the iterator, several iterators can walk one collection at once, each with its own cursor. A structural change made outside `Iterator.remove()` trips the `modCount` check and throws `ConcurrentModificationException`; use `Iterator.remove()`, copy the collection first, or use a concurrent collection such as `CopyOnWriteArrayList`.

**Q: Does `reversed()` on a `SequencedCollection` copy the collection?**
**Short:** No, reversed() returns a live view in reverse order, so it costs O(1) to create and writes through it change the original collection.

A: No. JEP 431 (JDK 21) defines `reversed()` as a reverse-ordered view of the original collection, so creating it allocates one small wrapper regardless of size, iterating it walks the backing structure backwards, and `reversed().addFirst(x)` is the same as `addLast(x)` on the original. Two consequences matter in practice. A structural change to the backing list during iteration of the view still triggers the fail-fast `ConcurrentModificationException`, because the view uses the backing iterator. And `SortedSet.addFirst()` or `addLast()` throws `UnsupportedOperationException`, because a comparator owns element position. Use `List.copyOf(list.reversed())` when you need a snapshot instead of a view.

**Q: When does a stream stage need a `Gatherer` rather than `map`, `filter`, or a decorator `Iterator`?**
**Short:** When the stage keeps state across elements or stops early, such as windows or run dedupe; a Gatherer adds it to any stream, while an Iterator or Spliterator defines a source.

A: An `Iterator` or `Spliterator` defines where elements come from: a tree walk, a paged database cursor, a ring buffer. A `Gatherer` (JEP 485, final in JDK 24) defines what happens between source and terminal operation when `map`, `filter` and `flatMap` cannot express it because the stage needs state or can stop early. Its integrator receives `(state, element, downstream)`, pushes zero or more results, and returns `false` to short-circuit; the optional finisher flushes buffered state at the end, which is how `Gatherers.windowFixed(2)` emits the trailing `[5]` from `1..5`. Before gatherers, the same stage was a decorator iterator with a lookahead field, or a collector that broke laziness by consuming the whole stream. Check the five built-ins in `Gatherers` (`windowFixed`, `windowSliding`, `fold`, `scan`, `mapConcurrent`) before writing one.

**Q: What's `Iterable` vs `Iterator`?**
**Short:** Iterable is the collection side that creates Iterators, while Iterator itself holds the traversal state.
A: `Iterable` is the collection side — it has `iterator()` that creates a new Iterator. `Iterator` is the traversal state — it has `hasNext()` and `next()`. Implementing `Iterable` enables for-each loops. You can have multiple active Iterators on one Iterable simultaneously.

**Q: What is `ConcurrentModificationException` and how do you avoid it?**
**Short:** It fires when a collection is structurally modified during iteration, avoidable via iterator.remove() or a copy-on-write collection.
A: It's thrown when the collection is structurally modified during iteration (detected via a `modCount` counter). Avoid it by: using `iterator.remove()` instead of `collection.remove()`, using `CopyOnWriteArrayList`, or collecting modifications and applying them after iteration.

**Q: How would you implement a binary tree iterator?**
**Short:** An explicit stack simulating in-order traversal, pushing left spines and popping nodes, implements a binary tree iterator.
A: Use an explicit stack to simulate recursive in-order traversal. Push the root's left spine onto the stack. `next()` pops a node, then pushes the right child's left spine. `hasNext()` checks if the stack is non-empty.

**Q: What is a `Spliterator`?**
**Short:** A Spliterator is Java 8's parallel-aware iterator that can split itself for parallel Stream processing.
A: Java 8's parallel-aware iterator that can split itself for parallel processing. It supports characteristics (ORDERED, SIZED, etc.) and is used internally by `Stream`.

**Q: When should you use a `Stream` instead of writing a custom `Iterator`?**
**Short:** Use Stream for transformation pipelines, and a custom Iterator when modeling stateful, caller-controlled traversal.
A: Use `Stream` when you're describing a transformation pipeline (filter, map, reduce, collect) over a source — it's more expressive, often lazy, and can be parallelized with `.parallelStream()` without manual thread management. Use a custom `Iterator`/`Iterable` when you're modeling a *data structure* that needs to support external, stateful, step-by-step traversal — e.g., a tree that callers walk node-by-node, or a cursor over paginated API results where the caller controls pacing. In practice, a well-designed `Iterable` gives you `Stream` for free (`StreamSupport.stream(spliterator(), false)`), so the two aren't mutually exclusive — implement `Iterable` for the data structure, and let callers choose `for-each` or `.stream()` depending on whether they need control flow or a pipeline.

**Q: Explain `ConcurrentModificationException` mechanics — why does `ArrayList.Itr` throw it, and how do `CopyOnWriteArrayList`/`ConcurrentHashMap` avoid it?**
**Short:** ArrayList's fail-fast iterator compares a captured modCount on each next(), while CopyOnWriteArrayList and ConcurrentHashMap avoid the check structurally.
A: `ArrayList` (and most `java.util` collections) maintain a `modCount` field incremented on every structural modification (add/remove, not set); `ArrayList.Itr` captures `expectedModCount` at creation and checks `modCount == expectedModCount` on every `next()` call, throwing `ConcurrentModificationException` (fail-fast) if they diverge. `CopyOnWriteArrayList` avoids this entirely because every write (`add`/`remove`) creates a brand-new backing array — the iterator was handed a reference to the *old* array at creation time and simply never sees the new one, so there's nothing to detect a conflict against; reads are always consistent with a point-in-time snapshot. `ConcurrentHashMap`'s iterators are "weakly consistent" — they tolerate concurrent modification and may or may not reflect updates made during iteration, but never throw CME, because the traversal walks the live bin table directly and there is no modification counter to compare against (Java 8 replaced the old segment array with per-bin locking, so there is no global count to invalidate).

**Q: What's the difference between external and internal iteration, and what control-flow tradeoffs come with each?**
**Short:** External iteration lets the client control the loop, while internal iteration hands control to the library via callbacks.
A: External iteration (`while (it.hasNext()) { T x = it.next(); ... }`) puts the client in control of the loop — the client can `break`, `return`, skip elements, or interleave iteration with other logic mid-loop. Internal iteration (`collection.forEach(x -> ...)`, or `Stream` operations) hands control to the collection/library, which calls back into a lambda for each element — this enables the library to optimize (parallelize, fuse operations, short-circuit via `findFirst`/`anyMatch`) but makes early-exit and cross-iteration state awkward (no `break`; mutable captured variables need `AtomicInteger`-style workarounds). Practical guidance: prefer internal iteration (`forEach`, streams) for simple "do this to every element" cases since it's more concise and parallelizable; fall back to external iteration when you need fine-grained control flow (early termination with side effects, coordinating two iterators in lockstep).

**Q: What are the general "iterator invalidation" rules — when does an iterator become unsafe to use?**
**Short:** An iterator becomes unsafe once the collection is changed outside that iterator's own remove/add methods, throwing CME later.
A: An iterator becomes invalid the moment the underlying collection is structurally modified through any path other than that iterator's own `remove()`/`add()` methods — this includes another thread's modification, the same thread calling `collection.add()`/`remove()` directly, or (subtly) a framework-triggered side effect like a Hibernate auto-flush during a `@Transactional` loop. Once invalid, fail-fast iterators throw CME on the *next* `next()` call, not at the point of modification (`ArrayList.Itr.hasNext()` checks only `cursor != size`), which can make the stack trace misleading — the exception surfaces far from the actual mutation. The safe patterns are: use `Iterator.remove()`/`ListIterator.add()` for in-loop mutation, take a defensive copy (`new ArrayList<>(source)`) before iterating if the source might change, or use `Collection.removeIf()` which handles the iteration internally and correctly.

**Q: Implement an in-order iterator over a binary tree without recursion — why is this non-trivial?**
**Short:** It's non-trivial because in-order traversal is naturally recursive, so an explicit stack must hold the paused state instead.
A: It's non-trivial because in-order traversal is naturally recursive (`inorder(left); visit(node); inorder(right)`), but `Iterator.next()` must return one element at a time and resume exactly where it left off on the next call — there's no call stack to "pause" between invocations. The standard solution is an explicit `Deque<Node>` that the iterator owns as its state: the constructor pushes the entire left spine of the root onto the stack; `next()` pops a node (this is the next in-order element), then pushes the left spine of that node's right child (if any); `hasNext()` simply checks `!stack.isEmpty()`. Each `next()` call does amortized O(1) work (total O(n) pushes/pops across a full traversal), and because all state lives in the iterator instance, multiple independent iterators over the same tree work correctly with no interference — `TreeMap`'s iterator gets the same result with no stack at all, because each entry stores a parent pointer and `successor()` climbs the tree to find the next key.

**Q: Why is it a bug for a class to implement both Iterable and Iterator and return this from iterator()?**
**Short:** Returning this shares one cursor, so a second or nested loop over the same object resumes where the first stopped or sees nothing.
A: Because the traversal state then lives on the collection instead of on a fresh cursor, so every caller shares one position. The first enhanced-for loop drains it, and the second loop over the same object executes zero iterations because `hasNext()` is already false; a nested loop over the same object is worse, since the inner loop consumes the outer loop's cursor and the outer loop terminates after one pass. This is the whole reason `Iterable.iterator()` is specified to return a new independent `Iterator` each call, and why `ArrayList` keeps its cursor in a private `Itr` instance rather than in the list. The one legitimate case for a single-shot `Iterable` is a stream-like source that genuinely cannot be re-read, such as a socket or a `Scanner`, and even then it should throw `IllegalStateException` on the second `iterator()` call rather than silently returning an exhausted cursor.

**Q: Is Iterator.remove() always available?**
**Short:** No, remove() is an optional operation and throws UnsupportedOperationException on unmodifiable or fixed-size views such as List.of and Arrays.asList.
A: No — `remove()` is an optional operation whose default implementation throws `UnsupportedOperationException`, and plenty of everyday collections use that default. `List.of(...)`, `Set.of(...)`, and `Collections.unmodifiableList(...)` refuse it because they are immutable views; `Arrays.asList(...)` refuses it because it is a fixed-size view backed by the array, even though `set()` works fine on it. The trap is that the failure is a runtime exception rather than a compile error, so code that filters a list works in tests against an `ArrayList` and blows up in production when someone passes a `List.of` literal. Defensively copy into an `ArrayList` when you intend to mutate, or express the filter functionally with `removeIf` or a stream that builds a new list, which sidesteps the optional operation entirely.

**Q: Why must hasNext() be free of side effects?**
**Short:** Callers may invoke hasNext() any number of times, so consuming input inside it silently drops elements or blocks forever.
A: Because the contract makes `hasNext()` a query, not a step: callers may call it zero, one, or many times before each `next()`, and frameworks routinely do. The bug appears when an iterator wraps a pull source such as a `BufferedReader` and reads a line inside `hasNext()` to decide whether one exists — call it twice and the first line is discarded, because nothing stored it. The correct shape is read-ahead with a buffered slot: `hasNext()` fills a `nextElement` field only if it is currently empty and returns whether it is now non-null, and `next()` returns that field and clears it, which makes repeated `hasNext()` calls idempotent. Watch the blocking variant of the same mistake too — an iterator over a queue whose `hasNext()` blocks waiting for an element can never return false, so the for-each loop never ends.

**Q: How do you close an iterator that holds an open file or database cursor?**
**Short:** You cannot, because Iterator has no close method, which is why lazy sources expose an AutoCloseable Stream used in try-with-resources.
A: You cannot through the `Iterator` interface, because it defines only `hasNext`, `next`, `remove`, and `forEachRemaining` — there is no `close`, so a caller who abandons the loop early leaks the underlying handle. That gap is exactly why `java.util.stream.Stream` extends `AutoCloseable` and why `Files.lines(path)` must be used inside a try-with-resources block, while a fully in-memory `list.stream()` needs no closing at all. If you must expose a resource-backed traversal as an iterator, return a type that implements both `Iterator` and `AutoCloseable` and document loudly that the caller owns the close, or better, hand back the `Stream` and let try-with-resources do it. Closing on exhaustion alone is not enough, since `break`, an exception, or a `limit` all leave the source open.

**Q: What is the difference between iterating a map through entrySet() and through keySet() with get()?**
**Short:** entrySet() visits each pair once, while keySet() plus get() hashes every key a second time and breaks on a map that permits null values.
A: `entrySet()` yields the key and value together in a single pass, whereas `keySet()` followed by `map.get(key)` performs a second hash and bucket lookup for every entry, roughly doubling the per-entry work for no benefit. The correctness difference matters more than the speed one: with a map that allows null values, such as `HashMap`, a `get()` returning null is ambiguous between "mapped to null" and "absent", while an `Entry` states the mapping unambiguously. `Entry.setValue(v)` is also the one legal way to change a value during iteration — it updates the mapping in place without a structural modification, so it does not trip the fail-fast check, whereas calling `map.put` for a new key during the loop throws `ConcurrentModificationException`. Use `entrySet()` by default, `keySet()` only when you genuinely need just the keys, and `forEach((k, v) -> ...)` when you need neither removal nor early exit.

---

## Cross-Perspective: HLD Connections

**HLD View — Where Iterator Appears in Distributed Systems**

- **API pagination** — Cursor-based pagination is Iterator at the API level: the client calls `next(cursor)` repeatedly, advancing through result pages. The server maintains no per-client state — the cursor encodes position. Used by Stripe, GitHub, Slack APIs.
- **Kafka consumer iteration** — Kafka consumers iterate over partition offsets. `consumer.poll()` advances the iterator; committing the offset persists position; seeking to an earlier offset resets the iterator for replay — a stateful, resettable Iterator over a distributed log.
- **Database cursor** — JDBC `ResultSet` and database cursors are Iterators over query results. Lazy loading fetches rows on demand, keeping memory bounded for large result sets.
- **Stream processing** — Spark Structured Streaming iterates over micro-batches, while Flink and Kafka Streams process one record at a time. In both cases the framework owns the loop (internal iteration) and business logic sees one record or one batch per call.

---

## 17. Best Practices

1. **Implement `Iterable<T>` on your aggregates** — this enables for-each loops and integrates with Java's ecosystem.
2. **Throw `NoSuchElementException` from `next()`** when exhausted — never return null.
3. **Use fail-fast behavior** — track `modCount` and throw `ConcurrentModificationException` if the collection changes during iteration.
4. **Implement lazy evaluation** — compute/fetch elements in `next()`, not in the constructor.
5. **Extend `AbstractIterator` (Guava)** for custom iterators — it handles `hasNext()`/`next()` boilerplate; you only implement `computeNext()`.
6. **Use `ListIterator` when bidirectional traversal is needed** — don't roll your own bidirectional iterator.
7. **Close resource iterators** — implement `AutoCloseable` on iterators over external resources; use try-with-resources.
8. **Make iterators stateful but self-contained** — each iterator instance owns its position; never share position state across iterator instances.
9. **Favor `Stream` over custom iterators for transformation pipelines** — `stream().filter().map().collect()` is more expressive than a custom filtering iterator.
10. **Document traversal order and thread safety** — clients need to know if the iterator is ordered, concurrent-safe, or fail-fast.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| `java.util.Iterator` / `Iterable` | The language-level protocol: implementing `Iterable` makes a type usable in an enhanced `for` loop | Any custom collection; this is the contract to implement, not to reinvent |
| `java.util.Spliterator` + `StreamSupport.stream(spliterator, parallel)` | A splittable iterator with size and characteristic hints (`ORDERED`, `DISTINCT`, `IMMUTABLE`), which is what makes parallel streams possible | Exposing a custom source to the Stream API, especially when it can be partitioned |
| `SequencedCollection` / `SequencedSet` / `SequencedMap` (JDK 21, JEP 431) | `getFirst`/`getLast`, `addFirst`/`addLast`, `removeFirst`/`removeLast`, and a `reversed()` view on every ordered collection | Reverse or end-anchored traversal of a `List`, `Deque`, `LinkedHashSet` or `LinkedHashMap` without a copy or a custom iterator |
| `Stream.gather` + `java.util.stream.Gatherers` (JDK 24, JEP 485) | Custom stateful intermediate stages; built-ins `windowFixed`, `windowSliding`, `fold`, `scan`, `mapConcurrent` | Windowing, running totals, run dedupe or bounded concurrent mapping over any stream source |
| Guava `AbstractIterator` / `Iterators` / `Iterables` | `computeNext()` + `endOfData()` removes the classic hasNext/next state-machine boilerplate; plus `concat`, `partition`, `peekingIterator` | Writing a lazy iterator by hand without the two-field lookahead dance |
| Apache Commons Collections 4 `IteratorUtils` | Filtering, chaining, and looping iterator decorators | Codebases already on Commons Collections |
| `java.sql.ResultSet` | A forward-only database cursor that can stream rows instead of loading the whole result, if the driver is set up for it | Streaming large result sets; pair with `setFetchSize` (and autocommit off on PostgreSQL) |
| Spring Data `Streamable`, `Slice`, `Page`, and `Stream<T>` query methods | Iteration over a repository, with `Slice` avoiding the `count(*)` that `Page` requires | Paging or streaming over persisted entities |
| `java.nio.file.DirectoryStream` / `Files.walk` | Lazy, closeable iteration over a directory tree | Filesystem traversal without materializing a file list |
| Project Reactor `Flux` / RxJava 3 `Flowable` | The push-based dual of Iterator, with backpressure | Asynchronous or unbounded sources where the consumer cannot pull |

Two traps worth knowing cold. JDK collection iterators are **fail-fast**: they compare a `modCount` snapshot on each `next()` and throw `ConcurrentModificationException` on structural modification — remove through `Iterator.remove()` or `Collection.removeIf()`, or switch to `CopyOnWriteArrayList` / `ConcurrentHashMap`, whose iterators are weakly consistent instead. And anything backed by a resource — `Files.walk`, a `ResultSet`-backed stream, a Spring Data `Stream<T>` — must be closed in try-with-resources; the iterator holding a cursor open is a connection leak waiting for load.
