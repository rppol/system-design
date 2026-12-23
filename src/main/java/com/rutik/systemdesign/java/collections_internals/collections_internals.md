# Collections Internals

## 1. Concept Overview

Java's collections framework is the most-used part of the standard library. Every Java developer uses `HashMap`, `ArrayList`, `HashSet`, and `LinkedList` daily — but senior engineers understand *why* they work the way they do. HashMap internals, the treeification threshold, ArrayList growth factor, and the fail-fast iterator mechanism appear in nearly every senior Java interview.

This module covers the internal implementation of the major collection types: their data structures, time/space complexity, thread safety characteristics, and the subtle behaviors that cause production bugs.

---

## 2. Intuition

> **One-line analogy**: A HashMap is a well-organized filing cabinet — you compute a bucket number from the key (hashCode), go directly to that drawer (bucket), and look through the few items inside. The art is in choosing a good hash function so every drawer has roughly the same number of items.

**Mental model**: `HashMap` is a hash table: an array of buckets, each bucket a linked list (or tree for large buckets). `ArrayList` is a dynamic array that grows 1.5× when full. `TreeMap` is a red-black tree for sorted key access. Understanding the data structure behind each collection tells you immediately what the time complexity of each operation is.

**Why it matters**: Using `LinkedList` for random access is O(n); `ArrayList` is O(1). Using `HashMap` with a broken `hashCode()` that always returns the same value turns every operation into O(n). Choosing `LinkedHashMap` for an LRU cache vs writing a custom one. These are real engineering decisions with performance consequences.

**Key insight**: Java 8 changed `HashMap` significantly: treeification converts linked list buckets (O(n) worst case) to red-black trees (O(log n)) when bucket size exceeds 8. This was a response to hash-flooding DoS attacks that deliberately caused O(n) HashMap behavior.

---

## 3. Core Principles

- **Hash function**: `HashMap` applies a secondary spread function to `hashCode()` to reduce clustering.
- **Load factor**: When the *entry count* (not the number of occupied buckets) exceeds `capacity * loadFactor` (default 0.75), resize doubles capacity.
- **Treeification**: A linked-list bucket is converted to a red-black tree when an entry is added to a bucket that already holds `TREEIFY_THRESHOLD = 8` nodes, and only if the table is at least `MIN_TREEIFY_CAPACITY = 64` buckets (otherwise the table resizes instead); a tree reverts to a list at `UNTREEIFY_THRESHOLD = 6`.
- **Fail-fast iterators**: Collection modification during iteration (except via iterator itself) throws `ConcurrentModificationException` via `modCount`.
- **Structural modification**: Any operation that changes the collection's *size* (add/remove) is structural; pure updates (set) are not.
- **Null handling**: `HashMap` allows one null key (always bucket 0) and null values. `Hashtable`/`TreeMap` do not allow null keys.

---

## 4. Types / Architectures / Strategies

### 4.1 Collection Complexity

| Collection | get | add | remove | contains | Notes |
|------------|-----|-----|--------|----------|-------|
| ArrayList | O(1) | O(1) amort. | O(n) | O(n) | Backed by array; great random access |
| LinkedList | O(n) | O(1) | O(1) w/iter | O(n) | Doubly-linked; large pointer overhead |
| HashMap | O(1) | O(1) | O(1) | O(1) | Amortized; O(log n) with treeification |
| TreeMap | O(log n) | O(log n) | O(log n) | O(log n) | Sorted; NavigableMap |
| HashSet | O(1) | O(1) | O(1) | O(1) | HashMap wrapper (value = dummy object) |
| TreeSet | O(log n) | O(log n) | O(log n) | O(log n) | TreeMap wrapper |
| ArrayDeque | O(1) | O(1) | O(1) | O(n) | Better than Stack/LinkedList for queue |
| PriorityQueue | O(log n) | O(log n) | O(n) | O(n) | Min-heap; O(n) for arbitrary remove |

### 4.2 Thread-Safe Alternatives

| Non-thread-safe | Thread-safe Alternative | Notes |
|-----------------|------------------------|-------|
| HashMap | ConcurrentHashMap | Java 8: CAS on empty, sync on head |
| ArrayList | CopyOnWriteArrayList | Read-heavy; write is O(n) |
| LinkedList | ConcurrentLinkedDeque | Lock-free, CAS-based |
| TreeMap | ConcurrentSkipListMap | O(log n), sorted, concurrent |
| HashSet | ConcurrentHashMap.newKeySet() | No ConcurrentHashSet exists |
| PriorityQueue | PriorityBlockingQueue | Blocking operations |

### 4.3 Immutable vs Unmodifiable

| Method | Type | Modification | Null-hostile |
|--------|------|-------------|-------------|
| `List.of(...)` (Java 9+) | Immutable | UnsupportedOperationException | Yes (NPE on null) |
| `Set.of(...)` | Immutable | UnsupportedOperationException | Yes |
| `Map.of(...)` | Immutable | UnsupportedOperationException | Yes |
| `Collections.unmodifiableList(list)` | View (unmodifiable wrapper) | UnsupportedOperationException | Depends on wrapped list |
| `List.copyOf(list)` (Java 10+) | Immutable copy | UnsupportedOperationException | Yes |
| `List.ofLazy(n, i -> ...)`, `Map.ofLazy`, `Set.ofLazy` (JEP 531, JDK 27 preview) | Lazy, fixed size (preview, `--enable-preview`) | UnsupportedOperationException; each value computed once on first access, even under concurrent access | Yes (a computed `null` is rejected) |

Key difference: `Collections.unmodifiableList()` is a *view* — modifications to the underlying list are reflected in the unmodifiable wrapper. `List.of()` is a fully independent immutable instance [Effective Java Item 17: "Minimize mutability"].

---

## 5. Architecture Diagrams

### HashMap Internals (Java 8)
```
HashMap:
  table: Node<K,V>[]  (capacity = 16 initially)
  size: int
  modCount: int
  loadFactor: float (0.75)
  threshold: int (capacity * loadFactor = 12)

Bucket layout after put("a", 1):
  hash("a") = 97  -->  bucket = (16-1) & 97 = 1

  table[1] -> Node{key="a", value=1, hash=97, next=null}

After collision ("q".hashCode() = 113, 113 & 15 = 1 as well):
  table[1] -> Node{"a"} -> Node{"q"} -> null  (linked list, up to 8 nodes)

After 8+ collisions in same bucket:
  table[1] -> TreeNode (red-black tree)

Resize at threshold (12 entries):
  newCapacity = 32
  For each entry: newBucket = (32-1) & hash
  Clever trick: only bit 5 (oldCap=16) determines new bucket:
    (hash & oldCap) == 0  -->  same bucket index
    (hash & oldCap) != 0  -->  old index + oldCap
```

**What this actually says.** "A HashMap is an array whose length is always a power of two, so the bucket index is nothing but the low bits of the hash — and the table doubles the moment the entry count passes capacity x load factor."

That framing matters because both of HashMap's famous constants fall straight out of it: the power-of-two capacity is what makes `(n - 1) & hash` a legal substitute for `hash % n`, and doubling is what makes the resize a one-bit test per entry instead of a full rehash.

| Symbol | What it is |
|--------|------------|
| `capacity` | Length of the `Node<K,V>[] table`. Always a power of two; starts at 16 |
| `loadFactor` | How full the table may get before it doubles. Default `0.75f` |
| `threshold` | `capacity * loadFactor` — the entry count at which `resize()` fires |
| `size` | Number of key-value mappings currently stored |
| `(n - 1) & hash` | The bucket index. Equals `hash % n` only because `n` is a power of two |
| `hash & oldCap` | The single new address bit that doubling exposes; decides stay-or-move |

**Walk one example.** One key — `"a"`, whose spread hash is 97 — in a default table:

```
  capacity   threshold = capacity x 0.75   resize fires on
  16         12                            the 13th distinct key
  32         24                            the 25th distinct key
  64         48                            the 49th distinct key

  Bucket index at capacity 16:
    n - 1     = 16 - 1 = 15   = 0000 1111
    hash      = 97           = 0110 0001
    97 & 15   = 0000 0001    = bucket 1

  Same key after the table doubles to 32:
    hash & oldCap = 97 & 16  = 0000 0000 = 0   -> stays in bucket 1
    had that bit been 1      ->  new bucket = 1 + 16 = 17
```

The bucket index is therefore the bottom 4 bits at capacity 16 and the bottom 5 bits at capacity 32. Doubling only ever adds one bit at the top of that window, which is why every entry in an old bucket has exactly two possible destinations — the same index, or that index plus the old capacity. Without the power-of-two invariant this trick collapses and resize would have to recompute `hash % n` for every entry.

