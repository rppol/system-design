# Heaps and Priority Queues

## 1. Concept Overview

A **heap** is a complete binary tree stored in an array that satisfies the **heap property**: every node is ≤ (min-heap) or ≥ (max-heap) its children. This single structural guarantee delivers the best-possible complexity for "find/remove the extreme element": O(log n) for push and pop, O(1) for peek — without the overhead of a fully sorted structure.

A **priority queue** is the abstract data type; a binary heap is its canonical implementation. When an interview asks "use a priority queue," think heap.

---

## 2. Intuition

A heap is like a company org-chart where the CEO is always the most (or least) important person — you can fire the CEO instantly and promote the next best candidate in O(log n) reorganizations, but you never bother sorting the entire org chart.

**Mental model:** Parent ≥ children (max-heap) at every level. The tree is complete so it maps perfectly onto an array with no wasted space.

**Why it matters:** Top-K problems, k-way merge, Dijkstra's shortest path, median of a stream — all rely on the O(log n) push/pop with O(1) peek that heaps provide.

**Key insight:** Building a heap from n elements takes O(n) time, NOT O(n log n). Half the nodes are leaves and cost nothing, a quarter sit one level up and can fall at most 1, an eighth can fall at most 2 — the cost doubles as you climb but the node count halves, and summing that series gives O(n). This surprises almost every interviewer who has not internalized it.

---

## 3. Core Principles

**Complete binary tree:** Every level is full except possibly the last, which is filled left-to-right. This lets you store the tree in a flat array with zero pointer overhead.

**Array index relationships** (1-indexed):
```
parent(i)     = i // 2
left_child(i) = 2 * i
right_child(i)= 2 * i + 1
```

(0-indexed: `parent = (i-1)//2`, `left = 2i+1`, `right = 2i+2`)

**Heap property (min-heap):** `A[parent(i)] ≤ A[i]` for all i > 1. The root is always the minimum.

**Two operations everything is built on:**
- `sift_up` (bubble up): after inserting at the end, swap upward until the heap property is restored — O(log n).
- `sift_down` (heapify down): after removing the root (replace with last element), swap downward with the smaller child — O(log n).

---

## 4. Types / Architectures / Strategies

**Choosing a variant** — start from the requirement, not the data structure; the six subsections below cover each leaf:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q(["choosing a<br/>heap variant"]) --> D1{"repeated min/max<br/>extraction only?"}
    D1 -->|"yes, default"| BIN("Binary Heap<br/>d=2, O(log n)")

    Q --> D2{"push-heavy<br/>workload?"}
    D2 -->|"yes, e.g. Dijkstra<br/>with decrease-key"| DARY("d-ary Heap<br/>d=4, half the height")

    Q --> D3{"need decrease-key<br/>or delete-by-key?"}
    D3 -->|"production"| IDX("Indexed Heap<br/>heap + hashmap")
    D3 -.->|"theory-only"| FIB("Fibonacci Heap<br/>high constants")

    Q --> D4{"need running<br/>median of a stream?"}
    D4 -->|"yes"| TWO("Two-Heap Pattern<br/>max-heap + min-heap")

    class Q io
    class D1,D2,D3,D4 mathOp
    class BIN base
    class DARY train
    class IDX train
    class FIB frozen
    class TWO req
```

*Binary heap is the default; branch off only when a specific requirement — push-heavy tuning, decrease-key support, or a streaming median — demands one of the other variants below.*

### Binary Heap (d=2)
The default. Push/pop O(log n), peek O(1), build O(n). Stored in a flat array.

### d-ary Heap (d=3,4,…)
Each node has d children, so the tree is shallower: height log_d n instead of log_2 n. That is a straight win for **sift-up**, which does one comparison per level — at d=4 the height is exactly halved (log_4 n = log_2 n / 2), so sift-up does half the comparisons. **Sift-down** gains almost nothing: at every level it finds the smallest of d children (d-1 comparisons) and compares it with the moving item (1 more), so d comparisons per level times log_d n levels. At d=4 that is 4 × log_2 n / 2 = 2 × log_2 n, the same as a binary heap, and for d > 4 it grows. So d=4 pays off when sift-ups outnumber pops (Dijkstra with decrease-key). A heap that is larger than the CPU cache favours larger d, since the d children are adjacent slots and there are fewer levels to load.

### Fibonacci Heap
Amortized O(1) decrease-key and O(log n) delete-min. Theoretically optimal for Dijkstra on dense graphs. Too complex for practical use (high constant factors); covered in algorithms textbooks, not production code.

### Indexed Heap / Heap + HashMap
Augments the heap with a `{value → index}` map so you can decrease-key in O(log n). Used in Dijkstra with decrease-key and in Prim's MST.

### Min-Heap vs Max-Heap
Python's `heapq` functions are min-heap by default. Python 3.14 added max-heap variants: `heapify_max`, `heappush_max`, `heappop_max`, `heappushpop_max`, and `heapreplace_max`. On 3.13 and earlier, simulate a max-heap by negating values: `heapq.heappush(h, -val)`.

### Two-Heap Pattern (Median of Stream)
Maintain a max-heap of the lower half and a min-heap of the upper half, kept balanced. Each heap's root = the median boundary.

---

## 5. Architecture Diagrams

### Binary Min-Heap — Array Layout

```
Heap array (1-indexed):  [_, 1, 3, 2, 7, 5, 9, 4]
                           0  1  2  3  4  5  6  7

Tree view:
                1          ← index 1
              /   \
            3       2      ← indices 2, 3
           / \     / \
          7   5   9   4    ← indices 4, 5, 6, 7

parent(4)=2, parent(5)=2, parent(6)=3, parent(7)=3
left(1)=2, right(1)=3
left(2)=4, right(2)=5
```

**The idea behind it.** "The tree is a lie — there is no tree, only an array, and arithmetic on the index tells you where a node's family lives."

That framing matters because it is *why* heaps are fast in a way balanced BSTs are not. A BST node must store two pointers (16 bytes on 64-bit) and its children sit wherever the allocator dropped them. A heap stores nothing but the payload, and a parent and its children are a few array slots apart — so they tend to land in the same 64-byte cache line.

| Symbol | What it is |
|--------|------------|
| `i` | The array index of the node you are standing on |
| `(i-1)//2` | The parent's index. `//` = integer division, throws away the remainder |
| `2i+1` | The left child's index |
| `2i+2` | The right child's index |
| `n//2` | Index of the first leaf. Everything at or past it has no children |
| `h` | Levels below a node. A leaf has `h = 0`; the root has `h = floor(log2 n)` |

