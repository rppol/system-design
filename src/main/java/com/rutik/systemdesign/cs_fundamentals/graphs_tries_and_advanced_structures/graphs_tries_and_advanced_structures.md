# Graphs, Tries, and Advanced Structures

## 1. Concept Overview

### Prerequisite Knowledge

This module assumes familiarity with:
- BFS/DFS traversal mechanics → covered in [Graph and String Algorithms](../graph_and_string_algorithms/graph_and_string_algorithms.md)
- Tree concepts → [Trees and Binary Search Trees](../trees_and_binary_search_trees/trees_and_binary_search_trees.md)
- Recursion → [Recursion and Problem Solving Patterns](../recursion_and_problem_solving_patterns/recursion_and_problem_solving_patterns.md)

This module covers the data structures that appear in the hardest tier of coding interviews: **graphs** (for modelling relationships), **tries** (for prefix/string search), **union-find / DSU** (for connectivity), **segment trees** (for range queries with updates), **Fenwick trees / BITs** (for prefix sums), and **Bloom filters and other probabilistic sketches** (for space-bounded approximate membership, frequency, and cardinality).

Each structure addresses a class of problems that simpler structures cannot handle efficiently. Recognising which structure fits the problem shape is the skill these questions test.

---

## 2. Intuition

A graph is a city road network — intersections are nodes, roads are edges. A trie is an autocomplete index — each character is a node, each root-to-leaf path is a word. Union-Find is a connectivity checker — "are these two nodes in the same component?" in near-O(1). A segment tree is a ledger with branch totals — update one account, re-query any range in O(log n). A Bloom filter is a bouncer's list — it may say "yes, seen that" about something it has never seen, but it never says "no" about something it really has seen (false positives possible, false negatives impossible).

**Why it matters:** Graphs model virtually every real-world relationship (social networks, dependencies, routing). Tries underpin autocomplete, spell-check, and IP routing tables. Union-Find is the backbone of Kruskal's MST, cycle detection, and network connectivity. Segment trees power range-query databases and game scoreboards.

**Key insight:** Union-Find with path compression + union by rank achieves inverse-Ackermann α(n) amortised time per operation — functionally O(1) for any n humans will ever count. A Bloom filter with k=7 hash functions and a 10-bit array per element achieves a 1% false-positive rate.

---

## 3. Core Principles

**Graph terminology:**
- **Node (vertex):** entity. **Edge:** relationship. **Directed (digraph):** edges have direction. **Undirected:** bidirectional.
- **Weighted:** edges carry a cost. **Cycle:** path that starts and ends at the same node.
- **Connected component:** maximal set of nodes reachable from each other.
- **DAG:** directed acyclic graph — the foundation of topological sort.

**Trie (prefix tree):** Each node represents one character. A path from root → node spells a prefix. A terminal/leaf flag marks complete words. Insert and search are O(L) where L = word length.

**Union-Find invariant:** Each element belongs to exactly one disjoint set, represented by a root. `find(x)` returns the root. `union(x, y)` merges two sets. Path compression: during `find`, point all nodes directly to root. Union by rank: always attach the smaller tree under the larger.

**Segment tree invariant:** Every internal node stores the aggregate (sum/min/max) of its subtree range. Build O(n), point update O(log n), range query O(log n).

**Fenwick tree (BIT) invariant:** Index i is responsible for a range of length `i & (-i)` (lowest set bit). Prefix sum query: follow `i -= i & (-i)` chain. Point update: follow `i += i & (-i)` chain. Both O(log n).

---

## 4. Types / Architectures / Strategies

### Graph Representations

| Representation | Space | Build | Check edge (u,v) | Neighbours of u |
|----------------|-------|-------|-----------------|-----------------|
| Adjacency list | O(V+E) | O(E) | O(degree) | O(degree) |
| Adjacency matrix | O(V²) | O(V²) | O(1) | O(V) |
| Edge list | O(E) | O(E) | O(E) | O(E) |

Adjacency list is the default for sparse graphs (most real graphs). Adjacency matrix is only appropriate for dense graphs (E ≈ V²) or when edge-existence queries are the bottleneck.

### Trie Variants

| Variant | Node children | Use case |
|---------|--------------|----------|
| Standard trie | dict / array[26] | Autocomplete, spell-check, prefix queries |
| Compressed trie (Radix trie) | Merged single-child chains | IP routing (CIDR), reduced memory |
| Suffix trie / suffix array | All suffixes indexed | Substring search, longest common substring |
| Ternary search trie | Three children (< = >) | Ordered search with less memory than array[26] |

### Union-Find Variants

- **Quick-find:** O(1) find, O(n) union — arrays. Too slow for large n.
- **Quick-union:** O(n) find worst case, O(1) union — trees.
- **Weighted quick-union (union by rank/size):** O(log n) find.
- **Path compression + union by rank:** amortised O(α(n)) ≈ O(1).

### Range Query Structures

| Structure | Build | Point update | Range query | Range update |
|-----------|-------|-------------|------------|--------------|
| Prefix sum array | O(n) | O(n) | O(1) | O(n) |
| Fenwick tree (BIT) | O(n log n) naive, O(n) linear build | O(log n) | O(log n) | O(log n) (diff array) |
| Segment tree | O(n) | O(log n) | O(log n) | O(log n) + lazy |
| Sparse table | O(n log n) | — (static) | O(1) for idempotent ops | — |

### Probabilistic (Sketch) Structures

The exact structures above answer their question with certainty and pay for it in memory.
A **sketch** structure trades that certainty for a fixed, sublinear memory budget: it answers
with a *bounded, quantifiable* error instead. The **Bloom filter** is the family's entry
point and the one this module keeps — a bit array of `m` bits plus `k` hash functions, where
insert sets `k` bits and query checks that all `k` are set, so "definitely absent" is certain
and "present" is only probable. That one-sided error (false positives possible, false
negatives impossible) is the shape the whole family shares.

The rest of the family — counting, cuckoo and quotient filters, Count-Min Sketch,
HyperLogLog, MinHash/SimHash and LSH, t-digest, reservoir sampling, consistent and
rendezvous hashing — together with the sizing formulas, the error bounds, the mergeability
rules and the space/error comparison table, lives in
[probabilistic_and_streaming_structures](../probabilistic_and_streaming_structures/probabilistic_and_streaming_structures.md).
That module owns the *math*; their *deployment* — Bloom filters inside a caching layer,
consistent hashing inside a sharding scheme — belongs to [`hld/`](../../hld/README.md).

---

## 5. Architecture Diagrams

### Adjacency List vs Matrix for graph {0→1, 0→2, 1→2, 2→0}

```
Adjacency list:
  0: [1, 2]
  1: [2]
  2: [0]
Space: O(V+E) = O(3+4) = O(7)

Adjacency matrix:
     0  1  2
  0 [0, 1, 1]
  1 [0, 0, 1]
  2 [1, 0, 0]
Space: O(V^2) = O(9)
```

### Trie for words: ["cat", "car", "card", "care", "dog"]

<!-- clip words-share-their-start instead -->
```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ROOT([root]) --> C(c)
    C --> A(a)
    A --> T("t<br/>END: cat")
    A --> R("r<br/>END: car")
    R --> D1("d<br/>END: card")
    R --> E("e<br/>END: care")
    ROOT --> D2(d)
    D2 --> O(o)
    O --> G("g<br/>END: dog")

    class ROOT io
    class C,A,D2,O mathOp
    class T,R,D1,E,G train
```

Prefix `"car"` traversal: root → c → a → r. `search("car")` returns True because the `r` node has `is_end = True`; `starts_with("ca")` returns True simply because the `a` node exists. Green nodes mark completed words (`is_end = True`); orange nodes are prefix-only branch points.

**The idea behind it.** "A trie lookup costs one pointer hop per character of the *query* — and
nothing else. It does not care whether the dictionary holds 5 words or 5 million, because you only ever
walk the path your own query spells out."

That independence from `n` is the property worth internalising, and it is genuinely unusual: almost every
other structure's cost is written in terms of how much data it holds. A trie's is written entirely in
terms of how much you *asked*.

