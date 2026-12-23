# Clips, stills and page faults: cs_fundamentals

Section: `src/main/java/com/rutik/systemdesign/cs_fundamentals/`. Every content page is read in full. A = the page is hard to understand without the clip. B = the clip helps.
"Rests on" is an exact sentence of the page. "Diagram" says what the clip adds to or replaces. A clip has one owner page. Other pages name it with a marker.

## arrays_strings_and_hashing/arrays_strings_and_hashing.md

### Clips

**full-array-doubles** (A)
- Place: "Dynamic Array Growth" in section 5, and 6.1
- Idea: a full array cannot grow in place, so it moves to a new one of twice the size, and the copies get rare enough that the mean stays below one for each append.
- Rests on: "on overflow, allocate a larger block and copy all elements"
- Steps: 1 one place, one item. 2 item 2 comes: full, a new array of 2, copy 1. 3 item 3 comes: full, a new array of 4, copy 2. 4 item 4 goes in, no copy. 5 item 5: a new array of 8, copy 4. 6 items 6, 7 and 8 go in with no copy. 7 a counter: 7 copies for 8 appends. 8 the slow way: grow by one place each time, 1 + 2 + ... + 7 = 28 copies.
- Numbers: 1, 2, 4, 8 and 7 copies from the chart text. 28 is `math`.
- Diagram: adds to the bar chart, which shows the cost but not the move.
- Same idea elsewhere: `complexity_analysis_and_big_o`, `java/collections_internals`, `python/collections_and_data_structures`, `go/` slices, `rust/` Vec. One clip.

**deleted-slot-keeps-the-way** (A)
- Place: "Open Addressing - Linear Probing" in section 5
- Idea: an empty slot ends a search, so a deleted key must leave a mark, or the keys behind it are lost.
- Rests on: "Deletion must write a **tombstone** rather than `None`, because nulling the slot would truncate the probe chain and hide every key that hashed earlier and landed past the deleted one."
- Steps: 1 eight slots, key A goes to slot 3. 2 B also wants 3, so it goes to 4. 3 C also wants 3, so it goes to 5. 4 delete B and empty its slot (wrong way). 5 look for C: slot 3 is A, slot 4 is empty, stop: "not there". But C is in 5. 6 start again: slot 4 gets a mark in place of nothing. 7 look for C: 3, the mark, go on, 5: found. 8 a new key D that wants 3 takes the marked slot after the walk found no D.
- Numbers: capacity 8 from the code. Keys and slot 3 are `example`.
- Diagram: adds to the flowchart of `_probe()`. Keep both.
- Same idea elsewhere: `python/collections_and_data_structures` (dict), `case_studies/design_lru_cache.md`.

**eight-tags-one-look** (A)
- Place: 6.6 SwissTable
- Idea: a row of one-byte tags is compared in one step, so only the few keys with the same tag are read.
- Rests on: "A lookup for `h2 = 0x15` reads one 8-byte word and inspects two keys instead of eight."
- Steps: 1 eight slots with keys, and above them eight tags. 2 the slow way: compare the full key in slot after slot. 3 start again: the hash gives the group and a tag, 15. 4 the tag goes to all eight tags at the same time. 5 two fit: slots 0 and 3. 6 only these two keys are read: 0 is another key, 3 is the right one. 7 another key with tag 15 that is not here: two keys do not fit, and the group has an empty slot, so the search ends.
- Numbers: 0x15, slots {0, 3}, empty {1, 6}, 1 in 128 from the page.
- Diagram: adds to the text block with the eight control bytes.
- Same idea elsewhere: `go/` maps, `rust/` collections.

**all-keys-one-slot** (B)
- Place: 6.2, "hash-flooding denial of service"
- Idea: when each key wants the same slot, each insert walks past all keys before it, and the work grows with the square.
- Rests on: "every insert scans the whole chain, and a single request that looks like ordinary input burns CPU quadratically"
- Steps: 1 a good hash: five keys, five slots, one look each. 2 an attacker sends keys that all want slot 2. 3 key 1: one look. 4 key 2: two looks. 5 keys 3, 4 and 5: 3, 4 and 5 looks, 15 in total. 6 one fix: a secret start value for the hash in each process, so the keys spread again.
- Numbers: five keys are `example`, 1 + 2 + 3 + 4 + 5 = 15 `math`. 1,000 and 1,000,000 from the page can stand in a caption.
- Diagram: none on the page.
- Same idea elsewhere: `backend/` security pages, `java/collections_internals` (tree bins).

`two-sum` and `longest consecutive sequence` are in `dsa_patterns/hashing_patterns.md`, and the minimum window is in `dsa_patterns/sliding_window.md`. See there.

### Stills
- 6.2, after the table with Knuth's formulas: an `xychart-beta` line for probes on a hit and on a miss against load 0.25 to 0.94. The page tells the reader to "read the miss column", and a curve shows the wall.
- 6.3: a staircase of cells. Row n holds the n characters that iteration n writes, the new one in colour: 1 + 2 + 3 + 4 + 5 = 15 cells. Beside it one row of 5 cells for `join`.
- 6.2, resize: the same four keys in 8 slots and in 16 slots, with hash mod 8 and hash mod 16. It shows that a resize must move each key, because the slot depends on the capacity.

### Page faults
- Section 5, text below the bar chart: "Capacity doubles at append 2 ... and again at append 5" and "appends 1, 3, and 4 land inside existing capacity and cost 0 copies". Append 3 also doubles (2 to 4) and copies 2 elements. The chart (0, 1, 2, 0, 4), the sum 7 and the table in 6.1 say so.
- 6.2, "Walk one example": the table has 16 slots and claims 32.5 and 128.5 probes for a miss. A miss in 16 slots can never look at more than 16. Knuth's short formulas hold for a very large table. His exact formula gives about 6.5 at 14 of 16 and 8.5 at 15 of 16. Remedy: say "a very large table" and drop the column m = 16, or use the exact values.
- Section 7: "Rate limiting with sliding window counter" describes one count for each user and minute. That is the fixed window counter. The sliding one also weighs the count of the minute before.

## complexity_analysis_and_big_o/complexity_analysis_and_big_o.md
Uses `full-array-doubles` (from `arrays_strings_and_hashing`) for 4.2 and "Amortized Array Resize", and the built clip `two-pointers` for Pitfall 2. Binary search, merge sort, quicksort and heapify belong to `sorting_and_searching` and `heaps_and_priority_queues`.

### Clips

**open-calls-fill-the-stack** (A)
- Place: 6.4 "Space Complexity: Call Stack"
- Idea: a function that calls itself keeps each caller in memory until the last call returns, so memory grows with no line of code that asks for it.
- Rests on: "How much extra memory is alive at the single worst moment of the run - not how much you allocated in total." (the page has a long dash there, copy it from the page)
- Steps: 1 factorial(5) needs factorial(4), so it waits: one frame. 2 factorial(4) waits for factorial(3): two frames. 3 the same down to factorial(0): six frames, the peak. 4 factorial(0) gives 1 and its frame goes. 5 each frame multiplies and goes: 1, 2, 6, 24, 120. 6 the loop version: one variable changes from 1 to 120, one frame. 7 result: 6 frames against 1, the same answer.
- Numbers: 5, 6 frames ("peak frames = n + 1") from the page. 120 is `math`.
- Diagram: adds to the text table with "frames live".
- Same idea elsewhere: `recursion_and_problem_solving_patterns`, `dsa_patterns/tree_dfs.md`, `python/` and `java/` stack pages. One clip.

### Stills
- 4.3, after "leaves win / tie / combine wins": three small stacks of bars side by side, one bar for each level of the recursion tree. Merge sort: 8, 8, 8, 8. Matrix multiply: 1, 2, 4 and so on times n^2, widest at the bottom. T(n) = 2T(n/2) + n^2: 1, 1/2, 1/4, widest at the top. The page has all numbers but only in text.
- 4.4, quicksort best and worst: two trees for the same n. Balanced: 10 levels of 1,000. Sorted input with the first item as pivot: a stair of 999, 998, 997 and so on. (If the clip in `sorting_and_searching` exists, leave this out.)

### Page faults
- 6.4: "`factorial(5)` above allocates nothing, yet peaks at 5 live stack frames". The table below it counts 6 frames, and its last line says "peak frames = n + 1". 6 is right for this code, because it goes down to `n == 0`.
- Pitfall 4: "Python and Java randomise hash seeds per process". Java does not for `HashMap`: `String.hashCode()` is fixed by the API documentation, and Java 8 removed the seeded hash. Its protection is the tree in a full bin, as `arrays_strings_and_hashing` says.
- Q17: "T(n) = 2T(n-1) + O(1) ... Classic example: naive recursive Fibonacci". Fibonacci calls n-1 and n-2, so it grows with 1.618^n. O(2^n) is a true upper bound only. The example for this recurrence is the Towers of Hanoi.

## linked_lists_stacks_and_queues/linked_lists_stacks_and_queues.md
The pattern pages own four ideas of this page: list reversal (`dsa_patterns/in_place_linked_list_reversal.md`), the cycle with two pointers (`dsa_patterns/fast_and_slow_pointers.md`), the next greater element (`dsa_patterns/monotonic_stack.md`), and LRU (`case_studies/design_lru_cache.md`). Show their clips here too. The array against the linked list in memory belongs to `computer_architecture_and_memory_hierarchy`.

### Clips

**two-stacks-make-a-queue** (A)
- Place: "Queue with Two Stacks" in section 5
- Idea: turning a stack over puts the oldest item on top, and you pay for that turn only when the second stack is empty.
- Rests on: "no element is ever transferred twice, because once it is in `out` it never goes back"
- Steps: 1 put 1, 2, 3 on the first stack: 3 is on top. 2 a queue must give 1 first, but 1 is at the bottom. 3 take 3, put it on the second stack. 4 the same for 2 and 1: now 1 is on top. 5 take 1 out: this one call cost 7 moves. 6 take 2, then 3: one move each. 7 total 12 moves for 3 items, 4 for each item.
- Numbers: 7, 1, 1 and 12, "exactly 4 per element" from the table.
- Diagram: adds to the flowchart. It can replace the text table, because it has all its rows.
- Same idea elsewhere: none found.

**ring-buffer-goes-round** (A)
- Place: Q14 and "Circular buffer (ring buffer)" in section 3
- Idea: two marks run round a fixed array, so a queue never moves an item and never asks for memory.
- Rests on: "A fixed array with `head` and `tail` integer indices that wrap around"
- Steps: 1 five slots, head and tail both at 0: empty. 2 put A, B, C: the tail goes to 3. 3 take A, then B: the head goes to 2, C stays where it is. 4 put D and E: the tail passes the last slot and goes to 0. 5 put F in slot 0: the tail goes to 1. 6 one more step and the tail would touch the head, which means empty. So stop here: full with 4 items in 5 slots.
- Numbers: capacity 5 is `example`. Full and empty tests from the page: `(tail + 1) % capacity == head` and `head == tail`.
- Diagram: none on the page.
- Same idea elsewhere: `java/collections_internals` (ArrayDeque), `lld/` ring buffer designs, `cs_fundamentals/networking_fundamentals`, `go/` channels, `database` redo log (`redo-log-catches-its-tail`). One clip.

**all-move-up-one-place** (B)
- Place: Pitfall 3, `list.pop(0)`
- Idea: taking the first item of an array moves all others one place, and a deque only moves a mark.
- Rests on: "every remaining element physically slides one slot left"
- Steps: 1 five items a to e. 2 take a: b, c, d, e each move one place, 4 moves. 3 take b: 3 moves. 4 take c, d, e: 2, 1, 0. Total 10. 5 start again with a deque: take a, the mark goes to b, nothing moves. 6 five takes, five steps of the mark.
- Numbers: 4, 7, 9, 10, 10 from the table.
- Diagram: adds to the text table.

**second-stack-keeps-the-smallest** (B)
- Place: Q15, min-stack
- Idea: a second stack remembers the smallest value at each height, so a pop brings the old smallest value back at once.
- Rests on: "if the value is <= min-stack's top (or min-stack is empty), also push to min-stack" (copy the sign from the page)
- Steps: 1 push 5: both stacks get 5. 2 push 7: only the main stack, 5 is still the smallest. 3 push 3: both, the smallest is 3. 4 push 3 again: both, because of "or equal". 5 pop 3: both, the smallest is still 3. 6 pop 3: both, now the smallest is 5 again, with no search.
- Numbers: all values are `example`. The page has no example.
- Diagram: none on the page.

**last-opened-closes-first** (B)
- Place: 6.5 "Valid Parentheses"
- Idea: the bracket that opened last must close first, and a stack has exactly this one on top.
- Rests on: "Push open brackets; pop on close bracket and verify match."
- Steps: 1 text `([)]`: push `(`, push `[`. 2 `)` comes, the top is `[`: no match, not valid. A count of each kind would say 1 and 1, all fine. 3 start again with `([])`: push `(`, push `[`. 4 `]` fits the top, pop. 5 `)` fits the top, pop. 6 the stack is empty at the end: valid.
- Numbers: the two texts are `example`.
- Diagram: none on the page.

### Stills
- Section 8, "Delete with reference": three nodes with `prev` and `next` arrows, before and after. The two changed arrows in one colour. In the doubly linked list the node knows its left neighbour, in the singly linked list a walk from the head must find it.

### Page faults
- 4.3, row "Linked list": enqueue "O(1)" and dequeue "O(1) with tail pointer". It is the other way round. The enqueue needs the tail pointer (Pitfall 4 says so), the dequeue at the head does not.
- Section 7, Linux run queue: "a red-black tree keyed by virtual runtime". The kernel sorts it by virtual deadline and keeps the smallest `vruntime` of each subtree. Checked in `kernel/sched/fair.c` (master), comment above `pick_eevdf`: "The tree keeps the entries sorted on deadline, but also functions as a heap based on the vruntime".
- Section 7, browser history: "Implemented literally with two stacks in most browsers". Chromium keeps one list and an index: `entries_` and `last_committed_entry_index_` in `navigation_controller_impl.h`. Two stacks are a good model, not the code.

## trees_and_binary_search_trees/trees_and_binary_search_trees.md
Uses `btree-range-walk` (from `database/indexing_deep_dive`) for "B+Tree Leaf Linked List" and the skip list clip `skip-list-express-lane` (from `database/key_value_stores`) for Q15. Level order belongs to `dsa_patterns/tree_bfs.md`. Diameter and lowest common ancestor belong to `dsa_patterns/tree_dfs.md`.

### Clips

**sorted-input-makes-a-stick** (A)
- Place: 4.2, "What degeneration actually costs", and section 9
- Idea: keys that arrive in order all go to the right, so the tree becomes a list and each search walks past all of it.
- Rests on: "Insert already-sorted keys into a plain BST and every new key is larger than everything before it, so it hangs off the right spine forever."
- Steps: 1 insert 4, 2, 6, 1, 3, 5, 7: a full tree with 3 levels. 2 look for 7: 4, 6, 7, three nodes. 3 start again with the same keys in order: 1. 4 insert 2, it is larger, go right. 5 insert 3 to 7: each one goes below the last one. 6 look for 7: seven nodes. 7 at 1,000,000 keys: 20 nodes against 1,000,000.
- Numbers: 1, 2, 3, 4 and 20 against 1,000,000 from the page. Seven keys are `example`.
- Diagram: adds to the text block "insert 1, insert 2". No diagram now.
- Same idea elsewhere: `java/collections_internals`, `database/indexing_deep_dive`.

**rotation-keeps-the-order** (A)
- Place: 4.3, "Walk one example"
- Idea: a rotation lifts one child and hands over one middle part, so the tree gets one level shorter and the sorted order stays.
- Rests on: "`T3` (the node `25`) sits *between* `y` and `z` in sorted order"
- Steps: 1 the tree with 30 on top: left height 2, right height 0, a difference of 2 is not legal. 2 a line of the keys in order below it: 5, 10, 15, 20, 25, 30, 40. 3 grab 20, the left child. 4 hand 25 from 20 to 30: it is larger than 20 and smaller than 30, so it fits. 5 20 goes up, 30 goes down on its right. 6 both sides now have height 1. 7 the line of keys did not change, and the height went from 3 to 2.
- Numbers: all from the text block.
- Diagram: replaces the "Left-Left case" flowchart only if T1 to T4 stand beside 5, 15, 25 and 40. Else it adds to it.
- Same idea elsewhere: `java/collections_internals` (TreeMap), `lld/` none.

**bent-path-needs-two-turns** (B)
- Place: 4.3, "Left-Right case"
- Idea: when the tall path has a bend, one rotation only moves the bend, so first make the path straight.
- Rests on: "in left-right the tall path bends, so lifting `y` moves the wrong subtree up and the height does not drop"
- Steps: 1 30 on top, 10 left, 20 to the right of 10: a bend. 2 one right turn at 30 (wrong way): 10 on top, 30 right, 20 below: still 2 levels too deep. 3 go back. 4 a left turn at 10: 20 above 10, the path is straight. 5 a right turn at 30: 20 on top, 10 and 30 below. 6 height 1.
- Numbers: 10, 20, 30 are `example`. The page has only letters.
- Diagram: adds to the "Left-Right case" flowchart.

**each-step-drops-half-the-tree** (B)
- Place: "BST Search Path" in section 5 and the trace in 6.1
- Idea: each comparison rules out one whole side of the tree.
- Rests on: "Every comparison discards an entire subtree, and in a balanced tree that subtree is half of what remained"
- Steps: 1 fifteen keys, look for 11. 2 11 is above 8: the left side goes dim, 7 keys left. 3 11 is below 12: the right side goes dim, 3 left. 4 11 is above 10: 1 left. 5 11 found, 4 comparisons. 6 double the keys: one more level, one more comparison.
- Numbers: 8, 12, 10, 11 and 4 from the page. 7, 3, 1 are counts of the picture.
- Diagram: replaces the search path flowchart.
- Same idea elsewhere: binary search in `sorting_and_searching`. Two clips, because the shape differs.

**segment-tree-adds-few-boxes** (A)
- Place: "Segment Tree for Range Sum" in section 5
- Idea: sums of ready blocks answer a range with few additions, and a change repairs only the blocks above it.
- Rests on: "Each node stores the sum over its index range; leaves are single elements."
- Steps: 1 six numbers with their sums above: 36 on top. 2 sum of 1 to 5 the slow way: five numbers. 3 with the tree: take 3, take 5, take the ready block 3-5 = 27: total 35 with three boxes. 4 now number 1 changes from 3 to 10. 5 the change climbs: 0-1 becomes 11, 0-2 becomes 16, 0-5 becomes 43. 6 the other boxes stay: 4 of 11 changed.
- Numbers: the tree values from the diagram. 35, 11, 16, 43 are `math`. The new value 10 is `example`.
- Diagram: adds to the segment tree flowchart. The page's own example 1 to 3 uses only single numbers, so it hides the gain.
- Same idea elsewhere: `graphs_tries_and_advanced_structures`, `dsa_patterns/prefix_sum.md`. One clip.

**two-walks-give-back-the-tree** (B)
- Place: Q17
- Idea: the first list names the root, the second list says what is left and right of it.
- Rests on: "the root divides it into left and right subtrees"
- Steps: 1 root-first list 3 9 20 15 7, sorted-by-place list 9 3 15 20 7. 2 the first name is 3: the root. 3 in the second list 9 stands left of 3, and 15 20 7 right. 4 next name 9: the left child, nothing more on that side. 5 next name 20: root of the right part, 15 left, 7 right. 6 the tree is complete.
- Numbers: `example`, the page has no values.
- Diagram: none on the page.

**limits-come-from-all-ancestors** (B)
- Place: 6.5 and Pitfall 1
- Idea: a node must fit the limits of each node above it, not only of its parent.
- Rests on: "every node inherits a narrowed interval from every ancestor, not just its parent"
- Steps: 1 10 on top, 5 on its left, 15 on the right of 5. 2 the parent check: 5 is below 10, 15 is above 5, "valid". 3 but read it in order: 5, 15, 10, not sorted. 4 start again with limits: 10 may be anything. 5 left of 10: the limit is "below 10", 5 fits. 6 right of 5: above 5 and below 10. 7 15 does not fit: not valid.
- Numbers: 10, 5, 15 from the page.
- Diagram: adds to the drawing in the code comment.
- Same idea elsewhere: `dsa_patterns/tree_dfs.md`.

### Stills
- Q11 and Q14: a tree of 7 keys with the size of each subtree beside its node, and the walk to the 5th smallest: left has 3, so go right with 5 - 3 - 1 = 1.

### Page faults
- 4.2 ("The failure mode has a name") and section 9 ("Why this specific failure is so hard to catch"): the page says that new keys are quick and old keys are slow, "recently-inserted keys sit at the shallow end of the spine while the oldest keys sit `n` hops away". It is the other way round. The first key is the root, and each new key goes to the bottom. The page's own walk says it: "lookup(1,000,000) ... degenerate: 1,000,000 nodes". So queries for new rows are the slow ones, and the p50 and p99 story does not hold.
- Section 7 and Q12 (also its Short line): Linux keeps the tree "keyed by virtual runtime". It is sorted by virtual deadline, with the smallest `vruntime` of each subtree in the node. Same check as in `linked_lists_stacks_and_queues`.
- Q15 and its Short line: "Redis sorted sets use a skip list for exactly this: simpler concurrent implementation". Redis runs commands in one thread, so locks play no part. The author gave other reasons: tunable memory use, good range walks, and simple code (Hacker News item 1171423).
- Q6 and best practice 8: "a sorted array gives O(log n) query but O(n) update". For range sums the structure to compare is a prefix sum array, with O(1) query and O(n) update. A sorted array loses the positions.

## heaps_and_priority_queues/heaps_and_priority_queues.md
Uses the clips of `dsa_patterns/two_heaps.md` (median), `dsa_patterns/top_k_elements.md`, `dsa_patterns/k_way_merge.md` and `dsa_patterns/shortest_path.md` (Dijkstra with old entries).

### Clips

**new-item-climbs-one-branch** (A)
- Place: "Walk one example. Push `0`" in section 5
- Idea: a new item goes to the end of the array and swaps with its parent until the parent is smaller, so it touches only one path.
- Rests on: "each step at least halves the index, and an integer can only be halved `log2 n` times before it hits 0"
- Steps: 1 the tree and its array: 1 3 2 7 5 9 4. 2 0 goes to the first free place, index 7. 3 its parent is index 3 with 7: 0 is smaller, swap in the tree and in the array. 4 parent index 1 with 3: swap. 5 parent index 0 with 1: swap. 6 0 is the root. 3 swaps, and the other branches did not move.
- Numbers: the table of the page, 7, 3, 1, 0 and 3 swaps.
- Diagram: adds to the text table. The array and the tree must move together.
- Same idea elsewhere: `dsa_patterns/top_k_elements.md`, `java/collections_internals` (PriorityQueue).

**last-item-takes-the-top** (A)
- Place: "Sift-Down after removing root" in section 5
- Idea: the last item fills the hole at the top, so the array has no gap, and then it sinks below the smaller child.
- Rests on: "This is exactly why the `pop` in Section 6 moves the *last* element to the root instead of shifting elements down"
- Steps: 1 1 is at the top, take it. 2 a hole. Moving all items up one place would cost n moves. 3 the last item, 4, goes to the top, and the array gets one shorter. 4 4 has the children 3 and 2: swap with the smaller one, 2. 5 why the smaller: with 3 on top, 2 would stand below 3. 6 4 has the child 9: larger, stop. 7 one swap, 2 is the new smallest item.
- Numbers: 4 3 2 7 5 9 and 2 3 4 7 5 9 from the text block.
- Diagram: replaces the text block "Step 0, 1, 2".

**half-the-tree-costs-nothing** (A)
- Place: "Build-Heap O(n)" in section 5
- Idea: work from the bottom up, because half of the items have nothing below them and only one item can fall the whole way.
- Rests on: "Half the nodes are leaves and cost nothing at all; the nodes that can fall a long way are so rare that the whole thing adds up to `n`, not `n log n`."
- Steps: 1 the tree 9 7 8 3 2 5 4, not a heap. 2 the four at the bottom are done, no work. 3 8 has 5 and 4 below: swap with 4. 4 7 has 3 and 2 below: swap with 2. 5 9 now has 2 and 4 below: swap with 2. 6 9 has 3 and 7 below: swap with 3. 7 done with 4 swaps for 7 items. 8 with 15 items: at most 0 + 4 + 4 + 3 = 11.
- Numbers: the array and each swap from the page, 11 from the table. 4 swaps is a count of the steps.
- Diagram: replaces the text block of "Build-Heap O(n)".
- Same idea elsewhere: `complexity_analysis_and_big_o` Q3, `sorting_and_searching` (heapsort).

**same-task-must-wait** (B)
- Place: section 14, tasks with a cooldown
- Idea: always run the task with the most copies left, and keep the ones that must wait in a line beside the heap.
- Rests on: "Always execute the most-frequent remaining task."
- Steps: 1 tasks A A A B B B, the same task needs 2 slots between its copies. 2 slot 1: A, 2 left, A goes to the wait line until slot 4. 3 slot 2: B, it waits until slot 5. 4 slot 3: the heap is empty, the CPU is idle. 5 slot 4: A comes back and runs. 6 slot 5 B, slot 6 idle, slot 7 A, slot 8 B. 7 8 slots for 6 tasks, 2 of them idle.
- Numbers: 8 from "# 8" in the page code. Slots 4 and 5 are `time + n + 1`.
- Diagram: none on the page.
- Same idea elsewhere: `case_studies/interval_and_scheduling_problems.md`, `dsa_patterns/greedy.md`.

### Stills
- Section 4, d-ary heap: 21 items as a binary tree (5 levels) and as a tree with 4 children (3 levels), with one path up in colour in both. The bar chart gives only the heights.

### Page faults
- Section 4 (d-ary), section 8 and Q4: the page counts d - 1 comparisons for each level of a sift-down and says that d = 4 costs 50% more than d = 2. The moved item must also be compared, so it is d for each level. The page's own `_sift_down` does 2 comparisons for each level, not 1. Then d = 4 costs 4 x log2(n)/2, the same 2 x log2(n) as a binary heap (Sedgewick and Wayne, "Algorithms", 2.4, give d log_d N). The page's count holds only for the variant that goes to a leaf first and then up, as `heapq` does.
- Q4: Dijkstra "pushes far more often than it pops". With the lazy version that Q17 and the pattern page use, each pushed entry is popped too. It is true for a heap with decrease-key.
- Pitfall 5, `LazyHeap`: the comment says that `_removed` grows "until the tombstoned entries are popped". `pop()` never takes an item out of `_removed`, so it grows for ever, and an item that is pushed again after `remove` is lost. Remedy: `self._removed.discard(item)` when a marked entry is dropped.
- Section 7: "Every GPS navigation system runs this". Large route services prepare the graph first (contraction hierarchies), as the maps case study in `hld/` says.
- Section 7, order book: "NASDAQ processes millions of orders/second using this pattern". No source, and a plain heap cannot cancel an order in the middle, which most orders need. The fintech pages on order books use price levels.
- Section 7: Linux "ordered by virtual runtime". It is ordered by virtual deadline, see `linked_lists_stacks_and_queues`.
- Q2: "`nlargest` switches internally to `sorted()` when k is close to n". The code does it only when k is n or more (`if n >= size` in `Lib/heapq.py`).

## graphs_tries_and_advanced_structures/graphs_tries_and_advanced_structures.md
Uses `segment-tree-adds-few-boxes` (from `trees_and_binary_search_trees`), the Bloom filter clip of `probabilistic_and_streaming_structures`, and the walks of `dsa_patterns/graph_traversal.md` and `dsa_patterns/topological_sort.md`.

### Clips

**one-search-flattens-the-path** (A)
- Place: "Union-Find Path Compression" in section 5
- Idea: a search walks up a long chain once, and on the way back it points each node straight at the root, so the next search is one step.
- Rests on: "Path compression rewrites every node touched by `find(6)` to point directly at the root"
- Steps: 1 a chain 6, 5, 4, 3, 2, 1, 0. The question: who is the root of 6? 2 the walk goes up: 6 steps. 3 the root is 0. 4 the answer goes back: 6 now points at 0, then 5, 4, 3, 2, 1. 5 the picture is flat. 6 ask for 6 again: 1 step. 7 ask for 4: also 1 step, it got the gain for nothing.
- Numbers: the chain 0 to 6 and "height 6" from the diagram.
- Diagram: replaces the before and after flowchart.
- Same idea elsewhere: `dsa_patterns/union_find.md`. One clip.

**jump-by-the-lowest-bit** (A)
- Place: "Fenwick Tree (BIT)" in section 5
- Idea: each slot holds the sum of a block whose width is the lowest 1 bit of its number, so a sum jumps back over blocks and a change jumps forward to the blocks above it.
- Rests on: "Query walks *backwards* through the blocks that tile `[1, i]`, so it removes bits; update walks *forwards* through the blocks that *contain* `i`, so it adds bits."
- Steps: 1 eight numbers 2 3 1 5 4 5 3 0, and above them the blocks as bars. 2 slot 6 is 0110: the lowest 1 is worth 2, so its block has 2 numbers, 5 and 6: sum 9. 3 sum of 1 to 6: take slot 6 = 9. 4 drop the lowest 1: 6 becomes 4. Take slot 4 = 11. 5 drop it: 0, stop. 9 + 11 = 20, two blocks and no gap. 6 now number 5 grows by 1. Slot 5 changes. 7 add the lowest 1: 6, slot 6 changes. Then 8, slot 8 changes. 8 three writes, all other slots stay.
- Numbers: all from the two text blocks. The eight numbers follow from the blocks by `math`.
- Diagram: adds to the table. No diagram now, only text.
- Same idea elsewhere: `number_systems_and_bit_manipulation` and `dsa_patterns/bit_manipulation.md` (lowest set bit).

**note-waits-until-someone-asks** (A)
- Place: Q15, lazy propagation
- Idea: a change to a whole range stays as a note on one box, and it moves down only when somebody needs the boxes below.
- Rests on: "attach a \"pending\" delta to each covered segment tree node" (copy it from the page)
- Steps: 1 the tree for 2 3 1 5 4. Add 10 to each number of 0 to 2. 2 the slow way: change three numbers and all boxes above them. 3 start again: the box 0-2 covers the range, so 6 becomes 36, and a note "+10 for each below" stays on it. 4 the top becomes 45. The boxes below keep their old sums. 5 now ask for the sum of 0 to 1. The walk comes to box 0-2 and finds the note. 6 the note moves down one level: 0-1 becomes 25 with a note, 2-2 becomes 11. 7 the answer is 25. The numbers 0 and 1 still wait.
- Numbers: the tree of the page. 36, 45, 25, 11 are `math`, 10 is `example`.
- Diagram: none on the page.

**words-share-their-start** (A)
- Place: "Trie for words" in section 5
- Idea: each letter is a step, so words with the same start use the same steps, and a search for a start walks to one node and finds all its words below.
- Rests on: "\"car\" is stored ONCE and shared by car, card, and care" (two lines of the page, copy them)
- Steps: 1 put in cat: three new nodes. 2 put in car: c and a are there, one new node. 3 card and care: one new node each. 4 dog: three new nodes. 5 9 nodes for 17 letters. 6 ask for all words with "car": three steps, c, a, r. 7 all below that node: car, card, care. The other words were never read.
- Numbers: 17, 9 and 3 from the page.
- Diagram: replaces the trie flowchart.
- Same idea elsewhere: `dsa_patterns/trie_patterns.md`, `case_studies/autocomplete_and_string_search.md`, `hld/case_studies/design_autocomplete*`. One clip.

**cheapest-road-that-joins-two-parts** (A)
- Place: section 14, Kruskal
- Idea: take the roads from cheap to expensive, and skip a road when both ends are already joined.
- Rests on: "(0,1,4) SKIP" and "0 and 1 are already connected through 2" (one comment line of the page)
- Steps: 1 five cities, six roads with prices. Each city is a group of its own. 2 the cheapest: 1-2 for 1, take it, one colour for both. 3 0-2 for 2: take it. 4 3-4 for 3: take it, a second group. 5 0-1 for 4: both have the same colour, so it would make a circle. Skip. 6 1-3 for 5: it joins the two groups. 7 4 roads for 5 cities, done. Price 11. The road for 8 was never looked at.
- Numbers: all from the demo.
- Diagram: none on the page.
- Same idea elsewhere: `graph_and_string_algorithms`, `dsa_patterns/union_find.md`, `dsa_patterns/greedy.md`. One clip.

### Stills
- Pitfall 3 and "Why the allocation is `4n`": the slots 0 to 12 for n = 6, used slots in one colour and the holes in grey, with a line at 2n = 12. The page explains the holes only in words.
- Trie variants: the five words as a plain trie (9 nodes) and as a compressed trie (6 nodes: ca, t, r, d, e, dog).
- "Why the two optimisations are both required": the same four joins with and without rank: a chain of 5 against a tree of height 1. (Leave it out if `dsa_patterns/union_find.md` gets it.)

### Page faults
- "Fenwick Tree (BIT)", first text block: "(prefix sums stored)". The array 2 5 1 11 4 9 3 23 holds block sums, not prefix sums. Slot 6 holds 9, and the prefix sum of 6 is 20, as the block below it says.
- Section 7, HyperLogLog: "the exact `m = 16,384` figure computed above". Nothing above computes it. The part moved to `probabilistic_and_streaming_structures`.
- Section 7: Facebook's graph "Stored in distributed form (Tao, FlockDB)". TAO is from Facebook, FlockDB was from Twitter.
- Section 7, CDN: "Akamai and Cloudflare use Bloom filters as a pre-filter before expensive cache lookups". Akamai describes another use: put an object into the disk cache only at the second request, and the filter remembers the first one (Maggs and Sitaraman, "Algorithmic Nuggets in Content Delivery", 2015). So "a false positive wastes one cache check" is not the effect there. It stores one object too early.
- Section 7, "Cuckoo filter, Chrome Safe Browsing": the heading names a cuckoo filter, the text says "historically used Bloom-filter-family structures" and "has also evaluated cuckoo filters" with no source. I found none. Use a product that does use one, for example `CF.ADD` in Redis.

## sorting_and_searching/sorting_and_searching.md
Uses `external-merge-sort` (from `database/query_execution_and_join_algorithms`) for section 14 and Q16. Quickselect belongs to `dsa_patterns/top_k_elements.md`, the search on an answer range to `dsa_patterns/modified_binary_search.md`.

### Clips

**merge-takes-the-smaller-head** (A)
- Place: "Merge Sort, Divide and Merge" in section 5
- Idea: two sorted lists become one with a single walk, because the next number is always one of the two heads.
- Rests on: "Every one of the `n` elements is copied exactly once"
- Steps: 1 5 2 4 6 1 3, cut down to single numbers. A single number is sorted. 2 5 and 2 become 2 5, 6 and 1 become 1 6. 3 4 goes in: 2 4 5. 3 goes in: 1 3 6. 4 the last merge: a mark on 2 and one on 1. Take 1. 5 2 against 3: take 2. 6 4 against 3: take 3, then 4, then 5, then 6. 7 six numbers, six takes in this round, no number was read twice.
- Numbers: all from the diagram.
- Diagram: replaces the divide and merge flowchart. Keep every split and merge label.
- Same idea elsewhere: `database` `merge-join-two-marks`, `greedy_and_divide_and_conquer`, `dsa_patterns/k_way_merge.md`, `java/collections_internals`.

**small-ones-go-left-of-the-wall** (A)
- Place: "Quicksort, Partition Around Pivot" in section 5
- Idea: one walk with one wall puts all small numbers on the left, and then the pivot stands on its final place.
- Rests on: "swap pivot (arr[6]) with arr[i+1=1]"
- Steps: 1 the numbers 1 6 8 10 1 2 3, the pivot is the last one, 3. 2 1 is small: the wall goes one place right. 3 6, 8 and 10 are large: leave them. 4 1 is small: swap it with 6, the wall moves. 5 2 is small: swap it with 8. 6 the pivot swaps with the first number right of the wall. 7 left of 3 all are smaller, right of it all are larger. 3 never moves again. 8 the same for the left and the right part.
- Numbers: the seven numbers of the page with the random pick 3 swapped to the end, so `example`. The page's pivot 1 gives a bad split, which belongs to the next clip.
- Diagram: adds to the text block "Lomuto partition".