### ArrayList Internal
```
ArrayList:
  elementData: Object[]  (default capacity = 10)
  size: int

add(e):
  if size == elementData.length: grow()
  elementData[size++] = e

grow():
  newCapacity = oldCapacity + (oldCapacity >> 1)  // 1.5x growth
  elementData = Arrays.copyOf(elementData, newCapacity)  // System.arraycopy

remove(index):
  numMoved = size - index - 1
  System.arraycopy(elementData, index+1, elementData, index, numMoved)
  elementData[--size] = null  // avoid memory leak
```

**Read it like this.** "Grow by half rather than by one, and `n` appends cost about `log(n) / log(1.5)` array copies instead of `n` — paid for with up to 50 percent slack memory in the backing array."

Geometric growth is what makes `add()` O(1) *amortized* rather than O(n): each copy is expensive, but copies get rarer as fast as they get bigger, so the total work across `n` appends stays proportional to `n`.

| Symbol | What it is |
|--------|------------|
| `oldCapacity` | Current length of the backing `Object[] elementData` |
| `oldCapacity >> 1` | Integer halving — a one-bit right shift, so it truncates downward |
| `newCapacity` | `oldCapacity + (oldCapacity >> 1)`, i.e. 1.5x rounded down |
| `size` | Elements actually stored; always `<= elementData.length` |
| `Arrays.copyOf` | Allocates the new array and `System.arraycopy`s the old contents in |

**Walk one example.** Filling a default `new ArrayList<>()` (capacity 10) to 10,000 elements:

```
  step   oldCapacity   >> 1     newCapacity
  1      10            5        15
  2      15            7        22        <- 22.5 truncated by the shift
  3      22            11       33
  ...
  17     6246          3123     9369
  18     9369          4684     14053     <- first capacity that clears 10,000

  grow-and-copy cycles          = 18
  elements copied in total      = 10 + 15 + 22 + ... + 9369 = 28,096
  final capacity                = 14,053 for 10,000 elements
  slack                         = 4,053 slots = 28.8 percent wasted

  new ArrayList<>(10_000)  ->   0 grow cycles, 0 elements copied.
```

The 28,096 copied element references are roughly 2.8x the list length — that is the constant hiding behind "amortized O(1)". Pre-sizing removes all of it, which is why the pre-size advice shows up again in the case study below.

### LinkedHashMap for LRU Cache
```
LinkedHashMap extends HashMap:
  Adds a doubly-linked list overlay on all entries:

  head <-> entry1 <-> entry2 <-> entry3 <-> tail

  In access-order mode (accessOrder=true):
    Every get() moves the accessed entry to the tail
    Head = Least Recently Used (LRU)

  Override removeEldestEntry() to evict when capacity exceeded:

  new LinkedHashMap<K,V>(capacity, 0.75f, true) {
      protected boolean removeEldestEntry(Map.Entry<K,V> eldest) {
          return size() > maxSize;  // evict LRU when over capacity
      }
  };
```

---

## 6. How It Works — Detailed Mechanics

### HashMap Secondary Hash Spread

```java
// HashMap doesn't use hashCode() directly
// It applies a spread function to reduce clustering from bad hashCode() implementations

static final int hash(Object key) {
    int h;
    return (key == null) ? 0 : (h = key.hashCode()) ^ (h >>> 16);
}
// XOR upper 16 bits into lower 16 bits: spreads high bits into bucket calculation
// Bucket index: (n - 1) & hash  (n = capacity, power of 2)
// (n-1) is all 1s in low bits: effectively a fast modulo for power-of-2 sizes
```

### HashMap Resize — Bit-Split Trick

```java
// After resize (capacity doubles: 16 -> 32):
// New bucket = hash & (newCap - 1) = hash & 31 (5 bits)
// Old bucket = hash & 15 (4 bits)
// Extra bit: (hash & oldCap)  i.e., (hash & 16) -- bit 5

// If (hash & oldCap) == 0: entry stays in same bucket
// If (hash & oldCap) != 0: entry moves to (oldBucket + oldCap)

// Java 8 processes entries in place: no hashing needed, just bit check
// Entries in same bucket split into two lists: lo (stay) and hi (move)
// This is O(n) but with minimal allocations
```

### Node Footprint Under Compact Object Headers (JEP 519 / JEP 534)

Every `HashMap.Node<K,V>` and boxed `Integer` in this module carries the JVM object header,
and that header is shrinking. Today's default on the Java 25 LTS baseline is a **12-byte**
header (8B mark word + 4B compressed class pointer). `-XX:+UseCompactObjectHeaders` (JEP
519, Java 25) packs the two into a single **8-byte** header and is opt-in; JEP 534 makes it
the *default* starting in **Java 27**, disableable with `-XX:-UseCompactObjectHeaders`. Both
numbers are live right now — a reader on Java 25 gets 12 bytes unless they pass the flag,
gets 8 by default from Java 27, and whichever it is, the honest way to check is **JOL**
(`org.openjdk.jol`, `ClassLayout.parseClass(Foo.class).toPrintable()`), not a memorized
constant.

`HashMap.Node<K,V>` has four fields: `int hash`, `K key`, `V value`, `Node<K,V> next` — one
`int` and three compressed references, 4 bytes each:

```
  12-byte header (today's default):
    8 (mark) + 4 (class ptr) + 4 (hash) + 4 (key) + 4 (value) + 4 (next)
    = 28 bytes  ->  rounds up to 32 (next multiple of 8): 4 bytes of tail padding

  8-byte compact header (-XX:+UseCompactObjectHeaders, default from Java 27):
    8 (header) + 4 (hash) + 4 (key) + 4 (value) + 4 (next)
    = 24 bytes  ->  already a multiple of 8: ZERO padding

  Node shrinks 32 -> 24 bytes: a REAL 8-byte win, not just the 4 header bytes,
  because removing the 4-byte gap also removes the 4 bytes of padding it used to need.
```

Contrast that with a boxed `Integer` (one header, one `int` field), which is the alignment
trap in miniature:

```
  12-byte header: 8 (mark) + 4 (class ptr) + 4 (int value) = 16 bytes, 0 padding
  8-byte header:  8 (header)                + 4 (int value) = 12 bytes -> rounds up to 16

  Integer stays 16 bytes EITHER WAY. The 4 saved header bytes are fully absorbed by
  the padding that 12 bytes needed to reach the next multiple of 8.
```

So the win is not uniform across a `HashMap<Integer,Integer>` — it lands entirely on the
`Node` objects and nothing on the boxed keys/values. For **1,000,000 entries** at a load
factor of 0.75, the table array has `2,097,152` buckets (next power of two ≥ 1,000,000 /
0.75), each a 4-byte compressed reference:

```
  per-entry cost            12-byte-header default    8-byte compact header
  Node<K,V>                          32 B                      24 B
  boxed Integer key                  16 B                      16 B   <- unchanged
  boxed Integer value                16 B                      16 B   <- unchanged
  -----------------------------------------------------------------
  subtotal x 1,000,000           64,000,000 B              56,000,000 B
                                  = 61.04 MiB               = 53.41 MiB

  table array (shared, unaffected by header size on its own elements' payload)
  2,097,152 slots x 4 B         = 8,388,608 B  = 8.00 MiB   (same both ways)

  TOTAL                           ~69.03 MiB                 ~61.41 MiB
  savings                                        ~7.63 MiB  (~11%)
```

The whole 11% comes from the `Node` objects alone — 8 bytes saved per entry, times a
million entries. Pre-cached `Integer`s (`-128..127`) do not change this arithmetic: caching
means fewer *distinct* boxed objects get allocated, not that any individual `Integer`
object is smaller.

### ConcurrentHashMap Java 8 Internals

```java
// Empty bucket: insert via CAS (no lock)
if (casTabAt(tab, i, null, new Node<>(hash, key, value))) break;

// Non-empty bucket: synchronized on HEAD node only
synchronized (f) {  // f = head node of bucket
    // Traverse list or tree to insert/update
}

// Size tracking: LongAdder-like mechanism
// No global counter; each segment tracks count; sum() aggregates

// computeIfAbsent atomicity: guaranteed — creates value ONCE even under contention
// put() with CAS/sync is atomic; size() may be slightly stale (eventually consistent)
```

### Null Keys and Null Values — Per-Implementation Rules