| Symbol | What it is |
|--------|------------|
| `m` (or `L`) | Number of characters in the **query**, not in the dictionary |
| `O(m)` | One node hop per character. `"car"` = 3 hops, always |
| `n` | Number of words stored. Notice it appears **nowhere** in the lookup cost |
| `k` | Number of results a prefix query returns |
| `O(m + k)` | Autocomplete: walk to the prefix node, then enumerate its subtree |
| `sigma` | Children per node. 26 for lowercase English, 256 for bytes |

**Walk one example.** The five-word trie above, counted honestly, then scaled to a real dictionary:

```
  words: cat, car, card, care, dog

  flat storage (a hash set)          trie storage
      c a t                            root
      c a r                             |-- c - a -+- t (END cat)
      c a r d                           |          +- r (END car) -+- d (END card)
      c a r e                           |                          +- e (END care)
      d o g                             +-- d - o - g (END dog)
      ----------------------           ---------------------------------------
      17 characters stored              9 nodes -- "car" is stored ONCE and
                                        shared by car, card, and care

  lookup cost for "care" (m = 4):
      trie      : 4 pointer hops                       independent of n
      hash set  : hash all 4 chars, then compare 4     also O(m) -- a TIE

  prefix query "car*" over a 1,000,000-word dictionary (m = 3, k = 3 results):
      trie      : 3 hops to reach the 'r' node, then walk its subtree
                  = 3 + 3 = 6 operations
      hash set  : no prefix structure exists, so scan every key
                  = 1,000,000 x 3 char comparisons = 3,000,000 operations

      ratio: ~500,000x. THIS is why tries exist -- not exact match, prefixes.
```

**What it costs, and when the hash set wins.** Exact-match lookup is a tie, so a trie is only worth its
price when you need prefixes, sorted iteration, or heavy prefix sharing. The price is real: an
array-of-children node holds `sigma` pointers whether it uses them or not — 26 pointers x 8 bytes = 208
bytes per node for lowercase English, and a million-word dictionary needs roughly 2 million nodes, so
about 400 MB versus roughly 80 MB for a plain hash set of the same words. That is a 5x memory penalty
bought to make one query shape fast. The escapes are a dict/hash-map per node (pay only for children that
exist, which helps for byte or Unicode alphabets but not for 26 letters in CPython, where a one-entry
`dict` is already 184 bytes), nodes packed into a flat array, or a compressed radix tree that collapses each non-
branching chain into a single edge — the "card"/"care" tail above becomes one node instead of two. Skip
all of it when the keys are long and share no prefixes: that is Pitfall 2, where the trie degenerates to
one node per character and buys nothing.

### Union-Find Path Compression

<!-- clip one-search-flattens-the-path instead -->
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Before["Before find(6): chain, height 6"]
        direction LR
        B6((6)) --> B5((5)) --> B4((4)) --> B3((3)) --> B2((2)) --> B1((1)) --> B0((0))
    end

    subgraph After["After find(6): path compression"]
        direction LR
        A1((1)) --> A0((0))
        A2((2)) --> A0
        A3((3)) --> A0
        A4((4)) --> A0
        A5((5)) --> A0
        A6((6)) --> A0
    end

    Before -.->|"find(6) rewrites every<br/>pointer to root"| After

    class B0,B1,B2,B3,B4,B5,B6 lossN
    class A0,A1,A2,A3,A4,A5,A6 train
```

Path compression rewrites every node touched by `find(6)` to point directly at the root — the next `find(6)` call is O(1) instead of walking the O(n) chain.

**Stated plainly.** "`O(alpha(n))` means: the cost per operation grows so absurdly slowly
that for every input any computer will ever process, it is at most 4. Treat it as a constant — not
because we are being sloppy, but because the function provably stays at 4 until `n` exceeds a number
with more digits than the universe has atoms."

The honest statement is that `alpha(n)` is not `O(1)` in theory; it just is in practice, by a margin no
other complexity class comes close to. Knowing *why* is what makes the claim usable instead of magical.

| Symbol | What it is |
|--------|------------|
| `alpha(n)` | The **inverse Ackermann** function. The slowest-growing function in common use |
| Ackermann | A function that grows so violently that `A(4,4)` exceeds the atom count of the universe |
| inverse | `alpha(n)` asks: how big must the Ackermann argument be to reach `n`? Answer: tiny |
| amortised | Averaged over a sequence of operations. One `find` may be slow; `m` of them are not |
| path compression | On every `find`, re-point each node on the path straight at the root |
| union by rank | Attach the shorter tree under the taller one, so depth never grows needlessly |

**Walk one example.** How `alpha(n)` behaves as `n` covers everything that exists. These are the exact
CLRS breakpoints, where `alpha(n) = min{k : A_k(1) >= n}`:

```
                    n                          alpha(n)
  --------------------------------------       --------
                    5                              2
                2,047  (= A_3(1), the last one)    3
                2,048  (one more, and it ticks)    4
        1,000,000  (a city of users)               4
   10,000,000,000  (every device on Earth)         4
            10^80  (atoms in the universe)         4
        10^(10^6)  (a number you cannot write)     4   <- STILL 4

  alpha(n) reaches 5 only past A_4(1), which is A_2 applied 2,048 times --
  a power tower of 2s roughly 2,048 levels tall. Nothing will ever reach it.
  This is the whole reason "effectively constant" is a fair description: the
  4 is not an approximation, it is the actual value across every real input.

  compare the growth of the alternatives, at n = 1,000,000:

      O(n)        1,000,000        naive chain walk, no optimisations
      O(log n)           20        union by rank only
      O(alpha(n))         4        rank + path compression
      O(1)                1        the theoretical floor

  4 versus 1. That gap is why "effectively constant" is not hand-waving.
```

**Why the two optimisations are both required, and what breaks with only one.** Union by rank alone bounds
tree height at `log n` — 20 hops per `find` on a million nodes. Path compression alone gives
`O(log n)` amortised. It is only their *combination* that reaches `alpha(n)`, and the argument is that
compression flattens exactly the paths that repeated queries actually touch, so the work each `find` does
is charged to future finds that will now be `O(1)`. Drop union by rank and an adversarial union order
builds a 1,000,000-node chain: the first `find` walks all million pointers, which is Pitfall 1 and turns
Kruskal's MST from seconds into hours. Also note "amortised" is doing real work in the claim — a single
`find` immediately after a bad union can still cost `O(log n)`; the guarantee is over the sequence, which
is fine for batch algorithms like Kruskal and connected components but is *not* a per-call latency bound
for a real-time system.

### Segment Tree for array [2, 3, 1, 5, 4]

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ROOT("[0,4]<br/>sum=15") --> N02("[0,2]<br/>sum=6")
    ROOT --> N34("[3,4]<br/>sum=9")
    N02 --> N01("[0,1]<br/>sum=5")
    N02 --> N22("[2,2]<br/>sum=1")
    N34 --> N33("[3,3]<br/>sum=5")
    N34 --> N44("[4,4]<br/>sum=4")
    N01 --> N00("[0,0]<br/>sum=2")
    N01 --> N11("[1,1]<br/>sum=3")

    class ROOT,N02,N34,N01,N00,N44 base
    class N22,N33,N11 train
```

Range-sum query `[1,3]` descends from the root and sums the three highlighted leaves — 3 + 1 + 5 = 9 — visiting O(log n) nodes instead of scanning all 5 array elements.

**What the formula is telling you.** "Store the tree in a flat array and skip the pointers entirely: node `i`'s
children are always at `2i` and `2i+1`, and its parent is always at `i // 2`. Navigation becomes
arithmetic, so there is no allocation, no pointer chasing, and the whole structure is one contiguous
cache-friendly block."

The index formulas are not a convention someone picked — they are what you get when you number a complete
binary tree level by level, left to right. Once numbered that way, moving down a level is exactly
"multiply by 2, plus a bit for which child."

