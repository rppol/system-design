# Sliding Window

## Pattern Snapshot

Maintain a contiguous range `[left, right]` over an array or string, expanding `right` to grow the window and shrinking `left` to restore a violated constraint — avoiding the O(n^2) recomputation of every subarray's aggregate from scratch. **Cue**: "contiguous subarray/substring" + longest/shortest/max/min/count + a constraint that responds *monotonically* to window size. **Typical complexity**: O(n) — each element enters and leaves the window at most once.

---

## 1. Recognition Signals

**Reach for sliding window when you see:**

- "longest/shortest **substring/subarray** that ..." (contains all characters of X, has no repeating characters, sum ≤ k, at most k distinct characters)
- "maximum sum of a subarray of size k" (fixed-size window)
- "minimum window substring containing all characters of T"
- "number of subarrays with sum exactly k" — *only* when values are non-negative (otherwise prefix sum + hashmap, see anti-signals)
- "longest substring with at most/exactly k distinct characters"
- "permutation/anagram of s1 in s2" — fixed-size window of `len(s1)`

**Anti-signals — looks like sliding window but isn't:**

- Array contains **negative numbers** and you need "subarray sum == k" — shrinking the window when sum exceeds k is *not valid* because adding more elements could decrease the sum again (non-monotonic). Use **[Prefix Sum](prefix_sum.md)** + hashmap instead.
- "Find a pair/triplet" with a target relationship on a **sorted** array — that's **[Two Pointers](two_pointers.md)**, which moves pointers based on a *value comparison*, not a *window aggregate*.
- "Sliding window **maximum**" (the max element *within* the window, recomputed as the window slides) — this needs a **monotonic deque**, a sliding-window variant covered in [monotonic_stack.md](monotonic_stack.md) §6.
- The constraint is **not monotonic** in window size — e.g., "exactly k distinct characters" cannot be directly shrunk/grown; instead compute `atMost(k) - atMost(k-1)` (still sliding window, but applied twice — see §6).

The defining test: **as you shrink the window from the left, does the aggregate move predictably (monotonically) toward satisfying the constraint?** If yes → sliding window. If the aggregate can move in either direction unpredictably → prefix sum + hashmap.

Chaining the signals and anti-signals above into one funnel:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["contiguous subarray<br/>or substring problem"]) --> q1{"relationship between<br/>2 specific elements?"}
    q1 -->|"yes, sorted array"| twoPointers("Two Pointers")
    q1 -->|"no, range aggregate"| q2{"values can<br/>be negative?"}
    q2 -->|"yes"| prefixSum("Prefix Sum<br/>+ Hashmap")
    q2 -->|"no"| q3{"need min/max<br/>inside window?"}
    q3 -->|"yes"| monoDeque("Monotonic Deque<br/>window maximum")
    q3 -->|"no"| q4{"constraint is<br/>exactly k?"}
    q4 -->|"yes"| atMostTrick("atMost of k<br/>minus atMost of k-1")
    q4 -->|"no"| slidingWindow(["Sliding Window<br/>this pattern"])

    class start io
    class q1,q2,q3,q4 mathOp
    class twoPointers,prefixSum,monoDeque frozen
    class atMostTrick,slidingWindow train
```

*Pattern-selection router: each "no" branch narrows the funnel — not a pair-relationship problem, values non-negative, no in-window min/max needed, not an "exactly k" constraint — until only direct sliding window remains; each "yes" branch exits to the sibling pattern named in the anti-signals above.*

---

## 2. Mental Model & Intuition

```
Variable-size window — "smallest subarray with sum >= target"

target = 7,  nums = [2, 3, 1, 2, 4, 3]

right=0: window=[2]            sum=2  < 7, expand
right=1: window=[2,3]          sum=5  < 7, expand
right=2: window=[2,3,1]        sum=6  < 7, expand
right=3: window=[2,3,1,2]      sum=8  >= 7 -> record len=4, shrink from left
              [3,1,2]          sum=6  < 7, stop shrinking, expand
right=4: window=[3,1,2,4]      sum=10 >= 7 -> record len=4, shrink
              [1,2,4]          sum=7  >= 7 -> record len=3, shrink
              [2,4]            sum=6  < 7, stop shrinking, expand
right=5: window=[2,4,3]        sum=9  >= 7 -> record len=3, shrink
              [4,3]            sum=7  >= 7 -> record len=2, shrink  <- answer
              [3]              sum=3  < 7, stop