```java
// HashMap: ONE null key (hash(null) == 0, so it always lands in bucket 0), any null values.
Map<String, String> hm = new HashMap<>();
hm.put(null, "v");        // OK
hm.put("k", null);        // OK
hm.containsKey(null);     // true -- the only way to tell "absent" from "mapped to null"

// ConcurrentHashMap / Hashtable: NEITHER null keys NOR null values -> NullPointerException.
Map<String, String> chm = new ConcurrentHashMap<>();
chm.put("k", null);       // NullPointerException, thrown at put time

// TreeMap: null key only if the Comparator tolerates it; natural ordering does not
// (compareTo on null throws NPE). Null VALUES are always fine.
new TreeMap<String, String>().put(null, "v");   // NullPointerException

// Map.of / Map.copyOf: null-hostile for both keys and values.
Map.of("k", null);        // NullPointerException
```

Why `ConcurrentHashMap` forbids nulls (from its javadoc): because `get()` returns `null`
for an absent key, a stored `null` value would make `map.get(k) == null` ambiguous. In a
single-threaded `HashMap` you resolve the ambiguity with `containsKey(k)`; under concurrency
that second call is a *separate* operation and the mapping may change between the two, so
the check is unsound. Banning null makes `null` a reliable "no result" indicator, which the
bulk `search`/`reduce` operations also depend on.

The practical migration trap: swapping `HashMap` for `ConcurrentHashMap` in a codebase that
stored `null` values turns a silent lookup into an `NullPointerException` at the `put` call
site — often far from the code that assumed the mapping existed. Use a sentinel object or
`Optional`-shaped values instead of `null`.

### Null-Hostile Idioms — `Collectors.toMap`, `merge`, `getOrDefault`

`LinkedHashMap` follows `HashMap` exactly (one null key, any number of null values, in both
insertion- and access-order mode); `ConcurrentSkipListMap` follows `ConcurrentHashMap` and
rejects both regardless of its `Comparator`. But the map is only half the story — several
everyday *idioms* are null-hostile independently of the map they build, and `Collectors.toMap`
is the sharpest because its javadoc never says so (only `toUnmodifiableMap` documents it).

```java
record Person(String dept, String manager) { }      // manager is legitimately null at the top

// BROKEN: NullPointerException on the first null manager -- in EVERY toMap overload.
// The two-arg form does Objects.requireNonNull(valueMapper.apply(e)) before putIfAbsent;
// the merge-function overloads accumulate with map.merge(k, v, f), and Map.merge requires a
// non-null value because it reserves null (from the remapping function) to mean "remove".
Map<String, String> byDept = people.stream()
        .collect(Collectors.toMap(Person::dept, Person::manager));

// FIX: three-argument collect() puts straight into the map, so null values survive.
Map<String, String> byDept = people.stream().collect(
        HashMap::new, (m, p) -> m.put(p.dept(), p.manager()), HashMap::putAll);
```

That disqualifies `merge` as the workaround too, not just as the cause: `map.merge(k, null, f)`
throws for the same reason. The lookup side has the matching trap — a key that is *present but
mapped to null* is not an absent key, and the accessors disagree about which is which:

```java
Map<String, String> m = new HashMap<>();
m.put("k", null);
m.get("k");                       // null
m.getOrDefault("k", "DEFAULT");   // null  -- NOT "DEFAULT": the mapping exists, so no default
m.containsKey("k");               // true  -- the only accessor that separates the two cases
m.putIfAbsent("k", "x");          // returns null and STORES "x" -- null counts as absent
m.computeIfAbsent("k", x -> "v"); // "v"   -- null counts as absent here as well
```

`getOrDefault` says "present" while `putIfAbsent` and `computeIfAbsent` say "absent", for the
same entry. The cheap way out is to not store null at all: a sentinel or an empty collection
keeps a `null` return meaning exactly one thing, and keeps the code portable to
`ConcurrentHashMap`.

### PriorityQueue — Binary Min-Heap

```java
// Internal: Object[] queue (1-indexed, root at index 1... actually 0 in Java)
// Parent of node i: (i-1) >>> 1
// Left child: 2*i + 1
// Right child: 2*i + 2

// add(e): add to end, siftUp (swim up to restore heap property)
// poll(): remove root, move last element to root, siftDown (sink down)
// peek(): O(1) — just return queue[0]

// Custom comparator:
PriorityQueue<Task> pq = new PriorityQueue<>(
    Comparator.comparingInt(Task::getPriority).reversed()  // max-heap
);
```

### Load Factor Mathematical Justification

```
The JDK javadoc states the choice plainly: "As a general rule, the default load
factor (.75) offers a good tradeoff between time and space costs." The HashMap source
comment then justifies *why the tradeoff works* with a Poisson analysis of bucket occupancy.

For a hash table with load factor α = n/m (n entries, m buckets):
  Expected entries per bucket ≈ α (Poisson parameter λ = α)
  Probability of exactly k entries in a bucket: P(k) = e^(-α) × α^k / k!

At α = 0.75:
  P(0 entries) = e^(-0.75) ≈ 0.47  (47% of buckets are empty)
  P(1 entry)   ≈ 0.35               (35% have exactly 1 entry — ideal, O(1) lookup)
  P(2 entries) ≈ 0.13               (13% have 2 entries — O(2) lookup, fast)
  P(3+ entries) ≈ 0.05              (5% have 3+ — treeification threshold at 8)

At α = 0.5 (lower load factor):
  More empty buckets → less collision → faster lookup
  BUT: 50% of allocated memory is empty → wasteful
  More frequent resize operations

At α = 0.9 (higher load factor):
  Fewer empty buckets → more collisions → O(n) chains more common
  Less memory wasted → more space efficient
  More expensive lookups

0.75 is the sweet spot:
  Mean entries per bucket = α = 0.75 (the mean of a Poisson is its parameter)
  Mean entries per NON-EMPTY bucket = α / (1 - e^-α) = 0.75 / 0.5276 = 1.42
  So a successful lookup costs ~1 comparison; the table is ~47% empty slots

Note the JDK source comment uses α ≈ 0.5, not 0.75: a table oscillates between
half-full (just after a doubling) and 0.75-full (just before the next one), so 0.5
is the time-average occupancy. Its published table therefore reads
P(8) = 0.00000006, an order of magnitude below the at-threshold figure computed below.

For known-size maps (n entries known upfront):
  initialCapacity = ceil(n / 0.75) + 1 = n * 1.334...
  new HashMap<>(expectedEntries * 2) is a safe approximation (over-allocates ~50%)
```

**The idea behind it.** "If the hash scatters keys independently, the count of keys landing in any one bucket is Poisson-distributed with a mean equal to the load factor — so choosing 0.75 is choosing 'nearly every bucket holds zero or one key'."

The load factor is not a memory knob that happens to affect speed; it *is* the mean of the occupancy distribution. Pick it and you have picked the entire shape of the collision curve, including how astronomically rare an 8-deep bucket is.

| Symbol | What it is |
|--------|------------|
| `n` | Number of entries stored in the map |
| `m` | Number of buckets — the table capacity |
| `α` (also written `λ`) | Load factor `n / m`; simultaneously the mean entries per bucket |
| `P(k)` | Probability that a given bucket holds exactly `k` entries |
| `e^(-α)` | The Poisson normaliser; on its own it is `P(0)`, the empty-bucket share |
| `α^k / k!` | How the probability mass falls off as a bucket gets deeper |

**Walk one example.** `α = 0.75`, i.e. a 16-bucket table right at its threshold of 12 entries:

```
  k     P(k) = e^-0.75 * 0.75^k / k!     expected buckets out of 16
  0     0.472367                          7.56
  1     0.354275                          5.67
  2     0.132853                          2.13
  3     0.033213                          0.53
  8     0.00000117                        0.0000188

  mean entries per bucket = alpha            = 0.75
  P(k >= 3) = 1 - (0.472367 + 0.354275 + 0.132853)
            = 1 - 0.959495                   = 0.040505
  P(k >= 8) (the treeify threshold)          = 0.00000128
```

Two readings fall out. First, about 83 percent of buckets hold 0 or 1 entry, so the average successful lookup is one comparison — the O(1) claim, quantified. Second, a bucket reaching 8 entries has probability roughly one in 780,000 under a good hash, so treeification is a hostile-input safety net (hash flooding, or a constant `hashCode()`), not a path healthy code ever takes.

### Spliterator Characteristics for Collections

