# Backtracking (Subsets, Permutations, Constraint Search)

## Pattern Snapshot

**What it is**: Recursive search that builds a candidate solution
incrementally — make a choice, recurse, then **undo** the choice (backtrack)
before trying the next one. The "undo" is what distinguishes backtracking
from plain DFS: it ensures shared state is restored so sibling branches start
from a clean slate.

**One-line cue**: "Generate all subsets / permutations / combinations" or
"find all valid arrangements satisfying constraints" (N-Queens, Sudoku).

**Typical complexity**: Exponential or factorial — `O(2^n)` for subsets,
`O(n!)` for permutations. Only tractable because problem constraints are
small (`n <= 12-20`).

---

## 1. Recognition Signals

**Use backtracking when you see:**
- "Return **all** possible subsets / permutations / combinations"
- "Generate all valid ___" (parentheses, IP addresses, palindrome
  partitions)
- "Find all paths from A to B" (not just whether one exists)
- N-Queens, Sudoku Solver — place items under constraints, backtrack on
  violation
- Constraints explicitly small: `1 <= n <= 12` (subsets/permutations) or
  `n <= 9` (Sudoku) — a strong signal the intended solution is exponential
- "Letter Combinations of a Phone Number" — Cartesian product of choices,
  built incrementally

**Anti-signals (looks similar, use a different pattern):**
- "**Count** the number of ways" (not "list all ways") AND the same
  subproblem recurs with different parent choices ->
  [`dynamic_programming.md`](dynamic_programming.md) — memoize instead of
  re-exploring
- "**Does** a valid arrangement exist?" (boolean, not enumeration) — often
  solvable with a single DFS/greedy pass without needing to enumerate all
  possibilities
- "Generate all subsets" with `n` up to ~20-30 and only need existence/sum
  properties -> meet-in-the-middle or
  [`bit_manipulation.md`](bit_manipulation.md) bitmask DP may be faster than
  raw enumeration