| Symbol | What it is |
|--------|------------|
| `tree[i]` | The aggregate (sum/min/max) over node `i`'s range. Root at index 1 |
| `2*i` | Left child. Same as shifting `i` left by one bit |
| `2*i + 1` | Right child. The `+1` is the bit that says "right" |
| `i // 2` | Parent. Shifting right by one bit; used when updating upward |
| `4*n` | The safe array allocation. Not `2n` — see below |
| `O(log n)` | Query and update cost: the tree height, one level per step |

**Walk one example.** Index arithmetic on the array `[2, 3, 1, 5, 4]`, rooted at index 1:

```
  index   node range   value   left child (2i)   right child (2i+1)
  -----   ----------   -----   ---------------   ------------------
    1       [0,4]        15      2 -> [0,2]         3 -> [3,4]
    2       [0,2]         6      4 -> [0,1]         5 -> [2,2]
    3       [3,4]         9      6 -> [3,3]         7 -> [4,4]
    4       [0,1]         5      8 -> [0,0]         9 -> [1,1]
    5       [2,2]         1      leaf               leaf

  point update: set a[1] = 10 (was 3). Walk UP by halving:

      leaf a[1] lives at index 9        tree[9]  = 10
      parent 9 // 2 = 4                 tree[4]  = 2 + 10 = 12
      parent 4 // 2 = 2                 tree[2]  = 12 + 1 = 13
      parent 2 // 2 = 1                 tree[1]  = 13 + 9 = 22
      parent 1 // 2 = 0                 stop -- above the root

      4 writes for a 5-element array. For a 1,000,000-element array it is
      20 writes, versus 1 write plus a 1,000,000-element rescan on every query.
```

**Why the allocation is `4n` and what breaks at `2n`.** A complete binary tree over `n` leaves has `2n-1`
nodes, which is where the tempting `2n` comes from — but the recursive mid-split numbering leaves *gaps*
whenever `n` is not a power of two, because a subtree over `k` leaves is still numbered as if it were a
perfect tree of depth `ceil(log2 k)`. The count of *nodes* stays at `2n-1`; it is the largest *index* that
overshoots, and the array has to be sized for the index, not the count.

The smallest input that actually breaks is **`n = 6`**, not any odd number — `n = 5` fits in `2n = 10`
exactly, which is precisely what makes this bug so good at hiding:

```
   n     highest index used     slots needed     2n     fits in 2n?
   4              6                   7           8         yes
   5              8                   9          10         yes   <- still fine!
   6             12                  13          12         NO  -> IndexError
   7             12                  13          14         yes   <- fine again
  10             24                  25          20         NO
```

The requirement is `2 x 2^ceil(log2 n)`, which is at most `4n` and (measured across `n` up to 2,000)
peaks at about `3.82n` — so `4n` is the tight safe bound and nothing smaller works in general. This is
Pitfall 3, and note the failure is not monotonic in `n`: it strikes at 6 and 10 but not at 5 or 7, so a
test suite that happens to use `n = 5` and `n = 8` passes and production dies on `n = 6`.

### Fenwick Tree (BIT) — responsible ranges

```
Index:    1  2  3  4  5  6  7  8
Bit mask: 1  2  1  4  1  2  1  8
Array:    2  5  1  11 4  9  3  23   (each slot stores the sum of its block)

i & (-i):
  index 6 (0110): 6 & -6 = 2 → responsible for [5,6]
  index 4 (0100): 4 & -4 = 4 → responsible for [1,4]

prefix_sum(6) = BIT[6] + BIT[4] = 9 + 11 = 20
                                    (updates: 6 -= 2 → 4, 4 -= 4 → 0)
```

<!-- clip jump-by-the-lowest-bit -->

**What this actually says.** "Each slot `i` owns a block of exactly `i & (-i)` elements ending at `i` —
its lowest set bit tells you how wide it is. A prefix sum is then just 'strip off one set bit at a time
and add up the blocks you land on', which is why the cost is the number of 1-bits, at most `log n`."

Everything about a Fenwick tree is the binary expansion of the index. There is no tree in memory, no
pointers, no children — only one array and the observation that `i & (-i)` isolates the lowest set bit
(the `n & -n` trick from the bit-manipulation module).

| Symbol | What it is |
|--------|------------|
| `i & (-i)` | The lowest set bit as a **value**. Also the width of `i`'s block |
| `BIT[i]` | Sum of the `i & (-i)` elements ending at position `i` |
| `i -= i & (-i)` | **Query** step. Strip the lowest 1-bit, jump to the previous block |
| `i += i & (-i)` | **Update** step. Move to the next slot whose block covers `i` |
| 1-indexed | Mandatory. `0 & -0 = 0`, so index 0 makes both loops spin forever |
| `O(log n)` | At most one step per bit of `i` — 20 steps for a million elements |

**Walk one example.** The array above, with each index shown in binary so the block widths are visible:

```
  index    binary    i & (-i)    block it owns      BIT[i]
  -----    ------    --------    --------------     ------
    1       0001         1          [1,1]              2
    2       0010         2          [1,2]              5
    3       0011         1          [3,3]              1
    4       0100         4          [1,4]             11
    5       0101         1          [5,5]              4
    6       0110         2          [5,6]              9
    7       0111         1          [7,7]              3
    8       1000         8          [1,8]             23

  QUERY prefix_sum(6):  strip the lowest set bit each step

      i = 6 = 0110      add BIT[6] = 9     covers [5,6]
                        6 - (6 & -6) = 6 - 2 = 4
      i = 4 = 0100      add BIT[4] = 11    covers [1,4]
                        4 - (4 & -4) = 4 - 4 = 0
      i = 0             stop

      total = 9 + 11 = 20, and the blocks [5,6] + [1,4] tile [1,6] EXACTLY,
      with no gap and no overlap. 6 has two 1-bits -> two additions.

  UPDATE add to a[5]:   add the lowest set bit each step

      i = 5 = 0101      BIT[5]  covers [5,5]   -> touch it
                        5 + (5 & -5) = 5 + 1 = 6
      i = 6 = 0110      BIT[6]  covers [5,6]   -> contains index 5, touch it
                        6 + (6 & -6) = 6 + 2 = 8
      i = 8 = 1000      BIT[8]  covers [1,8]   -> contains index 5, touch it
                        8 + (8 & -8) = 8 + 8 = 16 > n = 8, stop

      3 writes. Exactly the slots whose blocks contain index 5, no others.
```

**Why the two directions are opposites, and what breaks with 0-indexing.** Query walks *backwards* through
the blocks that tile `[1, i]`, so it removes bits; update walks *forwards* through the blocks that
*contain* `i`, so it adds bits. Both terminate in at most one step per bit position, giving `O(log n)` —
20 steps at `n = 10^6`, versus `O(n)` for a naive prefix scan or `O(n)` per update for a precomputed
prefix-sum array. The structure is fragile in exactly one way: at index 0, `0 & -0 = 0`, so `i -= 0` and
`i += 0` never move and both loops hang forever. That is why every Fenwick implementation is 1-indexed and
why callers must add 1 when mapping from a 0-indexed array — Pitfall 5. It is also fundamentally limited to
*invertible* aggregates: prefix sums work because subtraction recovers a range, `range(l, r) =
prefix(r) - prefix(l-1)`; minimum has no inverse, which is why range-min needs a segment tree instead.

---

## 6. How It Works — Detailed Mechanics