```java
// Spliterator.characteristics() returns an int bitmask of flags.
// These flags tell Stream infrastructure what it can assume about the source.

// SIZED (0x40):     exactly knows its size (estimateSize() == actual size)
// SUBSIZED (0x4000): sub-spliterators after split() also have SIZED
// ORDERED (0x10):   elements have a defined encounter order (maintain that order)
// SORTED (0x4):     elements are sorted; provides Comparator (null = natural order)
// DISTINCT (0x1):   no duplicate elements
// NONNULL (0x100):  no null elements
// IMMUTABLE (0x400): source structure won't change during traversal
// CONCURRENT (0x1000): source supports concurrent modification during traversal

// ArrayList characteristics: SIZED | SUBSIZED | ORDERED
//   - SIZED: ArrayList.size() is exact and cheap
//   - SUBSIZED: after trySplit(), both halves have exact known sizes
//   - ORDERED: encounter order = insertion order
//   Why these matter for parallel streams:
//   - SIZED + SUBSIZED → stream infrastructure can split into exactly equal halves
//     without needing to traverse to count → O(1) split, efficient parallel execution
//   - ORDERED → parallel intermediate results must be assembled in order

// HashMap.KeySet characteristics: SIZED | DISTINCT
//   - NOT ORDERED (iteration order is undefined)
//   - NOT SUBSIZED (after split, sub-spliterators don't have exact size known cheaply)
//   Consequence: parallel stream over a HashMap key set is less efficient to split

// TreeSet/TreeMap characteristics: SIZED | DISTINCT | SORTED | ORDERED
//   - SORTED: enables sorted stream optimizations (e.g., findFirst() returns minimum)
//   - Parallel splitting is O(log n) via tree traversal

// Checking characteristics:
Spliterator<String> sp = list.spliterator();
boolean hasOrdering = sp.hasCharacteristics(Spliterator.ORDERED);

// Custom Spliterator for a database cursor (streaming rows).
// AbstractSpliterator supplies trySplit()/estimateSize() so only tryAdvance is needed.
class ResultSetSpliterator extends Spliterators.AbstractSpliterator<Row> {
    ResultSetSpliterator() {
        // Long.MAX_VALUE = "size unknown"; NONNULL = rows are never null.
        super(Long.MAX_VALUE, Spliterator.NONNULL | Spliterator.ORDERED);
    }
    @Override public boolean tryAdvance(Consumer<? super Row> action) {
        Row row = nextRowOrNull();
        if (row == null) return false;
        action.accept(row);
        return true;
    }
    private Row nextRowOrNull() { /* rs.next() ? map(rs) : null */ return null; }
}
// NOT SIZED: don't know row count without scanning all rows.
// Without SIZED, parallel streams still work -- AbstractSpliterator's trySplit hands
// out geometrically growing fixed-size batches (1024, 2048, ...) -- but the framework
// cannot balance the halves, so parallel speedup is far worse than for an ArrayList.
```

### NavigableMap Operations Depth

```java
TreeMap<Integer, String> map = new TreeMap<>();
// Fill with 1..10
for (int i = 1; i <= 10; i++) map.put(i, "v" + i);

// Point lookups (O(log n)):
map.floorKey(5);    // 5 — greatest key ≤ 5 (inclusive)
map.floorKey(4);    // 4
map.ceilingKey(5);  // 5 — smallest key ≥ 5 (inclusive)
map.lowerKey(5);    // 4 — greatest key < 5 (strictly)
map.higherKey(5);   // 6 — smallest key > 5 (strictly)

// Range views (O(1) to create; O(log n + k) to iterate k elements):
map.headMap(5);              // keys < 5: {1,2,3,4}   (exclusive upper bound)
map.headMap(5, true);        // keys ≤ 5: {1,2,3,4,5} (inclusive upper bound)
map.tailMap(7);              // keys ≥ 7: {7,8,9,10}  (inclusive lower bound)
map.tailMap(7, false);       // keys > 7: {8,9,10}    (exclusive lower bound)
map.subMap(3, 7);            // 3 ≤ key < 7: {3,4,5,6} (inclusive lower, exclusive upper)
map.subMap(3, true, 7, true);// 3 ≤ key ≤ 7: {3,4,5,6,7}

// Range views are live views (mutations reflect in original map):
NavigableMap<Integer, String> sub = map.subMap(3, 7);
sub.put(4, "updated");   // updates the original map too
sub.put(8, "v8");        // throws IllegalArgumentException — outside view range

// Descending navigation:
map.descendingKeySet();     // NavigableSet iterating in reverse order
map.descendingMap();        // NavigableMap with reversed key order

// Practical use: find all events in a time range
TreeMap<Instant, Event> events = new TreeMap<>();
Instant start = Instant.parse("2024-01-01T00:00:00Z");
Instant end   = Instant.parse("2024-02-01T00:00:00Z");
NavigableMap<Instant, Event> january = events.subMap(start, true, end, false);
// O(log n) to find start, then O(k) to iterate k events in range
```

### Sequenced Collections — `SequencedCollection` / `SequencedSet` / `SequencedMap`

Before Java 21 there was no common type for "a collection with a defined encounter order":
`List` had `get(0)`, `Deque` had `getFirst()`, `LinkedHashSet` had neither, and reaching the
*last* element meant `list.get(list.size()-1)` or an iterator drained by hand. JEP 431
(Java 21) added three interfaces and retrofitted them into the existing hierarchy.

```java
// SequencedCollection<E>: addFirst/addLast, getFirst/getLast, removeFirst/removeLast, reversed()
// SequencedSet<E>        extends SequencedCollection<E>, Set<E>  -> reversed() returns SequencedSet
// SequencedMap<K,V>:     putFirst/putLast, firstEntry/lastEntry, pollFirstEntry/pollLastEntry,
//                        reversed(), sequencedKeySet/sequencedValues/sequencedEntrySet

List<Integer> list = new ArrayList<>(List.of(1, 2, 3));
list.getFirst();            // 1   -- replaces list.get(0)
list.getLast();             // 3   -- replaces list.get(list.size() - 1)
List<Integer> rev = list.reversed();   // [3, 2, 1] -- a live VIEW, not a copy
list.addLast(4);
rev;                        // [4, 3, 2, 1] -- the view tracks the source

LinkedHashSet<Integer> set = new LinkedHashSet<>(List.of(1, 2, 3));
set.addFirst(0);            // [0, 1, 2, 3] -- was impossible before Java 21

LinkedHashMap<String, Integer> lru = new LinkedHashMap<>();
lru.putFirst("z", 0);       // insert at the head
lru.firstEntry();           // z=0  -- the LRU entry in an access-ordered map
lru.reversed();             // SequencedMap view in reverse encounter order
```

Retrofit map: `List` and `Deque` implement `SequencedCollection`; `LinkedHashSet` and
`SortedSet` implement `SequencedSet`; `LinkedHashMap` and `SortedMap` implement
`SequencedMap`. `HashMap`/`HashSet` do NOT — they have no encounter order.

Two traps. The mutating methods are `default` implementations that throw
`UnsupportedOperationException` where the operation is meaningless: `List.of(1,2).addFirst(0)`
throws (immutable), and so does `TreeSet.addFirst(x)` (position is dictated by the
comparator, not the caller). And `reversed()` is a view, so writing through it writes
through to the source — copy with `List.copyOf(list.reversed())` if you need a snapshot.

---

## 7. Real-World Examples

- **LRU Cache**: `LinkedHashMap` with `accessOrder=true` + `removeEldestEntry()` override — used in HTTP response caching, DNS caches, browser history.
- **Word frequency count**: `HashMap<String, Integer>` with `merge()` or `getOrDefault()` + `compute()`.
- **Task scheduling**: `PriorityQueue<Task>` or `PriorityBlockingQueue` with custom priority comparator.
- **Sorted query results**: `TreeMap<LocalDate, List<Event>>` for date-range queries with `headMap`/`tailMap`/`subMap`.
- **Enum flag sets**: `EnumSet.of(Permission.READ, Permission.WRITE)` — bit-vector implementation, much faster than `HashSet<Enum>`.

---

## 8. Tradeoffs

| HashMap vs alternatives | When to use |
|------------------------|-------------|
| HashMap | General key-value, O(1) ops |
| LinkedHashMap | Preserve insertion/access order, LRU |
| TreeMap | Sorted keys, range queries |
| EnumMap | Enum keys — fastest possible, array-backed |
| IdentityHashMap | Reference equality for keys (rare) |
| WeakHashMap | Keys GC'd when no strong ref — caches |
| ConcurrentHashMap | Thread-safe, high-throughput |

---

## 9. When to Use / When NOT to Use

**Use `ArrayList`** (almost always for lists): O(1) random access, cache-friendly array traversal.

**Use `LinkedList`** only when: frequent O(1) insertions/deletions at the head/tail and you will NOT do random access. Even then, `ArrayDeque` is usually better.