- A simple connectivity/path-existence question on a grid ->
  [`graph_traversal.md`](graph_traversal.md) (though Word Search-style "find
  THIS exact path" still uses the mark/unmark backtracking mechanism)

**The decision at a glance** — the signals above collapse into one routing
question:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q{"What does the<br/>problem ask for?"} -->|"enumerate ALL solutions<br/>(subsets/perms/combos/paths)"| BT(["Backtracking<br/>(this pattern)"])
    Q -->|"tiny constraints<br/>(n under 20)"| BT
    Q -->|"count the ways<br/>(overlapping subproblems)"| DP(["dynamic_programming.md"])
    Q -->|"existence only<br/>(boolean yes/no)"| DFS(["single DFS / greedy pass"])
    Q -->|"subsets, n up to ~30,<br/>sum/existence only"| BM(["bit_manipulation.md<br/>bitmask DP"])
    Q -->|"simple grid<br/>connectivity only"| GT(["graph_traversal.md"])

    class Q mathOp
    class BT train
    class DP,DFS,BM,GT frozen
```

Two edges land on **Backtracking** because enumerate-all-solutions and a tiny
`n` are independent confirmations of the same exponential-is-intended signal;
the other four edges each redirect to the file that actually owns that
problem shape.

---

## 2. Mental Model & Intuition

Backtracking explores a **state-space tree**: each node is a partial
solution, each edge is a "choice," and leaves are complete (or invalid)
candidates. The recursion visits this tree depth-first; the "undo" step is
what lets the same `path` variable represent a *different* node as the
recursion returns up and back down.

**Subsets of `[1, 2]`** — each edge is an "include or exclude" choice:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    R(["start<br/>path: none"]) -->|"include 1"| A(["path: 1"])
    R -->|"exclude 1"| B(["path: none"])
    A -->|"include 2"| L1(["path: 1, 2"])
    A -->|"exclude 2"| L2(["path: 1"])
    B -->|"include 2"| L3(["path: 2"])
    B -->|"exclude 2"| L4(["path: none"])

    class R io
    class A,B mathOp
    class L1,L2,L3,L4 train
```

Leaves left to right — `[1,2]`, `[1]`, `[2]`, `[]` — are all `2^2 = 4`
subsets, one per leaf. Template 1 (§3) walks a smaller tree over the same
subsets: it only ever adds an element, so each of its `2^n` nodes is one
subset and is recorded on arrival. The "undo" (`path.pop()`) is what turns `path` from
`[1,2]` back into `[1]`, and from `[1]` back into `[]`, so the *same* list
object can represent every node in the tree as the DFS moves through it.

<!-- clip one-list-walks-the-tree -->

Every template's CHOOSE / EXPLORE / UN-CHOOSE comments (§3) are one generic
four-step cycle, with a constraint check added before committing to a choice:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    N(["next candidate<br/>choice"]) --> V{"violates a<br/>constraint?"}
    V -->|"yes"| P(["PRUNE<br/>skip, no recurse"])
    V -->|"no"| C(["CHOOSE<br/>mutate shared state"])
    C --> E(["EXPLORE<br/>recurse deeper"])
    E --> U(["UN-CHOOSE<br/>restore shared state"])
    P -.-> N
    U -.-> N

    class N req
    class V mathOp
    class P mathOp
    class C train
    class E mathOp
    class U frozen
```

N-Queens' `if col in cols or ...: continue` (§4) is this PRUNE branch firing
*before* `CHOOSE` — the search never wastes a recursive call building a
board it would only reject later.

---

## 3. The Template

```python
from __future__ import annotations

# ---------------------------------------------------------------------------
# Template 1: Subsets (loop from `start`: each call adds one more element)
# ---------------------------------------------------------------------------
def subsets(nums: list[int]) -> list[list[int]]:
    result: list[list[int]] = []
    path: list[int] = []

    def backtrack(start: int) -> None:
        result.append(path[:])  # record a COPY -- path keeps mutating
        for i in range(start, len(nums)):
            path.append(nums[i])      # CHOOSE
            backtrack(i + 1)           # EXPLORE
            path.pop()                 # UN-CHOOSE (backtrack)

    backtrack(0)
    return result


# ---------------------------------------------------------------------------
# Template 2: Permutations (used[] array)
# ---------------------------------------------------------------------------
def permute(nums: list[int]) -> list[list[int]]:
    result: list[list[int]] = []
    path: list[int] = []
    used = [False] * len(nums)

    def backtrack() -> None:
        if len(path) == len(nums):
            result.append(path[:])
            return
        for i in range(len(nums)):
            if used[i]:
                continue
            used[i] = True            # CHOOSE
            path.append(nums[i])
            backtrack()                 # EXPLORE
            path.pop()                  # UN-CHOOSE
            used[i] = False

    backtrack()
    return result


# ---------------------------------------------------------------------------
# Template 3: Combination Sum (reuse allowed -- pass `i`, not `i+1`)
# ---------------------------------------------------------------------------
def combination_sum(candidates: list[int], target: int) -> list[list[int]]:
    result: list[list[int]] = []
    path: list[int] = []

    def backtrack(start: int, remaining: int) -> None:
        if remaining == 0:
            result.append(path[:])
            return
        if remaining < 0:
            return
        for i in range(start, len(candidates)):
            path.append(candidates[i])
            backtrack(i, remaining - candidates[i])  # `i` -- can reuse candidates[i]
            path.pop()

    backtrack(0, target)
    return result


# ---------------------------------------------------------------------------
# Template 4: N-Queens -- constraint propagation via column/diagonal sets
# ---------------------------------------------------------------------------
def solve_n_queens(n: int) -> list[list[str]]:
    result: list[list[str]] = []
    cols: set[int] = set()
    diag1: set[int] = set()  # r - c is constant along a "\" diagonal
    diag2: set[int] = set()  # r + c is constant along a "/" diagonal
    placement: list[int] = []  # placement[r] = column of queen in row r

    def backtrack(row: int) -> None:
        if row == n:
            board = []
            for c in placement:
                board.append("." * c + "Q" + "." * (n - c - 1))
            result.append(board)
            return
        for col in range(n):
            if col in cols or (row - col) in diag1 or (row + col) in diag2:
                continue  # PRUNE -- constraint violated, skip immediately
            cols.add(col); diag1.add(row - col); diag2.add(row + col)
            placement.append(col)

            backtrack(row + 1)

            cols.remove(col); diag1.remove(row - col); diag2.remove(row + col)
            placement.pop()

    backtrack(0)
    return result
```

---

## 4. Annotated Walkthrough

**Problem**: [N-Queens (LC 51)](https://leetcode.com/problems/n-queens/),
`n = 4` — place 4 queens on a 4x4 board so none attack each other.

<!-- clip queen-steps-back -->

**Trace** (using Template 4's column/diagonal sets):

```
backtrack(row=0): try col=0,1,2,3 for row 0

  col=0: cols={0}, diag1={0-0=0}, diag2={0+0=0}, placement=[0]
    backtrack(row=1): try col=0,1,2,3 for row 1
      col=0: 0 in cols -> PRUNE
      col=1: 1-1=0 in diag1 -> PRUNE  (row-col=0 already used by row 0's queen)
      col=2: cols={0,2}, diag1={0,-1}, diag2={0,3}, placement=[0,2]
        backtrack(row=2): try col=0,1,2,3 for row 2
          col=0: 0 in cols -> PRUNE
          col=1: 2-1=1 not in diag1{0,-1}; 2+1=3 in diag2{0,3} -> PRUNE
          col=2: 2 in cols -> PRUNE
          col=3: 2-3=-1 in diag1{0,-1} -> PRUNE
          -- all 4 columns pruned, backtrack(row=2) returns with NO solution
        undo col=2 -> cols={0}, diag1={0}, diag2={0}, placement=[0]
      col=3: cols={0,3}, diag1={0,-2}, diag2={0,4}, placement=[0,3]
        backtrack(row=2): try col=0,1,2,3
          col=0: PRUNE (in cols)
          col=1: 2-1=1 not in diag1{0,-2}; 2+1=3 not in diag2{0,4} -> OK
            cols={0,3,1}, diag1={0,-2,1}, diag2={0,4,3}, placement=[0,3,1]
            backtrack(row=3): try col=0,1,2,3
              col=0: PRUNE; col=1: PRUNE; col=2: 3-2=1 in diag1 -> PRUNE
              col=3: PRUNE (in cols)
              -- all pruned, returns with NO solution
            undo col=1
          col=2: 2-2=0 in diag1{0,-2} -> PRUNE
          col=3: PRUNE (in cols)
          -- backtrack(row=2) returns with NO solution
        undo col=3
    -- row=1 loop exhausted (col=0,1,2,3 all tried) -> backtrack(row=1) returns NO solution
  undo col=0 (row=0)

  col=1: cols={1}, diag1={-1}, diag2={1}, placement=[1]
    backtrack(row=1): ... (symmetric exploration) ...
      Eventually finds: row1->col=3, row2->col=0, row3->col=2
      placement = [1, 3, 0, 2]  -> ONE SOLUTION FOUND
      board = [".Q..", "...Q", "Q...", "..Q."]

  col=2: (mirror of col=1 by symmetry)
      placement = [2, 0, 3, 1] -> SECOND SOLUTION FOUND
      board = ["..Q.", "Q...", "...Q", ".Q.."]

  col=3: (mirror of col=0 -- exhaustively pruned, NO solution, by symmetry)

Final result: 2 solutions for n=4.
```

The key efficiency win is in the `if col in cols or ... continue` line —
**pruning happens BEFORE recursing**, not after building a complete (invalid)
board. This is what keeps N-Queens far below the naive `O(n^n)` (try every
column for every row with no checks).

---

## 5. Complexity

| Template | Time | Space | Notes |
|---|---|---|---|
| Subsets | O(2^n · n) | O(n) recursion depth + O(2^n · n) output | Each of `2^n` subsets costs O(n) to copy |
| Permutations | O(n! · n) | O(n) recursion depth + O(n! · n) output | Each of `n!` permutations costs O(n) to copy |
| Combination Sum | O(2^target) worst case | O(target) recursion depth | Bounded by `target / min(candidates)` in practice |
| N-Queens | O(n!) worst case, much better with pruning | O(n) for `cols`/`diag1`/`diag2`/`placement` | Pruning eliminates huge subtrees early — empirically far below `n!` |

The `path[:]` (or `list(path)`) copy when recording a result is **essential**
— without it, every entry in `result` would be a reference to the *same*
mutating `path` list, and by the time backtracking finishes, all entries
would show the final (empty) state. This is a milder cousin of the §8 bug.

### Decoding the branching-factor formula

```
nodes(d) = b^d
```

**What it means.** "Count how many choices you face at each step
(`b`), count how many steps deep you go (`d`), and the search tree has about
`b^d` nodes — every extra level of depth multiplies the whole cost by `b`."

That framing matters because it tells you which knob to turn. Shaving the
*depth* by one divides the work by `b`; shaving the *branching factor* by one
changes the base of the exponent, which is far more powerful still. Pruning
attacks `b`, which is why it wins so decisively.

| Symbol | What it is |
|---|---|
| `b` | Branching factor — choices available at one node |
| `d` | Depth — how many decisions deep the recursion goes |
| `O(b^d)` | Nodes in the search tree; the cost of exploring everything |
| `O(2^n)` | The subsets case: `b = 2` (take or skip) at each of `n` items |
| `O(n!)` | The permutations case: `b` shrinks `n, n-1, n-2, ...` as items are used |
| `n` | Input size — items to choose from, or board width |

**Walk one example.** Subsets of `[1, 2, 3]`. At every level the choice is
binary — include this element or skip it — so `b = 2` and `d = n = 3`:

```
  depth 0                     [ ]                       1 node   = 2^0
                          /         \
  depth 1            [1]             [ ]                2 nodes  = 2^1
                    /    \          /    \
  depth 2      [1,2]     [1]     [2]      [ ]           4 nodes  = 2^2
               /   \     /  \    /   \    /   \
  depth 3  [1,2,3][1,2][1,3][1][2,3][2][3]  [ ]         8 nodes  = 2^3

  leaves at depth n = 2^3 = 8 subsets, which is the answer set
  total nodes = 1 + 2 + 4 + 8 = 15 = 2^(n+1) - 1
```

Template 1 has no exclude edges: it visits 8 nodes here, one for each subset.

The leaf count `2^n` is not an inefficiency — it is the size of the *output*.
No algorithm can enumerate 8 subsets in fewer than 8 steps. The `* n` in the
`O(2^n * n)` row above is the cost of copying each subset out.

### What pruning actually buys you

**Put simply.** "A pruned branch is not one node skipped — it
is that node *and its entire subtree beneath it*, so cutting near the root
deletes exponentially more work than cutting near the leaves."

N-Queens on an 8x8 board is the sharpest demonstration. Without constraint
checks, you would place a queen in any of 8 columns on each of 8 rows; with the
column and diagonal sets from Template 4, most placements are rejected the
moment they are attempted:

| Approach | Nodes explored (n = 8) | Notes |
|---|---|---|
| No pruning (`b = 8`, `d = 8`) | 19,173,960 | Full 8-ary tree: `8^1 + 8^2 + ... + 8^8` |
| Column constraint only (`n!`) | 40,320 leaves | Each column used once — permutations of 8 |
| Column + both diagonals (pruned) | 2,056 | What Template 4 actually visits |

```
  full tree      19,173,960 nodes  ############################## (100%)
  pruned search       2,056 nodes  |                             (0.0107%)

  reduction: 19,173,960 / 2,056 = 9,326x less work
  both find the same 92 solutions
```

**Why this complexity, and what breaks without pruning.** The `O(n!)` figure in
the table above is a worst-case *bound*, not a prediction — it assumes you
discover a conflict only after placing all `n` queens. Checking `cols`,
`diag1`, and `diag2` before recursing moves that discovery to the earliest
possible row, and every row you catch it earlier removes a subtree of size
`b^(remaining depth)`. Rejecting one bad placement at row 2 deletes the entire
subtree beneath it — rows 3 through 7, roughly `8^5 = 32,768` leaf boards (about
37,000 nodes) that would otherwise have been generated and thrown away. This is why N-Queens runs instantly at `n = 8` despite an `O(n!)` label:
the label describes the tree you *could* walk, and pruning is what stops you
from walking it.

---

## 6. Variations & Sub-patterns

**Subsets II / Permutations II (with duplicates)**
([LC 90](https://leetcode.com/problems/subsets-ii/),
[LC 47](https://leetcode.com/problems/permutations-ii/)): sort the input
first, then **skip duplicate choices at the same recursion level** — `if i >
start and nums[i] == nums[i-1]: continue` (Subsets II) or the analogous check
using the `used` array (Permutations II). This prevents generating the same
subset/permutation multiple times via different "paths" to the same multiset.

**Combination Sum vs. Combination Sum II**: Combination Sum (Template 3)
allows reusing the same element — recurse with `backtrack(i, ...)` (the
*same* index can be chosen again). Combination Sum II
([LC 40](https://leetcode.com/problems/combination-sum-ii/)) — each element
used at most once *and* the input may contain duplicates — recurse with
`backtrack(i + 1, ...)` *and* skip same-level duplicates as in Subsets II.

**Constraint propagation** (N-Queens' `cols`/`diag1`/`diag2` sets, Sudoku's
row/column/box sets): instead of checking the *entire* board for validity at
each step (`O(n^2)` per check), maintain `O(1)`-checkable sets that are
updated incrementally as choices are made and undone. This turns "is this
placement valid?" from an `O(n)` or `O(n^2)` scan into an `O(1)` set lookup.

**Substring-based backtracking** (Palindrome Partitioning,
[LC 131](https://leetcode.com/problems/palindrome-partitioning/)): the
"choices" at each step are *substring lengths* rather than discrete elements
— `for end in range(start, len(s)): if is_palindrome(s[start:end+1]):
path.append(s[start:end+1]); backtrack(end+1); path.pop()`.

**Grid-based backtracking** (Word Search,
[LC 79](https://leetcode.com/problems/word-search/)): "choices" are grid
directions; "undo" is restoring the cell's character after marking it
visited — see [`graph_traversal.md`](graph_traversal.md)'s BROKEN->FIX, which
covers the *same* mark/unmark discipline in a DFS-without-enumeration
context.

<!-- clip dead-end-gives-the-cell-back -->

---

## 7. Problem Bank

| Problem | Difficulty | Variation | Recognition cue/twist |
|---|---|---|---|
| [Subsets (LC 78)](https://leetcode.com/problems/subsets/) | Medium | Include/exclude | The foundational template |
| [Subsets II (LC 90)](https://leetcode.com/problems/subsets-ii/) | Medium | Duplicates | Sort + skip same-level duplicates |
| [Permutations (LC 46)](https://leetcode.com/problems/permutations/) | Medium | `used[]` array | Order matters, all elements used |
| [Permutations II (LC 47)](https://leetcode.com/problems/permutations-ii/) | Medium | Duplicates | Sort + skip same-level duplicates with `used[]` |
| [Combination Sum (LC 39)](https://leetcode.com/problems/combination-sum/) | Medium | Reuse allowed | Recurse with `i`, not `i+1` |
| [Combination Sum II (LC 40)](https://leetcode.com/problems/combination-sum-ii/) | Medium | No reuse + duplicates | Recurse with `i+1` AND skip duplicates |
| [Letter Combinations of a Phone Number (LC 17)](https://leetcode.com/problems/letter-combinations-of-a-phone-number/) | Medium | Cartesian product | Each digit contributes 3-4 choices |
| [Palindrome Partitioning (LC 131)](https://leetcode.com/problems/palindrome-partitioning/) | Medium | Substring choices | Choice = substring length, not element |
| [Combinations (LC 77)](https://leetcode.com/problems/combinations/) | Medium | Choose k of n | Start-index template; prune when remaining < needed |
| [Combination Sum III (LC 216)](https://leetcode.com/problems/combination-sum-iii/) | Medium | Fixed count k + target sum | Both a count and a sum constraint to prune on |
| [Generate Parentheses (LC 22)](https://leetcode.com/problems/generate-parentheses/) | Medium | Counted choices + pruning | Prune when `close > open` or either count exceeds n |
| [Restore IP Addresses (LC 93)](https://leetcode.com/problems/restore-ip-addresses/) | Medium | Segment partitioning | 4 segments, each 0–255, no leading zeros |
| [Word Search (LC 79)](https://leetcode.com/problems/word-search/) | Medium | Grid + mark/unmark | Shares mechanism with `graph_traversal.md` |
| [N-Queens (LC 51)](https://leetcode.com/problems/n-queens/) | Hard | Constraint propagation | The signature problem — `cols`/`diag1`/`diag2` sets |
| [Sudoku Solver (LC 37)](https://leetcode.com/problems/sudoku-solver/) | Hard | 2D constraint propagation | Row/column/3x3-box sets, same idea as N-Queens extended |

---

## 8. Common Mistakes (BROKEN -> FIX)

**Mistake**: forgetting the "un-choose" step (`path.pop()`) after the
recursive call returns. The shared `path` list keeps growing across
*every* branch of the recursion tree, corrupting all subsequent results.

```python
# BROKEN: missing path.pop() -- the "undo" half of backtracking
def subsets_broken(nums):
    result = []
    path = []

    def backtrack(start):
        result.append(path[:])
        for i in range(start, len(nums)):
            path.append(nums[i])     # CHOOSE
            backtrack(i + 1)          # EXPLORE
            # BUG: missing path.pop() -- UN-CHOOSE never happens
    backtrack(0)
    return result
```

**Trace the bug** on `nums = [1, 2]` (expected: `[[], [1], [1,2], [2]]`):

```
backtrack(0): path=[] -> result.append([]) -> result=[[]]
  i=0: path.append(1) -> path=[1]
    backtrack(1): path=[1] -> result.append([1]) -> result=[[],[1]]
      i=1: path.append(2) -> path=[1,2]
        backtrack(2): path=[1,2] -> result.append([1,2]) -> result=[[],[1],[1,2]]
          for i in range(2,2): nothing -- return
        # NO POP -- path stays [1,2]
      # i=1 was last in range(1,2) -- backtrack(1) returns
    # NO POP -- path stays [1,2]  (should be [] again here!)
  i=1: path.append(2) -> path=[1,2,2]   <-- CORRUPTED: should be [2], is [1,2,2]
    backtrack(2): path=[1,2,2] -> result.append([1,2,2]) -> result=[[],[1],[1,2],[1,2,2]]
      for i in range(2,2): nothing -- return
    # NO POP -- path stays [1,2,2]

Final (WRONG): result = [[], [1], [1,2], [1,2,2]]
Expected:                [[], [1], [1,2], [2]]
```

Without the pop, `path` never returns to a prior state — by the time the
outer loop reaches `i=1`, `path` is still `[1, 2]` from the *previous*
branch, so appending `2` produces `[1, 2, 2]` instead of the intended `[2]`.
The subset `[2]` is never generated, and a spurious `[1,2,2]` appears
instead.

**Fix**: add `path.pop()` immediately after the recursive call — this is the
"backtrack" in backtracking.

```python
# FIXED: path.pop() restores state for the next iteration of the loop
def subsets_fixed(nums):
    result = []
    path = []

    def backtrack(start):
        result.append(path[:])
        for i in range(start, len(nums)):
            path.append(nums[i])     # CHOOSE
            backtrack(i + 1)          # EXPLORE
            path.pop()                 # UN-CHOOSE -- FIX
    backtrack(0)
    return result
```

**Re-trace with the fix** on `nums = [1, 2]`:

```
backtrack(0): path=[] -> result=[[]]
  i=0: path.append(1) -> path=[1]
    backtrack(1): path=[1] -> result=[[],[1]]
      i=1: path.append(2) -> path=[1,2]
        backtrack(2): path=[1,2] -> result=[[],[1],[1,2]]
        (no i in range(2,2))
      path.pop() -> path=[1]                    <- FIX restores [1]
    backtrack(1) returns
  path.pop() -> path=[]                          <- FIX restores []
  i=1: path.append(2) -> path=[2]
    backtrack(2): path=[2] -> result=[[],[1],[1,2],[2]]
    (no i in range(2,2))
  path.pop() -> path=[]

Final (CORRECT): result = [[], [1], [1,2], [2]]   -- exactly 2^2 = 4 subsets
```

---

## 9. Related Patterns & When to Switch

- **[`recursion_and_problem_solving_patterns`](../recursion_and_problem_solving_patterns/recursion_and_problem_solving_patterns.md)** —
  backtracking is recursion with an explicit "undo" discipline; if you're
  comfortable with plain recursive DFS but unsure why results get corrupted,
  the missing piece is almost always the undo step (§8).
- **[`graph_traversal.md`](graph_traversal.md)** — Word Search and similar
  grid problems use the *same* mark/unmark mechanism, but the goal is
  existence (`return True` on first match) rather than enumeration — you can
  often short-circuit instead of exploring the full tree.
- **[`dynamic_programming.md`](dynamic_programming.md)** — if a problem asks
  to **count** or find the **min/max** of something (not list all
  possibilities), and the same `(remaining_target, index)` state recurs
  across different choice sequences, memoize it — turning exponential
  backtracking into polynomial DP.
- **[`bit_manipulation.md`](bit_manipulation.md)** — for `n <= ~20`, subsets
  can be enumerated *iteratively* via bitmasks (`for mask in
  range(2**n)`), avoiding recursion entirely — useful when subset
  *order* doesn't matter and you just need to iterate over all `2^n`
  combinations.

---

## 10. Cross-links

- Concept module: [`recursion_and_problem_solving_patterns/`](../recursion_and_problem_solving_patterns/recursion_and_problem_solving_patterns.md) —
  recursion fundamentals, call-stack visualization, base-case design

---

## 11. Interview Q&A

**Q: What's the precise difference between "backtracking" and "plain recursive
DFS"?**
**Short:** Backtracking mutates shared state and explicitly restores it before the next sibling branch; plain DFS never undoes anything.
Plain DFS explores a tree and returns; backtracking explores a tree **while
mutating shared state** (a path, a board, a set of used elements) and
explicitly **restores that state** before trying the next sibling branch. The
"restore" (undo) step is the defining characteristic — without it, sibling
branches would see corrupted state left over from previously-explored
branches (exactly the bug in §8).

**Q: Why is backtracking exponential, and why is that considered "fine" for
these problems?**
**Short:** The search tree has `O(branching_factor^depth)` leaves — `2^n` or `n!` — which stays fast only because these problems constrain `n` to roughly 12-20.
Each recursive call branches into multiple choices, and the recursion depth
equals the solution length — so the total number of leaves in the search
tree is `O(branching_factor ^ depth)`, which is `2^n` (subsets) or `n!`
(permutations). This is "fine" because problems that call for backtracking
explicitly constrain `n` to be small (typically `<= 12-20`) — `2^20 ~ 10^6`
is fast, but `2^50` would not be. The small constraint *is the signal* that
exponential is the intended complexity class.

**Q: Walk through why `path.pop()` (or `used[i] = False`) is necessary — what
breaks without it?**
**Short:** Without popping, the single shared `path` (or `used` array) keeps whatever state the previous sibling branch left, corrupting every later choice.
The recursive calls share a *single* mutable `path` (or `used` array) by
reference — there's only one list object, repeatedly appended to and read
from at different points in the recursion. Without popping, every "exclude"
or "try the next choice" branch starts from whatever state the *previous*
branch left behind, rather than the state that branch's parent had. See §8
for a full traced example showing exactly how this corrupts results.

**Q: Subsets II — how do you avoid generating the same subset twice when the
input has duplicates, e.g., `nums = [1, 2, 2]`?**
**Short:** Sort first, then skip a choice when `i > start and nums[i] == nums[i-1]`, which blocks only same-level duplicate choices, not duplicates across recursion levels.
Sort `nums` first so duplicates are adjacent. In the `for i in range(start,
len(nums))` loop, add `if i > start and nums[i] == nums[i-1]: continue`. This
specifically skips choosing the *same value* as a sibling choice **at the
same recursion level** (same `start`) — it does NOT prevent using duplicates
at *different* levels (i.e., `[2, 2]` as a subset is still generated, just
only once).

**Q: Permutations: `used[]` array vs. swapping elements in place — what's the
tradeoff?**
**Short:** `used[]` is more intuitive and supports duplicate-skipping directly; in-place swapping drops the extra O(n) arrays but complicates handling duplicates.
The `used[]` array approach (Template 2) is more intuitive and naturally
supports the duplicate-skipping check for Permutations II. The swap-based
approach (`for i in range(k, n): swap(nums, k, i); backtrack(k+1);
swap(nums, k, i)` to undo) avoids the extra `O(n)` `used` array and an `O(n)`
`path` list — the permutation IS `nums` itself at each leaf — but makes
duplicate-handling trickier (requires a `set()` per recursion level to skip
repeated swap values).

**Q: How does N-Queens' constraint propagation (`cols`, `diag1`, `diag2` sets)
make the search dramatically faster than checking the whole board at each
step?**
**Short:** The sets turn an `O(row)` whole-board validity scan into an `O(1)` lookup and let invalid branches be pruned before they're even built, not after.
Without the sets, validating "can I place a queen at `(row, col)`?" requires
scanning all previously-placed queens — `O(row)` per check instead of `O(1)`,
which multiplies the whole search by a factor of `n` (`O(n * n!)` rather than
`O(n!)` over the same tree). With the sets, each check is
`O(1)` (set membership), AND — more importantly — **invalid branches are
pruned immediately** rather than being fully built and then rejected. The
`row - col` and `row + col` invariants are the standard trick for identifying
"\" and "/" diagonals in O(1).

**Q: When should you reach for DP instead of backtracking — what's the concrete
signal?**
**Short:** Switch to DP when the problem asks to count or find an optimal value (not enumerate) and the same subproblem recurs across different choice orderings.
If the problem asks to **count** or find an **optimal value** (not enumerate
all solutions), AND the recursive calls are made with the *same arguments*
multiple times via different choice orderings (overlapping subproblems) —
e.g., Combination Sum's "count the number of ways to reach `target`" would
recompute `backtrack(start=1, remaining=5)` for every set of earlier choices
that leads there. Memoizing on `(start, remaining)` turns
exponential backtracking into `O(target * len(candidates))` states. Keep
`start` in the key: without it, `2+3` and `3+2` count as two ways. If the
problem needs the *actual combinations themselves*, you still need
backtracking (possibly DP-assisted for pruning).

**Q: For Combination Sum, why does the recursive call use `backtrack(i, ...)`
(same index) instead of `backtrack(i + 1, ...)`?**
**Short:** `backtrack(i, ...)` lets `candidates[i]` be chosen again to model unlimited supply, while the `start` bound still stops the same multiset from being generated in a different order.
`backtrack(i, ...)` allows `candidates[i]` to be chosen **again** in the next
recursive level — modeling "unlimited supply" of each candidate (e.g.,
`[2,2,3]` is valid for `Combination Sum` if `2+2+3` sums to target). Combined
with `for i in range(start, ...)` (not re-trying indices `< start`), this
still avoids generating `[2,3,2]` as a *different* combination from
`[2,2,3]` — order within a combination doesn't matter, only the multiset of
values chosen.

**Q: Word Search backtracking vs. graph_traversal's flood fill — both mark and
unmark grid cells. What's actually different?**
**Short:** Both mark and unmark cells the same way; flood fill marks permanently within one component while Word Search restores so a failed path leaves the board intact for other directions.
Mechanically, almost nothing — both mark `board[r][c]` before recursing into
neighbors and restore it after. The difference is **purpose**: flood fill
(graph_traversal) marks cells *permanently* within one connected-component
pass (no restore needed across components) to avoid re-counting. Word Search
restores cells because the *same* cell might need to be available again for
a *different* candidate path — e.g., if the first DFS path from a starting
cell fails to spell the word, a different direction from the same start must
see the original board.

**Q: Why must `result.append(path[:])` use a copy (`path[:]` or `list(path)`)
instead of `result.append(path)`?**
**Short:** `path` is one mutable object, so storing a bare reference means every entry in `result` ends up showing `path`'s final, emptied-out state instead of a snapshot.
`path` is a single mutable list object, repeatedly appended to and popped
from throughout the entire recursion. `result.append(path)` would store a
**reference** to that same object in every position of `result` — by the
time backtracking finishes (and `path` has been popped back to `[]`), every
entry in `result` would appear as `[]`, since they all point to the same
(now-empty) list. `path[:]` creates an independent snapshot at that moment.

**Q: For very small `n` (say `n <= 20`), when would an iterative bitmask
approach beat recursive backtracking for generating subsets?**
**Short:** Once per-call recursion overhead outweighs the benefit — iterating `2^n` bitmasks avoids recursion entirely and is trivially parallelizable for n up to about 20-22.
When you don't need subsets in any particular order and want to avoid Python
recursion overhead (function call costs add up across `2^n` calls). `for
mask in range(2**n): subset = [nums[i] for i in range(n) if mask & (1 <<
i)]` iterates all `2^n` subsets with simple loops and bit tests — often
faster in practice for `n` up to ~20-22, and trivially parallelizable since
each `mask` is independent. See [`bit_manipulation.md`](bit_manipulation.md)
for the bitmask mechanics.
