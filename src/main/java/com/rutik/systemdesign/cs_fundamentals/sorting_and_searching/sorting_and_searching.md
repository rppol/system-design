# Sorting and Searching

> Putting things in order and finding things fast — the two most pervasive operations in all of computing.

---

## 1. Concept Overview

Sorting transforms an unordered collection into an ordered one. Searching locates a target within a collection. Together they underpin databases (B-tree inserts maintain order; binary search drives index lookups), operating systems (process schedulers maintain run-queue order), compilers (symbol tables are sorted for O(log n) lookup), and nearly every interview coding problem.

This module covers comparison-based sorting (merge sort, quicksort, heapsort), non-comparison sorting (counting sort, radix sort), binary search and its variants, and the fundamental lower bound proof that no comparison sort can do better than Ω(n log n).

---

## 2. Intuition

> **One-line analogy**: Sorting is like organizing a library — comparison sort is alphabetizing by reading each title, while non-comparison sort is routing books directly to pre-labeled shelves without ever comparing two titles.

**Mental model**: Every comparison sort operates by deciding "which of A and B comes first?" The decision tree for all possible orderings of n elements has n! leaves. A binary tree of depth d has at most 2^d leaves, so d ≥ log₂(n!) ≈ n log n. This is why Ω(n log n) is the floor — any algorithm that makes fewer comparisons cannot distinguish all n! permutations.

**Why it matters**: Sorting is O(n log n) in practice and worth its cost when: subsequent binary searches each save O(n) → O(log n), sort-merge joins process large datasets, or the sorted order itself is the deliverable. Searching is ubiquitous because almost all data retrieval reduces to "find this key."

**Key insight**: Binary search is not just for sorted arrays. The real pattern is: *binary search on an answer space*. Whenever you can check "is X feasible?" in O(f(n)), binary search over the answer range finds the minimum feasible X in O(f(n) · log(range)) — used for capacity planning, rope cutting, and many "find minimum maximum" problems.

---

## 3. Core Principles

**Comparison sort lower bound**: Any comparison-based sort requires Ω(n log n) comparisons in the worst case. Proof: the decision tree has n! leaves, minimum height ≥ log₂(n!), and since n! ≥ (n/e)ⁿ that gives log₂(n!) ≥ n log₂ n − n log₂ e ≈ n log₂ n − 1.443n = Ω(n log n).

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    R{"a vs b"} -->|"a before b"| N1{"b vs c"}
    R -->|"a after b"| N2{"a vs c"}

    N1 -->|"b before c"| L1(["a,b,c"])
    N1 -->|"b after c"| N3{"a vs c"}
    N3 -->|"a before c"| L2(["a,c,b"])
    N3 -->|"a after c"| L3(["c,a,b"])

    N2 -->|"a before c"| L4(["b,a,c"])
    N2 -->|"a after c"| N4{"b vs c"}
    N4 -->|"b before c"| L5(["b,c,a"])
    N4 -->|"b after c"| L6(["c,b,a"])

    class R,N1,N2,N3,N4 mathOp
    class L1,L2,L3,L4,L5,L6 io
```

*A concrete decision tree for 3 elements (a, b, c): each diamond is one comparison, each pill is one of the 3! = 6 possible orderings. The tree needs height ≥ log₂(6) ≈ 2.58, so at least 3 comparisons — the same counting argument scales to n log n comparisons for n elements.*

**Stability**: A sort is stable if equal elements maintain their original relative order. Merge sort and insertion sort are naturally stable. Quicksort and heapsort are not (without extra bookkeeping). Stability matters for multi-key sorts (sort by department, then by salary within department).

**In-place vs auxiliary space**: In-place sorts rearrange the array itself. Heapsort needs O(1) extra space (an iterative sift-down uses a handful of index variables). Quicksort's partition is likewise O(1), and its usual O(log n) space figure *is* the recursion stack — O(log n) frames when partitions split evenly, degenerating to O(n) frames when they do not. Merge sort requires O(n) auxiliary space for the merge buffer regardless — a real constraint for large-n or memory-constrained environments.

**Adaptive sorts**: Some sorts exploit existing order in the input. Insertion sort is O(n) on nearly-sorted input (each element travels a short distance). TimSort (Python's `list.sort()`, Java's `Arrays.sort()` for objects) achieves O(n) on already-sorted data by detecting "runs" and merging them — this is why sorting an almost-sorted list is faster in practice.

**Non-comparison sorts**: When keys are bounded integers (or can be mapped to them), counting sort achieves O(n + k) where k is the key range, and radix sort achieves O(d(n + k)) where d is the number of digits. They bypass the Ω(n log n) lower bound because they do not use comparisons — they use array indexing (key-as-index).

---

## 4. Types / Architectures / Strategies

### Comparison Sorts

| Sort | Best | Average | Worst | Space | Stable | Notes |
|------|------|---------|-------|-------|--------|-------|
| Merge sort | O(n log n) | O(n log n) | O(n log n) | O(n) | Yes | Predictable; used for external sort |
| Quicksort | O(n log n) | O(n log n) | O(n²) | O(log n) | No | Fast in practice; cache-friendly |
| Heapsort | O(n log n) | O(n log n) | O(n log n) | O(1) | No | Consistent; poor cache behaviour |
| Insertion sort | O(n) | O(n²) | O(n²) | O(1) | Yes | Best for small n (≤32) or nearly sorted |
| TimSort | O(n) | O(n log n) | O(n log n) | O(n) | Yes | Python's built-in; detects runs |
| Intro sort | O(n log n) | O(n log n) | O(n log n) | O(log n) | No | C++ `std::sort`; hybrid quick/heap/insertion |
| pdqsort | O(n) | O(n log n) | O(n log n) | O(log n) | No | Go `sort` and `slices`; O(nk) for k distinct keys; linear on sorted and reversed input |
| driftsort | O(n) | O(n log n) | O(n log n) | O(n) | Yes | Rust `slice::sort` since 1.81; quicksort average case plus mergesort run detection |

### Non-Comparison Sorts

| Sort | Time | Space | Stable | Constraint |
|------|------|-------|--------|------------|
| Counting sort | O(n + k) | O(n + k) | Yes | Keys are non-negative integers in [0, k) |
| Radix sort (LSD) | O(d(n + k)) | O(n + k) | Yes | Keys decomposable into d digits, each in [0, k) |
| Bucket sort | O(n + k) avg | O(n + k) | Depends | Keys uniformly distributed in a range |

### Binary Search Variants

| Variant | Returns | Use case |
|---------|---------|----------|
| Standard | Index or -1 | Exact match |
| Left bound (lower_bound) | First index where arr[i] ≥ target | First occurrence, insert position |
| Right bound (upper_bound) | First index where arr[i] > target | Last occurrence, count of target |
| Answer-space search | Minimum feasible value | "Find min X such that condition(X)" |

---

## 5. Architecture Diagrams

### Merge Sort — Divide and Merge

<!-- clip merge-takes-the-smaller-head instead -->
```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["5,2,4,6,1,3"]) --> B("split 5,2,4")
    A --> C("split 6,1,3")
    B --> D("split 5,2")
    B --> E("4")
    C --> F("split 6,1")
    C --> G("3")
    D --> H("5")
    D --> I("2")
    F --> J("6")
    F --> K("1")

    H --> M1("merge 2,5")
    I --> M1
    M1 --> M2("merge 2,4,5")
    E --> M2

    J --> M3("merge 1,6")
    K --> M3
    M3 --> M4("merge 1,3,6")
    G --> M4

    M2 --> Z(["1,2,3,4,5,6"])
    M4 --> Z

    class A,Z io
    class B,C,D,F mathOp
    class E,G,H,I,J,K base
    class M1,M2,M3,M4 train
```

*Each level performs O(n) merge work across log n levels, giving O(n log n) total: divide halves the list down to single numbers, then merge joins the parts again in sorted order.*

**The idea behind it.** The recurrence `T(n) = 2T(n/2) + n` says: "sorting `n` things costs two half-sized sorts, plus one full sweep to zip the two halves back together."

That framing matters because it separates the two costs that people conflate. The *halving* decides how many rounds you do; the *sweep* decides what each round costs. Neither alone gives you `n log n` — the product does.

| Symbol | What it is |
|--------|------------|
| `T(n)` | Time to sort an input of size `n`. The thing you are solving for |
| `2T(n/2)` | The two recursive sorts of each half. This is where the *halving* comes from |
| `+ n` | The merge sweep. Every one of the `n` elements is copied exactly once |
| `log n` | How many times you can halve `n` before hitting 1. The number of merge rounds |
| `O(n log n)` | Rounds (`log n`) times work per round (`n`) |

**Walk one example.** Merge sort on `n = 16`, counted round by round:

```
  n = 16                          merges at    each merge     elements touched
  merge round                     this round   covers         this round
  ---------------------------------------------------------------------------
  round 1: singles  -> runs of 2       8            2                16
  round 2: runs of 2 -> runs of 4      4            4                16
  round 3: runs of 4 -> runs of 8      2            8                16
  round 4: runs of 8 -> runs of 16     1           16                16
  ---------------------------------------------------------------------------
  rounds = log2(16) = 4                total = 4 rounds x 16 = 64 element moves