**Use `ArrayDeque`** instead of `Stack` (synchronized, legacy) and `LinkedList` as a Deque (pointer overhead).

**Use `TreeMap`** when you need sorted traversal or range queries (`headMap`, `tailMap`, `floorKey`, `ceilingKey`).

**Use `EnumSet`/`EnumMap`** whenever keys are enums — they are backed by bit vectors/arrays and are 5-10× faster than `HashSet`/`HashMap` for enum keys.

**Do NOT use `LinkedList`** for: indexed access (`get(i)`), iteration where cache behavior matters, or as a `Queue` when `ArrayDeque` would do.

---

## 10. Common Pitfalls

### War Story 1: HashMap with bad hashCode() → O(n) before Java 8
A team deployed a class used as a HashMap key whose `hashCode()` always returned a constant (a common "always failing" hashCode). Before Java 8, this created a single linked list bucket of length n for all entries — O(n) lookup. Production performance degraded to unusable under load. Fix: correct `hashCode()` with field distribution [Effective Java Item 11: "Always override hashCode when you override equals"]; in Java 8+, treeification at bucket size 8 mitigates to O(log n) but it's still much worse than O(1).

### War Story 2: ConcurrentModificationException in production
A service iterated a `List` and called `list.remove()` inside the loop. In testing it worked, because only the second-last element was removed, and then the loop ends before the next check. In production, the iterator's `modCount` check triggered `ConcurrentModificationException`. **Fix**: use `Iterator.remove()`, `removeIf()`, or collect to-remove items and bulk-remove after iteration.

<!-- clip remove-trips-the-cursor-check -->

### War Story 3: `List.of()` null element
A team migrated from `Arrays.asList()` to `List.of()`. `Arrays.asList()` allows null elements; `List.of()` does not — throws `NullPointerException` on null. Production code that built lists with possible null elements started failing. **Fix**: use `ArrayList` or filter nulls before `List.of()`.

### War Story 4: `toMap()` in Collectors with duplicate keys
```java
// Throws IllegalStateException if two persons have the same department as key
Map<String, Person> byDept = people.stream()
    .collect(Collectors.toMap(Person::getDept, Function.identity()));
// Fix: provide merge function
.collect(Collectors.toMap(Person::getDept, Function.identity(), (a,b) -> a));
```

### War Story 5: a `WeakHashMap` keyed by `Integer` or `LocalDate`
A cache keyed `WeakHashMap<Integer, Session>` never evicted ids from -128 to 127: those boxes come from the `Integer` cache, which keeps them strongly reachable forever, so the weak keys never clear. Under JEP 401 (Value Objects, JDK 28 preview with `--enable-preview`) the boxes and `java.time` types such as `LocalDate` and `Duration` are value classes, and creating a `Reference` to a value object throws `IdentityException`, so the same `put` fails at run time; `javac` has warned about value-based classes in these APIs since JDK 25. **Fix**: key a `WeakHashMap` only by identity objects whose lifetime you control (a session or class-loader object), and use a size- or time-bounded cache for value keys.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `Collections.frequency()` | Count occurrences in a collection |
| `Collections.sort()` / `List.sort()` | Sort (TimSort, stable, O(n log n)) |
| `Collections.binarySearch()` | O(log n) binary search on sorted lists |
| `Map.getOrDefault()` | Null-safe get with default |
| `Map.computeIfAbsent()` | Get or compute and store |
| `Map.merge()` | Get, apply function, store result |
| `Collections.synchronizedList/Map` | Legacy thread-safe wrappers (prefer JUC) |

---

## 12. Interview Questions with Answers

**Q1: How does HashMap handle collisions internally?**
**Short:** HashMap chains colliding keys in a bucket as a linked list, treeifying it into a red-black tree past 8 entries.

When two keys hash to the same bucket, HashMap stores them as a linked list (chain) within that bucket. Each node has `(key, value, hash, next)`. On `get(key)`, it computes the bucket index, then traverses the chain comparing `hash` and `key.equals()`. In Java 8+, when a bucket's linked list exceeds 8 entries, it converts to a red-black tree (treeification), reducing worst-case lookup from O(n) to O(log n).

**Q2: What is treeification and when does it happen?**
**Short:** Treeification converts a bucket's linked list into a red-black tree once its chain exceeds 8 entries at capacity 64+.

Treeification converts a HashMap bucket's linked list into a red-black tree. Triggered when a single bucket's chain length exceeds `TREEIFY_THRESHOLD = 8` AND the table capacity is at least `MIN_TREEIFY_CAPACITY = 64` (otherwise resize instead). The tree reverts to a linked list when size drops below `UNTREEIFY_THRESHOLD = 6`. TreeNodes are larger than regular Nodes (more fields for tree pointers), so only high-collision buckets pay the overhead.

**Q3: How does HashMap resize without losing entries?**
**Short:** Java 8 resize splits each bucket by checking one bit, (hash & oldCapacity), with no re-hashing needed.

When `size > capacity * loadFactor` (default: 0.75), the table doubles in size. Java 8 uses a clever bit-split: for each entry, check `(hash & oldCapacity)`. If 0, the entry stays in the same bucket index. If 1, the entry moves to `oldIndex + oldCapacity`. This requires only a bit check per entry (no re-hashing) and naturally splits the chain into two groups placed in the two new buckets.

**Q4: What is the load factor and how does it affect HashMap performance?**
**Short:** The load factor sets when HashMap resizes, trading memory for collision rate at its default of 0.75.

Load factor determines when resize triggers: resize when `size / capacity > loadFactor`. Default 0.75 balances space vs time: too low (e.g., 0.5) wastes memory (frequent resize, sparse table); too high (e.g., 0.9) increases collision probability, degrading O(1) to O(n) in worst case. Increasing load factor reduces memory but increases average chain length. For known-size maps where no resize is desired, use `new HashMap<>(initialCapacity, 1.1f)` after computing the right capacity.

**Q5: Why is HashMap not thread-safe and what can happen under concurrent access?**
**Short:** Concurrent HashMap puts can lose updates or, pre-Java 8, loop forever on a resize-corrupted bucket cycle.

HashMap has no synchronization. Two concurrent `put()` calls can cause: (1) Lost update: both threads read `size`, both increment to same value, one increment is lost. (2) In Java 6/7: concurrent resize creates a cycle in a bucket's linked list → infinite loop in `get()`. (3) Visibility: one thread's write is not visible to another without happens-before. Use `ConcurrentHashMap` for any shared HashMap; it uses CAS for empty buckets and per-bucket synchronization for collisions.

**Q6: How does LinkedHashMap implement an LRU cache?**
**Short:** LinkedHashMap implements LRU by moving accessed entries to the list tail and evicting the head via removeEldestEntry.

In `accessOrder=true` mode, every `get()` moves the accessed entry to the tail of a doubly-linked list overlay (in addition to its bucket). The head is always the least-recently-used entry. Override `removeEldestEntry(Map.Entry eldest)` to return `true` when `size() > maxSize` — `LinkedHashMap` will automatically remove the head entry (LRU) on each new `put()`. This gives an O(1) LRU cache with minimal code.

**Q7: What is the difference between TreeMap and HashMap?**
**Short:** HashMap gives O(1) unordered access, while TreeMap gives O(log n) access with keys kept in sorted order.

HashMap: O(1) average get/put/remove via hash table; unordered. TreeMap: O(log n) get/put/remove via red-black tree; keys maintained in sorted order (natural or by Comparator). TreeMap implements `NavigableMap` with `floorKey`, `ceilingKey`, `headMap`, `tailMap`, `subMap` — essential for range queries. Use HashMap for raw performance; TreeMap for sorted traversal or range lookups.

**Q8: Why is ArrayList preferred over LinkedList in most cases?**
**Short:** ArrayList wins on random access, cache locality, and per-element memory over LinkedList in nearly every case.

(1) Random access: ArrayList O(1), LinkedList O(n). (2) Cache locality: ArrayList stores elements contiguously in memory — CPU cache prefetch works well; LinkedList nodes scattered in heap — cache misses on traversal. (3) Memory: a `LinkedList.Node` has three reference fields (`prev`, `next`, `item`) on top of the object header — `8 (mark) + 4 (class ptr) + 4 + 4 + 4 = 24 bytes` with today's default 12-byte header, and `8 (compact header) + 4 + 4 + 4 = 20 bytes` rounded up to **24 bytes** under `-XX:+UseCompactObjectHeaders` (JEP 519/534) — the 4 header bytes saved get fully absorbed by alignment padding, so this particular node gets *zero* smaller either way, unlike `ArrayList`'s flat 4B per element reference. Only use LinkedList when you need O(1) insertions at both ends AND never need random access — and even then, `ArrayDeque` is usually better.