**Walk one example.** The same 7 elements, 0-indexed (this is the layout the code in Section 6 uses):

```
  array:   [ 1,  3,  2,  7,  5,  9,  4 ]
  index:     0   1   2   3   4   5   6

                     1  (i=0)
                   /      \
              (i=1) 3        2  (i=2)
              /   \        /   \
        (i=3) 7    5      9      4
                 (i=4) (i=5)  (i=6)

  i   val   (i-1)//2   parent   2i+1   2i+2   is leaf?
  0    1       -         -        1      2     no
  1    3       0         1        3      4     no
  2    2       0         1        5      6     no
  3    7       1         3        7      8     yes  (7,8 past end)
  4    5       1         3        -      -     yes
  5    9       2         2        -      -     yes
  6    4       2         2        -      -     yes
```

Read the `parent` column against the picture: indices 3 and 4 both report parent 1, and index 1 holds `3` — exactly the node drawn above them. Indices 5 and 6 both report parent 2, holding `2`. The arithmetic reproduces every edge in the drawing without a single pointer being stored. `n//2 = 3` marks the first leaf, which is why `build` in Section 6 starts its loop at `n//2 - 1`.

**Why this addressing scheme, and what breaks without it.** The arithmetic only works if the tree is *complete* — every level full except the last, which fills left to right. Break that invariant (delete from the middle and leave a hole) and index `2i+1` no longer points at a child; it points at garbage, and every subsequent sift silently corrupts the heap rather than raising. That is the failure mode: a heap with a hole does not crash, it just starts returning the wrong minimum. This is exactly why the `pop` in Section 6 moves the *last* element to the root instead of shifting elements down — shifting would be O(n) and holes are not allowed.

### Sift-Down after removing root (replace with last leaf):

<!-- clip last-item-takes-the-top instead -->
```
Step 0: remove 1, put 4 at root
        [_, 4, 3, 2, 7, 5, 9]
                4
              /   \
            3       2
           / \     /
          7   5   9

Step 1: swap 4 with min(3,2)=2 → swap with right child
        [_, 2, 3, 4, 7, 5, 9]
                2
              /   \
            3       4
           / \     /
          7   5   9

Step 2: children of 4 are 9 (index 6). 4 < 9, heap restored.
Result: [_, 2, 3, 4, 7, 5, 9]
```

**Stated plainly.** "A sift can only ever walk straight up or straight down one branch, so it stops after as many steps as the tree has levels — and doubling the data adds exactly one level."

The second half is the part worth internalizing. `O(log n)` is not a vague promise of speed; it is the concrete statement that going from a thousand items to a million — a thousandfold more data — costs you ten extra swaps, not a thousand times more work.

| Symbol | What it is |
|--------|------------|
| `O(log n)` | Cost grows by one step each time `n` doubles |
| `log2 n` | How many times you can halve `n` before reaching 1 |
| `floor(log2 n)` | The heap's exact height — the hard ceiling on swaps per sift |
| `O(1)` | Constant. `peek()` is one array read regardless of `n` |
| `O(n)` | One pass touching every element |

**Walk one example.** Push `0` onto the 8-slot heap from above and count the swaps:

```
  start:  [1, 3, 2, 7, 5, 9, 4]        append 0 at index 7

  step   i    parent=(i-1)//2   compare        action        array after
  ----   --   ---------------   ------------   -----------   ------------------------
   1      7          3          0 < 7          swap          [1,3,2,0,5,9,4,7]
   2      3          1          0 < 3          swap          [1,0,2,3,5,9,4,7]
   3      1          0          0 < 1          swap          [0,1,2,3,5,9,4,7]
   4      0          -          at root        stop          [0,1,2,3,5,9,4,7]

  3 swaps for n = 8.  floor(log2 8) = 3.  The bound is exactly tight here.
```

The index sequence `7 -> 3 -> 1 -> 0` is the whole argument: each step at least halves the index, and an integer can only be halved `log2 n` times before it hits 0. Sift-down is the mirror image — `0 -> 1 -> 3 -> 7`, each step at least doubling — so it obeys the same ceiling.

<!-- clip new-item-climbs-one-branch -->

**What that costs at real scale.** `floor(log2 n)` is the exact worst-case swap count; the `log2 n` column rounded up is the round number quoted in complexity tables:

```
  n            log2 n     height = floor(log2 n)     worst-case swaps per push/pop
  1,000          9.97               9                             9   (~10)
  1,000,000     19.93              19                            19   (~20)
```

**Why this complexity, and the failure mode when you get it wrong.** The tempting alternative to a heap is a sorted list: `peek` becomes O(1) and free, which looks like a win. But insertion becomes O(n) because every later element shifts. At n = 1,000,000 that is 1,000,000 moves per insert instead of 19 swaps — and the operation-count table shows where that lands you: `O(n log n)` total work (20,000,000) becomes `O(n^2)` (10^12). In production this is the classic priority-queue-backed scheduler or rate limiter that tests fine at a thousand queued jobs and falls over at a million: the queue stops draining, latency goes vertical, and the CPU profile shows all time inside `memmove`. Nothing errors — the system just stops keeping up.

### Two-Heap Median Pattern:

```
Stream: 5, 2, 8, 1, 9

lower (max-heap): [5, 2, 1]   root=5     <- lower half, 3 elements
upper (min-heap): [8, 9]      root=8     <- upper half, 2 elements

5 values so far, an ODD count, so the extra element lives in `lower`
and the median is simply lower's root:   median = 5
sorted check:  1, 2, 5, 8, 9   ->   middle value is 5

Now stream a 6th value, 7:

lower (max-heap): [5, 2, 1]   root=5
upper (min-heap): [7, 8, 9]   root=7

EVEN count, sizes equal, so average the two roots:
median = (5 + 7) / 2 = 6.0
sorted check:  1, 2, 5, 7, 8, 9   ->   (5 + 7) / 2 = 6.0
```