```

The merges get fewer and fatter as you go up, but the two effects cancel exactly: `8 x 2 = 4 x 4 = 2 x 8 = 1 x 16 = 16`. Every level costs `n`, and there are `log2(n)` levels, so the total is `n log n`. That is the whole proof, made countable.

Here is what those growth rates mean at real input sizes:

```
  n            O(log n)     O(n)       O(n log n)         O(n^2)
  1,000              10      1,000         10,000        1,000,000
  1,000,000          20  1,000,000     20,000,000    1,000,000,000,000
```

**Why this complexity matters in production.** The gap between `O(n log n)` and `O(n^2)` at a million records is 20 million operations versus a trillion — roughly 50,000x. A request that returns in 40 ms under merge sort takes over half an hour under a quadratic sort. The failure mode is not "slower"; it is a request timeout, a thread pinned for minutes, and a connection pool drained by the queued callers behind it.

### Quicksort — Partition Around Pivot

```
Input: [3, 6, 8, 10, 1, 2, 1], pivot = last element (1)
Lomuto partition:
  i=-1, j scans 0..5
  arr[j]=3 > 1: skip
  arr[j]=6 > 1: skip
  arr[j]=8 > 1: skip
  arr[j]=10> 1: skip
  arr[j]=1 <= 1: swap arr[++i]=arr[0] with arr[4] -> [1, 6, 8, 10, 3, 2, 1]
  arr[j]=2 > 1: skip
  swap pivot (arr[6]) with arr[i+1=1] -> [1, 1, 8, 10, 3, 2, 6]
         ^pivot at index 1^
  Recurse on [1] and [8, 10, 3, 2, 6]

Worst case: sorted input, always pick last as pivot
  -> pivot lands at index 0 or n-1 every time
  -> n recursive calls each doing O(n) work = O(n^2)
```

<!-- clip small-ones-go-left-of-the-wall -->

**Stated plainly.** "Quicksort is fast only when the pivot lands near the middle; if it lands at an end every time, you peel off one element per pass instead of halving, and the algorithm degenerates into a very expensive bubble sort."

That framing matters because quicksort's `O(n log n)` is an *average*, not a guarantee. Merge sort's bound holds for every input. Quicksort's holds only for inputs whose pivots happen to split well — and the input that breaks it is the most common input in production: already-sorted data.

| Symbol | What it is |
|--------|------------|
| `O(n log n)` | The average case. Pivot splits roughly in half, so depth is `log n` |
| `O(n^2)` | The worst case. Pivot splits off one element, so depth is `n` |
| `n(n-1)/2` | Sum of `n-1 + n-2 + ... + 1`. The degenerate comparison count |
| `Theta(log n)` stack | Healthy recursion depth. Degenerates to `Theta(n)` frames on sorted input |

**Walk one example.** Sorted input `[1,2,3,4,5,6,7,8]`, always taking the last element as pivot:

<!-- clip sorted-input-gives-the-worst-cut instead -->
```
  call   subarray being partitioned   size   comparisons   pivot ends up
  ------------------------------------------------------------------------
    1    1 2 3 4 5 6 7 8                8         7        far right (8)
    2    1 2 3 4 5 6 7                  7         6        far right (7)
    3    1 2 3 4 5 6                    6         5        far right (6)
    4    1 2 3 4 5                      5         4        far right (5)
    5    1 2 3 4                        4         3        far right (4)
    6    1 2 3                          3         2        far right (3)
    7    1 2                            2         1        far right (2)
  ------------------------------------------------------------------------
  total = 7+6+5+4+3+2+1 = 28 = n(n-1)/2       recursion depth = 7 = n-1
```

Nothing is ever halved. Each partition removes exactly one element, so you get `n` levels of `O(n)` work instead of `log n` levels of `O(n)`. At `n = 1,000,000` that is the difference between:

```
  well-chosen pivot   n log2 n     =        20,000,000 comparisons
  degenerate pivot    n(n-1)/2     =   499,999,500,000 comparisons   (~25,000x)
```

**Why this complexity matters in production.** Two things break, and the second is worse. First, the timeout: 500 billion comparisons will not finish inside any request budget. Second, the stack — `n-1 = 999,999` recursion frames overflows the call stack and crashes the process outright, so you get a hard fault rather than a slow response. Because sorted input is the trigger, an attacker who can control the order of submitted data can force this deliberately; that is the classic quicksort denial-of-service. Randomising the pivot (or median-of-three, or Introsort's heapsort fallback at depth `2 log n`) removes the attacker's ability to pick a bad input, which is exactly what `_partition` buys below.

### Counting Sort

<!-- clip count-first-then-place instead -->
```
Input: [4, 2, 2, 8, 3, 3, 1], k=9

Step 1 — count occurrences:
  count = [0, 1, 2, 2, 1, 0, 0, 0, 1]
           idx:0  1  2  3  4  5  6  7  8

Step 2 — prefix sums (cumulative positions):
  count = [0, 1, 3, 5, 6, 6, 6, 6, 7]

Step 3 — place elements (right-to-left for stability):
  Input[6]=1 -> output[count[1]-1=0]=1, count[1]=0
  Input[5]=3 -> output[count[3]-1=4]=3, count[3]=4
  ...
  Output: [1, 2, 2, 3, 3, 4, 8]
```

### Binary Search — Left Bound

```
arr = [1, 2, 2, 2, 3, 4], target = 2

lo=0, hi=6                 (hi = len(arr), an exclusive bound)
  mid=3, arr[3]=2 >= target: hi=3
lo=0, hi=3
  mid=1, arr[1]=2 >= target: hi=1
lo=0, hi=1
  mid=0, arr[0]=1 < target: lo=1
lo=1, hi=1 -> return 1  (first index of 2)
```

**What the formula is telling you.** `O(log n)` says: "every probe throws away half of what is left, so the question is not how big the array is — it is how many times you can halve it before nothing remains."

That framing matters because `log n` grows absurdly slowly, and people underestimate this. Going from a thousand elements to a million elements does not multiply the work by a thousand. It adds ten probes.

| Symbol | What it is |
|--------|------------|
| `O(log n)` | Cost grows by 1 step each time `n` *doubles* — not each time `n` grows by 1 |
| `log2(n)` | How many halvings take `n` down to 1. `log2(1,048,576) = 20` |
| `mid` | The probe point. Splits the live range into two halves |
| `lo`, `hi` | The live range. Everything outside it has been eliminated for good |

**Walk one example.** Search a sorted array of 1,000,000 elements. Count the surviving candidates after each probe:

```
  probe   candidates still in play      probe   candidates still in play
  ---------------------------------------------------------------------
    1              1,000,000             11                     976
    2                500,000             12                     488
    3                250,000             13                     244
    4                125,000             14                     122
    5                 62,500             15                      61
    6                 31,250             16                      30
    7                 15,625             17                      15
    8                  7,812             18                       7
    9                  3,906             19                       3
   10                  1,953             20                       1  <- done
  ---------------------------------------------------------------------
  20 probes total. Linear scan of the same array: up to 1,000,000 probes.
```

Twenty comparisons to find one row among a million. Double the array to two million and it becomes twenty-one. This is why every index in every database is a logarithmic structure: a B+Tree lookup is this same table with a higher branching factor.

**Why this complexity matters in production.** The failure mode is the one that hides. An `O(n)` scan where an `O(log n)` probe belonged looks perfectly healthy in development against 500 rows — 500 versus 9 operations is invisible. It only breaks after the table grows, and it breaks nonlinearly: the scan degrades in direct proportion to data growth while the probe barely moves. This is the archetypal "it was fine last quarter" latency regression, and the cause is almost always a missing index turning a logarithmic lookup back into a linear one.

---

## 6. How It Works — Detailed Mechanics

### Merge Sort

```python
from __future__ import annotations
from typing import List, Optional