```python
from __future__ import annotations
from collections import defaultdict, deque
from typing import List, Optional, Dict, Tuple


# ─── GRAPH: Adjacency List ───────────────────────────────────────────────────

class Graph:
    """Directed weighted graph via adjacency list."""

    def __init__(self, n: int) -> None:
        self.n = n
        self.adj: Dict[int, List[Tuple[int, int]]] = defaultdict(list)  # {u: [(v, weight)]}

    def add_edge(self, u: int, v: int, w: int = 1) -> None:
        self.adj[u].append((v, w))

    def bfs(self, src: int) -> Dict[int, int]:
        """BFS: shortest hop-count from src. O(V+E)."""
        dist = {src: 0}
        q = deque([src])
        while q:
            u = q.popleft()
            for v, _ in self.adj[u]:
                if v not in dist:
                    dist[v] = dist[u] + 1
                    q.append(v)
        return dist

    def dfs_iterative(self, src: int) -> List[int]:
        """DFS via explicit stack — avoids Python recursion limit for large graphs."""
        visited: set[int] = set()
        stack = [src]
        order: List[int] = []
        while stack:
            u = stack.pop()
            if u in visited:
                continue
            visited.add(u)
            order.append(u)
            for v, _ in self.adj[u]:
                if v not in visited:
                    stack.append(v)
        return order

    def topological_sort(self) -> Optional[List[int]]:
        """
        Kahn's algorithm (BFS-based topo sort). Returns None if cycle detected.
        O(V+E).
        """
        in_degree = defaultdict(int)
        for u in self.adj:
            for v, _ in self.adj[u]:
                in_degree[v] += 1

        q = deque(u for u in range(self.n) if in_degree[u] == 0)
        order: List[int] = []

        while q:
            u = q.popleft()
            order.append(u)
            for v, _ in self.adj[u]:
                in_degree[v] -= 1
                if in_degree[v] == 0:
                    q.append(v)

        return order if len(order) == self.n else None  # None = cycle


# ─── TRIE ────────────────────────────────────────────────────────────────────

class TrieNode:
    __slots__ = ("children", "is_end")

    def __init__(self) -> None:
        self.children: Dict[str, TrieNode] = {}
        self.is_end: bool = False


class Trie:
    """
    Standard trie. Insert/search/startsWith all O(L) where L = word length.
    Space: O(total characters across all words × average branching).
    """

    def __init__(self) -> None:
        self.root = TrieNode()

    def insert(self, word: str) -> None:
        node = self.root
        for ch in word:
            if ch not in node.children:
                node.children[ch] = TrieNode()
            node = node.children[ch]
        node.is_end = True

    def search(self, word: str) -> bool:
        node = self.root
        for ch in word:
            if ch not in node.children:
                return False
            node = node.children[ch]
        return node.is_end

    def starts_with(self, prefix: str) -> bool:
        node = self.root
        for ch in prefix:
            if ch not in node.children:
                return False
            node = node.children[ch]
        return True

    def words_with_prefix(self, prefix: str) -> List[str]:
        """Return all words starting with prefix — used in autocomplete."""
        node = self.root
        for ch in prefix:
            if ch not in node.children:
                return []
            node = node.children[ch]
        results: List[str] = []
        self._dfs(node, list(prefix), results)
        return results

    def _dfs(self, node: TrieNode, path: List[str], results: List[str]) -> None:
        if node.is_end:
            results.append("".join(path))
        for ch, child in node.children.items():
            path.append(ch)
            self._dfs(child, path, results)
            path.pop()


# ─── UNION-FIND / DSU ────────────────────────────────────────────────────────

class UnionFind:
    """
    Union-Find with path compression + union by rank.
    Amortised O(alpha(n)) per operation — practically O(1).
    """

    def __init__(self, n: int) -> None:
        self.parent = list(range(n))
        self.rank   = [0] * n
        self.components = n

    def find(self, x: int) -> int:
        # Path compression: make all nodes on path point to root
        if self.parent[x] != x:
            self.parent[x] = self.find(self.parent[x])
        return self.parent[x]

    def union(self, x: int, y: int) -> bool:
        """Returns True if x and y were in different components (merge happened)."""
        rx, ry = self.find(x), self.find(y)
        if rx == ry:
            return False
        # Union by rank: attach smaller tree under larger
        if self.rank[rx] < self.rank[ry]:
            rx, ry = ry, rx
        self.parent[ry] = rx
        if self.rank[rx] == self.rank[ry]:
            self.rank[rx] += 1
        self.components -= 1
        return True

    def connected(self, x: int, y: int) -> bool:
        return self.find(x) == self.find(y)


# ─── SEGMENT TREE ────────────────────────────────────────────────────────────

class SegmentTree:
    """
    Segment tree for range sum queries with point updates.
    Build O(n), update O(log n), query O(log n).
    """

    def __init__(self, arr: List[int]) -> None:
        self.n = len(arr)
        self.tree = [0] * (4 * self.n)
        self._build(arr, 0, 0, self.n - 1)

    def _build(self, arr: List[int], node: int, lo: int, hi: int) -> None:
        if lo == hi:
            self.tree[node] = arr[lo]
            return
        mid = (lo + hi) // 2
        self._build(arr, 2*node+1, lo, mid)
        self._build(arr, 2*node+2, mid+1, hi)
        self.tree[node] = self.tree[2*node+1] + self.tree[2*node+2]

    def update(self, idx: int, val: int) -> None:
        self._update(0, 0, self.n - 1, idx, val)

    def _update(self, node: int, lo: int, hi: int, idx: int, val: int) -> None:
        if lo == hi:
            self.tree[node] = val
            return
        mid = (lo + hi) // 2
        if idx <= mid:
            self._update(2*node+1, lo, mid, idx, val)
        else:
            self._update(2*node+2, mid+1, hi, idx, val)
        self.tree[node] = self.tree[2*node+1] + self.tree[2*node+2]

    def query(self, l: int, r: int) -> int:
        return self._query(0, 0, self.n - 1, l, r)

    def _query(self, node: int, lo: int, hi: int, l: int, r: int) -> int:
        if r < lo or hi < l:
            return 0                   # out of range
        if l <= lo and hi <= r:
            return self.tree[node]     # fully inside
        mid = (lo + hi) // 2
        return (self._query(2*node+1, lo, mid, l, r) +
                self._query(2*node+2, mid+1, hi, l, r))


# ─── FENWICK TREE (BIT) ──────────────────────────────────────────────────────

class FenwickTree:
    """
    Binary Indexed Tree for 1-indexed prefix sums.
    Update and prefix-query both O(log n).
    Conceptually simpler than segment tree for prefix sum use case.
    """

    def __init__(self, n: int) -> None:
        self.n = n
        self.tree = [0] * (n + 1)   # 1-indexed

    def update(self, i: int, delta: int) -> None:
        """Add delta to position i (1-indexed)."""
        while i <= self.n:
            self.tree[i] += delta
            i += i & (-i)           # move to next responsible ancestor

    def prefix_sum(self, i: int) -> int:
        """Sum of arr[1..i] (1-indexed)."""
        total = 0
        while i > 0:
            total += self.tree[i]
            i -= i & (-i)           # move to parent
        return total

    def range_sum(self, l: int, r: int) -> int:
        """Sum of arr[l..r] (1-indexed)."""
        return self.prefix_sum(r) - self.prefix_sum(l - 1)
```

---

## 7. Real-World Examples

**Graph — social networks:** Facebook's friend graph is an adjacency list (V ≈ 3B nodes, E ≈ 500B edges). BFS from a user finds friends-of-friends (6 degrees of separation). Stored in distributed form in TAO, Facebook's graph store.

**Graph — dependency resolution:** `npm install`, Maven, Gradle all run topological sort on dependency DAGs. Cycles → "circular dependency" errors. Kahn's algorithm is the textbook approach.

**Trie, autocomplete:** Google Search, VS Code IntelliSense, and Redis's suggestion commands (`FT.SUGADD` / `FT.SUGGET`, from the search module) all use trie or radix-trie structures. A 234,454-word English word list (macOS `/usr/share/dict/words`, lowercased) becomes 758,880 trie nodes, and the node layout sets the memory:

| Layout | Size | Basis |
|--------|------|-------|
| `dict` per node, the `TrieNode` class in section 6 | ~154 MB | measured, CPython 3.15, ~203 B per node |
| Bare 26-pointer array per node (C or Java) | ~158 MB | 758,880 x 208 B |
| Nodes packed in one flat array as 12-byte records (first child, next sibling, character, end flag) | ~9 MB | 758,880 x 12 B |
| Sorted array of the words, packed bytes plus 4-byte offsets, no trie | ~3 MB | 2,248,642 characters + 234,454 x 4 B |

The trie answers a prefix search in O(L) against O(L log n) for binary search on the sorted array.