The two roots are the only elements the median can depend on: everything in `lower` is ≤ its root and everything in `upper` is ≥ its root, so the boundary between the halves *is* the pair of roots.

<!-- clip two-halves-meet-at-the-middle -->

### Build-Heap O(n) — Heapify from bottom up:

<!-- clip half-the-tree-costs-nothing instead -->
```
Start from last non-leaf = n//2, sift_down each node.

Array: [_, 9, 7, 8, 3, 2, 5, 4]
              9
            /   \
          7       8
         / \     / \
        3   2   5   4

Heapify index 3 (8): 8 > min(children 5, 4)? yes → swap 8 with 4
                     array is now [_, 9, 7, 4, 3, 2, 5, 8]
Heapify index 2 (7): 7 > min(children 3, 2)? yes → swap 7 with 2
                     array is now [_, 9, 2, 4, 3, 7, 5, 8]
Heapify index 1 (9): children are now 2 and 4 (NOT the original 7 and 8 —
                     the two steps above already rewrote them)
                     9 > min(2, 4)? yes → swap 9 with 2, 9 lands at index 2
                     recurse at index 2: children 3 and 7 → swap 9 with 3
                     9 lands at index 4, which is a leaf. Done.

Final: [_, 2, 3, 4, 9, 7, 5, 8]
```

The middle step is the one to read twice: heapify works bottom-up precisely so that when it reaches a node, both of its subtrees are already heaps. That is what makes a single sift-down per node sufficient — and it is why the root's comparison is against `2` and `4`, the values its children hold *after* the lower levels were fixed, not the `7` and `8` the original array started with.

**What the formula is telling you.** "Half the nodes are leaves and cost nothing at all; the nodes that can fall a long way are so rare that the whole thing adds up to `n`, not `n log n`."

This is the single most-asked follow-up on this topic, and the reason it trips people is that the obvious bound is right but loose: there are `n` nodes and each sift-down is `O(log n)`, so `O(n log n)` is a true upper bound — it is just not tight. The tight answer comes from noticing that `log n` is the cost for the *root only*, and almost no node is the root.

| Symbol | What it is |
|--------|------------|
| `h` | Levels *below* a node. Leaves are `h = 0`; the root is `h = floor(log2 n)` |
| `n/2^(h+1)` | How many nodes sit at height `h`. Doubles the height, halves the count |
| `<= h` work | A node at height `h` can fall at most `h` levels — that is all the room there is |
| `sum(h/2^(h+1))` | The per-level total. Converges to `1` as `h` grows |
| `O(n)` | The result: work proportional to the element count, not to `n log n` |

**Walk one example.** The n = 15 heap, level by level:

```
  height   nodes at that height   max fall each   work at this level
  ------   --------------------   -------------   ------------------
    0             8  (leaves)           0                  0     <- half the tree, FREE
    1             4                     1                  4
    2             2                     2                  4
    3             1  (root)             3                  3
                 --                                       --
                 15                                       11

  total work <= 11 swaps.   Naive bound n*log2(n) = 15 * 3.91 = 58.6
```

The pattern is the whole insight: as you climb, the per-node cost goes up by 1 but the node count is cut in half. Halving beats incrementing, so the column shrinks instead of growing. Now the same table at production scale:

```
  height   nodes at that height   work at this level
  ------   --------------------   ------------------
     0            500,000                    0      <- 50.0% of all nodes, zero work
     1            250,000              250,000
     2            125,000              250,000
     3             62,500              187,500
     ...              ...                  ...
    18                  2                   36
    19                  1  (root)           19
                 ----------           ----------
                  1,000,000              999,993

  total work <= 999,993 swaps  ~=  n
  n * log2(n)  =  19,931,569          <- 19.9x more than reality
```

Nine hundred ninety-nine thousand nine hundred ninety-three, against a million elements. The sum really does collapse to `n * 1`. The reason is that `sum over h of h/2^(h+1)` converges to `1` — the tail contributes almost nothing because the deep-falling nodes are exponentially rare.

**Why the contrast with `n` successive pushes is the real point.** Building by pushing one element at a time is genuinely `O(n log n)`, and not for a subtle reason: `push` sifts *up* from a leaf, and leaves are where all the nodes are, so the expensive case is the common case. `build` sifts *down* from internal nodes, and internal nodes are rare. Same data, same heap, opposite distribution of work:

```
  n = 1,000,000

  build-heap (sift DOWN from n//2-1)   ~=      1,000,000 operations
  n successive push() (sift UP)        ~=     20,000,000 operations  <- worst case
                                              ----------
                                              20x difference

  (on RANDOM input the push version is far cheaper than its worst case —
   see Pitfall 1 in Section 10, which measures the real gap and explains why)
```

**The failure mode.** This never announces itself as a bug — both versions are correct and both return a valid heap. It shows up as a startup or batch-load phase that is 20x slower than it needs to be: the service that takes 40 seconds to warm its priority queue instead of 2, blows its readiness-probe deadline, gets killed by the orchestrator, and restarts into the same 40-second load. The `O(n log n)` build is also the reason heapsort's build phase is often mistakenly analyzed as the bottleneck — it is not; the `n` extractions afterward are, and those really are `O(n log n)`.

---

## 6. How It Works — Detailed Mechanics