def merge_sort(arr: List[int]) -> List[int]:
    if len(arr) <= 1:
        return arr
    mid = len(arr) // 2
    left = merge_sort(arr[:mid])
    right = merge_sort(arr[mid:])
    return _merge(left, right)


def _merge(left: List[int], right: List[int]) -> List[int]:
    result: List[int] = []
    i = j = 0
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:   # <= preserves stability
            result.append(left[i]); i += 1
        else:
            result.append(right[j]); j += 1
    result.extend(left[i:])
    result.extend(right[j:])
    return result
```

**Bottom-up merge sort** (iterative, avoids recursion overhead — it sorts the caller's array in place, but `_merge_into` still copies each half, so auxiliary space is O(n), not O(1)):

```python
def merge_sort_inplace(arr: List[int]) -> None:
    n = len(arr)
    width = 1
    while width < n:
        for lo in range(0, n, 2 * width):
            mid = min(lo + width, n)
            hi = min(lo + 2 * width, n)
            _merge_into(arr, lo, mid, hi)
        width *= 2


def _merge_into(arr: List[int], lo: int, mid: int, hi: int) -> None:
    left = arr[lo:mid]
    right = arr[mid:hi]
    i = j = 0; k = lo
    while i < len(left) and j < len(right):
        if left[i] <= right[j]:
            arr[k] = left[i]; i += 1
        else:
            arr[k] = right[j]; j += 1
        k += 1
    while i < len(left): arr[k] = left[i]; i += 1; k += 1
    while j < len(right): arr[k] = right[j]; j += 1; k += 1
```

### Quicksort with Randomised Pivot

```python
import random


def quicksort(arr: List[int], lo: int = 0, hi: Optional[int] = None) -> None:
    # Sentinel must be None, not -1: a partition that lands the pivot at index 0
    # recurses with hi = -1, which a `hi == -1` check would silently reset to
    # len(arr) - 1 and restart the sort over the whole array.
    if hi is None:
        hi = len(arr) - 1
    if lo >= hi:
        return
    pivot_idx = _partition(arr, lo, hi)
    quicksort(arr, lo, pivot_idx - 1)
    quicksort(arr, pivot_idx + 1, hi)


def _partition(arr: List[int], lo: int, hi: int) -> int:
    # Randomise pivot to avoid O(n^2) on sorted input
    rand_idx = random.randint(lo, hi)
    arr[rand_idx], arr[hi] = arr[hi], arr[rand_idx]
    pivot = arr[hi]
    i = lo - 1
    for j in range(lo, hi):
        if arr[j] <= pivot:
            i += 1
            arr[i], arr[j] = arr[j], arr[i]
    arr[i + 1], arr[hi] = arr[hi], arr[i + 1]
    return i + 1
```

**Three-way partition (Dutch National Flag)** — handles many duplicate keys, improving from O(n log n) to O(n) when all keys are equal:

```python
def quicksort_3way(arr: List[int], lo: int, hi: int) -> None:
    if lo >= hi:
        return
    lt, gt = lo, hi
    pivot = arr[lo]
    i = lo + 1
    while i <= gt:
        if arr[i] < pivot:
            arr[lt], arr[i] = arr[i], arr[lt]; lt += 1; i += 1
        elif arr[i] > pivot:
            arr[i], arr[gt] = arr[gt], arr[i]; gt -= 1
        else:
            i += 1
    # arr[lo..lt-1] < pivot, arr[lt..gt] == pivot, arr[gt+1..hi] > pivot
    quicksort_3way(arr, lo, lt - 1)
    quicksort_3way(arr, gt + 1, hi)
```

### Pattern-Defeating Quicksort (pdqsort)

Introsort fixes quicksort's worst case but still pays full `n log n` on inputs that are already
sorted or full of duplicates. Orson Peters' pdqsort (2016; paper arXiv 2106.05123) keeps introsort's
guarantee and adds detectors for those patterns. Constants below are from the reference
implementation (`pdqsort.h`).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    start(["Partition<br/>of size n"]) --> small{"n < 24?"}
    small -->|"yes"| ins(["Insertion sort"])
    small -->|"no"| piv(["Median-of-3<br/>ninther if n > 128"])
    piv --> dup{"Pivot equals<br/>previous pivot?"}
    dup -->|"yes"| eq(["partition_left<br/>drop all equal keys"])
    dup -->|"no"| part(["Block partition<br/>branchless"])
    part --> bad{"Smaller side<br/>under n/8?"}
    bad -->|"yes"| shuf(["Shuffle 4 elements<br/>heapsort after log n"])
    bad -->|"no, 0 swaps"| pis(["Partial insertion sort<br/>give up after 8 moves"])
    class start io
    class small,dup,bad mathOp
    class ins,eq,pis train
    class shuf mathOp
    class piv,part req
```

Each detector targets one pattern:

| Mechanism | Pattern it defeats | Effect |
|-----------|-------------------|--------|
| Pivot equals the element just left of the partition (the previous pivot) | Many duplicates | `partition_left` puts all keys equal to the pivot in one group and never recurses on them; worst case `O(nk)` for k distinct values |
| Partition made zero swaps and is balanced | Sorted or nearly sorted input | Try insertion sort, abort after 8 element moves; sorted and reversed inputs finish in `O(n)` |
| Smaller side under 1/8 of the range | Adversarial or patterned input that defeats median-of-3 | Swap 4 elements at fixed positions to break the pattern; after `log n` bad partitions, switch to heapsort for the `O(n log n)` bound |
| BlockQuicksort partitioning (Edelkamp and Weiss) with 64-element index buffers | Branch mispredictions on random data | Comparisons fill buffers without branches, so a random comparison outcome does not stall the pipeline |

The pattern-breaking shuffle is deterministic, so pdqsort needs no random number generator and
always gives the same output order for the same input.

**Where it ships, and what replaced it:**

| Runtime | Unstable sort | Stable sort |
|---------|---------------|-------------|
| Go (since 1.19) | pdqsort in `sort.Sort`, `sort.Slice`, and `slices.Sort` | `sort.Stable`, `slices.SortStableFunc`: a separate in-place stable algorithm |
| Rust (since 1.81) | ipnsort (Bergdoll and Peters): quicksort average case, heapsort fallback | driftsort (Peters and Bergdoll): quicksort average case with mergesort run detection |
| Rust (before 1.81) | pdqsort | TimSort-style merge sort |

Rust's documentation states for both 1.81 sorts: linear time on fully sorted and reversed input,
expected `O(n log k)` on input with k distinct elements. Both also detect a comparator that is not a
total order and may **panic** instead of returning silently scrambled data. Code that sorted floats
with `partial_cmp(...).unwrap_or(Equal)` (NaN treated as equal to everything) breaks transitivity
and can now panic; use `f64::total_cmp`.

### Counting Sort

```python
def counting_sort(arr: List[int], k: int) -> List[int]:
    """Sort arr where all values in [0, k). O(n+k) time and space."""
    count = [0] * k
    for x in arr:
        count[x] += 1
    # prefix sums: count[i] = number of elements <= i
    for i in range(1, k):
        count[i] += count[i - 1]
    output = [0] * len(arr)
    # right-to-left preserves stability
    for x in reversed(arr):
        count[x] -= 1
        output[count[x]] = x
    return output
```

### Radix Sort (LSD)

<!-- clip last-digit-first -->

```python
def radix_sort(arr: List[int]) -> List[int]:
    """LSD radix sort. All values must be non-negative."""
    if not arr:
        return arr
    max_val = max(arr)
    exp = 1
    while max_val // exp > 0:
        arr = _counting_sort_by_digit(arr, exp)
        exp *= 10
    return arr


def _counting_sort_by_digit(arr: List[int], exp: int) -> List[int]:
    k = 10
    count = [0] * k
    for x in arr:
        count[(x // exp) % 10] += 1
    for i in range(1, k):
        count[i] += count[i - 1]
    output = [0] * len(arr)
    for x in reversed(arr):
        digit = (x // exp) % 10
        count[digit] -= 1
        output[count[digit]] = x
    return output
```

**What this actually says.** `O(n + k)` says: "walk the input once, walk the key range once — and never compare two elements to each other at all."

That framing matters because it explains how these sorts *escape* the `n log n` floor rather than beating it. The lower bound applies to algorithms that learn about the order only by asking "is a before b?" Counting sort never asks. It uses the key itself as an array index, so the value tells it the position directly. A rule about comparison-based algorithms simply does not bind an algorithm that makes no comparisons.