**Trie — IP routing (longest-prefix match):** Internet routers store CIDR blocks in compressed tries (Patricia tries). A packet's destination IP is matched to the most specific prefix in O(32) steps — constant time for IPv4.

**Union-Find — Kruskal's MST:** Sort all edges by weight, iterate, use DSU to detect cycles — only add an edge if its endpoints are in different components. O(E log E) sort dominates.

**Union-Find — number of connected components:** LeetCode "Number of Islands" can be solved with BFS or Union-Find. Union-Find wins for dynamic connectivity (edges added online).

**Segment tree — range-sum with updates:** Used in competitive programming judges (ICPC, Codeforces). Also in game leaderboards where score ranges are queried frequently (e.g., "sum of scores for players ranked 100–200").

**Fenwick tree — order statistics:** Count of elements ≤ x in a dynamic array (coordinate compression + BIT). Used in merge-sort inversion counting, and in database query planners for histogram approximations.

**Bloom filter — duplicate URL detection:** Google's web crawler uses Bloom filters (billions of bits, k≈7) to skip already-visited URLs without storing every URL explicitly. With a 1% FPR and 10 bits/element, 1 billion URLs costs only ~1.25 GB — against ~8 GB for a hash set that keeps just an 8-byte fingerprint per URL, and far more than that if it stores the URL strings themselves.

```mermaid
xychart-beta
    title "Memory to track 1B URLs (1% FPR, 10 bits/element)"
    x-axis ["Bloom filter", "Hash set"]
    y-axis "Memory (GB)" 0 --> 10
    bar [1.25, 8]
```

A Bloom filter needs ~1.25 GB to answer "have I seen this URL?" for 1 billion URLs at a 1% false-positive rate; a hash set needs ~8 GB just to hold an 8-byte fingerprint per URL, before table overhead and before storing any actual key — a 6.4x gap at minimum, for a structure that never needs to enumerate or delete members.

**Bloom filter — CDN and cache layers:** Akamai's edge servers write an object to the disk cache only at its second request, and a Bloom filter remembers the first one. About three quarters of the objects are requested only once, so they never use disk space. A false positive stores one object a request too early; no answer is ever wrong. Source: Maggs and Sitaraman, "Algorithmic Nuggets in Content Delivery" (2015).

**Bloom filter — LSM-tree storage engines:** Cassandra and RocksDB attach one Bloom filter per SSTable. Before reading a candidate SSTable off disk, the engine checks the filter first — a "definitely not present" answer skips a disk seek entirely, which is the dominant cost in an LSM read path with dozens of SSTables per key range. This is the deployment side of the guarantee this module derives; see `hld/` for the caching-layer treatment.

**HyperLogLog — Redis cardinality counting:** Redis's `PFADD key element` and `PFCOUNT key` implement HyperLogLog directly, with a standard error of 0.81% in at most 12 KB of memory. That is the error of `m = 16,384` registers, worked out in [probabilistic_and_streaming_structures](../probabilistic_and_streaming_structures/probabilistic_and_streaming_structures.md). Used for unique-visitor counts, distinct-search-term counts, and similar high-cardinality approximate counting where an exact `SADD`/`SCARD` set would grow unboundedly with the number of distinct elements.

**Cuckoo filter, coupon codes in Redis:** Redis's `CF.ADD`, `CF.EXISTS` and `CF.DEL` implement a cuckoo filter. The Redis documentation gives coupon checks as a use case: fill the filter with all valid codes, test each code that a customer enters, and delete a code when it is used. The delete is what a standard Bloom filter cannot do.