answer = 2  (subarray [4,3])
```

<!-- clip both-edges-only-move-right -->

Each element is added to the window exactly once (when `right` passes it) and removed at most once (when `left` passes it) — that's the **amortized O(n)** argument: total pointer movements across the whole run are bounded by `2n`, even though it *looks* like a nested loop.

```
Fixed-size window — "max sum of subarray of size k"

k=3, nums = [2, 1, 5, 1, 3, 2]

[2,1,5] sum=8 -> max=8
   [1,5,1] sum=8-2+1=7
      [5,1,3] sum=7-1+3=9 -> max=9
         [1,3,2] sum=9-5+2=6

Each step: subtract the element leaving (left), add the element entering (right).
No need to re-sum the whole window.
```

---

## 3. The Template

### Variable-size window template (shrinkable)

```python
def smallest_subarray_with_sum_at_least(nums: list[int], target: int) -> int:
    """Length of smallest subarray with sum >= target; 0 if none exists."""
    left = 0
    window_sum = 0
    best = float('inf')

    for right in range(len(nums)):
        window_sum += nums[right]                 # expand: include nums[right]

        while window_sum >= target:                # constraint satisfied -> try to shrink
            best = min(best, right - left + 1)
            window_sum -= nums[left]
            left += 1

    return best if best != float('inf') else 0
```

### Fixed-size window template

```python
def max_sum_subarray_of_size_k(nums: list[int], k: int) -> int:
    window_sum = sum(nums[:k])
    best = window_sum

    for right in range(k, len(nums)):
        window_sum += nums[right] - nums[right - k]  # slide: add new, remove oldest
        best = max(best, window_sum)

    return best
```

### Frequency-map window template (substring problems)

```python
from collections import Counter

def min_window_length_containing_all(s: str, t: str) -> int:
    if not t or not s:
        return 0

    need = Counter(t)
    missing = len(t)  # total characters still needed (with multiplicity)
    left = 0
    best = float('inf')

    for right, ch in enumerate(s):
        if need[ch] > 0:
            missing -= 1
        need[ch] -= 1

        while missing == 0:                          # window is valid
            best = min(best, right - left + 1)
            need[s[left]] += 1
            if need[s[left]] > 0:
                missing += 1
            left += 1

    return best if best != float('inf') else 0
```

---

## 4. Annotated Walkthrough

**Problem**: [Minimum Window Substring (LC 76)](https://leetcode.com/problems/minimum-window-substring/) — given strings `s` and `t`, find the smallest substring of `s` that contains every character of `t` (with multiplicity).

**Brute force**: try every `(start, end)` pair, check if the substring contains all of `t` — O(n^2 * |t|) or worse. For `s` up to length 10^5, this is ~10^10 — too slow.

**Key insight**: As `right` advances, the window can only gain characters (never lose them) — so "do we have enough of each character?" is **monotonic** in `right`. Once the window is valid, shrinking from the left can only be done while it *remains* valid — also monotonic. This two-way monotonicity is exactly what sliding window needs.

We track:
- `need`: a `Counter` of required characters from `t`, decremented as we encounter them in the window (can go negative — meaning we have *more* than enough of that character)
- `missing`: total count of characters still needed (sum of positive `need` values, tracked incrementally) — when `missing == 0`, the window is valid

**Trace on `s = "ADOBECODEBANC"`, `t = "ABC"`**

```
need = {A:1, B:1, C:1}, missing = 3

right=0 'A': need[A]=0, missing=2           window="A"           (not valid)
right=1 'D': need[D]=-1                     window="AD"
right=2 'O': need[O]=-1                     window="ADO"
right=3 'B': need[B]=0, missing=1           window="ADOB"
right=4 'E': need[E]=-1                     window="ADOBE"
right=5 'C': need[C]=0, missing=0           window="ADOBEC"      VALID!
   record len=6 -> best=6
   drop 'A' (left 0->1): need[A]=1 > 0 -> missing=1, stop        window="DOBEC"