| Symbol | What it is |
|--------|------------|
| `n` | Number of elements to sort |
| `k` | Size of the key *range* — how many distinct buckets, not how many items |
| `O(n + k)` | One pass over the items, one pass over the buckets. Counting sort |
| `d` | Number of digit positions (passes). For 32-bit ints base 256, `d = 4` |
| `O(d(n + k))` | Radix sort: one stable counting sort per digit |

**Walk one example.** The same `n = 1,000,000` under three regimes:

```
  scenario                         n           k          ops        verdict
  ---------------------------------------------------------------------------
  ages 0..99                1,000,000         100    1,000,100    beats n log n
  32-bit ids, radix d=4     1,000,000         256   ~4,001,024    beats n log n
  full int32 range          1,000,000   4.29e9      ~4.3e9        far worse
  ---------------------------------------------------------------------------
  comparison sort baseline: n log2 n = 20,000,000 operations
```

The first two win decisively. The third loses by 200x — and that is the whole story of `k`. Radix sort's `d` passes exist precisely to keep `k` small: instead of one pass with `k = 4.29e9`, it does 4 passes with `k = 256`.

**Why this complexity matters in production.** The failure mode is memory, not time. `k` is an allocation — counting sort builds an array of `k` counters *before* it looks at how many elements you actually have. Sorting a hundred user records keyed by a 64-bit ID does not run slowly; it attempts to allocate an array of billions of entries and dies with an `OutOfMemoryError` or drives the box into swap. This is why any counting-sort call path needs the `k` versus `n` gate shown in Pitfall 3 — the check is not an optimisation, it is the guard that keeps a small input from taking down the process.

### Binary Search — All Variants

```python
def binary_search(arr: List[int], target: int) -> int:
    """Returns index of target, or -1 if not found."""
    lo, hi = 0, len(arr) - 1
    while lo <= hi:
        mid = lo + (hi - lo) // 2   # avoids integer overflow
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1


def lower_bound(arr: List[int], target: int) -> int:
    """First index i such that arr[i] >= target. Returns len(arr) if all < target."""
    lo, hi = 0, len(arr)
    while lo < hi:
        mid = lo + (hi - lo) // 2
        if arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid
    return lo


def upper_bound(arr: List[int], target: int) -> int:
    """First index i such that arr[i] > target. Returns len(arr) if all <= target."""
    lo, hi = 0, len(arr)
    while lo < hi:
        mid = lo + (hi - lo) // 2
        if arr[mid] <= target:
            lo = mid + 1
        else:
            hi = mid
    return lo


def count_occurrences(arr: List[int], target: int) -> int:
    return upper_bound(arr, target) - lower_bound(arr, target)
```

**Answer-space binary search** — "minimum capacity C such that operation is feasible":

```python
def min_feasible(lo: int, hi: int, is_feasible) -> int:
    """
    Binary search on answer space [lo, hi].
    is_feasible(x) returns True if x is a valid answer.
    Assumes: if is_feasible(x) is True, then is_feasible(x+1) is also True.
    Returns the minimum x in [lo, hi] that is feasible.
    """
    while lo < hi:
        mid = lo + (hi - lo) // 2
        if is_feasible(mid):
            hi = mid
        else:
            lo = mid + 1
    return lo


# Example: Koko eating bananas (LeetCode 875)
# Find minimum eating speed k such that Koko can finish all piles in h hours.
def min_eating_speed(piles: List[int], h: int) -> int:
    import math
    def can_finish(speed: int) -> bool:
        return sum(math.ceil(p / speed) for p in piles) <= h
    return min_feasible(1, max(piles), can_finish)
```

<!-- clip the-guess-halves-the-speed-range -->

---

## 7. Real-World Examples

**TimSort in CPython**: Python's `list.sort()` and `sorted()` use TimSort — a hybrid merge/insertion sort that detects natural runs (already-sorted sub-sequences) and merges them with a galloping strategy. On real-world data (log files, timestamps, partially-ordered records), TimSort is O(n) because it exploits existing order. The minimum run size is 32–64 elements; shorter runs are extended via insertion sort before merging.

**External sort (databases)**: When sorting data that doesn't fit in RAM (multi-TB datasets), PostgreSQL and MySQL use external merge sort: split into chunks that fit in memory, sort each chunk, write to disk, then k-way merge the sorted runs. The sort-merge join is directly built on this: sort both relations on the join key, then merge in one pass.

<!-- clip external-merge-sort -->

**Quicksort in C++ `std::sort`**: C++'s `std::sort` uses Introsort — start with quicksort, but if recursion depth exceeds 2·log(n) (pathological pivot selection), switch to heapsort to guarantee O(n log n). For small partitions (≤16 elements), switch to insertion sort. This hybrid achieves the best of all three algorithms.

**pdqsort in Go and its successors in Rust**: Go 1.19 rewrote `sort` around pattern-defeating quicksort, which adds duplicate-key and presorted-run detectors to introsort. Rust 1.81 replaced its sorts with ipnsort (unstable) and driftsort (stable), both linear on sorted input and both able to panic on a comparator that is not a total order.

**Binary search in distributed systems**: Consistent hashing (used in Cassandra and in the 2007 Amazon Dynamo paper) distributes keys to nodes by finding the first node with a virtual-node hash ≥ key hash — this is exactly `lower_bound` on the sorted ring of virtual node positions.

**Database index lookups**: A B+Tree index on a column of 10 million rows has height ~4 (fanout ~100). Finding a row reads 4 pages. The search inside those pages still needs about 23 comparisons in total, the same as binary search on a sorted array of 10 million elements (log₂(10M) ≈ 23), but the disk I/O is far lower because each node is a full disk page (~4-8 KB).

---

## 8. Tradeoffs

### Sorting Algorithm Selection

| Criterion | Best choice | Why |
|-----------|-------------|-----|
| General purpose, memory available | TimSort / merge sort | Stable, O(n log n) worst case, adaptive |
| General purpose, memory tight | Introsort / heapsort | O(1) extra space, O(n log n) guaranteed |
| Many duplicate keys | 3-way quicksort | O(n) when all keys equal; avoids O(n log n) overhead |
| Nearly sorted data | Insertion sort or TimSort | O(n) on almost-sorted; simple and cache-friendly |
| Small n (≤32) | Insertion sort | Low constant factors; no recursion overhead |
| Integer keys, bounded range | Counting or radix sort | O(n) beats O(n log n) when k is small |
| Stable sort of objects (Java) | `Arrays.sort(Object[])` → TimSort | Java's primitive `Arrays.sort` uses dual-pivot quicksort (not stable) |

### Comparison Sort vs Non-Comparison Sort

| Aspect | Comparison sort | Non-comparison sort |
|--------|----------------|---------------------|
| Time complexity | Ω(n log n) lower bound | O(n + k) or O(d·(n + k)) |
| Applicability | Any totally ordered domain | Bounded non-negative integers (or mappable to them) |
| Space | O(1) – O(n) depending on algorithm | O(n + k) |
| Stability | Depends on algorithm | Counting and LSD radix are stable |
| Practical limit | Suitable for all general use | Efficient only when k ≪ n (k = key range) |

```
bits_needed = log2(n!)
```

**In plain terms.** The `Ω(n log n)` lower bound says: "there are `n!` possible orderings the input might be in, each comparison answers one yes/no question, and you cannot narrow `n!` possibilities down to one with fewer than `log2(n!)` yes/no answers."

That framing matters because it is not a statement about any particular algorithm being poorly written. It is an information budget. No cleverness, no constant-factor tuning, and no future algorithm can beat it — as long as the only thing you are allowed to do is compare pairs.

| Symbol | What it is |
|--------|------------|
| `n!` | Number of possible orderings of `n` distinct items. `20! ≈ 2.43e18` |
| `log2(n!)` | Minimum yes/no answers needed to pin down which ordering it is |
| `Ω(n log n)` | A *lower* bound — "no faster than". `O` is a ceiling, `Ω` is a floor |
| 1 comparison | Exactly 1 bit of information: the answer is yes or no, nothing more |
| Stirling | The approximation `log2(n!) ≈ n log2(n) - 1.4427n` |

**Walk one example.** Sorting 20 elements. Count the information required:

```
  possible orderings of 20 items      20! = 2,432,902,008,176,640,000
  bits needed to identify one         log2(20!) = 61.08 bits
  bits one comparison provides        1
  ---------------------------------------------------------------------
  minimum comparisons                 ceil(61.08) = 62

  No comparison sort in existence, or that will ever exist, can sort
  20 elements in 61 comparisons or fewer. The information is not there.
```