**sorted-input-gives-the-worst-cut** (A)
- Place: "Walk one example. Sorted input" in section 5, and Pitfall 2
- Idea: with a sorted list and the last number as pivot, each pass removes one number and nothing is cut in half.
- Rests on: "Nothing is ever halved. Each partition removes exactly one element"
- Steps: 1 1 to 8 in order, pivot 8: all others are smaller, 7 comparisons, only 8 is done. 2 pivot 7: 6 comparisons. 3 down to 2: 5, 4, 3, 2, 1. 4 total 28, a stair of 7 levels. 5 start again with a pivot from the middle: 7 comparisons, then two parts. 6 4 and then 1 more: 3 levels. 7 at one million numbers: 20 million against 500,000 million.
- Numbers: the table, 28 and depth 7. The good case at 8 numbers is `math` for the chosen pivots.
- Diagram: replaces the text table of the degenerate case.
- Same idea elsewhere: `complexity_analysis_and_big_o` 4.4 and Q4.

**count-first-then-place** (A)
- Place: "Counting Sort" in section 5
- Idea: count each key, turn the counts into end places, and each number knows its slot without a comparison.
- Rests on: "It uses the key itself as an array index, so the value tells it the position directly."
- Steps: 1 the input 4 2 2 8 3 3 1 and a row of 9 counters. 2 one walk: the counters read 0 1 2 2 1 0 0 0 1. 3 add from left to right: 0 1 3 5 6 6 6 6 7. Now counter 3 says: the 3s end at place 5. 4 walk the input from the right: 1 goes to place 1. 5 3 goes to place 5, the counter goes to 4. 6 the other 3 goes to place 4: the order of equal numbers stays. 7 the rest follows: 1 2 2 3 3 4 8. No two numbers were compared.
- Numbers: all from the text block.
- Diagram: replaces the text block.

**last-digit-first** (A)
- Place: "Radix Sort (LSD)" in section 6
- Idea: sort by the last digit, then by the next one, and the earlier work survives because equal digits keep their order.
- Rests on: "Radix sort: one stable counting sort per digit"
- Steps: 1 eight numbers 170 45 75 90 802 24 2 66. 2 put them in ten bins by the last digit and collect them: 170 90 802 2 24 45 75 66. 3 now by the middle digit: 802 2 24 45 66 170 75 90. 4 170 and 75 both have a 7: 170 stays first, as it was. 5 now by the first digit: 2 24 45 66 75 90 170 802. 6 sorted in 3 passes, one for each digit.
- Numbers: `example`, the page has no values.
- Diagram: none on the page.

**first-of-many-equal** (B)
- Place: "Binary Search, Left Bound" in section 5
- Idea: a hit is not the end. The search keeps the hit as the right border and looks further left.
- Rests on: "First index where arr[i] >= target" (copy the sign from the page)
- Steps: 1 1 2 2 2 3 4, look for the first 2. 2 the middle is place 3: it is a 2, but maybe not the first. The right border goes to 3. 3 the middle is place 1: also a 2, the border goes to 1. 4 the middle is place 0: 1 is too small, the left border goes to 1. 5 both borders meet at 1: the first 2. 6 three looks. A normal search would have stopped at place 3.
- Numbers: all from the text block.
- Diagram: replaces the text block.
- Same idea elsewhere: `dsa_patterns/modified_binary_search.md`.

**sorted-tail-behind-the-heap** (B)
- Place: heapsort. The best sentence is in `heaps_and_priority_queues`, Q11, so use that page as owner and show it here at "In-place vs auxiliary space".
- Idea: the largest item goes to the end of the array, and the heap gives up one place, so both share one array.
- Rests on: "repeatedly swap the root (maximum) with the last element and sift-down on the reduced heap"
- Steps: 1 a max-heap 9 7 8 3 2 5 4 in an array. 2 swap 9 with the last, 4. The last place is done. 3 4 sinks: 8 goes up. 4 swap 8 with the last of the heap. 5 the sorted part grows from the right, the heap gets smaller. 6 all sorted, no second array.
- Numbers: `example`, the seven numbers of the heap page.
- Diagram: none on either page.

**ready-runs-are-kept** (B)
- Place: section 7 and Q9, TimSort
- Idea: real data has parts that are in order already, so find them, turn the falling ones round, and only merge.
- Rests on: "It scans the input for \"natural runs\" (ascending or descending sequences) and merges them" (copy it from the page)
- Steps: 1 1 3 5 9 8 6 2 4 7. 2 a rising run: 1 3 5 9. 3 a falling run: 8 6 2, turn it round: 2 6 8. 4 a rising run: 4 7. 5 merge the runs. 6 an input that is in order is one run: one walk, no merge.
- Numbers: `example`. Say in a caption that the real minimum run is 32 to 64 items.
- Diagram: none on the page.
- Same idea elsewhere: `python/collections_and_data_structures`, `java/collections_internals`.

The three-way partition (Dutch flag) belongs to `dsa_patterns/two_pointers.md` if that page has it. Else make it here from `quicksort_3way`.

### Stills
- "Stability" in section 3: four rows with department and salary, sorted by salary and then by department, once with a stable sort and once with an unstable one. The two rows that change places are in red.
- Q19: three circles 1.0, NaN and 3.0 with the results of `partial_cmp(...).unwrap_or(Equal)`: equal, equal, and 1.0 below 3.0. No order fits all three.

### Page faults
- Pitfall 4: "recursive merge sort on 10^6-node linked list overflows call stack ... 10^6 frames exhaust memory". The recursion of merge sort is log2(n) deep, about 20 frames for 10^6 nodes. Only a merge step that is itself recursive goes 10^6 deep. Q11 on the same page has it right ("requires O(log n) call stack").
- Section 7: "Consistent hashing (used in DynamoDB, Cassandra, Redis Cluster)". The Redis Cluster specification says: "Redis Cluster does not use consistent hashing", it has 16384 hash slots.
- Section 7: "Finding a row requires 4 comparisons". It is 4 page reads. Inside each page there is a search too, so the comparisons stay near 23.
- Section 11: "`SortedList` ... B-tree-based sorted list". It is a list of lists with a position index. `trees_and_binary_search_trees` says so.
- Section 14, table: "3 passes: 1 read + 1 write (Phase 1) + 1 read (Phase 2)". `kway_merge` also writes the output, so it is 4 passes and about 800 seconds.
- Section 14, code: the buffer counts `len(line)`, the text size, up to 3 GB on a machine with 4 GB. In CPython each entry is a tuple, an int and a string, so the memory is two or three times the text and the process dies in Phase 1. Count the object size or use a much smaller limit.
- Pitfall 1: the title says "infinite loop". The broken code always makes progress and ends. Its faults are the missed last item and the skipped hit.

## recursion_and_problem_solving_patterns/recursion_and_problem_solving_patterns.md
Uses `open-calls-fill-the-stack` (from `complexity_analysis_and_big_o`). This page has the better trace for it, a table of 10 steps for `factorial(4)`, so the writer can make this page the owner. Then 5 frames and 24 replace 6 frames and 120. The pattern pages own the sliding window, the cycle with two pointers and the tree of choices. The built clip `two-pointers` fits "Two-Pointer on Sorted Array".

### Clips

**dead-end-gives-the-cell-back** (A)
- Place: section 14, word search in a grid
- Idea: mark a cell when you step on it, and take the mark away when you step back, or the next path finds a wall that is not there.
- Rests on: "you mark the cell as visited (exclude from reuse), recurse, then unmark it (undo)"
- Steps: 1 a grid of 3 x 3 and the word to find. 2 start at the first letter and mark it. 3 step to the right: the letter fits, mark it. 4 the next letter is not beside it: a dead end. 5 step back, and take the mark away. 6 go down in place of right: the letter fits. 7 the path now uses the cell that was given back. Found. 8 start again without the undo: the cell still has its mark, "used", and the word is not found.
- Numbers: the grid and the word are `example`. Choose a grid where the right path needs the cell of the dead end.
- Diagram: none on the page.
- Same idea elsewhere: `dsa_patterns/backtracking.md` (choose, go on, undo), `dsa_patterns/matrix_traversal.md`.

**last-call-needs-no-frame** (B)
- Place: "Decoding tail recursion" in 4.1
- Idea: when nothing is left to do after the call, the caller's frame can be used again, so the stack does not grow.
- Rests on: "the caller has nothing left to come back for" (two lines of the page, copy them)
- Steps: 1 fact(4) waits with "4 times ...": it must stay. 2 five frames stay open, down to fact(0). 3 the answers go back up: 1, 1, 2, 6, 24. 4 start again with the result handed down: fact(4, 1). 5 the next call fact(3, 4) takes the same frame. 6 then (2, 12), (1, 24), (0, 24). 7 24 is ready at the bottom, one frame was used five times. 8 Python and Java do not do this: there you write a loop.
- Numbers: 1, 4, 12, 24, 24 and "1 frame, reused 5 times" from the page.
- Diagram: replaces the text table with the two stacks.

### Stills
- 4.1, "Walk one example" (b and d): two trees side by side for n = 8. Halving: 1, 2, 4, 8 nodes, 4 levels, 15 nodes. Minus one: the same doubling, but 9 levels and 511 nodes. The table has the formulas, and the picture shows that only the number of levels differs.
- Pitfall 3 and Q7: `result` with three entries that all point at one list `path`, beside `result` with three own copies.

### Page faults
- Section 5, trace of `factorial(4)`: "no multiplication has happened yet at step 5 -- all five are pending". Four are pending. The table shows 4*, 3*, 2* and 1*, and f(0) is the base case with nothing to multiply.
- Section 7, Linux: "The kernel's `vfs_readdir` calls back into itself for each subdirectory". The kernel call lists one directory (`getdents64`). The recursion is in `find`, in user space. `vfs_readdir` is also gone since Linux 3.11, its place has `iterate_dir`.
- Section 7, React: "It recurses into children only when the parent differs". It is the other way round. When the type of an element is the same, React goes on into the children. When the type differs, it throws the old tree away and builds a new one (React documentation, "Reconciliation").
- Section 7, database: "The same pattern appears in ... LSM-tree bloom filter levels". A Bloom filter has no halving search.
- Section 14, table: row 1 uses 4^3 for a word of 4 letters, rows 2 and 3 use 4^8 and 4^12 for 8 and 12 letters. With the rule of row 1 they are 1.6M and 3.8B. The bar chart repeats the values.

## dynamic_programming/dynamic_programming.md
### Clips

**each-answer-worked-out-once** (A)
- Place: "Fibonacci, Naive vs Memoised vs Tabulated" in section 5
- Idea: the same small question comes back again and again. Write each answer down once and whole branches of the tree fall away.
- Rests on: "write each answer down the first time" (in the block "Decoding the memoisation payoff")
- Steps: 1 fib(5) asks for fib(4) and fib(3). 2 the tree grows to 15 calls. fib(3) is there two times, fib(2) three times. 3 start again with an empty note book, six lines. 4 the walk goes down the left side: 5, 4, 3, 2, 1, 0. 5 fib(2) = 1 goes in the book, then fib(3) = 2. 6 fib(4) needs fib(2): it is in the book, the branch is not opened. 7 fib(5) needs fib(3): also in the book. 8 six answers in place of 15 calls. For n = 50: 51 in place of 40,730,022,147.
- Numbers: 15, 6, 51 and 40,730,022,147 from the page.
- Diagram: replaces both Fibonacci flowcharts, if all nodes of the full tree of 15 are shown.
- Same idea elsewhere: `recursion_and_problem_solving_patterns` Pitfall 2, `complexity_analysis_and_big_o`, `dsa_patterns/dynamic_programming.md`.

**each-cell-asks-two-cells-above** (A)
- Place: "0/1 Knapsack, Table Fill Pattern" in section 5
- Idea: a cell reads two cells of the row above, one for "leave it" and one for "take it", and keeps the larger one.
- Rests on: "answers it by peeking at exactly two cells in the row above"
- Steps: 1 three items: 2 kg worth 3, 3 kg worth 4, 4 kg worth 5. A bag for 5 kg. 2 the first row is all 0: no items. 3 item 1 fits from 2 kg on: 0 0 3 3 3 3. 4 item 2 at 3 kg: leave it 3, take it 0 + 4. 4 wins. 5 item 2 at 5 kg: leave it 3, take it 3 + 4. The 3 is item 1 in the room that is left. 7 wins. 6 item 3 at 4 kg: 4 or 5, take it. 7 item 3 at 5 kg: 7 or 5, leave it. 8 walk back up from 7: the row above has 7 too, so item 3 is out. Items 2 and 1 are in.
- Numbers: all from the page (the five cells and the reconstruction rule).
- Diagram: replaces both copies of the table, keep the five cells as a table for the text.
- Same idea elsewhere: `case_studies/dynamic_programming_patterns.md`, `dsa_patterns/dynamic_programming.md`.