```python
import heapq
from typing import List, Tuple, Optional

# ─── Binary Min-Heap (manual implementation for understanding) ───────────────

class MinHeap:
    """0-indexed binary min-heap."""

    def __init__(self) -> None:
        self._data: List[int] = []

    def __len__(self) -> int:
        return len(self._data)

    def peek(self) -> int:
        if not self._data:
            raise IndexError("heap is empty")
        return self._data[0]

    def push(self, val: int) -> None:
        self._data.append(val)
        self._sift_up(len(self._data) - 1)

    def pop(self) -> int:
        if not self._data:
            raise IndexError("heap is empty")
        # Swap root with last element, shrink, sift down
        self._data[0], self._data[-1] = self._data[-1], self._data[0]
        val = self._data.pop()
        if self._data:
            self._sift_down(0)
        return val

    def _sift_up(self, i: int) -> None:
        while i > 0:
            parent = (i - 1) // 2
            if self._data[i] < self._data[parent]:
                self._data[i], self._data[parent] = self._data[parent], self._data[i]
                i = parent
            else:
                break

    def _sift_down(self, i: int) -> None:
        n = len(self._data)
        while True:
            smallest = i
            left  = 2 * i + 1
            right = 2 * i + 2
            if left  < n and self._data[left]  < self._data[smallest]:
                smallest = left
            if right < n and self._data[right] < self._data[smallest]:
                smallest = right
            if smallest == i:
                break
            self._data[i], self._data[smallest] = self._data[smallest], self._data[i]
            i = smallest

    @staticmethod
    def build(arr: List[int]) -> "MinHeap":
        """O(n) build — heapify from last internal node upward."""
        h = MinHeap()
        h._data = arr[:]
        n = len(h._data)
        for i in range(n // 2 - 1, -1, -1):   # last non-leaf downward
            h._sift_down(i)
        return h


# ─── Python heapq patterns ───────────────────────────────────────────────────

def top_k_frequent(nums: List[int], k: int) -> List[int]:
    """
    Top K frequent elements — O(n log k).
    Keep a MIN-heap of size k; evict least-frequent when overflow.
    """
    from collections import Counter
    freq = Counter(nums)
    # heap stores (frequency, element); min-heap evicts least frequent
    heap: List[Tuple[int, int]] = []
    for num, cnt in freq.items():
        heapq.heappush(heap, (cnt, num))
        if len(heap) > k:
            heapq.heappop(heap)   # remove the least frequent
    return [num for _, num in heap]


def k_th_largest(nums: List[int], k: int) -> int:
    """
    K-th largest in a stream — O(n log k).
    Min-heap of size k: root = k-th largest element.
    """
    heap: List[int] = []
    for n in nums:
        heapq.heappush(heap, n)
        if len(heap) > k:
            heapq.heappop(heap)
    return heap[0]


def merge_k_sorted_lists(lists: List[List[int]]) -> List[int]:
    """
    K-way merge — O(N log k) where N = total elements.
    Each heap entry: (value, list_index, element_index).
    """
    result: List[int] = []
    heap: List[Tuple[int, int, int]] = []

    for i, lst in enumerate(lists):
        if lst:
            heapq.heappush(heap, (lst[0], i, 0))

    while heap:
        val, li, ei = heapq.heappop(heap)
        result.append(val)
        if ei + 1 < len(lists[li]):
            heapq.heappush(heap, (lists[li][ei + 1], li, ei + 1))

    return result


# ─── Median of a data stream ─────────────────────────────────────────────────

class MedianFinder:
    """
    O(log n) addNum, O(1) findMedian.
    lower: max-heap (negate for Python's min-heap)
    upper: min-heap
    Invariant: len(lower) == len(upper) or len(lower) == len(upper)+1
    """

    def __init__(self) -> None:
        self.lower: List[int] = []   # max-heap via negation
        self.upper: List[int] = []   # min-heap

    def addNum(self, num: int) -> None:
        heapq.heappush(self.lower, -num)          # push to max-heap
        # ensure every lower element ≤ every upper element
        if self.upper and (-self.lower[0]) > self.upper[0]:
            val = -heapq.heappop(self.lower)
            heapq.heappush(self.upper, val)
        # rebalance sizes
        if len(self.lower) > len(self.upper) + 1:
            heapq.heappush(self.upper, -heapq.heappop(self.lower))
        elif len(self.upper) > len(self.lower):
            heapq.heappush(self.lower, -heapq.heappop(self.upper))

    def findMedian(self) -> float:
        if len(self.lower) == len(self.upper):
            return (-self.lower[0] + self.upper[0]) / 2.0
        return float(-self.lower[0])


# ─── Heap sort ───────────────────────────────────────────────────────────────

def heap_sort(arr: List[int]) -> List[int]:
    """
    O(n log n): an O(n) heapify, then n pops at O(log n) each. Not stable.

    Read the space claim carefully — this version is NOT the O(1)-extra-space
    textbook heapsort. It allocates a new n-element list for the result and it
    consumes `arr` in the process (heapify mutates in place, heappop drains it).
    True in-place heapsort builds a MAX-heap and repeatedly swaps the root into
    the slot just past the shrinking heap, so the sorted tail grows inside the
    same array; heapq exposes only a min-heap, so that version has to be written
    by hand using the sift primitives in MinHeap above.
    """
    heapq.heapify(arr)                                     # O(n) — min-heap
    return [heapq.heappop(arr) for _ in range(len(arr))]   # O(n log n)
```

---

## 7. Real-World Examples

**Dijkstra's shortest path:** A min-heap over `(distance, node)` makes greedy expansion O((V+E) log V) vs O(V²) with a naive array. Large route services prepare the road graph first (contraction hierarchies), so each query settles far fewer nodes than plain Dijkstra.

**OS CPU scheduling:** Linux's fair scheduling class keeps runnable tasks in a red-black tree ordered by virtual deadline and picks the next one in O(log n): under EEVDF, the eligible task with the earliest virtual deadline. Note it is a tree rather than a heap precisely because the scheduler must also *remove* an arbitrary task when it blocks, which a bare heap cannot do without a side index.

**Top-K on streaming data:** Apache Flink and Kafka Streams use heap-backed priority queues to maintain top-K counts over tumbling windows without sorting full batches.

**Java PriorityQueue:** Backed by a binary min-heap. Thread-unsafe — use `PriorityBlockingQueue` for concurrent access. Iteration order is NOT sorted.

**Python heapq module:** Module-level functions on a plain list. `heapq.heapify()` builds in O(n). `heapq.nlargest(k, iterable)` uses a size-k min-heap for O(n log k) — faster than sorting when k << n.

**Huffman coding (compression):** Build a priority queue of character frequencies; repeatedly merge the two lowest-frequency nodes. Result is the optimal prefix-free code used in gzip, PNG, JPEG.

**Order book (trading systems):** A min-heap of ask prices and max-heap of bid prices. Match when best bid ≥ best ask. This is the interview model: a plain heap cannot cancel an order in the middle, so real matching engines keep price levels with a FIFO queue of orders at each price (see [Order Books and Matching Engines](../../fintech/order_books_and_matching_engines/order_books_and_matching_engines.md)).

---

## 8. Tradeoffs