**Q9: What is fail-fast iteration and what causes ConcurrentModificationException?**
**Short:** A collection's modCount changes on structural modification, and a mismatched iterator throws ConcurrentModificationException.

Collections track structural modifications with `modCount`. The iterator captures `modCount` at creation (`expectedModCount`). Before each `next()`, it checks `modCount == expectedModCount`. If the collection was structurally modified outside the iterator (add/remove), `modCount` changed, and `ConcurrentModificationException` is thrown. Fix: use `Iterator.remove()` to remove during iteration; use `removeIf()` (Java 8); or copy the collection before iterating.

**Q10: How does HashSet work internally?**
**Short:** HashSet is a thin wrapper over a HashMap whose values are all one shared dummy PRESENT object.

`HashSet<E>` is backed by a `HashMap<E, Object>` where all values are a single shared dummy object (`PRESENT = new Object()`). `add(e)` calls `map.put(e, PRESENT)`. `contains(e)` calls `map.containsKey(e)`. `remove(e)` calls `map.remove(e)`. All O(1) average complexity. `LinkedHashSet` is backed by `LinkedHashMap`; `TreeSet` is backed by `TreeMap`. They are thin wrappers — all behavior (null handling, load factor, treeification) follows the backing map.

**Q11: What is the difference between `List.of()` and `new ArrayList()`?**
**Short:** List.of() creates a null-hostile immutable list, while new ArrayList() creates a mutable, null-tolerant one.

`List.of()` (Java 9): creates an immutable list backed by a compact internal structure (array for small sizes, no `ArrayList` overhead). Cannot add/set/remove — throws `UnsupportedOperationException`. Does not allow null elements. `new ArrayList<>()` creates a mutable list. Use `List.of()` for constant lists, API return values you don't want modified; use `ArrayList` when mutation is needed.

**Q12: When would you use EnumMap and EnumSet?**
**Short:** EnumMap indexes by ordinal in a plain array, and EnumSet packs enum membership into a single long bitmask.

`EnumMap<K extends Enum, V>`: all keys are enum constants → backed by a plain array indexed by ordinal. O(1) all operations with virtually zero overhead; iteration in declaration order. Use whenever the key type is an enum — it's 5–10× faster than `HashMap` for this use case. `EnumSet`: bit-vector backed — an `EnumSet` with up to 64 enums fits in a single `long` bitmask. `contains`, `add`, `remove` are `&`, `|`, `& ~` bitmask operations. Fastest possible set for enums; use for permission/flag sets.

**Q13: What is the initial capacity of HashMap and why does it matter for performance?**
**Short:** Setting the right initial capacity for a known entry count avoids the O(n) cost of repeated resizes.

Default initial capacity is 16. If you know the expected number of entries N, set initial capacity to `N / loadFactor + 1` (e.g., 100 entries: `100 / 0.75 + 1 ≈ 134`, round up to power of 2 = 256). Providing correct initial capacity avoids multiple expensive resize operations. Each resize is O(n): allocate new array, rehash/redistribute all entries. In tight loops inserting many entries, this matters — a HashMap loaded to 10,000 entries from default 16 resizes ~10 times.

**Q14: Why is 0.75 the default load factor for `HashMap`?**
**Short:** 0.75 balances Poisson-distributed bucket occupancy so lookups average about one comparison per bucket.

The JDK javadoc calls 0.75 "a good tradeoff between time and space costs", and the source backs it with a Poisson analysis of bucket occupancy. Under a good hash the number of entries per bucket is Poisson-distributed with mean α, so at α = 0.75 the mean is 0.75 entries per bucket and about 1.4 per *non-empty* bucket — one comparison per successful lookup, the O(1) claim quantified. The HashMap source comment uses α ≈ 0.5 (the time-average occupancy, since a table sits between half-full and 0.75-full across a resize cycle) and publishes P(bucket holds 8) = 0.00000006; evaluated at the threshold α = 0.75 it is ~1.2×10⁻⁶. Either way treeification is a hostile-input safety net, not a path a healthy hash takes. Too low (e.g. 0.5): more memory wasted, more frequent resizes. Too high (e.g. 0.9): more collisions, longer chains, O(n) degradation.

**Q15: What Spliterator characteristics does `ArrayList` have, and why do they matter for parallel streams?**
**Short:** ArrayList's SIZED, SUBSIZED, and ORDERED Spliterator traits let parallel streams split work in O(1).

`ArrayList`'s `Spliterator` has three characteristics: `SIZED` (knows exact size via `size()` in O(1)), `SUBSIZED` (sub-spliterators after `trySplit()` also have exact known sizes), and `ORDERED` (encounter order = insertion order). These matter for parallel streams because: (1) `SIZED + SUBSIZED` allow the stream framework to split into exactly equal halves at O(1) cost — each half has known size without traversal. This enables efficient work-stealing in `ForkJoinPool`. (2) Without `SIZED`, splitting would require traversal to count elements. (3) `ORDERED` means the final result must preserve encounter order, which adds merge overhead in parallel — sometimes removing ordering (via `.unordered()`) improves parallel performance.

**Q16: How does `ConcurrentHashMap` achieve thread safety in Java 8+, and how does it differ from the old segment design?**
**Short:** Java 8's ConcurrentHashMap locks per-bucket via CAS and synchronized bin heads, replacing Java 7's fixed segment locks.

Java 7's `ConcurrentHashMap` used segment-level locking: the map was divided into ~16 segments, each a separately-locked sub-map, so concurrency was capped at the segment count. Java 8 rewrote it to lock at the *bucket (bin) level*: writes use a CAS to install the first node in an empty bin (lock-free for the common case) and `synchronized` on the *bin's head node* only when a bin already has entries, so threads contend only when they hit the same bin. Reads are fully lock-free because nodes' `val` and `next` fields are `volatile`. `size()` is maintained via a striped counter (`baseCount` + a `CounterCell[]` array, the same idea as `LongAdder`) to avoid a single hot field. The practical upshot: concurrency now scales with the number of buckets, not a fixed 16, and reads never block — but `size()`/`isEmpty()` are approximate under concurrent mutation, and there is no map-wide lock you can hold.

**Q17: Why must `compareTo`/`Comparator` be consistent with `equals` for `TreeMap`/`TreeSet`, and what breaks if it isn't?**
**Short:** TreeMap and TreeSet identify elements solely by comparator, so an equals-inconsistent comparator silently drops entries.

`TreeMap` and `TreeSet` locate elements *solely* by the comparator/`compareTo`, never by `equals` — two keys are "the same" iff `compare` returns 0. If the ordering is inconsistent with `equals` (e.g. a `Comparator` that compares only by one field while `equals` compares more), the collection still works but *violates the `Set`/`Map` contract*: it may treat two `equals`-distinct objects as duplicates (dropping one), or `contains`/`get` may fail to find an element that is `equals` to a stored one because the comparator routes the search down a different branch. The classic bug is a `TreeSet` with a comparator on, say, length only — adding two different strings of the same length silently keeps just one. Guidance: make natural ordering consistent with `equals` (as `String`, `Integer` etc. do), and only deliberately diverge when you understand you are redefining "equal" for that sorted structure.

**Q18: What is a fail-fast iterator and how does it differ from a fail-safe (weakly consistent) iterator?**
**Short:** A fail-fast iterator throws on a changed modCount, while a fail-safe iterator tolerates concurrent modification silently.

A fail-fast iterator throws `ConcurrentModificationException` as soon as it notices the collection was structurally modified behind its back. The mechanism is a `modCount` field on the collection that increments on every structural modification; the iterator captures it at creation and each `next()`/`remove()` compares its expected count against the live one, throwing immediately if they differ — including in single-threaded code where you modified the collection directly rather than through the iterator. It is a best-effort *bug detector*, not a thread-safety guarantee (the check is unsynchronized). A fail-safe / weakly consistent iterator (on `ConcurrentHashMap`, `CopyOnWriteArrayList`, etc.) never throws CME: it iterates over a snapshot or the live structure with no modCount check, so it may or may not reflect concurrent modifications but tolerates them. The common trap is removing from a list inside a for-each loop and getting a CME — the fix is `Iterator.remove()`, `removeIf`, or a concurrent collection.

**Q19: Which collections allow null keys and null values, and why does `ConcurrentHashMap` forbid both?**
**Short:** ConcurrentHashMap bans null because a returned null value would be indistinguishable from a missing key under concurrency.