**one-row-filled-the-wrong-way** (A)
- Place: Pitfall 2, and "Space Optimisation (Rolling Array)" in section 4
- Idea: with one row, fill from the right. From the left, a cell reads a value that has the same item in it already, and the item is used twice.
- Rests on: "right-to-left ensures each item is used at most once"
- Steps: 1 one row of 0, bag 0 to 5 kg, one item of 2 kg worth 3. 2 from the left: 2 kg gets 3. 3 at 4 kg it reads 2 kg, finds 3 and writes 6. One item, counted twice. 4 5 kg also says 6. Wrong. 5 clear the row and start at the right: 5 kg reads 3 kg, still 0, writes 3. 6 4 kg reads 2 kg, still 0, writes 3. 7 then 3 kg and 2 kg. The row is 0 0 3 3 3 3, the same as in the full table. 8 for coins you want the first way: a coin can be used again.
- Numbers: item and right row from the page, the wrong row 0 0 3 3 6 6 is `math` (the page's code was run).
- Diagram: none on the page.

**equal-letters-step-down-the-diagonal** (A)
- Place: "LCS, Diagonal Propagation" in section 5
- Idea: equal letters add 1 to the cell on the diagonal, else the better neighbour is copied. The way back along the diagonal steps spells the answer.
- Rests on: "if s1[i-1]==s2[j-1]: dp[i][j] = dp[i-1][j-1] + 1"
- Steps: 1 ABCB down the side, BDCAB on top, 0 in the first row and column. 2 row A: only the A matches: 1. 3 row B: the first B gives 1, the last B gives 1 + 1 = 2. 4 row C: C meets C: 1 + 1 = 2. 5 row B: the last B: 2 + 1 = 3. 6 walk back from 3: B, step up the diagonal. 7 then C, then B. 8 read it the other way round: BCB.
- Numbers: the table of the page. The way back follows `lcs_string`.
- Diagram: replaces the text table.
- Same idea elsewhere: edit distance on the same page, `llm` ROUGE-L if that page has it.

### Stills
- Section 4 "DP on Intervals" and Q10: a grid for 4 matrices, only the upper triangle, the diagonals numbered in the order they fill, and one cell with its split pairs in two colours.
- Section 5 or Q8: patience sorting. `tails` after each of a few numbers, one line per number, the changed place in colour. There are no values on the page. If `dsa_patterns/dynamic_programming.md` gets this as a clip, drop the still.

### Page faults
- Section 5: "merge sort's recursion tree also has exponentially many nodes". It has 2n - 1 nodes for n items. `recursion_and_problem_solving_patterns` 4.1 has the count and calls it "linear-ish". The point about zero overlap stays right.
- Q12, Short line: "over O(2^n x n^2) states". There are 2^n x n states. 2^n x n^2 is the time. The table in section 8 and the full answer have it right.
- Section 14, first fix: the text says the Hamming version is wrong because it "Suggests "help" (Hamming=1) over "hello"". The page's own costs do the same: "helo" to "hello" is one insert, 1.5, and "helo" to "help" is one swap of keys, 1.0, or 0.5 when o and p are neighbours. So the fix still puts "help" first (checked by running it).
- "Space Optimisation": "Collapse to one row and you can report ... but not the optimal items" stands against Q9, which says a separate `taken` table is enough. The page also says so later in the same block. Only the word "cannot" in Pitfall 5 is too strong.

## greedy_and_divide_and_conquer/greedy_and_divide_and_conquer.md
Uses `merge-takes-the-smaller-head` (from `sorting_and_searching`) for merge sort. The minimum number of rooms or servers belongs to `case_studies/interval_and_scheduling_problems.md` or `dsa_patterns/sweep_line.md`.

### Clips

**two-rarest-join-first** (A)
- Place: "Huffman Coding, Greedy Tree Construction" in section 5
- Idea: join the two rarest again and again. Rare letters sink deep in the tree and get long codes, the common letter stays at the top with one bit.
- Rests on: "always combining the two lowest-frequency nodes"
- Steps: 1 six boxes: a 5, b 9, c 12, d 13, e 16, f 45. 2 join 5 and 9: 14. 3 join 12 and 13: 25. 4 join 14 and 16: 30. 5 join 25 and 30: 55. 6 join 45 and 55: 100, the top. 7 write 0 on each left line and 1 on each right line. 8 read from the top: f = 0, c = 100, a = 1100. 9 100 letters: 224 bits, with 3 bits for each letter 300.
- Numbers: all from the page.
- Diagram: replaces the tree flowchart. Keep all labels and codes.
- Same idea elsewhere: `information_theory_and_compression` 6.2, `dsa_patterns/greedy.md`.

**first-to-end-leaves-most-room** (A)
- Place: "Interval Scheduling, Earliest Finish Time" in section 5, and Pitfall 2
- Idea: take the one that ends first. What fits after a later end also fits after this one.
- Rests on: "Swapping in the earlier finisher can only free up time, never consume more."
- Steps: 1 five bars on a time line: A 1-3, B 2-4, C 3-5, D 4-6, E 6-8. 2 A ends first: take it. B starts too early: out. 3 C starts at 3: take it. D is out. 4 E starts at 6: take it. Three bars. 5 somebody has B, D, E, also three. 6 put A in the place of B: it ends sooner, so D and E still fit. 7 now the wrong rule, "the one that starts first": 1-10, 2-3, 4-5. 8 the long bar is taken and blocks both. One in place of two.
- Numbers: all from the page.
- Diagram: replaces the flowchart of take and skip.
- Same idea elsewhere: `case_studies/interval_and_scheduling_problems.md`, `dsa_patterns/greedy.md`.

**each-early-one-jumps-over-the-rest** (A)
- Place: "Counting Inversions (D&C application)" in section 6
- Idea: in a merge, when the right side gives the next number, it jumps over all numbers still waiting on the left. Each one is a pair in the wrong order.
- Rests on: "all remaining left[i:] are inversions with right[j]"
- Steps: 1 two sorted halves: 2 4 6 and 1 3 5. 2 take 1 from the right: three wait on the left, count 3. 3 take 2 from the left: count nothing. 4 take 3 from the right: 4 and 6 wait, count 2, together 5. 5 take 4. 6 take 5 from the right: 6 waits, count 1, together 6. 7 take 6. Six pairs found in one walk, no pair was looked at alone.
- Numbers: `example`, the page has no values.
- Diagram: none on the page.

**only-the-narrow-strip-is-left** (A)
- Place: "Closest Pair of Points" in section 6, and Pitfall 4
- Idea: solve left and right, and then only points near the middle line can be a closer pair, and each of them looks only a short way up.
- Rests on: "check the strip around the dividing line"
- Steps: 1 points on a plane, a line in the middle. 2 the closest pair on the left is 5 apart, on the right 4. So d = 4. 3 a pair across the line can only win if both are nearer than 4 to it: a strip of 8. All other points go grey. 4 take the points of the strip from the bottom up. 5 for each one look up at most 4. 6 a pair across the line is 3 apart: the new best. 7 a point has at most 7 others to look at, because all in one half are at least 4 apart.
- Numbers: `example` points. "2d" and "at most 7" from Q8.
- Diagram: none on the page.

**three-areas-in-place-of-four** (B)
- Place: Q6 (Karatsuba)
- Idea: one large product minus two corners gives both middle parts at once.
- Rests on: "(a+b)(c+d) - ac - bd = ad + bc"
- Steps: 1 12 x 34 as a rectangle, sides cut in 1 and 2, and 3 and 4. 2 four fields: 3, 4, 6, 8. The usual way is four products. 3 now multiply the whole sides: 3 x 7 = 21. 4 take away the corner 3 and the corner 8. 5 10 is left: both middle fields together. 6 3 hundreds, 10 tens, 8 ones: 408. 7 three products. And each of them can be cut again in the same way.
- Numbers: `example`, the sums are `math`.
- Diagram: none on the page.

### Stills
- "Master Theorem" in section 4: three stacks of bars, one bar for each level, from the page's tables: 8 8 8 8 (all the same), 64 112 196 343 (the bottom is the largest), 8 4 2 1 (the top is the largest). It shows the three cases at once.
- "When greedy fails": the sum 6 as two rows of blocks: 4 1 1 and 3 3.

### Page faults
- Section 6, entropy: "On the six-symbol source coded above (p = 0.40, 0.25, 0.15, 0.10, 0.06, 0.04)". The source above is a:5, b:9, c:12, d:13, e:16, f:45, with entropy 2.220 and 2.24 bits. The numbers 2.2008 and 2.2500 belong to the source in `information_theory_and_compression` (both were computed).
- Q12: Strassen gives "a sub-quadratic algorithm". n^2.807 is above n^2. It is sub-cubic.
- Section 9, flowchart: overlap "yes" leads to DP, and greedy is only on the "no" side. The flowchart in `dynamic_programming` section 9 has greedy on the "yes" side and sends "no" to divide and conquer. The two pages say the opposite. The one in `dynamic_programming` agrees with the text of both.
- Section 7: "RSA key generation and elliptic curve operations require multiplying 2048-4096-bit integers". That is RSA only. Elliptic curve numbers are 256 to 521 bits.
- Section 7, bar chart: it counts single bits (4096^2 = 16.8 million). GMP and OpenSSL multiply words of 64 bits, so 4096 bits are 64 words and 4,096 word products. The "32x" of the chart does not happen at these sizes, where Karatsuba only just starts to pay.
- Section 7: "The merge phase is D&C: recursively merge pairs of sorted runs". The page it points at (`sorting_and_searching` section 14) merges all runs at once with a heap, and so does PostgreSQL.

## graph_and_string_algorithms/graph_and_string_algorithms.md
Uses `cheapest-road-that-joins-two-parts` (Kruskal) from `graphs_tries_and_advanced_structures`. The walks BFS and DFS belong to `dsa_patterns/graph_traversal.md`, Kahn's order and the cycle to `dsa_patterns/topological_sort.md`.

### Clips

**nearest-open-place-is-final** (A)
- Place: "Dijkstra, Priority Queue Relaxation" in section 5
- Idea: always take the open place with the smallest total. That number can never get smaller, so it is final.
- Rests on: "Dijkstra always pops the smallest tentative distance from the heap and finalises it"
- Steps: 1 place 0 has 0, all others have no number. 2 look from 0: place 1 gets 4, place 3 gets 2. 3 the smallest is 2: place 3 is final. Place 4 gets 3. 4 place 4 is final. Place 6 gets 4. 5 place 1 is final with 4. Place 2 gets 5. 6 place 6 is final. Place 5 gets 7. 7 place 2 is final. It offers 8 for place 5: worse, nothing changes. 8 place 5 is final with 7. All numbers: 0 4 5 2 3 7 4.
- Numbers: all from the diagram and the heap trace.
- Diagram: replaces the flowchart and shows the trace beside it.
- Same idea elsewhere: `dsa_patterns/shortest_path.md`, `case_studies/graph_traversal_and_shortest_path.md`, `heaps_and_priority_queues`, `hld/case_studies/design_google_maps.md`.

**minus-road-comes-too-late** (B)
- Place: Pitfall 1 and Q2
- Idea: a road with a negative cost makes a final number wrong after its neighbours have used it.
- Rests on: "1 is already visited, so 1->3 is never re-relaxed"
- Steps: 1 from 0: place 1 costs 1, place 2 costs 2. 2 place 1 is the smallest: final. 3 it gives place 3 the number 2. 4 place 2 is next. Its road to 1 costs minus 2: 2 - 2 = 0. 5 place 1 should be 0, and place 3 should be 1. 6 but place 1 is closed. Place 3 keeps 2. No error, a wrong number. 7 Bellman-Ford looks at every road again and finds 0 0 2 1.
- Numbers: all from the page.
- Diagram: none on the page.

**circle-that-always-gets-cheaper** (A)
- Place: "Bellman-Ford, Negative Cycle Detection" in section 5
- Idea: a circle with a negative sum makes every number smaller with each round, so one more round that still changes something is the proof.
- Rests on: "every relaxation pass keeps lowering dist[1], dist[2], and dist[3] with no fixed point"
- Steps: 1 roads: 0 to 1 costs 5, then 1 to 2 minus 3, 2 to 3 minus 2, 3 back to 1 costs 4. 2 round one: 5, 2, 0. 3 the road back to 1: 0 + 4 = 4, better than 5. 4 round two: 1 and minus 1, and place 1 falls to 3. 5 each round takes 1 off all three, because the circle sums to minus 1. 6 with 4 places three rounds must be enough. 7 round four still changes a number: there is a negative circle.
- Numbers: from the page, the later rounds are `math` (the page's code was run).
- Diagram: adds to the flowchart, replaces the pass trace.
- Same idea elsewhere: `dsa_patterns/shortest_path.md`, `networking_fundamentals` (distance vector) if it has it.

**slide-the-word-not-the-text** (A)
- Place: "KMP Failure Function" in section 5
- Idea: after a miss the word slides so that its start lies on the part that fits already. The mark on the text never goes back.
- Rests on: "you are already 5 characters into a fresh match, for free"
- Steps: 1 the text ABCABCABCABD and under it the word ABCABCABD. 2 eight letters fit, the ninth is C in the text and D in the word. 3 the slow way: one place to the right and start again at the first letter. 4 look at the eight letters that fit: they end with ABCAB, and the word starts with ABCAB. 5 slide the word by three, five letters lie right already. 6 the mark on the text has not moved. Compare the same C again: it fits. 7 A, B, D fit. Found at place 3. 8 12 letters of text, 13 looks.
- Numbers: text, word, 8, 5 and place 3 from the page. 13 is `math` (counted with the page's code).
- Diagram: replaces the text trace of the search, keep the table of `fail[]`.
- Same idea elsewhere: `case_studies/autocomplete_and_string_search.md`.

**one-letter-out-one-letter-in** (B)
- Place: "Rabin-Karp, Rolling Hash" in section 6
- Idea: a window of letters is a number, and the next window costs one subtraction, one multiplication and one addition.
- Rests on: "subtract the digit that left, shift everything up one place, add the digit that arrived"
- Steps: 1 the text abcab, a window on abc. 2 as a number: 1 x 961 + 2 x 31 + 3 = 1026. 3 a goes out on the left: 1026 - 961 = 65. 4 all letters move up: 65 x 31 = 2015. 5 a comes in on the right: 2016. That is bca. 6 again: b out, 94, times 31, 2914, b in, 2916. That is cab. 7 the work is the same for a window of 1,000 letters.
- Numbers: all from the page.
- Diagram: replaces the text block.
- Same idea elsewhere: `hld` `one-byte-moves-every-cut` cuts files with the same rolling number.

**one-walk-finds-all-words** (B)
- Place: Q15 (Aho-Corasick) and section 14, part 3
- Idea: all words sit in one tree, and a miss jumps to the longest ending that is also a start of some word, so the text is read once.
- Rests on: "point to the longest proper suffix of the current prefix that is also a prefix in the trie"
- Steps: 1 a tree with he, she, his, hers. 2 read the text ushers. u: stay at the top. 3 s, h, e: walk down, she is found. 4 the jump line from she goes to he: he is found too. 5 r does not go on from she: jump to he, and go on to her. 6 s: hers is found. 7 six letters read once, three words found.
- Numbers: `example` (the four words are the example of the 1975 paper by Aho and Corasick). Mark it as example.
- Diagram: none on the page.
- Same idea elsewhere: `dsa_patterns/trie_patterns.md`.

**the-guess-pulls-the-search** (B)
- Place: Q18 (A*)
- Idea: Dijkstra grows like a circle in all directions. A guess of the way that is left pulls the search towards the goal.
- Rests on: "The priority key becomes f(v) = dist[v] + h(v) instead of dist[v]"
- Steps: 1 a grid, start on the left, goal on the right, a small wall between. 2 Dijkstra: all cells at 1, then at 2, then at 3 steps. A growing diamond. 3 it reaches the goal, more than half of the grid is touched. 4 clear the grid. Write in each cell: steps so far plus steps still to go. 5 take the smallest sum: the cells between start and goal come first. 6 the wall: the sums go up, the search goes round it. 7 the same path length, far fewer cells.
- Numbers: `example` grid, count the cells in the program.
- Diagram: none on the page.
- Same idea elsewhere: `hld/case_studies/design_google_maps.md`.

### Stills
- Section 14, part 2 (critical path): a time chart with five packages as bars, the longest chain in red. `example` times, the page has none.
- Section 4, "Walk one example" (V + E against V x E and V^2): three bars on a log axis: 1.01 x 10^8, 10^12, 5 x 10^13.

### Page faults
- Section 5, Bellman-Ford trace: pass 1 stops at [0, 5, 2, 0] and pass 2 only does the road 3 to 1. The code on the page gives [0, 4, 2, 0] after pass 1 and [0, 3, 1, -1] after pass 2 (it was run with the edges in the drawn order).
- Section 4, naive search: "about 10 seconds" for 1 billion comparisons and "about 1 millisecond" for 1 million steps is a factor of 10,000. The next line says "a 1000x gap". At the same speed KMP takes 10 milliseconds.
- Q5 and section 7: "unprocessed nodes after Kahn's = nodes in a cycle". Nodes that only depend on a cycle stay unprocessed too. So `cycle_pkgs` in section 14 can name packages that are in no cycle.
- Section 13: Kahn "directly detects cycles (nodes left in the queue)". The queue is empty at the end. The nodes are missing from the order.
- Section 13, stale entries: the check "is not optional for correctness", and then "without it, the algorithm still gives correct results". Also O(E log E) is the same class as O(E log V), so it shows no loss. The loss is that each old entry reads all edges of its node again.
- Section 14, part 3: Aho-Corasick "100x improvement over naive". 20 GB against 10 MB is 2,000 times. 100 times is the gain over KMP.
- Section 14, part 3: the "BROKEN" code uses Python `in`, and the "FIX" is a KMP loop in Python. Section 8 of the page says that `in` is O(n+m) and "beats hand-written KMP in practice". So the fix is slower than the broken code. Only the library for Aho-Corasick is a fix.
- Pitfall 5, title: "hash collision causes missed matches". It causes false matches.
- Section 4: `str.find` "in most standard libraries is a tuned naive/Boyer-Moore hybrid". Sections 7 and 8 say Two-Way for glibc and CPython.
- See Also: "BGP uses Bellman-Ford". BGP is a path vector protocol that picks routes by policy (RFC 4271). RIP is the one with Bellman-Ford.

## number_systems_and_bit_manipulation/number_systems_and_bit_manipulation.md
Uses `jump-by-the-lowest-bit` (from `graphs_tries_and_advanced_structures`) at "Decoding n & (-n)", where the Fenwick tree is named.

### Clips

**counter-turns-back-to-zero** (A)
- Place: "4.2 Two's Complement Mechanics" and "Two's Complement Number Line (4-bit)" in section 5
- Idea: minus 5 is the turn that brings a counter from 5 back to 0. So plus and minus use the same adder.
- Rests on: "`-k` is just whichever bit pattern you have to *add* to `k` to make the counter roll over to zero"
- Steps: 1 a wheel with 16 places, 0000 to 1111. 2 turn 5 places: 0101. 3 how far to 0 again? 11 more places. 4 so 11, that is 1011, is the name for minus 5. 5 the fifth bit falls off at the top: 0000 stays. 6 write the names on the wheel: 0 to 7 on the right side, minus 8 to minus 1 on the left. All names on the left start with 1. 7 one step past 7 is minus 8. 8 the short way to find 1011: turn all bits of 0101 round, 1010, and add 1.
- Numbers: the 4-bit line of the page, 16 - 5 = 11 is `math`.
- Diagram: replaces the 4-bit number line if all 16 pairs are shown, adds to the flowchart "flip, add 1".
- Same idea elsewhere: `java/java_basics` or the page there that has integer overflow.

**borrow-clears-the-lowest-one** (A)
- Place: "Decoding n & (n - 1)" in 4.4 and "Bit Counting via Kernighan's Method" in section 5
- Idea: minus 1 changes only the lowest 1 and the zeros below it. What both numbers share is the number without its lowest 1.
- Rests on: "every bit *above* it is byte-for-byte identical in `n` and `n-1` and survives the AND unchanged"
- Steps: 1 22 as lamps: 1 0 1 1 0. 2 minus 1: the lowest 1 goes out, the zero below it goes on: 1 0 1 0 1. 3 keep only lamps that are on in both rows: 1 0 1 0 0. One 1 is gone. Count 1. 4 again: 1 0 0 0 0. Count 2. 5 again: all off. Count 3. 6 three rounds for three lamps, not five. 7 try 8: 1000 and 0111 share nothing: 0 after one round. So 8 is a power of two.
- Numbers: all from the page.
- Diagram: replaces the text trace, adds to the loop flowchart.
- Same idea elsewhere: `dsa_patterns/bit_manipulation.md`.

**same-switch-twice-does-nothing** (A)
- Place: "Decoding XOR self-cancellation" in 4.4
- Idea: a number is a set of switches. The second time it comes it turns the same lamps back, so only the single one is left.
- Rests on: "anything that appears an even number of times vanishes from the running total"
- Steps: 1 the list 4 1 2 1 2, three lamps, all off. 2 4 switches the left lamp: 100. 3 1: 101. 4 2: 111. 5 the second 1 switches its lamp off: 110. 6 the second 2 also: 100. 7 4 is left. One walk, one number to remember. 8 if a number comes three times, its lamp stays on: the trick needs pairs.
- Numbers: all from the page.
- Diagram: replaces the text trace.
- Same idea elsewhere: `dsa_patterns/bit_manipulation.md`.

**point-moves-to-the-first-one** (A)
- Place: "4.5 IEEE-754 Float Representation"
- Idea: a float keeps the digits, and beside them how far the point moved. Numbers whose digits never end are cut.
- Rests on: "A float is scientific notation in binary"
- Steps: 1 minus 6.25 in binary: 110.01. 2 the point moves two places to the left: 1.1001. 3 the sign field gets 1. 4 the middle field gets 2 + 127 = 129: 10000001. 5 the 1 before the point is always there, so it is not stored. The digits 1001 go in the last field, then zeros. 6 read it back: 1.5625 x 4, minus: 6.25. Exact. 7 now 0.1: 0.000110011 0011 ... it never ends. 8 the field is full, the rest is cut and rounded. So 0.1 + 0.2 gives 0.30000000000000004.
- Numbers: all from the page. The sum is a float with 64 bits, say so in the caption.
- Diagram: replaces the text block of the encoding.
- Same idea elsewhere: `fintech/money_representation_and_currency`.

### Stills
- "4.6 Low-Precision Floats": six bars of cells in true length, sign, exponent and digits in three colours: float32, float16, bfloat16, E4M3, E5M2, E2M1, with the largest number at the end of each. It shows at once that bfloat16 has the exponent of float32.
- "Block scaling (MX)": the same row of values with one very large value, once with one scale for all (small values become 0) and once with one scale for each 32. Check `llm/optimization_and_quantization` and `cuda/tensor_cores_and_mixed_precision` first, they may own it.

### Page faults
- Q7: Python integers are "backed by a C long array". CPython keeps digits of 30 bits in 4-byte unsigned integers (`sys.int_info` says `bits_per_digit=30, sizeof_digit=4`).
- Pitfall 3: `~5` is "not 0b11111010 as you'd get in a 32-bit model". That pattern has 8 bits. In 32 bits it is 0xFFFFFFFA, as the same block says three lines later.

## processes_threads_and_context_switching/processes_threads_and_context_switching.md
Uses `copy-page-only-on-write` (from the Redis page in `database`) for fork and Q7. The server with one thread for many connections belongs to `async_io_and_event_loops.md`, the lost count of two threads to `memory_models_and_concurrency_theory` or `deadlocks_and_synchronization`.

### Clips

**one-core-swaps-two-tasks** (A)
- Place: "Context Switch, Register Save/Restore" in section 5
- Idea: a core has one set of registers. The kernel puts the numbers of task A away and takes those of B, and B goes on as if nothing had happened.
- Rests on: "the OS freezes one task (saves its registers to the PCB/TCB in memory), loads another task's registers, and resumes it"
- Steps: 1 A runs, the core shows PC 0x4000 and SP 0x7fff. 2 the timer rings: into the kernel. 3 both numbers go into the box of A. 4 the kernel picks B. 5 the box of B gives PC 0x8000 and SP 0x6fff to the core. 6 B is another process: the core gets a new page table, and the table of known addresses is cold. 7 B runs from 0x8000, slow at first. 8 later the same way back: A goes on at 0x4000.
- Numbers: all from the diagram. 0.5 to 2 us for a thread of the same process, 2 to 10 us for another process.
- Diagram: replaces the sequence diagram, if the seven numbered steps stay.
- Same idea elsewhere: `devops/linux_and_os_fundamentals`, `go/goroutines_and_the_scheduler`, `virtualization_and_containers_from_first_principles`.

**task-waits-thread-works-on** (A)
- Place: "Thread Models" in section 4 and "Go goroutines" and "Java virtual threads" in section 7
- Idea: when a light task waits, the runtime lifts it off the thread, and the thread takes the next task. The kernel sees no wait.
- Rests on: "the runtime parks that task instead of blocking an OS thread, freeing the carrier thread to run another task"
- Steps: 1 four tasks, two threads, two cores. 2 tasks 1 and 4 run. 3 task 4 asks the network and must wait. 4 the old way: the thread waits with it, a core is empty. 5 the new way: task 4 goes to the side, with its small stack. 6 the thread takes task 2. 7 the answer is there: task 4 joins the line again. 8 a free thread takes it, maybe not the same one as before.
- Numbers: 4 tasks and 2 threads from the diagram.
- Diagram: replaces the M:N flowchart if all labels stay.
- Same idea elsewhere: the clip for virtual threads in `lists/backend.md` (carrier and three virtual threads), `java/concurrency`, `go/goroutines_and_the_scheduler`, `rust/async_runtimes_and_executors`. Keep one built clip and give it other names.

### Stills
- Section 8: one log axis from 0.1 us to 2 ms with bars: switch in user space 0.1, submit to a pool 0 to 1, switch of a thread 0.5 to 2, switch of a process 2 to 10, make a thread 10 to 100, make a process 100 to 2,000.

### Page faults
- Section 14: the page gives 50,000 switches a second for 5,000 threads that sleep 5 seconds each ("roughly 10 times per second here"). A sleeping thread is not switched, as section 3 says ("A blocked thread consumes no CPU"). Each request needs about 2 switches in 5 seconds, together about 2,000 a second and 10 ms of one core, not 250 ms. The table, "10-30% wasted" and "500x less" rest on the wrong number. Section 9 has the same step for 10,000 threads.
- Q3: 10,000 threads and "the scheduler cycles through them hundreds of times per second" is a million switches or more, which is several full cores. The same sentence says 10 to 20% of the CPU.
- "Context Switch Cost Measurement": the code does not switch. Both threads run an empty loop (`pass`), there is no hand-over in it, and the comment "yield to thread_b via OS scheduler" is not true. A test needs two events or a pipe.
- Pitfall 2: "likely < 200,000 due to lost updates". With CPython 3.15 the page's code gives exactly 200,000 (it was run, also with 3 million each). `counter += 1` is still not safe by any rule, but this program does not show it.
- Q7 and the fork caption call fork "O(1)". The table in section 4 says the cost "scales with the parent's mapped size", because the page tables are copied. The second is right.
- Section 5: "CR3 write flushes the TLB". The kernel documentation (`Documentation/arch/x86/pti.rst`) says that PCID "allows us to skip flushing the entire TLB when switching page tables". So the full flush is the case for old CPUs.
- Pitfall 4: "8MB / 200 = ~40,000 frames max". `recursion_and_problem_solving_patterns` says that calls from Python to Python use no C stack since 3.12. The two pages do not agree.

## processes_threads_and_context_switching/async_io_and_event_loops.md
Uses `event-loop-freeze` (built, python) at 6.4 and Pitfall 1. The page has its own measured numbers for the caption: 304.9 ms against 50 ms.

### Clips

**ring-me-or-bring-it** (A)
- Place: "2. Intuition" and the first diagram of section 5
- Idea: one kernel call says "you can read now" and you read. The other kind takes the order and says "it is read".
- Rests on: "Readiness tells you \"you can act now\"; completion tells you \"I already acted.\""
- Steps: 1 left side epoll, right side io_uring, both want bytes from one socket. 2 left: wait at the kernel. 3 bytes come in: the kernel says "ready". 4 the program asks a second time and copies the bytes itself. 5 right: put an order in the ring, with an empty buffer. 6 one call hands over the order, the program does other work. 7 bytes come in: the kernel fills the buffer and puts "done" in the second ring. 8 the program reads the note, no call. 9 calls for each read: 2 on the left, 1 or 0 on the right.
- Numbers: 2 and 1 or 0 from section 1 of the page.
- Diagram: replaces the first text block, see the page fault about 3 calls.
- Same idea elsewhere: `backend` networking and I/O pages, `rust/async_runtimes_and_executors`, `python/asyncio_and_event_loop`.

**two-rings-both-sides-can-see** (A)
- Place: the second diagram of section 5 (SQ and CQ)
- Idea: program and kernel share two rings. Each side moves only its own marks, so no call and no lock is needed.
- Rests on: "The kernel advances the SQ's `head` as it consumes entries you queued; you advance the CQ's `head`"
- Steps: 1 two empty rings with 8 places. 2 the program writes R1, R2, R3, its tail mark goes to 3. 3 one call tells the kernel. 4 the kernel takes all three: its head mark goes to 3, the places are free. 5 the disk works on three reads at once. 6 R1 and R2 are done: C1 and C2 in the second ring. 7 the program takes C1 and C2, its head mark goes to 2. 8 R3 comes later, the order can differ. 9 with a kernel thread that watches the ring, step 3 is not needed.
- Numbers: 8 places, 3 orders, 2 answers from the diagram.
- Diagram: replaces the SQ and CQ text block.
- Same idea elsewhere: `ring-buffer-goes-round` (linked lists page) has one ring.

**bell-rings-only-once** (A)
- Place: "6.2 The edge-triggered stranded data bug", Pitfall 2
- Idea: the bell rings when data comes, not while data waits. Read once and stop, and the rest lies there without a sound.
- Rests on: "the event fires exactly once per transition to ready"
- Steps: 1 8,000 bytes come in, the bell rings once. 2 the program reads 2,048 and goes back to wait. 3 5,952 bytes are still in the buffer. 4 no bell. The other side waits for an answer, both wait. 5 start again: the bell rings, read 2,048, then again and again. 6 the fourth read gives 1,856, the fifth says "nothing here": now it is safe to wait. 7 the other mode for comparison: the bell rings as long as something is in the buffer.
- Numbers: 8,000, 2,048 and 5,952 from the page. 1,856 is `math`.
- Diagram: none on the page.
- Same idea elsewhere: `backend` I/O pages.

**ask-everyone-or-read-the-short-list** (A)
- Place: "The C10K problem" in section 3, Q "How does epoll achieve O(1)"
- Idea: select asks all doors each time. epoll keeps the list in the kernel, and a door that gets a visitor writes itself on a short list.
- Rests on: "whose size is bounded by how many fds actually became ready, not by how many you're watching"
- Steps: 1 10,000 connections as dots, 3 have data. 2 select: the whole list goes to the kernel. 3 a mark walks over all 10,000 dots, finds 3. 4 the next round: the same walk again. 5 epoll: each dot was given to the kernel once. 6 data comes in: the dot goes on the ready list. 7 the program asks and gets 3. 8 next round: 1 is ready, the answer has 1 line.
- Numbers: 10,000 from the page, 3 ready ones are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `processes_threads_and_context_switching` Q11 and its case study, `backend` pages on servers, `database/key_value_stores` (Redis loop).

**free-lock-needs-no-kernel** (B)
- Place: "futex" in section 4
- Idea: a free lock is taken with one step in memory. Only when it is taken does a thread go to sleep in the kernel.
- Rests on: "Only on contention does the thread call `futex(uaddr, FUTEX_WAIT, expected_value, ...)`"
- Steps: 1 the lock word is 0. 2 thread A changes 0 to 1 in one step: it has the lock, no call. 3 A gives it back: 0. Still no call. 4 A takes it again. Now B tries: the word is 1. 5 B goes to the kernel and sleeps. 6 A sets the word to 0 and sees that someone waits: a call to wake B. 7 B runs, takes the lock. 8 tens of nanoseconds against a full switch.
- Numbers: from the page.
- Diagram: none on the page.
- Same idea elsewhere: `deadlocks_and_synchronization`, `java/concurrency`, `go/sync_primitives_and_memory_model`.

**child-gets-a-lock-nobody-holds** (B)
- Place: "`posix_spawn` vs `fork` + `exec`" and its Q
- Idea: fork copies the memory with all locks as they are, but only one thread. The thread that would open the lock does not exist in the child.
- Rests on: "every other thread simply vanishes, mid-whatever it was doing, potentially holding a lock forever"
- Steps: 1 a process with threads A and B. 2 B asks for memory and holds the lock of the allocator. 3 A calls fork. 4 the child: the same memory, the lock is closed, only A is there. 5 A in the child asks for memory: the lock is closed. 6 it waits for B. There is no B. 7 the parent goes on well, only the child hangs. 8 posix_spawn starts the new program without that step.
- Numbers: none needed.
- Diagram: none on the page.
- Same idea elsewhere: `python/threading_and_multiprocessing`.

**one-guest-wakes-the-whole-house** (B)
- Place: "Thundering herd" in section 3
- Idea: all workers sleep at one door. One guest comes, all wake, one gets the guest, the others go back to sleep.
- Rests on: "a single incoming connection can wake every one of them, and all but one immediately find nothing to accept"
- Steps: 1 eight workers sleep at one door. 2 one connection comes. 3 all eight wake up. 4 one takes it, seven find nothing. 5 seven go to sleep again: seven times wasted. 6 the flag EPOLLEXCLUSIVE: the next connection wakes one.
- Numbers: 8 workers are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `hld` `cache-stampede-one-refill` has a like name in the text ("thundering herd") but another subject.

### Stills
- Section 14: the layout in one picture: one port, 8 workers with one loop and about 6,000 connections each, and beside each worker a small pool of threads for files. The page has only text.

### Page faults
- Section 5: "Per operation you issued: 3 syscalls", and the Q on the two models. `epoll_ctl` is done once for a connection, not for each read. Section 1 says it right: "Two syscalls minimum per operation: one to wait, one to act." The Q also says "Measured in section 5/6", but nothing there measures it.
- Section 1: "fixed at 16 KiB on x86-64 ... (`THREAD_SIZE_ORDER = 2`, two page frames)". Order 2 is four page frames of 4 KiB.
- Section 7: "PostgreSQL 18 (released 2026)". It was released on 2025-09-25 (postgresql.org).
- Section 7 and the Q on Node.js: "`epoll` and `kqueue` do not support regular files". That is true for epoll only. The kqueue manual describes EVFILT_READ for files: "Returns when the file pointer is not at the end of file". Section 4 says kqueue watches "socket/file readiness".
- Section 4: "Two syscalls bound the whole interface". There are three, `io_uring_register()` is the one that does the registered buffers named in the same paragraph.
- Section 4: "IOCP for Linux, a decade and a half later". IOCP came with Windows NT 3.5, about 25 years before io_uring. I could not open a source for the date, so check it.

## cpu_scheduling_algorithms/cpu_scheduling_algorithms.md
### Clips

**same-work-in-three-orders** (A)
- Place: "Decoding the Averages, FCFS vs SJF vs Round-Robin" in section 5
- Idea: the work is the same 13 ms each time. Only the order changes, and with it how long the small jobs stand and wait.
- Rests on: "Every algorithm below finishes the same three jobs using the same 13 ms of CPU."
- Steps: 1 three jobs come at the same time: 10, 2 and 1 ms. 2 three empty time lines start together. 3 line one, in order of arrival: the long job runs, the others wait 10 and 12. Average 7.33. 4 line two, the shortest first: 1, 2, 10. Average 1.33. 5 line three, turns of 3 ms: the long job runs 3 and goes to the back. 6 the 2 and the 1 finish at 5 and 6. 7 the long job takes the rest. Average 3.67. 8 all three lines end at 13.
- Numbers: all from the page.
- Diagram: replaces the text block "FCFS, Convoy Effect" and adds to the calculation. The sequence diagram "Round-Robin (Quantum = 3)" has other jobs (5, 3, 7) and stays.
- Same idea elsewhere: `hld/load_balancing` (long and short requests), `llm` continuous batching.

**long-jobs-sink-down** (A)
- Place: "MLFQ, Queue Demotion" in section 5
- Idea: nobody says how long he needs. Who uses up his whole time falls one level, who stops early stays on top.
- Rests on: "Threads that frequently use their full quantum are demoted (CPU-bound); threads that block early are promoted"
- Steps: 1 three shelves: 8 ms, 16 ms, no limit. Both jobs start on top. 2 the web request runs 3 ms and waits for the network: it stays on top. 3 the batch job uses all 8 ms: down to shelf two. 4 the request comes back and runs at once. 5 the batch job gets 16 ms and uses them all: down to shelf three. 6 now it runs only when the shelves above are empty. 7 it has waited too long: back to the top. 8 and it sinks again.
- Numbers: 8 ms, 16 ms and 3 ms from the page.
- Diagram: replaces the state diagram if all six arrows are shown.

**smallest-bill-runs-next** (A)
- Place: "Virtual Runtime, CFS's Pick, and What EEVDF Adds" in section 5
- Idea: each thread has a bill for its CPU time, a thread with more weight pays less for each minute, and the smallest bill runs next.
- Rests on: "Charge every thread a bill for the CPU time it uses, but let high-priority threads pay a discounted rate"
- Steps: 1 three bills at 0: A, B with nice 0 and C with nice minus 5. 2 A runs 4 ms: bill 4. 3 B runs 4 ms: bill 4. 4 C runs 4 ms: bill only 1.31. 5 C is still the smallest: it runs again, 2.62. 6 and again: 3.94. 7 and again: 5.25. Now A and B are smaller, A runs. 8 the shares after a long time: 19.8, 19.8 and 60.4 percent. 9 the bill of everybody who waits stands still, so each one gets a turn.
- Numbers: weights, 1.31 and shares from the page, the later sums are `math`.
- Diagram: replaces the sequence diagram with three equal threads.
- Same idea elsewhere: `virtualization_and_containers_from_first_principles` (weights of containers), `devops/linux_and_os_fundamentals`, `backend` pages on CPU shares.

**owed-time-first-then-nearest-deadline** (A)
- Place: "EEVDF (Linux 6.6+)" in section 4
- Idea: two tests. First: is the thread owed CPU time? Then, of those, whose deadline is the nearest? A short request gives a near deadline.
- Rests on: "Among eligible threads, the one with the **earliest virtual deadline** runs."
- Steps: 1 three threads on a line of virtual time, with a mark for the fair point. 2 A is ahead of the mark, it has had more than its share: out. 3 B and C are behind the mark: they may run. 4 B asks for 3 ms at a time: its deadline is far. 5 C asks for 1 ms: its deadline is near. 6 C runs, and moves ahead of the mark. 7 now B runs. 8 the mark moves on and A may run again. 9 C has the same share as before, but in small pieces and sooner.
- Numbers: `example` with equal weights. The base slice of 700 us from the page can stand in the caption.
- Diagram: none on the page.

**middle-one-holds-up-the-top-one** (A)
- Place: Pitfall 1, priority inversion
- Idea: the top thread waits for a lock of the lowest one, and a middle thread keeps the lowest one from running. Lend the low one the top rank and it is over fast.
- Rests on: "H is blocked because M prevents L from releasing the mutex"
- Steps: 1 L with rank 10 takes the lock. 2 H with rank 1 wants it and waits. 3 M with rank 5 comes: it is above L and takes the CPU. 4 M runs on and on, L stands still with the lock, H waits. 5 back to step 3 with the fix. 6 when H waits, L gets rank 1. 7 M comes and is below L: it must wait. 8 L ends its work and gives the lock back, its rank is 10 again. 9 H runs, then M. Mars Pathfinder, 1997.
- Numbers: ranks 1, 5 and 10 from the diagrams.
- Diagram: replaces both sequence diagrams if all notes stay.
- Same idea elsewhere: `deadlocks_and_synchronization`.

**empty-core-takes-the-oldest-task** (B)
- Place: Q13, work stealing
- Idea: each core works at one end of its own list, and a core with nothing to do takes from the other end of a full list, so the two seldom meet.
- Rests on: "A CPU that runs out of work steals tasks from the back"
- Steps: 1 four cores, each with its own list. 2 core 1 cuts a large job in halves and puts the pieces at its own end. 3 it takes the newest piece, which is still warm in its cache. 4 core 2 is empty. 5 it goes to the far end of the list of core 1 and takes the oldest piece, a large one. 6 core 2 cuts it again and has work for a long time. 7 all four are busy, and only two steps needed a shared lock.
- Numbers: `example`.
- Diagram: none on the page.
- Same idea elsewhere: `java/concurrency` (ForkJoinPool), `go/goroutines_and_the_scheduler`, `rust/async_runtimes_and_executors`. Go or Java can be the owner.

### Stills
- Section 8, "Time Quantum Tradeoff": two lines over the quantum (0.1, 1, 4, 10, 100 ms, log axis): the lost share (0.99% to 0.001%) falls and the wait of the last of 10 threads (0.9 to 900 ms) rises.
- Section 4, "Multi-core": boxes in boxes: two SMT threads, one core, 8 cores with one L3 of 32 MB, the socket, the second NUMA node. The text on scheduling domains has no picture.

### Page faults
- Section 4: both schedulers "keep runnable threads in a red-black tree keyed on it" (vruntime). The comment in `kernel/sched/fair.c` says that the EEVDF tree is "sorted on deadline" and works as a heap on vruntime.
- Section 14: a priority queue only picks the next request. A bulk export of 500 ms that has started still blocks all others, so "p99 < 5 ms" is not reached on one worker. Limit the export to its own workers or cut it in pieces.
- Section 14: "Background task max wait: 500 ms (aging threshold)". Aging only starts at 500 ms, and then a task goes up one rank for each call of `next_request`, so it needs ten more calls. The rank also depends on the number of calls and not on time.
- Section 7: "PostgreSQL autovacuum runs at `nice +10` by default". PostgreSQL sets no nice value. It slows autovacuum with `autovacuum_vacuum_cost_delay` (the manual page for autovacuum has no "nice").
- Section 6, code: `Result.turnaround` uses `self.arrival`, which the class does not have, so it fails. The formula is wrong too, turnaround is `finish - arrival`.
- Q13: the thief takes from "the back (LIFO)". The owner works last in, first out at its end. The thief takes the oldest at the other end, first in, first out.
- Q12: "private L1/L2 (~few us access)". It is about 1 to 5 nanoseconds.
- Pitfall 3: "10,000 * 10ms = 100 seconds" is for one core. The example has 8 cores: 12.5 seconds. With a quantum of 10 ms each core does 100 switches a second, not 10,000, so the "5% CPU wasted" is also wrong.
- Pitfall 4: "1000 requests wait 50ms each -> p99 latency = 50ms". They also wait for each other: the last one waits 150 ms, p99 is about 149 ms. The same in section 14: 100 requests of 1 ms behind 500 ms end at up to 600 ms.
- Pitfall 5 and Q10: SCHED_IDLE is called "run only when nothing else wants the CPU" with weight 3. By the page's own rule it gets 3 / 1027 = 0.3% beside a normal thread.
- Section 8, table: Round-Robin has "Lower overhead" under throughput. It has more overhead: 6 dispatches against 3 on this page.
- Q8: audio at 48 kHz "needs 0.02 ms of work every 0.021 ms". That is 95% of a core for each sample. Audio is done in blocks of 64 to 1,024 samples, 1.3 to 21 ms.

## deadlocks_and_synchronization/deadlocks_and_synchronization.md
Uses `middle-one-holds-up-the-top-one` (from `cpu_scheduling_algorithms`) for priority inversion, `deadlock-two-transfers` (from `database/`) for Pitfall 1, `lease-ends-before-the-job` and `lock-pause-fencing-token` (from `hld/`) for section 14.
### Clips

**five-forks-nobody-eats** (A)
- Place: "Dining Philosophers Problem" in section 5 and the two solutions in section 6
- Idea: each of the five does a sensible thing, and together they are stuck. If one of them takes his forks in the other order, the ring cannot close.
- Rests on: "all five grab their left fork at the same instant"
- Steps: 1 five people at a round table, one fork between each two. 2 all want to eat. 3 each one takes the fork on the left: five forks are gone. 4 each one waits for the fork on the right, and arrows show who waits for whom: a closed ring. 5 back to the start, the forks have the numbers 0 to 4 and each one takes the lower number first. 6 four people take their left fork, person 4 must first ask for fork 0, which is taken. 7 so fork 4 stays free and person 3 eats. 8 he puts both back, and person 2 eats, then 1, then 0, then 4.
- Numbers: 5 people, fork numbers from the code.
- Diagram: replaces the ring flowchart, which has no order in it.
- Same idea elsewhere: `java/concurrency`, `lld/concurrency_patterns`.

**each-one-paid-fills-the-pot** (A)
- Place: "Banker's Algorithm, Safe State" in section 5
- Idea: pay one process its full rest, get back all that it held, and with the larger pot you can pay the next one.
- Rests on: "pay one process its full remaining need, collect back everything it held, and use that bigger pot to fund the next one"
- Steps: 1 the pot has 3, 3, 2 and five processes hold parts. 2 P0 needs 7, 4, 3: does not fit. P2 and P4 do not fit. 3 P1 needs 1, 2, 2: fits. It ends and gives back 2, 0, 0: pot 5, 3, 2. 4 P3 ends: 7, 4, 3. 5 P4 fits now: 7, 4, 5. 6 P2: 10, 4, 7. 7 P0: 10, 5, 7, all is back: safe. 8 the other case: P0 asks for 3, 3, 0 first. The pot is 0, 0, 2 and nobody can be paid: say no.
- Numbers: steps 1 to 7 from the page, step 8 is `math` (every rest is above 0, 0, 2 in A or B).
- Diagram: replaces the text block with the steps, the table of symbols stays.

**woken-but-the-box-is-empty** (A)
- Place: Pitfall 2 and Q5
- Idea: between the wake-up call and the moment the thread has the lock again, another one can take the item. So look again.
- Rests on: "A woken thread re-acquires the mutex before proceeding."
- Steps: 1 the box is empty, thread A waits and gives the lock back. 2 a producer puts in one item and calls A. 3 A wakes up, but must first get the lock. 4 thread B comes by, gets the lock first and takes the item. 5 now A has the lock. 6 with `if` it goes on and reaches into an empty box: error. 7 with `while` it looks again, sees nothing and waits. 8 the next item comes, A looks and takes it.
- Numbers: `example`.
- Diagram: none on the page.
- Same idea elsewhere: `java/concurrency` (wait and notify), `lld/concurrency_patterns/ProducerConsumer.md`.

**readers-never-leave-a-gap** (B)
- Place: Pitfall 4 and "Readers-Writers Problem" in section 6
- Idea: as long as one reader is still inside when the next one comes, the writer never gets in. Close the door for new readers as soon as a writer waits.
- Rests on: "Writer preference: once a writer is waiting, no new readers are admitted."
- Steps: 1 two readers are inside. 2 a writer comes and waits for zero. 3 one reader leaves, another comes in: the count goes 2, 1, 2, 1. 4 it never gets to 0. 5 with the rule: the writer waits, the door is closed for new readers. 6 the count goes 2, 1, 0. 7 the writer goes in alone. 8 it leaves, and all waiting readers go in together.
- Numbers: `example`.
- Diagram: none on the page.
- Same idea elsewhere: `lld/concurrency_patterns/ReadWriteLock.md`.

**both-step-aside-forever** (B)
- Place: Q12, livelock
- Idea: two threads that both give way at the same moment are as stuck as two that both wait, but they burn CPU time. A random pause breaks it.
- Rests on: "two threads each release their lock when they see the other is also trying to acquire both locks, then both try again simultaneously"
- Steps: 1 A takes lock 1, B takes lock 2. 2 each sees that the other lock is taken. 3 both give theirs back. 4 both try again at the same time: same picture. 5 again. Both cores show 100 percent and nothing is done. 6 now each one waits a random time: 3 ms and 11 ms. 7 A comes first, takes both and ends. 8 B comes and finds both free.
- Numbers: pauses are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `retries-spread-by-chance` (database list) for the random pause.

### Stills
- Section 3, semaphore: a row of 3 permits and a queue, next to a mutex with one key that carries the name of its owner. The difference "who may give it back" has only a table row.
- Section 7, PostgreSQL against InnoDB: two time lines from the start of the wait: InnoDB looks at once, PostgreSQL after 1 s (`deadlock_timeout`), the end is an abort with SQLSTATE 40P01 in PostgreSQL.

### Page faults
- Section 5: "4 processes, 3 resource types". The table has five, P0 to P4.
- Section 5: "It does not matter that no single process can be funded from the initial pot alone, what matters is that *some* process can". The two halves contradict each other. P1 and P3 can be paid from the first pot. It should say "not every process".
- Section 3: "deadlock possible <=> ME AND HW AND NP AND CW" and "impossible" are right for one direction only. With more than one instance of a resource a cycle need not be a deadlock, as section 2 says itself. The four conditions are necessary, not sufficient.
- Q3: PostgreSQL and MySQL "periodically scan for lock cycles", also "Low (periodic scan)" in section 8 and "timeout + retry" in section 4. Section 7 and Q10 say the opposite and are right: PostgreSQL looks once after 1 s of waiting, InnoDB at each wait.
- Section 14, diagram: the circular wait "only breaks when the 30s TTL expires". `acquire` has `timeout_seconds=10`, so it gives up after 10 s and returns False. `process_order_broken` does not look at the result and goes on without the lock. That is worse than a deadlock and is not said.
- Section 6: `detect_deadlock` is "O(V)". It starts with an empty `visited` for each process and forgets marks on the way back, so a chain without a cycle costs about V x V / 2 calls: 5,049 for 100. Keep one set of finished nodes.
- Section 9: a ReadWriteLock gives "parallel reads with no contention". Each reader changes the shared count, and in the page's own code takes `_lock` two times. For short work a plain lock is faster.
- Section 1: the classic problems are listed two times in one sentence.

## memory_models_and_concurrency_theory/memory_models_and_concurrency_theory.md
Uses `ring-buffer-goes-round` (from `linked_lists_stacks_and_queues`) for section 14. Pitfall 1 (false sharing) and MESI belong to `computer_architecture_and_memory_hierarchy`.
### Clips

**both-looked-before-the-news-arrived** (A)
- Place: "Store-Buffer Litmus Test" in section 5
- Idea: each core keeps its new value in a private tray for a moment and already looks at the other value. Both see the old one, which no order of the four steps can explain.
- Rests on: "each core buffers its own store before it drains to memory"
- Steps: 1 memory: x = 0, y = 0. Two cores, each with a small tray. 2 core 1 writes x = 1: it goes into its tray. 3 core 2 writes y = 1: into its tray. 4 core 1 reads y from memory: 0. 5 core 2 reads x from memory: 0. 6 now both trays are emptied: x = 1, y = 1, too late. Result 0 and 0. 7 again, with a fence between write and read. 8 the tray must be empty before the read. 9 at least one core now sees 1.
- Numbers: from the page.
- Diagram: adds to the text block. The list of six orders stays.
- Same idea elsewhere: `java/concurrency`, `rust/channels_atomics_and_shared_state`.

**address-given-out-before-the-house-is-built** (A)
- Place: "Publishing a Constructed Object" in section 5, block 1 in section 6 and the broken ring in section 14
- Idea: the reader finds the address and goes there, but the value is not there yet. Put the address out last, and all that was written before it is there.
- Rests on: "the publish (`instance = obj`) is reordered ahead of the constructor's field write"
- Steps: 1 the writer has two jobs: put 42 in the object, then hang out its address. 2 the machine may swap them: the address goes out first. 3 the reader sees the address and follows it. 4 the field is empty. 5 the 42 comes too late. 6 now with release: a line that nothing written before may cross. 7 first 42, then the address. 8 the reader reads the address with acquire and finds 42.
- Numbers: 42 from the page.
- Diagram: adds to the flowchart, which shows only the good case.
- Same idea elsewhere: `java/concurrency` (double-checked locking), `rust/channels_atomics_and_shared_state`, `lld/creational` singleton.

**odd-number-means-look-again** (A)
- Place: "Seqlock" in section 6 and Q14
- Idea: the reader takes no lock. It looks at the counter before and after. An odd or a changed number means that the two halves may not belong together.
- Rests on: "if it changed, or was caught mid-odd, the reader **retries** rather than blocking"
- Steps: 1 counter 4, values 1 and 10. 2 a reader notes 4 and reads the first value, 1. 3 a writer sets the counter to 5 and writes 2. 4 it writes 20 and sets the counter to 6. 5 the reader reads the second value: 20. It has 1 and 20, which never belonged together. 6 it looks at the counter again: 6, not 4. Throw away. 7 it starts again: 6, reads 2 and 20, still 6. 8 good. The writer did not wait at any point. In the test 4,000 reads needed 4,315 repeats.
- Numbers: rule y = 10 x, 4,000 and 4,315 from the page, single values are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `version-check-retry` (database list) is the same check before a write.

**same-address-other-story** (A)
- Place: Pitfall 2 and Q8, the ABA problem
- Idea: the top is again the same box, so the check says "nothing has changed". But the box below it is not the one from before.
- Rests on: "CAS only compares *identity*, and identity can repeat."
- Steps: 1 a stack A, B, C. Thread 1 wants to take A and notes: top A, next B. It falls asleep. 2 thread 2 takes A, then B. Both boxes are free. 3 it puts a new value in: the old box A is used again and lies on C. 4 thread 1 wakes up: is the top A? Yes. 5 it sets the top to B, a box that is free. 6 the new stack is wrong: B is on it and also in the free list. 7 again, with a number beside the top: 1. Each change adds one. 8 thread 1 compares A and 1 with A and 4: no. It starts again.
- Numbers: `example`. Do not copy the page's own run, see the page faults.
- Diagram: none on the page.
- Same idea elsewhere: `lld/concurrency_patterns/ConcurrencyProblemsToolkit.md`, `rust` atomics page, `deadlocks_and_synchronization` Q13 (link only).

**old-readers-keep-the-old-page** (A)
- Place: "RCU (Read-Copy-Update)" in section 4 and Q11
- Idea: the writer changes a copy and turns one pointer. Who is still reading the old version may finish, and only then is it thrown away.
- Rests on: "defers reclaiming the old copy until every reader that might still be traversing it has provably finished"
- Steps: 1 a pointer to version 1, two readers are in it. 2 the writer makes a copy and changes the copy. 3 it turns the pointer to version 2 in one step. 4 a third reader comes: it gets version 2. 5 readers one and two go on in version 1, it has not changed. 6 reader one is done. Version 1 stays. 7 reader two is done: nobody is left. 8 now version 1 is thrown away. One reader that sleeps would keep it, and all that comes after it, for ever.
- Numbers: `example`.
- Diagram: none on the page.
- Same idea elsewhere: `copy-on-write-tree`, `vacuum-frees-dead-rows` (database list), `rust` arc-swap, Linux pages in `devops/`.

**flag-changed-but-nobody-looks** (B)
- Place: "The compiler's half" in section 3
- Idea: the compiler sees that the loop never changes the flag, so it reads it one time before the loop. The change comes and nobody looks.
- Rests on: "compile `while (!stop) { do_work(); }` into `if (!stop) { while (true) { do_work(); } }`"
- Steps: 1 the loop as written: look at the flag, work, look, work. 2 the compiler asks: does this loop change the flag? No. 3 it moves the look in front of the loop. 4 the thread reads "false" one time and starts. 5 the other thread sets the flag to true. 6 the loop goes round and round. 7 with an atomic flag the look must stay inside. 8 next round it sees true and stops.
- Numbers: none.
- Diagram: none on the page.
- Same idea elsewhere: `java/concurrency` (`volatile`), it can be the owner.

**may-you-move-the-read-back-in-time** (B)
- Place: block 4 in section 6
- Idea: the same history is right or wrong, depending on whether you may slide an action past the clock.
- Rests on: "Is this history sequentially consistent?** Yes."
- Steps: 1 a time line with four boxes: write 1, read 1, write 2, read 1. 2 the last read began after write 2 had ended. 3 rule one, the clock counts: the read must stay behind write 2. It should give 2. Not allowed. 4 rule two, only the order inside each thread counts. 5 slide the last read to the left, past write 2. 6 thread one still has write 1 before write 2, thread two still has its two reads in order. 7 now all the values fit: allowed.
- Numbers: times 0 to 7 from the table.
- Diagram: none, only a table.
- Same idea elsewhere: `database/consistency_models_and_consensus`, `distributed_systems_theory`.

### Stills
- Section 3, "Progress Guarantees": four rows of three threads, one of them stopped: who still gets to the end in each class. Only a table now.
- Section 3, happens-before: two time lines with write, unlock, lock, read and the arrows of both kinds, and the long arrow that follows from them.

### Page faults
- Pitfall 2 and Q8: the forced run shows no damage at all. The stack is [10, 20, 3], thread 1 takes away the top, returns 10 and leaves [20, 3]. That is a correct `pop`. The text says that 10 was "silently dropped, with nobody having popped it", and it also says that T1 returned 10. The free list is last in, first out, so A always lies on B again. With the free list first in, first out and only one new value (20), the same code breaks (checked): T1 returns 20, the stack is [2, 3] and its top box is also in the free list.
- Section 4: "only `memory_order_seq_cst` needs the heavier `dmb`-based sequence" on AArch64, and "the gap between the two is a real, measurable barrier instruction". The usual mapping has LDAR and STLR for both, acquire/release and seq_cst, and no `dmb` (table of C++11 mappings of the University of Cambridge). The gain is only LDAPR in place of LDAR. The same claim is in Q4 and in "forces a full barrier".
- Section 4: "Java's `volatile` read/write pair is Java's name for acquire/release". `volatile` is stronger. JLS 17.4.4 puts all volatile actions in one total order. Acquire/release in Java is `VarHandle.getAcquire` and `setRelease`.
- Section 3 and Q13: a data race is "formally undefined", also for Java. The Java model gives rules for programs with races (JLS 17.4.8). Undefined behaviour is C, C++ and Rust.
- Section 4 and Q12, TSX: "current Intel hardware offers no path to it at all". Xeon processors kept it: Sapphire Rapids (January 2023) even added TSXLDTRK. The microcode that turns TSX off on Skylake to Coffee Lake is from June 2021, not from November 2019.
- Section 4 and Q12: HTM is "actually shipping and supported today" on POWER and Arm. The kernel has no TM feature for POWER10 and only emulates it for guests on late POWER9. Arm took TME out of its C language document ("Removed all references to Transactional Memory Extension").
- Section 4: "Intel then and removed the feature" is a broken sentence.
- Section 3: sequential consistency does not compose, and "this is exactly why TSO is weaker". The reason is the store buffer, as section 5 shows. In section 6 the history with one register is called a proof that it "does not compose". One object cannot show that.
- Section 3, table: obstruction-free, "Can one stalled thread block others?" "Yes". No: if one stands still, the others run alone and finish. The danger there is threads that run and disturb each other.
- Section 6 and Q7: the ring buffer in section 14 "is actually built on" CAS. It has no CAS, only a load and a store. It is also wait-free, while the page calls wait-free "rarely used".
- Section 6: a loser of the CAS can "retry against it". For consensus it does not try again, it takes the winner's value.
- Section 7: DynamoDB as an example of strict serializability. The AWS page on transactions promises "serializable isolation" only.

## computer_architecture_and_memory_hierarchy/computer_architecture_and_memory_hierarchy.md
### Clips

**one-fetch-brings-eight** (A)
- Place: "Demonstrating Cache Locality Impact" in section 6 and Pitfall 2
- Idea: the machine always fetches 64 bytes. Along the row you use all 8 numbers of a fetch, down the column only one.
- Rests on: "You never pay for one byte"
- Steps: 1 a table of numbers, in memory one long row. 2 read the first number: a line of 8 numbers comes. 3 the next 7 are already there. 4 the ninth: one more fetch. Counter: 1 fetch for 8 reads. 5 now down the column: the first read brings 8 numbers. 6 the next read is 32 KB away: one more fetch. 7 again and again, 7 of 8 numbers are never used. 8 before we come back for them, the line is gone. 9 13.5 ns against 101 ns for each read.
- Numbers: 64 B, 8 B, 32 KB, 2,097,152 and 16,777,216 fetches, 13.5 and 101.0 ns from the page.
- Diagram: none on the page, adds to the calculation.
- Same idea elsewhere: `arrays_strings_and_hashing` (2D arrays), `cuda` and `ml` pages on memory layout, `database` columnar pages.

**next-address-is-inside-the-box** (A)
- Place: "Hardware Prefetcher" in section 7 and Q "Why are linked lists often slower"
- Idea: with an array the machine can run ahead, because it knows where the next piece is. With a list the address of the next box is inside the box that is still on its way.
- Rests on: "you cannot know the address of node n+1 until you have loaded node n"
- Steps: 1 two rows of memory. Above an array, below a list with boxes all over. 2 the array: two fetches at +64 and +128. The machine sees the step. 3 it fetches the next lines before anyone asks. 4 the core reads without a stop. 5 the list: the core asks for box 1 and waits 100 ns. 6 only now it can read where box 2 is. 7 it asks and waits again. 8 one million boxes: 100 ms, one million numbers in an array: 6 ms.
- Numbers: 100 ns from the page, 100 ms and 6.25 ms from `linked_lists_stacks_and_queues`.
- Diagram: none on either page.
- Same idea elsewhere: `linked_lists_stacks_and_queues` uses it.

**one-writes-all-other-copies-die** (A)
- Place: "MESI Protocol Walkthrough" in section 6
- Idea: many cores may have the same line to read, but to write it a core must first make all other copies worthless.
- Rests on: "a core that wants to write a line must first invalidate all other copies"
- Steps: 1 core 0 reads a line, value 42: it is the only one, letter E. 2 core 1 reads it too: both have S. 3 core 1 wants to write. It calls: throw your copy away. 4 core 0: I. Core 1: M, value 99. 5 the memory still has 42. 6 core 0 wants to read: its copy is dead. 7 core 1 hands over 99, and memory gets it too. 8 both have S again.
- Numbers: 42 and 99 from the code.
- Diagram: adds to the state diagram, which has no second core.
- Same idea elsewhere: `memory_models_and_concurrency_theory`.

**two-counters-on-one-line** (A)
- Place: "Cache Line and False Sharing" in section 5, Pitfall 1, section 14
- Idea: two threads never touch the same number, but their numbers lie on one line, and the line can be written by one core only. So it goes back and forth.
- Rests on: "Every write by Thread 0 invalidates Core 1's copy, and vice versa."
- Steps: 1 one line of 64 bytes with counter a and counter b. 2 core 0 adds to a: the line comes to core 0. 3 core 1 adds to b: the line must go to core 1. 4 core 0 adds to a: back again. 5 both cores wait more than they work. 6 now put 56 empty bytes behind each counter. 7 each core has its own line and keeps it. 8 both count without a pause. Measured: 0.231 s against 0.068 s.
- Numbers: 0.231 and 0.068 s from the C test in `memory_models_and_concurrency_theory`.
- Diagram: replaces the lower half of the text block.
- Same idea elsewhere: `memory_models_and_concurrency_theory` Pitfall 1, `java/concurrency` (LongAdder), `rust` atomics page.

**wrong-guess-empties-the-belt** (A)
- Place: "CPU Pipeline" in section 5 and "Branch misprediction" in section 12
- Idea: the belt must be filled before the answer of a question is known. So the core guesses, and a wrong guess throws all the work behind it away.
- Rests on: "The CPU has been executing instructions on the wrong path speculatively; when the branch resolves, the pipeline is flushed"
- Steps: 1 a belt with four stations, one instruction in each: four at the same time. 2 a branch comes on the belt: go left or right? The answer comes only at station three. 3 the core guesses left and puts the next ones on the belt. 4 the answer: left. Nothing lost. 5 next time it guesses left again. 6 the answer: right. All behind it goes in the bin. 7 the belt fills again from the front: about 15 empty steps on a real core. 8 sorted data: wrong guess at one place only. Mixed data: every second time.
- Numbers: 4 stations, 15 cycles, 50 percent from the page.
- Diagram: adds to the pipeline text block.

**others-pass-the-waiting-load** (B)
- Place: Q "What is out-of-order execution"
- Idea: one instruction waits for memory. The ones behind it that do not need its result go first, but all leave in the old order.
- Rests on: "regardless of program order"
- Steps: 1 six instructions in a row. The first loads from memory: 300 cycles. 2 number two needs its result: it must wait. 3 three, four and five do not: they run now. 4 six needs five: it runs after five. 5 all results wait in a list with places one to six. 6 the load is back. 7 number two runs. 8 now all leave the list in order one to six.
- Numbers: 300 cycles for DRAM from section 2, the rest is `example`.
- Diagram: none on the page.

**small-tiles-stay-close** (B)
- Place: "Loop tiling" in section 13
- Idea: go through the table in small tiles, so that all the work on a tile is done while it is still in the cache.
- Rests on: "tile the matrix into B×B blocks"
- Steps: 1 a large table and a small cache with room for 4 lines. 2 pass one goes through whole rows: old lines fall out. 3 pass two needs the first lines again: fetch all again. 4 count the fetches. 5 now a tile that fits. 6 pass one on the tile, pass two on the tile: all still there. 7 next tile. 8 half the fetches with two passes.
- Numbers: `example`.
- Diagram: none on the page.
- Same idea elsewhere: `cuda` matrix pages.

### Stills
- Section 8, three levels in the AMAT calculation: 1,000 reads as a flow: 950 end in L1, 30 in L2, 15 in L3, 5 in DRAM. It shows "local" and "global" miss rate at one look.
- Section 4, 2-bit counter: four states in a row with arrows for taken and not taken. A loop that ends one time costs one wrong guess, with the 1-bit form two.
- Pitfall 3, first touch: two sockets with their memory, the main thread touches all pages on socket 0, the workers of socket 1 pay 200 to 300 ns for each read.
- Section 5, data hazard: ADD and SUB on the clock grid, one time with two empty boxes, one time with an arrow from EX to EX. The text block names it but does not draw it.

### Page faults
- Q on latency numbers: "DRAM is ~1000x faster than HDD". By its own numbers (100 ns and 10 ms) it is 100,000 times. 1,000 is the NVMe SSD. The Short line says that each level is "about an order of magnitude apart": L3 to DRAM is 2.5 times, DRAM to SSD 1,000 times.
- Section 5: "a miss all the way to disk is roughly five orders of magnitude slower than an L1 hit". That is the SSD. The hard disk is seven.
- Section 8, table: 99% hits and "~1,000" misses in 1M operations do not fit, 1% is 10,000. A step of one cache line also has 99%, but each such read touches a new line, so without the prefetcher every one misses. And section 6 gives 12.5% misses and 13.5 ns for the same row by row walk that has 1% and 2.00 ns here.
- Q on out-of-order execution (also its Short line): "an L3-miss load is pending (~130 cycles)". 130 cycles is an L3 hit in section 2. A miss goes to DRAM, about 300.
- Section 13: a tenth of the misses in a function with 1% of the time "yields a 0.1% total speedup". It is up to 0.9%.
- Section 14: each thread should have its own slot, but `RouteCounter` is indexed by route. Two threads with the same route write the same number, so padding does not help and counts can be lost. It needs one slot for each thread and route.
- Section 7: "`spinlock_t` and per-CPU variables are explicitly padded to 64 bytes". `spinlock_t` has no alignment in `include/linux/spinlock_types.h`. The structures around hot locks use `____cacheline_aligned_in_smp`.
- Section 14, question 3: `@Contended` on AQS internals, "the state field is explicitly isolated". `AbstractQueuedSynchronizer.java` has no `@Contended` in OpenJDK.
- Section 14, question 3: `threading.Lock` "wraps a `pthread_mutex_t`". Since Python 3.13 CPython uses `PyMutex`, one byte.
- Section 5, NUMA diagram: two cores share one L2. Section 3 says L2 is "per core".
- Section 6: the benchmark uses a list of lists of Python integers. There a line holds 8 pointers, and the numbers are somewhere else, so the calculation with `int64` is not about this code. The NumPy code in Pitfall 2 is the right one.
- Section 13: sorted arrays with binary search have "excellent spatial locality". The first jumps of a binary search go far, only the last few stay in one line.

## character_encoding_deep_dive/character_encoding_deep_dive.md
### Clips

**bits-take-the-free-seats** (A)
- Place: "UTF-8" in section 4 and block 6.1
- Idea: the number of the letter is cut in pieces, and the pieces go into the free places of a fixed frame. The first byte says how many bytes belong together.
- Rests on: "the lead byte announces the total length in unary, and every byte after it wears a `10` badge"
- Steps: 1 the letter 中 has the number 4E2D, that is 15 bits. 2 a frame for one byte has 7 free places: too small. 3 two bytes, 11 places: too small. 4 three bytes, 16 places: fits. 5 put one 0 in front, now 16 bits. 6 cut them 4, 6, 6. 7 each piece goes into the free places of its byte. 8 read the bytes: E4 B8 AD.
- Numbers: all from the page.
- Diagram: replaces the text block "Walk one example" if the budgets stay.
- Same idea elsewhere: `python/strings_bytes_encoding_and_regex`, `point-moves-to-the-first-one` (number systems) has the same kind of frame.

**same-bytes-two-readers** (A)
- Place: "Decoding Errors and Mojibake" in 6.6
- Idea: the bytes are right all the time. One reader takes two of them together, the other takes each one alone and is happy with it.
- Rests on: "Latin-1 path never raises an error, which is exactly why mojibake propagates silently"
- Steps: 1 five bytes come: 63 61 66 C3 A9. 2 two readers start, UTF-8 above, Latin-1 below. 3 c, a, f: both agree. 4 C3: the upper reader sees 110 in front, "two bytes". It waits for the next one. 5 C3 and A9 give é. 6 the lower reader says: C3 is Ã. 7 and A9 is ©. 8 above "café", below "cafÃ©", and no error on either side.
- Numbers: from the page.
- Diagram: adds to the flowchart.
- Same idea elsewhere: `python/strings_bytes_encoding_and_regex`, `java/strings_and_text`.

**turned-round-and-torn-apart** (A)
- Place: Pitfall 1 and "Four Ways to Measure the Length" in section 5
- Idea: what you see as one sign can be many parts. Turn the parts round one by one and the picture breaks. Turn the whole groups.
- Rests on: "reversing by code point splits any character built from more than one code point"
- Steps: 1 the word café, written as c, a, f, e and a loose accent. 2 the parts go apart: five parts, four signs. 3 turn the five parts round: the accent comes first and has no letter. 4 a thumb with a skin tone: two parts. 5 turned round: a colour box and a yellow thumb. 6 now draw a frame round each sign first. 7 turn the frames, not the parts. 8 é, f, a, c, and the thumb is whole.
- Numbers: 5 parts and 4 signs from the code.
- Diagram: none on the page.
- Same idea elsewhere: `python/strings_bytes_encoding_and_regex`.

**one-smile-makes-three-messages** (B)
- Place: "SMS segment limits" in section 7
- Idea: one sign that is not in the small alphabet makes all the other letters wider too.
- Rests on: "The alphabet switch is all-or-nothing across the *entire* message"
- Steps: 1 one SMS is a box of 140 bytes. 2 each letter takes 7 bits: 150 letters fit in one box, limit 160. 3 add one smiling face. 4 now every letter needs 16 bits: all of them grow. 5 the text runs out of the box. 6 more than one box: each one gives 6 bytes for its number, 67 places are left. 7 three boxes, three times the price. 8 a curly quote does the same.
- Numbers: from the page.
- Diagram: adds to the calculation.

**jump-in-and-walk-back** (B)
- Place: "Self-synchronizing" in 4.3 and Q13
- Idea: open the stream anywhere. If the byte starts with 10, go back until one does not.
- Rests on: "scanning backward at most 3 bytes always reaches the start of the current character"
- Steps: 1 a row of bytes, each with its first bits in colour. 2 jump in at a random place: 10. 3 one back: 10. 4 one back: 1110, a start. 5 from here all can be read. 6 below the same with Shift-JIS: byte E9. 7 is it a first or a second half? Both are possible. 8 it must go back to the start of the text.
- Numbers: E9 from the page, the row is `example`.
- Diagram: none on the page.

### Stills
- Section 5, plane map: 17 boxes with the part that is taken: plane 0 85%, 1 44%, 2 94%, 3 20%, 14 under 1%, planes 15 and 16 private (counted with Unicode 17, the page uses 18). The text map gives only names.
- Section 6.3: é as one part and as two parts, with the arrows NFC and NFD, and the ligature with the one way arrow of NFKC.

### Page faults
- Section 5: "Sixteen of the seventeen planes are almost entirely unassigned". Plane 2 is 94% full, plane 1 44%, planes 15 and 16 are private use, not free.
- Section 7, Q18 and table in 8: "HFS+ and APFS store filenames normalized to NFD". Apple's APFS FAQ: APFS "preserves both case and normalization of the filename on disk". Only HFS+ changes the name. Linux file systems and Git do not "treat NFC as canonical", they compare bytes.
- Section 7: the 2017 domain attack is described as one Cyrillic letter in a Latin name and "mixed-script". The author's page says the opposite: browsers already hid that form, and `аррӏе.com` worked because all its letters are Cyrillic.
- Section 9 and Q17: NFKC/NFKD as a tool against look-alike letters. NFKC leaves Cyrillic а (U+0430) as it is. Only the UTS #39 data helps.
- Section 14: "Why is the fixed column 128 bytes". `VARCHAR(128)` in MySQL counts characters, not bytes. It is also too small for its own rule: 32 family emojis are 224 code points.
- Section 14: uniqueness by SELECT and then INSERT. Two requests at the same time both find nothing. It needs a UNIQUE index.
- Section 5: emoji are "the one workload where UTF-8's compactness argument inverts". Chinese, Japanese and Korean text is 3 bytes in UTF-8 and 2 in UTF-16.
- Section 8, table: self-sync is "No" for UTF-16 and "Yes" for UTF-32. High and low surrogates never overlap, so by code units both are "Yes", and by single bytes both are "No".
- Section 7: UCS-2 "2 bytes per character" and `151 / 67`. The emoji takes two units, so it is 152. The result, 3 parts, stays.
- Q5: "UTF-16 was originally designed as a fixed 16-bit encoding". That was UCS-2. UTF-16 is the form with surrogate pairs.
- Section 3: "Only Python 3's `str` iterates by true code points". Rust `chars()` and Go `range` do it too.

## cryptography_fundamentals/cryptography_fundamentals.md
Uses `same-switch-twice-does-nothing` (from `number_systems_and_bit_manipulation`) for XOR.
### Clips

**two-secrets-one-key** (A)
- Place: "Diffie-Hellman Key Exchange" in 4.5 and section 5
- Idea: each side mixes in its own secret. The order does not matter, so both end with the same number, and the one who listens lacks both secrets.
- Rests on: "Two parties (Alice and Bob) agree on a shared secret without ever transmitting it"
- Steps: 1 both know p = 23 and g = 5, and so does the listener. 2 Alice picks 6, Bob picks 15. Nobody else sees that. 3 Alice sends 5^6 mod 23 = 8. 4 Bob sends 5^15 mod 23 = 19. 5 the listener writes down 8 and 19. 6 Alice takes 19^6 mod 23 = 2. 7 Bob takes 8^15 mod 23 = 2. 8 the same number. The listener would have to try all powers, and with a real p there are too many.
- Numbers: `example`, computed.
- Diagram: adds to the sequence diagram, which has letters only.
- Same idea elsewhere: `networking_fundamentals` (TLS), `hld/security_and_auth`, `backend/tls_and_https`.

**same-noise-twice-gives-it-away** (A)
- Place: Pitfall 3 and Q on nonces
- Idea: the text hides under noise made from key and nonce. Use the same noise two times, lay both results on each other, and the noise is gone.
- Rests on: "C1 XOR C2 = P1 XOR P2"
- Steps: 1 a small picture of a letter A, and a square of noise. 2 A plus noise: only noise to see. 3 a second picture, B, with the same noise: only noise to see. 4 the attacker lays the two results on each other. 5 the noise is the same in both, so it cancels. 6 A and B are there, one on the other. 7 now with a new nonce for each message: two different squares of noise. 8 lay them on each other: still noise.
- Numbers: `example` bitmap, the rule is from the page.
- Diagram: none on the page.
- Same idea elsewhere: `rust` and `java` crypto pages, `backend/backend_security_owasp`.

**early-no-gives-the-letter-away** (A)
- Place: Pitfall 2 and 6.5
- Idea: the check stops at the first wrong letter, so a slower "no" means one more letter is right.
- Rests on: "returns early! timing varies with match length"
- Steps: 1 the secret is hidden, the attacker tries X... 2 the check looks at letter one: wrong, stop. Short time. 3 he tries all first letters: one of them takes a little longer. 4 so s is right. 5 now the second letter in the same way. 6 letter after letter. With 19 places it is 19 small searches, not one huge one. 7 now the check always looks at all letters. 8 each "no" takes the same time, he learns nothing.
- Numbers: 19 letters from the code, times are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `backend/backend_security_owasp`.

**go-on-where-the-hash-stopped** (A)
- Place: Pitfall 4 and 4.4 (HMAC)
- Idea: the result of SHA-256 is its full inner state. Who has the result can put it back in the machine and go on, without the key.
- Rests on: "SHA-256 internal state after processing message m is exactly H(key || m)."
- Steps: 1 a machine takes blocks and changes its state: key, message, padding. 2 the last state goes out as the MAC. 3 the attacker does not know the key, but he has the last state. 4 he loads it in his own machine. 5 he adds one block: "&admin=true". 6 out comes a MAC that is right for the longer message. 7 now HMAC: a second machine with the key takes the first result in. 8 what goes out is not the state of the first one. He cannot go on.
- Numbers: none, the added text is `example`.
- Diagram: adds to the HMAC flowchart, which shows how it is built but not the attack.

**one-letter-changes-half-the-bits** (B)
- Place: "Avalanche Effect" in section 3 and 6.1
- Idea: a small change in the input spreads round by round until half of all bits are different.
- Rests on: "Changing a single bit in the input produces approximately half the output bits flipping"
- Steps: 1 two texts that differ in the last sign only: "!" and ".". 2 two squares of 256 bits, equal at the start. 3 rounds 1 to 3: no difference yet, the changed word is not in. 4 round 4: 6 bits. 5 round 5: 37. 6 round 6: 72, round 7: 110. 7 round 8: 145, more than half. 8 from here on it stays near 128. After 64 rounds 126 of 256.
- Numbers: `math`, computed with the page's two texts.
- Diagram: adds to the "Hash Function Flow" flowchart.

**one-list-opens-many-doors** (B)
- Place: 4.6 and Q on salt
- Idea: without a salt one prepared list fits all users. With a salt each user needs a list of his own, and it can only be made after the theft.
- Rests on: "attacker must compute H(salt + \"password123\") separately for each row"
- Steps: 1 before the theft: a list of a million passwords with their hashes. 2 the stolen table: five users, two have the same hash. 3 one look in the list: both are open. 4 the others too. 5 now each user has a random salt in the row. 6 the same password gives two different hashes. 7 the list fits nobody. 8 the attacker starts from zero for each row.
- Numbers: `example`.
- Diagram: adds to the "Password Storage Evolution" flowchart.

**square-and-take-the-rest** (B)
- Place: "Walk one example" in 4.3 (RSA)
- Idea: four squarings and one multiplication reach the power 17, and the rest after 3233 keeps every number small.
- Rests on: "Square-and-multiply, reducing mod 3233 at every step"
- Steps: 1 65^17 has 31 digits. 2 square 65: 4225, rest 992. That is 65^2. 3 again: 1232, 65^4. 4 again: 1547, 65^8. 5 again: 789, 65^16. 6 17 is 16 + 1: take 789 and 65. 7 the rest is 2790: the secret text. 8 back with d = 2753 in the same way: 65.
- Numbers: from the page.
- Diagram: adds to the text block.

**stolen-key-opens-nothing-old** (B)
- Place: Q on forward secrecy
- Idea: if each session has its own throwaway key, the key that is stolen later does not open the recorded sessions.
- Rests on: "each session used a unique ephemeral ECDH private key that no longer exists"
- Steps: 1 a spy records three sessions, he cannot read them. 2 the old way: each session key travels locked with the server's long-term key. 3 a year later that key is stolen. 4 all three recordings open. 5 the new way: both sides make a fresh pair for each session. 6 they throw it away at the end. 7 the long-term key only signs. 8 it is stolen: the recordings stay closed.
- Numbers: none.
- Diagram: none on the page.
- Same idea elsewhere: `networking_fundamentals`, `backend/tls_and_https`.

### Stills
- 4.2, ECB: one picture with large even areas, next to ECB (the shape is still there) and GCM (noise). The table only says "identical blocks".
- 4.1 and Q on the birthday paradox: `xychart-beta`, chance of a pair over the number of people, 50% at 23.
- Section 13, envelope encryption: data, data key, key in the HSM, as boxes in boxes. Only text now.

### Page faults
- Section 14, `authenticate`: for an unknown user it runs `hash` and then `verify`, two times PBKDF2. A known user costs one. So an unknown name takes twice as long and can be found by timing. Keep one ready dummy hash and only verify.
- GPU numbers disagree: SHA-256 has 1 billion a second (table in 8, Q1, the code "RTX 4090"), 10 billion (diagram in 5, table in 14), and "4x RTX 4090: 10 billion". The hashcat benchmark for one RTX 4090 gives 22 billion for SHA-256, 164 for MD5, 51 for SHA-1.
- Same place: "~1,000 PBKDF2-600k/sec". The same benchmark has 8.87 million a second at 999 iterations, about 14,800 at 600,000. So PBKDF2 is ten times weaker than bcrypt at cost 12 (about 1,400), not equal.
- Section 7, LinkedIn: bcrypt cost 10 allows "~100,000 guesses per second". Cost 12 has 1,000 on this page, and cost 10 is only four times faster.
- 4.3, section 8 and Q: "RSA-2048 decryption ~10 ms" and ECDH "100x faster". OpenSSL on this Mac signs 3,178 times a second, 0.3 ms.
- 4.7: "signature = encrypt(private_key, hash(message))". That fits textbook RSA only. ECDSA and Ed25519, the page's own first choice, encrypt nothing.
- Section 5 and 7, TLS 1.3: AES-256-GCM together with HMAC-SHA256. The suite is `TLS_AES_256_GCM_SHA384` (RFC 8446). There are also no "encryption and MAC keys", only a key and an IV for the AEAD.
- Q on the tag: "essentially an HMAC over the ciphertext". It is GHASH, a sum with a key, and it breaks when a nonce is used twice. An HMAC would not.
- Pitfall 3: "In 2012, TLS BEAST attack exploited IV reuse". It was shown in September 2011 and uses an IV that can be known before, the last block of the record before.
- 4.3: "five squarings handled an exponent of 17". The block above has four and one multiplication.
- 4.8: "Three of the four published standards". Three are published, FIPS 203, 204 and 205, and two of them rest on lattices.
- 4.6 and 13: pre-hash with SHA-256 before bcrypt. The raw digest can hold a zero byte, and bcrypt stops there. Encode it (base64) first. The Q on the cost factor says "a base64-encoded pre-hash must be SHA-256'd first", which is the wrong way round.
- 4.6 and 13: bcrypt "silently" cuts at 72 bytes. The Python package `bcrypt`, named in section 11, raises a `ValueError` for longer input (its README).
- Section 7, AWS SigV4: "This prevents replay attacks". AWS says that a request must arrive within five minutes, so it only limits them.
- Section 7, Signal: "X3DH" and "Double Ratchet" only. Signal has a post-quantum ratchet (SPQR) since October 2, 2025.
- See Also: "OWASP A02 Cryptographic Failures". Section 2 has the right one for 2025, A04.
- Section 5, "Password Storage Evolution": the box "CORRECT" names PBKDF2 and bcrypt. Argon2id, the default choice of the text, is missing.
- Section 8: "a seven-order-of-magnitude drop" fits MD5 to bcrypt. SHA-256 to bcrypt is six.

## database_and_storage_fundamentals/database_and_storage_fundamentals.md
Uses `lost-update-last-item`, `log-first-crash-replay`, `two-phase-commit-blocks`, `btree-range-walk`, `mvcc-which-version` (all from `database`) and `btree-split` (built). `lost-update-last-item` fits Pitfall 1, Pitfall 3 and section 14. This page is a primer, so most ideas have their clip there.
### Clips

**each-level-reaches-a-hundred-times-more** (A)
- Place: 6.3, "Each level multiplies your reach by the fanout"
- Idea: one more level of the index gives a hundred times more rows for one more read, so a huge table costs only one or two reads more than a small one.
- Rests on: "Each level multiplies your reach by the fanout, so capacity grows as `fanout^height`"
- Steps: 1 one page with 100 entries. It leads to 100 rows. 2 put a level below: 100 pages, 10,000 rows. The camera moves back. 3 one more: 1 million rows. 4 one more: 100 million. 5 now look for one row: the search touches one page in each level, four in all. 6 the top two levels are always in memory. 7 so only the last one or two are real reads. 8 a billion rows: one more level, one more page.
- Numbers: from the page (100, 10,000, 1,000,000, 100,000,000, 10,000,000,000).
- Diagram: adds to the table of powers.
- Same idea elsewhere: `database/indexing_deep_dive`.

**few-rows-jump-many-rows-read-on** (A)
- Place: section 9, "Stated plainly" on selectivity
- Idea: the index jumps to a new page for each row, the full read goes straight through. After a few percent of the rows the jumps take longer.
- Rests on: "past a few percent, jumping around the heap costs more than reading the whole thing straight through"
- Steps: 1 a table as a long row of pages, two readers above it. 2 one row wanted: the index jumps to it, done. The other one still reads. 3 10,000 rows: many jumps, 40,100 on the meter. The straight reader needs 200,000. 4 500,000 rows: the jumper goes back and forth, 2,005,000. 5 the straight reader still needs 200,000, it is the same for any question. 6 the two meet at 0.5% on a hard disk. 7 with an SSD a jump is cheaper: they meet at 1.8%. 8 so an index on yes or no is never used.
- Numbers: from the page.
- Diagram: adds to the cost table.
- Same idea elsewhere: `database/sql_query_optimization` (chart of the same crossover, planned as a still).

**one-address-in-many-rows** (B)
- Place: 4.4 and section 2, "write each customer's address once"
- Idea: a fact that is written in many rows must be changed in all of them. Miss one and the table disagrees with itself.
- Rests on: "Possible (update one copy, miss another)"
- Steps: 1 a table of orders, the department name stands in each row. 2 the name changes. 3 one row after the other is changed. 4 one is missed. 5 now the same department has two names. 6 split it: one small table with the name, the rows keep only the number. 7 one change, all rows follow.
- Numbers: none, the rows are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `database/schema_design_and_normalization` (no clip there for it).

### Stills
- 5.2: draw the B+Tree new, see the faults. Root, three inner pages, each with several leaves, leaves linked, one lookup marked.
- 4.1: the three anomalies as three small time lines side by side (dirty, non-repeatable, phantom). Only the second one is drawn now.

### Page faults
- Section 14, the broken demo does not break. I ran it five times: one user "booked", one "failed", "Overbooking: False". `CHECK (tickets_left >= 0)` stops the second one. The metrics table says "2 of 2 appear to succeed". Take the CHECK out of the broken version, or start with 2 users and a plain write of the value read before.
- 6.2: "In SQLite (serializable), the second read is blocked until T2 finishes". The code opens no transaction for the reads, so the second read gives 900 and the demo prints "Anomaly present: True". Checked with the same calls.
- 4.6 and 5.3: the record is "written and fsynced before the data page is modified". The page in memory changes at once. The rule is that the log is on disk before the changed page is written to disk, and before the commit is answered (PostgreSQL manual, "Write-Ahead Logging").
- 7.1: "the WAL lets PostgreSQL roll back the partial state on restart". PostgreSQL only plays forward. Rows of a transaction without a commit mark stay in the table and nobody sees them. The Q on uncommitted data tells the undo story for all databases, too.
- Q on Read Committed: "write-write conflicts still abort one transaction". In PostgreSQL the second one waits and then "proceeds with its operation using the updated version of the row".
- Q on deadlocks: PostgreSQL "aborts the transaction with the lowest cost". The manual: "Exactly which transaction will be aborted is difficult to predict". The check also runs once after a wait of `deadlock_timeout`, not all the time.
- Q on the buffer pool: 95% hits give "~0.2 µs". The page's own function gives 20.4 µs, because the misses count. `pg_stat_bgwriter` does not show hits, that is `pg_stat_database`.
- Q on WAL: a log write of "0.1 to 1 ms" is "far faster" than a page write of "100 to 500 µs". These are the same size. The gain is one flush for many pages and many commits.
- 4.2: `ROLLBACK TO SAVEPOINT after_debit` and then `COMMIT` keeps the debit without the credit. The money is gone. Bad example for "all or nothing".
- 5.2: each inner page has three keys but only one leaf, and the leaf has the same keys. That is no B+Tree.
- 5.1: "three orders of magnitude at each tier". From NVMe (100 µs) to HDD (10 ms) it is two.
- 4.3: BIGINT entry 16 B gives 509, INT entry 20 B gives 407, so the wider key has the larger fanout. With the 4-byte line pointer both are 20 B and 407. Then 10 million rows need three levels, not four.
- 7.2: InnoDB takes the snapshot "when T1 begins". It takes it at the first plain read, unless `WITH CONSISTENT SNAPSHOT` is used.
- Section 9: "high fanout B+Trees have relatively low write amplification". One small change writes a full page, so it is high. That is the reason for LSM trees.
- fsync times differ: SATA 5 to 10 ms, 2 ms in the code, 1 to 5 ms in the Q; HDD 10 to 20 and 5 to 20 ms.

## discrete_math_for_engineers/discrete_math_for_engineers.md
Uses `square-and-take-the-rest` (from `cryptography_fundamentals`) for 6.6. The example here, 5^11 mod 13 = 8, is smaller and could be the one to draw.
### Clips

**step-of-four-misses-twelve-boxes** (A)
- Place: "From n+1 Pigeons to Overloaded Hash Buckets" in section 5, 6.6 and section 14
- Idea: keys that go up by 4 always land on the same 4 of 16 boxes. With 17 boxes each round starts one box further and all boxes fill.
- Rests on: "`gcd(4, 16) = 4` collapses every key's residue to a multiple of 4"
- Steps: 1 a ring of 16 boxes. Key 0 falls in box 0. 2 keys 4, 8, 12 fall in 4, 8 and 12. 3 key 16 goes round and falls in box 0 again. 4 all 64 keys: four boxes have 16, twelve are empty. 5 the same keys, a ring of 17 boxes. 6 0, 4, 8, 12, 16, and then 20 falls in box 3. 7 each round starts one box earlier, so new boxes get hit. 8 the end: 13 boxes have 4, four boxes have 3.
- Numbers: from the page and its two charts.
- Diagram: replaces the two bar charts (all counts fit).
- Same idea elsewhere: `arrays_strings_and_hashing`, `java` (HashMap), `hld/consistent_hashing`.

**each-new-one-meets-all-before** (A)
- Place: 6.4, "Pigeonhole vs. the Birthday Bound"
- Idea: a new key is compared with all keys that are there. The pairs grow much faster than the keys, so a double comes early.
- Rests on: "1.1774 × √N"
- Steps: 1 365 days as a wall of small boxes, one person comes in: no pair. 2 the second one: one line between them, one pair. 3 the fifth: ten lines. 4 the tenth: 45 lines. 5 the 23rd: 253 lines. The chance of a double is over one half. 6 the sure thing comes only at person 366. 7 now the same for a 32-bit hash: 4.3 billion boxes, half a chance at 77,162 keys.
- Numbers: 77,162 and 4,294,967,297 from the page. 365, 23, 253 and 50.7% are `math` (1.1774 x root of 365 = 22.5).
- Diagram: adds to the pigeon sketch, which shows only the sure case.
- Same idea elsewhere: `cryptography_fundamentals` (Q on the birthday paradox), `hld/unique_id_generation`, `probabilistic_and_streaming_structures`.

**first-pick-decides-if-they-meet** (B)
- Place: 6.7, "WHY 2/(d+1)"
- Idea: two values are compared only when one of the two is picked before any value between them.
- Rests on: "the FIRST of those d+1 elements chosen as a pivot decides everything"
- Steps: 1 ten values in a row, two of them marked, three stand between. 2 a pick far outside: both go to the same side, nothing decided. 3 a pick between them: one goes left, one goes right. They never meet. 4 back: one of the two is picked. It is compared with all others, so with the other one too. 5 five values could be first, two of them are good: 2 of 5. 6 neighbours: 2 of 2, always. 7 far apart, 99 places: 2 of 100.
- Numbers: from the page (0.40 at d = 4, 1.00, 0.02).
- Diagram: none on the page.
- Same idea elsewhere: `sorting_and_searching`.

**three-below-holds-me-up** (B)
- Place: 6.2, coins of 3 and 5
- Idea: each amount stands on the one that is three below. Three good starts carry all the others.
- Rests on: "(k+1)−3 is formable — add one more 3-cent coin to reach k + 1"
- Steps: 1 a row of amounts from 0 to 16, all dark. 2 light 8 = 3 + 5, 9 = 3 + 3 + 3, 10 = 5 + 5. 3 11 looks three back: 8 is lit, so 11 lights with one more coin. 4 12 from 9, 13 from 10. 5 14 from 11, and so on without end. 6 7 looks at 4 and at 2, both dark. It stays dark. 7 take away 10: 13, 16, 19 have nothing to stand on. One start is not enough.
- Numbers: from the page. Step 7 is `math` (5 + 5 taken away as a start only).
- Diagram: adds to the "Strong Induction" flowchart.

**two-colours-clash-on-an-odd-ring** (B)
- Place: 6.8, `is_bipartite`
- Idea: colour the neighbours in turn. On a ring with an even number the ends fit, on an odd ring two of the same colour meet.
- Rests on: "Alternating colors around it always clashes"
- Steps: 1 a ring of six. The first one is blue. 2 its two neighbours get orange. 3 their neighbours blue. 4 the last one gets orange from both sides. It fits. 5 a ring of five. 6 blue, two orange, two blue. 7 these two blue ones are neighbours: clash, not possible.
- Numbers: `example`.
- Diagram: none on the page.
- Same idea elsewhere: `dsa_patterns/graph_traversal`.

### Stills
- Section 3: two overlapping circles for union, intersection and difference with 1, 2, 3, 4, 5 from the page.
- 6.8: K4 and the 7-vertex tree as drawings, with the degree in each vertex. Only text now.
- Section 14: load per server as a hump around 10,000 with the fullest server marked, see the faults.

### Page faults
- 6.6, section 7, 8, 14 and Q on prime sizes: Java's `h ^ (h >>> 16)` is said to repair the clustering of multiples of 4 and of aligned pointers. It does not. The keys are below 65,536, so the shifted part is 0. The page's own 64 keys still use 4 of 16 boxes (I ran it). The comment in `HashMap.java` says that it helps hashes that differ only in the high bits. For step-4 keys a multiply or a better hash is needed. Numbers that go up by one are the best case for a mask, not a bad one.
- Section 14, point 1 and 2: 10,000 keys is the average, and it is given as the answer to "how many keys must each server be provisioned for". Half of the servers hold more. With an even hash the fullest of 1,000 servers has about 10,325 (spread is about 100, simulated).
- Section 14: N = 1,000 is "safe" in the text, only 1,024 is called weak. 1,000 can be divided by 4 as well, so step-4 keys reach only 250 servers.
- Section 14, last chart: "within 6% of the theoretical pigeonhole floor". For 64 keys and 17 boxes the floor is 4, and the fullest box has 4. It is on the floor.
- 6.7 and the Q: "no adversarial worst-case input". The code puts equal values on one side. 1,000 equal values cost 499,500 comparisons (I ran it), as bad as it gets.
- Section 7, PostgreSQL: exhaustive "up to" 12 tables. `geqo_threshold` starts the genetic search "with at least this many", so the full search ends at 11. `join_collapse_limit` (8) stops it earlier for written JOINs.
- 6.6: "never exceeds 10 digits at any point". The product before the reduction has up to 18 digits. In Java or C that needs a 64-bit type.
- Pitfall 5: "In Java, the idiomatic fix is identical". Java has `Math.floorMod(hash, n)`.
- Section 7, Git: "experimental" SHA-256 since 2.29. Git's `BreakingChanges` file makes "sha256" the default for new repositories in Git 3.0. Check the state at the time of the edit.

## distributed_systems_theory/distributed_systems_theory.md
Uses `lock-pause-fencing-token` (`hld`) for Pitfall 3 and section 14, `last-write-wins-clock-skew` and `hybrid-clock-keeps-order` (`database`) for Pitfall 1, `spanner-waits-out-the-doubt` (`database`) for TrueTime, `stale-read-from-old-leader` (`hld`) for Pitfall 5, `may-you-move-the-read-back-in-time` (`memory_models_and_concurrency_theory`) for the `flip` history, `vector-clock-finds-concurrent-writes` (`database`).
### Clips

**number-jumps-to-the-letter** (A)
- Place: "Lamport clocks vs vector clocks on one execution" and 6, "Lamport clocks"
- Idea: each one counts for himself. A letter carries its number, and who gets it jumps past it. So a cause always has the smaller number, but a smaller number is not always a cause.
- Rests on: "Lamport timestamps order `c` before `b` (1 < 2) even though neither caused the other."
- Steps: 1 three rows P, Q, R, each with a counter at 0. 2 P does a: 1. It sends a letter with a 1 on it. 3 R does c on its own: 1. Nobody knows. 4 the letter comes to Q: larger of 0 and 1, plus one: 2. That is b. 5 Q sends: 3. 6 R gets it: from 1 it jumps to 4. 7 follow the arrows back from e: a, b and d are causes. 8 c has 1 and b has 2, but no arrow leads from c to b. The numbers do not show it.
- Numbers: from the page.
- Diagram: adds to the sequence diagram, which has the vectors too.
- Same idea elsewhere: `hld/time_clocks_and_ordering`, `database/consistency_models_and_consensus`.

**three-cannot-find-the-liar** (A)
- Place: "Byzantine generals with three nodes" and Q on 3f + 1
- Idea: with three, one honest node sees the same two answers in two different worlds. A fourth node gives a majority.
- Rests on: "L1's view is identical whether the commander is a traitor (this run) or L2 is a traitor lying about what it heard."
- Steps: 1 three nodes. The commander lies: "attack" to one, "retreat" to the other. 2 they tell each other what they heard. L1 has attack and retreat. 3 rewind. Now the commander is honest: "attack" to both. 4 L2 lies: "he said retreat". L1 has attack and retreat again. 5 lay the two pictures on each other: L1 sees no difference. 6 add a fourth node. 7 commander honest, one liar: L1 hears attack, attack, retreat. Two against one. 8 commander lies: all three share what they heard, so all three have the same list and pick the same thing.
- Numbers: n = 3, f = 1 and n = 4 from the page. The runs in steps 7 and 8 are `example`.
- Diagram: adds to the sequence diagram, which shows one world only.
- Same idea elsewhere: `hld/consensus_algorithms`.

**last-letter-may-be-lost** (A)
- Place: Pitfall 7 and Q on the Two Generals
- Idea: each answer needs an answer. The one who sent the last letter never knows, so more letters do not help.
- Rests on: "there is always a last message whose loss leaves one side unsure"
- Steps: 1 two camps, a valley between them. "We go at dawn." 2 it arrives. Now B knows, but A does not know that B knows. 3 B answers. On the way it could get lost. 4 A answers the answer. Now A is the one who does not know. 5 a stack of letters grows, the doubt only moves from one side to the other. 6 take away the last letter: the one before it is now the last. 7 the way out: B can do it twice without harm, and A sends until it hears something.
- Numbers: none.
- Diagram: none on the page.
- Same idea elsewhere: `networking_fundamentals` (closing a connection), `hld/message_queues` (at least once).

**two-groups-need-an-honest-link** (B)
- Place: "Quorum overlap: why 2f + 1 and 3f + 1" in section 5
- Idea: two groups must share a node that tells the truth. When nodes only crash, one shared node is enough. When a node can lie, one more is needed.
- Rests on: "the overlap must contain at least one **honest** node"
- Steps: 1 five nodes, group of three writes a decision. 2 another group of three: they always share one. It remembers. 3 slide the second group about: never without a shared node. 4 now one node may lie, three nodes, groups of two. 5 the shared node is the liar: it tells each group another story. 6 four nodes, groups of three: two are shared. 7 only one can be the liar, the other one tells the truth.
- Numbers: from the page (5, 3; 3, 2; 4, 3).
- Diagram: replaces the ASCII block (all lines fit).
- Same idea elsewhere: `database/replication_and_high_availability`, `hld/consensus_algorithms`.

**each-copy-looks-at-its-own-clock** (B)
- Place: "Replicated state machines" and Pitfall 6
- Idea: the same list of commands gives the same state, but only when no command asks something that differs from node to node.
- Rests on: "Each replica applies the same log entry at a slightly different wall-clock time"
- Steps: 1 one list with three commands, three copies at zero. 2 all take command 1: same state. 3 command 2: same state. 4 command 3 says "next run = now + 60". 5 each copy looks at its own clock: 10:00:01, 10:00:03, 10:00:09. 6 three different states, and no error. 7 again: the leader looks once and writes 10:01:01 in the list. 8 all three have the same.
- Numbers: `example`.
- Diagram: adds to the flowchart, which shows only the good case.
- Same idea elsewhere: `technologies/temporal_durable_execution` (workflow code must be deterministic).

**one-late-letter-keeps-it-open** (B)
- Place: "FLP: why a slow message can stall forever"
- Idea: a bad scheduler holds back just the letter that would decide, each time, and nobody can tell late from dead.
- Rests on: "the scheduler can always deliver messages in an order that leads to another bivalent one"
- Steps: 1 three nodes vote, 0 and 1 are both possible. 2 one letter is on the way that would settle it. 3 the scheduler holds it. 4 the others wait. Is the sender dead or slow? Both look the same. 5 they start a new round without it. 6 now the old letter comes, too late to count. 7 again one letter would settle it, again it is held. 8 the way out: a time from which on letters are fast enough, or a coin.
- Numbers: none.
- Diagram: adds to the state diagram.

### Stills
- 6, phi accrual: `xychart-beta`, phi over seconds of silence with the page's points 0.30, 1.63, 6.52, 23.07 and a line at 8.
- 6, "Linearizability vs sequential consistency": the `flip` history as three bars on a time line, A from 0 to 10, B 1 to 2, C 3 to 4. Only code now.

### Page faults
- Section 7: "Amazon Dynamo (2007) and its descendants (Riak, Cassandra's lineage) ... used version vectors to detect concurrent writes". Cassandra does not. Its manual: "Unlike in the original Dynamo paper ... Cassandra uses a simpler last-write-wins model".
- Section 5, consistency chart: "Red models cannot stay available". Serializable is purple, so it looks as if it could. Jepsen: "Serializability cannot be totally or sticky available". Make it red.
- 6, phi accrual: Akka and Cassandra are named together with the normal distribution. Cassandra's `FailureDetector` uses silence divided by the mean, times 0.434. With one beat a second a phi of 8 comes after 18.4 seconds there, but after about 1.56 seconds with the code on this page. Say so, because the threshold 8 looks the same.
- Section 11: "Replays every interleaving and fault deterministically". Simulation tries many runs by chance and can repeat each one. It does not try all.
- 6, HLC: "a message from a node 5 ms ahead". The call has local time 99 and message time 105, so it is 6 ms (5 ms against the last `l`).
- Section 14: the store only refuses a token that is smaller than the highest one it saw. If A's late write comes before B's first write, it is still taken. B must write with its token first and read after that.

## file_systems_and_persistent_storage/file_systems_and_persistent_storage.md
Uses `copy-on-write-tree`, `fsync-retry-lies`, `group-commit-one-flush` (all `database`), `any-six-of-nine-bring-it-back` (`hld/case_studies/design_object_storage_s3`) for 6, "Erasure coding".
### Clips

**saved-says-the-call-but-not-the-disk** (A)
- Place: "From `write()` to stable media" in section 5, and 6, "Buffered write and writeback"
- Idea: the bytes stop at two places that lose everything without power. Only the flush call takes them all the way.
- Rests on: "There are two volatile caches between your program and the platter, and `fsync` is the call that empties both."
- Steps: 1 a program writes a block. It lands in RAM, the call says "done". 2 the power goes: the block is gone. 3 again. After some seconds a helper moves it to the disk's own cache. 4 the power goes: gone again, this too is RAM. 5 again, now with `fsync`. 6 the block goes through RAM and through the disk cache to the flash. 7 only now the call says "done". 8 the power goes: the block is there. 9 `O_DIRECT` skips the first stop only.
- Numbers: none needed.
- Diagram: adds to the flowchart.
- Same idea elsewhere: `database/logging_recovery_and_checkpointing`. One clip.

**three-writes-all-or-none** (A)
- Place: "Journaling: the commit protocol" in section 5, and the simulation in 6
- Idea: one change needs three blocks. A crash can come after any of them. The small seal at the end of the log decides if all three count or none.
- Rests on: "The single-sector commit block is the atomic switch."
- Steps: 1 adding to a file changes three blocks: data, inode, bitmap. 2 without a log: crash after the inode. It points at a block with old rubbish. 3 with a log: first all three go in the log. 4 crash here: no seal, so throw them away. The old state is whole. 5 again: flush, then the seal, one sector, flush. 6 crash here: the seal is there, so copy all three again. The new state is whole. 7 copy them home. Crash in the middle: copy again, it does no harm. 8 free the log.
- Numbers: 3 blocks from section 2.
- Diagram: adds to the sequence diagram.
- Same idea elsewhere: `log-first-crash-replay` (`database`) shows it for a table. Keep both only if this one shows the three block kinds.

**to-wipe-one-page-move-all-others** (A)
- Place: "SSD flash translation layer" in section 5, and 6
- Idea: flash is written page by page but wiped only in large blocks. To get room the drive first copies the pages that are still good, and these copies are writes that nobody asked for.
- Rests on: "Every page copied during garbage collection is a flash write the host never asked for."
- Steps: 1 blocks of 8 pages, a page is written once. 2 page 7 changes: the new copy goes to the next free page, the old one is crossed out. 3 more changes, crossed-out pages are all over. 4 no free block is left. 5 pick the block with the fewest good pages. Two are good. 6 copy these two away, wipe the block. 7 meter: 6 new pages for the host, 8 written. 8 now a full drive: the best block has 7 good pages. 7 copies for one new page. 9 with more spare room the blocks have few good pages when their turn comes.
- Numbers: block of 8 is `example`. 7.30, 4.30 and 1.97 from the page can be shown at the end.
- Diagram: adds to the flowchart.
- Same idea elsewhere: `lsm-flush-and-compact` (`database`) has the same cost one level up.

**lost-disk-comes-back-from-the-rest** (A)
- Place: 6, "RAID parity and rebuild"
- Idea: one extra disk holds the XOR of the others. Any one disk can be worked out from the rest. A crash between two writes breaks that without a sign.
- Rests on: "Any one missing block is the XOR of the survivors" and "a later rebuild silently produces garbage"
- Steps: 1 three data disks: 10 20, 0f 0f, aa 55. 2 the fourth has b5 7a, their XOR. 3 disk 2 dies. 4 XOR of the other three: 0f 0f is back. 5 now write a new value to disk 2. Two writes are needed: data and parity. 6 power fails after the first. Data and parity do not fit, and nobody sees it. 7 weeks later disk 1 dies. 8 it is worked out from the wrong parity: rubbish, and disk 1 was never touched.
- Numbers: from the code on the page.
- Diagram: none on the page.
- Same idea elsewhere: `information_theory_and_compression` (codes that repair), `same-switch-twice-does-nothing`.

**name-gone-file-still-here** (B)
- Place: section 3, "The inode is the file; the name is not", and the Q on deleting
- Idea: a name is only a sign that points to the file. The space is free when no name and no open program points to it.
- Rests on: "the blocks are freed only when the link count and the count of open file descriptors both reach zero"
- Steps: 1 a file with its blocks, a name points to it: names 1. 2 a second name: names 2, still one file. 3 a program opens it: open 1. 4 delete the first name: names 1. 5 delete the second: names 0. `ls` shows nothing. 6 the program still reads and writes, the disk is just as full. 7 the program closes it: open 0. Now the blocks are free.
- Numbers: `example`.
- Diagram: none on the page.

**new-name-before-the-new-text** (B)
- Place: "The durable-replace protocol" in 6, and Pitfall 2
- Idea: the change of the name can reach the disk before the text. Then a crash leaves the right name on an empty file.
- Rests on: "the rename can become durable first and expose an empty file"
- Steps: 1 config.json has the old text. 2 write the new text in a second file. It is in RAM. 3 rename. In RAM all is well. 4 the name goes to disk first. Crash. 5 after the start: config.json is there and empty. The old text is gone too. 6 again: flush the new file first. 7 then rename, then flush the folder. 8 crash at any point: the old text or the new text, never nothing.
- Numbers: none.
- Diagram: none on the page.

### Stills
- Section 4, redundancy layouts: blocks on four disks for RAID 0, 1, 5 and 6 with the parity blocks marked. Only a table now.
- Section 14: two time lines, one flush per message (2,000 a second) and one flush for 25 messages (50,000 a second).

### Page faults
- Section 14 and Q on `fdatasync`: "Preallocation means the file size never changes, so `fdatasync` commits no metadata". `posix_fallocate` gives blocks that are marked "unwritten" (fallocate(2): "converting the range into unwritten extents"). The first write into such a block changes that mark, and this is metadata, so the flush needs a journal commit. Only a file that was filled with zeros once, or used before, avoids it. Linux 6.17 has `FALLOC_FL_WRITE_ZEROES` for this: "subsequent writes to that range do not require further changes to the file mapping metadata".
- Section 14, recovery: "truncate at the first invalid record". The file is full of zeros after the last record. Eight zero bytes read as length 0 and CRC 0, and `crc32(b"")` is 0 (checked), so each one is a valid empty record. The scan runs through the rest of the 1 GiB and does not find the end. Refuse length 0, or add a fixed first byte.
- Section 7, 8, 9 and Q: object stores have no append and no rename. S3 has both in directory buckets (S3 Express One Zone): append with a write offset and `RenameObject` for one object (AWS docs). The statement is right for general purpose buckets, so name them.
- 6, simulation: "op = over-provisioned fraction" is the spare share of all flash. Drive makers divide the spare part by the usable part, so 7% here is 7.5% there, and 28% is 39%.
- Section 3: "A failed `fsync` is not retryable" is a rule for Linux in the text. The reference on the PostgreSQL wiki lists other systems that keep the pages dirty (FreeBSD). One half sentence is enough.

## how_code_runs_compilers_and_interpreters/how_code_runs_compilers_and_interpreters.md
### Clips

**one-line-shrinks-to-one-number** (A)
- Place: "Tracing One Line Through Every Representation" in section 5, and 6.4
- Idea: the same line changes its form step by step: letters, words, a tree, simple steps, and at the end one number.
- Rests on: "both operands of each op are known at compile time"
- Steps: 1 the text `x = 2 + 3 * 4`. 2 it falls apart in seven words. 3 the words move into a tree. The `*` hangs lower, so it goes first. 4 the tree is read from below: t1 = 3 * 4, t2 = 2 + t1, x = t2. 5 3 * 4 is known, it turns to 12. 6 2 + 12 is known, it turns to 14. 7 t1 and t2 are used by nobody, they fall away. 8 one instruction is left: put 14 in x.
- Numbers: from the page.
- Diagram: replaces the text block (all lines fit).
- Same idea elsewhere: `java/bytecode_and_classfile`, `theory_of_computation` (parsing).

**counter-swaps-the-engine** (A)
- Place: 6.7, tiers and on-stack replacement
- Idea: the same code runs at three speeds. A counter crosses a line, and faster code takes over, even in the middle of a loop.
- Rests on: "a counter crosses a line and the runtime swaps in faster machine code underneath a running program"
- Steps: 1 a loop with a counter, a slow reader does each step. 2 the counter climbs. A helper beside it starts to write a quick version. 3 the line is crossed: the quick version takes over at the same place in the loop. 4 it goes faster, and it notes which types it sees. 5 a second line: the best version is written with these notes. 6 it takes over, the loop flies. 7 a clock over all of it: the first 1% of the turns took a large part of the time. 8 the process ends, all of it is lost.
- Numbers: 1,500, 10,000 and 1% from the page, see the faults before you use them.
- Diagram: adds to the state diagram.
- Same idea elsewhere: `java/jvm_internals`, `java/aot_startup_and_class_data_sharing`. One clip for all.

**one-cat-stops-the-fast-road** (B)
- Place: 6.7, deoptimization
- Idea: the fast code is built on a guess. When the guess fails it hands over to the slow reader at the same place, with the same values.
- Rests on: "discard the compiled frame, reconstruct an equivalent interpreter frame from it, and resume in the interpreter"
- Steps: 1 a call that has seen only dogs, 10,000 times. 2 the fast code leaves out the question and calls the dog function directly. One small guard stays. 3 dog, dog, dog. 4 a cat: the guard stops it. 5 the values are taken out of the registers and laid down in the slow frame. 6 the slow reader goes on from the same line. Nothing is lost. 7 later a new version is built that knows both.
- Numbers: 10,000 from the page.
- Diagram: adds to the state diagram.
- Same idea elsewhere: `java/jvm_internals`, `java/performance_and_tuning`.

**values-go-on-a-pile** (A)
- Place: 6.6, the `dis` walk
- Idea: Python's instructions have no names for the results. They put values on a pile and take the top two.
- Rests on: "a `while` loop around a giant `switch`"
- Steps: 1 `a + b * 2` with a = 1 and b = 3. The list of instructions, a finger at the top. 2 load a: 1 on the pile. 3 load b: 3 on top. 4 load 2: 2 on top. 5 `*` takes 3 and 2 and puts 6. 6 `+` takes 1 and 6 and puts 7. 7 return takes 7, the pile is empty. 8 call it again: the finger starts from the top again, nothing was learned.
- Numbers: `example` values, instructions from the page.
- Diagram: adds to the listing.
- Same idea elsewhere: `python/cpython_memory_model`, `java/bytecode_and_classfile`, `wasm_and_portable_bytecode` (same pile). One clip.

**two-drawers-for-four-values** (B)
- Place: 6.5, live ranges and registers
- Idea: a value needs its register only until its last use. After that the next value can have it. When too many are needed at once, one goes to memory.
- Rests on: "t1 is dead after line 3 -- safe to reuse its register"
- Steps: 1 four values as bars along the lines of code, two registers. 2 t1 gets rax. 3 t2 gets rbx. 4 line 3 uses both for the last time. 5 t3 takes rax. 6 t4 takes the free one. Four values, two registers. 7 another program: three bars overlap. 8 the third gets a place in memory, slower.
- Numbers: from the page, after the fix below.
- Diagram: adds to the text blocks.

**empty-address-gets-filled-in** (B)
- Place: 6.8, the linker
- Idea: the compiler leaves a hole in the call. The linker lays the parts one after the other, knows where all things are, and fills the holes.
- Rests on: "emit a `call` instruction with a placeholder target"
- Steps: 1 `main.o` has a call to `add` with 00 00 00 00 as the address, and a note: "fill in add". 2 `mathutils.o` has `add` at place 0. 3 the linker lays both in one file: `add` is now at a real place. 4 it writes that in a list of names. 5 it goes through the notes and fills the hole. 6 the call arrives. 7 again without `mathutils.o`: the note says "add", the list does not have it: "undefined reference".
- Numbers: addresses are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `abis_linking_and_wasm` in this folder.

### Stills
- Q8: three languages and four machines, once with twelve lines and once with seven lines through one box (IR).
- 6.8, last part: a call through PLT and GOT. The deep dive has it, so link to it.

### Page faults
- 6.7 and "Walk one example": 1,500 is the default of the old client VM (C1 only) and 10,000 that of the old server VM (C2 only). They never ran one after the other. Tiered HotSpot uses 200 calls for tier 3 and 5,000 for tier 4, for loops 60,000 and 40,000 turns (`compiler_globals.hpp`). The walk (0.15%, 0.85%, 99%) mixes the two.
- 6.7 and section 7: V8 has "a three-tier pipeline". It has four since Chrome 117: "Maglev sits between our existing Sparkplug and TurboFan compilers" (v8.dev).
- 6.7 and Q19: `-XX:+TraceDeoptimization` was a flag for debug builds (`develop` in JDK 8) and is gone from the JDK source. Use `-Xlog:deoptimization=debug`.
- 6.6: "CPython 3.11 and later" for the listing. It is right for 3.11 only. Python 3.15 on this Mac prints `LOAD_FAST_BORROW_LOAD_FAST_BORROW`, `LOAD_SMALL_INT`, `BINARY_OP`, `BINARY_OP`, `RETURN_VALUE`.
- 6.5: the plan puts t4 in rbx, the code below adds in rax and says "final result lives in rax".
- Section 14, option A: `-Xshare:on`. The `java` manual: "used for testing purposes only ... should not be used in production environments", because the VM stops when the archive does not fit. Leave it out, `auto` is the default.
- Section 14: P99 is "1.2-1.8 seconds" in the scenario and 950 ms in the chart, the tables and the sums.
- 4.2 and 8.2: with static linking "every process holds its own copy". Processes of the same binary share its code pages. Only different binaries have their own copies.
- 6.10: `lea` uses "the address-calculation unit instead of the integer ALU". On current x86 cores a simple `lea` runs on ALU ports. The gain is that one instruction adds two registers into a third.
- Section 7: Quarkus, Micronaut and Spring Boot "all three ship a tracing agent". The agent belongs to GraalVM, as Pitfall 5 shows (`-agentlib:native-image-agent`).
- 4.1, 8.1, Q5: profile data is "unavailable at build time". Compilers can take a recorded profile (PGO in gcc, clang, Go and Oracle GraalVM). Say "without PGO".
- 6.3: Python "re-asks" the scope question with `LOAD_FAST`. That one is fixed at compile time, it is a number in an array. Only `LOAD_GLOBAL` and `LOAD_NAME` search.

## how_code_runs_compilers_and_interpreters/abis_linking_and_wasm.md
Uses `empty-address-gets-filled-in` (main page of this folder) for 6.4.
### Clips

**first-call-asks-for-the-way** (A)
- Place: "Lazy binding: the first call and every call after" and 6.6
- Idea: a shared function has no fixed address. The first call goes to a helper that finds it and writes the address on a board. All later calls read the board.
- Rests on: "The resolver runs once per symbol, so the cost amortises to a single extra indirect jump."
- Steps: 1 the program calls `printf`. It only knows a small stub. 2 the stub looks on the board (GOT). There it says: "go to the helper". 3 the helper searches the libraries by name and finds the address. 4 it writes it on the board. 5 it jumps to `printf`. 6 the second call: stub, board, `printf`. The helper sleeps. 7 a second program has the library at another place. Its code is the same, only its board differs. 8 the safe mode: the board is filled at the start and then locked.
- Numbers: 7f2a1c40 from the page.
- Diagram: replaces the sequence diagram (all messages fit).
- Same idea elsewhere: none found.

**timeout-lands-in-the-flags** (A)
- Place: 6.2, `struct conn`
- Idea: the caller knows places, not names. When a field is put in the middle, the old caller still writes to the old place, and nobody complains.
- Rests on: "Every consumer built against v1.0 writes `timeout_ms` at offset 4. v1.1 reads offset 4 as `flags`."
- Steps: 1 version 1.0: `fd` at byte 0, `timeout_ms` at byte 4. 2 the program is built: "timeout" becomes "byte 4". The name is gone. 3 the library gets version 1.1, `flags` goes in the middle. 4 the program is not built again. It still links, the names fit. 5 it writes 5000 at byte 4. 6 the library reads byte 4: flags = 5000. 7 it reads byte 8 for the timeout: rubbish past the end. 8 the way out: the program gets only a pointer and calls `conn_set_timeout`.
- Numbers: offsets from the page, 5000 is `example`.
- Diagram: none on the page.
- Same idea elsewhere: `rust/ffi_and_language_interop`, `backend` (adding a field to a message is the safe counterpart).

**linker-never-looks-back** (B)
- Place: 6.4 and Q on `gcc -lm main.c`
- Idea: the linker walks from left to right with a list of missing names. From a library it takes only what is on the list at that moment.
- Rests on: "it pulls in **only** those members that define a symbol which is **currently undefined**, and it never looks back"
- Steps: 1 the command: library first, then `main.o`. The list of missing names is empty. 2 the linker reaches the library: nothing is missing, it takes nothing. 3 it reaches `main.o`: `sqrt` is missing. 4 end of the line, the list is not empty: error. 5 turn the order round. 6 `main.o` first: `sqrt` on the list. 7 the library: `sqrt` is there, take that one part. 8 the list is empty.
- Numbers: none.
- Diagram: none on the page.

**gaps-between-small-fields** (B)
- Place: 6.2, `struct a` and `struct b`
- Idea: a large field must start at a multiple of its size, so small fields before it leave a gap. Another order closes it.
- Rests on: "`struct a` costs 8 more bytes because the compiler must insert 7 padding bytes after `c`"
- Steps: 1 a ruler in bytes. `char c` goes to 0. 2 `long l` cannot start at 1, it slides to 8. 3 seven bytes stay empty. 4 `char d` at 16, and seven more empty bytes at the end: 24. 5 an array of them: the ends keep the next one straight. 6 the other order: l at 0, c at 8, d at 9. 7 six empty bytes: 16.
- Numbers: from the page.
- Diagram: none on the page.
- Same idea elsewhere: `computer_architecture_and_memory_hierarchy`, `go` and `rust` struct layout. One clip.

**first-malloc-in-the-line-wins** (B)
- Place: 6.7, `LD_PRELOAD`
- Idea: names are searched in a fixed line of files. Who stands in front answers for all.
- Rests on: "first-definition-wins"
- Steps: 1 the line: program, libc. A call to `malloc` walks along it and stops at libc. 2 `LD_PRELOAD` puts a small file in front of libc. 3 the same call stops there. 4 it counts one. 5 it asks "who is next after me?" and gets the one in libc. 6 the memory comes back, the program sees no difference. 7 libc's own calls come here too. 8 without "after me" it would find itself again and again.
- Numbers: 218 from the page.
- Diagram: none on the page.

### Stills
- 6.10: left two modules that share one memory (a pointer goes over), right two components with a memory each (the value is copied). Only a table now.
- 6.5: the three names of `libssl` as a chain of arrows, with who reads which name.

### Page faults
- 6.4 and the Q: "a `.so` contributes its whole symbol table regardless of position". With `--as-needed`, which 6.5 calls the default on most distributions, it does not. The ld manual: a library is kept only if it "at that point in the link satisfies a non-weak undefined symbol reference". So `gcc -lm main.c` fails with the shared `libm` too, and that is what most readers will see.
- Pitfall 4 and Q on `RTLD_LAZY`: a missing symbol gives "a `SIGSEGV`". The loader stops the process with "symbol lookup error: undefined symbol" (glibc `dl-lookup.c`). It is fatal, but it names the symbol.
- Section 14, layer one: a `cp312` file in Python 3.13 "reads the reference count from the wrong offset and crashes on the first `Py_INCREF`". In both versions `ob_refcnt` is the first field of the normal build (`Include/object.h`). And pip does not install a `cp312` wheel on 3.13, nor does 3.13 look for a file with `cpython-312` in its name. The story needs another cause, for example the free-threaded build or a wheel with a wrong tag.
- Section 14, BROKEN: the listing shows a segfault, then a missing `libssl.so.3` and `GLIBC_2.35`. Both of these give an `ImportError`, not a segfault.
- 6.6: `-z now` is "the hardened default on Debian, Ubuntu and Fedora". In Debian's `dpkg-buildflags` `bindnow` is "Disabled by default".
- 6.7: the version script lists `foo_open` in both versions. The script alone gives one version. The two functions also need `.symver` lines in the source.
- 8.2: "Symbol removed": relink enough "yes". A new link fails, because the name is gone. The caller must change.
- 8.1: static linking has "one copy per process". Processes of the same binary share its code pages (same fault as on the main page).
- Section 7, Android: "made every app bundle `libc++_shared.so`". An app may link the static one, and one without C++ needs none.

## how_code_runs_compilers_and_interpreters/wasm_and_portable_bytecode.md
Uses `values-go-on-a-pile` and `counter-swaps-the-engine` (main page of this folder).
### Clips

**one-guess-for-all-or-one-each** (A)
- Place: 6.5 and the Q on threaded dispatch
- Idea: the processor guesses the next jump from what this jump did last time. One shared jump is always wrong. One jump per command is right from the second lap.
- Rests on: "gives each opcode *its own* indirect jump, so the predictor gets one site per opcode and can learn the common successor pairs"
- Steps: 1 a small loop of commands: LOAD, ADD, STORE, again and again. 2 one shared jump with one note: "last time I went to ...". 3 it went to LOAD, guesses LOAD, but ADD comes. Wrong. 4 it notes ADD, guesses ADD, but STORE comes. Wrong again, each time. 5 now each command has its own jump and its own note. 6 first lap: LOAD notes ADD, ADD notes STORE, STORE notes LOAD. 7 second lap: all three guesses right. 8 count after 50 laps: 0 right of 149 against 146 of 149.
- Numbers: `math`, a model with one note per jump (simulated).
- Diagram: none on the page.
- Same idea elsewhere: related to `wrong-guess-empties-the-belt` (computer architecture), which shows the price of one wrong guess.

**bad-plugin-hits-only-itself** (A)
- Place: section 2 (mental model), 6.2 and section 14
- Idea: in a native plugin a bad pointer can hit any byte of the process. In WebAssembly a pointer is only a place in the plugin's own array.
- Rests on: "A use-after-free inside a Wasm module written in C corrupts that module's own linear memory" and "it cannot reach the host's heap"
- Steps: 1 one process with two jobs, A and B, and a plugin. 2 the native plugin writes through an old pointer. 3 the byte lies in job B. Nobody sees it. 4 forty minutes later the wrong picture goes out. 5 the same code as WebAssembly: its array has a start and an end. 6 the old pointer is now "place 200 in my array". 7 the plugin breaks its own data. Jobs A and B are whole. 8 a place past the end: trap, the plugin stops. 9 the plugin still has its fault.
- Numbers: forty minutes from section 14, 200 is `example`.
- Diagram: adds to the two-column text picture in section 2.
- Same idea elsewhere: `rust/webassembly_and_wasi`, `llm` sandboxed code execution. Owner is this page.

**types-on-a-pile-before-the-start** (B)
- Place: 6.1 and 6.2
- Idea: before the program starts, one walk over the code puts types on a pile in place of values. If a command does not find its types, the module is refused.
- Rests on: "walk the instructions, maintain the abstract stack shape, check every instruction's inputs are present and typed"
- Steps: 1 `add`: `local.get $a`, pile: i32. 2 `local.get $b`: i32, i32. 3 `i32.add` takes two, puts one. 4 end: one i32, as promised. Passed. 5 a bad one: one `local.get`, then `i32.add`. 6 only one type there: refused. 7 no command ran in either case.
- Numbers: none.
- Diagram: none on the page.
- Same idea elsewhere: `java/bytecode_and_classfile` (verifier).

### Stills
- 6.4: a string between two components: two languages, two memories, the canonical ABI copies the bytes. (Same still as on the ABI page, make it once.)

### Page faults
- Section 4 table, Q on 3.0: 128-bit SIMD is "a separate proposal, not folded into a numbered core release". It is part of 2.0. The 2.0 announcement (webassembly.org, March 20, 2025) says: "it now supports 128-bit wide SIMD". The section 4 row for 2.0 also leaves it out.
- Section 1 and Q1: safety is "not enforced by a runtime guard", "There is nothing to guard at run time". But section 3 says loads "are bounds-checked" and section 2 "a bad offset traps". The offset is known only at run time, so the check runs then, with a compare or with guard pages (Wasmtime uses both). Validation gives the types and the jumps, not the bounds.
- Section 5, "IRREDUCIBLE": the drawn graph has no loop at all, so there is no "loop body" with two entries. All arrows go down. It needs an arrow back, for example B to C and C to B, both reached from A.
- Rust 1.84 is dated 2025-01-05 (five places). The release was on 2025-01-09 (release notes). The Rust blog post itself gives both dates.
- 6.5: a switch "mispredicts constantly". That holds for a predictor with one note per jump. Rohou, Swamy and Seznec (CGO 2015, "Don't trust folklore") measured Haswell: "the accuracy of indirect branch prediction is no longer critical for interpreters". Say for which processors it holds.
- 6.5 and Q: CPython "uses this". Since 3.14 there is also an interpreter built from tail calls (What's New in 3.14). The page is dated 2026 and leaves it out.
- 6.3: "Nothing is granted by default." The `println!` in the same example works, because the `wasmtime` command hands over standard output. Say "no files".
- Section 10 and 13: "p1 and p2 modules do not interoperate". A p1 module can be wrapped as a p2 component with the adapter from the Wasmtime project (`wasi-preview1-component-adapter`).
- Section 10, 14: "no guard pages" and "no ASLR" are right for the inside of the array, but "a corrupted pointer lands somewhere else" is not the whole story: past the end it traps.

## information_theory_and_compression/information_theory_and_compression.md
Uses `two-rarest-join-first` (greedy page) for 6.2, with this page's weights .40 .25 .15 .10 .06 .04, and `lost-disk-comes-back-from-the-rest` (file systems page) for 6.10.
### Clips

**interval-shrinks-to-one-number** (A)
- Place: 6.3
- Idea: the whole message becomes one number. Each letter cuts the line down to its share. A likely letter cuts away little, so it costs less than one bit.
- Rests on: "represents the entire message as a sub-interval of `[0, 1)`, narrowed by each symbol's probability range"
- Steps: 1 a line from 0 to 1. a gets the first three quarters, b the last one. 2 message aaab. First a: keep 0 to 0.75. 3 a: keep 0 to 0.5625. 4 a: 0 to 0.4219. 5 b: keep the last quarter, 0.3164 to 0.4219. 6 pick a number in it: 0.375. In binary 0.011, three bits. Huffman needs four. 7 back again: 0.375 lies in a. Stretch the line: 0.5, a. 8 0.667, a. 9 0.889, b.
- Numbers: the shares 3/4 and 1/4 and the message are from 6.7, the rest `math` (checked). The page's own message has 19 a's, too many to draw.
- Diagram: none on the page.

**copy-from-what-was-just-written** (A)
- Place: 6.4
- Idea: a repeat becomes "go back 2, copy 6". The copy may read letters that it wrote itself a moment before.
- Rests on: "copy 6 characters starting 2 positions back"
- Steps: 1 write: abababab. Nothing behind us: note "a". 2 note "b". 3 look back 2: ab, and it goes on to the end. Note "back 2, copy 6". 4 three notes for eight letters. 5 unpack: a, b. 6 back 2: read a, write a. 7 read b, write b. Only two letters were there at the start. 8 the reading finger is now on letters that the copy made. 9 six letters written, all back.
- Numbers: from the page.
- Diagram: none on the page.
- Same idea elsewhere: none owns it. Kafka and storage pages can reuse it.

**right-guess-makes-it-shorter** (A)
- Place: section 9 and Q on compressing a secret (CRIME, BREACH)
- Idea: the attacker cannot read the reply, only its length. When his guess repeats a part of the secret, the reply gets one byte shorter.
- Rests on: "the compressed (and later encrypted) length shrinks slightly whenever a guessed byte matches the secret"
- Steps: 1 a page holds the secret "token=k7qz4m" and shows back what the visitor typed. 2 it is compressed, then encrypted. 3 the attacker sees a grey block and its length. 4 he types "token=a": 66 bytes. 5 "token=b": 66. 6 "token=k": 65. The repeat got one letter longer. 7 he keeps k and tries the next letter: only 7 gives 65. 8 letter by letter the secret comes out, and the lock was never opened. 9 keep the secret and the visitor's text apart: every guess has the same length.
- Numbers: `math`, run with zlib level 9 on a small page. For the first four letters only the right guess gives 65, all 35 others 66.
- Diagram: none on the page.
- Same idea elsewhere: `backend` security and TLS pages. Owner is this page.

**three-checks-name-the-bad-bit** (A)
- Place: 6.8
- Idea: three checks look at three overlapping groups of bits. Which checks fail tells the place of the wrong bit.
- Rests on: "the pattern of which parity checks fail (the syndrome) is a unique 3-bit number pointing directly at the flawed position"
- Steps: 1 four data bits 1 0 1 1. 2 three check bits come in: 0 1 1 0 0 1 1. 3 check 1 sees places 1 3 5 7, check 2 sees 2 3 6 7, check 4 sees 4 5 6 7. Each group has an even count of ones. 4 on the way place 5 flips. 5 check 1: odd, fails. 6 check 2: even, fine. 7 check 4: odd, fails. 8 1 + 4 = 5. Flip place 5 back. 9 the four data bits are right again.
- Numbers: from the page.
- Diagram: none on the page.

**same-letters-come-together** (A)
- Place: section 4 (BWT and Move-To-Front) and the Q on it
- Idea: turn the word round in all ways, sort the lines, and read the last column. Letters that stand before the same text meet. A second step turns runs into zeros.
- Rests on: "BWT permutes a block so that characters preceding similar contexts cluster together"
- Steps: 1 the word banana with an end mark. 2 write all seven turns of it. 3 sort them like in a dictionary. 4 read only the last column: a n n b $ a a. 5 the two n are neighbours now, two of the a too. 6 second step: a list of the letters. Say the place of each letter and move it to the front. 7 a letter that comes twice in a row: 0. 8 a long text gives long rows of zeros: 0 in 10 of 24 places for "the_cat_the_mat_the_hat", and none without the sorting.
- Numbers: `math` on `example` words (checked).
- Diagram: none on the page. Hard to believe from words alone.

**ask-for-the-likely-one-first** (B)
- Place: section 2 and 3 (six-symbol table)
- Idea: entropy is the mean number of yes or no questions. Ask for the likely letter first, and most are done after one.
- Rests on: "entropy is the average number of yes/no questions a perfect strategy needs"
- Steps: 1 a hundred letters: 40 A, 25 B, 15 C, 10 D, 6 E, 4 F. 2 "is it A?" 40 leave after one question. 3 "is it B?" 25 leave after two. 4 "is it C?" 15 leave after three. 5 "is it D?" 10 leave after four. 6 "E or F?" the last ten leave after five. 7 add up: 225 questions for 100 letters, 2.25 each. 8 always asking three would cost 300. The floor is 220.
- Numbers: from the page's table.
- Diagram: can take the place of diagram 1, whose bars are not to scale.

### Stills
- Diagram 2 as an `xychart` line: H(p) with the page's points (0.01: 0.08, 0.05: 0.29, 0.1: 0.47, 0.2: 0.72, 0.5: 1). The text drawing has an uneven scale.
- 6.9: three 4 by 4 grids side by side: pixels, DCT values, values after rounding with 7 zeros. The code prints only the count.
- 6.6: two overlapping bars, H(X) 0.971 and H(Y) 0.993, the overlap 0.385 is the mutual information.

### Page faults
- Section 7: Zstandard has "an FSE (tANS) entropy coder for literals". RFC 8878, section 3.1.1.3.1: literals are "compressed using Huffman". FSE codes the sequences. So diagram 3's note "entropy=tANS" and the reason "tANS is why Zstandard decodes faster than gzip" fall too.
- Section 4: FSE "is faster to decode than Huffman while compressing tighter". The author's own table (FiniteStateEntropy README) gives the Huffman coder 1350, 860 and 555 MB/s against 440, 460 and 445 for FSE. It beats only the old zlib Huffman coder.
- 6.7: rANS is "the one that shipped inside Zstandard's FSE stage". FSE is tANS, as section 4 says.
- 6.7: the state fits "in 3 bits, against an ideal of 3.2451", and that is called "at the entropy floor". It is below the floor. The start state 0 costs nothing and says nothing: "a", "aa" and "aaaa" all end in 0 (checked). A real coder starts at M or above.
- Section 14, FIX: `zstd -1` runs "at a small fraction of gzip's already-cheap compute cost". The page's own table says the reverse: 0.49 s against 0.14 s, and gzip also packs tighter (8.98 against 8.15). With these numbers gzip wins. Measure again without the start of the program and the file reads.
- 6.10: "scale `k` up past 2 and plain XOR parity stops working". XOR works for any k. RAID 5 with ten disks uses it. It stops when two pieces are lost, that is at n - k > 1. The last sentence ("to `k > 2`") has the same mistake.
- 6.1: one letter of context "closes a third of that gap". It lowers the entropy by a third (4.14 to 2.81). Of the gap from 4.14 to 1.2 it closes 45%.
- Diagram 1: the bars have 44, 37 and 36 marks. To scale they need 44, 33 and 32. The seven carets for the "49-bit gap" would be less than one mark.
- Section 4 says real formats "stack a transform, then a model, then an entropy coder". Diagram 3 draws the model before the transform. For bzip2 only the first order is right.
- Diagram 4: "Two loss patterns of the same size, one that survives and one that would not". Only one is drawn.
- Section 7: HDFS erasure coding is "default since Hadoop 3.0". The default is still three copies. RS(6,3) is the only coding policy that is on by default (Hadoop page HDFSErasureCoding). It is also written (6, 3) here and (9, 6) elsewhere for the same scheme.
- 6.3 and Q4: Huffman is stuck at 20 bits, "unavoidable". Only for one letter at a time. Codes for pairs or threes go below it. One sentence would do.
- "§12 Q15" for erasure coding (five places): it is Q16 since the JPEG XL question came in.
- Section 11: the row "`zstd`: trains a small dictionary" must be `zstd --train`.

## memory_management_and_virtual_memory/memory_management_and_virtual_memory.md
Uses `copy-page-only-on-write` (from `database`) for `fork`.
### Clips

**four-shelves-to-one-page** (A)
- Place: "4-Level Page Table Walk"
- Idea: an address is five small numbers. Four of them pick a row in four tables, one after the other. The last says how far into the page. Then the answer is kept, and the next read of this page needs no walk.
- Rests on: "A virtual address is not one number — it is five numbers glued together: four table indices"
- Steps: 1 an address of 48 bits is cut into 9, 9, 9, 9 and 12. 2 the first number picks a row in the top table. The row says where the next table is. 3 the second number picks a row there. 4 the third. 5 the fourth. This row holds the frame. 6 four trips to memory, about 400 ns, and nothing read yet. 7 frame and offset: the byte. 8 the note "this page is in this frame" goes in the TLB. 9 a second byte of the same page: note found, no walk.
- Numbers: from the page. For the address 0x7f3a4b5c6d7e the numbers are 254, 233, 90, 454 and 3454 (`example`, `math`).
- Diagram: adds to the flowchart, which has boxes but no address and no tables.
- Same idea elsewhere: `virtualization_and_containers_from_first_principles` (the walk gets longer in a virtual machine), `cuda` (GPU TLB).

**memory-comes-on-the-first-touch** (A)
- Place: "Page fault" in section 3, "Linux overcommit" and pitfall 4
- Idea: asking for memory gives only a promise. The real memory comes page by page, at the first touch.
- Rests on: "the pages are not physically allocated until first write"
- Steps: 1 the program asks for 5 pages. It gets addresses. The table says "nothing here" five times. 2 the real memory is still empty. 3 it writes to page 3. The table says "nothing here": stop. 4 the kernel looks: yes, this page was promised. 5 it takes a free frame, fills it with zeros and writes it in the table. 6 the same write runs again and works. 7 the next write to page 3: no stop. 8 it touches an address nobody promised: SIGSEGV. 9 promised 5 pages, used 1.
- Numbers: 5 pages are an `example`.
- Diagram: adds to the page fault flowchart.
- Same idea elsewhere: `file_systems_and_persistent_storage` (mmap), `java/jvm_internals` (AlwaysPreTouch), `go` and `cuda` memory pages. One clip.

**used-pages-get-a-second-chance** (A)
- Place: "Clock Algorithm"
- Idea: a hand goes round. A page used since the last visit loses its mark and stays. A page with no mark goes out.
- Rests on: "if a frame's use-bit is 0, evict it; if the use-bit is 1, clear it (second chance) and advance"
- Steps: 1 eight frames in a ring: A1 B1 C0 D1 E0 F1 G1 H0. The hand is at C. 2 page X must come in. C has no mark: out. X in, with a mark. The hand goes to D. 3 page Y must come in. D has a mark: take the mark, go on. 4 E has none: out. Y in. 5 the program reads D again: D gets its mark back. 6 the next ones: F and G lose the mark, H goes out. 7 the hand comes round: A and B lose theirs, X too. 8 D was used, and is still here. No list was ever sorted.
- Numbers: the ring from the page, X, Y and the order `example`.
- Diagram: replaces the text line and the flowchart.
- Same idea elsewhere: `database` buffer pool pages (clock sweep), `hld` caching. Owner is this page.

**one-more-frame-more-misses** (A)
- Place: Q5, "Bélády's anomaly"
- Idea: with "first in, first out" a bigger memory can miss more often. The same list of pages runs side by side with 3 and with 4 frames.
- Rests on: "adding more physical frames causes more page faults, which is counterintuitive"
- Steps: 1 the list: 1 2 3 4 1 2 5 1 2 3 4 5. Left 3 frames, right 4. 2 after 1 2 3 4: 4 misses on both sides. 3 then 1 and 2: right has them, left misses twice. 4 page 5 comes: the right side throws out 1, the oldest. 5 then 1: right misses and throws out 2. 6 then 2: right misses and throws out 3. It always throws out the one that comes next. 7 the left side has 1 and 2 and hits. 8 at the end: 9 misses with 3 frames, 10 with 4.
- Numbers: `math`, the well-known list, run with the page's rule. The page has no list at all.
- Diagram: none on the page.

**one-program-too-many** (B)
- Place: "Swap" in section 3, Q7 and Q13
- Idea: as long as all working sets fit, everybody runs. One program more, and each one throws out what the next one needs.
- Rests on: "The OS spends more time loading pages from swap and evicting pages than running processes"
- Steps: 1 six frames. Program A goes round over three pages. 3 misses, then none. 2 program B comes, also three pages. 3 more misses, then none. 3 all fits. Work goes on at full speed. 4 now only five frames are free. 5 A needs page 1, the oldest page goes out. It is one that B needs in a moment. 6 B brings it back and throws out one of A. 7 every single step is now a miss: 24 of 24. 8 stop B for a while: A runs at full speed again.
- Numbers: `math` with LRU: four rounds give 6 misses with six frames and 24 with five.
- Diagram: none on the page.

### Stills
- TLB reach: two bars, 64 entries of 4 KB (256 KB) and 64 of 2 MB (128 MB), under a bar of 6 GiB for the database.
- "Paging vs Segmentation": one strip with equal boxes and a half-empty last one, one strip with unequal blocks and holes.
- NUMA and CXL: near memory, memory of the other socket, CXL memory, swap, with the times and the arrows "demote" and "promote".

### Page faults
- Section 7: "A `malloc(4 GB)` on a 2 GB RAM machine succeeds" with `overcommit_memory = 0`. In mode 0 the kernel refuses a single request that is larger than RAM and swap together (`mm/util.c`, `OVERCOMMIT_GUESS`). It works only with more than 2 GB of swap, or as several smaller requests.
- Q9: "`VmSwap` shows how much of the RSS has been swapped out". Pages in swap are not part of the RSS any more. The two are added.
- Pitfall 4: "262,144 page faults" for a NumPy array of 1 GB. NumPy asks for huge pages on Linux 4.6 and newer (`NUMPY_MADVISE_HUGEPAGE`), so it is near 512 where THP is allowed.
- Pitfall 4, FIX: `MADV_WILLNEED` for fresh memory. It reads ahead from a file or from swap, and there is nothing to read. The right call is `MADV_POPULATE_WRITE` (Linux 5.14) or a write to each page.
- Section 11: `mlock` "Requires root or CAP_IPC_LOCK". Since Linux 2.6.9 any process may lock memory up to `RLIMIT_MEMLOCK` (mlock(2)).
- Section 14, FIX: the command has `\` followed by spaces and a comment. The shell ends the command there, so only the first line runs. Put the comments above.
- Section 14: with the default heap of about 2 GB, the text goes to "6-7 GB before triggering container OOM kill" with a limit of 8 GB. Neither the 6 GB nor the kill is explained.
- Section 13: limit "equal to memory requests" in the heading, "limit = request + 20% headroom" in the text.
- Section 7: "PostgreSQL shared buffers" as an example of a mapped file. They are shared memory with no file behind it. `mmap` is only the way to get it (`shared_memory_type`).
- Q2: a fault comes "when the accessed page's present-bit is 0", and copy-on-write is listed as an example. There the bit is 1 and the page is read-only.
- Latency chart: the first bar is log10(1) = 0, so it has no height, but the caption says the log scale keeps it visible.
- Quadrant chart: LFU at x = 0.55 lies in "Costly and inaccurate". The caption puts it in the cheap half.
- Section 4: the slab allocator is listed as "Virtual address allocator". It cuts pages from the buddy system into small kernel objects.

## networking_fundamentals/networking_fundamentals.md
Uses `tcp-congestion-window` (owner `backend/tcp_ip_deep_dive`), `trips-before-the-first-byte` and `one-lost-packet-stops-every-answer` (`backend/http_protocols`), `two-secrets-one-key` (cryptography page), `last-letter-may-be-lost` (distributed systems page, for the close). The backend list has no entry yet for its TCP and OSI pages. If they ask for one of the clips below, keep one.
### Clips

**sender-waits-for-the-answer** (A)
- Place: 4.3, "Walk one example with real numbers"
- Idea: the sender may have only one window on the way. On a long road it sends for a moment and then waits almost the whole round trip.
- Rests on: "The sender transmits one window, then *stops* and waits a full RTT for the ACK before it may send more."
- Steps: 1 a wide pipe, 1 Gbps, 100 ms there and back. 2 the sender puts in 64 KB. That takes half a millisecond. 3 window empty: stop. 4 the small packet runs through an empty pipe. 5 the answer comes back after 100 ms. 6 again: half a millisecond of work, 99 of waiting. 7 count: 5 Mbps of 1,000. 8 a pipe twice as wide: the same 5. 9 a server ten times nearer: 52. 10 a window of 12.5 MB: the pipe is full.
- Numbers: from the page, 0.52 ms is `math`.
- Diagram: none on the page.

**two-writes-wait-for-each-other** (A)
- Place: section 13, `TCP_NODELAY`
- Idea: the sender holds back a small piece until the last one is confirmed. The receiver holds back the confirmation until it has something to say. Both wait for the other.
- Rests on: "it is the *interaction* that stalls a write-write-read pattern for up to 40 ms"
- Steps: 1 the client writes a header, then a body, both small. 2 the header goes out. 3 the body must wait: "no small piece while one is open". 4 the server has the header, but not a whole request. It has nothing to answer. 5 it waits with the confirmation: "maybe I can send it along with an answer". 6 both sit still. 7 after 40 ms the server's timer rings: confirmation. 8 the body goes out, the answer comes. 9 with `TCP_NODELAY` the body goes at once.
- Numbers: 40 ms from the page.
- Diagram: none on the page.

**router-swaps-the-sender** (A)
- Place: "NAT" in 4.2 and its Q
- Idea: two computers share one public address. The router writes its own address and a fresh port on each packet and keeps a note, so it knows whose answer comes back.
- Rests on: "The NAT device rewrites source IP/port in outgoing packets and maintains a translation table to route responses back."
- Steps: 1 laptop .10 and phone .11, both send from port 5000 to the same shop. 2 the router takes the first packet, writes its own address and port 40001 on it. 3 note: 40001 is .10:5000. 4 the second packet: port 40002, second note. 5 the shop sees one address with two ports. 6 an answer to 40002 comes. 7 the router looks at its notes and sends it to the phone. 8 a stranger sends to 40003: no note, thrown away.
- Numbers: addresses and ports are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `backend/osi_model_and_networking`, `devops` networking pages.

**bytes-have-no-borders** (A)
- Place: pitfall 1, Q1 and section 14
- Idea: TCP carries a row of bytes, not messages. Two sends can come as one read, one send as three reads. The program must put the borders in.
- Rests on: "A single send() of 4096 B may arrive as three recv() calls returning 1460, 1460, and 1176 bytes."
- Steps: 1 one send of 4,096 bytes. 2 it is cut into 1460, 1460 and 1176. 3 the reader calls recv once: 1460. It takes this for the whole message. 4 the rest sits in the buffer and becomes the start of the next "message". 5 the other case: two short messages arrive glued together. 6 the way out: write the length in front, 4 bytes. 7 read 4 bytes: 4,096. 8 read again and again until 4,096 are there. 9 the next 4 bytes are the next length.
- Numbers: from the page.
- Diagram: none on the page.

**old-packet-in-a-new-call** (B)
- Place: Q on TIME_WAIT, pitfall 2
- Idea: the side that hangs up first keeps the line reserved for a while, so that a late packet of the old call cannot land in a new one.
- Rests on: "delayed duplicates from the closed connection don't corrupt a new connection reusing the same 5-tuple"
- Steps: 1 connection from port 40001. One packet takes a long way round. 2 it was sent again, all is fine, both hang up. 3 without a wait: a new connection takes port 40001 at once. 4 the late packet comes, address and port fit, it lands in the new talk. 5 with the wait: port 40001 is locked for 60 seconds. 6 the late packet comes and is thrown away. 7 now the port is free. 8 the price: 500 calls a second, 60 seconds each: 30,000 locked ports, and only 28,000 are there.
- Numbers: from the page, the port is `example`.
- Diagram: adds to the state diagram.

**shorten-the-note-before-you-move** (B)
- Place: pitfall 3
- Idea: a resolver keeps an old address as long as the note says. Make the note short a day before the move, not on the day.
- Rests on: "lower TTL well before the change"
- Steps: 1 three resolvers hold the old address with "good for 24 hours". 2 the server moves, the record changes. 3 the resolvers do not ask. They send people to the old house for up to a day. 4 back to the start: first only the time changes, to 60 seconds. 5 one resolver after the other lets go of the long note, within a day. 6 now all hold short notes. 7 the server moves. 8 a minute later all have the new address.
- Numbers: from the page.
- Diagram: replaces the two text blocks of pitfall 3 as a picture.
- Same idea elsewhere: none found in the other lists.

### Stills
- One packet as boxes in boxes: Ethernet frame, IP (20 bytes), TCP (20 bytes), TLS record, HTTP. With 1500 and 1460 marked. The page only has the table of layers.
- 4.2 and section 5: a /24 as one strip of 256, cut into four /26 of 64. Address .100 in the second one. Under it the last byte in bits with the mask.

### Page faults
- Section 2: a TCP and TLS 1.3 connection costs "~1.5 RTT", "effective cost ~1 RTT", because TLS "overlaps the last TCP ACK". TCP takes 1 RTT and TLS 1.3 takes 1 more, so the request leaves after 2 and the answer comes after 3. The code in 6.3 gives `setup_rtt` 1.5 for TCP alone and 1.0 for TCP with TLS 1.3, so adding TLS makes it faster. TLS 1.2 is 3, not 2. `backend/http_protocols` has it right.
- 4.3, first diagram and Q3: "the first server response arrives 1.5 RTTs after the SYN". The SYN takes 0.5, the SYN-ACK 1, the request 1.5, the answer 2. The diagram reaches 1.5 only because it starts its clock at the server. The client may send after 1 RTT.
- Same place: Fast Open "to 0.5 RTT on cached connections". The answer comes after 1.
- Section 2: "~200 ms for a transatlantic round-trip" as the limit of light. New York to London in glass is about 56 ms there and back. The page itself uses 100 ms in 4.3 and in section 7.
- 4.3: rwnd "Default: 65535 bytes". That is only the first window on Linux. The buffer then grows by itself to as much as 32 MB (`tcp_rmem` in the kernel's ip-sysctl document). The example is right only when this growth is off or capped. Say so, or the reader will tune what works.
- Pitfall 2: with no free ports `connect()` fails with "[Errno 98] Address already in use". It is errno 99, EADDRNOTAVAIL, "Cannot assign requested address" (connect(2)).
- Q on TIME_WAIT: fixes "`SO_REUSEADDR`" and "reducing TIME_WAIT duration via `tcp_tw_reuse`". The first is for a listening server. The second does not shorten the time, it lets a new outgoing connection take such a port. Its default is 2, loopback only.
- Section 8: TLS 1.2 "Session tickets (2 RTT)". A resumed TLS 1.2 handshake takes 1 RTT (RFC 5246, abbreviated handshake).
- Section 8: 0-RTT "No" for HTTP/2. HTTP/2 over TLS 1.3 can use early data (RFC 8470), and the Cloudflare example in section 7 is of this kind.
- 4.6: "early data is not forward-secret against replay attacks". Two different things: it has no forward secrecy, and it can be replayed.
- TLS diagram: the server sends "Application Data (optional early data)". Early data comes from the client.
- Q on CNAME: "the ultimate A record TTL governs caching, not the CNAME TTL". Each record has its own time, so the shorter one decides when a new question is needed.
- Section 14, fixed code: `recv_exactly` returns None when the other side closes before the first byte. `recv_framed` uses it for the payload too. A client that sends the length and then hangs up is logged as "disconnected cleanly".
- Section 14, question 3: "a 10 ms LAN RTT". The table above it has about 1 ms.
- 6.1: the comment says "RTT = 100 ms", the output says "1 RTT = 200 ms".

## probabilistic_and_streaming_structures/probabilistic_and_streaming_structures.md
Uses `smallest-of-four-counters` and `full-filter-says-seen-to-all` (from `hld`) for the Count-Min Sketch and pitfall 1, `one-more-shard-moves-most-keys` (`database`), `ring-one-server-leaves` and `many-points-share-the-load` (`hld`) for consistent hashing, `each-new-one-meets-all-before` (discrete math page) for collisions.
### Clips

**maybe-here-or-surely-not** (A)
- Place: "Bloom filter" in section 4, diagrams 1 and 3
- Idea: a name is kept only as four dots on a long strip. One missing dot: surely never here. All four there: maybe, other names can have set them.
- Rests on: "enough to usually rule an element out, never enough to be certain it is in"
- Steps: 1 an empty strip of 64 places. 2 alice comes: dots at 4, 8, 12, 16. The name itself is not kept. 3 user1 comes: 10, 16, 39, 45. Dot 16 was there already. 4 ask for alice: four dots, maybe. 5 ask for user88: 0, 4, 8, 12. Place 0 is empty. Surely not here, no trip to the disk. 6 ask for user169: 10, 16, 39, 45. All set, but it never came in. A false yes. 7 the strip never says no to a name that came in.
- Numbers: alice and user1 from the page, user88 and user169 `math`, from the page's own hash code.
- Diagram: replaces diagram 3 (four hashes, no strip).
- Same idea elsewhere: `database` (`lsm-read-skips-files`), `graphs_tries_and_advanced_structures`, `hld`. Owner is this page.

**clear-alice-and-user1-is-gone** (B)
- Place: diagram 1 and pitfall 1
- Idea: dots are shared. Who wipes the dots of one name can wipe a dot of another.
- Rests on: "clearing alice's 4 bits after "deleting" her also clears this bit, which user1's membership check depends on"
- Steps: 1 the strip with alice and user1, they share dot 16. 2 delete alice: wipe 4, 8, 12, 16. 3 ask for user1: 10 is there, 16 is empty. "Surely not here". Wrong. 4 back: each place holds a small count in place of a dot. 16 holds 2. 5 delete alice: take one off each. 16 goes to 1. 6 ask for user1: all four above 0. Maybe. Right.
- Numbers: from the page.
- Diagram: replaces diagram 1.

**longest-row-of-zeros** (A)
- Place: "HyperLogLog" in section 4 and two Q&As
- Idea: a hash is like a row of coin tosses. The longest row of zeros at the start tells how many different names have come. The same name again gives the same tosses, so it changes nothing.
- Rests on: "Each register keeps only the *longest* run of leading zeros seen for its bucket"
- Steps: 1 a name becomes a row of bits. The first two choose a box, the rest is looked at. 2 ann: box 00, starts with 1. Note 1. 3 dan: box 00, starts with 001. Note 3, larger, keep it. 4 bob: box 00, starts with 01. 2 is smaller, no change. 5 dan again: 3, no change. 6 fay goes to box 01 with 0001: 4. 7 three zeros in a row come once in eight tries, so many names must have been there. 8 many boxes, and their mean goes to one number. 9 a billion names: still 12 KB of small notes.
- Numbers: the bits are real SHA-256 bits of these names (`math`), 4 boxes are an `example`, 12 KB from the page.
- Diagram: none on the page.
- Same idea elsewhere: `hld` hands this clip to us, `database` (Redis `PFADD`).

**lowest-card-is-the-same** (A)
- Place: "MinHash" in section 4 and its Q
- Idea: shuffle all words the same way for both texts and let each show its first word. The first words agree as often as the texts overlap.
- Rests on: "the two sets' minimums agree exactly when that global-minimum element belongs to both"
- Steps: 1 set A has 3 words, set B has 4, two are in both. Five words in all, so 2 of 5 alike. 2 one shuffle for all five. The first card is red, only in A. 3 A shows red, B shows its own first: not the same. 4 a new shuffle: a card from both lies first. Both show it: the same. 5 third shuffle: only in B: not the same. 6 it depends only on whether the first card is a shared one. That is 2 of 5. 7 200 shuffles, count the hits: near 40%. 8 the sets were never compared, only 200 numbers.
- Numbers: small sets are an `example`, 200 from the page.
- Diagram: none on the page.
- Same idea elsewhere: `llm` and `ml` pages on cleaning training data.

**late-guest-same-chance** (A)
- Place: "Reservoir sampling" in sections 4 and 6
- Idea: two seats, a stream with no known end. Each new item gets in with a smaller chance, and the ones inside have to risk their seat. In the end all have the same chance.
- Rests on: "Every item ends up with exactly `k/n` probability of being in the final sample"
- Steps: 1 two seats. Items 1 and 2 sit down. Chance 1 each. 2 item 3 gets in with 2 in 3. It throws out one of the two. 3 the bars of 1 and 2 fall to 2/3. All three are level. 4 item 4 gets in with 2 in 4. All bars fall to 1/2. 5 item 5 with 2 in 5: all at 2/5. 6 the stream stops at any moment: the bars are level. 7 a wrong rule: item gets in with 1 in 2 each time. The bars lean to the late ones.
- Numbers: `math`.
- Diagram: none on the page.

**guest-moves-to-his-other-room** (B)
- Place: "Cuckoo filter" in section 4
- Idea: each item has two rooms. If both are full, one guest must go to his own second room, and may push out the next.
- Rests on: "if both candidate buckets for a new fingerprint are full, evict one existing fingerprint and re-insert *it* into its own alternate bucket, repeating"
- Steps: 1 a row of rooms. x may live in 2 or 5. Room 2 is free, x sits down. 2 y: 5 or 7. In 5. 3 z: 2 or 5. Both full. 4 z takes room 5, y must go. 5 y goes to his other room, 7. It is free. 6 find z: look in 2 and 5, never more. 7 delete x: take it out of 2. No one else is hurt. 8 too full: the pushing goes round and round, stop after a limit.
- Numbers: `example`, one seat in each room.
- Diagram: none on the page.
- Same idea elsewhere: `arrays_strings_and_hashing` (cuckoo hashing), `graphs_tries_and_advanced_structures`.

**every-server-bids-for-the-key** (B)
- Place: "Rendezvous (HRW) hashing" in section 4
- Idea: each server gets a number for each key, the highest one wins. A new server takes only the keys where it bids more than all others.
- Rests on: "for a key, compute `weight(key, node) = hash(key, node)` against **every** node and assign the key to whichever node scores highest"
- Steps: 1 three servers, one key. Bids 31, 87, 54: the second has it. 2 four keys more, a small table of bids. 3 each row has one winner. 4 a fourth server comes and bids in each row. 5 it wins one row. This key moves. 6 the other rows keep their winner. Nothing else moves. 7 the second server dies: only its rows look for their next best bid, and they go to different servers.
- Numbers: the bids are an `example`.
- Diagram: none on the page.

### Stills
- t-digest: a line of values with narrow groups at the ends and wide ones in the middle, p50 and p99 marked.
- Growth: `xychart` with set, Bloom filter and HyperLogLog over n (58.8 bytes for each item, 1.2 bytes, 12 KB flat). Diagram 2 has two bars that cannot be to scale.

### Page faults
- Section 14: the four filters are merged by OR into one of the same size. Each was made for 375 million IDs and is half full. The merged one holds 1.5 billion and is 94% full. It says "seen" for 53% of new events (`math`, the page's own formula with 4n). For a merge each filter must be sized for all shards together.
- Section 14 against sections 8 and 9: a false "duplicate" silently drops a real event before billing. 0.1% of 50 million is 50,000 lost events a day. Section 8 says "never use an estimate" for billing counts, section 9 the same. The filter may only be the first check in front of an exact one.
- Last Q of section 12 and its Short: the Bloom filter is "a sublinear-space structure". Section 8 has a paragraph "A Bloom filter is O(n), not flat". The same for the cuckoo and the quotient filter. Section 1 also says the space "does not grow with the input" for the whole family.
- Section 6, reservoir: the mean of 2.0 for each item "Confirms Algorithm R gives every item equal" chance. The mean is always k x trials / N, also for a sampler that takes only the last 100 items. The spread over the items must be shown. The Q says "every item's mean selection count matched", which was not measured.
- Section 6, MinHash: "doubling h to 400 would roughly halve the expected deviation". The variance halves. The deviation falls by a factor of 1.4 (0.027 to 0.019). The error on the page, 0.051, is nearly two of these.
- Section 4 and Q1: deleting from a cuckoo filter "is safe". Only for an item that was put in. Deleting one that never came in can take the fingerprint of another.
- Section 4 and Q: the quotient filter has "worse cache locality than cuckoo's fixed two-bucket probe". The paper that brought it in (Bender and others, "Don't Thrash: How to Cache Your Hash on Flash") says the reverse: "better data locality", "only a small number of contiguous accesses". A cuckoo lookup goes to two far places.
- Section 4: the quotient filter doubles "in place". Each doubling takes one bit from the remainder, so the false yes rate doubles too. Say so.
- Diagram 2: "the estimate lands within +/-8.1M". That is one standard error, so about one estimate in three lies outside. The same in section 2, "within under 1%".
- Section 7: Bitcoin's BIP 37 "used a similar per-block Bloom filter". There the wallet sends its own filter to a peer (`filterload`), one for each connection.
- Section 7: Loki has the filter "over label/value pairs". It is built over structured metadata, and the feature is marked experimental (Grafana documentation).
- Section 11: the package for `probables` is called `pyprobables`.
- Checked and right: 15.90%, 1.01% and 14.79% (my runs: 15.9, 1.0, 14.6), 94.4%, 0.22%.

## spatial_and_persistent_data_structures/spatial_and_persistent_data_structures.md
Uses `geohash-cuts-the-map`, `driver-across-the-cell-edge` and `quadtree-splits-full-boxes` (`hld/geospatial_indexing`), `copy-on-write-tree` (`database`) for path copying, `old-readers-keep-the-old-page` (memory models page) for "Why are persistent structures attractive", `small-tiles-stay-close` (computer architecture page) for the memory layouts.
### Clips

**far-side-needs-no-visit** (A)
- Place: "How a k-d tree partitions the plane" and 6, "k-d tree"
- Idea: go down to the side where the point lies and keep the best distance. If the dividing line is farther away than this best, nothing behind it can win.
- Rests on: "if it exceeds the best distance so far, no point on the far side can be closer"
- Steps: 1 seven points, cut by lines: x = 5, then y = 3 on the left and y = 4 on the right. 2 the question: who is nearest to (1.5, 8)? 3 the root (5, 6) is 4.0 away. Draw a circle of 4.0. 4 we are left of x = 5: point (1, 3), 5.0 away, no better. 5 above y = 3: point (2, 6), 2.1 away. The circle gets small. 6 back: the line y = 3 is 5 away, outside the circle. Leave out what is below. 7 the line x = 5 is 3.5 away, outside too. Leave out the whole right half. 8 three points looked at, four never touched. In the page's test it is 62 of 100,000.
- Numbers: the seven points are an `example`, run with the page's code. 62 is from the page (checked).
- Diagram: adds to the text drawing in section 5.
- Same idea elsewhere: `ml` nearest neighbour pages.

**new-line-goes-in-no-text-moves** (A)
- Place: "Ropes" and the Q on text editors
- Idea: the text lies in pieces under a tree. To put a word in the middle, cut one piece in two and hang things in a new way. The long text stays where it is.
- Rests on: "Inserting text in the middle of a 100 MB document is split, concatenate, concatenate: O(log n) node work and no copying of the 100 MB."
- Steps: 1 one long row: to put a word in, all letters behind it must move. 2 now three pieces under a tree: "Hello, ", "persistent ", "world". Each node knows how long its left part is. 3 where is letter 7? The left part has 18, go left. Then 7 is past "Hello, ", go right, letter 0: "p". 4 put "big " before "world": find place 18. 5 cut the tree there. 6 hang the new word on the left part. 7 hang "world" behind it. 8 the three old pieces were not touched. The old top still shows the old text: undo for free.
- Numbers: the three pieces and letter 7 from the page, the new word is an `example`.
- Diagram: none on the page.

**orders-wait-until-the-box-is-full** (A)
- Place: "B^epsilon-trees: buffering inserts"
- Idea: each node has a box for new entries. They go down one floor only when the box is full, many at once. One trip to the disk carries many entries.
- Rests on: "When a buffer fills, the node flushes the messages destined for the child that would receive the most"
- Steps: 1 a B-tree: each new entry goes all the way down, one trip for each floor. 2 the other tree: a new entry goes in the box at the top. Done. 3 the box fills up. 4 most of its entries belong to the second child. They go down together, one trip. 5 that box fills later and sends its own load further. 6 a question: walk down, look in each box on the way, a newer entry may still wait there. 7 count: 0.19 trips for an insert against 2.99. 8 a question takes twice as many: 5.98 against 2.99.
- Numbers: from the page.
- Diagram: adds to the bar chart.
- Same idea elsewhere: `lsm-flush-and-compact` (`database`) is the relative with files.

**index-is-the-way-down** (B)
- Place: "Bit-partitioned vector trie (32-way)"
- Idea: cut the index into groups of five bits. Each group says which door to take. A change copies only the three nodes on this way.
- Rests on: "The index itself is the path: each 5-bit chunk selects one of 32 children."
- Steps: 1 index 1500 in bits: 00001 01110 11100. 2 the first group is 1: second door of the root. 3 the second group is 14: door 14. 4 the third is 28: seat 28 in the leaf. There it is. 5 now change it: copy the leaf, 32 seats. 6 copy the node above and the root. 7 the first 1,024 entries hang on both roots. 8 three nodes copied, 2,000 entries, two versions.
- Numbers: from the page.
- Diagram: replaces the text drawing.

**count-the-ones-to-find-the-seat** (B)
- Place: "HAMT: hash map in the same shape"
- Idea: 32 possible children, only a few are there. A row of 32 bits says which. The number of ones before yours is your seat in the short list.
- Rests on: "compute the array position as the number of set bits below f"
- Steps: 1 a full list has 32 places, 28 of them empty. 2 keep only four children and a row of bits: ones at 1, 4, 5, 7. 3 look for 5: the bit is on, it is there. 4 count the ones below 5: two. Seat 2. 5 look for 3: the bit is off. Not there, no look at the list. 6 put 3 in: one 1 below it, so seat 1. The others move up by one, the bit goes on.
- Numbers: from the page.
- Diagram: none on the page.

**two-boxes-overlap-look-in-both** (B)
- Place: "R-trees in one paragraph" and the Q on polygons
- Idea: shapes are kept in boxes, boxes in larger boxes. A search opens each box that touches the point. Where boxes lie on top of each other it must open two. The box is only a first guess, the real shape decides.
- Rests on: "A search descends into **every** child whose MBR intersects the query, so overlapping MBRs cost extra paths"
- Steps: 1 seven shapes, a box round each. 2 near ones go in a larger box, three in all. 3 a point: is it in one of the shapes? 4 two large boxes cover it. Open both, leave the third. 5 inside: two small boxes cover the point. 6 test the real shapes: one holds it, for the other it is only in the corner of the box. 7 a new shape comes in: it goes to the box that must grow the least.
- Numbers: `example`.
- Diagram: none on the page. The R-tree has only text.
- Same idea elsewhere: `hld/geospatial_indexing`, `database` GiST pages.

### Stills
- Van Emde Boas layout: one small tree of 15 nodes, numbered once row by row and once in groups of three, with the memory strip below and the blocks a search touches.
- Finger tree: short lists at both ends and the nested tree in the middle, for "abcdefghij".
- S2 and H3: a square with 4 children that fill it, a hexagon with 7 that stick out at the edge.

### Page faults
- Pitfall 2: at 60 degrees north a query with `sqrt(dlat^2 + dlon^2)` "returns an ellipse twice as wide as it should be". It is half as wide. One degree east is only 55.6 km there, one degree north 111.2 km (`math`, the page's haversine). So the query misses points in the east and west. It does not find too many.
- Section 4 and 7: Scala's `Vector` as a bit-partitioned trie. Since Scala 2.13.2 the source says "Vectors are implemented by radix-balanced finger trees of width 32" (`Vector.scala`).
- Section 5: "The Section 6 code counts 4 shared and 4 new nodes". The code there only has two asserts and counts nothing. The numbers are right.
- Pitfall 4: "50 test drivers", then "Each split puts all five points into the same child".
- Sections 6 and 14: `Index` uses `geohash_encode` and `haversine_m`, and pitfall 1 uses `haversine_m` before it is shown. "All code is executable" is true only after joining blocks. One line would help.
## case_studies/autocomplete_and_string_search.md

Uses `words-share-their-start` (from `graphs_tries_and_advanced_structures`) at "Optimal A", `slide-the-word-not-the-text` and `one-walk-finds-all-words` (from `graph_and_string_algorithms`) at "Optimal B" and Variation 3, and `one-letter-out-one-letter-in` (same page) at "Optimal C".

### Clips
- B **word-measures-itself** (section 4, `build_failure_function`): the `fail` table is built by sliding the word along itself, with a fall back on a miss. Also for `graph_and_string_algorithms`.
- B **one-row-for-each-letter** (Variation 2): each step down the trie adds one row of the edit table, and a branch over the budget is cut.
- B **same-endings-kept-once** (Q on DAWG): a trie folds its equal endings into one.

### Stills
- Section 8 or Q "millions of completions": a trie with a short top-3 list on each node, the walk for one prefix reads one list and opens no child.

### Page faults
- Section 3: "This ensures every text character is examined at most once." The next sentence allows 2 * (n + m) comparisons, and the page's own trace looks at `text[5]` three times. Right: the text mark never goes back.
- The 40-operation figure (Block 1 comment, Mistake 1: "O(10 + 30) = 40 operations per request", 125,000x, 1 worker) needs a cached top-k on each node. The page's `suggestions()` visits the whole subtree and sorts it, as its docstring and the last-but-one Q say. So the chart "Trie lookup 1 worker" is not true for this code and short prefixes.
- Mistake 6: "a false negative means a missed attack; a false positive means a spurious alert. Both are acceptable at low rates but catastrophic if the hash is not collision-resistant". Rabin-Karp has no false negatives, and the sentence says both yes and no.
- Section 7, GitHub Code Search with "SIMD-accelerated variants of Boyer-Moore-Horspool", and Q suffix array "Sphinx, some Elasticsearch analyzers" use suffix arrays or FM-index: `needs source`, both look doubtful.

## case_studies/case_studies.md

Nothing. An index page: tables and one dependency map.

## case_studies/design_lru_cache.md

### Clips

**use-moves-to-the-front** (A)
- Place: section 3, "Sentinel / Dummy Nodes"
- Idea: the map jumps straight to a node, the list moves it to the front, so the node at the tail is always the one that was not used for the longest time.
- Rests on: "A hash map tracks where each node lives; a doubly-linked list maintains access order."
- Steps: 1 capacity 3: head, A, B, C, tail, and a map with three arrows to the nodes. 2 get(B): the map gives the node, no walk. 3 cut B out: A and C join. 4 put B behind head: B, A, C. 5 put(D): the cache is full. The node before tail is C. 6 take C out of the list and its key out of the map. 7 D goes behind head: D, B, A. 8 each call changed a few arrows, at any size.
- Numbers: A to D and the order from the three flowcharts. Capacity 3 follows from them.
- Diagram: replaces the three list flowcharts. Keep the map flowchart, which has the values. All three states and the "sentinel" labels must be in the clip.
- Same idea elsewhere: `lld/` LRU cache, `hld/caching`, `database` buffer pool pages, `python/`, `java/collections_internals` (LinkedHashMap). One clip, owner this page.

**two-readers-tie-a-loop** (B)
- Place: Mistake 2: two `get` calls change pointers at the same time, so `get` needs the write lock. The page gives no order of the writes that makes the loop: the writer must choose one and label it an example.

For the two-list cache (section 7, Linux) use `scan-stays-out-of-hot-pages` (`database`). For LRU against LFU use `last-use-or-number-of-uses` (`hld`).

### Stills
- Variation 1 (LFU): the map from key to (value, count), one short list for each count, and the `min_freq` mark, before and after one `get`.

### Page faults
- Variation 3 and Q "distributed LRU": the text says "Consistent hashing routes each key to exactly one shard", the diagram says `hash(key) mod N`, and the Q says "Use consistent hashing" and then "`hash(key) % 10`". Mod N is not consistent hashing. Both then give Redis Cluster as the model, which uses 16384 hash slots (Redis Cluster specification, already checked for `sorting_and_searching`).
- Q distributed: "replicas track the same order via replication log. This is essentially how Redis Cluster works": a Redis replica does not copy the recency order, the primary sends a delete for each key it evicts. `needs source`.
- Section 2, Approach 1: the table says `put` is O(n), the code sorts the list in each eviction, which is O(n log n).
- Section 7: "The cache is sharded by content type (images, scripts, documents) with per-shard LRU eviction" (Chrome and Firefox): `needs source`, looks wrong.

## case_studies/dynamic_programming_patterns.md

Uses `each-answer-worked-out-once` for 4.1 to 4.3, `equal-letters-step-down-the-diagonal` for the LCS table, `each-cell-asks-two-cells-above` and `one-row-filled-the-wrong-way` (all from `dynamic_programming`) for the knapsack tables and 4.4.

### Clips

**each-amount-looks-back-by-each-coin** (A)
- Place: section 3, "Pattern 1 — Linear DP: Coin Change" (copy the heading from the page)
- Idea: each amount asks every coin "how many coins did I need one coin ago?" and keeps the smallest answer plus one.
- Rests on: "`dp[a]` = minimum number of coins to make amount `a`."
- Steps: 1 a row of amounts 0 to 11, only 0 is filled with 0. 2 amounts 1 to 4 can use only coin 1: 1, 2, 3, 4. 3 amount 5 looks back 1 and 5: it takes 0 + 1. 4 amount 6 takes coin 6: 1. 5 amount 9 takes coin 9: 1. 6 amount 11 looks back to 10, 6, 5 and 2. 7 the cells at 6 and 5 hold 1: answer 2, coins 5 and 6. 8 "largest coin first" would take 9, 1, 1: three coins.
- Numbers: coins 1, 5, 6, 9 and amount 11 from 4.7. The row is `math` (run the page's code). Step 8 is `math`.
- Diagram: none on the page.
- Same idea elsewhere: `dsa_patterns/dynamic_programming.md`, `dynamic_programming` module, `dsa_patterns/greedy.md` (where greedy fails). One clip.

**three-neighbours-price-one-letter** (A)
- Place: 4.9, "Edit Distance (Levenshtein)"
- Idea: each cell is the cheapest of three moves, delete from above, insert from the left, change from the diagonal, and equal letters cost nothing.
- Rests on: "Edit Distance match: take the diagonal (no cost); mismatch: 1 + min of delete (up), insert (left), substitute (diagonal)."
- Steps: 1 horse down the side, ros on top, first row 0 1 2 3, first column 0 to 5. 2 h against r: change, 1. 3 o against o: equal, copy the diagonal. 4 the rows r, s and e fill. 5 the last cell is 3. 6 walk back: change h to r. 7 delete r. 8 delete e: horse is ros in 3 edits.
- Numbers: horse, ros, 3 from the page. The table is `math` (run the code). The way back is `math`.
- Diagram: none on the page.
- Same idea elsewhere: `dynamic_programming` module (edit distance), `dsa_patterns/dynamic_programming.md`, `llm` evaluation metrics. One clip.

**each-square-adds-two-roads** (B)
- Place: 4.10, unique paths: one row is updated in place, each cell adds its left neighbour.

### Stills
- Section 3, grid DP: a 3 x 7 grid with the path count in each cell, 28 in the corner, one cell shown as above plus left. Skip it if the B clip is made.

### Page faults
- Q Myers: "Myers diff restricts operations to insert and delete only (no substitutions ...)" and "but it computes the same minimum edit distance". Without substitution the minimum is another number (one changed letter costs 2, not 1). Section 7 also says "the underlying recurrence is the same" and "insert/delete operations in the Levenshtein model". It is the LCS distance, not Levenshtein.
- Section 5, "Space Optimisation Rules": "depends only on `dp[i-1][j]` and `dp[i][j-1]` (diagonal or row-left)". Neither of the two is the diagonal. Read "above or left".
- Section 7: that Google autocorrect, the iOS keyboard and Word all use Levenshtein distance "at their core", and that Civilization VI and Starcraft use grid DP: `needs source`.

## case_studies/graph_traversal_and_shortest_path.md

Uses `nearest-open-place-is-final` and `minus-road-comes-too-late` (both from `graph_and_string_algorithms`) for Dijkstra and Mistake 2. The island walk, Kahn's order and the lazy heap with old entries belong to `dsa_patterns/graph_traversal.md`, `topological_sort.md` and `shortest_path.md`.

### Clips

**marked-late-queued-twice** (A)
- Place: section 4, "BROKEN→FIX Block 1"
- Idea: if a node is marked only when it leaves the queue, each neighbour that sees it before that puts it in again, so the answer is right but the queue swells.
- Rests on: "A node is enqueued once for every in-edge from an already-expanded node, so the queue holds up to E entries instead of V."
- Steps: 1 five nodes where each node points to all others, and an empty queue. 2 broken way: take node 0, put 1, 2, 3, 4 in. 3 take 1: put 0, 2, 3, 4 in again. 4 the queue grows, with copies in one colour. 5 copies leave and are thrown away, the order of visits is still 0 1 2 3 4. 6 start again: mark a node when it goes in. 7 the queue never holds a node twice. 8 512 nodes: 261,121 against 511.
- Numbers: 261,121 and 511 from the page. Five nodes are `example`.
- Diagram: none on the page.
- Same idea elsewhere: `dsa_patterns/graph_traversal.md`, `dsa_patterns/tree_bfs.md`, `graph_and_string_algorithms`. One clip.

**one-round-one-more-flight** (B)
- Place: section 6, cheapest flights within K stops: Bellman-Ford rounds add one flight each, so K stops need K+1 rounds. Offer to `dsa_patterns/shortest_path.md`.

**deep-first-finds-the-long-way** (B)
- Place: Mistake 3: DFS reaches node 3 in 3 hops, the layers of BFS in 2. The still on the page shows the two paths.

### Stills
- None. The page has the DAG, the weighted graph, and the traces.

### Page faults
- Section 5, the routing text: "an all-pairs requirement only outgrows per-source Dijkstra once V passes roughly 400, at which point Floyd-Warshall's O(V^3) becomes competitive." The flowchart above and section 6 say the opposite: Floyd-Warshall for V under 400, Dijkstra from each source above it.
- Q eager and lazy: "a heap that supports O(log V) decrease-key (e.g., a Fibonacci heap in theory)", and the Q before it: "the O(log V) decrease-key operation that a Fibonacci heap provides". A Fibonacci heap does decrease-key in O(1) amortized, which is why the same answer gets O(E + V log V).
- Q lazy deletion: "The first time a node is popped with `d == dist[u]`, that is its shortest distance (all earlier entries for the same node were stale and skipped)". The shortest entry leaves the heap first, so the stale ones come after it.
- Section 7, npm: "A circular dependency triggers an error equivalent to Kahn's count mismatch." npm installs packages that depend on each other in a circle: `needs source`.
- Section 7, LinkedIn with a bloom filter for the visited set: `needs source`.

## case_studies/interval_and_scheduling_problems.md

The plain merge walk belongs to `dsa_patterns/merge_intervals.md`. For the heap form of the task scheduler use `same-task-must-wait` (`heaps_and_priority_queues`). For "earliest end first" use `first-to-end-leaves-most-room` (`greedy_and_divide_and_conquer`).

### Clips

**first-room-to-free-takes-the-next** (A)
- Place: section 3, "Meeting Rooms II — Min-Heap on End Times"
- Idea: sorted by start, each meeting asks only the room that ends first. If that one is still busy, all are busy.
- Rests on: "we only need to know when the earliest-ending meeting finishes."
- Steps: 1 three meetings on a time line: 0 to 30, 5 to 10, 15 to 20. An empty list of end times. 2 the first opens room 1, list 30. 3 the next starts at 5, the smallest end is 30: busy, open room 2, list 10, 30. 4 the third starts at 15, the smallest end is 10: free. 5 it takes room 2, and 10 becomes 20. 6 no more meetings: the list has two entries, two rooms. 7 meeting 0 to 30 overlaps both others, but they do not overlap each other.
- Numbers: all from the page.
- Diagram: adds to the text timeline and heap trace. Keep the flowchart.
- Same idea elsewhere: `dsa_patterns/sweep_line.md`, `dsa_patterns/merge_intervals.md`, `greedy_and_divide_and_conquer`. One clip, owner this page unless a pattern page makes the same heap walk.

**unsorted-list-loses-a-stretch** (B)
- Place: "BROKEN -> FIX: merging without sorting": on [3,5], [1,2], [2,4] the walk only pushes the end to the right and loses 1 to 3.

**frames-of-three-with-gaps** (B)
- Place: "Task Scheduler — Frame Model" (copy the heading from the page): the most frequent task sets the frames, the others fill the gaps.

**two-guests-never-meet** (B)
- Place: "BROKEN -> FIX: O(n^2) brute-force room check": counting all that overlap one meeting says 3 rooms, the peak at one time is 2.

### Stills
- None. The page has a timeline, a heap trace and a frame picture.

### Page faults
- Section 5, "Meeting Rooms II — Heap State Evolution": the rows are called "Room A", "Room B", "Room C", one for each meeting, while the answer is 2 rooms. The text then says "C reuses B's room instead of taking a third one". Call the rows meetings.
- Mistake 4: "10^9 operations per request" at "100 requests/second peak" that "saturated 4 CPU cores continuously" is 10^11 operations a second. The same block gives 10^7 a second for Python, so one request takes about 100 s, not "~8 seconds", and the next lines say 10 seconds and 0.013 seconds.
- Section 7, GitHub Actions `wait-timer` as a place "where deployments must cool down between re-runs to prevent cascading failures": it delays the start of a job. `needs source`.

## case_studies/top_k_and_streaming_problems.md

No clip of its own. The size-k heap belongs to `dsa_patterns/top_k_elements.md`, the two-heap median to `dsa_patterns/two_heaps.md`. For the sketch use `smallest-of-four-counters` (`hld`). For Variation 5, shards that hide the true winner, use `top-lists-lose-a-word` (`database`).

### Clips
- B **count-is-the-shelf-number** (section 3, bucket sort): each value goes to the shelf of its count, and a walk from the top shelf takes k. Offer to `dsa_patterns/top_k_elements.md`.
- B **upper-half-starves** (Mistake 2): with the copied condition all values pile up in the lower heap, and [1, 2] gives 2.0. Offer to `two_heaps.md`.

### Stills
- None.

### Page faults
- Section 4 (BROKEN -> FIX 2) and Mistake 3 report the same "0.311 us per event" for two structures: a median that only grows, and a sliding window of 10K with lazy deletion, which does more work. One figure is copied or wrong. `needs source` (a measurement).
- Q exact and approximate: "CMS for candidate selection, then exact counts only for the top-K candidates. This gives exact results for the true top-K". The counts of the past cannot be made exact after the fact without a second read of the stream, and nothing proves that the true top K are all candidates.
- Q p99: "Apache Druid's quantiles sketches use t-digest". Druid's usual quantile sketch is the DataSketches one: `needs source`.
- Section 7: Flink's `TopNFunction` as a min-heap, Twitter's sketch with halving, the Google Ads heaps and "10M+ packets/sec on a single NIC with <1% CPU overhead": `needs source`.

## dsa_patterns/ai_assisted_round_playbook.md

Nothing to clip: advice, tables, one flowchart of the loop and a text transcript. No still is missing.

### Page faults
- "Purpose & How to Use": "use §2 as a pre-interview checklist, §5 as your prompt-quality reference". The prompt ladder is §4. §5 is the verification checklist and §2 is the list of platforms.

## dsa_patterns/backtracking.md

Uses `dead-end-gives-the-cell-back` (`recursion_and_problem_solving_patterns`) for the grid case (Word Search).

### Clips

**one-list-walks-the-tree** (A)
- Place: section 2, "Subsets of `[1, 2]`", and section 8
- Idea: there is only one list. Each choice adds to it and the pop takes it back, so the same list stands for each node of the tree in turn.
- Rests on: "the \"undo\" step is what lets the same `path` variable represent a *different* node"
- Steps: 1 one empty list and an empty result. Copy the list: []. 2 add 1, copy [1]. 3 add 2, copy [1, 2]. 4 pop 2, pop 1: the list is empty again. 5 add 2, copy [2], pop. 6 four subsets. 7 start again without the pop: after [1, 2] the list stays. 8 add 2: [1, 2, 2], and [2] never comes.
- Numbers: all from the two traces of section 8.
- Diagram: adds to the include or exclude tree, which has another call order than the trace. Keep both.
- Same idea elsewhere: `case_studies` none, `recursion_and_problem_solving_patterns`. One clip.

**queen-steps-back** (A)
- Place: section 4, "Annotated Walkthrough", N-Queens n = 4
- Idea: put one queen in each row, reject a column as soon as it is attacked, and take the last queen back when a row has no free square.
- Rests on: "**pruning happens BEFORE recursing**, not after building a complete (invalid)"
- Steps: 1 a 4 x 4 board, queen at row 0 column 0. 2 row 1: columns 0 and 1 are attacked, take 2. 3 row 2: all four attacked: take the queen of row 1 back. 4 row 1 column 3, row 2 column 1. 5 row 3: nothing free, go back two rows, then to row 0. 6 queen at row 0 column 1. 7 rows 1 to 3 take columns 3, 0, 2: one answer. 8 the mirror gives the second: 2, 0, 3, 1.
- Numbers: all from the trace. 2,056 against 19,173,960 for n = 8 can stand in the last caption.
- Diagram: none for the board.
- Same idea elsewhere: `recursion_and_problem_solving_patterns` if it has N-Queens.

**same-value-twice-at-one-level** (B)
- Place: section 6, Subsets II on [1, 2, 2]: the second 2 is skipped as a sibling, not as a child.

### Stills
- None.

### Page faults
- Template 1 is titled "Subsets (include/exclude recursion)", and the trees of §2 and §5 are include or exclude trees with 15 nodes for [1, 2, 3]. The code is the loop from `start`, which visits 8 nodes, one for each subset.
- Q "DP instead of backtracking": "Memoizing on `(start_index_irrelevant, remaining)`". To count combinations the start index matters. Without it the count is of ordered sequences. §9 says `(remaining_target, index)`.

## dsa_patterns/bit_manipulation.md

Uses `same-switch-twice-does-nothing`, `borrow-clears-the-lowest-one` (`number_systems_and_bit_manipulation`) and `jump-by-the-lowest-bit` (Fenwick).

### Clips

**carry-stops-at-the-lowest-one** (A)
- Place: section 6, "Power-of-two / lowest-bit-isolation family"
- Idea: flip all bits, then add 1: the carry runs up the low ones and stops at the old lowest 1, so n and -n share that one bit only.
- Rests on: "identical to `n` from the lowest set bit"
- Steps: 1 eight lamps for 12: 0000 1100. 2 flip all: 1111 0011. 3 add 1: the first lamp goes off, the carry moves. 4 the second goes off, moves. 5 it lands on a dark lamp, lights it, stops: 1111 0100. 6 lay it over 12: keep lamps on in both. 7 only the lamp worth 4 stays. 8 above it the two rows are opposite, below both are dark.
- Numbers: n = 12, all from the walk.
- Diagram: none; replaces the two text blocks.
- Same idea elsewhere: `number_systems_and_bit_manipulation` (two's complement), Fenwick clip.

- B **each-column-counts-to-three** (section 8): XOR on [2, 2, 3, 2] gives 1; count the ones in each column, mod 3, and 011 is left.
- B **one-bit-splits-the-two-singles** (Single Number III flowchart): one differing bit sends a and b to two groups, twins stay together. Page has no numbers.
- B **the-counter-picks-the-subsets** (bitmask enumeration): count 000 to 111, each lit bit takes its item.

### Stills
- Section 6, bitmask enumeration: grid of masks 000 to 111 against three items, cell filled when taken, with the subset at the end of each row.

### Page faults
- Section 6: "Fenwick tree" index step "(see [`database_and_storage_fundamentals/`]... for index structures that use this)". That page does not mention Fenwick or binary indexed trees.

## dsa_patterns/cyclic_sort.md

### Clips

**each-swap-sends-one-home** (A)
- Place: section 2 and the walk in section 5
- Idea: stay at one slot and send its value to where it belongs; a value at home never moves again, so there are fewer swaps than values.
- Rests on: "the run can perform at most `n - 1` swaps *in total*"
- Steps: 1 five slots 3 1 5 4 2, homes 1 to 5 under them, a pointer at slot 0. 2 3 flies to slot 2, 5 comes back. 3 5 flies to slot 4, 2 comes back. 4 2 flies to slot 1, 1 comes back. 5 1 is home: three swaps, each locked one value. 6 the pointer walks on, no more swaps. 7 8 checks, ceiling 9.
- Numbers: all from the table in section 5.
- Diagram: replaces the text trace, adds to the decision flowchart.
- Same idea elsewhere: none.

- B **two-equal-values-swap-for-ever** (section 8): on [3, 1, 1] the broken test swaps 1 with 1 and the screen never changes; the value test moves on.

### Stills
- Q on cycle decomposition: [3, 1, 5, 4, 2] as slot-to-home arrows, one loop of four and one loop of one, so 3 swaps = 5 - 2.

### Page faults
- Section 8: "swap `nums[0]` and `nums[2]`: both equal `1`... after swap `nums = [1, 1, 3]`". Before that swap the two values are 3 and 1.

## dsa_patterns/dsa_patterns.md

Nothing to clip: index of cue tables with a decision tree and a chart. No still is missing.

### Page faults
- Section 2: "each row is the largest `n` at which that complexity class still fits the budget" of 10^8. The same walk gives n = 12 as 4.8 * 10^8 and n = 500 as 1.3 * 10^8, both over it.
- Section 2 walk: "25 O(2^(n/2)) 4.1 * 10^3". 2^12.5 is 5.8 * 10^3; 4.1 * 10^3 is 2^12.
- Constraint table: "sieve of Eratosthenes (n/ln n)". The sieve is O(n log log n); n / ln n is about the count of primes.

## dsa_patterns/dynamic_programming.md

Uses `each-answer-worked-out-once`, `each-cell-asks-two-cells-above`, `one-row-filled-the-wrong-way`, `equal-letters-step-down-the-diagonal` (`dynamic_programming/dynamic_programming.md`) and `each-amount-looks-back-by-each-coin` (`case_studies/dynamic_programming_patterns.md`).

### Clips
- B **coins-outside-counts-each-mix-once** (Q on Coin Change II): coins in the outer loop count 1+2 once, amounts outside count 1+2 and 2+1. Page has no numbers.
- B **zero-never-gets-smaller** (section 8): a row that starts at 0 stays 0 under min.
- B **smallest-tail-gets-replaced** (Q on LIS): `tails` stays sorted while values are replaced. Page has no values, so the still of the module page stays.

### Stills
- None.

### Page faults
- None found.

## dsa_patterns/fast_and_slow_pointers.md

### Clips

**fast-meets-slow-then-both-walk** (A)
- Place: section 4, the trace on 1 2 3 4 5 6 with 6 back to 3
- Idea: in the loop the fast pointer gains one node each step, so they meet; then a pointer from the head and one from the meeting node, both at one step, meet at the loop start.
- Rests on: "they will meet again exactly"
- Steps: 1 a tail 1 2 and a ring 3 4 5 6, both pointers on 1. 2 2 and 3. 3 3 and 5. 4 4 and 3: fast has gone round. 5 5 and 5: they meet, 8 hops against 4. 6 slow goes back to 1. 7 2 and 6. 8 3 and 3: the loop starts here.
- Numbers: all from section 4.
- Diagram: adds to the two-phase state diagram, replaces the text trace.
- Same idea elsewhere: `linked_lists_stacks_and_queues` points to this.

- B **the-gap-shrinks-by-one** (section 5): gap 2, 1, 0 on the ring of four, so fast cannot jump over slow.
- B **slow-stops-at-the-middle** (section 2): fast reaches the end when slow is half way.
- B **fixed-gap-slides-to-the-end** (remove nth): fast goes n ahead, both walk, slow stops before the node to remove.

### Stills
- Q on Find the Duplicate: a short array drawn as index-to-value arrows, the two arrows into the duplicate marked as the loop entry. Page gives the rule but no array values.

### Page faults
- Section 5: "Total is bounded by roughly `4n` pointer moves". The paragraph's own parts add to 5n: slow n, fast 2n, phase 2 two times n.

## dsa_patterns/graph_traversal.md

Uses `marked-late-queued-twice` (`case_studies/graph_traversal_and_shortest_path.md`) for the mark-at-enqueue rule.

### Clips

**each-island-is-sunk-once** (A)
- Place: section 4, the 4 x 4 grid
- Idea: the scan finds one land cell, counts 1, and the walk turns all land joined to it into water, so the scan never counts it again.
- Rests on: "that's what prevents re-visiting and what lets the outer scan"
- Steps: 1 a 4 x 4 grid: four land cells top left, one at (2,2), one at (3,3). 2 the scan stops at (0,0): count 1. 3 sink it, go down to (1,0), sink. 4 right to (1,1), sink. 5 up to (0,1), sink. 6 all calls return. 7 the scan goes on over water to (2,2): count 2. 8 (3,3) only touches it at a corner: count 3.
- Numbers: all from the trace.
- Diagram: none for the walk; replaces the indented call trace.
- Same idea elsewhere: `graphs_tries_and_advanced_structures`, `recursion_and_problem_solving_patterns` if they count islands.

- B **all-sources-start-together** (section 2, Rotting Oranges): two rotten cells spread one ring a minute, done at minute 2. The page shows the three frames.
- B **sunk-too-late-calls-go-round** (section 8): two cells call each other until the stack ends; mark first and it stops. The flowchart shows it.

### Stills
- None.

### Page faults
- Section 8 re-trace: "-> dfs_fixed(0,1): grid[0][1]=\"1\" -> sink to \"0\" immediately", as a call made by (0,0) at the end. The earlier call from (1,1) goes up to (0,1) and sinks it first, as the trace of section 4 shows.
- Section 8: "on any region with a cycle (which a 2x2+ block of land always has)". The broken code loops on two adjacent cells, with no cycle.

## dsa_patterns/greedy.md

Uses `first-to-end-leaves-most-room` (`greedy_and_divide_and_conquer`) for the interval sort key and the exchange walk, and `two-rarest-join-first` for Huffman and Connect Sticks.

### Clips

**one-jump-for-each-level** (A)
- Place: section 4, Jump Game II on [2, 3, 1, 1, 4]
- Idea: one walk over the array with two fences: the end of this jump's reach, and the farthest place seen for the next one. A jump is counted when the walk hits the first fence.
- Rests on: "`current_end` marks \"the farthest you can be standing"
- Steps: 1 five boxes 2 3 1 1 4, two fences at 0. 2 box 0: far fence to 2. 3 the walk is on the near fence: jumps 1, near fence moves to 2. 4 box 1: far fence to 4. 5 box 2 is the near fence: jumps 2, near fence to 4. 6 box 3: nothing changes. 7 two jumps: 0, 1, 4.
- Numbers: all from the page.
- Diagram: replaces the level flowchart and the text trace.
- Same idea elsewhere: `greedy_and_divide_and_conquer` if it has Jump Game.

- B **big-coin-strands-four** (section 5): coins 10, 7, 1 for 14: greedy takes 10 and four ones, 7 + 7 is left unused.
- B **empty-tank-moves-the-start** (Gas Station): when the tank goes below zero, all starts up to here drop out. Page has no numbers.

### Stills
- None.

### Page faults
- Section 5 walk: "OPT starts with [1,100]  ->  nothing else fits" and after the swap 3 intervals. OPT is the optimal solution in the argument above it, so it cannot hold 1 when 3 exist.

## dsa_patterns/hashing_patterns.md

Uses `all-keys-one-slot` and `full-array-doubles` (`arrays_strings_and_hashing`), `use-moves-to-the-front` (LRU case study) and `one-letter-out-one-letter-in` (rolling hash).

### Clips

**only-a-run-start-counts** (A)
- Place: section 2 sub-pattern 4, and section 8
- Idea: count forward only from a number with no number before it, so each number is walked once; without that test the same run is walked again from every place.
- Rests on: "Each run is \"counted forward\" exactly once, by its start"
- Steps: 1 a set 100 4 200 1 3 2 as tiles. 2 100: no 99, count 1. 3 4: 3 is there, skip. 4 200: count 1. 5 1: no 0, walk 1 2 3 4: length 4. 6 3 and 2 skip. 7 now without the test, on 1 2 3 4 5: walks of 5, 4, 3, 2, 1. 8 for 10,000 numbers: about 5 * 10^7 steps.
- Numbers: set from section 2, the 10,000 case from section 8; the run of 5 is `math`.
- Diagram: replaces the text walk, the bar chart stays.
- Same idea elsewhere: `arrays_strings_and_hashing` points to this.

- B **partner-already-seen** (Two Sum): 2 goes into the map, 7 asks for 2 and finds it. Two steps only.
- B **last-one-fills-the-hole** (Insert Delete GetRandom): the deleted place takes the last item, then pop.

### Stills
- None.

### Page faults
- Section 8: "doing exactly `10000` total lookups across the whole run" and the chart. The test `num - 1` is one more lookup for each number, so the fixed version makes about 20,000.
- Q on Two Sum with O(1) space: "O(1) space is *not* achievable in general". Two nested loops keep the indices and use O(1) space; the limit is on O(n) time with O(1) space.

## dsa_patterns/in_place_linked_list_reversal.md

### Clips

**three-hands-turn-the-arrows** (A)
- Place: section 2, reversing 1 -> 2 -> 3
- Idea: hold on to the rest of the list, turn one arrow back, step on; if the arrow turns first, the rest is lost.
- Rests on: "you cannot let go of `curr.next`"
- Steps: 1 nodes 1 2 3 with arrows, marks prev, curr, next. 2 next holds 2. 3 the arrow of 1 turns to nothing. 4 prev and curr step on. 5 the same for 2. 6 the same for 3, prev is the new head. 7 start again, turn the arrow of 1 before holding 2. 8 2 and 3 drift away, the loop ends with 1 alone.
- Numbers: all from the pointer table and section 8.
- Diagram: replaces both text traces, adds to the cue flowchart.
- Same idea elsewhere: `linked_lists_stacks_and_queues` points to this.

- B **turn-the-middle-then-two-joins** (sub-range 2 to 4): turn 2 3 4 alone, then join node 1 to 4 and node 2 to 5.
- B **pairs-turn-on-the-way-back** (section 4, k = 2 on 1..5): each call turns its pair, the returns join them, 5 stays.

### Stills
- Q on Reorder List: three rows for 1 2 3 4 5: split at the middle, second half turned, the two halves zipped to 1 5 2 4 3.

### Page faults
- None found.

## dsa_patterns/interview_execution_playbook.md

Nothing to clip: scripts, rubric and a transcript. The heap and bucket traces belong to `top_k_elements.md`. No still is missing.

### Page faults
- Section 7: "Implement's range (15-20) is 5 minutes wide, the same absolute width as Understand's (3-5)". Understand's range is 2 minutes wide.
- Section 4: "never sit in silence for more than ~30 seconds", offered as "the same decision tree" as `dsa_patterns.md` section 9, which says "Never sit silent for over 90 seconds".
- Links into `dsa_patterns.md` are one section off: "README §5 tree" (the tree is section 4) and "§3 (constraints->complexity table), §4 (cue->pattern table)" (they are sections 2 and 3).

## dsa_patterns/k_way_merge.md

Uses `external-merge-sort` (`database/query_execution_and_join_algorithms`) for merging many sorted runs and `merge-takes-the-smaller-head` (`sorting_and_searching`) for k = 2.

### Clips
- B **heap-stays-at-three** (section 5): 8 numbers pass through a heap that holds one head of each list; each take is followed by one put from the same list. The table shows it.
- B **range-closes-on-three-lists** (LC 632): take the smallest, push its follower, watch the gap to the largest.
- B **three-pointers-make-the-next-ugly** (Ugly Number II): the smallest of three products goes on the end and its pointer moves. Page has no values.

### Stills
- None.

### Page faults
- Q on parallel merge: "disjoint buckets (e.g., by a hash or range partitioner)" and then "concatenate the per-bucket sorted results in bucket order". Hash buckets put neighbours in different buckets, so the joined result is not sorted. Only range buckets work.

## dsa_patterns/matrix_traversal.md

### Clips

**new-zeros-make-more-zeros** (A)
- Place: section 8, Set Matrix Zeroes
- Idea: if the scan writes zeros as it goes, it later reads its own zeros as real ones and clears more rows and columns.
- Rests on: "the zeros \"bleed\" across the matrix"
- Steps: 1 a 3 x 3 of ones with a 0 in the middle. 2 the scan reaches (1,1): row 1 and column 1 go to 0. 3 the next cell (1,2) is now 0: column 2 goes. 4 (2,1) is 0: row 2 goes. 5 only three cells are left: one corner should be four. 6 again: first only note row 1 and column 1. 7 then write: four corners stay.
- Numbers: the 3 x 3 and both results from section 8.
- Diagram: none on the page.

**four-walls-close-in** (A)
- Place: section 4, the 3 x 4 spiral
- Idea: walk one side, move that wall in, and test before the bottom and left sides that a row or column is still there.
- Rests on: "the boundaries themselves guarantee we never revisit a cell"
- Steps: 1 a 3 x 4 grid with four walls. 2 top row 1 2 3 4, top wall down. 3 right side 8 12, wall in. 4 bottom 11 10 9, wall up. 5 left 5, wall in. 6 second round: 6 7, top wall passes bottom wall. 7 the test stops the walk back over 6 7. 8 the list reads 1 2 3 4 8 12 11 10 9 5 6 7.
- Numbers: all from the trace.
- Diagram: replaces the text trace, adds to the loop flowchart.

- B **mirror-then-flip-turns-the-picture** (section 2): swap across the diagonal, then turn each row: a quarter turn. Three grids on the page show it.
- B **wave-reaches-the-target** (section 5, BFS on 3 x 4 with two walls): 5 moves. The table shows it.
- B **two-states-in-one-cell** (Game of Life): read bit 0, write bit 1, then shift. Page has no board.

### Stills
- None.

### Page faults
- Section 8: "two cells later it *reads back* the zero it just wrote at `(1,2)`". (1,2) is the next cell after (1,1).

## dsa_patterns/merge_intervals.md

Uses `first-room-to-free-takes-the-next` (interval case study) for Meeting Rooms II and `first-to-end-leaves-most-room` (`greedy_and_divide_and_conquer`) for the end-time key.

### Clips

**block-grows-until-a-gap** (A)
- Place: section 2 and section 5, merging four intervals
- Idea: sorted by start, only the last block is open: the next interval makes it longer, or leaves it closed for good.
- Rests on: "The scan keeps only the last merged interval in hand and never looks backward"
- Steps: 1 a time line with bars 1-3, 2-6, 8-10, 15-18, sorted by start. 2 open block 1-3. 3 2 is not after 3: the block grows to 6. 4 8 is after 6: the block is closed, a new one 8-10. 5 15 is after 10: close, open 15-18. 6 three blocks, one walk. 7 now unsorted, 3-5 then 1-2, with the broken test: 1-2 disappears into 3-5.
- Numbers: the four intervals from the page; step 7 from section 8.
- Diagram: adds to the merge flowchart, replaces the text table.
- Same idea elsewhere: `case_studies/interval_and_scheduling_problems.md` points to this.

- B **new-block-swallows-its-neighbours** (section 4, Insert Interval): copy the ones before, absorb the ones that touch 2-5, copy the rest: 1-5, 6-9.
- B **two-rows-of-starts-and-ends** (Meeting Rooms II, sorted arrays): a start before the next end adds a room, an end frees one.

### Stills
- None.

### Page faults
- Section 9, Prefix Sum: Car Pooling and others use "`+1` at start, `-1` at `end+1`". Section 6 and Q on the delta array say that Car Pooling is half-open and takes the -1 at `end`.
- Section 2 flowchart of meeting rooms: it ends after "room freed rooms back to 1". The third meeting (start 15) never gets its room, so the chart shows 1 running room where the code ends the walk with 2.

## dsa_patterns/modified_binary_search.md

Uses `first-of-many-equal` (`sorting_and_searching`) for lower and upper bound.

### Clips

**the-guess-halves-the-speed-range** (A)
- Place: section 4, Koko Eating Bananas
- Idea: the search runs over the possible answers: test one speed, and the yes or no drops half of the speeds.
- Rests on: "exactly the shape `binary_search_on_answer` requires"
- Steps: 1 four piles 3 6 7 11, 8 hours, a ruler of speeds 1 to 11. 2 try 6: hours 1 1 2 2 = 6, fits: drop above 6. 3 try 3: 1 2 3 4 = 10, too slow: drop up to 3. 4 try 5: 8, fits. 5 try 4: 8, fits. 6 one speed is left: 4. 7 the ruler now reads no no no yes yes ...: one border.
- Numbers: all from section 4.
- Diagram: replaces the text trace.
- Same idea elsewhere: `case_studies` or `sorting_and_searching` if they search on an answer.

- B **one-half-is-always-in-order** (rotated array): compare the left end and the middle, then ask if the target lies in the ordered half. Page has no traced array.
- B **low-stays-where-it-is** (section 8): with `lo = mid` on 4 and 5 the middle is 4 for ever.
- B **the-sum-goes-over-the-limit** (section 5): 2,000,000,000 + 2,100,000,000 wraps to a negative middle; low plus half the gap does not.
- B **always-walk-uphill** (peak): a rising pair says a peak lies to the right.

### Stills
- Variation 5, median of two arrays: two short rows with one cut in each, left parts shaded, the four border values compared. Page gives the rule but no numbers.

### Page faults
- None found.

## dsa_patterns/monotonic_stack.md

Owns next greater element, the histogram rectangle and the window maximum (`linked_lists_stacks_and_queues` points here).

### Clips

**a-bigger-value-answers-the-waiting-ones** (A)
- Place: section 2, "Next Greater Element"
- Idea: values with no answer yet wait on a stack, and one bigger value answers several of them at once.
- Rests on: "Each pop represents \"this element finally found its next greater/smaller element.\""
- Steps: 1 the row 2 1 2 4 3, an empty stack. 2 2 and then 1 wait. 3 the next 2 is bigger than 1: 1 is answered with 2; the two 2s are equal, both wait. 4 4 arrives: both 2s leave with answer 4. 5 3 is smaller than 4: it waits. 6 the row ends: 4 and 3 get -1. 7 result 4 2 4 -1 -1.
- Numbers: the corrected walk in section 2 (strictly greater).
- Diagram: replaces the text trace.
- Same idea elsewhere: `linked_lists_stacks_and_queues`.

**a-short-bar-closes-the-tall-ones** (A)
- Place: section 4, Largest Rectangle
- Idea: a bar keeps growing to the right until a shorter bar comes; at that moment its width is known.
- Rests on: "when a shorter bar arrives, it triggers the \"next smaller\" resolution for everything taller than it currently on the stack."
- Steps: 1 bars 2 1 5 6 2 3, a stack below. 2 1 is shorter than 2: rectangle of area 2. 3 5 and 6 pile up. 4 2 arrives: 6 closes, width 1, area 6. 5 5 closes, width 2, area 10. 6 2 and 3 wait. 7 an end bar of 0: areas 3, 8, 6. 8 the largest stays 10.
- Numbers: all from the trace and table.
- Diagram: replaces the text table.

**the-window-keeps-only-possible-maxima** (A)
- Place: section 2, Sliding Window Maximum
- Idea: a new bigger value throws out all smaller ones before it, since they can never be the maximum again; the front leaves when the window passes it.
- Rests on: "Front of deque = index of current window's maximum."
- Steps: 1 the row 1 3 -1 -3 5 3 6 7 with a frame of 3. 2 3 throws out 1. 3 -1 and -3 line up behind 3; answers 3, 3. 4 5 throws out all three: 5. 5 3 lines up: 5. 6 6 throws out 5 and 3: 6. 7 7 throws out 6: 7. 8 answers 3 3 5 5 6 7.
- Numbers: all from the text block.
- Diagram: replaces the text trace.

- B **big-digits-fall-while-removals-last** (Remove K Digits): a smaller digit pops the bigger ones before it. Page has no digits.

### Stills
- None.

### Page faults
- Section 2 next greater trace: the page shows a wrong walk (result `[2, 2, 4, -1, -1]`) and then "Wait — let me double check against the expected `[4, 2, 4, -1, -1]`". Draft text is left in; only the second walk is right.
- Q on increasing and decreasing stacks: "A **decreasing stack** (top-to-bottom values decrease". It is bottom to top that decreases, as the section 2 text and the template say.

## dsa_patterns/prefix_sum.md

### Clips

**earlier-totals-are-looked-up** (A)
- Place: section 2, "The hashmap trick"
- Idea: a stretch sums to k when an earlier running total equals the current total minus k, so keep a count of all earlier totals.
- Rests on: "how many earlier prefixes equal (current prefix - k)?"
- Steps: 1 cards 1 2 3, k = 3, a box that holds total 0 once. 2 total 1: look for -2, none; store 1. 3 total 3: look for 0, found: stretch 1 2. 4 store 3. 5 total 6: look for 3, found: stretch 3 alone. 6 count 2. 7 again without the 0 in the box: stretch 1 2 is missed.
- Numbers: section 2 and the section 8 trigger.
- Diagram: replaces the text trace.

- B **window-rule-breaks-on-a-minus** (section 4): the running total goes 3 7 0 1 4 7 8 4. The chart shows it.
- B **equal-remainders-mark-a-stretch** (divisible by k): two totals with one remainder. Page has no traced row.

### Stills
- Q on 2D prefix sums (and section 6): a grid with one query rectangle, showing big area, minus top strip, minus left strip, plus the corner taken away twice. Facts: the formula `prefix[r2+1][c2+1] - prefix[r1][c2+1] - prefix[r2+1][c1] + prefix[r1][c1]`.

### Page faults
- Section 4 trace: draft text is left in ("wait let's recheck", "that's wrong, expected 7", "the original analysis above had an indexing slip").
- Section 4 trace stops after 6 of 8 elements and never gives the final count. By the same rule it is 4.

## dsa_patterns/shortest_path.md

Uses `nearest-open-place-is-final` and `minus-road-comes-too-late` (both on the sorting/graph page entry with Dijkstra, this page is under "Same idea elsewhere").

### Clips

**old-tickets-stay-in-the-heap** (A)
- Place: section 5, "Walk one example" of the heap
- Idea: a better road does not edit the old heap entry; it adds a new one, and the old one is thrown away when it comes out.
- Rests on: "`B` was already at 4 but the route through `C` costs 3, so the entry is *lowered* and re-pushed rather than edited in place"
- Steps: 1 five places A to E, roads AB 4, AC 1, CB 2, CD 5, BD 1, DE 3. 2 from A: tickets C1, B4. 3 take C1: B gets 3, D 6; the ticket B4 stays. 4 take B3: D gets 4. 5 B4 comes out: 4 is more than 3, throw it away. 6 take D4: E 7. 7 D6 comes out: throw away. 8 take E7: done, 3 1 4 7.
- Numbers: all from the table.
- Diagram: replaces the text table.

- B **each-round-reaches-one-road-further** (section 5, V - 1): on a line A to E, pass k settles paths of k roads; page gives no weights.
- B **two-ends-of-one-queue** (0-1 BFS): a free edge goes to the front, a cost 1 edge to the back. Page has no example.
- B **one-more-middle-place-at-a-time** (Floyd-Warshall): why the middle loop is outermost. Page has no example.
- `one-round-one-more-flight` (graph case study): page states the K stops rule but has no flights.

### Stills
- None.

### Page faults
- Section 5: "Dijkstra marks a vertex done the instant it is popped and never reconsiders it." The page's own Template 1 has no done set and would push `B` again with the lower number. The wrong result needs the visited-set form of section 8. Doubt about wording only; the Q Short names the difference.
- Section 10: "the \"negative cycle = arbitrage\" intuition maps to \"routing loop\" detection". RIP has no negative weights; its loops come from old information. `needs source`.

## dsa_patterns/sliding_window.md

Owns the minimum window (`arrays_strings_and_hashing` points here).

### Clips

**both-edges-only-move-right** (A)
- Place: section 2, smallest subarray with sum at least 7
- Idea: the right edge takes numbers until the sum is enough, the left edge drops them while it stays enough, and neither edge ever goes back.
- Rests on: "Each element is added to the window exactly once (when `right` passes it) and removed exactly once (when `left` passes it)"
- Steps: 1 cards 2 3 1 2 4 3, need 7. 2 take until 2 3 1 2 = 8: length 4. 3 drop 2: 6, too small. 4 take 4: 10; drop 3: still 7, length 3. 5 drop 1: 6. 6 take 3: 9; drop 2: 7, length 2. 7 drop 4: stop. Answer 2. 8 count the moves: at most 12.
- Numbers: all from section 2.
- Diagram: replaces the text trace.

**spare-letters-fall-off-the-left** (A)
- Place: section 4, Minimum Window Substring
- Idea: once the window holds A, B and C, keep dropping from the left until a needed letter would go; spare letters cost nothing.
- Rests on: "dropping a character with a *negative* `need` count (a surplus, like the `D` at index 1) does not invalidate the window"
- Steps: 1 ADOBECODEBANC, need A B C. 2 window grows to ADOBEC: all three, length 6. 3 drop A: one missing. 4 grow to DOBECODEBA: all three again. 5 drop D, O, B, E, all spare: CODEBA. 6 drop C: missing. 7 grow to ODEBANC. 8 drop O, D, E: BANC, length 4. 9 drop B: stop, answer BANC.
- Numbers: all from the trace.
- Diagram: replaces the text trace.

- B **add-one-drop-one** (fixed window of 3, 2 1 5 1 3 2): sums 8, 7, 9, 6. The text block shows it.
- B **a-minus-number-breaks-the-shrink** (section 8, 3 -2 1 with k = 1): the 3 is dropped and the pair 3 -2 is lost. Joins `window-rule-breaks-on-a-minus` from `prefix_sum`.

### Stills
- None.

### Page faults
- Q on Longest Repeating Character Replacement: "a stale (too-large) `maxFreq` can only make the validity check *stricter*". The check is `windowLen - maxFreq <= k`, so a larger `maxFreq` makes it looser.
- Section 5 walk `"AABC"`: "`left` advanced 1 time ; 5 pointer moves in total". The step that breaks the window also moves `left` (the template code adds 1), so it is 2 and 6.

## dsa_patterns/study_plans.md

Nothing to clip: a study order and problem tables. No still is missing.

### Page faults
- "Purpose" and §3: "The 25 pattern files in this section" and a total of "24 pattern files + appendix". The section has 26 pattern pages; `sweep_line.md` is in no phase and no table.
- §4.8 note: "see [greedy.md](greedy.md) §4.8". In this file 4.8 is Merge Intervals; the greedy table with LC 435 is 4.23.

## dsa_patterns/sweep_line.md

Uses `first-room-to-free-takes-the-next` (interval case study) for the heap form.

### Clips

**the-line-counts-what-is-open** (A)
- Place: sections 2 and 4, Meeting Rooms II
- Idea: cut each meeting into a start and an end, sort all of them, and walk once with one counter; its highest value is the number of rooms.
- Rests on: "the sweep never tracks *which* room, only *how many*."
- Steps: 1 three bars: 0 to 30, 5 to 10, 15 to 20. 2 each bar breaks into a +1 and a -1 on one axis. 3 the marks sort by time. 4 a line moves: count 1, then 2. 5 at 10: 1. 6 at 15: 2 again, the freed room. 7 at 20: 1, at 30: 0. 8 highest count 2.
- Numbers: all from the page.
- Diagram: replaces the text block of section 4, adds to the text picture of section 2.

**tallest-live-building-draws-the-outline** (A)
- Place: section 6, skyline
- Idea: the line keeps all buildings it is inside in a max-heap, and draws a point only when the tallest one changes; an ended building is removed when it reaches the top.
- Rests on: "evict everything whose right edge is already behind the line"
- Steps: 1 five buildings. 2 at x 2: height 10. 3 at 3: 15. 4 at 5: 12 joins, no change. 5 at 7: 15 leaves, 12. 6 at 12: ground. 7 at 15: 10; at 19: 8 joins, no change. 8 at 20: 8; at 24: 0.
- Numbers: the example call and its output.
- Diagram: none on the page.

- B **a-tie-in-the-wrong-order-adds-a-room** (section 8): (0,10) and (10,20): start before end gives 2 rooms, end before start gives 1.
- B **two-marks-and-one-running-total** (difference array): (0,3) (1,4) (2,3) give 1 2 3 1 0 0.

### Stills
- Skyline, if the clip is not made: the five buildings with the outline and its seven key points.

### Page faults
- None found.

## dsa_patterns/top_k_elements.md

Owns top-k, the size-k heap and quickselect (`sorting_and_searching` and the case study point here). Uses `half-the-tree-costs-nothing` and the heap clips of `heaps_and_priority_queues` for the sifts.

### Clips

**the-weakest-of-the-best-waits-at-the-root** (A)
- Place: section 2, three largest of 5 1 2 3 4
- Idea: keep only k items with the smallest on top; a newcomer either drops out or pushes that smallest one out.
- Rests on: "its root is the **weakest member of that guess**"
- Steps: 1 five numbers in a row, a box of 3 places. 2 5, 1, 2 go in; 1 is on top. 3 3 comes: 1 leaves. 4 4 comes: 2 leaves. 5 the box holds 3 4 5; the top, 3, is the third largest. 6 wrong heap (largest on top): 5 and then 4 are thrown out, 1 2 3 stay.
- Numbers: section 2 and section 8.
- Diagram: replaces the text trace, adds to the flowchart.

- B **the-count-is-the-shelf-number** (bucket sort, 1 1 1 2 2 3): values go on the shelf of their count; take from the top shelf down.
- B **quickselect-searches-one-side** (section 6): after a split only the side with place k is split again. Page has no numbers.

### Stills
- Variation 6, sorted matrix: the grid with the heap front, one marked cell in each row. Page has no grid.

### Page faults
- Section 6, variation 4: "push `(count, word)` for a min-heap eviction of \"smallest count, then largest word\"". That heap drops the smallest word first. The Q on tie-breaking says `(count, word)` does not work.
- Q Short on K Closest: the max-heap is O(n log k), "beating a full min-heap's O(n + k log n) when k is much smaller than n". For small k, n + k log n is the lower one. The gain is memory.
- Section 9 flowchart: "k close to n, or huge value range?" leads to binary search. The text below says binary search helps when "the value range is small/discrete", and section 5 says to sort when k is large.

## dsa_patterns/topological_sort.md

Owns Kahn's order and cycle detection (the graph pages point here).

### Clips

**nothing-left-to-wait-for** (A)
- Place: section 5, six tasks, then with a ring
- Idea: take any task whose count of unmet needs is 0 and lower the counts it feeds; tasks in a ring never reach 0.
- Rests on: "a cycle is a set of nodes whose in-degrees can only be lowered by each other, so no member ever hits zero"
- Steps: 1 A to F with arrows and counts 0 0 2 1 2 1. 2 A leaves: C 1. 3 B: C 0, D 0. 4 C, D: E 0. 5 E: F 0; F leaves: all 6 out. 6 again with the arrow F to C. 7 A, B, D leave. 8 C, E, F each hold 1 and point at each other: 3 of 6, a ring.
- Numbers: both tables.
- Diagram: replaces the two text tables.
- Same idea elsewhere: `graphs_tries_and_advanced_structures`, `graph_and_string_algorithms`, `devops` Terraform.

- B **grey-means-still-on-the-path** (three colors): an arrow into a grey node is a ring, into a black one is fine.
- B **last-finished-goes-first** (section 8, chain 0 1 2): the list of finishes is 2 1 0 and is read backwards.

### Stills
- Q on Union-Find: the diamond a to b, a to c, b to d, c to d, with no ring in the arrows but one when the heads are removed. Facts in the Q.

### Page faults
- Section 6: `Course Schedule IV (LC 1462)` is listed under longest path in a DAG. The problem bank calls it "Reachability matrix via topo".
- Section 9 flowchart: after "Guaranteed acyclic (DAG)?" the only "no" branch is "cyclic + weighted" to shortest path. A directed graph that may have a ring and has no weights (Course Schedule) has no way through the chart.

## dsa_patterns/tree_bfs.md

Owns level order (the trees module points here).

### Clips

**the-queue-is-cut-at-each-level** (A)
- Place: sections 2 and 4, and section 8
- Idea: count the queue before the loop and take only that many; the children that arrive belong to the next level.
- Rests on: "it's a fixed boundary computed *before* any children get appended"
- Steps: 1 tree 3, 9 and 20, then 15 and 7 under 20. 2 the queue holds 3: count 1. 3 take 3, add 9 and 20. 4 count 2: a fence after 20. 5 take 9 and 20, 15 and 7 arrive behind the fence. 6 count 2, take both. 7 result [3], [9, 20], [15, 7]. 8 again without the count: one list 3 9 20 15 7.
- Numbers: all from the page.
- Diagram: replaces the text trace.

- B **the-first-leaf-ends-the-search** (min depth): the first leaf taken is the nearest. Page has no traced tree.

### Stills
- None.

### Page faults
- None found.

## dsa_patterns/tree_dfs.md

Owns diameter and lowest common ancestor (the trees module points here). Uses `limits-come-from-all-ancestors` for Validate BST.

### Clips

**height-goes-up-the-answer-stays-aside** (A)
- Place: sections 2 and 4, Diameter
- Idea: each node hands its height to the parent, and on the side compares left plus right with the best path so far.
- Rests on: "Note that the *returned* values (heights: 1, 1, 2, 1, 3) are never themselves the answer"
- Steps: 1 tree 1, 2, 3, with 4 and 5 under 2, a box "best 0". 2 4 and 5 send up 1. 3 at 2: 1 + 1 = 2 goes to the box, 2 goes up. 4 3 sends up 1. 5 at 1: 2 + 1 = 3 goes to the box. 6 the path 4, 2, 1, 3 lights: 3 edges.
- Numbers: all from the page.
- Diagram: replaces the text trace.

- B **the-bend-is-counted-one-side-goes-up** (section 8, -10 9 20 15 7): the best path 42 turns at 20, but only 35 goes up; the broken form returns 25.
- B **two-searches-meet-at-one-node** (LCA): a hit from both sides marks the ancestor. Page has no traced tree.
- B **the-stack-holds-one-path** (section 5, max depth): 6 nodes, never more than 3 frames. The table shows it.
- B **a-thread-back-and-then-removed** (Morris walk): the tree is changed for a short time and then restored. Page has no traced tree.

### Stills
- Morris walk, if no clip: a small tree with the one temporary link from the predecessor back to its node. The Q gives the rule.

### Page faults
- Section 8: "Two bugs compound". On the page's tree no branch is negative, so the missing clip to 0 changes nothing there; only the missing global best gives 25 instead of 42.

## dsa_patterns/trie_patterns.md

Uses `words-share-their-start` for section 2 and `dead-end-gives-the-cell-back` for the restore.

### Clips

**one-board-walk-hunts-all-words** (A)
- Place: section 4, Word Search II, and section 8
- Idea: the walk over the board carries one place in the word tree with it; a letter with no branch ends the walk for all words at once.
- Rests on: "**one** DFS pass per starting cell explores all words simultaneously"
- Steps: 1 board o a over e t, tree of oa, oat, at. 2 start on o: both move to o. 3 e has no branch: stop. 4 a: word oa found. 5 t: oat found. 6 cells are put back, step by step. 7 start on a, then t: at found. 8 again without putting back: o and a stay as walls, and at is never found.
- Numbers: all from sections 4 and 8 (the section 8 run uses oa and at).
- Diagram: adds to the trie flowchart, replaces the text traces.

- B **take-the-other-bit** (binary trie, 4 3 1, x = 4): at each level take the opposite bit: 3, xor 7. The flowchart shows the path.

### Stills
- None.

### Page faults
- Q on prefix queries: "does any word start with 'app'?" then "just walk 4 characters from the root". "app" has 3.
- Section 5 table, Word Search II: "Trie pruning (removing matched leaves)". Template 3 removes no leaf; it only clears `is_end`, and the Q calls leaf removal an extra step.

## dsa_patterns/two_heaps.md

Owns the median of a stream (`heaps_and_priority_queues` and the case study point here).

### Clips

**two-halves-meet-at-the-middle** (A)
- Place: sections 4 and 5, stream 5 15 1 3 8 7 9
- Idea: the small half keeps its largest on top and the large half its smallest; when one side grows too big, its top crosses over, so the median is always at the tops.
- Rests on: "keep each half in a heap that points its cheapest end at the cut"
- Steps: 1 two heaps face a cut. 2 5 goes left: 5. 3 15 goes right: 10. 4 1 goes left: 5. 5 3 goes left, three against one: 5 crosses: 4. 6 8 goes right: 5 crosses back: 5. 7 7: 6. 8 9: 7 crosses left: 7.
- Numbers: the table of section 5.
- Diagram: replaces the text table, adds to the routing flowchart.

- B **a-wrong-sign-fills-the-wrong-side** (section 8, 10 1 2): sizes stay right, values are on the wrong sides, median 10 and not 2. Takes the place of `upper-half-starves` (case study) if only one is made.
- B **the-gone-item-waits-for-the-top** (window median): mark it, drop it when it comes to the top. Page has no numbers.

### Stills
- None.

### Page faults
- Section 5: "Two of those steps needed a rebalance". Three did: inserting 3, 8 and 9 (the last moves 7 to the left).

## dsa_patterns/two_pointers.md

The built clip `two-pointers` is on this page (section 2). Sort Colors (three-way split) has no trace here, so `quicksort_3way` in the sorting page keeps it.

### Clips

**the-write-mark-trails-the-read-mark** (A)
- Place: section 2, "Shape 2" and the fast/slow template in section 3
- Idea: one mark reads every item, the other moves only for a new value and writes it, so the front of the array holds each value once.
- Rests on: "when nums[fast] != nums[slow]"
- Steps: 1 0 0 1 1 1 2 2, both marks at the start. 2 read 0: same, only the read mark moves. 3 read 1: new, write mark moves, 1 is written at place 1. 4 read 1, 1: same. 5 read 2: new, written at place 2. 6 read 2: same. 7 answer 3: the front is 0 1 2, the rest is left over.
- Numbers: the array of section 2; the steps follow the template.
- Diagram: replaces the "Shape 2" text block, which shows only the start.

- B **one-letter-waits-for-its-match** (Shape 3, abcde in aebcd): the second mark moves every step, the first only on a match. It stops at e, so the answer is no.
- B **one-element-used-twice** (section 8, 3 5, target 6): with `<=` the marks meet and return [0, 0].
- B **the-shorter-wall-moves** (Container With Most Water): the page has no heights.

### Stills
- Section 6 or the container Q: two walls of different height with the water between, area = shorter height x width, arrow on the shorter wall. No numbers on the page.

### Page faults
- xychart title "Two Pointers Saves a Factor of n at Every Level": the bars 10, 100, 1000 are the two-pointer costs for 2Sum, 3Sum, 4Sum. No bar shows a saving.
- "moving `left` right can only increase the candidate sum ... (never strictly, since duplicates leave it unchanged": means "not always strictly". "never strictly" is false.
- Doubt, "6,000 times more work": compares n^2/2 pairs with n^3. The count of triples is about n^3/6, so like for like it is about 1,000.

## dsa_patterns/union_find.md

Uses `one-search-flattens-the-path` (module page) for path compression and `cheapest-road-that-joins-two-parts` for Kruskal.

### Clips

**the-array-is-the-forest** (A)
- Place: section 5, "Seven elements `0..6`"
- Idea: each join changes one cell of the parent array, which hangs one tree under another; a search on the way also moves deep nodes up.
- Rests on: "each `find` that walked a 2-hop path *rewired* the"
- Steps: 1 seven lone nodes and the array 0 to 6. 2 join 0,1 and 2,3: two small trees. 3 join 0,2: the tree of 2 hangs under 0. 4 join 4,5. 5 join 3,5: the search moves 3 up to 0, then 4 hangs under 0. 6 join 6,5: the search moves 5 up, then 6 hangs under 0. 7 all point at 0.
- Numbers: the table of section 5, cell by cell.
- Diagram: replaces the text table and its final forest.

- B **the-shorter-tree-goes-under** (section 5, six joins): without rank a chain of 6 hops, with rank a star of 1 hop. Takes the same place as the rank item in `graphs_tries_and_advanced_structures`.
- B **an-edge-closes-a-ring** (section 4): 1-2, 1-3, then 2-3 finds one root for both.

### Stills
- Weighted union-find (section 6): x to parent to root with a ratio on each link, and one direct link after the search carrying the product. No numbers on the page.

### Page faults
- Section 8: edges [[1,2],[2,3],[3,1]], then "The rest of the trace proceeds as shown in §4, correctly identifying `[2, 3]`". §4 has other edges. Here the extra edge is [3,1].
- Symbol table: α(n) is "the number of times you must apply a tower-of-powers shrink to get `n` down to 1". That reads like log*, a different and faster-growing function. `needs source`.

## theory_of_computation/quantum_and_randomized_complexity.md

### Clips

**the-answer-turns-past-the-target** (A)
- Place: Grover in section 5 and 6.4
- Idea: each round turns the state a fixed step toward the marked item, so more rounds help up to a point and then hurt.
- Rests on: "Run too many and you rotate past it and the success probability *falls*."
- Steps: 1 16 equal bars, one marked, and an arrow. 2 round 1: the arrow turns, the marked bar grows. 3 round 2. 4 round 3: almost sure, measure here. 5 round 4: past the target, the bar shrinks. 6 round 5: small again.
- Numbers: N = 16 and best = 3 from the page. Chances computed, not on the page: 6, 47, 91, 96, 58, 12 percent (sin squared of (2k+1) x asin 1/4).
- Diagram: replaces the three-row amplitude text block, which never shows the fall.

- B **the-margin-grows-with-each-vote** (6.3): the share of right runs gathers at 2/3, away from 1/2. For PP the gap is too small to see.
- B **one-random-point-tells-two-formulas-apart** (6.2): (x+y)^2 and x^2+xy+y^2 at a picked point give two values.
- B **recorded-today-read-later** (section 9 and 14): traffic is copied, stored, and opened when the machine exists.

### Stills
- Section 6.5: chain factoring -> order finding (classical step) -> period of a^x mod N (quantum step) -> factors. No sample numbers on the page.

### Page faults
- 6.1: `miller_rabin(561)` is shown as proof that the square-root check catches Carmichael numbers. The code tries 2, 3, 5 ... first, and 561 = 3 x 11 x 17, so trial division returns False. 1105 and 1729 (Q on error direction) stop there too.
- Section 14 step 2: with a one-year lifetime "the deadline has already passed in any reasonable estimate". By the page's own rule the risk is when the machine comes within the lifetime; section 9 names a decade.
- Section 4 and the PP Q: "The entire polynomial hierarchy collapses into polynomial time with a PP oracle". Toda gives containment. "Collapse" of PH means its levels are equal, which is not shown.
- AES Q: "NIST's post-quantum guidance is to use **AES-256**". `needs source`; doubt that NIST rules out AES-128.

## theory_of_computation/theory_of_computation.md

### Clips

**each-set-becomes-one-state** (A)
- Place: 6.2, "3rd-from-last symbol is a 1"
- Idea: the machine with choices is in several states at once, and each such set is one state of the machine without choices.
- Rests on: "Subset construction builds one DFA state per **reachable set of NFA states**"
- Steps: 1 the NFA, one dot on q0. 2 read 1: dots on q0, q1: call it B. 3 read 1: q0, q1, q2: D. 4 read 0: q0, q2, q3: G, accept. 5 read 1: q0, q1, q3: F, accept. 6 try all moves: 8 sets, A to H.
- Numbers: the table of 6.2; the input 1101 is chosen from it.
- Diagram: adds to the NFA diagram and the table.

**a-long-word-must-walk-a-loop** (A)
- Place: 6.4, the pumping lemma
- Idea: more letters than states forces a state to be used twice, and the loop between can be cut out, which changes the count of a but not of b.
- Rests on: "Any string of length ≥ p forces the DFA to revisit some state within its first p symbols"
- Steps: 1 say 4 states. 2 read a a a a: five visits, four states. 3 one state comes twice: a loop. 4 cut the loop. 5 the walk ends in the same place. 6 but the word is now aaabbbb. 7 it is accepted and should not be.
- Numbers: p = 4, aaaabbbb, from the page.
- Diagram: new. 6.4 has only the table of splits.

**the-new-row-differs-from-every-row** (A)
- Place: 6.7, the diagonal table
- Idea: take the diagonal, flip each cell, and the new row differs from each listed program in at least one place.
- Rests on: "D disagrees with P1 on input P1, with P2 on input P2, with P3 on input P3, ..."
- Steps: 1 the 4 by 4 table. 2 light the diagonal: Y Y N Y. 3 flip: N N Y N. 4 lay it over row P1: cell 1 differs. 5 rows P2, P3, P4: one difference each. 6 D is a program, yet in no row.
- Numbers: the table of the page.
- Diagram: replaces the text table.

**order-alone-costs-a-third-colour** (A)
- Place: section 14, "BROKEN belief"
- Idea: greedy gives each course the lowest free colour, so the visiting order alone decides between two colours and three.
- Rests on: "greedy coloring's quality depends entirely on vertex order"
- Steps: 1 six dots, a_i joined to b_j when i and j differ. 2 order a a a b b b: 2 colours. 3 wipe. 4 a1 and b1 both get colour 1. 5 a2 and b2 get colour 2. 6 a3 and b3 see both: colour 3.
- Numbers: the graph and both orders from the code.
- Diagram: new.

- B **only-the-remainder-is-kept** (6.1, 101101): the number grows to 45 while the dot stays on three states.
- B **the-stack-holds-the-open-brackets** (6.5, `(()())`): push and pop beside the input; adds to the depth chart.
- B **the-cover-picks-true-or-false** (6.9): one end of each variable link, two corners of each triangle, 7 dots.

### Stills
- 6.9, "3-SAT → Vertex Cover": the graph for (x1, not x2, x3) and (not x1, x2, x3): 3 variable links, 2 triangles, 6 cross links, 12 dots, 15 links, the 7 cover dots marked.

### Page faults
- Section 5: both charts are bar charts of made-up sizes of infinite classes. The text speaks of "the outermost band", "the thin band where NP-hard and NP overlap", and "below the bars": there are no bands. A taller NP-hard bar also reads as NP inside NP-hard.
- Doubt, chart "PDA stack depth": six x labels with only two different texts. The axis may put points on top of each other. Render to check.
- Section 14: 3-colouring is NP-complete "(Karp, 1972)". Doubt: Karp gave chromatic number, and the 3-colour case is later work. `needs source`.

## virtualization_and_containers_from_first_principles/virtualization_and_containers_from_first_principles.md

Uses `quota-used-up-then-wait` (`backend`, `container_and_deployment_patterns`) for Pitfall 3 and the CPU limit Q.

### Clips

**five-walks-for-one-address** (A)
- Place: "The two-dimensional page walk" in section 5
- Idea: each pointer of the guest table is a guest address, so the host table must be walked before every guest step, and once more at the end.
- Rests on: "Every guest table pointer is a guest-PHYSICAL address, so it must itself"
- Steps: 1 native: 4 reads. 2 guest start pointer: 4 host reads. 3 then 1 guest entry: count 5. 4 the same for the next levels: 10, 15, 20. 5 the last address needs 4 more: 24. 6 2 MiB host pages: rows get shorter, 19. 7 1 GiB: 14.
- Numbers: the grid and sums of section 5.
- Diagram: replaces the text grid.
- Same idea elsewhere: the native walk is `four-shelves-to-one-page` (memory page).

**the-instruction-that-slips-past** (A)
- Place: 6, "Trap-and-emulate, and why `POPF` broke it"
- Idea: the hypervisor only learns of what traps, so an instruction that is quietly ignored leaves the guest's flag wrong.
- Rests on: "Pure trap-and-emulate leaves the guest's virtual interrupt flag stuck at \"disabled\" because the `popf` never trapped"
- Steps: 1 guest, CPU, hypervisor with a copy of the flag: on. 2 cli: trap, copy off. 3 add 5: runs. 4 popf on: CPU drops it, no trap. 5 copy still off: no more timer ticks. 6 rewrite popf into a call: it arrives, copy on.
- Numbers: the 4 instructions of the code; 1 trap against 2.
- Diagram: new. The sequence diagram of section 5 shows only the case that traps.

- B **one-kick-for-a-whole-batch** (virtio, 64 packets): many notes in the ring, one exit, one interrupt, against one exit for each register write. Same shape as `two-rings-both-sides-can-see`.
- B **one-exit-becomes-several** (Pitfall 6): the inner guest's exit goes to L0, up to L1, back through L0.
- B **every-table-write-traps** (shadow paging): the guest writes its table, the write faults, the shadow table is fixed.

### Stills
- cgroups, `memory.high` and `memory.max`: a memory line in three parts: free run, slowed and reclaimed, out-of-memory kill. Example 0.9 of 512 MiB from the code.
- Pitfall 5: a 2 GiB bar with heap = 2 GiB, then metaspace, thread stacks, direct buffers, code cache and page cache sticking out past the limit. No sizes on the page.

### Page faults
- Seccomp JSON example: `defaultAction` is an error and the allowed names have no `execve`. The section 5 diagram installs the filter and then runs `execve`, so this profile would stop the container from starting.
- Case study capacity: "start rate is not the bottleneck; memory is". Each of the 58 VMs has 1 vCPU and runs CPU work, so about 58 busy cores (174 with 3x) against 15 to 45 GiB. CPU fills first on usual servers.

## TOTALS

- Pages: 72
- Clips A (written in full): 149
- Clips B: 139
- Missing stills: 86
- Page faults: 347