**MinHash — near-duplicate web-page detection:** Search engine crawlers use MinHash (classically as part of Broder's shingling pipeline) to flag near-duplicate pages — two pages are compared not by their full text but by the estimated Jaccard similarity of their shingle sets, so mirrored or lightly-templated pages can be de-duplicated in an index without an O(n^2) pairwise text comparison.

---

## 8. Tradeoffs

### Graph representation choice

| Scenario | Best representation |
|----------|-------------------|
| Sparse social network (E << V²) | Adjacency list |
| Dense routing matrix (E ≈ V²) | Adjacency matrix |
| Edge-weight processing (MST, Dijkstra) | Edge list (sort by weight) + adj list |
| Dynamic edge addition | Adjacency list |

### Trie vs HashMap for string lookup

| Criterion | Trie | HashMap |
|-----------|------|---------|
| Exact match | O(L) | O(L) — same |
| Prefix search | O(L + results) | O(n×L) — full scan |
| Sorted iteration | O(n×L) DFS | O(n log n) sort |
| Memory (one heap node per character) | Higher: ~154 MB for 234,454 English words in CPython | ~20 MB for the same words in a `set` |
| Memory (packed or radix nodes) | Can be lower when keys share long prefixes | Stores every key in full |

### Segment tree vs Fenwick tree

| Criterion | Fenwick (BIT) | Segment Tree |
|-----------|--------------|-------------|
| Implementation | ~15 lines | ~50 lines |
| Range updates (add to range) | Difference array trick | Lazy propagation |
| Range min/max | Not directly | Yes |
| Point updates + range queries | Both O(log n) | Both O(log n) |
| Memory | O(n) | O(4n) |

Rule: Use Fenwick for prefix sums (simpler). Use Segment tree when you need range min/max or lazy range updates.

---

## 9. When to Use / When NOT to Use

The five structures in this module answer different questions; matching problem shape to structure is the skill being tested.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q0{"what is the<br/>problem shape?"}

    Q0 -->|"pairwise relationships<br/>(routes, deps, social)"| GQ{"weighted edges?"}
    GQ -->|"yes"| DIJ([Dijkstra])
    GQ -->|"no"| BFS([BFS])
    Q0 -->|"DAG must be<br/>linearly ordered"| TOPO(["Topological sort<br/>(Kahn's algorithm)"])

    Q0 -->|"prefix, autocomplete,<br/>longest-prefix match"| TRIE([Trie])
    TRIE -.->|"exact match<br/>only"| HM([hash map])

    Q0 -->|"connectivity, grouping,<br/>dynamic edge additions"| UF(["Union-Find / DSU"])
    UF -->|"sort edges by weight"| MST(["Kruskal<br/>MST"])

    Q0 -->|"range query with<br/>point updates"| RQ{"need min or max,<br/>or lazy range updates?"}
    RQ -->|"yes"| SEG([Segment tree])
    RQ -->|"no, sum only"| FEN(["Fenwick tree / BIT"])
    RQ -.->|"array never changes"| PSA(["prefix<br/>sums"])

    Q0 -->|"probabilistic set<br/>membership"| BLOOM([Bloom filter])
    BLOOM -.->|"exact answer<br/>or deletion"| EXACT([hash set])

    class Q0,GQ,RQ mathOp
    class DIJ,BFS,TOPO,TRIE,UF,MST,SEG,FEN,BLOOM train
    class HM,PSA,EXACT frozen
```

Solid arrows lead to the recommended structure for that problem shape; dotted arrows mark the anti-signal — the edge case where a simpler structure (hash map, prefix sums, hash set) beats the one this module covers.

**Graphs:**
- Use when entities have pairwise relationships (dependencies, routes, social connections)
- Use BFS for unweighted shortest path; Dijkstra for weighted
- Use topological sort for DAG ordering (build systems, course prerequisites)
- Do NOT use a graph when a simple tree or linear scan suffices — over-modelling adds complexity

**Tries:**
- Use when you need prefix queries, autocomplete, or longest-prefix match
- Do NOT use when you only need exact-match lookup (HashMap is simpler and faster)
- Beware memory: a node per character × branching factor × depth; consider compressed tries for large alphabets

**Union-Find:**
- Use for connectivity queries on undirected graphs, grouping, and Kruskal's MST
- Use for "number of connected components" with dynamic edge additions
- Do NOT use for directed graphs or if you need to split components (no efficient split operation)

**Segment Tree / Fenwick:**
- Use when you need both point updates AND range queries (not just static prefix sums)
- Fenwick for sum only; Segment tree for min/max or range updates
- Do NOT use if your array is static — prefix sum array gives O(1) query with O(n) preprocessing

**Bloom filter:**
- Use as a probabilistic set membership check when false positives are tolerable and false negatives are unacceptable
- Use for large-scale pre-filtering (URLs, cache keys) to avoid expensive lookups
- Do NOT use when you need exact membership, need to delete elements (standard Bloom can't), or need to enumerate members

---

## 10. Common Pitfalls

### Pitfall 1: Union-Find with only half the optimisation

Be precise about which optimisation buys which bound — this is the most commonly mis-stated pair in the topic. **Union by rank alone gives O(log n), never O(n)**: bounding the height *is* what the rank rule does. The O(n) chain appears only when you drop union by rank as well.

```python
# SLOW (not wrong): union by rank, but no path compression
class UnionFindBroken:
    def __init__(self, n):
        self.parent = list(range(n))
        self.rank = [0] * n

    def find(self, x):
        # No path compression — re-walks the same chain on every call.
        while self.parent[x] != x:
            x = self.parent[x]   # O(log n) worst case: union by rank caps the
        return x                 # height at log2(n), so this is 20 hops at
                                 # n = 1,000,000 -- slow, but never O(n).

# TRULY BROKEN: neither optimisation. Union blindly hangs x's root under y's,
# so unioning 0-1, 1-2, 2-3, ... builds one n-node chain and find() is O(n).
class UnionFindDegenerate:
    def __init__(self, n):
        self.parent = list(range(n))

    def find(self, x):
        while self.parent[x] != x:
            x = self.parent[x]
        return x

    def union(self, x, y):
        self.parent[self.find(x)] = self.find(y)   # BUG: no rank, no compression

# FIX: add path compression in find
class UnionFindFixed:
    def __init__(self, n):
        self.parent = list(range(n))
        self.rank = [0] * n

    def find(self, x):
        if self.parent[x] != x:
            self.parent[x] = self.find(self.parent[x])  # recursive compression
        return self.parent[x]
```

Summary of the three cases: neither optimisation gives O(n) per find; either one alone gives O(log n); both together give O(α(n)), effectively constant. The gap between the middle case and the last is measurable at n > 10^5 operations, and the gap between the first and the rest turns Kruskal's MST from seconds into hours.

### Pitfall 2: Trie memory explosion for long, sparse keys

```python
# BROKEN: storing every URL character in a trie node
# An average URL is ~50 chars; 100M URLs × 50 nodes × 200 bytes/node = 1 TB
class NaiveTrie:
    def __init__(self):
        self.children = {}
        self.is_end = False

# For URLs or file paths: use a compressed (radix) trie or just a hash set
# Compressed trie merges single-child chains into edge labels:
class CompressedNode:
    def __init__(self):
        self.children: dict[str, tuple[str, "CompressedNode"]] = {}
        # key = first char, value = (full_label, child_node)
        self.is_end = False
```

For a dictionary of about 234,000 English words, a trie gives O(L) prefix search for ~154 MB with a Python `dict` per node, or ~9 MB with nodes packed into a flat array. Both are affordable on a server. For 100M arbitrary URLs, use a hash set or radix trie.

### Pitfall 3: Segment tree size — array must be 4×n, not 2×n

```python
# BROKEN: segment tree array of size 2n — indexes out of bounds for most n
class SegTreeBroken:
    def __init__(self, arr):
        self.n = len(arr)
        self.tree = [0] * (2 * self.n)   # BUG: needs 4*n in general
# SegTreeBroken([0]*5) -> fine.  SegTreeBroken([0]*6) -> IndexError: list
# assignment index out of range.  The bug does not track "is n a power of 2";
# it strikes at n = 6, 10, 11, 12, 13, 14, 18, ... and skips 5, 7, 9.

# FIX: allocate 4*n
class SegTreeFixed:
    def __init__(self, arr):
        self.n = len(arr)
        self.tree = [0] * (4 * self.n)   # safe upper bound for any n
```

The smallest n that actually blows up is **6**, which needs index 12 and therefore 13 slots against `2n = 12`. Do not reach for an odd number as the counterexample — `n = 5` needs only 9 slots and fits in `2n = 10` fine. The requirement is `2 × 2^ceil(log2 n)`, which peaks near `3.82n`, so `4n` is the tight safe bound; `2n` suffices only when n is a power of 2.

### Pitfall 4: Forgetting to mark visited in graph BFS/DFS → infinite loop

```python
# BROKEN: BFS without visited set on an undirected graph → infinite loop
def bfs_broken(adj, src):
    q = deque([src])
    order = []
    while q:
        u = q.popleft()
        order.append(u)
        for v in adj[u]:
            q.append(v)   # BUG: will revisit and loop forever
    return order

# FIX: use a visited set
def bfs_fixed(adj, src):
    visited = {src}
    q = deque([src])
    order = []
    while q:
        u = q.popleft()
        order.append(u)
        for v in adj[u]:
            if v not in visited:
                visited.add(v)
                q.append(v)
    return order
```

### Pitfall 5: Fenwick tree is 1-indexed — off-by-one at index 0

```python
# BROKEN: 0-indexed Fenwick tree — index 0 causes infinite loop (0 & -0 = 0)
class FenwickBroken:
    def __init__(self, n):
        self.tree = [0] * n    # BUG: should be n+1, and operations start from 1

    def update(self, i, delta):
        while i < len(self.tree):
            self.tree[i] += delta
            i += i & (-i)      # i=0 → 0 + 0 = 0 → infinite loop

# FIX: allocate n+1, use 1-based indexing
class FenwickFixed:
    def __init__(self, n):
        self.n = n
        self.tree = [0] * (n + 1)   # 1-indexed

    def update(self, i, delta):      # i must be >= 1
        while i <= self.n:
            self.tree[i] += delta
            i += i & (-i)
```


---

## 11. Technologies & Tools

| Tool / Library | Notes |
|----------------|-------|
| `networkx` (Python) | Full-featured graph library; BFS, DFS, shortest path, MST, topological sort |
| `scipy.sparse.csgraph` | Graph algorithms on sparse adjacency matrices; efficient for large dense-ish graphs |
| `sortedcontainers.SortedList` | Order-statistics operations without a full segment tree in Python |
| `java.util.ArrayDeque` | Efficient stack/queue for iterative DFS/BFS in Java |
| `java.util.TreeMap` | Red-black tree; range queries, floor/ceiling/subMap in O(log n) |
| Neo4j / Amazon Neptune | Native graph databases; Cypher/Gremlin query languages |
| Redis Bloom filter | `BF.ADD`, `BF.EXISTS`: built into Redis Open Source 8.0+; the RedisBloom module on 7.x and earlier |
| Apache Spark GraphX | Distributed graph processing; Pregel model for iterative algorithms |
| Guava BloomFilter | Production-grade Bloom filter in Java with configurable FPR |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between BFS and DFS and when do you choose each?**
**Short:** BFS (queue) finds shortest paths in unweighted graphs; DFS (stack/recursion) suits cycle detection, topological order, and backtracking.
BFS explores level by level using a queue — finds the shortest path in unweighted graphs. DFS explores depth-first using a stack (or recursion) — finds any path, detects cycles, and computes topological order. Choose BFS for shortest path / minimum hops. Choose DFS for cycle detection, topological sort, connected components, and backtracking problems.

**Q2: When would you use a trie instead of a hash map?**
**Short:** A trie answers prefix queries like autocomplete in O(L + results), while a hash map needs a full O(n×L) scan for the same query.
When you need prefix queries, autocomplete, or longest-prefix match. A hash map gives O(L) exact lookup but O(n×L) for "all words starting with prefix X" (full scan). A trie gives O(L + results) for the same prefix query. Also choose trie when the keyspace is dense (many shared prefixes) — the shared prefix chains save memory vs storing each full key.

**Q3: Explain Union-Find path compression. Why does it make find() nearly O(1)?**
**Short:** Path compression rewrites every node on the find chain to point straight at the root, making later finds for those nodes O(1).
Without compression, find(x) walks up a chain to the root: O(depth). Path compression rewrites all nodes on that chain to point directly to the root. Subsequent finds for those same nodes are O(1). Combined with union by rank (which bounds initial depth to O(log n)), the amortised cost per operation becomes O(α(n)) — the inverse Ackermann function, effectively ≤ 4 for any n ≤ 10^80. In practice, treat it as O(1).

**Q4: What is the time complexity of Kruskal's MST algorithm and why?**
**Short:** O(E log E), dominated by sorting edges by weight — the DSU union/find operations add only O(E × alpha(V)).
O(E log E) dominated by sorting edges by weight. The DSU operations (V-1 unions + E finds) run in O(E × α(V)) ≈ O(E). Sorting dominates. Space is O(V) for the DSU structure.

**Q5: How do you detect a cycle in a directed graph?**
**Short:** DFS with white/gray/black states flags a cycle the instant it reaches a gray (in-stack) node via a back edge.
Use DFS with three node states: WHITE (unvisited), GRAY (in current recursion stack), BLACK (fully processed). If DFS encounters a GRAY node, a back edge exists — cycle detected. This is distinct from undirected cycle detection, where you only track visited/unvisited. O(V+E).

**Q6: What is topological sort and when is it impossible?**
**Short:** It's impossible exactly when the graph contains a cycle, which Kahn's in-degree BFS also detects when the output is shorter than V.
Topological sort is a linear ordering of vertices in a DAG such that every directed edge u→v has u before v. Impossible if the graph contains a cycle. Kahn's algorithm (BFS with in-degree tracking) produces a topological order and detects cycles: if the final order has fewer than V nodes, a cycle exists.

**Q7: How does a Bloom filter work and what guarantees does it give?**
**Short:** It never gives false negatives but can give false positives — a query checks whether all k hashed bits for the element are set.
A Bloom filter is a bit array of m bits, initialised to 0. To add an element: compute k independent hash functions → set k bits. To query: check if all k bits are 1. Guarantees: (1) No false negatives — if an element is in the set, all its bits are set. (2) Possible false positives — k bits may be set by different elements. FPR ≈ (1 - e^(-kn/m))^k; optimal k = (m/n) ln 2. Cannot delete elements in a standard Bloom filter (use Counting Bloom filter instead).

**Q8: Segment tree vs Fenwick tree — which would you use for range minimum queries with point updates?**
**Short:** Segment tree, because a Fenwick tree only supports invertible aggregates like sums, and a minimum can't be "un-subtracted."
Segment tree. A Fenwick tree directly supports prefix sums but NOT range minimum (min is not invertible — you can't un-subtract a minimum). Segment trees support any associative aggregate (sum, min, max, GCD) for range queries with point updates. Use Fenwick when you specifically need prefix sums and want simpler code.

**Q9: What is the space complexity of a trie with n words of average length L?**
**Short:** O(n×L) with dictionary-based children, since only existing edges are stored instead of a fixed alphabet-sized array per node.
O(n × L × ALPHABET_SIZE) in the worst case (no shared prefixes, array-based children). With dictionary-based children (only existing edges stored): O(n × L). For English words with shared prefixes, practical space is lower, because each shared prefix is stored once: 234,454 English words hold 2.25 million characters but need only 758,880 nodes. The constant per node decides the real size. In CPython a `dict`-based node averages ~203 B, so that trie takes ~154 MB, about the same as a bare 26-pointer array (208 B per node). Packing the nodes into a flat array of 12-byte records brings it to ~9 MB. Quote the node layout with any trie memory figure.

**Q10: How does a Fenwick tree's i & (-i) operation work?**
**Short:** `i & (-i)` isolates i's lowest set bit, which encodes the index range i covers and how far each update or query step moves.
In two's complement, `-i` inverts all bits of `i` and adds 1. `i & (-i)` isolates the lowest set bit. This lowest set bit encodes the range of indices that position i is responsible for in the BIT. For update, adding `i & (-i)` moves to the next ancestor that covers a larger range. For query, subtracting `i & (-i)` moves to the parent responsible for the prefix ending just before i's range.

**Q11: You need to find if there is a path between two nodes in a dynamic graph where edges are added over time. Which data structure do you use?**
**Short:** Union-Find — each edge addition is a union call and each query is find(u)==find(v), both O(alpha(n)); deletions need link-cut trees instead.
Union-Find / DSU. For each edge addition (u, v), call `union(u, v)`. To query connectivity: `find(u) == find(v)`. Each operation is O(α(n)) ≈ O(1). If edges were also removed (dynamic connectivity with deletions), DSU cannot be used — you need link-cut trees (significantly more complex).

**Q12: What is the "number of islands" problem and what are the two main approaches?**
**Short:** BFS/DFS marks each island in O(m×n), or Union-Find merges adjacent land cells and counts components — BFS is the simpler choice.
Given a 2D grid of '1' (land) and '0' (water), count connected land components. Approach 1: BFS/DFS — for each unvisited '1', do BFS/DFS to mark the entire island. O(m×n). Approach 2: Union-Find — treat each '1' cell as a DSU node, union adjacent land cells, count final components. O(m×n × α(m×n)). BFS is simpler; DSU handles dynamic additions elegantly.

**Q13: How would you implement an autocomplete system using a trie?**
**Short:** Traverse to the prefix node, then DFS with a per-node max-frequency and a heap to return only the top-k completions in O(L + top-k log k).
Insert all dictionary words into a trie. For a query prefix: traverse to the prefix's terminal node, then DFS from that node to collect all words. To rank by frequency: augment each trie node with a max-frequency of words in its subtree — then use a heap-based DFS to return only the top-k completions without visiting all words. Query time: O(L + top-k log k) where L = prefix length.

**Q14: What is the time complexity of building a segment tree and why?**
**Short:** O(n) — each of the 2n-1 nodes does O(1) work exactly once, unlike heapify, whose per-node cost varies with height.
O(n). Build visits each of the 2n-1 nodes exactly once and does O(1) work at each — a single addition of two already-computed children. 2n-1 nodes times O(1) is O(n), full stop. Do not reach for the heapify argument here: heapify needs a geometric series because its per-node cost *varies* with the node's height, whereas every segment-tree node genuinely costs the same O(1). The two results agree; only one of them needs the series.

**Q15: Can you explain lazy propagation in segment trees?**
**Short:** A pending delta is stashed on each covered node and pushed down only when a child is later touched, keeping both operations O(log n).
Lazy propagation handles range updates efficiently. Instead of updating all O(n) leaves for a range-add operation, attach a "pending" delta to each covered segment tree node. When you later query or update a child of that node, you first "push down" the pending delta to both children. This defers work to when it is actually needed — range update and range query both remain O(log n) instead of O(n).

<!-- clip note-waits-until-someone-asks -->

**Q16: What is the difference between Kruskal's and Prim's MST algorithms?**
**Short:** Kruskal sorts all edges and adds them greedily via DSU (O(E log E), sparse graphs); Prim grows one tree with a min-heap (O(E log V), dense graphs).
Kruskal: sort all edges by weight, greedily add an edge if it doesn't form a cycle (DSU for cycle detection). Best for sparse graphs: O(E log E). Prim: start from any node, greedily add the cheapest edge crossing the cut between visited and unvisited nodes (min-heap). Best for dense graphs: O(E log V) with a heap, O(V²) with an array. Both produce a valid MST.

**Q17: How does a trie differ from a hash map for IP routing (longest-prefix match)?**
**Short:** A trie does longest-prefix match in one bit-by-bit traversal; a hash map needs up to 32 exact-match queries to find the same prefix.
IP addresses have a hierarchical structure (CIDR blocks like 192.168.0.0/16). A trie supports longest-prefix match naturally: traverse bit-by-bit and track the last matching prefix. A hash map can only do exact-match — you'd need to check all 32 possible prefix lengths, querying the map 32 times. Routers use radix/Patricia tries for O(32) = O(1) lookup.

**Q18: Walk through the complexity of the "Course Schedule II" problem (topological sort).**
**Short:** O(V+E) total — Kahn's BFS enqueues each vertex once and decrements each edge once; fewer than n output nodes means a cycle exists.
Given n courses and prerequisite pairs, return an ordering or detect impossibility. Build an adjacency list and compute in-degrees: O(V+E). Run Kahn's BFS: each node is enqueued once (O(V)), each edge is processed once to decrement in-degrees (O(E)). Total: O(V+E). If the output length < n, a cycle exists (circular prerequisites) — return empty. Space: O(V+E) for the graph, O(V) for the queue and in-degree array.

---

## 13. Best Practices

- **Default to adjacency list** — only use adjacency matrix when E ≈ V² or when O(1) edge-existence checks are the bottleneck.
- **Use iterative DFS** in Python for large graphs — Python's default recursion limit is 1000; iterative avoids RecursionError on graphs with depth > 1000.
- **Path compression + union by rank together** — either alone gives O(log n); together gives O(α(n)). Never implement one without the other.
- **Fenwick for prefix sums, Segment tree for the rest** — if you only need prefix sums with point updates, Fenwick's ~15-line implementation is preferable over a 50-line segment tree.
- **4n array for segment tree** — always allocate 4n, not 2n, to avoid index-out-of-bounds for n not a power of 2.
- **Mark visited before enqueueing** in BFS (not after dequeueing) — prevents duplicate enqueues and reduces queue memory by O(E) in the worst case.
- **Bloom filter FPR tuning** — rule of thumb: 10 bits/element + k=7 hash functions ≈ 1% FPR. Use `math.log(2)` to compute optimal k = (m/n) × ln(2) ≈ 0.693 × (m/n).
- **Trie memory for large corpora** — prefer hash-based children (`dict`) over array-based children (`[None]*26`) when the alphabet is large or the trie is sparse; dict saves memory at the cost of slightly slower iteration.

---

## 14. Case Study

### Number of Connected Components + Minimum Spanning Tree (Union-Find + Kruskal)

**Problem:** Given n cities and a list of roads (u, v, weight), find (a) the number of connected components after adding all roads, and (b) the minimum cost to connect all cities (MST weight).

This combines Union-Find for both sub-problems elegantly.

```python
from typing import List, Tuple

class UnionFind:
    def __init__(self, n: int) -> None:
        self.parent = list(range(n))
        self.rank   = [0] * n
        self.components = n

    def find(self, x: int) -> int:
        if self.parent[x] != x:
            self.parent[x] = self.find(self.parent[x])
        return self.parent[x]

    def union(self, x: int, y: int) -> bool:
        rx, ry = self.find(x), self.find(y)
        if rx == ry:
            return False
        if self.rank[rx] < self.rank[ry]:
            rx, ry = ry, rx
        self.parent[ry] = rx
        if self.rank[rx] == self.rank[ry]:
            self.rank[rx] += 1
        self.components -= 1
        return True


# BROKEN: counting components via BFS — O(V+E) but doesn't handle dynamic edge addition
def count_components_broken(n: int, edges: List[Tuple[int, int]]) -> int:
    from collections import defaultdict, deque
    adj = defaultdict(list)
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    visited = set()
    count = 0
    for node in range(n):
        if node not in visited:
            count += 1
            q = deque([node])
            visited.add(node)
            while q:
                cur = q.popleft()
                for nb in adj[cur]:
                    if nb not in visited:
                        visited.add(nb)
                        q.append(nb)
    return count
# Fine for static graph, but O(V+E) rebuild needed for each edge addition.
# Union-Find handles online edge additions in O(alpha(n)) per edge.


# FIX: Union-Find for connected components — handles dynamic edge additions
def count_components_fixed(n: int, edges: List[Tuple[int, int]]) -> int:
    uf = UnionFind(n)
    for u, v in edges:
        uf.union(u, v)
    return uf.components


# Kruskal's MST using the same DSU
def minimum_spanning_tree(n: int, edges: List[Tuple[int, int, int]]) -> Tuple[int, bool]:
    """
    Returns (MST total weight, is_connected).
    edges: list of (u, v, weight).
    O(E log E) dominated by sort.
    """
    edges.sort(key=lambda e: e[2])   # sort by weight
    uf = UnionFind(n)
    total_weight = 0
    edges_used = 0

    for u, v, w in edges:
        if uf.union(u, v):
            total_weight += w
            edges_used += 1
            if edges_used == n - 1:
                break   # MST complete — no need to check remaining edges

    is_connected = (edges_used == n - 1)
    return total_weight, is_connected


# Demo
if __name__ == "__main__":
    n = 5
    roads = [(0,1,4), (0,2,2), (1,2,1), (1,3,5), (2,4,8), (3,4,3)]

    print("Components:", count_components_fixed(n, [(u,v) for u,v,_ in roads]))
    # Expected: 1 (all connected)

    weight, connected = minimum_spanning_tree(n, roads)
    print(f"MST weight: {weight}, connected: {connected}")
    # Expected: MST weight 11, connected True
    # Edges chosen, in sorted-by-weight order:
    #   (1,2,1) take   (0,2,2) take   (3,4,3) take
    #   (0,1,4) SKIP — 0 and 1 are already connected through 2 (would cycle)
    #   (1,3,5) take   -> 4 edges = n-1, stop; total = 1+2+3+5 = 11
    # 11 is provably optimal: joining {0,1,2} to {3,4} needs (1,3,5) or (2,4,8),
    # so 5 is unavoidable, plus 3 to span {0,1,2} and 3 for (3,4).
```

<!-- clip cheapest-road-that-joins-two-parts -->

**Complexity breakdown:**
- `count_components`: O(E × α(n)) ≈ O(E)
- `minimum_spanning_tree`: O(E log E) sort + O(E × α(n)) DSU operations = O(E log E)
- Space: O(V) for DSU arrays

**Why Union-Find beats BFS for this use case:** If edges arrive one at a time (streaming), Union-Find handles each edge in O(α(n)) without rebuilding any graph structure. BFS would require O(V+E) per connectivity query.

---

## See Also

- [Graph and String Algorithms](../graph_and_string_algorithms/graph_and_string_algorithms.md) — BFS/DFS, Dijkstra, Bellman-Ford, topo sort algorithms (this module covers data structures; that covers algorithms)
- [Trees and Binary Search Trees](../trees_and_binary_search_trees/trees_and_binary_search_trees.md) — segment trees extend BST concepts; B+trees bridge to graph-like index structures
- [Sorting and Searching](../sorting_and_searching/sorting_and_searching.md) — Kruskal's MST requires edge sorting; binary search on Fenwick/segment tree queries
- [Spatial and Persistent Data Structures](../spatial_and_persistent_data_structures/spatial_and_persistent_data_structures.md) — spatial indexes and persistent structures; HAMTs and persistent vectors are wide tries
- [Probabilistic and Streaming Data Structures](../probabilistic_and_streaming_structures/probabilistic_and_streaming_structures.md) — the rest of the sketch family this module only introduces: sizing formulas and error bounds for Bloom/cuckoo filters, Count-Min, HyperLogLog, MinHash/LSH, and consistent + rendezvous hashing
- [HLD Caching Patterns](../../hld/README.md) — Bloom filters in distributed caching layers (Redis Bloom, Cassandra row-level Bloom filter)
- [Database Indexing Deep Dive](../../database/indexing_deep_dive/indexing_deep_dive.md) — B+tree index structure; Bloom filters in RocksDB/LevelDB to skip SSTable reads
- [Python Collections and Data Structures](../../python/collections_and_data_structures/collections_and_data_structures.md) — `heapq` with Dijkstra, `defaultdict` for adjacency lists
- [DSA Pattern Playbooks](../dsa_patterns/dsa_patterns.md) — apply these structures: [Graph Traversal (BFS/DFS)](../dsa_patterns/graph_traversal.md), [Topological Sort](../dsa_patterns/topological_sort.md), [Union-Find](../dsa_patterns/union_find.md), [Trie Patterns](../dsa_patterns/trie_patterns.md), [Shortest Path](../dsa_patterns/shortest_path.md)