| Property | Binary Heap | Sorted Array | BST (balanced) | Fibonacci Heap |
|----------|-------------|--------------|----------------|----------------|
| Push | O(log n) | O(n) | O(log n) | O(1) amortized |
| Pop-min | O(log n) | O(1) | O(log n) | O(log n) amort.|
| Peek-min | O(1) | O(1) | O(log n) | O(1) |
| Decrease-key | O(n) | O(n) | O(log n) | O(1) amortized |
| Build from n | O(n) | O(n log n) | O(n log n) | O(n) |
| Space | O(n) | O(n) | O(n) + ptrs | O(n) + ptrs |
| Cache friendly | Yes (array) | Yes | No (pointers) | No |

**When d-ary heap beats d=2:**
- d=4 gives height log_4(n) = log_2(n)/2 — half as many sift-up steps, and sift-up does one comparison per step, so push comparisons are halved (sift-up dominates in Dijkstra with decrease-key: up to E decrease-keys against V pops).
- Sift-down does not get cheaper in comparisons: d per level (d-1 to find the smallest child, 1 against the moving item), so d=4 and d=2 both need 2 × log_2(n). At d=8 it is 8/3 × log_2(n). The d children are contiguous slots, so a level costs about one cache line, and d=4 has half the levels.

```mermaid
xychart-beta
    title "Heap height = log_d(n) at n = 1,000,000, by branching factor d"
    x-axis "branching factor d" ["d=2", "d=3", "d=4"]
    y-axis "height (sift-up steps)" 0 --> 22
    bar [20, 13, 10]
```

*d=4's height is exactly half of d=2's (log_4(n) = log_2(n)/2, i.e. 10 vs 20 at n=1,000,000) — the concrete payoff behind "d=4 gives half as many sift-up steps" above, which is why push-heavy workloads like Dijkstra with decrease-key favor a larger d.*

---

## 9. When to Use / When NOT to Use

**Use a heap when:**
- You need repeated min/max extraction (Top-K, k-way merge, Dijkstra, Prim)
- You need O(1) peek but O(log n) pop is acceptable
- You are building a priority queue for a scheduler or task runner
- You need the median of a stream (two-heap pattern)
- Build cost matters and you have n elements up-front (O(n) heapify)

**Do NOT use a heap when:**
- You need O(log n) arbitrary lookup/delete by key → use a BST or sorted set
- You need decrease-key frequently on a dense graph → Fibonacci heap (theoretical) or use lazy-deletion pattern
- You need the full sorted order → sort once with O(n log n)
- You need rank queries (k-th element for arbitrary k) → order statistics tree or quickselect O(n)

### Interview Cheatsheet

**Common heap interview patterns:**

| Pattern | Data Structure | Time |
|---------|----------------|------|
| Top-K elements | min-heap size k | O(n log k) |
| K-way sorted merge | min-heap size k | O(N log k) |
| Sliding window maximum | monotonic deque (optimal) / max-heap + lazy delete | O(n) deque, O(n log n) heap |
| Median of stream | two heaps | O(log n) per add |
| Shortest path (sparse) | min-heap + dist[] | O((V+E) log V) |
| Meeting rooms II | min-heap of end times | O(n log n) |

---

## 10. Common Pitfalls

### Pitfall 1: O(n log n) build vs O(n) heapify

```python
# BROKEN: n insertions = O(n log n)
def build_broken(arr):
    h = []
    for x in arr:
        heapq.heappush(h, x)   # each push = O(log n) → total O(n log n)
    return h

# FIX: heapify in-place = O(n)
def build_fixed(arr):
    h = arr[:]
    heapq.heapify(h)           # O(n) — starts from last internal node
    return h
```

The difference is measurable: for n=10^7 elements, heapify runs ~3x faster than n pushes.

**What this actually says.** "You already have all the data, so stop pretending it is arriving one item at a time — heapify the whole array at once and pay `O(n)` instead of `O(n log n)`."

The decision rule is simply whether the data is already in hand. Streaming arrivals must use `push`; there is no choice. A list you already hold should always be `heapify`d.

| Symbol | What it is |
|--------|------------|
| `heapq.heapify(h)` | In-place bulk build. Sifts down from `n//2 - 1`. `O(n)` |
| `heapq.heappush(h, x)` | Add one item, sift up. `O(log n)` worst case |
| `O(n)` vs `O(n log n)` | One pass vs one pass with a `log n` factor on each item |
| `arr[:]` | Full copy — `heapify` mutates in place, so copy first if the caller still needs the original |

**Why the measured gap is 3x and not 20x.** The operation counts predict a 20x difference at n = 10^6, but the wall-clock benchmark shows about 3x. Both are correct, and reconciling them is the genuinely instructive part — `O(log n)` for `push` is a *worst case*, not the typical case on random input:

```
  n = 1,000,000 pushes, counting actual swaps

  input order        total swaps     avg swaps per push
  ----------------   -----------     ------------------
  random              1,279,567             1.28    <- nearly free; most items stop at depth 1
  descending         17,951,445            17.95    <- the O(n log n) bound, fully realized

  build-heap (any order)  ~1,000,000        1.00    <- always
```

On random input a pushed element is usually already larger than its parent, so it stops after one comparison — the average is 1.28 swaps, not 20. That is why the benchmark only shows 3x: you are comparing 1.28M swaps against 1M, plus per-call overhead. **But the worst case is not hypothetical.** Feed the same code a descending sequence — an already-sorted-desc export, a reverse-chronological backlog, timestamps replayed newest-first — and the swap count jumps 14x to 17.95M, landing exactly on the `O(n log n)` bound.

**The failure mode.** This is a latent, data-dependent cliff, which is the worst kind. The build passes load-testing on synthetic random data at 3x, ships, and then one day ingests a sorted file and runs 14x slower than it ever did in staging. Nothing throws; the batch job just misses its window. Using `heapify` removes the variance entirely — its `~n` cost is independent of input order, which is the real reason to prefer it, over and above the average-case speedup.

### Pitfall 2: Max-heap in Python (using the min-heap functions)

