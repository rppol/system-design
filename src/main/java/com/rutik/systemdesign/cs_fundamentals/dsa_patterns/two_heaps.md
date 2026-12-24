# Two Heaps

## Pattern Snapshot

When you need to track the **median of a stream**, or more generally **split a
growing dataset into two balanced halves** and repeatedly query a boundary
value between them, maintain **two heaps**: a **max-heap for the smaller
("left") half** and a **min-heap for the larger ("right") half**, kept within
one element of each other in size. The boundary between them — the tops of
the two heaps — is always your answer.

- **One-line cue**: "median of a data stream", "find the median as elements
  arrive", "balance two halves", or "running middle value."
- **Typical complexity**: O(log n) per insertion, O(1) per median query.

---

## 1. Recognition Signals

**Strong signals — reach for two heaps:**

- "Find the **median** of a **stream**" (numbers arrive one at a time, query
  the median after each) — [Find Median from Data Stream (LC 295)](https://leetcode.com/problems/find-median-from-data-stream/).
- "Sliding window median" — the same idea, but elements also **leave** the
  window — [LC 480](https://leetcode.com/problems/sliding-window-median/).
- The problem describes **two pools that elements move between** based on a
  changing threshold — e.g., "projects you can currently afford" vs. "all
  other projects" ([IPO / Maximize Capital, LC 502](https://leetcode.com/problems/ipo/)).
- A **scheduling/simulation** problem with two distinct orderings of the same
  set of items — e.g., "available servers ordered by index" vs. "busy servers
  ordered by free-time" ([Single-Threaded CPU, LC 1834](https://leetcode.com/problems/single-threaded-cpu/),
  [Process Tasks Using Servers, LC 1882](https://leetcode.com/problems/process-tasks-using-servers/)).
- You repeatedly need **both** "the largest of the small half" and "the
  smallest of the large half" — any single heap only gives you one extreme.

**Anti-signals — looks like two heaps but isn't:**

- "Top k elements" with a **fixed** k — that's [top_k_elements](top_k_elements.md):
  one heap of size k, not two heaps that both grow with the input.
- "Merge k sorted..." — that's [k_way_merge](k_way_merge.md): one heap with
  one entry per source, not two heaps splitting a single dataset in half.
- **Median of two already-sorted arrays** ([LC 4](https://leetcode.com/problems/median-of-two-sorted-arrays/))
  — technically *could* be solved by dumping both arrays into a two-heap
  structure (`O((m+n) log(m+n))`), but the optimal solution is
  [binary search on a partition point](modified_binary_search.md)
  (`O(log(min(m,n)))`) — using two heaps here is a correct-but-suboptimal
  trap.
- "Sliding window **maximum**" (not median) — that's a
  [monotonic deque](monotonic_stack.md#6-variations--sub-patterns), which is
  O(1) amortized per element; two heaps would be O(log k) and is overkill for
  a single extreme.

---

## 2. Mental Model & Intuition

Picture the dataset split into two halves at the median:

```
        LEFT (smaller half)        |        RIGHT (larger half)
     max-heap (root = LARGEST       |     min-heap (root = SMALLEST
       of the small values)         |       of the large values)
              <= median             |              >= median

   {1, 2, 3}                        |              {5, 10}
        ^                           |               ^
        |                           |               |
   root = 3                         |          root = 5

Invariant:  len(left) == len(right)   OR   len(left) == len(right) + 1
            (left is allowed to hold at most one extra element)

Median:
  if len(left) > len(right): median = left's root   (odd total count)
  else:                       median = (left's root + right's root) / 2
```

Every insertion does three things: (1) push the new value into whichever heap
it belongs to (compare against `left`'s root), (2) **rebalance** if `left` has
grown more than one larger than `right`, or if `right` has grown larger than
`left`, by moving that heap's root to the other heap, (3) read the median in O(1) from the two roots.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    numIn(["new value<br/>num"]) --> route{"num at or below<br/>left's max?"}
    route -->|"yes"| pushL["push to LEFT<br/>(max-heap)"]
    route -->|"no"| pushR["push to RIGHT<br/>(min-heap)"]
    pushL --> balCheck{"left 2 ahead,<br/>or right ahead?"}
    pushR --> balCheck
    balCheck -->|"yes"| move["move root<br/>to other heap"]
    balCheck -->|"no"| readM(["read median<br/>O(1) from roots"])
    move --> readM

    class numIn,readM io
    class route,balCheck mathOp
    class pushL train
    class pushR req
    class move mathOp
```

The two decision diamonds are the whole algorithm: `route` picks which heap
receives the new value, `balCheck` decides whether a root must migrate to
keep the size invariant — both cost O(log n), while the final median read is
O(1), the asymmetry the pattern is built around.

---

## 3. The Template

```python
from __future__ import annotations
import heapq
from typing import List


class MedianFinder:
    """
    Two-heap running median (LC 295).
    `left`  -- max-heap of the smaller half, stored as NEGATED values.
    `right` -- min-heap of the larger half, stored as-is.
    Invariant: len(left) == len(right)  or  len(left) == len(right) + 1.
    """

    def __init__(self) -> None:
        self.left: List[int] = []    # max-heap (negated)
        self.right: List[int] = []   # min-heap

    def add_num(self, num: int) -> None:
        # Step 1: route the new value to the correct heap.
        if not self.left or num <= -self.left[0]:
            heapq.heappush(self.left, -num)
        else:
            heapq.heappush(self.right, num)

        # Step 2: rebalance so sizes differ by at most 1, left >= right.
        if len(self.left) > len(self.right) + 1:
            val = -heapq.heappop(self.left)
            heapq.heappush(self.right, val)
        elif len(self.right) > len(self.left):
            val = heapq.heappop(self.right)
            heapq.heappush(self.left, -val)

    def find_median(self) -> float:
        if len(self.left) > len(self.right):
            return float(-self.left[0])
        return (-self.left[0] + self.right[0]) / 2.0
```

---

## 4. Annotated Walkthrough

**Problem**: [Find Median from Data Stream (LC 295)](https://leetcode.com/problems/find-median-from-data-stream/)
— stream `5, 15, 1, 3`. After each insertion, report the running median.

```
INSERT 5
  left empty -> push -5 to left.       left = {5}        right = {}
  sizes: 1, 0 -> within invariant (1 == 0 + 1), no rebalance
  median: len(left) > len(right) -> 5

INSERT 15
  -left[0] = 5.  Is 15 <= 5?  No -> push 15 to right.
  left = {5}        right = {15}
  sizes: 1, 1 -> balanced, no rebalance
  median: equal sizes -> (5 + 15) / 2 = 10.0

INSERT 1
  -left[0] = 5.  Is 1 <= 5?  Yes -> push -1 to left.
  left = {5, 1}     right = {15}
  sizes: 2, 1 -> within invariant (2 == 1 + 1), no rebalance
  median: len(left) > len(right) -> top of left = 5

INSERT 3
  -left[0] = 5.  Is 3 <= 5?  Yes -> push -3 to left.
  left = {5, 1, 3}  right = {15}
  sizes: 3, 1 -> 3 > 1 + 1  -> REBALANCE:
     pop left's root (5) -> push 5 to right
     left = {1, 3}   right = {5, 15}
  sizes: 2, 2 -> balanced
  median: equal sizes -> (top(left) + top(right)) / 2 = (3 + 5) / 2 = 4.0
```

**Verification**: after `[5, 15, 1, 3]`, the sorted stream is `[1, 3, 5, 15]`
— the median of 4 elements is `(3 + 5) / 2 = 4.0`. Matches.

---

## 5. Complexity

| Operation | Time | Space | Why |
|---|---|---|---|
| `add_num` | O(log n) | O(1) amortized | One heap push (O(log n)), at most one rebalance (one pop + one push, O(log n)) |
| `find_median` | O(1) | — | Both heap roots are O(1) to read |
| Overall for n insertions | O(n log n) | O(n) | Every element lives in one of the two heaps |

Compare to the naive approach — keep a sorted list and binary-insert each new
element: insertion is `O(n)` (shifting elements) even though finding the
insertion point is `O(log n)`. Two heaps avoids the O(n) shift entirely.

### Decoding the median-maintenance invariant

**In plain terms.** "Cut the data in half and keep each half in a
heap that points its cheapest end at the cut — then the median is always
sitting at the top of one or both heaps, and reading it costs nothing."

That framing explains the whole design. You are not searching for the median;
you are maintaining a structure in which the median has nowhere to hide. The
two heaps face each other across the cut like two funnels mouth-to-mouth.

| Symbol | What it is |
|---|---|
| `left` | Max-heap of the smaller half. Its root is the *largest* small value |
| `right` | Min-heap of the larger half. Its root is the *smallest* large value |
| `-left[0]` | The true max of `left`. Values are stored negated so the code runs on any Python; on 3.14+ `heapq.heappush_max` avoids the negation |
| `right[0]` | The min of `right`, stored as-is |
| `O(log n)` | One push or pop — the height of a heap holding `n` items |
| `O(1)` | Reading a heap root. No traversal, it is array slot 0 |
| `n` | Elements seen so far across both heaps |

The invariant has two clauses, and both are load-bearing:

| Clause | What it says | What breaks without it |
|---|---|---|
| **Ordering** | every value in `left` <= every value in `right` | the roots are no longer the middle values; median is wrong |
| **Balance** | `len(left) == len(right)` or `len(left) == len(right) + 1` | the cut drifts off-centre; roots are middle-*ish*, not the median |

**Why balance is enough to pin the median.** With `2m` elements split `m`/`m`,
the median is the average of positions `m` and `m+1` — which are exactly the
two roots. With `2m + 1` elements split `m+1`/`m`, the median is position
`m+1`, which is exactly `left`'s root. The sizes being equal-or-one-apart is
precisely the condition that makes those statements true, which is why
`add_num` restores it after every single insertion rather than lazily.

**Walk one example.** Stream `5, 15, 1, 3, 8, 7, 9`. `left` shown
largest-first, `right` smallest-first, so the two roots are the innermost
values on each side of the `|` cut:

```
  insert   left (max-heap)      |  right (min-heap)   sizes  median  sorted so far
  ------   -----------------    |  ----------------   -----  ------  ----------------------
     5     5                    |                      1,0    5.0    [5]
    15     5                    |  15                  1,1   10.0    [5,15]
     1     5  1                 |  15                  2,1    5.0    [1,5,15]
     3     3  1                 |  5  15               2,2    4.0    [1,3,5,15]
     8     5  3  1              |  8  15               3,2    5.0    [1,3,5,8,15]
     7     5  3  1              |  7  8  15            3,3    6.0    [1,3,5,7,8,15]
     9     7  5  3  1           |  8  9  15            4,3    7.0    [1,3,5,7,8,9,15]
                       ^        |  ^
                       roots ---+--- median reads from here, always O(1)
```

<!-- clip two-halves-meet-at-the-middle -->

Three of those steps needed a rebalance: 3, 8 and 9 (which moves the 7 to the left).
The first two show both directions:

```
  INSERT 3: 3 <= 5, so it goes LEFT     -> left = {5,3,1}  right = {15}
            sizes 3,1 -> 3 > 1 + 1, too heavy on the left
            REBALANCE: pop left's root (5), push it to right
            -> left = {3,1}  right = {5,15}   sizes 2,2   balanced

  INSERT 8: 8 > 3, so it goes RIGHT     -> left = {3,1}  right = {5,8,15}
            sizes 2,3 -> right is bigger than left, not allowed
            REBALANCE: pop right's root (5), push it to left
            -> left = {5,3,1}  right = {8,15}  sizes 3,2  balanced
```

**Why both heaps stay balanced.** Each insertion adds exactly one element, so
the size difference can only ever change by one — meaning the invariant can
only ever be violated by one. A single pop-and-push therefore always restores
it; you never need a loop, and never more than one transfer. The element moved
is always a *root*, which is exactly the boundary value: moving `left`'s
maximum rightward, or `right`'s minimum leftward, keeps the ordering clause
intact for free, because the moved element was already adjacent to the cut.

**Why this complexity, and what breaks with a sorted list.** Both structures
find the median instantly once the data is arranged. The difference is the cost
of *maintaining* the arrangement under insertion:

```
  sorted list, n = 1,000,000, inserting one element:
      find position   binary search   log2(1e6) = 20 steps      cheap
      make room       shift elements  up to 500,000 moves       expensive
      -> O(n) per insertion

  two heaps, same insertion:
      push            sift up         log2(1e6) = 20 steps      cheap
      rebalance       one pop + push  20 + 20 steps             cheap
      -> O(log n) per insertion, ~60 steps total
```

A sorted array knows where the new element belongs in 20 steps, then spends up
to half a million memory moves physically making room for it. The heaps never
need a total order — only enough structure to keep the two boundary values on
top — so nothing shifts. Across a million insertions that is roughly 60 million
operations instead of 500 billion.

---

## 6. Variations & Sub-patterns

**1. Sliding Window Median (LC 480) — lazy deletion.**
Elements must also **leave** the window. Heaps don't support efficient
arbitrary removal, so use **lazy deletion**: keep a hashmap of "elements
pending removal" with counts. When an element should leave, increment its
count in the map instead of removing it immediately. Before reading either
heap's root (or rebalancing), **clean** the root: while the root is marked
for removal, pop it and decrement its pending-removal count. Track the
"effective size" of each heap (`actual_size - pending_removals`) for the
balance invariant.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["check heap top"]) --> stale{"top marked<br/>stale?"}
    stale -->|"yes"| pop["pop it,<br/>decrement counter"]
    pop --> stale
    stale -->|"no"| clean(["read / rebalance<br/>using clean top"])

    class start io
    class stale mathOp
    class pop mathOp
    class clean train
```

This clean-before-read loop runs before every peek or rebalance, so lazy
deletion never lets a phantom (already-removed) element surface as the
median.

**2. IPO / Maximize Capital (LC 502) — "pool of available items" two heaps.**
A different two-heap shape: a **min-heap of projects ordered by required
capital** (the "not yet affordable" pool) and a **max-heap of profits** (the
"currently affordable, ready to pick" pool). At each step: move every project
whose capital requirement `<=` current capital from the min-heap to the
max-heap, then pop the max-heap's root (highest profit) and add it to your
capital. Repeat `k` times. Here the two heaps represent **two different
orderings of one moving frontier**, not "smaller half / larger half."

**3. Two heaps for discrete-event simulation.**
[Single-Threaded CPU (LC 1834)](https://leetcode.com/problems/single-threaded-cpu/)
and [Process Tasks Using Servers (LC 1882)](https://leetcode.com/problems/process-tasks-using-servers/)
use one heap ordered by **arrival/availability time** and another ordered by
**selection priority** (processing time + index, or server index). At each
simulated time step, move newly-available items from the time-heap into the
priority-heap, then pop the priority-heap for the next item to process. This
"availability heap feeds a selection heap" shape recurs across many
simulation problems.

**4. Running percentile (generalizing the median).**
To track the running **p-th percentile** instead of the median, change the
size invariant: `left` should hold roughly `p%` of the elements and `right`
the remaining `(100-p)%`. The rebalancing logic is identical — only the
target size ratio changes. (In production monitoring systems, this exact
two-heap idea is one building block for streaming percentile estimators,
though specialized structures like t-digest are more common at very large
scale.)

---

## 7. Problem Bank

| Problem | Difficulty | Variation | Recognition cue / twist |
|---|---|---|---|
| [Single-Threaded CPU (LC 1834)](https://leetcode.com/problems/single-threaded-cpu/) | Medium | Simulation two heaps | Arrival-time heap feeds a selection heap (min by processing time, then index) |
| [Process Tasks Using Servers (LC 1882)](https://leetcode.com/problems/process-tasks-using-servers/) | Medium | Simulation two heaps | Free-server heap (weight, id) + busy-server heap (free-time, weight, id) |
| [Total Cost to Hire K Workers (LC 2462)](https://leetcode.com/problems/total-cost-to-hire-k-workers/) | Medium | Head + tail candidate heaps | Two min-heaps shrink toward the middle; pick the cheaper front |
| [Stock Price Fluctuation (LC 2034)](https://leetcode.com/problems/stock-price-fluctuation/) | Medium | Max-heap + min-heap, lazy deletion | Both heaps store (price, ts); discard stale tops against a `latest` map |
| [Maximum Number of Events That Can Be Attended (LC 1353)](https://leetcode.com/problems/maximum-number-of-events-that-can-be-attended/) | Medium | Heap-driven greedy scheduling | Sort by start; min-heap of end-days, attend the soonest-ending each day |
| [Furthest Building You Can Reach (LC 1642)](https://leetcode.com/problems/furthest-building-you-can-reach/) | Medium | Related — single min-heap allocation | Spend ladders on the biggest gaps; a min-heap holds the ladder gaps, and its smallest is paid with bricks |
| [Find Median from Data Stream (LC 295)](https://leetcode.com/problems/find-median-from-data-stream/) | Hard | Canonical two-heap median | Max-heap (lower half) + min-heap (upper half); rebalance so sizes differ by ≤1 |
| [Sliding Window Median (LC 480)](https://leetcode.com/problems/sliding-window-median/) | Hard | Two heaps + lazy deletion | Elements both enter and leave; defer removals with a to-delete map |
| [IPO (LC 502)](https://leetcode.com/problems/ipo/) | Hard | "Available pool" two heaps | Min-heap by capital unlocks projects into a max-heap by profit |
| [Meeting Rooms III (LC 2402)](https://leetcode.com/problems/meeting-rooms-iii/) | Hard | Free + busy room simulation | Min-heap of free room ids + min-heap of (free-time, id) busy rooms |
| [Finding MK Average (LC 1825)](https://leetcode.com/problems/finding-mk-average/) | Hard | Running percentile (3 partitions) | Generalizes the median to a trimmed mean via balanced multiset/heaps |
| [The Skyline Problem (LC 218)](https://leetcode.com/problems/the-skyline-problem/) | Hard | Running max via max-heap + lazy deletion | Sweep x-events; max-heap of active heights, discard expired tops |
| [Maximum Performance of a Team (LC 1383)](https://leetcode.com/problems/maximum-performance-of-a-team/) | Hard | Related — sort + min-heap | Sort by efficiency desc; min-heap keeps the k largest speeds |
| [Minimize Deviation in Array (LC 1675)](https://leetcode.com/problems/minimize-deviation-in-array/) | Hard | Related — single heap, range shrink | Normalize odds up, then repeatedly shrink the current max via a max-heap |
| [Median of Two Sorted Arrays (LC 4)](https://leetcode.com/problems/median-of-two-sorted-arrays/) | Hard | Anti-signal — NOT two heaps here | Binary search on a partition is O(log(min(m,n))) — see [modified_binary_search](modified_binary_search.md) |

---

## 8. Common Mistakes (BROKEN -> FIX)

**Mistake: comparing the new value to the heap's *internal* (negated)
representation instead of its actual value.**

```python
# BROKEN -- compares num directly to self.left[0], which is NEGATED
def add_num_broken(self, num: int) -> None:
    if not self.left or num <= self.left[0]:     # BUG: should be -self.left[0]
        heapq.heappush(self.left, -num)
    else:
        heapq.heappush(self.right, num)

    if len(self.left) > len(self.right) + 1:
        val = -heapq.heappop(self.left)
        heapq.heappush(self.right, val)
    elif len(self.right) > len(self.left):
        val = heapq.heappop(self.right)
        heapq.heappush(self.left, -val)
```

Trace on the stream `[10, 1, 2]` (correct median after all three should be `2`,
since sorted `[1, 2, 10]` has middle element `2`):

```
INSERT 10
  left empty -> push -10.   left = {10}   right = {}
  sizes 1,0 -> OK.  median = 10  (only element so far, correct)

INSERT 1
  self.left[0] = -10.  Is 1 <= -10?  NO (1 > -10)
  -> push 1 to right (WRONG -- 1 should go to left, the smaller half!)
  left = {10}   right = {1}
  sizes 1,1 -> balanced, no rebalance triggers
  median: equal sizes -> (-left[0] + right[0]) / 2 = (10 + 1) / 2 = 5.5

INSERT 2
  self.left[0] = -10.  Is 2 <= -10?  NO
  -> push 2 to right (again wrong)
  left = {10}   right = {1, 2}   (right heapified, root = 1)
  sizes: left=1, right=2 -> len(right) > len(left) -> rebalance:
     pop right's root (1) -> push -1 to left
     left = {10, 1}  (heapified, root = -10, i.e. max = 10)
     right = {2}
  sizes 2,1 -> OK
  median: len(left) > len(right) -> -left[0] = 10
```

**Result: `10`. Correct answer: `2`.** The broken comparison
`num <= self.left[0]` compares `1` to `-10` (always false for any reasonable
positive `num` once `left` holds a positive maximum), so almost every new
value is misrouted to `right` on arrival. Rebalancing only fixes *sizes*, not
*which values* ended up on which side — so `left` ends up holding `{10, 1}`
(max = 10) while `right` holds `{2}`, violating the core invariant
`max(left) <= min(right)` (`10 > 2`).

```python
# FIX -- negate self.left[0] back to compare against the ACTUAL max of left
def add_num(self, num: int) -> None:
    if not self.left or num <= -self.left[0]:    # FIX: -self.left[0] is the true max
        heapq.heappush(self.left, -num)
    else:
        heapq.heappush(self.right, num)

    if len(self.left) > len(self.right) + 1:
        val = -heapq.heappop(self.left)
        heapq.heappush(self.right, val)
    elif len(self.right) > len(self.left):
        val = heapq.heappop(self.right)
        heapq.heappush(self.left, -val)
```

Re-tracing `[10, 1, 2]` with the fix: insert 10 -> `left={10}`. Insert 1:
`1 <= -(-10)=10`? Yes -> push to left -> `left={10,1}`, sizes 2,0 -> rebalance
moves `10` to right -> `left={1}`, `right={10}` -> median `(1+10)/2=5.5`
(correct for `[10,1]`). Insert 2: `2 <= -(-1)=1`? No -> push to right ->
`right={2,10}` (root 2) -> sizes 1,2 -> rebalance moves `2` to left ->
`left={1,2}` (root -2, max=2), `right={10}` -> median: `len(left) >
len(right)` -> `2`. **Correct.** The lesson: **whenever a heap stores negated
values to simulate a max-heap, every comparison against that heap's root must
re-negate it back to the real value** — mixing negated and non-negated values
in the same comparison silently corrupts the invariant without raising an
error.

---

## 9. Related Patterns & When to Switch

- **[Top-K Elements](top_k_elements.md)** — a single heap of *fixed size k*
  for "the best k so far," vs. two heaps of *growing, balanced* size for "the
  middle of everything so far." If `k` doesn't change as the stream grows,
  it's top-k, not two heaps.
- **[K-Way Merge](k_way_merge.md)** — a heap with one entry *per source
  sequence*, an entirely different invariant from "split one stream into two
  balanced halves."
- **[Modified Binary Search](modified_binary_search.md)** — for **Median of
  Two Sorted Arrays**, binary search on the partition point is
  `O(log(min(m,n)))`, strictly better than any heap-based `O((m+n)
  log(m+n))` approach. Two heaps are for *streaming* medians; binary search
  is for *static, pre-sorted* medians.
- **Monotonic deque** (see [monotonic_stack.md §6](monotonic_stack.md#6-variations--sub-patterns))
  — for sliding window **maximum/minimum** (a single extreme), not median;
  O(1) amortized vs. O(log k).

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    q0(["need a boundary value<br/>from a growing stream?"]) --> q1{"fixed-size k<br/>best-so-far?"}
    q1 -->|"yes"| topk["Top-K Elements<br/>one heap, size k"]
    q1 -->|"no"| q2{"merging k already-<br/>sorted sources?"}
    q2 -->|"yes"| kmerge["K-Way Merge<br/>one entry per source"]
    q2 -->|"no"| q3{"need one extreme<br/>over a window?"}
    q3 -->|"yes"| deque["Monotonic Deque<br/>O(1) amortized"]
    q3 -->|"no"| q4{"data static and<br/>already sorted?"}
    q4 -->|"yes"| binsearch["Binary Search<br/>on partition point"]
    q4 -->|"no"| twoheaps(["Two Heaps<br/>this pattern"])

    class q0 io
    class q1,q2,q3,q4 mathOp
    class topk,kmerge,deque,binsearch frozen
    class twoheaps train
```

K-way merge keeps one heap entry per source sequence, the monotonic deque
answers a single extreme in O(1) amortized versus two heaps' O(log k), and
binary search on a partition point is O(log(min(m,n))) for static pre-sorted
arrays — reach for two heaps only after each narrower question answers "no."

---

## 10. Cross-links

- Concept module: [heaps_and_priority_queues](../heaps_and_priority_queues/heaps_and_priority_queues.md)
  — heap invariants, why root access is O(1) but pop/push is O(log n).
- Applied: [java/collections_internals](../../java/collections_internals/collections_internals.md) —
  `PriorityQueue` (min-heap by default, reverse `Comparator` for a max-heap);
  `TreeMap`/`TreeSet` as an alternative order-statistics structure for sliding
  window median (supports `O(log n)` removal of arbitrary elements, avoiding
  lazy deletion).
- Applied: [hld/caching](../../hld/caching/caching.md) — frequency- and recency-based
  eviction policies (LFU) share the "two ordered structures, one frontier"
  shape with the IPO/simulation variants in §6.
- Master recognition engine: [dsa_patterns/dsa_patterns.md](dsa_patterns.md).
- Sibling patterns: [top_k_elements.md](top_k_elements.md),
  [k_way_merge.md](k_way_merge.md).

---

## 11. Interview Q&A

**Q: Why a max-heap for the smaller half and a min-heap for the larger half — why not the other way around?**
**Short:** A max-heap exposes the smaller half's largest element and a min-heap the larger half's smallest — both needed at the boundary in O(1).
The median sits at the *boundary* between the two halves. To read the
boundary in O(1), you need the **largest** element of the smaller half
(closest to the boundary from below) and the **smallest** element of the
larger half (closest from above). A max-heap exposes its largest element at
the root in O(1); a min-heap exposes its smallest. Swapping them would put
the *farthest-from-the-median* elements at the roots, useless for computing
the median.

**Q: How does the size-balance invariant guarantee O(1) median lookup?**
**Short:** The size invariant leaves only two cases — equal halves average both roots, or the left half's extra element is the median — both O(1) reads.
The invariant `len(left) == len(right)` or `len(left) == len(right) + 1`
means there are only two cases: equal sizes (median = average of both roots)
or `left` has exactly one more element (median = `left`'s root, the
"middle" element of an odd-sized dataset). Both cases read directly from the
two roots — no traversal needed. The `O(log n)` rebalancing on every insert
is what *maintains* this invariant so the O(1) read remains valid.

**Q: In the BROKEN→FIX trace, why does rebalancing (which only depends on sizes) fail to fix a values-based invariant violation?**
**Short:** Rebalancing only moves elements based on heap sizes, so it can restore correct counts while leaving the wrong values on each side undetected.
Rebalancing moves elements between heaps based purely on **counts**
(`len(left)` vs `len(right)`) to restore the size invariant — it has no
mechanism to verify `max(left) <= min(right)`. If the *initial routing*
(before rebalancing) puts a value on the wrong side, rebalancing can restore
the correct *sizes* while leaving the *wrong elements* on each side, silently
violating `max(left) <= min(right)` without throwing any error. This is why
the routing comparison (`num <= -self.left[0]`) must be correct independent
of rebalancing — rebalancing is a size-correction mechanism, not a
value-correction mechanism.

**Q: Sliding Window Median — why can't you just call a `heap.remove(x)` when an element leaves the window?**
**Short:** Removing an arbitrary heap element costs O(n); lazy deletion marks it removed in a hashmap and discards it only when it surfaces at the root.
Python's `heapq` (and most binary heap implementations) only support O(1)
peek and O(log n) pop **of the root** — removing an *arbitrary* element
requires an O(n) linear scan to find it, then O(log n) to re-heapify, making
each removal O(n) overall. **Lazy deletion** avoids this: mark the element as
"to be removed" in a hashmap (O(1)), and only actually pop it from a heap
when it happens to surface at the root during a future operation — at which
point popping the root is back to O(log n).

**Q: IPO/Maximize Capital — how is "two heaps" used differently here than in median-finding?**
**Short:** IPO's two heaps track two states of the same items — not-yet-affordable and now-affordable — with a one-way migration, not a size-balanced split.
In median-finding, the two heaps represent a **size-balanced split of one
sorted sequence** (smaller half / larger half), and elements move between
them to *maintain* that balance. In IPO, the two heaps represent **two
different states of the same item set** — "not yet affordable" (ordered by
capital requirement, min-heap) and "currently affordable" (ordered by profit,
max-heap). Items move *permanently* from the first to the second as your
capital grows; there's no "balance" invariant, just a one-way migration
driven by a threshold.

**Q: What's the time/space complexity of `add_num` and `find_median`, and why the asymmetry?**
**Short:** `add_num` costs O(log n) for a push plus rebalance, while `find_median` is O(1) since it only reads each heap's root array index.
`add_num` is `O(log n)`: one `heappush` (`O(log n)`) plus at most one
rebalance (`heappop` + `heappush`, also `O(log n)`). `find_median` is `O(1)`:
it only reads `heap[0]` from each heap, which is a plain array index, not a
heap operation. The asymmetry is the entire point of the pattern — you pay
`O(log n)` *once per insertion* so that *every* median query afterward is
free, which is far better than re-sorting (`O(n log n)`) on every query.

**Q: Why is Median of Two Sorted Arrays not typically solved with two heaps in the optimal solution?**
**Short:** Both arrays are already sorted and static, so heaping them costs O((m+n) log(m+n)), far worse than the optimal O(log(min(m,n))) partition search.
Both input arrays are *already fully sorted and static* — there's no
streaming. Pouring `m + n` elements into two heaps costs `O((m+n) log(m+n))`,
which is **worse** than just merging the two arrays directly (`O(m+n)`), and
far worse than the optimal `O(log(min(m,n)))` binary-search-on-a-partition
approach (see [modified_binary_search](modified_binary_search.md)). Two heaps
shine when data *arrives incrementally*; for static, pre-sorted data, a
one-shot algorithm tailored to that structure wins.

**Q: How would you extend this to track the running p-th percentile instead of the median?**
**Short:** Size the left heap to roughly p percent of n and the right heap to the rest, rebalancing the same way — the median is just the p=50 case.
Change the target size ratio: instead of keeping `left` and `right` within
one element of equal size, keep `len(left) ~= p% * n` and
`len(right) ~= (100-p)% * n`. The rebalancing logic is structurally identical
— move the boundary element between heaps whenever the ratio drifts outside
tolerance. The median is the special case `p = 50`.

**Q: Does the algorithm still work correctly with duplicate values?**
**Short:** Yes — heaps handle duplicates natively, and the `<=` comparison deterministically routes a boundary-value duplicate to the left heap.
Yes — heaps handle duplicates natively (multiple entries with the same value
are valid), and the comparison `num <= -self.left[0]` uses `<=`, so a
duplicate of the current boundary value is deterministically routed to
`left` without any special-casing. The invariant `max(left) <= min(right)`
permits `max(left) == min(right)` when duplicates straddle the boundary.

**Q: Single-Threaded CPU and Process Tasks Using Servers — how do these "two heap" problems differ structurally from median-finding?**
**Short:** These are discrete-event simulations where one heap tracks availability and the other selection priority, with no size-balance invariant.
These are **discrete-event simulations**, not balanced-partition problems.
One heap orders items by *when they become available* (arrival time, or
server free-time); the other orders *available* items by *selection
priority* (shortest processing time, or smallest server index). Each
simulation step: pop newly-available items from the first heap into the
second, then pop the second heap to pick the next item to process. There is
no size-balance invariant between the two heaps — they represent
"not yet eligible" vs. "eligible and ranked," a fundamentally different
relationship than "smaller half / larger half."

**Q: What's the space complexity, and can it be reduced?**
**Short:** Space is O(n) since every element is retained forever for exact medians; approximate algorithms like t-digest trade exactness for less space.
`O(n)` — every inserted element lives in exactly one of the two heaps,
forever (for the streaming median problem, you must retain all history to
support the running median). This cannot be reduced for *exact* medians of an
unbounded stream; approximate streaming-median algorithms (e.g., t-digest,
P-square) trade exactness for `O(1)` or `O(log n)` space when only an
approximate percentile is acceptable — relevant for production metrics
systems tracking p50/p99 latencies over millions of events.

**Q: `find_median` returns a `float` even when `len(left) > len(right)` (an integer value) — is that necessary?**
**Short:** Casting the odd-size integer median to float keeps one consistent return type, matching what the even-size case's averaging already requires.
LeetCode's `MedianFinder.findMedian()` is typed to return `double`
(Python: `float`) because the **even-size case** averages two integers and
may produce a `.5` result. For consistency (a single return type regardless
of parity), the odd-size case is also cast to `float`. If your language or
problem statement allows a union return type, you could return `int` for the
odd case and `float` for the even case — but matching the declared return
type is usually required by the test harness.