right=6 'O': need[O]=-2                     window="DOBECO"
right=7 'D': need[D]=-2                     window="DOBECOD"
right=8 'E': need[E]=-2                     window="DOBECODE"
right=9 'B': need[B]=-1                     window="DOBECODEB"
right=10 'A': need[A]=0, missing=0          window="DOBECODEBA"  VALID!
   record len=10 -> best stays 6
   drop 'D' (left 1->2): need[D]=-1, still valid                 window="OBECODEBA"
   record len=9;  drop 'O' (left 2->3): need[O]=-1, still valid  window="BECODEBA"
   record len=8;  drop 'B' (left 3->4): need[B]=0,  still valid  window="ECODEBA"
   record len=7;  drop 'E' (left 4->5): need[E]=-1, still valid  window="CODEBA"
   record len=6;  drop 'C' (left 5->6): need[C]=1 > 0 -> stop    window="ODEBA"

right=11 'N': need[N]=-1                    window="ODEBAN"
right=12 'C': need[C]=0, missing=0          window="ODEBANC"     VALID!
   record len=7;  drop 'O' (left 6->7): need[O]=0, still valid   window="DEBANC"
   record len=6;  drop 'D' (left 7->8): need[D]=0, still valid   window="EBANC"
   record len=5;  drop 'E' (left 8->9): need[E]=0, still valid   window="BANC"
   record len=4 -> best=4
   drop 'B' (left 9->10): need[B]=1 > 0 -> missing=1, stop       window="ANC"

-- end of string. best = 4, the window "BANC" recorded on the last shrink burst.
```

<!-- clip spare-letters-fall-off-the-left -->

The answer surfaces only on the **last** of three separate validity episodes (`right=5`, `right=10`, `right=12`), and it depends entirely on the `while missing == 0` loop running to **exhaustion** each time. At `right=10` that means walking `left` from 1 to 6 — past four surplus characters — before the window finally breaks on `C`; a shrink that stopped at the first dropped character would leave `left=2` and never expose `"BANC"` at `right=12`. Note too that dropping a character with a *negative* `need` count (a surplus, like the `D` at index 1) does not invalidate the window: only a drop that pushes `need` back above zero does. Confusing "this character is in the window" with "this character is still needed" is the classic way this template stalls at the first valid window and reports 6 instead of 4.

---

## 5. Complexity

| Aspect | Value | Why |
|---|---|---|
| Time | **O(n + m)** | `n = len(s)`, `m = len(t)`. Building `need` is O(m). The main loop: `right` advances n times total; `left` advances at most n times total across the *entire* run (never resets backward) — so total work is O(n), not O(n^2). |
| Space | **O(\|Σ\|)** | Where Σ is the character set (e.g., 52 for upper/lower English letters, 256 for extended ASCII) — the `Counter` size is bounded by the alphabet, not by `n`. |

The amortized argument is the crux: even though there's a `for` loop with a nested `while` loop, **`left` is monotonically non-decreasing across the entire algorithm** — it never resets to 0. So the total iterations of the `while` loop, summed across all `for` iterations, is at most `n`. Total work = O(n) for the outer loop + O(n) for all inner-loop iterations combined = O(n).

### Decoding the complexity claim

**What this actually says.** "Oh of n plus m means: walk across `s` once with each of two pointers, and read `t` once — the work grows in a straight line with the input, never as a square of it."

That framing matters because the code *looks* quadratic. The quantity that decides the complexity is not "how many loops are nested" but **how many pointer moves happen in total**, and here that total is capped before the outer loop even starts.

| Symbol | What it is |
|---|---|
| `O(...)` | An upper bound on how fast the work grows as the input grows |
| `n` | The input size — here `len(s)`, the string being scanned |
| `m` | `len(t)`, the pattern whose characters the window must cover |
| `O(n + m)` | Work proportional to `n` plus `m` — two independent linear passes, added |
| `O(n^2)` | Work proportional to `n` times `n` — what a restarting inner loop would cost |
| `\|Σ\|` | How many distinct characters the alphabet has (52, or 256 for ASCII) |

**Walk one example.** `s = "AABC"`, `t = "AC"`, so `n = 4`. Watch `left` and `right` — neither ever moves backward:

```
  s   =  A  A  B  C            t = "AC"        n = 4
  idx    0  1  2  3

  step  right  char  missing  window  left  action
  ----  -----  ----  -------  ------  ----  --------------------------------
    1     0     A       1     [0,0]     0   expand: A found
    2     1     A       1     [0,1]     0   expand: surplus A, still missing C
    3     2     B       1     [0,2]     0   expand: B is not needed
    4     3     C       0     [0,3]     0   window valid -> try to shrink
    5     3     -       0     [1,3]     1   drop the surplus A, still valid
    6     3     -       1     [2,3]     2   drop the A at idx 1: broken -> stop

  answer = s[1..3] = "ABC"
  right advanced 4 times ; left advanced 2 times ; 6 pointer moves in total
  the ceiling is 2n = 8, and 6 <= 8