The same arithmetic at `n = 1,000,000` gives `log2(n!) = 18,488,885` comparisons as the floor, against merge sort's `n log2 n = 20,000,000`. Merge sort is within 8 percent of the theoretical optimum — which is why nobody is still hunting for a faster comparison sort.

**Why this matters in production.** The practical consequence is knowing when to stop optimising and when to change representation. If your sort is comparison-based and already `n log n`, the remaining wins are constant factors — cache behaviour, fewer branches, TimSort exploiting existing runs — typically 2–3x, never an order of magnitude. The only way to get an order of magnitude is to leave the comparison model entirely: map your keys to bounded integers and use counting or radix sort, which index rather than compare and so are not bound by `log2(n!)` at all. Teams burn weeks micro-tuning a comparator when the real answer was that the sort key was an integer all along.

---

## 9. When to Use / When NOT to Use

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["choose a sort"]) --> Q1{"bounded-int keys,<br/>k under 10n?"}
    Q1 -->|"yes"| A1(["Counting / Radix sort"])
    Q1 -->|"no"| Q2{"n is small<br/>(under 32)?"}
    Q2 -->|"yes"| A2(["Insertion sort"])
    Q2 -->|"no"| Q3{"data nearly<br/>sorted already?"}
    Q3 -->|"yes"| A3(["TimSort / Insertion sort"])
    Q3 -->|"no"| Q4{"stability<br/>required?"}
    Q4 -->|"yes"| A4(["Merge sort / TimSort"])
    Q4 -->|"no"| Q5{"memory<br/>constrained?"}
    Q5 -->|"yes"| A5(["Heapsort"])
    Q5 -->|"no"| Q6{"many duplicate<br/>keys?"}
    Q6 -->|"yes"| A6(["3-way Quicksort"])
    Q6 -->|"no"| A7(["Randomised Quicksort"])

    class Start io
    class Q1,Q2,Q3,Q4,Q5,Q6 mathOp
    class A1,A2,A3,A4,A5,A6,A7 train
```

*A routing view of the Section 8 selection table and the prose below: walk the checks top-to-bottom to land on the right algorithm for your constraints; each branch is justified in detail in the paragraphs that follow.*

**Use merge sort when**: stability is required; worst-case O(n log n) is mandatory; sorting linked lists (merge sort works naturally on lists, quicksort does not); external sort (merge is inherently parallelisable and sequential-I/O-friendly).

**Use quicksort when**: memory is constrained (in-place); you want the fastest average-case for arrays; you control the data (or use randomised pivot to neutralise adversarial inputs); duplicate keys can be handled with 3-way partition.

**Use heapsort when**: O(n log n) worst case + O(1) space is mandatory and you don't care about cache performance. Rarely the first choice in practice because cache misses make it slower than quicksort by 2–5×.

**Use counting/radix sort when**: keys are non-negative integers with bounded range k ≤ 10n (otherwise the O(n + k) benefit disappears). Typical: sorting integers in [0, 10^6], sorting strings of fixed length.

**Do NOT use quicksort when**: stability is required (quicksort is not stable); input is adversarial and pivot randomisation is not used (sorted input → O(n²)).

**Do NOT use counting sort when**: the key range k is much larger than n — e.g., sorting 1000 64-bit integers requires 2^64 buckets.

**Use binary search when**: the data is sorted (or can be kept sorted). Binary search finds a value in a sorted array of 1 billion elements in 30 comparisons.

**Use answer-space binary search when**: you have a monotonic feasibility function — any problem phrased as "find minimum X such that condition(X)" with a monotone condition is a candidate.

---

## 10. Common Pitfalls

### Pitfall 1 — Off-by-one in binary search (missed element)

```python
# BROKEN: lo + hi can overflow in other languages; but the real bug is the termination condition
def broken_binary_search(arr, target):
    lo, hi = 0, len(arr) - 1
    while lo < hi:                   # BUG: terminates at lo==hi, may miss final element
        mid = (lo + hi) // 2
        if arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1             # BUG: can skip the actual answer if arr[mid]==target
    return lo if arr[lo] == target else -1
```

```python
# FIX: use lo <= hi for exact search; or lo < hi with careful hi = mid for bound search
def fixed_binary_search(arr, target):
    lo, hi = 0, len(arr) - 1
    while lo <= hi:                  # includes single-element case
        mid = lo + (hi - lo) // 2   # overflow-safe even in languages with fixed int width
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1
```

### Pitfall 2 — Choosing a bad pivot for quicksort on sorted input

```python
# BROKEN: always pick last element as pivot; sorted input -> O(n^2)
def broken_quicksort(arr, lo, hi):
    if lo >= hi:
        return
    pivot = arr[hi]           # always last -> degenerate partition on sorted array
    i = lo - 1
    for j in range(lo, hi):
        if arr[j] <= pivot:
            i += 1
            arr[i], arr[j] = arr[j], arr[i]
    arr[i + 1], arr[hi] = arr[hi], arr[i + 1]
    p = i + 1
    broken_quicksort(arr, lo, p - 1)
    broken_quicksort(arr, p + 1, hi)
```

```python
# FIX: randomise pivot before partition
import random

def fixed_quicksort(arr, lo, hi):
    if lo >= hi:
        return
    rand_idx = random.randint(lo, hi)
    arr[rand_idx], arr[hi] = arr[hi], arr[rand_idx]  # swap random element to end
    pivot = arr[hi]
    i = lo - 1
    for j in range(lo, hi):
        if arr[j] <= pivot:
            i += 1
            arr[i], arr[j] = arr[j], arr[i]
    arr[i + 1], arr[hi] = arr[hi], arr[i + 1]
    p = i + 1
    fixed_quicksort(arr, lo, p - 1)
    fixed_quicksort(arr, p + 1, hi)
```

**Read it like this.** "The random swap does not make the algorithm faster on average — it makes the bad case unreachable by anyone choosing the input."

That distinction is the point. Average-case cost is identical before and after. What changes is *who decides* whether you hit the worst case: without randomisation, the caller does; with it, the RNG does.

| Symbol | What it is |
|--------|------------|
| `O(n log n)` avg | What you get when pivots split near the middle |
| `O(n^2)` worst | What sorted input triggers under a fixed last-element pivot |
| `n(n-1)/2` | Exact comparison count in the degenerate case |

**Walk one example.** Sorted input at `n = 1,000,000`:

```
  broken_quicksort   n(n-1)/2 = 499,999,500,000 comparisons, depth 999,999
  fixed_quicksort    measured: ~25,000,000 comparisons, depth ~50
  ---------------------------------------------------------------------
  ratio: ~20,000x more work, ~20,000x deeper recursion
```

**Why this matters in production.** Sorted input is not an exotic edge case — it is what you get from a database `ORDER BY`, an append-only log, or a paginated API. The observable failure is a `RecursionError`/`StackOverflowError` from 999,999 frames, which kills the worker before the timeout ever fires. Because the trigger is attacker-controllable ordering, an endpoint that sorts user-supplied data with a fixed pivot is a denial-of-service primitive: one crafted payload, one dead process. Randomising the pivot, or using median-of-three plus Introsort's heapsort fallback at depth `2 log n`, closes it.

### Pitfall 3 — Applying counting sort when key range >> n

```python
# BROKEN: caller doesn't check key range; k = max(arr) + 1 can be huge
def broken_use_counting(arr):
    k = max(arr) + 1              # if arr = [0, 10**9] -> k = 10^9; a CPython list of
                                  # 10^9 pointers is ~8 GB
    count = [0] * k               # MemoryError or extreme slowdown
    ...
```

```python
# FIX: gate on key range vs n; fall back to comparison sort if k >> n
def smart_sort(arr):
    if not arr:
        return arr
    k = max(arr) - min(arr) + 1
    if k <= 10 * len(arr):          # heuristic: counting sort only pays off when k <= 10n
        return counting_sort_shifted(arr)
    return sorted(arr)              # Python's TimSort; O(n log n)
```

**What it means.** "Counting sort's cost is `O(n + k)`, and the `k` half has nothing to do with how much data you have — it is set entirely by how far apart your largest and smallest keys are."

That is what makes this pitfall so easy to hit: the input that kills you can be tiny. Ten elements with one outlier key of `10^9` allocates the same billion-slot array as ten million elements would.

| Symbol | What it is |
|--------|------------|
| `k` | Key range, `max - min + 1`. An *allocation size*, not an item count |
| `O(n + k)` | Wins only while `k` stays comparable to `n` |
| `k <= 10n` | The gate in `smart_sort`. Above it, fall back to `O(n log n)` |

**Walk one example.** Where the crossover actually sits, at `n = 1,000,000` (baseline `n log2 n = 20,000,000`):

```
  k = 100            n + k =     1,000,100    counting sort wins  (20x)
  k = 10,000,000     n + k =    11,000,000    counting sort wins  (1.8x)
  k = 100,000,000    n + k =   101,000,000    comparison sort wins (5x)
  k = 4,294,967,296  n + k = 4,295,967,296    17 GB at 4 B/counter; process dies