```python
# BROKEN: heapq is a MIN-heap; treating it as max-heap without negation
import heapq
nums = [3, 1, 4, 1, 5]
h = nums[:]
heapq.heapify(h)
print(heapq.heappop(h))  # prints 1 (minimum), not 5 (maximum)

# FIX (Python 3.14+): use the max-heap functions
h_max = nums[:]
heapq.heapify_max(h_max)
print(heapq.heappop_max(h_max))  # prints 5

# FIX (Python 3.13 and earlier): negate values
h_neg = [-x for x in nums]
heapq.heapify(h_neg)
print(-heapq.heappop(h_neg))  # prints 5
```

### Pitfall 3: Heap iteration is NOT sorted order

```python
# BROKEN: iterating a heap directly gives heap-order, not sorted order
h = [3, 1, 4, 1, 5]
heapq.heapify(h)
print(list(h))      # [1, 1, 4, 3, 5] — NOT sorted!

# FIX: pop one by one, or use sorted()
result = []
while h:
    result.append(heapq.heappop(h))
print(result)       # [1, 1, 3, 4, 5] — sorted ascending
```

### Pitfall 4: Heap of tuples — comparison on second element when first ties

```python
# Python compares tuples lexicographically.
# If priorities tie, Python compares the next element.
# If the next element is a non-comparable object (e.g., a custom class):
import heapq

class Task:
    def __init__(self, name): self.name = name

h = []
heapq.heappush(h, (1, Task("a")))
heapq.heappush(h, (1, Task("b")))
# TypeError: '<' not supported between instances of 'Task' and 'Task'
# Note WHERE it fires: the SECOND heappush, not a later pop. Sift-up compares
# the incoming tuple against its parent, the priorities tie at 1, and the
# comparison falls through to the Task objects. The heap is already broken at
# insert time, so a "it only fails on pop" mental model will send you hunting
# in the wrong place.

# FIX: use a counter as tiebreaker
import itertools
counter = itertools.count()
heapq.heappush(h, (1, next(counter), Task("a")))
heapq.heappush(h, (1, next(counter), Task("b")))
heapq.heappop(h)   # Works: counter breaks the tie deterministically
```

### Pitfall 5: Trying to remove an arbitrary element — use lazy deletion

```python
# A heap has no "remove this element" operation: finding it is O(n), because
# heap order says nothing about where a non-root value lives. Remember which
# entry of each item is valid and skip the others as they surface. (This is the
# standard fix, not an anti-pattern, see Best Practices. A removed entry keeps
# its memory until it reaches the top.)
import heapq

class LazyHeap:
    def __init__(self):
        self._heap = []
        self._valid = {}            # item -> number of its valid entry
        self._counter = 0

    def push(self, priority: int, item) -> None:
        """Add item. If it is in the heap already, this replaces its priority."""
        self._valid[item] = self._counter
        heapq.heappush(self._heap, (priority, self._counter, item))
        self._counter += 1

    def remove(self, item) -> None:
        del self._valid[item]       # KeyError if absent; pop() skips the entry

    def pop(self):
        while self._heap:
            priority, number, item = heapq.heappop(self._heap)
            if self._valid.get(item) == number:
                del self._valid[item]
                return priority, item
        raise KeyError("pop from empty heap")
```

---

## 11. Technologies & Tools

| Tool | Notes |
|------|-------|
| `heapq` (Python stdlib) | Min-heap on a plain list; O(n) `heapify`, O(log n) push/pop |
| `java.util.PriorityQueue` | Min-heap; `Collections.reverseOrder()` for max-heap; not thread-safe |
| `java.util.concurrent.PriorityBlockingQueue` | Thread-safe PQ; blocking `take()` |
| C++ `std::priority_queue` | Max-heap by default; `std::greater<>` for min-heap |
| Redis Sorted Sets (ZSET) | B+ tree (since 8.12) or skip list (up to 8.10) + hash index; O(log n) add/rank, O(1) score; functionally a PQ |
| `sortedcontainers.SortedList` (Python) | O(log n) add/remove/index — order-statistics tree semantics |

---

## 12. Interview Questions with Answers

**Q1: What is the time complexity of building a heap from n elements?**
**Short:** O(n) — half the nodes are leaves that can't sift at all, and the height-weighted geometric series telescopes to O(n), not O(n log n).
O(n). Calling heapify (sift-down from every internal node) costs O(n) because a node at height h can fall at most h levels, and only about n/2^(h+1) nodes sit at height h — half the nodes are leaves and do zero work, a quarter can fall at most 1, an eighth at most 2. The series sum(h/2^(h+1)) converges to 1, so the total is bounded by n (CLRS states the same bound loosely as 2n). Inserting n elements one by one is O(n log n) in the worst case. This is one of the most commonly mis-stated complexities.

**Q2: Why does Python's heapq.nlargest(k, arr) use a heap instead of sorting?**
**Short:** A size-k min-heap costs O(n log k), cheaper than sorting's O(n log n) whenever k is much smaller than n.
For k << n, maintaining a size-k min-heap costs O(n log k) — you scan all n items but only maintain k items in the heap. Sorting costs O(n log n). When k=1 it is O(n), same as a linear scan. `nlargest` switches internally to `sorted()` only when k ≥ n, so for k close to n call `sorted()` yourself.

**Q3: How do you find the median of a streaming dataset efficiently?**
**Short:** A max-heap for the lower half and a min-heap for the upper half, kept balanced, give O(log n) inserts and O(1) median lookups.
Maintain two heaps: a max-heap `lower` (lower half) and min-heap `upper` (upper half). Keep sizes balanced (differ by at most 1). After each insertion, the median is either the root of `lower` (odd total) or the average of both roots (even total). Each insert is O(log n), each median query O(1).

**Q4: You need to implement Dijkstra. What heap variant should you choose and why?**
**Short:** A binary heap is fine generally; a 4-ary heap halves sift-up comparisons at the same sift-down cost, which helps when decrease-key outnumbers pop.
A binary heap gives O((V+E) log V) with simple implementation — good enough for most graphs. A 4-ary heap halves the sift-up comparisons (height log_4 n = log_2 n / 2, one comparison per level), and sift-down costs the same: 4 comparisons on half as many levels, against 2. Sift-up dominates when you use decrease-key, with up to E decrease-keys for V pops. With lazy deletion each pushed entry is also popped, so the gain is smaller. A Fibonacci heap gives O(E + V log V) theoretically but has huge constants; only worth it for extremely dense graphs where E >> V log V.