```

**Why this is O(n) and not O(n^2).** A nested loop is only quadratic if the inner loop *restarts* for every outer step. It does not here: `left` is declared once, outside the `for`, and only ever increments. So the inner `while`'s iterations are not "up to `n` per outer step" but "`n` across the whole run, shared between all outer steps." Said as a budget: every element enters the window exactly once and leaves at most once, so **at most 2n pointer moves total**. At LC 76's limit of `n = 100,000` that is 200,000 moves; a genuinely quadratic scan would be `100,000^2 = 10^10` — 50,000 times more work.

---

## 6. Variations & Sub-patterns

- **Fixed-size window** — window size `k` is given; slide by adding `nums[right]` and removing `nums[right-k]` simultaneously, no inner while loop ([Maximum Average Subarray I (LC 643)](https://leetcode.com/problems/maximum-average-subarray-i/))
- **Variable-size, shrink-while-valid** — the base template above; used for "smallest subarray with sum ≥ target", "minimum window substring"
- **Variable-size, shrink-while-invalid** — the inverse: expand, and shrink only when the constraint is *violated* (e.g., "longest subarray with sum ≤ k", or "longest substring without repeating characters" — shrink while there's a duplicate)
- **`atMost(k) - atMost(k-1)` trick** — for "exactly k" constraints that aren't directly shrinkable: `exactly(k) = atMost(k) - atMost(k-1)`, where `atMost` is a standard shrinkable sliding window ([Subarrays with K Different Integers (LC 992)](https://leetcode.com/problems/subarrays-with-k-different-integers/))
- **Frequency-map window** — for anagram/permutation matching, compare two `Counter`s (or fixed-size arrays of 26) instead of a single sum ([Find All Anagrams in a String (LC 438)](https://leetcode.com/problems/find-all-anagrams-in-a-string/))
- **Monotonic deque window** — when you need the *min/max within the window* at every step rather than a sum/count — see [monotonic_stack.md](monotonic_stack.md) §6 for "Sliding Window Maximum"
- **Two-window / multiple windows** — some problems (e.g., "Minimum Operations to Reduce X to Zero" LC 1658) invert the problem into "find the *longest* subarray to *remove*" — same template, different framing

The two shrink strategies place `record best` at a different point in the loop, which is the classic source of off-by-one bugs:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph MIN["Minimize — shrink while valid"]
        direction LR
        add1(["expand:<br/>add right"]) --> check1{"valid?"}
        check1 -->|"yes"| rec1("record best")
        rec1 --> shrink1("shrink:<br/>remove left")
        shrink1 -.->|"repeat while valid"| check1
    end

    subgraph MAX["Maximize — shrink while invalid"]
        direction LR
        add2(["expand:<br/>add right"]) --> check2{"invalid?"}
        check2 -->|"yes"| shrink2("shrink:<br/>remove left")
        shrink2 -.->|"repeat until valid"| check2
        check2 -->|"no"| rec2("record best")
    end

    class add1,add2 req
    class check1,check2 mathOp
    class rec1,rec2 train
    class shrink1,shrink2 mathOp
```

*Minimizing (e.g., "smallest subarray with sum ≥ target") records best on every shrink step while the window stays valid. Maximizing (e.g., "longest substring without repeating characters") records best only after an expand leaves the window valid — shrinking there is repair work to restore validity, not a place to record.*

---

## 7. Problem Bank