```

**Why this matters in production.** The failure is an allocation, and it happens before a single element is sorted. `[0, 10**9]` — two elements — asks CPython for a billion-entry list, roughly 8 GB of pointers, and you get a `MemoryError` or an OOM kill. There is no graceful degradation and no partial result, and load testing with well-clustered keys will never surface it; it takes one production record with an unexpected key to bring the box down. Gate on `k` versus `n` at the call site, always.

### Pitfall 4 — Recursive merge step on a large linked list (stack overflow)

```python
# BROKEN: a merge step that calls itself once per node goes up to 10^6 frames deep
# on a 10^6-node list. Python's default recursion limit is 1000.
def broken_merge(a, b):
    if not a or not b:
        return a or b
    if a.val <= b.val:
        a.next = broken_merge(a.next, b)
        return a
    b.next = broken_merge(a, b.next)
    return b


# FIX: merge with a loop. The split recursion is only log2(n) deep, about 20 frames
# for 10^6 nodes. Bottom-up merge sort removes that recursion too.
def fixed_merge(a, b):
    head = tail = ListNode(0)
    while a and b:
        if a.val <= b.val:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b
    return head.next
```

### Pitfall 5 — Binary search on a non-monotone function

```python
# BROKEN: trying to binary-search for a local minimum in a non-monotone array
# without establishing the monotone invariant.
# If condition(x) is True, False, True (not monotone), binary search gives wrong answer.