`HashMap` allows exactly one null key plus any number of null values; `ConcurrentHashMap` and `Hashtable` reject null for both and throw `NullPointerException`. In `HashMap` the null key hashes to 0 and always lives in bucket 0. `TreeMap` accepts a null key only if its `Comparator` tolerates one — natural ordering calls `compareTo` and throws. `List.of`/`Map.of` are null-hostile entirely. The reason `ConcurrentHashMap` bans null is ambiguity: `get()` returns `null` for an absent key, so a stored null value would be indistinguishable from "not present", and the usual `containsKey()` disambiguation is unsound under concurrency because the mapping can change between the two calls. Practical consequence: swapping `HashMap` for `ConcurrentHashMap` in code that stored null values converts a silent lookup into an NPE at the `put` site — use a sentinel value instead.

**Q20: What did Sequenced Collections (Java 21, JEP 431) add, and is `reversed()` a view or a copy?**
**Short:** Java 21's SequencedCollection adds uniform first/last/reversed methods, and reversed() returns a live view, not a copy.

Java 21 added `SequencedCollection`, `SequencedSet` and `SequencedMap`, giving every ordered collection one uniform first/last/reversed API. `SequencedCollection` declares `addFirst`/`addLast`, `getFirst`/`getLast`, `removeFirst`/`removeLast` and `reversed()`; `SequencedMap` adds `putFirst`/`putLast`, `firstEntry`/`lastEntry` and `pollFirstEntry`/`pollLastEntry`. `List` and `Deque` were retrofitted onto `SequencedCollection`, `LinkedHashSet` and `SortedSet` onto `SequencedSet`, `LinkedHashMap` and `SortedMap` onto `SequencedMap`; `HashMap`/`HashSet` are excluded because they have no encounter order. `reversed()` returns a live **view**, not a copy — mutating the source is visible through it and writes through it reach the source, so take `List.copyOf(list.reversed())` when you need a snapshot. The mutators are `default` methods that throw `UnsupportedOperationException` where they make no sense: on an immutable `List.of(...)` and on a `SortedSet`, whose position is dictated by the comparator.

**Q21: Why does `Collectors.toMap` throw a `NullPointerException` on a null value, and what do you use instead?**
**Short:** Every toMap overload rejects null values, so use the three-argument collect with HashMap::new when a mapped value can legitimately be null.

All four `toMap` overloads reject a null value even though the `HashMap` they build would accept it. The two-argument form calls `Objects.requireNonNull` on the mapped value before `putIfAbsent`; the overloads that take a merge function accumulate with `map.merge(k, v, f)`, and `Map.merge` requires a non-null value because it reserves `null` — returned from the remapping function — to mean "remove the mapping". Only `toUnmodifiableMap` documents the rejection, so the other forms fail at runtime with an NPE whose stack trace points inside `Collectors` rather than at your lambda. That also disqualifies `merge` as the workaround. The fix is the three-argument `collect`, which puts directly into a supplied map: `people.stream().collect(HashMap::new, (m, p) -> m.put(p.dept(), p.manager()), HashMap::putAll)`. Better still, do not store null values at all — a sentinel or an empty collection keeps a `null` return unambiguous and keeps the code portable to `ConcurrentHashMap`, which bans null outright.

**Q22: What does a 1-million-entry `HashMap<Integer,Integer>` actually cost in memory, and how does that change with compact object headers?**
**Short:** About 69 MiB by default today, dropping to about 61 MiB (11% less) once compact object headers are on.

Three pieces make up the footprint: the `Node<K,V>` objects (one `int` hash plus three references), the boxed `Integer` key and value per entry, and the shared bucket array. With today's default 12-byte object header, a `Node` is `8+4+4+4+4+4 = 28` bytes rounded up to `32`; a boxed `Integer` is `8+4+4 = 16` bytes with no padding. At 1,000,000 entries that is `(32+16+16) × 1,000,000 = 64,000,000` bytes (~61.04 MiB) of entries, plus a `2,097,152`-slot table (next power of two above `1,000,000 / 0.75`) at 4 bytes a slot, ~8.00 MiB — about **69.03 MiB** total. Under `-XX:+UseCompactObjectHeaders` (JEP 519, Java 25, opt-in; JEP 534 makes it the *default* from Java 27), the 8-byte header shrinks `Node` to `8+4+4+4+4 = 24` bytes exactly — no padding needed, a real 8-byte-per-entry saving — but the boxed `Integer` stays at 16 bytes (`8+4 = 12` rounds back up to 16), because alignment fully absorbs the header's saving there. The entries subtotal drops to `56,000,000` bytes (~53.41 MiB), the table is unchanged, and the total falls to about **61.41 MiB — roughly 11% smaller**, with every byte of that saving coming from the `Node` objects alone. Do not trust either figure without checking: run **JOL** (`ClassLayout.parseClass(HashMap.Node.class).toPrintable()`) against the actual JVM and flags in production.

---

## 13. Best Practices

1. **Use `HashMap` by default** for key-value; switch to `TreeMap` only when sorted order is needed.
2. **Override both `equals()` and `hashCode()`** for HashMap keys — IDE can generate these [Effective Java Item 10: "Obey the general contract when overriding equals"].
3. **Specify initial capacity** for large maps to avoid resize: `new HashMap<>(expectedSize * 2)`.
4. **Use `computeIfAbsent()`** for lazy initialization in maps (atomic in `ConcurrentHashMap`).
5. **Prefer `ArrayDeque` over `Stack` and `LinkedList`** as a queue/deque.
6. **Use `EnumSet`/`EnumMap`** when keys are enums.
7. **Use `List.of()` / `Set.of()` / `Map.of()`** for known-at-construction-time immutable collections.
8. **Use `Collections.unmodifiableList()` only as a defensive view** — not as a true immutable collection.
9. **Use `removeIf()`** instead of iterating and removing — cleaner and avoids `ConcurrentModificationException`.
10. **Monitor `ConcurrentHashMap` `size()`** — it's approximate; use carefully in capacity-tracking logic.

---

## 14. Case Study

### A Bounded LRU HTTP Response Cache at 50k req/sec

**Scenario.** An API gateway caches HTTP responses for hot endpoints, serving **50,000 req/sec** per instance. The cache must be bounded (fixed memory budget, ~200k entries) and evict the least-recently-used entry on overflow. The implementation evolved through three stages as load grew, each fixing the bottleneck of the previous one.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    s1["Stage 1: HashMap"] -->|"no eviction"| oom["unbounded growth -> OOM"]
    s1 -.->|"evolves to"| s2["Stage 2: LinkedHashMap (access-order)"]
    s2 -->|"correct LRU"| lock["single lock -> 12k ops/sec ceiling"]
    s2 -.->|"evolves to"| s3["Stage 3: ConcurrentHashMap +\nConcurrentLinkedDeque"]
    s3 -->|"sharded, lock-free reads"| fast["85k ops/sec on 8 cores"]

    class s1,s2,s3 req
    class oom lossN
    class lock mathOp
    class fast train
```

#### Stage 2 — `LinkedHashMap` access-ordered with `removeEldestEntry`

```java
// Access-ordered LinkedHashMap evicts the LRU entry automatically.
public final class LruCache<K, V> extends LinkedHashMap<K, V> {
    private final int capacity;
    public LruCache(int capacity) {
        super(capacity, 0.75f, /* accessOrder = */ true);   // true => LRU, not insertion
        this.capacity = capacity;
    }
    @Override protected boolean removeEldestEntry(Map.Entry<K, V> eldest) {
        return size() > capacity;     // evict head (least recently used) when over budget
    }
}
```

This is correct but **not thread-safe**: even a `get` mutates the access-order linked list, so reads need write-level synchronization.

```java
// BROKEN at scale: one global lock serializes every read AND write.
Map<K, V> cache = Collections.synchronizedMap(new LruCache<>(200_000));
// Illustrative: ~12,000 ops/sec ceiling on 8 cores -- threads queue on the monitor.
```

#### Stage 3 — `ConcurrentHashMap` + `ConcurrentLinkedDeque` for ordering

```java
// FIX: lock-free reads via ConcurrentHashMap; recency tracked in a concurrent deque.
public final class ConcurrentLruCache<K, V> {
    private final int capacity;
    private final ConcurrentHashMap<K, V> map = new ConcurrentHashMap<>();
    private final ConcurrentLinkedDeque<K> recency = new ConcurrentLinkedDeque<>();

    public ConcurrentLruCache(int capacity) { this.capacity = capacity; }