| Problem | Difficulty | Variation | Recognition cue / twist |
|---|---|---|---|
| [Maximum Average Subarray I (LC 643)](https://leetcode.com/problems/maximum-average-subarray-i/) | Easy | Fixed-size window | k given explicitly |
| [Longest Substring Without Repeating Characters (LC 3)](https://leetcode.com/problems/longest-substring-without-repeating-characters/) | Medium | Variable, shrink-while-invalid | Track last-seen index per character |
| [Permutation in String (LC 567)](https://leetcode.com/problems/permutation-in-string/) | Medium | Frequency-map, fixed-size | Compare two 26-length frequency arrays |
| [Find All Anagrams in a String (LC 438)](https://leetcode.com/problems/find-all-anagrams-in-a-string/) | Medium | Frequency-map, fixed-size | Same as above, collect all start indices |
| [Minimum Size Subarray Sum (LC 209)](https://leetcode.com/problems/minimum-size-subarray-sum/) | Medium | Variable, shrink-while-valid | Sum-based, non-negative values |
| [Subarray Product Less Than K (LC 713)](https://leetcode.com/problems/subarray-product-less-than-k/) | Medium | Variable, shrink-while-invalid, COUNT | Shrink while `product >= k`; add `right - left + 1` per valid window |
| [Minimum Window Substring (LC 76)](https://leetcode.com/problems/minimum-window-substring/) | Hard | Variable, shrink-while-valid, freq-map | Multi-character requirement with counts |
| [Longest Repeating Character Replacement (LC 424)](https://leetcode.com/problems/longest-repeating-character-replacement/) | Medium | Variable, "at most k replacements" | Window valid if `windowLen - maxFreq <= k` |
| [Fruit Into Baskets (LC 904)](https://leetcode.com/problems/fruit-into-baskets/) | Medium | Variable, "at most 2 distinct" | Equivalent to "longest subarray with at most 2 distinct values" |
| [Subarrays with K Different Integers (LC 992)](https://leetcode.com/problems/subarrays-with-k-different-integers/) | Hard | atMost(k) - atMost(k-1) | "Exactly k" framed via two "at most" calls |
| [Sliding Window Maximum (LC 239)](https://leetcode.com/problems/sliding-window-maximum/) | Hard | Monotonic deque | Need running max, not sum/count |
| [Max Consecutive Ones III (LC 1004)](https://leetcode.com/problems/max-consecutive-ones-iii/) | Medium | Variable, "at most k zeros flipped" | Same shape as Longest Repeating Char Replacement |
| [Maximum Number of Vowels in a Substring of Given Length (LC 1456)](https://leetcode.com/problems/maximum-number-of-vowels-in-a-substring-of-given-length/) | Medium | Fixed-size window, count | Slide a length-k window, maintain a vowel count |
| [Longest Substring with At Most K Distinct Characters (LC 340)](https://leetcode.com/problems/longest-substring-with-at-most-k-distinct-characters/) | Medium | Variable, "at most k distinct" | Shrink while the distinct-count map exceeds k |
| [Minimum Operations to Reduce X to Zero (LC 1658)](https://leetcode.com/problems/minimum-operations-to-reduce-x-to-zero/) | Medium | Inverted / two-window framing | Find the longest middle subarray summing to `total - x` |

---

## 8. Common Mistakes (BROKEN -> FIX)

**Mistake: using sliding window for "subarray sum equals k" when the array contains negative numbers.**

```python
# BROKEN — assumes shrinking the window always decreases the sum monotonically.
# Fails when nums contains negative numbers: a valid subarray can sit inside
# a window whose running sum already exceeded k, so the shrink discards the
# very prefix that made it valid — the algorithm silently undercounts.
def subarray_sum_equals_k_broken(nums: list[int], k: int) -> int:
    left = 0
    window_sum = 0
    count = 0
    for right in range(len(nums)):
        window_sum += nums[right]
        while window_sum > k and left <= right:   # BUG: "> k" is not a safe shrink condition
            window_sum -= nums[left]
            left += 1
        if window_sum == k:
            count += 1
    return count
```

```python
# FIXED — use prefix sum + hashmap. prefix[right] - prefix[left] == k
# is checked via seen[prefix[right] - k], which works regardless of sign.
from collections import defaultdict

def subarray_sum_equals_k_fixed(nums: list[int], k: int) -> int:
    seen = defaultdict(int)
    seen[0] = 1          # empty prefix
    prefix = 0
    count = 0
    for num in nums:
        prefix += num
        count += seen[prefix - k]
        seen[prefix] += 1
    return count
```

**Trigger**: `nums = [3, -2, 1]`, `k = 1`. Two subarrays sum to 1 — `[3,-2]` and `[1]` — so the correct answer is `2`; the broken version returns `0`. Walk it: at `right=0` the sum is 3, which exceeds `k=1`, so the shrink fires and throws away the `3` (`left=1`, sum 0) — discarding the very element that the valid subarray `[3,-2]` needed. From then on the running sum is `-2`, then `-1`, and `window_sum == k` never holds again. The shrink was not *wrong* about the sum being too big; it was wrong to assume a too-big sum can only be repaired from the left, which is exactly the monotonicity that a negative element destroys. The prefix-sum version returns `2` regardless of sign — see [prefix_sum.md](prefix_sum.md).

---

## 9. Related Patterns & When to Switch

- **[Prefix Sum](prefix_sum.md)** — switch when the array can contain negative numbers and you need subarray-sum-based queries; prefix sum + hashmap handles non-monotonic sums in O(n).
- **[Two Pointers](two_pointers.md)** — switch when the problem is about a *relationship between two specific elements* (pair sum, palindrome) rather than an *aggregate over a range*. Sliding window's `left`/`right` both move forward; two pointers often move toward each other.
- **[Monotonic Stack](monotonic_stack.md)** — switch when you need the min/max *within* the window at every position (sliding window maximum) — maintained via a monotonic deque, not a running sum.
- **[Hashing Patterns](hashing_patterns.md)** — the frequency-map variant of sliding window *is* a hashing pattern composition; if the "window" constraint disappears entirely (no contiguity requirement), you're back to plain hashing.

---

## 10. Cross-links

- Concept module: [arrays_strings_and_hashing](../arrays_strings_and_hashing/arrays_strings_and_hashing.md) — string/array fundamentals, `Counter`, frequency arrays
- [complexity_analysis_and_big_o](../complexity_analysis_and_big_o/complexity_analysis_and_big_o.md) — amortized analysis (why the nested while loop is still O(n))
- Applied: [`../../hld/rate_limiting/rate_limiting.md`](../../hld/rate_limiting/rate_limiting.md) — the *sliding window counter* and *sliding window log* rate-limiting algorithms are this exact pattern applied to time-based windows in production systems
- Worked example: [case_studies/](../case_studies/case_studies.md) — see the interval/streaming case studies for sliding window applied to system-design-flavored problems
- Master index: [dsa_patterns/dsa_patterns.md](dsa_patterns.md)

---

## 11. Interview Q&A

**Q: Why is the nested `while` loop inside a `for` loop still O(n) overall, not O(n^2)?**
**Short:** `left` only ever increases across the run, so the while loop's total iterations over all outer steps are bounded by n.
Because `left` only ever increases — it is never reset to a smaller value. Across the *entire* run of the algorithm, `left` moves from 0 to at most `n`, so the `while` loop body executes at most `n` times *in total* (summed across all iterations of the outer `for` loop), not `n` times *per* outer iteration. This is amortized analysis: the total cost is O(n) + O(n) = O(n), even though the code structurally looks like it could be O(n^2).

**Q: How do you decide whether to shrink "while valid" or "while invalid"?**
**Short:** Shrink while valid to find the minimum window; expand first and shrink only while invalid to find the maximum window.
It depends on what you're optimizing. For "smallest subarray satisfying X" (e.g., sum ≥ target), you expand until valid, then shrink *while it remains valid* to find the minimum — record the length right before it becomes invalid. For "longest subarray satisfying X" (e.g., no repeating characters), you expand, and shrink *only when it becomes invalid* (i.e., while NOT valid) — record the length while it's valid, after each expansion.

**Q: What's the `atMost(k) - atMost(k-1)` trick and when do you need it?**
**Short:** Write a shrinkable `atMost(k)` helper and compute `exactly(k) = atMost(k) - atMost(k-1)`, since "exactly k" jumps non-monotonically.
Some constraints (like "exactly k distinct elements") aren't directly shrinkable — adding one element can jump from "fewer than k distinct" to "more than k distinct" with no valid intermediate state to anchor a shrink on. Instead, write a helper `atMost(k)` that counts subarrays with *at most* `k` distinct elements (this *is* shrinkable — straightforward sliding window). Then `exactly(k) = atMost(k) - atMost(k-1)`, since every subarray counted in `atMost(k-1)` is also counted in `atMost(k)`.

**Q: Why does "Longest Repeating Character Replacement" use `windowLen - maxFreq <= k` as the validity check?**
**Short:** Keeping the most frequent character and replacing the rest costs `windowLen - maxFreq` replacements, so the window is valid when that's `<= k`.
The window is valid if you can convert it to all-the-same-character using at most `k` replacements. The cheapest strategy is to keep the most frequent character (`maxFreq` occurrences) and replace everything else — that costs `windowLen - maxFreq` replacements. If that's `<= k`, the window is achievable. Note `maxFreq` is allowed to be "stale" (computed from a larger window that's since shrunk) — a stale (too-large) `maxFreq` makes the check *looser*, so a window that is not valid can pass. The answer is still right: `maxFreq` goes stale only after the window had the full valid length `maxFreq + k`, and it can get longer than that only when a letter reaches a new highest count.

**Q: Can sliding window be used on a 2D grid?**
**Short:** Not directly — reduce one dimension via prefix sums (e.g., column sums for a row band), then slide a 1D window across the other dimension.
Directly, no — sliding window relies on the 1D notion of "contiguous range" with a single `left`/`right` pair. For 2D problems (e.g., "max sum of a k×k submatrix"), you typically apply sliding window along one dimension after reducing the other dimension via prefix sums (compute column-sums for a band of rows, then slide a 1D window across columns).

**Q: What's the difference between a fixed-size and variable-size window in terms of code structure?**
**Short:** Fixed-size windows move `left` and `right` in lockstep with no inner loop; variable-size windows advance `left` in a while loop driven by the window's aggregate.
Fixed-size: a single `for` loop where `right` and `left = right - k + 1` move in lockstep — no inner loop needed, just "add `nums[right]`, remove `nums[right-k]`" each iteration. Variable-size: `right` is the outer loop variable, and `left` advances inside an inner `while` loop whose condition depends on the current window's aggregate — `left` and `right` are *not* synchronized by a fixed offset.

**Q: How do you initialize the frequency map for "Permutation in String" and what do you compare?**
**Short:** Build a frequency counter for the pattern, slide a same-length window over the text, and compare the two counters for equality at each step.
Build a `Counter` (or 26-length array) for the pattern string `s1`. Slide a fixed-size window of length `len(s1)` over `s2`, maintaining a `Counter` of the current window. At each position, compare the two counters for equality (`==` on `Counter` objects works in Python, or compare the 26-length arrays). A match means the current window is a permutation of `s1`.

**Q: What if the "contiguous subarray" constraint is actually about a circular array?**
**Short:** Either scan `nums + nums` capped at length n, or take `total_sum - min_subarray_sum`, guarding the all-negative edge case.
Two common approaches: (1) concatenate the array with itself (`nums + nums`) and run the sliding window with a window-length cap of `n`, or (2) for sum-based problems, compute `total_sum - min_subarray_sum` (the complement of the minimum non-circular subarray gives the maximum circular subarray), then take the better of that and the plain non-circular maximum. The second half is not optional: when every element is negative, `min_subarray_sum` is the whole array and the complement is the *empty* subarray, giving 0 — so guard with "if `min_subarray_sum == total_sum`, return the non-circular maximum." See [Maximum Sum Circular Subarray (LC 918)](https://leetcode.com/problems/maximum-sum-circular-subarray/).

**Q: Is sliding window always O(n) space, or can it be O(1)?**
**Short:** Space depends on what's tracked — a running sum is O(1), while a frequency map is O(alphabet size), never O(n) for this pattern.
Space depends on what's tracked, not on the pointer mechanism itself. A running sum (fixed/variable window over numeric sums) is O(1) extra space. A frequency map (Counter) is O(|Σ|) — bounded by alphabet size, often treated as O(1) if the alphabet is fixed (e.g., 26 lowercase letters). It is *not* O(n) unless you're storing per-index data structures, which is unusual for this pattern.

**Q: How would you find the *number* of subarrays satisfying a constraint, versus the *longest* one?**
**Short:** For counting, add `right - left + 1` per valid window (every subarray ending there), not just increment by one as for longest-length.
For "longest", you record `max(best, right - left + 1)` once the window is valid (or just before it becomes invalid). For "count", every time the window is valid for a given `right`, *all* subarrays ending at `right` with start `>= left` are valid — so you add `(right - left + 1)` to the count, not just 1. This is a common off-by-one source: counting "1 per valid window" vs "all valid windows ending at this position".

**Q: Why might an interviewer say "the array is non-negative" as a hint?**
**Short:** Non-negativity guarantees the window sum only grows or shrinks monotonically with the window, which is exactly what shrink/expand logic requires.
Non-negativity is what guarantees the sliding window's monotonicity for sum-based constraints: adding an element to the window can only increase (or keep equal) the sum, and removing one can only decrease (or keep equal) it. This guarantee is *required* for the shrink/expand logic to be correct. If you see "non-negative" + "subarray sum", sliding window is very likely the intended pattern; if you see "can be negative" + "subarray sum", expect prefix sum + hashmap instead.