# FIX: only apply answer-space binary search when the feasibility function is provably monotone.
# Before coding: verify "if condition(mid) is True, then condition(mid+1) is also True."
# If not provable, binary search does not apply.
```

---

## 11. Technologies & Tools

| Tool / Library | Language | Sorting Algorithm | Notes |
|----------------|----------|-------------------|-------|
| `list.sort()` / `sorted()` | Python | TimSort | Stable; O(n) best case (already sorted) |
| `Arrays.sort(int[])` | Java | Dual-pivot quicksort | Not stable; faster than single-pivot for primitives |
| `Arrays.sort(Object[])` | Java | TimSort | Stable (required by Java spec for objects) |
| `std::sort` | C++ | Introsort (hybrid quick/heap/insertion) | Not stable |
| `std::stable_sort` | C++ | Merge sort (guaranteed stable) | O(n log n), uses O(n) memory |
| `sort.Sort` / `slices.Sort` | Go | pdqsort (since Go 1.19) | Not stable; O(n) on sorted input |
| `slice::sort_unstable` | Rust | ipnsort (since 1.81) | Not stable; may panic on a non-total-order comparator |
| `slice::sort` | Rust | driftsort (since 1.81) | Stable; may panic on a non-total-order comparator |
| `bisect` module | Python | Binary search | `bisect_left` = lower_bound, `bisect_right` = upper_bound |
| `sortedcontainers.SortedList` | Python | List of short sorted lists | Search bisects twice, an insert shifts items in one short list; mutable sorted sequence |

---

## 12. Interview Questions with Answers

**Q1: What is the comparison-sort lower bound and how is it proved?**
**Short:** A decision tree needs n! leaves to distinguish all permutations, giving comparison sorts a worst-case Ω(n log n) bound that doesn't bind non-comparison sorts like counting or radix.
Ω(n log n). Any comparison-based sort's execution can be modeled as a decision tree where each internal node is a comparison and each leaf is a permutation outcome. To distinguish all n! permutations, the tree needs n! leaves, so height ≥ log₂(n!) ≈ n log₂ n − 1.443n = Ω(n log n) (the 1.443 is log₂ e, from Stirling). This is a worst-case bound on *comparison* sorts — counting and radix sort are not bound by it, because they never compare two elements.

**Q2: Why does quicksort perform better than merge sort in practice despite the same asymptotic complexity?**
**Short:** Quicksort partitions in-place on contiguous memory for better cache locality, while merge sort's O(n) auxiliary buffer and cross-buffer copies cause more cache misses.
Two reasons: cache behaviour and constant factors. Quicksort partitions in-place on contiguous memory — the inner loop accesses sequential addresses, which maximises L1/L2 cache hits. Merge sort allocates an O(n) auxiliary array and copies data across two buffers, causing more cache misses. Additionally, quicksort has no memory allocation overhead, and modern CPUs can pipeline its comparisons efficiently. Measured constant factor for quicksort is ~2–3× smaller than merge sort's.

**Q3: What is a stable sort, which standard algorithms are stable, and why does it matter?**
**Short:** A stable sort preserves the input order of equal elements, like merge sort, insertion sort, and TimSort, which matters when sorting by multiple keys in successive passes.
A sort is stable if equal elements preserve their input order. Stable: merge sort, insertion sort, counting sort (with right-to-left scan), LSD radix sort, TimSort. Not stable: quicksort, heapsort. Stability is required for multi-key sort (e.g., sort records by name then by department — sort by department first with a stable sort, then sort by name; the department order is preserved within equal names).

**Q4: When does counting sort beat merge sort and when does it not?**
**Short:** Counting sort's O(n+k) beats merge sort's O(n log n) only while the key range k stays roughly within 10n-100n; a huge range like 64-bit integers makes it infeasible.
Counting sort is O(n + k) where k is the key range. It beats merge sort's O(n log n) when k = O(n log n), i.e., roughly k ≤ 10n–100n. For sorting 1M integers in [0, 10M], counting sort uses 40 MB (10M × 4B) and completes in one pass — faster than O(n log n). For sorting 1K 64-bit integers, k = 2^64 — completely infeasible; use comparison sort.

**Q5: What is the difference between lower_bound and upper_bound, and when do you need each?**
**Short:** `lower_bound` finds the first index where `arr[i] >= target` and `upper_bound` finds the first where `arr[i] > target`, so their difference counts target's occurrences.
`lower_bound(target)` returns the first index where `arr[i] >= target` — the leftmost position target could be inserted to keep order. `upper_bound(target)` returns the first index where `arr[i] > target` — one past the last occurrence. Number of occurrences = `upper_bound - lower_bound`. Use `lower_bound` to find the first occurrence or an insertion point; use `upper_bound` to find the end of a range or count duplicates.

**Q6: How does randomised quicksort avoid the O(n²) worst case on sorted input?**
**Short:** Randomizing the pivot choice makes the O(n^2) worst case depend on unlucky randomness rather than adversarial input, giving expected O(n log n) with about 1.39 n log2 n comparisons.
By randomly shuffling the pivot choice. In each partition call, swap a random element into the pivot position before partitioning. The expected depth of the recursion tree becomes O(log n): hitting the fully degenerate case requires picking the minimum or maximum of every subarray, which has probability ∏(2/k) for k = n down to 2, i.e. 2^(n−1)/n! — astronomically small. The expected number of comparisons is 2n ln n ≈ 1.39 n log₂ n, matching the best-case performance of deterministic quicksort. Note this makes the bound independent of the *input*, not of luck: randomised quicksort still has an O(n²) worst case, it just cannot be triggered by an adversary choosing the data.

**Q7: What is 3-way quicksort and when should you use it?**
**Short:** 3-way (Dutch flag) partitioning splits into less-than, equal-to, and greater-than pivot sections and skips recursing into the equal section, becoming O(n) on arrays of identical values.
3-way quicksort (Dutch National Flag partition) partitions the array into three sections: < pivot, == pivot, > pivot. Recursion only proceeds on the < and > sections, skipping all equal elements. If the input has many duplicates (e.g., sorting 10M integers where values are in [0, 1000]), standard 2-way quicksort still recurses into equal-element sub-arrays — O(n log n). 3-way quicksort improves to O(n) for fully identical arrays and to O(n log k) where k is the number of distinct values (Bentley-McIlroy; the sharper entropy bound is ~2 ln 2 · n·H comparisons, H being the Shannon entropy of the key distribution) — a significant practical win for low-cardinality data.

**Q8: Explain the answer-space binary search pattern with a concrete example.**
**Short:** Binary search over a monotone feasibility function, like minimum ship capacity to finish in D days, turns an O(sum) linear scan into an O(n log(sum)) search.
Instead of searching for a value in an array, binary search over the space of possible answers. The condition: "is X a feasible answer?" must be monotone (if X works, X+1 works). Example: "Find the minimum ship capacity that gets all packages delivered within D days." Feasibility check: simulate loading packages day by day with capacity mid — if it finishes in ≤ D days, mid is feasible. Binary search over capacity [max(weight), sum(weights)] in O(log(sum) × n) = O(n log(sum)) — far faster than linear scan over O(sum) values.

**Q9: What is TimSort and why is it the practical choice for general-purpose sorting?**
**Short:** TimSort merges naturally occurring ascending or descending runs, running in O(n) on already-sorted input and O(n log n) on random data, fitting real-world partially ordered data well.
TimSort is a hybrid merge + insertion sort. It scans the input for "natural runs" (ascending or descending sequences) and merges them with a strategy that is O(n) for already-sorted input and O(n log n) for random input. The galloping mode accelerates merges when one run dominates the other. Invented by Tim Peters for CPython in 2002. Also used in Java (for object arrays), V8 (JavaScript), and Swift. Rust's `slice::sort` is a different adaptive stable merge sort (driftsort), not TimSort. Its advantage is adaptive behaviour: real-world data is rarely random — logs, timestamps, and records often have significant existing order.

**Q10: How does binary search apply to database index lookups?**
**Short:** A B+Tree trades comparisons for I/O: its high branching factor keeps a 10-million-row index at height 4, so a lookup reads 4 pages where a binary search over the array makes about 23 probes.
A B+Tree index on 10 million rows with branching factor 100 has height ≤ 4. Each lookup is 4 node reads (4 disk I/Os or 4 cache lookups). Equivalent to binary search on a sorted 10M-element array (log₂(10M) ≈ 23 comparisons) — but B+Tree is better because each node is a full 4–8 KB disk page; the branching factor trades comparisons for I/O. The leaf page contains the sorted values, so range queries walk the leaf level sequentially rather than doing repeated binary searches.

**Q11: Can you sort a linked list in O(n log n) with O(1) extra space?**
**Short:** Yes — bottom-up merge sort with doubling run widths sorts it in O(n log n) time using only O(1) extra pointers, since relinking needs no auxiliary array.
Yes — bottom-up merge sort. Instead of top-down recursive splitting (which requires O(log n) call stack), iterate with run widths 1, 2, 4, 8, ... Scan the list in pairs of runs of current width and merge in-place by pointer relinking. Each level takes O(n), log n levels → O(n log n) total, O(1) extra space (just a few pointers). Quicksort can be made to work on a linked list too, but it is the wrong tool: without random access you cannot sample a pivot (median-of-three costs a traversal), so the O(n²) worst case is much easier to hit, and the recursion is O(log n) stack at best.

**Q12: What is the expected number of comparisons in quicksort and how is it derived?**
**Short:** About 2n ln n, or roughly 1.39 n log2 n, because each pair of elements is compared only if one becomes the pivot before they're separated into different partitions.
2n ln n ≈ 1.39 n log₂ n. Each pair (i, j) where i < j is compared at most once (when one of them is chosen as a pivot before the other). The probability that element i is compared with element j equals 2/(j − i + 1) (either i or j is the first pivot chosen among them). Summing over all pairs (substituting k = j−i+1, of which there are n−k+1 pairs for each k): Σ_{i<j} 2/(j−i+1) = 2 Σ_{k=2}^{n} (n−k+1)/k ≈ 2n Σ 1/k ≈ 2n ln n.

**Q13: How do you handle integer overflow in the midpoint calculation for binary search?**
**Short:** `mid = (lo + hi) / 2` can overflow 32-bit integers; the safe form is `mid = lo + (hi - lo) / 2`, a bug that sat in Java's `Arrays.binarySearch` for years.
The naive `mid = (lo + hi) / 2` overflows when `lo + hi > INT_MAX` (2^31 − 1 in 32-bit integers). Fix: `mid = lo + (hi - lo) / 2`. In Python this is not a practical concern (arbitrary precision integers), but in Java/C/C++ it is critical. Overflow-safe alternative: `mid = (lo + hi) >>> 1` (unsigned right shift in Java). This is a famous bug that sat in Java's standard library `Arrays.binarySearch` from JDK 1.2 (1998) until Joshua Bloch reported it in 2006.

**Q14: When should you use radix sort over counting sort?**
**Short:** Radix sort applies counting sort digit by digit, making it the right choice when keys have a large range but few digits, such as 64-bit integers as 8 base-256 digits.
Radix sort is counting sort applied digit-by-digit. Use radix sort when: keys have a large range but small number of digits (e.g., 64-bit integers have 8 bytes = 8 radix-256 digits); you need a stable sort of multi-field keys (LSD radix sort: sort by least significant field first, then more significant — stability propagates the order). Counting sort is simpler and sufficient when the range k is small enough directly (e.g., grades 0–100). Radix sort's complexity is O(d × (n + b)) where b is the base (256 is typical); for 32-bit integers with b=256, d=4 passes.

**Q15: How do you find the k-th smallest element efficiently?**
**Short:** Quickselect partitions around a random pivot and recurses into only the side containing rank k, giving expected O(n) time versus O(n log k) for a streaming max-heap of size k.
Quickselect: partition around a random pivot; if pivot lands at position k, return it; otherwise recurse only on the side containing rank k. Expected O(n) time, O(n²) worst case. Median-of-medians pivot selection guarantees O(n) worst case but with large constants — rarely used in practice. For streaming k-th smallest, use a max-heap of size k: push each element; if size > k, pop the max. After the stream, the heap root is the k-th smallest. Cost: O(n log k).

**Q16: What is the significance of the merge step in external sort?**
**Short:** Merging sorted runs with a min-heap of size k costs O(N log k) while keeping disk access sequential, which is why merge sort rather than quicksort drives external sorting.
In external sort, sorted runs are written to disk and then k-way merged using a min-heap of size k. Each heap operation is O(log k); the total number of elements is N, so merge cost is O(N log k). The I/O benefit: sequential reads from k files into a small buffer — the I/O pattern is sequential (fast), not random. This is why merge sort, not quicksort, is used for external sorting: merge can be driven by sequential I/O, while quicksort's partitioning requires random writes.

**Q17: How does Python's `bisect` module work and what are its pitfalls?**
**Short:** `bisect_left`/`bisect_right` implement lower_bound/upper_bound but silently assume the list is already sorted, returning a meaningless index with no error if it isn't.
`bisect.bisect_left(arr, x)` returns the leftmost index where x could be inserted to keep arr sorted — equivalent to `lower_bound`. `bisect.bisect_right(arr, x)` (or `bisect.bisect(arr, x)`) returns one past the rightmost — equivalent to `upper_bound`. Pitfall: `bisect` assumes the list is already sorted; it does not check. Calling `bisect_left` on an unsorted list returns a meaningless result with no error. Second pitfall: `bisect` works on any comparable type, but the comparison must be consistent with the sort key used.

**Q18: How does dual-pivot quicksort (Java's Arrays.sort for primitives) differ from single-pivot?**
**Short:** Dual-pivot quicksort splits into three sections with two pivots, cutting average comparisons to about 1.9n ln n, though it makes more swaps and isn't stable, so Objects still use TimSort.
Dual-pivot quicksort uses two pivots (p1 ≤ p2) to partition into three sections: < p1, between p1 and p2, > p2. This reduces the average number of comparisons from 2n ln n to ~1.9n ln n and produces more balanced partitions. Java's implementation (by Vladimir Yaroslavskiy) is empirically 10–20% faster than single-pivot quicksort for primitive arrays. The win is fewer comparisons plus better memory/cache behaviour from the three-way scan — not fewer swaps: the standard analysis (Wild and Nebel) shows dual-pivot performs *more* swaps than single-pivot, roughly 0.6n ln n against 0.33n ln n. It is not stable and cannot be used for Object[] (where stability is required by Java spec — hence Objects use TimSort).

**Q19: Why can a Rust sort call that worked for years start panicking after upgrading to Rust 1.81?**
**Short:** Rust 1.81's driftsort and ipnsort detect a comparator that is not a total order and may panic, where the old sorts silently returned scrambled data.
Rust 1.81 replaced `slice::sort` with driftsort and `slice::sort_unstable` with ipnsort. Both check for comparison results that contradict each other and may panic when the comparator violates the `Ord` contract; even when they return normally, the output order is unspecified. The common trigger is sorting floats with `a.partial_cmp(b).unwrap_or(Ordering::Equal)`: NaN compares equal to everything, so `1.0 == NaN == 3.0` but `1.0 < 3.0`, which breaks transitivity. The fix is a real total order such as `f64::total_cmp`, or filtering NaN before the sort. The panic exposes a bug that already existed.

**Q20: What does pdqsort add on top of introsort, and where is it used?**
**Short:** It keeps introsort's heapsort fallback and adds detectors: duplicates give O(nk) for k distinct keys, sorted runs finish in O(n). Go's sort uses it since 1.19.
Pattern-defeating quicksort (Orson Peters) adds four mechanisms. If the new pivot equals the previous pivot, `partition_left` groups every equal key and never recurses on them, bounding the sort at `O(nk)` for k distinct values. If a partition made no swaps, it tries an insertion sort that gives up after 8 moves, so sorted and reversed inputs run in `O(n)`. If a partition leaves under 1/8 on one side, it swaps 4 elements to break the pattern and, after `log n` such partitions, switches to heapsort. For primitive keys it uses branchless BlockQuicksort partitioning. Go uses it for `sort.Sort` and `slices.Sort` since Go 1.19; Rust's `sort_unstable` used it until 1.81, when ipnsort replaced it.

---

## 13. Best Practices

**Use the standard library first**: Python's `sorted()` / `list.sort()` (TimSort), Java's `Arrays.sort()`, and C++'s `std::sort` are battle-hardened. Only implement a custom sort when: you need a specific algorithm for a specific constraint, you're writing low-level infrastructure, or you're solving an interview problem that asks for the algorithm.

**Prefer lower_bound / upper_bound over ad-hoc binary search**: Rolling your own binary search with custom termination conditions is error-prone. The two-template approach (`lo < hi` with `hi = mid` for lower_bound; `lo <= hi` with `hi = mid - 1` for standard) covers all cases.

**Always randomise quicksort pivots**: Never implement production quicksort without randomised pivot selection. Sorted input is extremely common in practice (sorted logs, already-indexed DB results), and deterministic last-element pivot turns it into O(n²).

**Check the invariant for answer-space binary search**: Before writing the binary search, write down the monotone invariant and verify it algebraically. If `is_feasible(mid)` being True does not guarantee `is_feasible(mid+1)` is True, binary search is inapplicable.

**For nearly-sorted data, prefer insertion sort or TimSort over quicksort**: If you know the data has bounded displacement (each element is at most k positions from its sorted position), insertion sort runs in O(n·k) — O(n) for small k.

---

## 14. Case Study

### Scenario: External Sort of a 100 GB Log File

A log-processing system must sort a 100 GB access log by (timestamp, user_id) to enable efficient range queries. Available RAM: 4 GB.

**Approach**: Two-phase external merge sort.

**Phase 1 — Create sorted runs**:

```python
from __future__ import annotations
import heapq
import os
import sys


