# Top-K Elements

## Pattern Snapshot

When a problem asks for the "k largest", "k smallest", "k most frequent", or
"k closest" items out of `n`, you almost never need to fully sort all `n`
items. Maintain a **heap of size k** as you scan — it gives you the top-k in
**O(n log k)**, strictly better than the O(n log n) of sorting everything when
`k` is small.

- **One-line cue**: "k-th largest/smallest", "top K", "K most frequent",
  "K closest" -> heap of size k.
- **Typical complexity**: O(n log k) time, O(k) extra space (plus O(n) for any
  frequency map you build first).
- **Counter-intuitive core rule**: to find the **k LARGEST** elements, you
  maintain a **MIN-heap** of size k (the smallest of your current top-k sits
  at the root, ready to be evicted). Symmetrically, for the **k SMALLEST**,
  maintain a **MAX-heap** of size k.

---

## 1. Recognition Signals

**Strong signals — reach for top-k with a heap:**

- "Find the **k-th largest/smallest** element" — [LC 215](https://leetcode.com/problems/kth-largest-element-in-an-array/).
- "Return the **k most frequent**..." (elements, words, characters) —
  [LC 347](https://leetcode.com/problems/top-k-frequent-elements/),
  [LC 692](https://leetcode.com/problems/top-k-frequent-words/).
- "Find the **k closest** points/elements to X" —
  [LC 973](https://leetcode.com/problems/k-closest-points-to-origin/).
- A **stream** of numbers where you repeatedly need "the k-th largest so far"
  — [LC 703](https://leetcode.com/problems/kth-largest-element-in-a-stream/).
  The heap *persists* across calls; this is a strong streaming tell.
- `k` is given as part of the input and `k << n` — a hint that `O(n log k)`
  is the intended complexity, not `O(n log n)`.
- You need the top-k **in any order**, or only need to know *which* elements
  are in the top-k, not their fully sorted order — sorting everything would
  do unnecessary extra work.

**Anti-signals — looks like top-k but isn't:**

- You need **all** elements fully sorted — just call `sorted()`; a heap of
  size k buys you nothing if `k ~= n`.
- "Median of a stream" or "balance two halves of a dataset" —
  that's [Two Heaps](two_heaps.md), which maintains *two* heaps that split the
  data in half, not one heap of fixed size k.
- "Merge k sorted lists" or "k-th smallest element across k sorted arrays" —
  that's [K-Way Merge](k_way_merge.md): the heap holds **one element per
  list/array**, not "the best k elements seen so far."
- "Find the k-th smallest **pair sum/distance**" where the number of pairs
  (`n^2`) is what's large, and counting the pairs `<= x` is fast — often
  [modified_binary_search](modified_binary_search.md) on the answer, possibly
  combined with a heap or two-pointer counting pass.
- You need the *exact* k-th value only, with no streaming and no need for the
  other k-1 — **quickselect** (average O(n)) can beat O(n log k); see §6.

---

## 2. Mental Model & Intuition

**Why a MIN-heap for the k LARGEST elements?** The heap's root is always the
*smallest* element currently in your "top-k so far." When a new element
arrives, compare it to the root:

- If the new element is **smaller** than the root, it can't be in the top-k —
  discard it.
- If the new element is **larger** than the root, the root is no longer in the
  top-k — pop it, push the new element. The heap's new root becomes the new
  "weakest link" of the top-k.

The same rule mirrors for the k SMALLEST elements — heap type and eviction
direction flip together, which is the easiest thing in this pattern to get
backwards (see the BROKEN -> FIX in §8):

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    G{"Want k LARGEST<br/>or k SMALLEST?"}
    G -->|"k LARGEST"| MIN("MIN-heap<br/>of size k")
    MIN --> EV1("Evict the root<br/>(smallest kept)")
    EV1 --> R1(["Root = k-th<br/>largest overall"])

    G -->|"k SMALLEST"| MAX("MAX-heap<br/>of size k")
    MAX --> EV2("Evict the root<br/>(largest kept)")
    EV2 --> R2(["Root = k-th<br/>smallest overall"])

    class G mathOp
    class MIN,MAX base
    class EV1,EV2 base
    class R1,R2 train
```

The heap you keep is always the **weak** side — a MIN-heap surfaces the
smallest of the current top-k at its root, ready to be evicted, which is why
chasing the k LARGEST values means maintaining a MIN-heap, not a max-heap.

```
Maintaining the 3 LARGEST elements of [5, 1, 2, 3, 4] with a min-heap of size 3:

push 5 -> heap = {5}                          (size 1 <= 3, just add)
push 1 -> heap = {1, 5}                       (size 2 <= 3, just add)
push 2 -> heap = {1, 2, 5}                    (size 3 <= 3, just add)
push 3 -> heap = {1, 2, 5, 3} -> evict root 1 -> {2, 3, 5}
push 4 -> heap = {2, 3, 4, 5} -> evict root 2 -> {3, 4, 5}

Final heap = {3, 4, 5}  -- exactly the 3 largest elements.
   root (3) = the SMALLEST of the top-3 = the "k-th largest overall"
```

<!-- clip the-weakest-of-the-best-waits-at-the-root -->

The root of a min-heap of size k holding the k largest elements *is* the
overall k-th largest value — that's the whole trick behind LC 215 and LC 703.

---

## 3. The Template

```python
from __future__ import annotations
import heapq
from collections import Counter
from typing import List, Tuple


def top_k_largest(nums: List[int], k: int) -> List[int]:
    """Return the k largest elements (unordered). O(n log k)."""
    heap: List[int] = []
    for num in nums:
        heapq.heappush(heap, num)
        if len(heap) > k:
            heapq.heappop(heap)        # evict the smallest -- keeps top-k
    return heap


def kth_largest(nums: List[int], k: int) -> int:
    """Return the k-th largest element. The root of the size-k min-heap."""
    heap = top_k_largest(nums, k)
    return heap[0]


class KthLargest:
    """
    Streaming variant (LC 703): the heap PERSISTS across add() calls.
    """
    def __init__(self, k: int, nums: List[int]) -> None:
        self.k = k
        self.heap: List[int] = []
        for num in nums:
            self.add(num)

    def add(self, val: int) -> int:
        heapq.heappush(self.heap, val)
        if len(self.heap) > self.k:
            heapq.heappop(self.heap)
        return self.heap[0]


def top_k_frequent(nums: List[int], k: int) -> List[int]:
    """Return the k most frequent elements. O(n log k)."""
    freq = Counter(nums)
    heap: List[Tuple[int, int]] = []       # (frequency, value)
    for val, count in freq.items():
        heapq.heappush(heap, (count, val))
        if len(heap) > k:
            heapq.heappop(heap)            # evict the LEAST frequent
    return [val for _count, val in heap]


def k_closest_points(points: List[List[int]], k: int) -> List[List[int]]:
    """Return the k points closest to the origin. O(n log k)."""
    heap: List[Tuple[int, List[int]]] = []   # (-distance_sq, point)
    for x, y in points:
        dist_sq = x * x + y * y
        heapq.heappush(heap, (-dist_sq, [x, y]))
        if len(heap) > k:
            heapq.heappop(heap)              # evict the FARTHEST (largest dist)
    return [point for _neg_dist, point in heap]
```

---

## 4. Annotated Walkthrough

**Problem**: [Top K Frequent Elements (LC 347)](https://leetcode.com/problems/top-k-frequent-elements/)
— `nums = [1, 1, 1, 2, 2, 3]`, `k = 2`. Return the 2 most frequent values.

**Step 1 — build the frequency map.**

```
Counter(nums) = {1: 3, 2: 2, 3: 1}
```

**Step 2 — push `(count, val)` tuples into a min-heap, evicting when size > k.**

```
heap starts empty

push (3, 1) -> heap = [(3,1)]                       size=1 <= 2, OK

push (2, 2) -> heap = [(2,2), (3,1)]                size=2 <= 2, OK
               (heapified: root = (2,2), the smallest count so far)

push (1, 3) -> heap = [(1,3), (3,1), (2,2)]         size=3 > 2 -> evict root
               root = (1,3)  (count 1 is the smallest)
               heappop -> heap = [(2,2), (3,1)]
```

**Step 3 — read off the values.**

```
heap = [(2,2), (3,1)]  -->  values = [2, 1]
```

The two most frequent elements are `1` (count 3) and `2` (count 2) — the
element with count 1 (`3`) was correctly evicted because it was the weakest
member of the "top-2 so far" once the heap exceeded size `k = 2`.

---

## 5. Complexity

| Approach | Time | Space | When to use |
|---|---|---|---|
| Heap of size k | O(n log k) | O(k) (+ O(u) for a frequency map of `u` unique values) | `k` small relative to `n`; streaming; need a live "top-k so far" |
| Full sort | O(n log n) | O(n) | `k` close to `n`, or you need everything sorted anyway |
| Quickselect (Hoare partition) | O(n) average, O(n^2) worst | O(1) extra | Need only the k-th value (or unordered top-k as a group), one-shot, not streaming |
| Bucket sort by frequency | O(n) | O(n) | Frequencies are bounded by `n` (true for "top k frequent" problems) — see §6 |

For `k = n`, the heap approach degenerates to O(n log n) — the same as
sorting, so prefer sorting directly when `k` is large.

### Decoding O(n log k) vs O(n log n)

**What this actually says.** "You still touch all `n` elements either way —
the difference is how expensive each touch is. Sorting compares against a
structure holding all `n` items; the heap compares against a structure holding
only `k`, and `k` is tiny."

That is the whole insight: `n` sets how *many* operations you do, and the thing
inside the logarithm sets how *much each one costs*. Shrinking the container
from `n` to `k` shrinks the per-element price without changing the count.

| Symbol | What it is |
|---|---|
| `O(n log k)` | `n` insertions, each costing `log k` to sift through a `k`-sized heap |
| `O(n log n)` | Full sort — `n` elements each costing `log n` |
| `k` | How many top elements you actually need. Usually a small constant |
| `n` | Total elements in the stream or array |
| `O(k)` | Space held: only the `k` best-so-far, never the whole input |
| `log k` | Height of a heap holding `k` items — the sift-up/sift-down distance |

**Walk one example.** `n = 1,000,000` elements, `k = 10` (the classic "top 10
trending" shape). Comparison counts, not wall-clock:

```
                        per element      x n            total comparisons
  full sort             log2(1e6)=19.93  x 1,000,000  = 19,931,569
  heap of size k=10     log2(10) = 3.32  x 1,000,000  =  3,321,928

  reduction: 19,931,569 / 3,321,928 = 6.0x fewer comparisons

  memory held at once:
    full sort   1,000,000 elements
    heap             10 elements
  reduction: 100,000x less memory
```

The 6x on comparisons is nice. The **100,000x on memory** is the reason this
pattern exists.

**Why this complexity, and what breaks with the sort.** Sorting answers a
question you did not ask: it establishes the full ordering of all million
elements when you only ever needed the boundary between the top 10 and
everything else. The heap answers exactly the question asked — it holds the
current 10 best, and each new element is one comparison against the heap's
root to decide "does this beat my current 10th place?" If not, discard it in
`O(1)` and never think about it again.

The sort also has a failure mode the heap does not: it requires the entire
input in memory at once. On a stream of a billion events, or a 40 GB log file
on a machine with 8 GB of RAM, sorting is not merely slower — it is
impossible, while the `O(k)` heap never grows past 10 elements regardless of
how much data flows through it. That is why `O(n log k)` is the streaming
answer and `O(n log n)` is the batch answer.

**Where the tradeoff flips.** As `k` approaches `n`, `log k` approaches
`log n` and the advantage evaporates — plus the heap's constant factors are
worse than a well-tuned sort's. At `k = n` the heap is doing the same work as
sorting while being harder to read. The rule of thumb: heap when `k` is a small
fraction of `n`, sort when `k` is a meaningful fraction of it.

---

## 6. Variations & Sub-patterns

**1. K-th largest in a static array (LC 215).**
The heap-of-size-k approach (`O(n log k)`) works, but **quickselect**
(a partial Quicksort that only recurses into the side containing the k-th
index) achieves average `O(n)`. Quickselect is the better answer when the
interviewer pushes for the optimal complexity and there's no streaming
requirement — but it has `O(n^2)` worst case without randomized pivots and it
mutates the input array.

**2. Streaming k-th largest (LC 703).**
The `KthLargest` class above must keep the heap alive *between* `add()`
calls — this is the strongest signal that a heap (not quickselect, which
needs the whole array up front) is required.

**3. Bucket sort by frequency (alternative to heap for LC 347).**
Since frequencies are bounded by `n`, create `n+1` buckets where
`buckets[f]` holds all values with frequency `f`. Iterate buckets from `n`
down to `1`, collecting values until you have `k`. This is `O(n)`, strictly
better than `O(n log k)` — a good "can you do better?" follow-up answer.

**4. Tie-breaking with custom comparators (Top K Frequent Words, LC 692).**
When frequencies tie, the problem usually asks for lexicographic order. Since
`heapq` is a min-heap and you want the *least* frequent / *lexicographically
largest* word evicted first (to keep the most frequent / lexicographically
smallest), a plain `(count, word)` tuple does not work: on a tie it evicts the
lexicographically *smallest* word. Either wrap the word in a small class with
a reversed `__lt__`, or push `(-count, word)` for *all* words and pop `k`
times (no eviction). Get this right by writing out the desired final order
first, then deriving the eviction rule.

**5. K closest points / K-th smallest pair sum.**
[K Closest Points to Origin (LC 973)](https://leetcode.com/problems/k-closest-points-to-origin/)
uses a max-heap of size k (negate distances, as in `k_closest_points` above).
[Find K Pairs with Smallest Sums (LC 373)](https://leetcode.com/problems/find-k-pairs-with-smallest-sums/)
is structurally a [K-Way Merge](k_way_merge.md) problem — the heap holds
*candidate pairs*, one "frontier" per row of the implicit sum matrix.

**6. K-th smallest in a sorted matrix (LC 378).**
Two valid approaches: (a) a min-heap seeded with the first element of each
row (a K-Way Merge-style heap, `O(k log n)`), or (b) binary search on the
*value range* `[matrix[0][0], matrix[n-1][n-1]]`, counting how many elements
are `<= mid` in each row via binary search
([modified_binary_search](modified_binary_search.md), `O(n log n log(range))`).
The binary-search approach is asymptotically better for large `k`.

---

## 7. Problem Bank

| Problem | Difficulty | Variation | Recognition cue / twist |
|---|---|---|---|
| [Kth Largest Element in an Array (LC 215)](https://leetcode.com/problems/kth-largest-element-in-an-array/) | Medium | Heap of size k or quickselect | The canonical signature problem |
| [Kth Largest Element in a Stream (LC 703)](https://leetcode.com/problems/kth-largest-element-in-a-stream/) | Easy | Persistent min-heap | Heap state must survive across `add()` calls |
| [Top K Frequent Elements (LC 347)](https://leetcode.com/problems/top-k-frequent-elements/) | Medium | Frequency map + heap | Bucket sort gets O(n) |
| [K Closest Points to Origin (LC 973)](https://leetcode.com/problems/k-closest-points-to-origin/) | Medium | Max-heap of size k | Distance metric, evict the farthest |
| [Top K Frequent Words (LC 692)](https://leetcode.com/problems/top-k-frequent-words/) | Medium | Frequency + lexicographic tie-break | Custom comparator on tuples |
| [Sort Characters By Frequency (LC 451)](https://leetcode.com/problems/sort-characters-by-frequency/) | Medium | Full sort by frequency | `k = n` here, so just sort |
| [Kth Smallest Element in a Sorted Matrix (LC 378)](https://leetcode.com/problems/kth-smallest-element-in-a-sorted-matrix/) | Medium | Heap or binary search on answer | Compare both approaches |
| [Find K Pairs with Smallest Sums (LC 373)](https://leetcode.com/problems/find-k-pairs-with-smallest-sums/) | Medium | K-way merge with a heap | "k pairs" = k-way merge over an implicit matrix |
| [Reorganize String (LC 767)](https://leetcode.com/problems/reorganize-string/) | Medium | Max-heap greedy | Always place the most frequent remaining char |
| [Task Scheduler (LC 621)](https://leetcode.com/problems/task-scheduler/) | Medium | Max-heap + cooldown queue | Heap models "most remaining work first" |
| [Last Stone Weight (LC 1046)](https://leetcode.com/problems/last-stone-weight/) | Easy | Max-heap simulation | Repeatedly pop the two largest |
| [The K Weakest Rows in a Matrix (LC 1337)](https://leetcode.com/problems/the-k-weakest-rows-in-a-matrix/) | Easy | Heap of (strength, index) | Soldier count then index as tie-break |
| [Sort Array by Increasing Frequency (LC 1636)](https://leetcode.com/problems/sort-array-by-increasing-frequency/) | Easy | Frequency sort with tie-break | Ascending frequency, descending value on ties |
| [Find the Kth Largest Integer in the Array (LC 1985)](https://leetcode.com/problems/find-the-kth-largest-integer-in-the-array/) | Medium | Heap with numeric-string compare | Compare by length then lexicographically |
| [Find K Closest Elements (LC 658)](https://leetcode.com/problems/find-k-closest-elements/) | Medium | k-sized window (binary search / two pointers) | Find the left edge of the best window of size k |

---

## 8. Common Mistakes (BROKEN -> FIX)

**Mistake: using a max-heap (via negation) to track the "k largest" elements
inverts the eviction rule.**

```python
# BROKEN -- tries to track the 3 largest elements with a max-heap
def top_k_largest_broken(nums: List[int], k: int) -> List[int]:
    heap: List[int] = []
    for num in nums:
        heapq.heappush(heap, -num)        # max-heap via negation
        if len(heap) > k:
            heapq.heappop(heap)           # pops the SMALLEST of -heap...
    return [-x for x in heap]
```

Trace on `nums = [5, 1, 2, 3, 4]`, `k = 3` (correct answer should be `{3,4,5}`):

```
push -5 -> heap = [-5]
push -1 -> heap = [-5, -1]
push -2 -> heap = [-5, -1, -2]                 size=3, OK
push -3 -> heap = [-5, -1, -2, -3] -> pop smallest
           smallest of [-5,-1,-2,-3] is -5  (represents 5!)
           heap becomes [-3, -1, -2]
push -4 -> heap = [-3, -1, -2, -4] -> pop smallest
           smallest is -4  (represents 4!)
           heap becomes [-3, -1, -2]

result = [-x for x in heap] = [3, 1, 2]
```

`heapq.heappop` on a min-heap of *negated* values pops the **most negative**
entry — which corresponds to the **largest original number**. So every time
the heap overflows, this code evicts the biggest element seen so far instead
of the smallest, ending up with `{1, 2, 3}` (the bottom-3) instead of `{3, 4,
5}` (the top-3) — a silent, completely wrong answer with no exception raised.

```python
# FIX -- a MIN-heap of raw values evicts the smallest, correctly keeping the top-k
def top_k_largest(nums: List[int], k: int) -> List[int]:
    heap: List[int] = []
    for num in nums:
        heapq.heappush(heap, num)
        if len(heap) > k:
            heapq.heappop(heap)           # evicts the smallest -- correct
    return heap
```

Re-tracing with the fix gives `heap = [3, 4, 5]` -> `{3, 4, 5}`, the correct
top-3. **Rule of thumb**: "k LARGEST" -> min-heap (evict small). "k SMALLEST"
-> max-heap, i.e., negate values (evict large). Negation flips which end of
the heap you're discarding from — get this backwards and the result is wrong
in a way that won't crash, only silently return the wrong set.

---

## 9. Related Patterns & When to Switch

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q1{"Need median, or balance<br/>into two live halves?"}
    Q2{"Merging multiple already-<br/>sorted lists/rows?"}
    Q3{"k large, and fast to count<br/>the values up to x?"}
    Q4{"One-shot k-th value,<br/>static array, no stream?"}
    R1(["Two Heaps"])
    R2(["K-Way Merge"])
    R3(["Modified Binary Search"])
    R4(["Quickselect"])
    R5(["Top-K Elements<br/>(this pattern)"])

    Q1 -->|"yes"| R1
    Q1 -->|"no"| Q2
    Q2 -->|"yes"| R2
    Q2 -->|"no"| Q3
    Q3 -->|"yes"| R3
    Q3 -->|"no"| Q4
    Q4 -->|"yes"| R4
    Q4 -->|"no"| R5

    class Q1,Q2,Q3,Q4 mathOp
    class R1,R2,R3,R4 frozen
    class R5 train
```

This collapses the anti-signals from §1 into one switch-or-stay flow: default
to a heap of size k unless one of the four narrower shapes above fits better.

- **[Two Heaps](two_heaps.md)** — when you need the median or to balance a
  dataset into two halves *as it streams in*, not just "the top k." Two heaps
  is a different shape: both halves grow with the input, not capped at a
  fixed `k`.
- **[K-Way Merge](k_way_merge.md)** — when the heap should hold "one
  candidate per source" (one per list, one per row) rather than "the best k
  overall." If the problem involves multiple *already-sorted* sequences,
  it's k-way merge even if the word "heap" feels similar.
- **[Modified Binary Search](modified_binary_search.md)** — when `k` is large
  and you can count the values `<= x` without looking at each one (e.g., in
  LC 378's sorted matrix), binary search on the answer can beat the heap,
  because its cost does not grow with `k`.
- **Quickselect** (covered in [sorting_and_searching](../sorting_and_searching/sorting_and_searching.md))
  — for a one-shot (non-streaming) "k-th value only" query on a static array,
  average `O(n)` beats `O(n log k)`.

---

## 10. Cross-links

- Concept module: [heaps_and_priority_queues](../heaps_and_priority_queues/heaps_and_priority_queues.md)
  — binary heap internals, `heapify` in O(n), heap invariant proofs.
- Applied: [java/collections_internals](../../java/collections_internals/collections_internals.md) —
  `PriorityQueue` is a binary heap array under the hood; it is a min-heap by
  default, like Python's `heapq`, and a max-heap needs a reversed comparator.
- Applied: [hld/caching](../../hld/caching/caching.md) — LFU cache eviction is a live
  "top-k by frequency" problem at system scale, often implemented with a
  frequency-bucketed doubly linked list instead of a heap for O(1) operations.
- Master recognition engine: [dsa_patterns/dsa_patterns.md](dsa_patterns.md).
- Sibling patterns: [k_way_merge.md](k_way_merge.md), [two_heaps.md](two_heaps.md).

---

## 11. Interview Q&A

**Q: Why does finding the "k largest" elements use a MIN-heap — isn't that backwards?**
**Short:** A min-heap keeps the current top-k's weakest member at the root in O(1), so a new candidate needs one comparison to decide eviction.
The heap doesn't represent "the answer" directly; it represents your *current
best guess* at the top-k, and its root is the **weakest member of that
guess** — the element most likely to be displaced by a better candidate. A
min-heap keeps that weakest member at the root in O(1), so each new element
only needs one comparison (`new > heap[0]`) to decide whether it belongs.
Using a max-heap would put the *strongest* member at the root, which tells
you nothing about whether a new element should be added.

**Q: How does the heap-of-size-k approach compare to sorting and to quickselect?**
**Short:** A heap of size k is O(n log k) and streams; full sort is O(n log n) but gives total order; quickselect averages O(n) on a static array.
Heap: `O(n log k)` time, `O(k)` space, works on streams, gives you all k
elements (unordered). Full sort: `O(n log n)` time, `O(n)` space (or `O(1)`
in-place), gives total order — better when `k` is close to `n` or you need
the order anyway. Quickselect: `O(n)` average / `O(n^2)` worst case, `O(1)`
extra space, but requires the full array up front (no streaming) and mutates
it in place — best when you need only the k-th value (or an unordered top-k
group) from a static array.

**Q: When would an interviewer expect quickselect instead of a heap?**
**Short:** Quickselect fits a one-shot "k-th largest" query on a static array; a heap fits streams or "return all k elements" requests.
When the problem is explicitly "find the k-th largest element" (singular,
LC 215) on a static array with a follow-up "can you do better than `O(n log
n)`?" — quickselect's average `O(n)` is the textbook answer. If the problem
mentions a stream, repeated queries, or "return the k elements" (not just the
k-th), the heap is usually the cleaner and intended answer because quickselect
doesn't naturally support incremental updates.

**Q: Top K Frequent Words requires lexicographic tie-breaking — how do you encode that in a heap comparison?**
**Short:** Push `(-count, word)` into a min-heap of all items, or invert word ordering for a size-k evicting heap, to sort frequency descending then word ascending.
Decide the final iteration order first: you want the result sorted by
(frequency descending, word ascending). If using a min-heap of size k that
*evicts* the worst candidate, "worst" means (lowest frequency, then
lexicographically *largest* word) — so push `(count, word)` won't directly
work because Python compares tuples lexicographically and you'd need to
invert the word ordering for ties. A common trick: push
`(count, ReverseStr(word))` with a small wrapper class implementing reversed
`__lt__`, or push `(-count, word)` into a min-heap of *all* items and just
take the first `k` (no eviction) — simpler when `k` is close to `n` anyway.

**Q: Why does the streaming `KthLargest` class need to keep the heap between calls?**
**Short:** A persistent min-heap of size k lets each `add` run in O(log k) against all values seen so far, instead of O(n log n) per call.
Because each `add(val)` must answer "what is the k-th largest *over all
values seen so far*," not just over the latest batch. Recomputing from
scratch on every call would be `O(n log n)` per call. By keeping a persistent
min-heap of size k, each `add` is `O(log k)`: push the new value, and if the
heap now has more than k elements, pop the smallest — the root is always the
current k-th largest.

**Q: What's the bucket-sort alternative to a heap for Top K Frequent Elements, and when is it strictly better?**
**Short:** Bucket elements by frequency into n+1 buckets and scan from the top down, giving O(n) total — strictly better than the O(n log k) heap.
Since element frequencies are bounded by `n` (an element can appear at most
`n` times), allocate `n + 1` buckets indexed by frequency. Place each unique
value into `buckets[frequency]`. Then iterate `buckets` from index `n` down
to `1`, collecting values until you have `k`. This is `O(n)` total — strictly
better than `O(n log k)` — and is a strong "optimize further" answer once the
heap solution is established.

**Q: K Closest Points to Origin — why a max-heap of size k instead of a min-heap of all points?**
**Short:** A max-heap of size k holds only k points and works on a stream, while a min-heap of all points needs O(n) memory and the full input first.
The gain is memory, not time. A min-heap of *all* `n` points popped `k` times
is `O(n + k log n)`, which for a small `k` is no slower than `O(n log k)`, but
it needs all `n` points in memory before the first pop. A max-heap of size k
mirrors the "k largest" pattern but inverted: keep the k *closest* (smallest
distances) by evicting the *farthest* (largest distance) when the heap
exceeds size k. That is `O(n log k)` time and `O(k)` space, and the points
can arrive one at a time.

**Q: What's the space complexity tradeoff — O(k) heap vs O(n) frequency map?**
**Short:** The frequency map needs O(u) space for unique elements regardless of approach; the heap itself only adds O(k) on top of that.
For "top-k frequent" problems, you need `O(u)` space for the frequency map
(`u` = number of unique elements, `u <= n`) regardless of approach — that's
unavoidable since you must count occurrences. The heap itself only adds
`O(k)` on top of that. The "O(k) space" claim usually refers to the
*additional* structure beyond any necessary preprocessing, not the total
memory footprint.

**Q: How does the K-th Smallest in a Sorted Matrix heap approach work, and how does it compare to binary search on the answer?**
**Short:** The heap pops k times in O(k log n); binary search on the value range counts elements <= mid per row, winning when k nears n^2.
Seed a min-heap with the first element of each row (or just row 0's first
`min(k, n)` elements with pointers), each tagged with its row and column.
Pop the smallest `k` times, each time pushing that element's right neighbor
in the same row. After `k` pops, the last popped value is the answer —
`O(k log n)`. Binary search on the answer instead searches the *value range*
`[matrix[0][0], matrix[n-1][n-1]]`, counting elements `<= mid` via a per-row
binary search or staircase walk — `O(n log(max-min))` or
`O(n log n log(range))`. For large `k` (close to `n^2`), binary search on the
answer is usually faster since its cost doesn't scale with `k`.

**Q: What happens if `k == n` or `k > n`?**
**Short:** If `k == n` the heap degenerates to sorting the whole input, so sort directly; if `k > n`, clamp k to n per the stated constraints.
If `k == n`, the heap-of-size-k approach degenerates to holding the entire
input — equivalent to sorting, so `O(n log n)`; prefer sorting directly in
that case. If `k > n` (more requested than available), most problems either
guarantee `1 <= k <= n` as a constraint, or expect you to clamp `k = min(k,
n)` and return everything — always check the constraints section for this
edge case before coding.

**Q: In Python's `heapq`, how do tuple comparisons behave when the second element is a non-comparable object (e.g., a list of points)?**
**Short:** Tied first elements make Python compare the next tuple field, which raises `TypeError` for non-comparable objects — add an explicit tiebreaker.
Python compares tuples element-by-element, falling through to the second
element only if the first elements are equal. If two points have the *exact
same* `(-dist_sq)` value and the second tuple element is a `list` (as in
`k_closest_points`), Python *will* attempt to compare the lists, which works
for lists of comparable types (ints) but raises `TypeError` for
non-comparable objects (e.g., custom class instances without `__lt__`). The
fix is to break ties explicitly — push a third tiebreaker element (e.g., an
insertion index) into the tuple, e.g., `(-dist_sq, i, point)`, so the heap
never needs to compare `point` objects directly.