**Q5: What is the difference between a heap and a BST?**
**Short:** A heap only guarantees an extreme root with O(n) arbitrary search; a BST keeps full sorted order with O(log n) search when balanced.
A heap only guarantees the root is extreme; arbitrary search is O(n). A BST guarantees full sorted order and supports O(log n) search for any key. Heap push/pop is O(log n) and cache-friendly (array). BST insert/find is O(h), which is O(log n) only while the tree stays balanced, and it is pointer-heavy (cache-unfriendly). Choose heap for priority-queue use cases, BST for sorted-set use cases.

**Q6: How does Java's PriorityQueue behave when you iterate it?**
**Short:** Iteration returns heap-array storage order, not sorted order — you must drain via `poll()` or sort a copy to get sorted output.
Iteration order is NOT sorted. Java's PriorityQueue is backed by a binary heap array; iterating gives heap-storage order, which is not a sorted traversal. To get sorted output you must drain via poll() or copy to an array and sort. This surprises many Java developers who assume the collection is "sorted."

**Q7: A heap's pop() is O(log n). Can you implement a heap that supports O(1) delete-any-element?**
**Short:** No — O(1) isn't achievable, but an indexed heap with a value-to-index hashmap gives O(1) lookup plus O(log n) sift to delete any element.
No — O(1) is not achievable, but O(log n) delete-any is, which is the answer the question is fishing for. In a plain heap, *locating* an arbitrary element is O(n) because heap order tells you nothing about where a non-root value sits. Augment it with a HashMap `{value → index_in_heap_array}` and the lookup becomes O(1); the deletion itself is still logarithmic — swap A[i] with A[last], pop the last, then sift-up *or* sift-down from i, since the replacement may be either too small or too large for that position. This is called an "indexed heap" and is used in Prim's MST and some Dijkstra implementations. The bookkeeping catch: every swap during every sift must also update the map, or the indices go stale and the next delete corrupts the heap.

**Q8: Why is heapsort not used in practice even though it is O(n log n) worst-case?**
**Short:** Heapsort's parent/child jumps are cache-unfriendly, so quicksort's sequential access pattern runs 2-5x faster despite a worse worst case.
Cache performance. Heapsort's access pattern jumps between parent and children in a large array — cache-unfriendly. Quicksort has O(n²) worst case but its sequential access pattern produces fewer cache misses in practice, making it 2–5× faster on real hardware. Introsort (used in C++ std::sort) uses quicksort with heapsort as a fallback to avoid the O(n²) case.

**Q9: You have k sorted lists with a total of N elements. What is the merge complexity and why?**
**Short:** O(N log k) — a size-k min-heap does one pop and one push per output element, each costing O(log k).
O(N log k). Initialise a min-heap with the first element of each list (k elements). Each of the N pops takes O(log k), and each pop is followed by one push (also O(log k)). Total: 2N operations × O(log k) each = O(N log k). Space is O(k) for the heap, O(N) for the output.

**Q10: What does Python's heapq module push to a heap of tuples when priorities are equal?**
**Short:** Tuples compare lexicographically and raise TypeError on an uncomparable second element, so a monotonic counter is inserted to break ties.
Python compares tuples lexicographically — if the first elements tie, it compares the second. If the second element is not comparable (e.g., a custom object without `__lt__`), Python raises TypeError. The standard fix is inserting a monotonically increasing counter as the second element of the tuple, so ties are broken by insertion order without ever reaching the object comparison.

**Q11: Can you use a heap to sort in descending order in O(n log n) with O(1) extra space?**
**Short:** Yes — build a max-heap in-place in O(n), then repeatedly swap the root to the end and sift-down, giving in-place O(n log n) heapsort.
Yes — this is heapsort. Build a max-heap in-place in O(n), then repeatedly swap the root (maximum) with the last element and sift-down on the reduced heap. After n swaps, the array is sorted ascending. For descending: build a min-heap instead. Space is O(1) extra (heapify is in-place).

**Q12: What is the meeting rooms II problem and how does a heap solve it?**
**Short:** Sort by start time and keep a min-heap of active end times; reuse a room when the earliest end time is <= the new start, else open a new one.
Given intervals [start, end], find the minimum number of conference rooms required. Sort by start time. Use a min-heap of end times (one per active room). For each new meeting: if its start ≥ min end-time in the heap, reuse that room (pop and push new end-time). Else open a new room (push). The heap size at the end = answer. O(n log n).

**Q13: How does Python heapq handle duplicate values?**
**Short:** Duplicates work fine — pushing 5 twice pops 5 twice, since the heap property compares by value with no deduplication.
Perfectly fine — Python allows duplicates in a heap and compares by value. The heap property remains consistent. If you push 5 twice, you will pop 5 twice. No deduplication happens.

**Q14: What is the "sliding window maximum" problem and can a heap solve it efficiently?**
**Short:** A max-heap with lazy deletion of out-of-window indices solves it in O(n log n); a monotonic deque is the preferred O(n) alternative.
Given array nums and window size k, find the max in every k-size window. A max-heap can solve it in O(n log n) with lazy deletion: push (value, index), when you pop, discard entries with index < window_start. A monotonic deque solves it in O(n) — preferred. The heap approach is simpler to implement in an interview when optimal complexity is not required.

**Q15: Describe the size-k heap pattern for finding the k-th largest element dynamically.**
**Short:** A single size-k min-heap, not the two-heap median pattern, tracks the k-th largest — its root is the answer after each O(log k) push.
Maintain a min-heap of size k — note this needs one heap, not the two-heap pattern, which solves the running *median* instead. For each new element: push it. If size > k, pop the minimum. The root of the size-k min-heap is the k-th largest element seen so far. Each operation O(log k). This is the basis for LeetCode 703 "Kth Largest Element in a Stream."

**Q16: What happens internally when you call heapq.heappushpop(heap, item) vs heapq.heapreplace(heap, item)?**
**Short:** `heappushpop` pushes then pops the minimum; `heapreplace` pops first then pushes, roughly twice as fast but assumes a non-empty heap.
`heappushpop`: pushes item first, then pops min. Equivalent to push+pop but implemented as one operation (avoids sifting twice when item is already ≤ current min). `heapreplace`: pops min first, then pushes item — assumes heap is non-empty. `heapreplace` is faster than a pop+push pair by roughly a factor of 2. Use `heapreplace` in the k-largest window pattern.