def create_sorted_runs(input_path: str, run_prefix: str, mem_limit_bytes: int) -> list[str]:
    """
    Fill the buffer up to mem_limit_bytes of Python objects, sort it, write a temp file.
    Returns list of sorted run file paths.
    """
    run_files: list[str] = []
    run_idx = 0
    buffer: list[tuple[int, str]] = []
    buffer_bytes = 0

    with open(input_path) as f:
        for line in f:
            entry = parse_log_line(line)
            buffer.append(entry)
            # tuple + int + str + list slot: about 233 bytes for a 100-byte line
            buffer_bytes += sys.getsizeof(entry) + sum(map(sys.getsizeof, entry)) + 8
            if buffer_bytes >= mem_limit_bytes:
                run_path = f"{run_prefix}_{run_idx}.tmp"
                buffer.sort()                       # TimSort: O(n log n), stable
                with open(run_path, "w") as rf:
                    for entry in buffer:
                        rf.write(format_entry(entry) + "\n")
                run_files.append(run_path)
                buffer.clear()
                buffer_bytes = 0
                run_idx += 1

    if buffer:
        run_path = f"{run_prefix}_{run_idx}.tmp"
        buffer.sort()
        with open(run_path, "w") as rf:
            for entry in buffer:
                rf.write(format_entry(entry) + "\n")
        run_files.append(run_path)

    return run_files


def parse_log_line(line: str) -> tuple[int, str]:
    parts = line.strip().split(",", 1)
    return int(parts[0]), parts[1]


def format_entry(entry: tuple[int, str]) -> str:
    return f"{entry[0]},{entry[1]}"
```

**Phase 2 — k-way merge using min-heap**:

```python
def kway_merge(run_files: list[str], output_path: str) -> None:
    """
    Merge sorted run files into a single sorted output.
    Uses a min-heap of size len(run_files) — O(N log k) total.
    """
    handles = [open(p) for p in run_files]
    heap: list[tuple[int, str, int]] = []   # (timestamp, uid, file_index)

    # Seed the heap with first entry from each run
    for idx, fh in enumerate(handles):
        line = fh.readline()
        if line:
            ts, uid = parse_log_line(line)
            heapq.heappush(heap, (ts, uid, idx))

    with open(output_path, "w") as out:
        while heap:
            ts, uid, idx = heapq.heappop(heap)
            out.write(format_entry((ts, uid)) + "\n")
            # Refill the heap from the run we just consumed an entry from
            line = handles[idx].readline()
            if line:
                nts, nuid = parse_log_line(line)
                heapq.heappush(heap, (nts, nuid, idx))

    for fh in handles:
        fh.close()
    for p in run_files:
        os.remove(p)
```

**BROKEN version — using in-memory sort with no chunking**:

```python
# BROKEN: loads entire 100 GB into memory
def broken_sort(input_path: str, output_path: str) -> None:
    with open(input_path) as f:
        all_lines = f.readlines()           # 100 GB -> OOM kill
    all_lines.sort()
    with open(output_path, "w") as f:
        f.writelines(all_lines)
```

```python
# FIX: two-phase external merge sort — memory bounded by chunk size
def fixed_sort(input_path: str, output_path: str, mem_gb: int = 3) -> None:
    run_files = create_sorted_runs(input_path, "/tmp/sort_run", mem_gb * 1024 ** 3)
    kway_merge(run_files, output_path)
    # Result: sorts 100 GB with 4 GB RAM; ~78 run files, heap of size 78
```

**Capacity and performance**:

| Metric | Value |
|--------|-------|
| Input size | 100 GB |
| Memory limit | 4 GB (use 3 GB for safety) |
| Number of sorted runs | ~78 for 100-byte lines (3 GB of objects hold 1.29 GB of text, 100 / 1.29 ≈ 78) |
| Phase 1 time | O(n log n) per chunk × 78 chunks ≈ O(N log (N/k)) |
| Phase 2 heap ops | N total, O(log k) each = O(N log k), log₂(78) ≈ 6.3 heap levels per entry |
| Disk I/O | 4 passes: 1 read + 1 write (Phase 1), 1 read + 1 write (Phase 2) |
| Total sort time (SSD, 500 MB/s) | ~100 GB / 500 MB/s × 4 passes ≈ 800 seconds |

**Discussion questions**:
1. How would you handle multi-level merging if the number of run files exceeds available file handles?
2. What if the log entries have duplicate timestamps — how does stability affect the output?
3. How would you parallelise Phase 1 across multiple machines?

---

## See Also

- [complexity_analysis_and_big_o](../complexity_analysis_and_big_o/complexity_analysis_and_big_o.md) — the Ω(n log n) lower bound derivation and Master theorem for D&C recurrences
- [heaps_and_priority_queues](../heaps_and_priority_queues/heaps_and_priority_queues.md) — heapsort, k-way merge with min-heap
- [dynamic_programming](../dynamic_programming/dynamic_programming.md) — DP + binary search (patience sorting / LIS in O(n log n))
- [`database/`](../../database/README.md) — sort-merge join, external sort in PostgreSQL
- [`python/collections_and_data_structures`](../../python/collections_and_data_structures/collections_and_data_structures.md) — TimSort internals, `bisect` module details
- [`java/collections_internals`](../../java/collections_internals/collections_internals.md) — dual-pivot quicksort for primitives, TimSort for objects
- [DSA Pattern Playbooks](../dsa_patterns/dsa_patterns.md) — apply this technique: [Modified Binary Search](../dsa_patterns/modified_binary_search.md) (binary search on a sorted array, and binary search on the answer space), [Merge Intervals](../dsa_patterns/merge_intervals.md) (sort by start, then merge), [Sweep Line](../dsa_patterns/sweep_line.md) (sort boundary events, then sweep a running count)