    public V get(K key) {
        V v = map.get(key);                 // lock-free read
        if (v != null) { recency.remove(key); recency.addLast(key); }  // mark recent
        return v;
    }
    public void put(K key, V value) {
        if (map.put(key, value) == null) recency.addLast(key);
        while (map.size() > capacity) {     // evict LRU from the head
            K eldest = recency.pollFirst();
            if (eldest != null) map.remove(eldest);
        }
    }
}
```

Illustratively **~85,000 ops/sec on 8 cores** — a 7x gain over the synchronized `LinkedHashMap`, because reads no longer contend on a single monitor. (Figures are for this scenario; measure your own with JMH.) (Production systems use Caffeine, which sharded LRU with ring buffers reaches millions of ops/sec; this shows the principle.)

#### Throughput across the three stages (8 cores, 200k-entry cache)

```
  Stage                              Reads/sec    Writes/sec   Notes
  HashMap (unsynchronized)           N/A          N/A          corrupts -> unusable concurrently
  synchronizedMap(LinkedHashMap)     ~12,000      ~12,000      single monitor = global serialization
  ConcurrentHashMap + Deque          ~85,000      ~70,000      lock-free reads, per-bin write CAS
```

The `recency.remove(key)` on every read is the cost in stage 3 (O(n) on a deque). Caffeine avoids it by buffering access events and replaying them asynchronously, decoupling the read path from LRU bookkeeping entirely — the reason a production cache should use it rather than this hand-rolled version. The hand-rolled one is shown to expose *why* the concurrent structures matter.

#### Sizing the backing table to avoid resize churn

```java
// HashMap doubles its table when size > capacity * loadFactor (default 0.75).
// For 200k expected entries the table must exceed 200_000 / 0.75 = 266_667 slots,
// so the smallest safe power of two is 2^19 = 524_288 (2^18 = 262_144 is too small).
//
// The two constructors do NOT take the same argument:
//   new HashMap<>(n)           -> n is the CAPACITY; you divide by the load factor.
//   new ConcurrentHashMap<>(n) -> n is the EXPECTED SIZE; the constructor already
//                                 computes tableSizeFor(1 + n / 0.75) for you.
Map<K, V> map = new HashMap<>(524_288);             // capacity, pre-divided by hand
Map<K, V> chm = new ConcurrentHashMap<>(200_000);   // expected size -> also 2^19 table
// Either way: ~15 doublings and ~393k entry re-placements avoided during warm-up.
```

**Put simply.** "Pre-sizing means picking a capacity whose 0.75 threshold already sits above the number of entries you will ever store, so the table never doubles and never re-places a single entry."

The reason to do the arithmetic rather than eyeball it is that capacity is rounded up to a power of two, and a power of two that *looks* big enough can still have a threshold below your target — which costs you a full resize at the very end of warm-up, the worst possible moment.

| Symbol | What it is |
|--------|------------|
| `expected` | Entries the map will eventually hold — 200,000 here |
| `loadFactor` | Fullness allowed before doubling; 0.75 default |
| `expected / loadFactor` | Smallest capacity whose threshold clears `expected` |
| `tableSizeFor(...)` | JDK helper rounding that up to the next power of two |
| `threshold` | `capacity * loadFactor` again — the number that must beat `expected` |

**Walk one example.** Sizing for the 200,000-entry cache:

```
  expected / loadFactor = 200,000 / 0.75 = 266,666.7

  candidate capacities (powers of two):
    2^18 = 262,144   threshold = 196,608   < 200,000   -> still resizes once
    2^19 = 524,288   threshold = 393,216   > 200,000   -> never resizes

  Cost of NOT pre-sizing, starting from the default capacity 16:
    16 -> 32 -> 64 -> ... -> 524,288          = 15 doublings
    entries copied = 12 + 24 + 48 + ... + 196,608
                   = 12 x (2^15 - 1)          = 393,204 entry re-placements

  Pre-sized to 2^19: 1 allocation, 0 entries copied.
```

Note the shape of that sum: the final resize alone moves 196,608 entries, half the total. Geometric growth means the last doubling always costs about as much as every earlier doubling combined, so "it only resizes a handful of times" understates the pain — the handful is back-loaded onto the moment the cache is nearly warm.

### Common Pitfalls (production war stories)

**1. Poor `hashCode()` degraded the HashMap to O(n).** Cache keys used a custom object whose `hashCode()` returned a constant. All entries collided into one bucket; with Java 8's treeification the bucket became a red-black tree (O(log n)) but still far slower than O(1), and lookups under load spiked p99 to 40ms. The default load factor 0.75 cannot help when every key hashes identically — fix the `hashCode()`.

**2. `ArrayList` resized repeatedly in a tight loop.** A response-assembly loop did `new ArrayList<>()` then added ~10,000 elements. The default capacity 10 grew by 1.5x each time (~30 reallocations + array copies), wasting CPU on GC. Pre-sizing removed it.

```java
List<Chunk> out = new ArrayList<>();             // BROKEN: ~30 grow-and-copy cycles
List<Chunk> out = new ArrayList<>(expectedSize); // FIX: one allocation
```

**3. `TreeMap` comparator inconsistent with `equals`.** A `TreeMap` keyed by a case-insensitive comparator treated `"Key"` and `"key"` as equal for ordering, but the keys' own `equals` distinguished them. The result: `containsKey("key")` returned `true` for a map that "logically" had `"Key"`, and entries were silently merged — violating the `Comparable`/`Comparator`-consistent-with-`equals` recommendation and producing lost updates.

### Interview Discussion Points

**Why does `LinkedHashMap` with `accessOrder=true` need write-locking even for reads?** A `get` reorders the entry to the tail of the doubly-linked list to record recency. That structural mutation is not safe under concurrent reads, so `Collections.synchronizedMap` (a single lock) is required — which becomes the throughput ceiling.

**Why is `ConcurrentHashMap` faster than a synchronized `LinkedHashMap` for a cache?** `ConcurrentHashMap` uses fine-grained locking (per-bin CAS in Java 8+) so reads are lock-free and writes contend only within a bin, whereas the synchronized map serializes every operation on one monitor.

**What happens in a HashMap bucket when many keys collide?** Up to 8 colliding entries form a linked list (O(n) within the bucket); beyond the treeify threshold (8, with table size >= 64) Java 8+ converts the bucket to a red-black tree for O(log n) worst case. Good `hashCode()` distribution keeps buckets at ~1 entry and lookups at O(1).

**Why pre-size collections?** `ArrayList` grows 1.5x and `HashMap` doubles its table when load exceeds capacity*0.75; each resize copies all elements. Pre-sizing to the expected count avoids repeated reallocation and the resulting GC pressure in hot paths.

**When is `removeEldestEntry` the right LRU mechanism?** For single-threaded or externally-synchronized caches with a hard size bound — it is the simplest correct LRU. For high-concurrency caches it forces a global lock, so you move to a concurrent structure (or Caffeine) instead.

**Why does pre-sizing a HashMap matter for a cache that fills to 200k entries?** The table doubles each time `size > capacity * 0.75`, copying every entry on each resize. Filling to 200k from the default capacity 16 triggers 15 doublings and copies, a measurable warm-up cost and GC spike. Sizing the initial capacity above `expected / loadFactor` removes the resizes entirely.

**What is the cost of tracking recency in `ConcurrentLinkedDeque`?** `remove(key)` is O(n) because the deque is not indexed by key, so the read path pays a linear scan to move an element to the tail. This is the bottleneck that production caches like Caffeine eliminate by buffering reads and applying LRU updates in batches off the hot path.

**Why is `ConcurrentHashMap.size()` only approximate?** Under concurrent mutation the count is maintained across striped counter cells and summed without a global lock, so `size()` reflects a recent-but-not-instantaneous view. For a capacity-bounded cache, treat the eviction check as best-effort rather than an exact invariant.

---

## Related / See Also

- [Java Memory Model](../java_memory_model/java_memory_model.md) — safe publication of collection contents, `volatile` reference semantics
- [Generics & Type System](../generics_and_type_system/generics_and_type_system.md) — bounded type parameters and PECS in generic collection APIs
- [Case Study: LRU Cache](../case_studies/design_lru_cache_java.md) — LinkedHashMap + lock pattern for a production-grade LRU cache
- [Arrays, Strings & Hashing](../../cs_fundamentals/arrays_strings_and_hashing/arrays_strings_and_hashing.md) — hash table fundamentals and collision strategies underlying `HashMap`
- [Trees & Binary Search Trees](../../cs_fundamentals/trees_and_binary_search_trees/trees_and_binary_search_trees.md) — red-black tree mechanics behind HashMap's treeified buckets