**Q17: In Dijkstra's algorithm, why do we "lazy delete" stale heap entries rather than updating them in place?**
**Short:** Since `heapq` lacks O(log n) decrease-key, a shorter distance is pushed as a new entry and a popped stale entry is simply skipped.
Python's `heapq` (and Java's `PriorityQueue`) do not support decrease-key in O(log n) without additional bookkeeping. The lazy approach: simply push a new (shorter_dist, node) entry when you find a shorter path. When you pop an entry, check if the stored distance matches `dist[node]`; if not, skip it (it is stale). This adds at most E entries to the heap (one per edge relaxation) — still O((V+E) log V).

**Q18: What is a d-ary heap and when does increasing d improve performance?**
**Short:** Larger d shortens sift-up to O(log n/log d), which helps push-heavy workloads; sift-down costs d × log_d n, equal at d=2 and d=4 and worse above.
A d-ary heap gives each node d children. Height = log_d(n) so sift-up takes O(log_d n) = O(log n / log d). Sift-down examines d children per level: O(d × log_d n). Rule of thumb: if the workload is push-heavy (more sift-ups than sift-downs), such as Dijkstra with decrease-key, a 4-ary heap halves the sift-up comparisons of a binary heap. If the workload is pop-heavy (heapsort), d=2 and d=4 need the same 2 × log_2 n comparisons for each pop, and d=8 needs more.

---

## 13. Best Practices

- **Default to `heapq`**: min-heap by default; for a max-heap use `heappush_max`/`heappop_max` on Python 3.14+, or negate values on 3.13 and earlier. Avoid custom heap classes in production unless you need decrease-key.
- **Use a counter tiebreaker** when heap entries contain non-comparable objects — prevents obscure `TypeError` in production.
- **Prefer `heapify` over n pushes** when building from a known list — O(n) instead of O(n log n). Difference is visible at n > 10^5.
- **Lazy deletion** is the standard way to handle "remove arbitrary element" without an indexed heap — acceptable for Dijkstra and Prim.
- **Size-k heap for Top-K** — push and pop to maintain size k; final heap = top-k elements. Never sort the full array unless you need more than k elements.
- **Two-heap pattern** is the go-to for median-of-stream problems — learn the invariant (lower max-heap, upper min-heap, balanced sizes) by heart.
- **Do not iterate a heap** expecting sorted output — drain with pop() or copy to a list and sort.

---

## 14. Case Study

### Scheduling Tasks with Cooldowns (LeetCode 621)

**Problem:** Given a list of tasks (letters) and a cooldown integer n, find the minimum time to execute all tasks. Between two identical tasks there must be at least n intervals. CPU can be idle.

**Brute-force:** Simulate with a queue of "cooldown-expiry" entries — O(time × 26) with a priority queue scan each tick.

**Optimal (greedy + heap):** Always execute the most-frequent remaining task. Use a max-heap of `(count, task)` and a cooldown deque of `(available_after_time, count, task)`.

```python
import heapq
from collections import Counter, deque

def least_interval_broken(tasks, n):
    # BROKEN: sorts counts on every iteration — O(T × 26 log 26) but misses
    # the cooldown enforcement: tasks are re-added at the wrong time
    counts = list(Counter(tasks).values())
    counts.sort(reverse=True)
    time = 0
    while any(c > 0 for c in counts):
        for i in range(n + 1):
            if any(c > 0 for c in counts):
                # BUG: greedily picks first available, not highest-count
                for j, c in enumerate(counts):
                    if c > 0:
                        counts[j] -= 1
                        break
            time += 1
        counts.sort(reverse=True)  # re-sort after each round
    return time
# Bug: does not correctly handle n+1 windows with idle slots

def least_interval(tasks: list[str], n: int) -> int:
    """
    O(T log 26) = O(T) since alphabet is fixed-size.
    Max-heap of (-count, task) + cooldown deque.
    """
    counts = Counter(tasks)
    # max-heap via negation
    heap = [(-cnt, task) for task, cnt in counts.items()]
    heapq.heapify(heap)

    cooldown: deque[tuple[int, int, str]] = deque()  # (available_at, -count, task)
    time = 0

    while heap or cooldown:
        time += 1

        # Release tasks whose cooldown has expired
        if cooldown and cooldown[0][0] <= time:
            available_at, neg_cnt, task = cooldown.popleft()
            heapq.heappush(heap, (neg_cnt, task))

        if heap:
            neg_cnt, task = heapq.heappop(heap)
            if neg_cnt + 1 < 0:   # still has remaining count
                cooldown.append((time + n + 1, neg_cnt + 1, task))
        # else: CPU idle this tick

    return time


# Verify:
print(least_interval(["A","A","A","B","B","B"], n=2))  # 8
print(least_interval(["A","A","A","B","B","B"], n=0))  # 6
print(least_interval(["A","A","A","A","A","A","B","C","D","E","F","G"], n=2))  # 16
```

**Complexity:** O(T log k) where k ≤ 26 (distinct tasks). Space O(k). The heap size is bounded by the alphabet size, so in practice this is O(T).

**Key insight:** The cooldown deque is ordered by `available_at` (FIFO within a round), so you always `popleft()` — O(1) dequeue. The heap handles priority among available tasks.

---

## See Also

- [Java Collections Internals](../../java/collections_internals/collections_internals.md) — `PriorityQueue` internals, `PriorityBlockingQueue`, `Comparator` with PQ
- [Sorting and Searching](../sorting_and_searching/sorting_and_searching.md) — heapsort as a comparison sort; O(n log n) guarantee
- [Graph and String Algorithms](../graph_and_string_algorithms/graph_and_string_algorithms.md) — Dijkstra and Prim using heaps
- [Python Collections and Data Structures](../../python/collections_and_data_structures/collections_and_data_structures.md) — `heapq`, `sortedcontainers`
- [HLD Caching Patterns](../../hld/README.md) — LRU/LFU eviction uses heap + hashmap
- [DSA Pattern Playbooks](../dsa_patterns/dsa_patterns.md) — apply these structures: [Top K Elements](../dsa_patterns/top_k_elements.md), [K-Way Merge](../dsa_patterns/k_way_merge.md), [Two Heaps](../dsa_patterns/two_heaps.md)
