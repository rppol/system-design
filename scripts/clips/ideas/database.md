# Clips, stills and page faults: database

Section: `src/main/java/com/rutik/systemdesign/database/`. Every content page was read in full. A = the page is hard to understand without the clip. B = the clip helps.
"Rests on" is an exact sentence of the page, so it can become the first `quote`. "Diagram" says what the clip adds to or replaces. A clip has one owner page. Other pages name it with a marker.

## database_fundamentals/database_fundamentals.md

### Clips

**write-skew-doctors** (A)
- Place: "Isolation Level Anomaly: Write Skew" in section 6
- Idea: two doctors read the same count, each goes off call, and nobody is left, because each one changed a different row.
- Rests on: "Neither session ever sees the other's write before committing, because both take the same snapshot"
- Steps: 1 two doctors on call, the rule is at least one. 2 session 1 counts: 2. 3 session 2 counts: 2, from the same snapshot. 4 doctor 1 goes off. 5 doctor 2 goes off, a different row, so no conflict. 6 both commit: 0 on call. 7 start again with SERIALIZABLE: both read 2. 8 the second commit is refused, and 1 stays on call.
- Numbers: 2 and 2 from the SQL comments, 0 from "Result: 0 doctors on call". 1 is 2 - 1.
- Diagram: replaces the sequence diagram "Session 1 / oncall table / Session 2" (keep every label).
- Same idea elsewhere: `concurrency_control_and_locking`, `book/designing_data_intensive_applications/07_transactions`, probably `hld` and `spring/spring_transactions`. One clip for all.

**snapshot-per-statement** (A)
- Place: "When each level takes its snapshot (PostgreSQL)" in section 5
- Idea: READ COMMITTED takes a new picture of the data for each statement, REPEATABLE READ keeps one picture, and then its update of a changed row fails.
- Rests on: "Session A sees 50 on its second read because READ COMMITTED takes a snapshot per statement."
- Steps: 1 balance 100, A and B both read 100. 2 a writer commits 50. 3 A reads again: a new snapshot, 50. 4 B reads again: its old snapshot, 100. 5 B updates: error 40001. 6 A updates: 40. 7 B must start the whole transaction again.
- Numbers: 100, 50, 100, 40, 40001 from the diagram of the page.
- Diagram: replaces the sequence diagram with Session A, accounts row, Session B and Writer.
- Same idea elsewhere: `postgresql_internals`, `spring/spring_transactions`, DDIA chapter 7.

**lost-update-last-item** (A)
- Place: "## 14. Case Study", before the SQL
- Idea: two buyers read stock 1, both write 0, and two units are sold. An update that does the sum in the database stops the second one.
- Rests on: "The second write silently overwrites the first: two units are sold out of a stock of one, and the counter still reads `0` so nothing looks wrong."
- Steps: 1 stock is 1. 2 buyer 1 reads 1. 3 buyer 2 reads 1. 4 both compute 1 - 1 = 0. 5 both write 0: two sold, stock 0. 6 start again with `stock = stock - 1 WHERE stock > 0`. 7 buyer 1 gets the row lock, buyer 2 waits. 8 stock is 0, so the check of buyer 2 fails: zero rows, one sold.
- Numbers: 1, 0 and "two units" from the page.
- Diagram: none on the page.
- Same idea elsewhere: `concurrency_control_and_locking`, DDIA chapter 7, `hld` flash sale, `spring/spring_data_jpa`. One clip.

**long-fork-two-readers** (A)
- Place: "Long Fork" in "Adya's Anomaly Taxonomy"
- Idea: two standbys show two independent writes in opposite orders, so no single order explains both readers.
- Rests on: "Two readers disagree about the order of two independent writes."
- Steps: 1 x = 0 and y = 0 on the primary and on two readers. 2 T1 writes x = 1 and T2 writes y = 1. 3 reader 3 gets x first: it sees x = 1, y = 0. 4 reader 4 gets y first: it sees x = 0, y = 1. 5 reader 3 says T1 was first, reader 4 says T2 was first: both cannot be true. 6 one fix: send both reads to one node.
- Numbers: 0 and 1 from the text block of the page.
- Diagram: adds to the text block with the edges.
- Note: the page says the primary shows commits in lock order and standbys show them in WAL order. So the clip must use the primary as one of the two readers, or say "two endpoints".

**quorum-in-a-partition** (B)
- Place: "Real production scenario" under "CAP Theorem"
- Idea: the same cluster refuses or serves on the small side, and only the consistency level decides which.
- Rests on: "Only `W + R` changed, and that single inequality is what decides whether the minority side behaves as CP (errors out) or AP (answers with possibly stale data)."
- Steps: 1 three replicas hold v1. 2 a cut leaves 2 and 1. 3 a QUORUM write on the large side: 2 of 2 needed, works. 4 a QUORUM read on the small side: 1 of 2, error. 5 the same read at ONE: it answers with the old value.
- Numbers: RF 3, QUORUM 2, sides 2 and 1 from the page.
- Diagram: adds to the arithmetic block.
- Same idea elsewhere: `hld/cap_theorem` probably owns it. Use that clip if it exists.

**mvcc-which-version** (B)
- Place: "MVCC Mechanics", at "Walk one example"
- Idea: a reader with snapshot 500 tests four versions of one row and exactly one passes both tests, without a lock.
- Rests on: "Exactly one version passes both tests, and it does so without consulting any other transaction."
- Steps: 1 four versions on a line of transaction numbers. 2 the snapshot is a mark at 500. 3 v4 was born at 620: too late. 4 v1 died at 250, v2 at 480: too early. 5 v3 was born at 480 and still lives: this one. 6 v1 and v2 still use space until VACUUM.
- Numbers: 100, 250, 480, 620, 500 from the table.
- Diagram: adds to the table. No diagram now.
- Same idea elsewhere: `postgresql_internals` (see there). One clip for both.

### Stills

- "Durability Is a Dial, Not a Boolean": a path from client to standby with five stop marks: `off` (nothing), `local` (own WAL on disk), `remote_write` (standby file system), `on` (standby disk), `remote_apply` (standby applied). The table hides that each level waits one stop further. Say below it that all remote levels act as `local` when `synchronous_standby_names` is empty.
- "Adya's Anomaly Taxonomy": two small graphs side by side. Write skew: T1 -rw-> T2 -rw-> T1, the two rw edges touch. Long Fork: T1 -wr-> T3 -rw-> T2 -wr-> T4 -rw-> T1, the two rw edges do not touch.

### Page faults

- "Walk one example" under Consistency Models: "still permit only five updates per second to any *one* contended row" is true only when each update waits for the one before it (a lock held over the round trip). A Raft leader puts many writes to one key in one round trip, so "Ceiling on strictly ordered operations per second against one key" is too strong. See "Checked sources" 1.
- Q "difference between READ COMMITTED and REPEATABLE READ": "takes a snapshot at transaction start". PostgreSQL takes it at the first statement after BEGIN. See "Checked sources" 2.

## storage_engines_internals/storage_engines_internals.md

`btree-split` is built already for "B+Tree Page Split". It stays.

### Clips

**lsm-flush-and-compact** (A)
- Place: "LSM-Tree Storage Engine", at "Write Path"
- Idea: writes fill a table in memory, a full table becomes a sorted file that never changes, and a merge of files keeps only the newest value of each key.
- Rests on: "Writes land in the fast in-memory MemTable and only reach disk once it fills at ~64MB"
- Steps: 1 keys k3, k1, k2 go into memory, in sorted order. 2 the table is full and becomes file 1. 3 new writes: k1 gets a new value, k4 comes in. 4 this table becomes file 2: k1 is now in two files. 5 the merge reads both files in key order. 6 for k1 only the newer value goes on. 7 one new file with four keys, the two old files go.
- Numbers: ~64MB from the page. Keys and values are `example`.
- Diagram: adds to the "Write Path" flowchart. The flowchart does not show what a merge does to a key.
- Same idea elsewhere: `wide_column_databases`, `key_value_stores`, DDIA chapter 3, `book/database_internals/07_log_structured_storage`, `cs_fundamentals/database_and_storage_fundamentals`. One clip for all.

**lsm-read-skips-files** (A)
- Place: "LSM Bloom Filter" in section 6
- Idea: a read asks each file from new to old, and a small filter lets it pass files that cannot have the key.
- Rests on: "Without bloom filters: O(levels) SSTable reads per lookup."
- Steps: 1 look for key K in memory: not there. 2 file 1: the filter says no, so skip it with no disk read. 3 file 2: the filter says maybe, so read it: not there, a false alarm (about 1 in 100). 4 file 3: no, skip. 5 file 4: maybe, read, found. 6 two reads for four files.
- Numbers: ~1% from the page. Four files are `example`.
- Diagram: replaces the flowchart with the loop "next L0 file", which is hard to follow.
- Same idea elsewhere: `wide_column_databases`, DDIA chapter 3.

**torn-page-two-copies** (A)
- Place: "Double-Write Buffer (InnoDB)"
- Idea: a power cut in the middle of a page write leaves half old and half new, and a second copy written first makes it whole again.
- Rests on: "Without the buffer, a crash mid-write can corrupt a page beyond recovery"
- Steps: 1 a 16 KB page is four blocks of 4 KB. 2 the write starts, one block lands. 3 power cut: 1 new block and 3 old ones, a torn page. 4 start again: all four blocks go to the side copy first, then fsync. 5 the write to the real place starts, one block lands, power cut. 6 restart: the side copy is whole. 7 it goes over the torn page. Cost: about 5-10% write throughput.
- Numbers: 16KB, 4KB, first 4KB written, 5-10% from the page. 16 / 4 = 4.
- Diagram: replaces the flowchart "Without Double-Write / With Double-Write".
- Same idea elsewhere: `mysql_innodb_internals`, `cs_fundamentals/file_systems_and_persistent_storage`. PostgreSQL full page writes solve the same problem another way.

**copy-on-write-tree** (A)
- Place: "Copy-on-Write (CoW) Trees" in section 4
- Idea: a write copies the path from the leaf to the root and then changes one pointer, so a reader of the old root sees nothing move.
- Rests on: "On write, copy modified path from root to leaf, never mutate in-place"
- Steps: 1 a tree with a root, two inner pages, four leaves. A reader starts at the root. 2 a write to one leaf: copy the leaf, not the old page. 3 its parent must point to the copy, so copy the parent. 4 copy the root. 5 the new root links to the old pages that did not change. 6 one pointer changes: new readers use the new root. 7 the old reader still sees the whole old tree. 8 it leaves, and the three old pages are free.
- Numbers: 3 pages copied is the height in the picture. The page says 3-4 pages per write.
- Diagram: none on the page, although this is a structure that changes.
- Same idea elsewhere: `embedded_and_edge_databases` (LMDB), `cs_fundamentals/spatial_and_persistent_data_structures`, `book/database_internals/06_btree_variants`. One clip.

**aurora-four-of-six** (B)
- Place: "Disaggregated Compute and Storage", below the table
- Idea: a commit needs four of six copies, so the loss of a whole zone stops no write, and one more loss stops writes but not reads.
- Rests on: "A write is durable when 4 of 6 acknowledge, and a read quorum is 3 of 6, so the volume survives losing a whole AZ plus one more node for reads, and a whole AZ for writes."
- Steps: 1 three zones with two copies each. 2 the writer sends one log record to all six. 3 four answers: committed, the two slow ones do not matter. 4 a zone fails: 4 left, writes go on. 5 one more fails: 3 left, writes stop, reads go on.
- Numbers: all from the sentence. 6 - 2 = 4, 4 - 1 = 3.
- Diagram: adds to the flowchart (the flowchart shows parts, not the quorum).
- Same idea elsewhere: `replication_and_high_availability`, `hld/multi_region_and_data_residency`.

**branch-is-a-pointer** (B)
- Place: "Branching and scale to zero"
- Idea: a branch of a 500 GB database copies nothing. It points at a moment in the parent log and stores only the pages that it changes later.
- Rests on: "Neon creates a branch as a pointer to that point, copy-on-write, so a branch of a 500 GB database takes seconds, not a 500 GB copy"
- Steps: 1 the main line of log positions with page versions on it. 2 a branch starts at one position: only a pointer. 3 the branch reads page A: it comes from the parent. 4 the branch changes page B: the new version lies on the branch. 5 main changes page A: the branch does not see it. 6 storage of the branch: one page.
- Numbers: 500 GB from the page. Page names are `example`.
- Diagram: none for the branch.

**l0-files-pile-up** (B)
- Place: "Pitfall 5: LSM compaction falling behind"
- Idea: when files arrive faster than merges remove them, each read has more files to ask.
- Rests on: "Write throughput exceeded compaction throughput → L0 files accumulate → read latency degrades → reads trigger more compaction → positive feedback loop."
- Steps: 1 one file comes in and one is merged: a read asks one or two files. 2 a write burst: files come in faster. 3 twenty files wait: a read must ask all twenty. 4 p99 goes to 500 ms. 5 give the merge more budget: the pile gets small again.
- Numbers: "one or two files", twenty, 500ms from Pitfall 1.
- Diagram: none.

**redo-log-catches-its-tail** (A)
- Place: Q "Explain the InnoDB redo log (circular) and why it has a size limit"
- Idea: the log is a ring. The writer may only overwrite records whose pages are on disk, so when the flush is slow the writer reaches the tail and must wait.
- Rests on: "If flushing falls behind, the write position catches the oldest still-needed record, and InnoDB must force a \"sharp checkpoint\""
- Steps: 1 a ring with a write mark and a checkpoint mark. 2 changes move the write mark on. 3 dirty pages go to disk, so the checkpoint mark follows. 4 a write burst: the write mark runs, the flush cannot follow. 5 the write mark reaches the checkpoint mark: no free space. 6 writes wait while many pages go to disk at once: the I/O spike. 7 a larger ring takes a longer burst, but recovery is longer too.
- Numbers: ~100MB default from the page, or none.
- Diagram: none.
- Same idea elsewhere: `mysql_innodb_internals`, `logging_recovery_and_checkpointing`. One clip.

### Stills

- "## 14. Case Study": two time charts of disk writes over the checkpoint interval. Before: 60 s interval, all writes in the first 28 to 30 s, then nothing. After: the same amount spread over 90% of the interval. First correct the page (see below).
- "Row vs Columnar Storage": one query `avg(salary)` over the same two rows, with the bytes that each layout must read marked. The two text blocks show the layouts but not what a query reads.

### Page faults

- Q "WAL sender and WAL receiver" and its Short line: "the WAL receiver applies it on the replica". The receiver only writes and flushes the WAL. The startup process replays it. See "Checked sources" 3.
- "LSM-Tree Engine (RocksDB)" diagram: "L1 SSTables, 10x size of L0", and below it "each level roughly 10x the size of the one before". The page itself gives L1 = 256 MB and a trigger of four L0 files of ~64MB, which is also 256 MB. L1 has about the size of L0, and the factor of 10 starts at L2. See "Checked sources" 4.
- "## 14. Case Study": the scenario has spikes "every 5 minutes, exactly at checkpoint intervals", but the diagnosis finds one checkpoint each minute. The result does not follow either: at about 1 GB of WAL a minute, `max_wal_size = 8GB` starts a checkpoint long before `checkpoint_timeout = 10min`, so "spread over 9 minutes" cannot be true. See "Checked sources" 5.
- "B+Tree Engine" diagram: "cache hit" leads to the WAL. A read that hits the cache writes no WAL. Only a changed page does.

## indexing_deep_dive/indexing_deep_dive.md

### Clips

**brin-skips-block-ranges** (A)
- Place: "BRIN (Block Range INdex)"
- Idea: a tiny index keeps only the lowest and highest value of each block range, so a query skips ranges, until scattered rows make every range wide.
- Rests on: "The index does not find rows; it eliminates ranges whose `[min, max]` cannot overlap the predicate"
- Steps: 1 a log table in time order, cut into ranges of 128 blocks. 2 each range keeps only min and max. 3 a query for January 15: test range 1, no overlap, skip. 4 skip, skip, one range overlaps: read it. 5 about 1% of the blocks read. 6 now an old row lands in each range: each min goes far back. 7 the same query: every range overlaps, nothing is skipped.
- Numbers: 128 blocks, 1%, dates, "either ~99% skip or ~0%" from the page.
- Diagram: adds to the text block with two ranges.
- Same idea elsewhere: `analytical_databases_and_olap` (min and max per granule), `lakehouse_and_table_formats` (file statistics), `time_series_databases`. Those pages can use this clip when their numbers are not needed.

**index-only-scan-visibility-bit** (A)
- Place: "Visibility Map and Index-Only Scans" in section 6
- Idea: an index-only scan stays out of the table only while a bit says that the whole page is visible to all. An update clears the bit and VACUUM sets it again.
- Rests on: "After heavy updates/inserts, pages lose this bit. VACUUM sets it."
- Steps: 1 the index has every column of the query. 2 for each entry, check the bit of its page. 3 all bits set: zero visits to the table. 4 an update changes a row on page 2: its bit goes off. 5 the same scan must visit page 2. 6 VACUUM cleans the page and sets the bit. 7 zero visits again.
- Numbers: Heap Fetches 0 from the page. Pages are `example`.
- Diagram: replaces the flowchart "Page marked all-visible?" (all labels fit).
- Same idea elsewhere: `postgresql_internals`, `database_performance_tuning`.

**hot-update-no-index-write** (A)
- Place: "HOT Updates" in section 6
- Idea: when the new row version fits on the same page and no indexed column changes, the index entry stays and only the page gets a new link.
- Rests on: "If both hold, the index entry keeps pointing at the original item identifier, which becomes a redirect into a HOT chain on that page."
- Steps: 1 eight indexes point at one slot of a page. 2 an update: the new version goes into free space of the same page. 3 the old version links to it, no index changes: 1 write. 4 later the old version goes, the slot links straight to the new one. 5 now the page is full. 6 an update: the new version goes to another page. 7 all eight indexes need a new entry: 9 writes.
- Numbers: 8 indexes, 9 and 1 structure writes, 9x from the page.
- Diagram: none on the page.
- Same idea elsewhere: `postgresql_internals`, `database_performance_tuning`, `storage_engines_internals`. One clip, this page owns it.

**btree-range-walk** (B)
- Place: "B+Tree Index (Default)"
- Idea: a range query goes down the tree once and then walks from leaf to leaf, so the rows come out in order without a sort.
- Rests on: "B+tree leaf nodes are physically ordered by the indexed column(s) and linked in a doubly-linked list."
- Steps: 1 the query: names from H to N. 2 the root sends it to the second child. 3 the leaf G to L: start at H. 4 follow the link to the leaf M to S. 5 stop at N. 6 three pages read, rows in order, no sort.
- Numbers: letters from the tree on the page.
- Diagram: adds to the ASCII tree.
- Same idea elsewhere: `cs_fundamentals/trees_and_binary_search_trees`, `backend/database_internals_and_indexing`, `book/database_internals/02_btree_basics`.

**index-skip-scan** (B)
- Place: "Composite Index Column Ordering", at the last lines of the SQL block
- Idea: without the first column the index is a set of small sorted groups, so the engine jumps once into each group, which is cheap only with few groups.
- Rests on: "it seeks once per distinct value of `a`, then range-scans `b` inside each group"
- Steps: 1 index (a, b) with three groups. 2 the query knows only b = 2. 3 jump to group 1, find b = 2. 4 jump to group 2. 5 jump to group 3: three jumps. 6 now a has a new value in each row: one jump for each row, so read all instead.
- Numbers: b = 2 from the page. Three groups are `example`.
- Diagram: none.

**gin-pending-list** (B)
- Place: Q "How does a GIN index handle updates and why is fastupdate important?"
- Idea: new entries first go to a short unsorted list, and later all go into the main index in one merge, so writes are quick and reads look in two places.
- Rests on: "new entries go to an unsorted pending list rather than directly into the GIN structure"
- Steps: 1 one document has three words, so it needs three list changes. 2 with fastupdate it goes to the pending list: one write. 3 more documents follow. 4 a search reads the index and the pending list. 5 the list is full (4MB). 6 the merge puts all entries of one word in at once. 7 the list is empty again.
- Numbers: 4MB from the page. Words are `example`.
- Diagram: none.

### Stills

- "Composite Index Column Ordering": the same nine index entries in two orders, side by side. Order (country, created_at): the matches are one run. Order (created_at, country): the matches lie between other countries, and all entries after the date are read. This is the most important rule of the page and has no picture.
- "Pitfall 4: Index not used due to low selectivity": a chart of cost against selectivity. The table scan is flat at 250,000, the index scan rises, and they cross at 0.625% (2.27% with `random_page_cost` 1.1).
- "GIN (Generalized Inverted Index)": value to row list, for the tags `postgresql` and `index` over four rows, with the AND of two lists.
- "Covering Index": two paths for 500 rows: 2 leaf pages and 500 table pages against 2 leaf pages.

### Page faults

- "Index bloat lifecycle" and the sentence below it: dead entries leave only through REINDEX CONCURRENTLY. VACUUM removes dead index entries too. REINDEX gives the space back. See "Checked sources" 6.
- "Covering Index", "Walk one example": "leaf entry = 24 bytes (last_name, active, name, email, header)". An entry with a name and an email address cannot have 24 bytes, because the header alone has 8. The plain index and the covering index also get the same entry size, so the page hides that the covering index is larger.

## sql_query_optimization/sql_query_optimization.md

### Clips

**offset-counts-keyset-seeks** (A)
- Place: "Keyset Pagination vs OFFSET" in section 6
- Idea: OFFSET must walk over every row before the page and throw it away, a cursor goes straight to its place in the index.
- Rests on: "The engine has no way to jump to row 100,000 — it must produce rows 1 through 100,000, throw them away, and then start returning results."
- Steps: 1 posts in index order, 20 on a page. 2 page 1 with OFFSET: read 20, keep 20. 3 page 100: read 2,000, keep 20. 4 page 5,000: read 100,000, keep 20. 5 start again with a cursor: the last row seen is 9876. 6 the index leads straight behind it. 7 read 20, keep 20, on each page.
- Numbers: 20, 2,000, 100,000 and 9876 from the page.
- Diagram: adds to the line chart. The chart shows the totals, the clip shows why.
- Same idea elsewhere: `backend/rest_api_design`, `backend/query_optimization`, `hld/api_design`. One clip.

**n-plus-one-round-trips** (A)
- Place: "N+1 Detection and Fix"
- Idea: each query is quick, but each one waits for its own round trip, so 500 quick queries take 2.5 seconds.
- Rests on: "N+1 is a latency problem, not a database problem."
- Steps: 1 the app asks for the orders: one trip, 5 ms. 2 for order 1 it asks for the product: one more trip. 3 order 2, order 3, and so on: one at a time. 4 500 trips of 5 ms are 2,500 ms. 5 start again with JOIN FETCH: one trip, 50 ms. 6 or in batches of 100: six trips, 30 ms.
- Numbers: all from "Walk one example".
- Diagram: none on the page.
- Same idea elsewhere: `spring/spring_data_jpa`, `backend/graphql`, `backend/query_optimization`, `java`. One clip.

**prepared-plan-sixth-run** (B)
- Place: "Pitfall 6: The same query, same data, two different plans"
- Idea: PostgreSQL plans a prepared query with the real value five times, and from the sixth run it may use one plan made for the average value.
- Rests on: "The first five executions get a **custom plan**"
- Steps: 1 the app prepares a query with `$1`. 2 run 1: the planner sees RARE and picks the index. 3 runs 2 to 5: a plan each time, all quick. 4 run 6: the planner makes one plan without a value, for the average. 5 RARE now gets the plan for the average: slow. 6 one fix: `force_custom_plan` for this query.
- Numbers: five and six from the page.
- Diagram: none.
- Same idea elsewhere: `postgresql_internals/planner_and_parallel_execution`, `connection_pool_management`.

**running-total-one-pass** (B)
- Place: "Window Functions"
- Idea: a subquery adds all earlier rows again for each row, a window function carries the sum along.
- Rests on: "A correlated subquery with N rows executes N subqueries; the equivalent window function executes one pass."
- Steps: 1 four orders of one customer. 2 subquery for row 1: read 1. 3 row 2: read 1 and 2 again. 4 row 4: read all four, 10 reads in all. 5 start again with a window: read row 1, keep the sum. 6 each next row adds one value: 4 reads.
- Numbers: 1 + 2 + 3 + 4 = 10, `math`. Order totals are `example`.
- Diagram: none.

Hash join, merge join and spill belong to `query_execution_and_join_algorithms` (see there). This page names those clips with a marker under "Join Algorithms" and "Batches: N".

### Stills

- "Join Algorithms", at "Now shrink the outer side and watch it flip": a chart with rows on the outer side against pages read. Nested loop rises (800, 4,400, 5,400, 6,400), hash join is flat at 5,400, and they cross at 1,250.
- "Why estimation error compounds, not adds": a plan tree of three joins with estimated and actual rows beside each node: off by 10x at the first join, by 100x at the second.

### Page faults

- Q "seq_page_cost and random_page_cost": "the planner prefers sequential scans for queries touching > ~25% of rows". With 40 rows on a page the crossover is 0.625% of the rows, as `indexing_deep_dive` calculates. 25% is a share of the pages. The next sentence has the wrong direction too: with 1.1 the planner uses an index for a larger share of the rows, not for "much lower selectivities".
- "Walk one example" for `work_mem`: `ceil(30.5 / 4) = 8` leaves out `hash_mem_multiplier`, which is 2.0 by default from PostgreSQL 15. A hash join gets 8 MB with `work_mem = 4MB`, so the count is 4. See "Checked sources" 7.
- "## 14. Case Study", first query: `SELECT customer_id` from `customers u`, but the table has the column `id` (`u.id` in the subquery). The query does not run as it stands.

## concurrency_control_and_locking/concurrency_control_and_locking.md

Uses `write-skew-doctors` ("Write Skew Example and Fix", and the SSI sequence diagram stays) and `lost-update-last-item` (Pitfall 2 and the lost update Q) from `database_fundamentals`. Uses `skip-locked-workers` from `design_job_queue_on_postgres` at "SELECT FOR UPDATE Variants".

### Clips

**deadlock-two-transfers** (A)
- Place: "Deadlock Example and Prevention" in section 6
- Idea: two transfers take the same two locks in opposite order and wait for each other for ever, and one shared order makes that impossible.
- Rests on: "T1 holds Row A and waits for Row B; T2 holds Row B and waits for Row A"
- Steps: 1 T1 sends 100 from account 1 to 2, T2 from 2 to 1. 2 T1 locks row 1, T2 locks row 2. 3 T1 wants row 2: it waits. 4 T2 wants row 1: it waits too, a ring of waits. 5 after 1 s PostgreSQL checks, finds the ring and stops one of them. 6 the other goes on. 7 start again, both take the lower id first. 8 T2 waits at row 1 with empty hands, T1 finishes, T2 follows.
- Numbers: 100, ids 1 and 2, 1s from the page.
- Diagram: replaces the wait-for graph (labels: holds, waits for, deadlock_timeout, victim, other tx proceeds).
- Same idea elsewhere: `cs_fundamentals/deadlocks_and_synchronization`, `java/concurrency`, `mysql_innodb_internals`, `go`. One clip.

**gap-lock-blocks-inserts** (A)
- Place: "GAP LOCKS AND NEXT-KEY LOCKS" in section 5
- Idea: to stop a row that is not there yet, InnoDB locks the empty space between keys, and the space ends at the next key and not at the end of the query.
- Rests on: "A record lock protects a value; a gap lock protects an absence."
- Steps: 1 keys 10, 20, 30, 50 on a line. 2 a query asks for 15 to 45 FOR UPDATE. 3 it locks rows 20 and 30. 4 it also locks the space 10 to 20, 20 to 30 and 30 to 50. 5 an insert of 25 waits. 6 an insert of 48 waits too, although the query stopped at 45. 7 an insert of 55 goes in. 8 commit: 25 and 48 go in.
- Numbers: all from the page except 48 and 55 (`example`).
- Diagram: adds to the text block.
- Same idea elsewhere: `mysql_innodb_internals`. One clip for both.

**version-check-retry** (A)
- Place: "Optimistic Concurrency Control" in section 4
- Idea: nobody waits. The write says which version it read, and when the version has changed it changes no row and starts again.
- Rests on: "Not an error — the `WHERE version = 7` predicate simply matched nothing"
- Steps: 1 stock 5, version 7. 2 A and B both read 5 and 7. 3 A writes stock 4 where version = 7: one row, version 8. 4 B writes where version = 7: no row. 5 B reads again: 4 and 8. 6 B writes 3 where version = 8: works. 7 with a conflict chance of 0.9 it takes 10 tries on average, so then lock first.
- Numbers: 5, 7, 4, 8, 0.90 and 10 from the page. 4 - 1 = 3.
- Diagram: none.
- Same idea elsewhere: `spring/spring_data_jpa`, `hld/coordination_and_contention`, `dynamodb_deep_dive` (condition writes), DDIA chapter 7.

**update-lock-stops-upgrade** (B)
- Place: "Why `U` exists at all" in section 3
- Idea: two readers that both want to write block each other, and a lock that says "I will write" lets only one of them in.
- Rests on: "Without it, the classic upgrade deadlock is unavoidable"
- Steps: 1 T1 and T2 hold a shared lock on one row. 2 T1 wants to write: it waits for T2. 3 T2 wants to write: it waits for T1. Deadlock. 4 start again: T1 takes the update lock. 5 T2 asks for it and waits, with nothing in its hands. 6 T1 writes and commits, T2 goes on.
- Numbers: none.
- Diagram: none. The matrix shows the pairs, not the order.
- Same idea elsewhere: `cs_fundamentals/deadlocks_and_synchronization`. Drop it if `deadlock-two-transfers` is close enough.

### Stills

- "SELECT FOR UPDATE Variants", at the table of four row lock modes: a 4 x 4 grid (KEY SHARE, SHARE, NO KEY UPDATE, UPDATE) with a mark for each conflict, and beside it which command takes which mode. Facts: KEY SHARE conflicts only with UPDATE, SHARE with NO KEY UPDATE and UPDATE, NO KEY UPDATE with all but KEY SHARE, UPDATE with all.

### Page faults

- "## 14. Case Study": the parts do not agree. The job holds the lock for "45-second Python processing" but the reconciliation takes 25 minutes, and it runs "at 2 AM and 2 PM" while the failures come "every few hours". An `UPDATE inventory SET reconciled_at = now()` over 50M rows in the same transaction also holds every lock until its end, so the failures would last much longer than 30 to 60 seconds.

## query_execution_and_join_algorithms/query_execution_and_join_algorithms.md

### Clips

**hash-join-build-then-probe** (A)
- Place: "Hash Join: In-Memory vs Grace Partitioning" in section 5
- Idea: the small table goes into a hash table first, then each row of the large table looks in one bucket.
- Rests on: "Only the build side is held in the hash table; the probe side streams past it one row at a time and needs no memory beyond a buffer."
- Steps: 1 customers (small) and orders (large). 2 each customer goes to its bucket. 3 nothing comes out yet: the table must be complete. 4 order 1 comes: hash, one bucket, match, a row goes out. 5 order 2: no match. 6 order 3: match. 7 each table was read once: M + N.
- Numbers: M + N from the page. Rows are `example`.
- Diagram: adds to the flowchart (its left branch).
- Same idea elsewhere: `sql_query_optimization`, `backend/query_optimization`, `technologies/apache_spark`. One clip.

**hash-join-spill-in-pairs** (A)
- Place: the same heading, right branch
- Idea: when the small table is too large for memory, both tables are split by the same hash, so only equal pieces must meet, at three times the page traffic.
- Rests on: "so matching keys always land in partitions with the same number"
- Steps: 1 the build side needs 3 units of memory, 1 is free. 2 split customers into 3 files by hash. 3 split orders by the same hash. 4 load customers part 1, stream orders part 1 past it. 5 part 2, then part 3. 6 each page was read, written and read again: 3(M + N).
- Numbers: 3(M + N) from the page. Three parts are `example`.
- Diagram: replaces the flowchart together with the clip above only if both stand there. Else adds to it.
- Same idea elsewhere: `sql_query_optimization` ("Batches: 8"), Spark shuffle.

**hot-key-defeats-hashing** (B)
- Place: "Pitfall 3: A skewed join key defeats Grace partitioning."
- Idea: all rows with one key have one hash, so a second split puts them together again.
- Rests on: "re-hashing with `h2` puts them in one partition again"
- Steps: 1 events by seller, 38% have one seller. 2 split by h1: one part is far too large. 3 split that part by h2: it stays whole. 4 add a random number 0 to 15 to the key. 5 now the rows go to 16 places, and the one seller row is copied to each.
- Numbers: 38%, 16 from the page.
- Diagram: none.
- Same idea elsewhere: `technologies/apache_spark`, `sharding_and_partitioning` (hot partition with a salt), `hld/database_sharding`. Compare with those lists, one salt clip is enough.

**merge-join-two-marks** (A)
- Place: "Join Algorithms", at the row "Sort-merge"
- Idea: with both inputs in key order, two marks only go forward, and the lower one moves.
- Rests on: "Two sorted cursors advance in step"
- Steps: 1 two sorted lists, a mark at the start of each. 2 1 and 2: the lower mark moves. 3 2 and 2: a match. 4 a key that is twice on the right: two rows. 5 go on to the end. 6 each list was read once, no hash table. Out of order lists must be sorted first: 6,000 of 7,500 page reads in the example.
- Numbers: 6,000 and 7,500 from the page. Keys are `example`.
- Diagram: none.
- Same idea elsewhere: `sql_query_optimization`, `cs_fundamentals/sorting_and_searching` (merge step), `lsm-flush-and-compact`.

**external-merge-sort** (A)
- Place: "External Merge Sort: Why One Extra Buffer Page Can Save a Pass"
- Idea: sort what fits in memory, write it as a run, then merge runs, and one run more than the free buffers costs a whole extra pass.
- Rests on: "When the run count lands one above the fan-in, a whole extra read-and-write of the data appears."
- Steps: 1 nine numbers, memory for three. 2 read three, sort, write run 1. 3 run 2, run 3. 4 merge: the smallest of the three heads goes out, and so on. 5 one pass and all is sorted. 6 now four runs, but only three can merge at once. 7 merge three, then merge the result with the last run: every number is written once more.
- Numbers: small `example`. The real case (999 against 1,000, 33% less I/O) goes into the last caption.
- Diagram: adds to the text block.
- Same idea elsewhere: `cs_fundamentals/sorting_and_searching`, `hld/case_studies` (top K), `backend/batch_processing_and_scheduling`.

**volcano-one-row-per-call** (A)
- Place: "The Iterator Model: One `Next()` Per Tuple Per Operator"
- Idea: the top of the plan asks for one row at a time, each request goes down to the table, and a LIMIT stops by not asking.
- Rests on: "Calls flow down, rows flow up."
- Steps: 1 the client asks Limit for a row, Limit asks the join, the join asks the scan. 2 first the join must read all customers. 3 one order comes up, finds its match, goes up. 4 the next request, the next row. 5 after row 10 Limit asks no more, and the scan stops early. 6 one call per row and operator: 100 million rows and 4 operators are 400 million calls.
- Numbers: 10, 100,000,000, 4, 400,000,000 from the page.
- Diagram: replaces the flowchart "Client / Limit 10 / Hash Join / Seq Scan" (all labels fit).

**morsels-for-slow-workers** (A)
- Place: "Morsel-Driven Dispatch"
- Idea: with fixed shares everyone waits for the slowest worker, with small pieces from one pile the quick ones take more.
- Rests on: "A worker on a slow core simply finishes fewer morsels; nobody waits on a fixed one-third share assigned at start-up."
- Steps: 1 12 pieces, three workers, 4 each. 2 two finish, the slow one has 2 left. 3 they wait. 4 start again with one pile. 5 each takes one piece, then the next. 6 the slow worker does 2, the others 5 each. 7 all end together.
- Numbers: ~100,000 tuples for a piece from the page. 12 pieces are `example`, 5 + 5 + 2 = 12.
- Diagram: replaces the flowchart "Dispatcher" or adds to it (NUMA label must stay in a caption).
- Same idea elsewhere: `java/concurrency` (work stealing), `backend/batch_processing_and_scheduling`, `go` scheduler.

**halloween-row-comes-twice** (A)
- Place: "Pitfall 5: The Halloween problem in a hand-written batch job."
- Idea: the scan goes through the rows in order of a value, the update raises the value, and the row lands ahead of the scan again.
- Rests on: "an update moves a row's position in the index or clustered order that drives the scan, so the scan meets the same row again"
- Steps: 1 accounts in order of tier, the job raises each tier below 3 by one. 2 the first row goes from 1 to 2 and moves right. 3 the scan goes on, and meets the same row. 4 it is still below 3, so it goes to 3. Twice instead of once. 5 start again: write the list of ids first. 6 go through the list: each row once.
- Numbers: tier 1, 2, 3 from the SQL.
- Diagram: none.

**memoize-repeated-keys** (B)
- Place: "Memoize on the inner side of a nested loop"
- Idea: a nested loop that sees the same key again takes the answer from a small cache and does not go to the index.
- Rests on: "only cache misses reach the index"
- Steps: 1 orders come one by one, each needs its customer. 2 customer 7: not in the cache, go to the index, keep it. 3 customer 9: same. 4 customer 7 again: from the cache. 5 100,000 orders with 1,000 customers: 1,000 trips to the index. 6 when each key is new the cache never helps.
- Numbers: 100,000, 99,000, 1,000 from the plan. Customer numbers are `example`.
- Diagram: none.

**top-n-keeps-ten-rows** (B)
- Place: Q "Why is ORDER BY with LIMIT much cheaper than a full sort?"
- Idea: one scan with a small heap keeps only the best N rows, so nothing else needs memory.
- Rests on: "keeps a 10-entry heap of the best rows seen so far, and replaces the worst entry when a better row arrives"
- Steps: 1 rows come by, we want the top 3. 2 the first three go in. 3 a lower one comes: drop it. 4 a higher one comes: the worst leaves. 5 the end: three rows, one pass, no disk.
- Numbers: 26kB for 20 million rows from the page. Three rows are `example`.
- Diagram: none.
- Same idea elsewhere: `cs_fundamentals/heaps_and_priority_queues` owns it. Use that clip.

### Stills

- "The Memory Grant Is the Hidden Parameter": a tree of one query with 5 processes, each with 3 hash operations (8 MB) and 1 sort (4 MB): 28 MB x 5 = 140 MB from a setting of 4 MB.
- "Parallel Execution": three small pictures for gather (many to one), distribute (one to many) and repartition (many to many by a new key).
- "External Merge Sort": a step chart with table pages against passes (1, 2, 3), to show that the cost jumps.

### Page faults

- "## 14. Case Study": 2,000,000 rows of about 250 bytes are 500 MB. With a grant of 8 MB that is 62.5, so by the rule of the page ("PostgreSQL uses a power of two") 64 batches and not 32. The temp page counts (2,092,500 = 31/32 of 2,160,000) follow the wrong number.

## postgresql_internals/postgresql_internals.md

Uses `hot-update-no-index-write`, `index-only-scan-visibility-bit` (from `indexing_deep_dive`), `snapshot-per-statement` and `mvcc-which-version` (from `database_fundamentals`). `REPACK (CONCURRENTLY)` uses the shape of `ghost-table-catch-up-swap` (see `database_migrations_zero_downtime`), as a B only.

### Clips

**vacuum-frees-dead-rows** (A)
- Place: "VACUUM FLOW" in section 5
- Idea: an update leaves the old version in the page, VACUUM turns such versions into free space for new rows, and the file stays as large as it was.
- Rests on: "Does not return space to the OS (only marks pages as reusable within the file)"
- Steps: 1 five pages, all rows live, each page has its bit set. 2 an update writes a new version, the old one is dead, the bit of the page goes off. 3 more updates: dead rows in pages 2 and 4. 4 VACUUM skips the pages with a set bit. 5 it clears the dead rows of pages 2 and 4 and their index entries. 6 the space is free, the bit is on again, the file has the same five pages. 7 a new row goes into the free space. 8 REPACK writes a new, smaller file.
- Numbers: five pages, page 2 and 4, 15 and 25 from the text block.
- Diagram: replaces the "VACUUM FLOW" text block (VM bits, FSM, five pages, all labels fit).
- Same idea elsewhere: `storage_engines_internals`, `database_performance_tuning`, `backend/database_internals_and_indexing`. One clip.

**idle-transaction-blocks-vacuum** (A)
- Place: "The xmin Horizon"
- Idea: one open transaction that does nothing keeps every dead row from its start on, in every table, and VACUUM runs for nothing.
- Rests on: "So a single session sitting in `idle in transaction` since breakfast pins the horizon at breakfast"
- Steps: 1 a time line of transactions, dead rows appear and VACUUM removes them. 2 a session opens a transaction and stops. 3 the horizon stays at its start. 4 updates go on in two other tables, dead rows pile up right of the line. 5 VACUUM runs: 0 removable. 6 the timeout ends the session. 7 the horizon jumps on, and VACUUM removes them all.
- Numbers: "found 0 removable, 41938201 nonremovable" from the page.
- Diagram: none on the page.
- Same idea elsewhere: `database_fundamentals` Pitfall 5, `concurrency_control_and_locking`, `mysql_innodb_internals` (history list), `mongodb_internals`. One clip.

**transaction-ids-go-round** (A)
- Place: "XID Wraparound" in section 4
- Idea: transaction numbers run on a ring and half of the ring is "the past", so a very old row would become a row from the future unless it was frozen.
- Rests on: "XID comparison is modular, so only half the 32-bit space is usable — the other half is what \"in the past\" means."
- Steps: 1 a ring of numbers, a mark for "now". 2 the half behind the mark is the past, the half before it the future. 3 a row with an old number lies in the past: visible. 4 "now" moves on. 5 the row comes near the border: 2.1 billion later. 6 one step more and it is in the future: gone from every query. 7 go back: a freeze at 200 million marks the row as always old. 8 "now" moves on and the row stays visible.
- Numbers: 2^31 = 2,147,483,648, 200,000,000, 100M warning, 3M stop from the page.
- Diagram: adds to the state diagram.
- Note: PostgreSQL stops new IDs before step 6. The caption must say that the stop at 3 million is there to prevent it.

**replication-slot-fills-disk** (A)
- Place: "Pitfall 1: Replication slot left behind → disk fill"
- Idea: a slot is a promise to keep the log until its reader has read it, so a reader that never comes back fills the disk.
- Rests on: "The slot caused WAL to accumulate indefinitely."
- Steps: 1 the primary writes log files, two readers follow. 2 files that both have read go away. 3 reader 2 stops, its mark stays. 4 new files come, none may go. 5 the disk is full: the primary stops. 6 start again with `max_slot_wal_keep_size` of 10GB. 7 the slot breaks at the limit, old files go, the primary lives, reader 2 needs a new copy.
- Numbers: 10GB, 48 hours, 400GB from the page.
- Diagram: none.
- Same idea elsewhere: `replication_and_high_availability`, `technologies/debezium_change_data_capture`, `design_monolith_to_polyglot_migration`. One clip.

### Stills

- "Autovacuum Triggers": a saw-tooth chart of dead rows over 30 days at 200,000 updates a day. Scale factor 0.2: up to 2,000,050, then down, each 10 days. Scale factor 0.01: up to 100,100, twice a day.
- "TOAST": one table row with a small pointer, and the 200 KB value as 25 pages in the side table. Two queries: `SELECT id, status` stays in the row (0.5 ms), `SELECT *` follows the pointer (50 ms).

### Page faults

- Q "How does partition pruning work, and when does it fail?" and its Short line: "fails when the WHERE clause uses a non-immutable function like now()". Pruning at plan time fails, but PostgreSQL also prunes at run time, so the partitions are still not read. The advice "use `STABLE`" is empty, because `now()` is stable. See "Checked sources" 8.
- "Pitfall 5: XID wraparound emergency": the cause is "had autovacuum disabled". PostgreSQL starts autovacuum against wraparound even when `autovacuum = off`. The story needs a second cause, such as an old prepared transaction or slot that holds the horizon. See "Checked sources" 9.
- The point where a table scan wins has four values in this section: "returning >20% of rows" and "~5-15% of rows" on this page, 0.625% in `indexing_deep_dive`, "> ~25% of rows" in `sql_query_optimization`. Give one rule (matched pages, not rows, and the correlation).

## postgresql_internals/planner_and_parallel_execution.md

Uses `prepared-plan-sixth-run` and `morsels-for-slow-workers` (parallel seq scan hands out block ranges the same way).

### Clips

**reads-in-flight** (B)
- Place: "Async I/O: What `io_method` Actually Changes" in section 6
- Idea: with one read at a time the CPU waits for each page, with several reads on the way it always has a page to work on.
- Rests on: "issues one blocking read, waits for it, processes the page, then issues the next — I/O and CPU never overlap within that backend"
- Steps: 1 four pages to scan. 2 ask for page 1, wait, it comes, work on it. 3 ask for page 2, wait again. 4 four waits in a row. 5 start again with workers: ask for all four at once. 6 page 1 comes, work on it while 2, 3 and 4 are on the way. 7 one wait and not four.
- Numbers: none in the page, four pages are `example`. No speed claim, the page says that no official number exists.
- Diagram: none.
- Same idea elsewhere: `backend/os_and_io_performance`, `python/asyncio_and_event_loop`, `cs_fundamentals/file_systems_and_persistent_storage`.

**parallel-count-in-parts** (B)
- Place: "Parallel Execution Nodes" in section 4
- Idea: each process counts its own blocks, and the leader, which also counts, adds the partial results.
- Rests on: "it executes part of the parallel subplan itself while waiting on the others, rather than sitting idle"
- Steps: 1 a table of blocks, a query for the count. 2 Gather starts three workers. 3 each takes blocks and counts, the leader too. 4 each has a part of the count. 5 the parts go to the leader. 6 it adds four numbers.
- Numbers: 3 workers, `loops=4`, 12,500 each, 50,000 in all from the plan.
- Diagram: adds to the flowchart.

**worker-pool-runs-out** (B)
- Place: "The common misconfiguration" in section 6
- Idea: each query plans for 4 workers, but all queries share one pool of 8, so the third query gets none and still runs.
- Rests on: "the shared `max_parallel_workers` pool runs out and later queries get fewer workers than planned"
- Steps: 1 a pool of 8 workers. 2 query 1 takes 4. 3 query 2 takes 4. 4 query 3 planned 4 and gets 0: its leader works alone. 5 query 1 ends, 4 come back. 6 a new query gets 4.
- Numbers: 8 from the page, 4 from `Workers Planned: 4`.
- Diagram: none.

### Stills

- "The Correlated-Column Disaster": a rectangle for 10,000,000 customers. State CA is a strip of 12%, San Francisco is a small area that lies wholly inside CA (50,000). Beside it the wrong guess: the overlap of two independent strips, 48 rows.
- "One Cost Computation, End to End": three stacked bars. Table scan 100,000 pages + 125,000 CPU. Index scan at 4.0: 200,000 pages + 750 CPU. Index scan at 1.1: 55,000 pages + 750 CPU.

### Page faults

- Caption of the chart in section 5: "closes the gap to within 4%", but section 6 gives 49,823 against 50,000, "a 0.35% miss". The same caption calls 48 against 50,000 "two orders of magnitude", and section 6 calls it 1,042x, which is three.
- "The Correlated-Column Disaster": San Francisco has 0.5% of the rows but "does not make the cut" of 100 most common cities out of 25,000. That needs 100 other cities above 0.5% each. With real data it would be in the list, and the estimate would be about 6,000 rows and not 48. Choose a rarer city or say that the column has a longer list of large cities.

## mysql_innodb_internals/mysql_innodb_internals.md

Uses `redo-log-catches-its-tail` and `torn-page-two-copies` (from `storage_engines_internals`), `mvcc-which-version` (from `database_fundamentals`), `gap-lock-blocks-inserts` and `update-lock-stops-upgrade` (from `concurrency_control_and_locking`, the second for Pitfall 4), `random-key-splits-everywhere` (from `surrogate_vs_natural_keys`), `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`).

### Clips

**scan-stays-out-of-hot-pages** (A)
- Place: "InnoDB Buffer Pool LRU" in section 5
- Idea: new pages enter the list below the hot part, so a big scan pushes out only its own pages.
- Rests on: "none promoted; they evict only each other"
- Steps: 1 one list, hot part 5/8, old part 3/8. 2 a page is read: it goes in at the head of the old part. 3 it is read again after more than one second: it moves to the head of the hot part. 4 a table scan starts, page after page goes in at the same point. 5 each is touched once and moves to the tail. 6 the tail falls out: only scan pages. 7 the hot part is the same as before. 8 start again with a plain list: the scan enters at the top and pushes the hot pages out.
- Numbers: 3/8, 5/8, 1 s from the page. Eight page slots are `example`.
- Diagram: replaces the flowchart (all labels fit).
- Same idea elsewhere: `storage_engines_internals` (buffer pool), `redis_internals` (LFU and LRU), `backend/database_internals_and_indexing`.

**secondary-index-two-trees** (B)
- Place: "Clustered vs Secondary Indexes" in section 4
- Idea: a search by email first finds only the primary key, and then walks a second tree to get the row.
- Rests on: "Secondary index lookup = two B+tree traversals"
- Steps: 1 two trees, email on the left, primary key on the right. 2 look for G@x.com: root, then leaf. 3 the leaf has pk=30 and no row. 4 carry 30 to the right tree: root, then leaf. 5 here is the full row. 6 a query that wants only email and id stops at step 3.
- Numbers: G@x.com, pk=30 from the text block.
- Diagram: replaces the text block.
- Same idea elsewhere: `surrogate_vs_natural_keys`, `indexing_deep_dive`.

### Stills

- "InnoDB versus PostgreSQL storage": two pictures side by side. InnoDB: secondary leaf holds the key 30, arrow to the primary tree, row in the leaf, old version in the undo log. PostgreSQL: each index leaf holds a row address, arrow to the heap page, old version in the same heap.

### Page faults

- `innodb_flush_log_at_trx_commit=2` is called "OS-crash safe" in the quadrant chart of section 6 and in the first row group of section 8. The text below the table says "an OS crash or power loss can lose about the last second". The label must be "mysqld-crash safe".
- Case study, "Walk one example": "pages flushed up to = 81,290,000,000" and "last checkpoint at = 80,540,000,000" do not match the status output above them (82,370,000,000 and 82,350,000,000) or the sums below them.
- "Pitfall 1", its "Sharp checkpoint" row and the Q "What happens when the InnoDB redo log runs out of space?" say that InnoDB flushes all dirty pages. The case study says it forces "synchronous flushes of the oldest dirty pages". The second is right: it flushes up to a target LSN. See "Checked sources" 11.
- "Change buffer causing slow startup" and its flowchart: "MySQL startup took 45 minutes as it merged the change buffer before accepting connections". InnoDB merges in the background after the start. See "Checked sources" 12.

## logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md

Uses `torn-page-two-copies` and `redo-log-catches-its-tail` (from `storage_engines_internals`), `lsm-flush-and-compact` for the memtable replay, `aurora-four-of-six`.

### Clips

**log-first-crash-replay** (A)
- Place: "Key insight" in section 2, also the first Q of section 12
- Idea: a commit is safe when its log record is on disk, and the page itself can come later because the log can build it again.
- Rests on: "A commit is durable when its **commit log record** is on stable storage, not when its data pages are."
- Steps: 1 memory on top, disk below with a log and pages. 2 a write changes the page in memory. 3 its log record goes to disk. 4 the client gets "committed". 5 the page on disk is still old. 6 crash: memory is empty. 7 restart reads the log. 8 the change goes onto the page. 9 a write without a commit record in the log leaves no trace.
- Numbers: none needed. One row with a value 100 to 70 is `example`.
- Diagram: none.
- Same idea elsewhere: `storage_engines_internals`, `postgresql_internals`, `backend/database_internals_and_indexing`, DDIA ch 3, `database_internals` ch 3. One clip for all.

**aries-three-passes** (A)
- Place: "Where Each Phase Starts on the Log" in section 5
- Idea: recovery goes over the log three times: forward from the checkpoint to learn, forward from an older point to repeat, backward to take out the losers.
- Rests on: "The checkpoint bounds analysis, not redo."
- Steps: 1 the log with ten records, a crash at the end, four pages below. 2 analysis starts at 30 and goes right: two tables fill. 3 T1 and T3 have no commit: losers. 4 the oldest dirty page points to 10. 5 redo starts at 10, before the checkpoint. 6 it skips what the page has and applies the rest, losers too. 7 all pages are as they were at the crash. 8 undo goes left: 100, 80, 70, 40, 10. 9 only B=7 of T2 is left.
- Numbers: all from the worked example, LSN 10 to 100, values A to F.
- Diagram: replaces the text block (ten LSNs, three ranges, the chains of T1 to T3).
- Same idea elsewhere: `book/database_internals`, `cs_fundamentals/file_systems_and_persistent_storage`.

**undo-survives-second-crash** (A)
- Place: "A second crash during undo" in section 6
- Idea: each undo step leaves a record that points to the next step, so a crash in the middle never undoes the same change twice.
- Rests on: "so it resumes at LSN 70 and LSN 40 and never undoes 100 or 80 a second time"
- Steps: 1 undo takes 100: writes record 110 that points to 70. 2 it takes 80: writes record 120 that points to 40. 3 crash. 4 restart: redo puts 110 and 120 back. 5 undo reads 110 and jumps to 70. 6 it reads 120 and jumps to 40. 7 then 10. Each change was undone once.
- Numbers: 100, 80, 110, 120, 70, 40, 10 from the page.
- Diagram: none for this part.

**group-commit-one-flush** (A)
- Place: "The Commit Path With Group Commit" in section 5
- Idea: while one flush is on its way to the disk, more commits line up, and the next flush carries them all.
- Rests on: "three commits acknowledged for one device round trip"
- Steps: 1 commit 1 goes to the disk alone, 2 ms. 2 commits 2, 3 and 4 come in and wait. 3 the disk is ready. 4 one flush takes the three. 5 all three clients get their answer. 6 more clients: the group gets larger, the flush takes the same 2 ms. 7 counts: 500 a second with one, 20,000 with 40.
- Numbers: 2 ms, 500, 40, 20,000 from "Group Commit Arithmetic".
- Diagram: adds to the sequence diagram.
- Same idea elsewhere: `storage_engines_internals`, `backend/performance_engineering` (batching), `hld/message_queues`.

**fsync-retry-lies** (A)
- Place: "fsync Failure Is a Crash, Not a Retry" in section 6
- Idea: the kernel drops the page it could not write and says so once, so the second flush says "ok" about data that is gone.
- Rests on: "a retried `fsync()` then succeeds even though the data is gone"
- Steps: 1 a changed page in the kernel cache, its record in the log. 2 the database calls for a flush. 3 the disk refuses: error, and the kernel drops the page. 4 the database tries again. 5 nothing is left to write: "ok". 6 the checkpoint moves on and the old log goes away. 7 the change is gone everywhere. 8 the fix: stop at the first error, restart, and take the change from the log.
- Numbers: none.
- Diagram: none.
- Same idea elsewhere: `cs_fundamentals/file_systems_and_persistent_storage` (may own it), `backend/os_and_io_performance`.

**async-commit-loses-the-tail** (B)
- Place: "Pitfall 2: Asynchronous commit on the ledger"
- Idea: the client gets its "ok" before the log is on disk, so a crash takes the last fraction of a second of paid transfers.
- Rests on: "those transactions look as if they aborted"
- Steps: 1 commits come in, each gets "ok" at once. 2 the log writer flushes each 200 ms. 3 crash between two flushes. 4 restart: all up to the last flush is there. 5 the ones after it are gone, the clients have their "ok".
- Numbers: `wal_writer_delay` 200 ms, up to 600 ms, 400 ms in the story.
- Diagram: none.

### Stills

- "Checkpoint Arithmetic": two saw-tooth lines over five minutes, log since the last checkpoint. 1 GB: a tooth each 34 s, 9.2 MB/s of page images, 5 s to replay. 16 GB: governed by the timer at 300 s, 1.0 MB/s, up to 80 s.

### Page faults

- "Checkpoint Arithmetic", Pitfall 3 and the case study compute the time between checkpoints as `max_wal_size` divided by the log rate (34 s, 17 s, 130 s). PostgreSQL starts the checkpoint at about `max_wal_size / (1 + checkpoint_completion_target)`, so with 0.9 the times are about half. See "Checked sources" 5.

## replication_and_high_availability/replication_and_high_availability.md

Uses `replication-slot-fills-disk` (from `postgresql_internals`) and the finished `monotonic-reads` (DDIA ch 5).

### Clips

**read-your-own-write** (A)
- Place: "Read-your-writes violation" in section 10 and "`WAIT FOR LSN`" in section 6
- Idea: a user saves a profile and reads it from a replica that has not got the change yet, so the old one comes back.
- Rests on: "The read is routed to an async replica with 500ms lag. The user sees the old profile."
- Steps: 1 user, primary, replica. 2 the user saves the new name, the primary says ok. 3 the change is on its way to the replica. 4 the user reads from the replica: the old name. 5 the change comes in, too late. 6 start again: the write gives the position 0/0306EE20. 7 the read carries this position and waits at the replica. 8 the change comes in, the read goes on: the new name.
- Numbers: 500 ms, 0/0306EE20, timeout 200 ms from the page.
- Diagram: none.
- Same idea elsewhere: `monotonic-reads` shows two reads that go back, this one shows write then read. `hld/replication`, `mongodb_internals` (causal sessions), `newsql_and_distributed_sql`. One clip.

**async-failover-loses-commits** (A)
- Place: "Synchronous vs Asynchronous Replication" in section 6
- Idea: with async copy the client gets "ok" before the replica has the write, so the writes on the way are lost when the primary dies.
- Rests on: "because those transactions had never left the dead machine"
- Steps: 1 client, primary, replica. 2 writes 1 to 3: ok at once, copies follow. 3 writes 4 and 5: ok, copies still on the way. 4 the primary dies. 5 the replica takes over with 1 to 3. 6 4 and 5 are gone, the client has their "ok". 7 start again with sync: "ok" comes only after the replica has the write. 8 the primary dies: nothing with an "ok" is lost, each commit waited one round trip.
- Numbers: +0.5 to 2 ms on a LAN, 45 s in the case study. Write numbers are `example`.
- Diagram: none for this.
- Same idea elsewhere: `hld/replication`, DDIA ch 5, `redis_internals` (async replica), `design_banking_ledger`. One clip.

**lease-stops-two-primaries** (A)
- Place: "Patroni HA and Split-Brain Prevention" in section 6, also the failover state diagram in section 5
- Idea: only the node that holds the lease may take writes, and a cut-off primary stops itself before the lease goes to another node.
- Rests on: "when its Patroni cannot renew the lease before the TTL ends, it demotes PostgreSQL to read-only"
- Steps: 1 three nodes, the primary renews its lease, a ring runs down and fills again. 2 the network cuts the primary off. 3 it cannot renew, the ring runs down. 4 near the end it makes itself read-only. 5 the lease ends, two agents ask for it, one gets it. 6 that node becomes primary. 7 traffic moves to it. 8 without a lease: both take writes and the two copies differ.
- Numbers: 30 s from the page.
- Diagram: adds to the state diagram.
- Same idea elsewhere: `raft-election` (finished) shows the vote, this one shows the lease. `hld/consensus_algorithms`, `backend` locks.

**old-primary-goes-back-to-fork** (A)
- Place: "After Failover: the Diverged Old Primary and `pg_rewind`" in section 6
- Idea: the old primary has writes that no one else has, so it must go back to the point where the histories split before it can follow.
- Rests on: "Its WAL is not a prefix of the new primary's — it is a *sibling branch*"
- Steps: 1 one line of log records, the replica a little behind. 2 the primary writes two more and dies. 3 the replica becomes primary and starts a new branch. 4 the old one comes back: its last two records are on no other node. 5 it cannot follow: its line goes another way. 6 `pg_rewind` finds the fork and takes the blocks changed since then. 7 the two records are gone. 8 it follows the new branch.
- Numbers: none, records are `example`.
- Diagram: replaces the text block (fork point, timeline 1, timeline 2).
- Same idea elsewhere: Raft log overwrite in `consistency_models_and_consensus`, rollback in `mongodb_internals`.

**two-primaries-same-row** (B)
- Place: "Multi-region active-active" in section 5
- Idea: both regions accept a write to the same row before they hear of each other, and one of the two must lose.
- Rests on: "Both writes commit locally before either region learns about the other's update"
- Steps: 1 two regions, the same row. 2 region A sets alice, ok. 3 region B sets bob, ok. 4 the two copies cross on the way. 5 each finds another value. 6 the later stamp wins in both: bob. 7 alice is gone, with an "ok".
- Numbers: T=100 and T=101 from the diagram.
- Diagram: adds to the sequence diagram.
- Same idea elsewhere: `design_global_multiregion_oltp`, `dynamodb_deep_dive` (global tables), `last-write-wins-clock-skew`.

**consumer-ahead-of-new-primary** (B)
- Place: "Failover Logical Slots (PostgreSQL 17)" in section 6
- Idea: a change goes to the consumer before the standby has it, the primary dies, and the consumer now knows a row that the new primary does not have.
- Rests on: "the consumer is now ahead of the new primary, which is a silent divergence"
- Steps: 1 primary, standby, consumer. 2 a change goes to the consumer first. 3 the primary dies before the standby gets it. 4 the standby takes over without the change. 5 the consumer has a row that does not exist. 6 again with the setting: the change waits until the standby says it has it. 7 then it goes to the consumer.
- Numbers: none.
- Diagram: adds to the flowchart.

### Stills

- "Replication Lag Arithmetic": line chart of lag in GB. 0 to 12 h: up at 10 GB per hour to 120 GB. 12 to 18 h: down at 20 GB per hour to 0. A mark at 10 GB where the alert fires.
- "Walk one example" in the case study: one bar of 40 minutes cut into 2, 13, 15, 5 and 5, and below it a bar of 18 seconds at the same scale.

### Page faults

- Section 8 table: "Multi-primary (active) | 0 | 0". The page says that the two primaries replicate asynchronously, so a region that dies takes its last writes with it. RPO is the lag, not 0.
- Section 1 says leaderless replication is "used by Cassandra/DynamoDB". `consistency_models_and_consensus` says that each DynamoDB partition has a leader elected with Multi-Paxos and that all writes go to it. The 2007 Dynamo design is leaderless, DynamoDB is not. See "Checked sources" 13.

## consistency_models_and_consensus/consistency_models_and_consensus.md

Uses the finished `raft-election` and `monotonic-reads`, `long-fork-two-readers` and `quorum-in-a-partition` (from `database_fundamentals`), `read-your-own-write` (from `replication_and_high_availability`), `lock-pause-fencing-token` (from `hld/`, for the Q on fencing tokens).

### Clips

**raft-commit-at-second-answer** (A)
- Place: "Commit latency follows from the quorum rule" in section 6
- Idea: a write is committed when enough followers have it, so the slow ones cost nothing until the fast ones are gone.
- Rests on: "the slowest members of the cluster are not on the critical path at all"
- Steps: 1 leader A and followers B, C, D, E at four distances. 2 a write goes into A's log and to all four. 3 B answers after 1 ms: two of five. 4 C answers after 2 ms: three of five, committed. 5 the client gets its answer. 6 D and E answer much later. 7 B and C die. 8 the next write must wait for D and for E: 95.5 ms.
- Numbers: 0.5, 1.0, 2.0, 80, 95, 2.5 and 95.5 ms from the page.
- Diagram: adds to the "Log Replication" text block.
- Same idea elsewhere: `hld/consensus_algorithms`, `newsql_and_distributed_sql`, `cs_fundamentals/distributed_systems_theory`, `aurora-four-of-six`. One clip.

**raft-old-and-new-majority** (A)
- Place: "Raft Membership Changes" in section 6
- Idea: while the nodes learn the new member list one by one, two groups can each count a majority and choose two leaders.
- Rests on: "{A, B} and {C, D, E} share no node -> two leaders, same term, divergent logs"
- Steps: 1 three nodes, a majority is two. 2 D and E come in, the new list has five. 3 C, D and E have the new list, A and B still have the old. 4 A gets 2 of 3: leader. 5 E gets 3 of 5: leader. 6 two leaders in one term. 7 again with one node at a time: 3 to 4. 8 any 2 of 3 and any 3 of 4 share a node: only one leader.
- Numbers: from the page.
- Diagram: replaces the text block.
- Same idea elsewhere: `hld/consensus_algorithms`.

**old-term-node-comes-back** (B)
- Place: "PreVote and CheckQuorum" in section 6
- Idea: a node that was cut off counts its term up and up, and when it comes back it throws out a healthy leader.
- Rests on: "its higher term forces the healthy leader to step down"
- Steps: 1 five nodes, term 4, one leader. 2 one node is cut off. 3 its timer ends again and again: term 5, 6, 7. 4 the network is back. 5 the leader sees term 7 and steps down, writes stop. 6 again with PreVote: the node asks first. 7 the others say no, they hear a leader. 8 its term stays 4, it follows.
- Numbers: terms are `example`.
- Diagram: none.

**last-write-wins-clock-skew** (A)
- Place: "Clock skew invalidating LWW" in section 10
- Idea: the write that came later has the smaller time stamp because its clock is behind, so the later write is thrown away.
- Rests on: "Two machines with a 500ms clock skew can cause \"future\" writes to be overwritten by \"past\" writes."
- Steps: 1 two clients with clocks, one is 500 ms behind. 2 client 1 writes x=1 at 10.000. 3 200 ms later client 2 writes x=2, its clock says 9.700. 4 both reach the replicas. 5 the larger stamp wins: x=1. 6 the later write is gone, client 2 has its "ok".
- Numbers: 500 ms from the page, the rest is `math`.
- Diagram: none.
- Same idea elsewhere: `wide_column_databases`, `dynamodb_deep_dive`, `hld/consistency_models`, `cs_fundamentals/distributed_systems_theory`. The finished `id-clock-steps-back` is another failure.

**hybrid-clock-keeps-order** (A)
- Place: "Hybrid Logical Clocks (HLC)" in section 6
- Idea: a node whose clock is behind takes the larger time from the message and counts up, so the answer never looks older than the question.
- Rests on: "`a -> b` implies `hlc(a) < hlc(b)` (so causality is never inverted, unlike a bare wall clock)"
- Steps: 1 two nodes, clock 10 and clock 7. 2 node 1 sends a message: (10,0). 3 with plain clocks node 2 answers at 7: before the question. 4 with a hybrid clock node 2 takes 10 and counts: (10,1). 5 it writes again: (10,2). 6 its own clock comes to 11: (11,0). 7 the time is close to the real time and never goes back.
- Numbers: `example`, by the rules in the text block.
- Diagram: none.
- Same idea elsewhere: `newsql_and_distributed_sql`, `cs_fundamentals/distributed_systems_theory`.

**merkle-tree-finds-the-difference** (A)
- Place: "Anti-entropy" in section 6
- Idea: two copies compare one hash at the top and go down only where the hashes differ, so they send only the part that is different.
- Rests on: "comparing root hashes lets Cassandra skip identical subtrees and transfer only the diverged leaf data"
- Steps: 1 two replicas, each with a tree over eight ranges. 2 one range differs. 3 compare the tops: not the same. 4 left half: same, leave it. 5 right half: not the same, go down. 6 again: one side only. 7 one leaf is left. 8 send this range only, the tops are now the same.
- Numbers: eight ranges are `example`.
- Diagram: adds to the flowchart.
- Same idea elsewhere: `wide_column_databases`, `key_value_stores`, `cs_fundamentals/probabilistic_and_streaming_structures`, `hld` key-value case study. One clip.

**counter-merge-in-any-order** (B)
- Place: "CRDTs" in section 6
- Idea: each node counts in its own box and a merge takes the larger number of each box, so the order and repeats of messages do not matter.
- Rests on: "merge is commutative (A merge B = B merge A)"
- Steps: 1 two nodes with the boxes [5,3,2]. 2 node B adds one: [5,4,2]. 3 node A adds one: [6,3,2]. 4 the messages cross. 5 each takes the larger number per box: [6,4,2]. 6 the same message comes again: nothing changes. 7 both say 12.
- Numbers: [5,3,2] and [5,4,2] from the page, the second add is `math`.
- Diagram: replaces the text block.
- Same idea elsewhere: `hld/consistency_models`, `cs_fundamentals/distributed_systems_theory`, `redis_internals` (active-active).

**vector-clock-finds-concurrent-writes** (B)
- Place: "Vector Clocks" in section 5
- Idea: each node counts its own events and takes over the counts it hears, and two events whose counts are not in order did not know of each other.
- Rests on: "neither dominates — the signature of concurrency"
- Steps: 1 three nodes at [0,0,0]. 2 A sends: [1,0,0]. 3 B takes it: [1,1,0]. 4 B sends to C: [1,2,0], C has [1,2,1]. 5 A writes alone: [2,0,0]. 6 compare [2,0,0] and [1,2,0]: one is larger here, one there. 7 neither came first.
- Numbers: from the diagram and its note.
- Diagram: adds to the sequence diagram.
- Same idea elsewhere: `cs_fundamentals/distributed_systems_theory` may own it.

### Stills

- "Why `>` and not `>=`": two rows of five circles. Row 1: write set {R1, R2}, read set {R3, R4, R5}, no common circle, 2+3 = 5. Row 2: write set {R1, R2, R3}, read set {R3, R4, R5}, R3 in both, 3+3 = 6.
- "Flexible Paxos": six nodes. Majority: 4 for the election, 4 for each write. Flexible: 5 for the election, 2 for each write, one node in both.

### Page faults

- The hierarchy diagram puts monotonic reads above read-your-writes, as if it includes it. The Q "What is the difference between read-your-writes and monotonic reads consistency?" says "Read-your-writes and monotonic reads are orthogonal". They must be side by side.
- Pitfall "Monotonic reads violated by load balancer round-robin" describes a write to replica 1 and one read from replica 2. That is a read-your-writes failure. A monotonic read failure needs two reads.
- "Safety" in section 6: "A committed entry will always be present in the logs of future leaders (log matching property)". The Raft paper calls this Leader Completeness. Log Matching is about two logs with the same index and term. See "Checked sources" 14.
- "In leaderless systems (Cassandra, DynamoDB), replicas can diverge" and the CAP Q ("AP systems accept writes on both sides ... DynamoDB"). Section 7 of the same page says that a DynamoDB partition has one Multi-Paxos leader that takes all writes. In one Region it does not accept writes on both sides. See "Checked sources" 13.

## distributed_transactions/distributed_transactions.md

Uses `lock-pause-fencing-token` (from `hld/`, the sequence diagram in "Distributed Locks" has all its facts), `idempotency-key-retry` (from `hld/`), `spanner-waits-out-the-doubt` (from `newsql_and_distributed_sql`).

### Clips

**two-phase-commit-blocks** (A)
- Place: "Two-Phase Commit (2PC)" in section 5 and "Blocking problem" in section 6
- Idea: after a "yes" vote a participant may not decide alone, so it keeps its locks until the coordinator is back.
- Rests on: "They cannot decide independently (coordinator decision is unknown)"
- Steps: 1 a coordinator and two databases. 2 "can you commit?" goes out. 3 both lock their row and say yes. 4 the coordinator writes COMMIT in its log. 5 it stops before it sends. 6 both wait, rows locked. 7 other transactions come and wait behind the locks. 8 the coordinator is back, reads its log and sends COMMIT. 9 the locks open.
- Numbers: 3 ms lock time in the normal case, 30 s to 5 min in the crash case, from the page.
- Diagram: adds to the sequence diagram, which holds the good case and two failures as notes.
- Same idea elsewhere: `hld/distributed_transactions`, `backend/distributed_transactions`, `cs_fundamentals/distributed_systems_theory`, DDIA ch 9. One clip.

**saga-undo-in-reverse** (A)
- Place: "Saga Pattern (Orchestration)" in section 5
- Idea: each step commits alone, and when a later step fails, the earlier ones are undone one by one, last one first.
- Rests on: "Rollback — compensate in reverse order"
- Steps: 1 three services with their own data. 2 payment holds $100: done. 3 stock holds 2 units: done. 4 shipping fails: the warehouse is closed. 5 go back: free the 2 units. 6 free the $100. 7 the order is failed, nothing is held. 8 a second "free $100" comes by a retry: nothing happens.
- Numbers: $100, 2 units, 40, 60 and 50 ms, 150 + 100 = 250 ms from the page.
- Diagram: adds to the sequence diagram.
- Same idea elsewhere: `hld/distributed_transactions`, `backend` saga pages, `technologies/temporal`, `spring`. One clip.

**half-done-saga-is-seen** (B)
- Place: "Sagas Are ACD — There Is No Isolation" in section 6
- Idea: another reader sees the order after step 2 and sends a mail, and then the saga takes the step back.
- Rests on: "emailed \"order confirmed\" off a state that is compensated thirty seconds later"
- Steps: 1 the saga does step 1 and step 2. 2 the mail service reads the order: looks complete. 3 "order confirmed" goes out. 4 step 3 fails. 5 steps 2 and 1 are undone. 6 the customer has a mail for an order that does not exist. 7 again with status PENDING: the mail service sees it and waits.
- Numbers: 30 seconds from the page.
- Diagram: none.

**outbox-one-commit** (A)
- Place: "Outbox Pattern" in section 5 and section 6
- Idea: the order and its message are saved in one commit, so a broker that is down makes the message late and never lost.
- Rests on: "The order row and its outbox event commit in the same local transaction"
- Steps: 1 the wrong way: save the order, then send the message. 2 the broker is down: order saved, message lost. 3 again: order row and message row in one commit. 4 the broker is down, the message row waits. 5 the broker is back, the relay sends it. 6 the relay stops before it notes "sent". 7 it starts again and sends the same message. 8 the receiver has seen this ID and does nothing.
- Numbers: none needed.
- Diagram: adds to the flowchart.
- Same idea elsewhere: `hld/message_queues`, `backend` event pages, `technologies/debezium_change_data_capture`, `polyglot_persistence_patterns`, `fintech`. One clip.

**primary-lock-decides** (B)
- Place: "Percolator" in section 6
- Idea: all rows get a lock, one row is the primary, and the moment its lock turns into a commit the whole transaction is done.
- Rests on: "a later reader that finds a secondary lock walks to the primary to learn whether the transaction committed"
- Steps: 1 three rows on three servers. 2 the client puts a lock on each, one is the primary. 3 it writes the commit on the primary row: this is the commit. 4 the client dies. 5 two rows still have locks. 6 a reader finds a lock on row 2. 7 it follows the link to the primary: committed. 8 it cleans row 2 and reads the new value.
- Numbers: three rows are `example`.
- Diagram: none.
- Same idea elsewhere: `newsql_and_distributed_sql` (TiDB).

**parallel-commit-one-round** (B)
- Place: "CockroachDB" in section 6
- Idea: the record that lists all writes goes out at the same time as the writes, so the commit is done after one round and not after two.
- Rests on: "A transaction is *implicitly committed* the moment its record is `STAGING` **and** every listed write has achieved consensus"
- Steps: 1 the plain way: send two writes, wait. 2 then send the commit record, wait again: two rounds. 3 again: writes and the STAGING record go out together. 4 all three are safe after one round. 5 that is the commit, the client gets its answer. 6 later the record turns to COMMITTED.
- Numbers: two rounds and one round from the page.
- Diagram: none.
- Same idea elsewhere: `newsql_and_distributed_sql`.

### Stills

- "Walk one example" (saga against 2PC): two time bars. Saga: 40 + 60 + 50 ms in a row, then 60 + 40 ms back, 250 ms. 2PC: 2 x 60 = 120 ms with all locks held for the whole time.

### Page faults

- "P(transaction blocked) = 1 - p^N" and the table with "600 transactions/hour hit a blocked commit". If a participant is down in phase 1, the vote is not unanimous and the coordinator aborts, as the page says in "Phase 2 (Decision)". Blocking needs a crash after the "yes" votes. The formula gives the share of aborts.
- Fencing token sequence diagram: client A writes with token 33 and is refused before client B has written with token 34. The rule on the page is "Storage layer rejects writes with token < last seen token", and at that moment the storage has seen no 34. B's write must come first in the diagram.
- Case study code: there is a handler for a failed payment, but none for failed stock. The payment that is reserved is then never released, which is the case that the page calls "customer charged, no stock reserved".

## sharding_and_partitioning/sharding_and_partitioning.md

Uses the finished `ring-one-server-leaves`, `many-points-share-the-load` (from `hld/`, for virtual nodes), `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`, for the Vitess `Reshard` steps: copy, catch up, short stop, switch).

### Clips

**one-more-shard-moves-most-keys** (A)
- Place: "Consistent Hashing and Virtual Nodes" in section 6
- Idea: with the remainder rule nearly every key gets another home when one shard is added, on the ring only the new shard's part moves.
- Rests on: "\"Consistent hashing only makes the newcomer's own slice move; mod-N reshuffles every key that does not happen to land on the same box twice.\""
- Steps: 1 twelve keys, 0 to 11, on three shards by the remainder of 3. 2 a fourth shard comes. 3 take the remainder of 4: keys 0, 1 and 2 stay. 4 the other nine move. 5 start again on the ring: the new shard takes one part. 6 three keys move, nine stay. 7 from 4 to 8 shards the remainder rule moves half.
- Numbers: 75% and 25% from the page, twelve keys are `math`.
- Diagram: replaces the bar chart (75 and 25 stay as counts).
- Same idea elsewhere: `hld/consistent_hashing`, `key_value_stores`, `redis_internals` (slots), DDIA ch 6.

**newest-ids-hit-one-shard** (A)
- Place: "Hotspot Problem and Solutions" in section 6
- Idea: with growing numbers as the key, all new rows go to the last shard, and more shards do not help.
- Rests on: "Doubling from 4 to 8 shards under the sequential key would have left the hot shard exactly as hot"
- Steps: 1 four shards, each holds a range of numbers. 2 new rows come: all go to shard 3. 3 its bar goes over the limit of 30,000. 4 add four shards: they stay empty, the last one is as hot as before. 5 start again with a hash of the key. 6 the rows go to all four. 7 all bars are near 11,000.
- Numbers: 3,000, 81,000, 30,000 and 10,000 to 12,000 from the page.
- Diagram: none for this.
- Same idea elsewhere: `hld/database_sharding`, `dynamodb_deep_dive` (hot partition), `newsql_and_distributed_sql` (range hotspot), `time_series_databases`. One clip.

**ask-all-shards-wait-for-slowest** (B)
- Place: "Cross-Shard Queries" in section 6, also the first flowchart
- Idea: a query without the shard key goes to every shard, and the answer is as slow as the slowest of them.
- Rests on: "scatter-gather now waits on the slowest of 60 workers instead of scanning one local table"
- Steps: 1 a router and four shards. 2 a query with the key: one shard, quick answer. 3 a query for age over 30: to all four. 4 three answers come back. 5 the fourth is slow, all wait. 6 it comes, the router merges and answers.
- Numbers: 4 shards from the diagram, times are `example`.
- Diagram: adds to the flowchart.
- Same idea elsewhere: `hld/database_sharding`, `elasticsearch_internals` (query then fetch), `backend/performance_engineering` (tail latency).

### Stills

- "Consistent Hashing Ring with Virtual Nodes": a true ring in place of the text block. Left: three nodes with one point each, arcs of very different length. Right: the same nodes with 16 points each, nearly equal sums. Keep "user:12345", hash 210, Node B.
- "PostgreSQL Range Partitioning": four boxes for the quarters of 2024. The query for February lights Q1 only. Below: `DROP` of the oldest box against a `DELETE` that marks each row.

### Page faults

- Hotspot flowchart: "hot user (over 10K followers): fan-out at write" and "cold user: fan-in at read" are the wrong way round. A push at write for the user with 100M followers is 100M writes. The usual rule is pull at read for the celebrity and push at write for the others, and `design_social_media_feed_storage` says so. The Q on the celebrity shard ("push celebrity posts to follower feeds at write time") has the same fault.
- Case study: "an enterprise tenant that outgrows its node gets a second node from the directory". The tables are distributed on `tenant_id`, so one tenant is one shard and cannot use two workers. Section 1 of the same page: "Every row belongs to exactly one shard based on its shard key".
- "Partition bloat" and the Q on pruning: "Planner overhead is proportional to partition count even for partitions the query will ultimately prune away". The PostgreSQL documentation says that the cost depends on the partitions that remain after pruning and that a few thousand are handled well. See "Checked sources" 15.
- "PostgreSQL Range Partitioning": "\"Partitions: orders_2024_q1\" in EXPLAIN output" is the MySQL format. PostgreSQL shows the scan of `orders_2024_q1` in the plan, as the second example on the page does.

## database_migrations_zero_downtime/database_migrations_zero_downtime.md

Uses the finished `rolling-update` for the pods in the background of "Expand-Contract".

### Clips

**rename-column-two-versions** (A)
- Place: "RENAME COLUMN" in section 4 and "Expand-Contract Migration Timeline" in section 5
- Idea: old and new code run at the same time, so both columns must live side by side until the last old pod is gone.
- Rests on: "The schema must satisfy both versions at once."
- Steps: 1 four pods read `name`. 2 rename in one step: the old pods fail at once. 3 start again: add `full_name` beside `name`. 4 a trigger copies each write to the other column. 5 a backfill fills the old rows. 6 the pods change one by one, old ones use `name`, new ones `full_name`, all work. 7 the last old pod is gone. 8 drop the trigger and `name`.
- Numbers: column names from the page. Four pods are `example`.
- Diagram: adds to the timeline and to the state diagram.
- Same idea elsewhere: `devops/deployment_strategies`, `backend/api_versioning`, `spring` Flyway page, `design_10tb_table_migration`. One clip.

**ghost-table-catch-up-swap** (A)
- Place: gh-ost flowchart in section 4
- Idea: a copy of the table is filled in chunks while the log of live writes is played into it, and at the end the two names change places.
- Rests on: "The shadow table is built from a chunked copy plus a live binlog replay so it never falls far behind"
- Steps: 1 `orders` with live writes. 2 an empty table with the new shape. 3 chunk by chunk the rows go over. 4 a write changes a row that is already copied. 5 the write comes through the log and changes the copy too. 6 load goes up: the copy stops, then goes on. 7 all rows are over, the log is empty. 8 the names change in milliseconds. 9 the new table takes the writes.
- Numbers: chunks of 2,000 rows, lag under 1 s from the page.
- Diagram: replaces the flowchart (all labels fit).
- Same idea elsewhere: `mysql_innodb_internals`, `postgresql_internals` (`REPACK CONCURRENTLY`), `sharding_and_partitioning` (Vitess `Reshard`), `move-tenant-four-steps` in `hld/`. One clip for the family, with a second variant if needed.

**waiting-alter-blocks-readers** (A)
- Place: Q "Why should every DDL migration script set lock_timeout"
- Idea: a quick `ALTER` that waits for one long read makes all later reads wait behind it.
- Rests on: "all new queries on that table, even plain reads, wait behind the waiting DDL"
- Steps: 1 a table, one long read has its lock. 2 short reads come and go. 3 an `ALTER` comes: it must wait for the long read. 4 a short read comes: it must stand behind the `ALTER`. 5 more reads, the line grows, the site is down. 6 again with a limit of 5 s: the `ALTER` gives up. 7 the line runs off. 8 it tries later, the table is free, done in milliseconds.
- Numbers: 5 s from the page.
- Diagram: none.
- Same idea elsewhere: `concurrency_control_and_locking` (lock queue), `design_10tb_table_migration` section 9, `backend` migration pages. One clip.

**index-build-while-writes-go-on** (B)
- Place: "ADD INDEX CONCURRENTLY" in section 4
- Idea: the build goes over the table twice, so the second pass picks up what was written during the first, and no write has to wait.
- Rests on: "`CONCURRENTLY` makes two full passes over the table instead of one and waits out every transaction older than each pass"
- Steps: 1 plain build: one pass, writes stand still for 20 minutes. 2 start again, concurrent: wait for old transactions. 3 first pass, writes go on. 4 some rows are not in the index. 5 second pass: they are added. 6 wait for old transactions again. 7 the index is valid, 60 minutes, no write waited.
- Numbers: 20 min and 60 min from the page.
- Diagram: none.
- Same idea elsewhere: `indexing_deep_dive`.

**check-new-rows-first-old-rows-later** (B)
- Place: Q "How do you add a foreign key or CHECK constraint to a busy table without a long blocking scan?"
- Idea: the rule holds for new rows at once, and the old rows are read later with a lock that lets writes pass.
- Rests on: "the two-step split moves the full-table scan off the blocking lock"
- Steps: 1 one step: lock the table, read all rows, writes wait. 2 start again: add the rule as `NOT VALID`, done at once. 3 a bad new row comes: refused. 4 `VALIDATE` reads the old rows from the top. 5 writes go on beside it. 6 all rows are good: the rule is valid.
- Numbers: 500M rows, more than 30 minutes from the page.
- Diagram: none.

### Stills

- "Schema Registry": a grid of three changes (add with default, add required, remove required) against two directions (new reader with old data, old reader with new data), each cell ok or fail, and beside it who deploys first.
- Case study: a number line from 0 to 2,147,483,647 with 1.8B marked at 84%, the alert at 100M remaining, and the two race bars: 89.4 days left at 45 ids per second, 3.2 hours of copy.

### Page faults

- "Avro schema evolution compatibility modes" says "Adding required fields = not forward compatible", "Removing fields = forward compatible" and "Removing required fields = NOT backward compatible". The worked example below it says the reverse in all three cases, and the example is right. See "Checked sources" 16.
- "NOT NULL Column Addition": "PostgreSQL stores the default in pg_attrdef, rewrites on first access". There is no rewrite on access. The value for old rows is in `pg_attribute.attmissingval` and is added when a row is read. The Q on the 500M-row table names `pg_attrdef` too. See "Checked sources" 17.
- "Pitfall 1": the fix "always deploy migrations before new code" is the action that caused the failure. For a column that is dropped, the code goes first and the migration last, as "DROP COLUMN" on the same page says.
- "Pitfall 2": `SELECT indexname FROM pg_indexes WHERE NOT pg_index.indisvalid` does not run, because `pg_index` is not in the `FROM` list.
- Case study: `gh-ost --dry-run` and `--status-interval` are not gh-ost flags. A run without `--execute` is the test run. See "Checked sources" 18.

## case_studies/design_10tb_table_migration/design_10tb_table_migration.md

Uses `waiting-alter-blocks-readers` and `check-new-rows-first-old-rows-later` (from `database_migrations_zero_downtime`), the finished `tcp-congestion-window` for the shape of the throttle.

### Clips

**trigger-for-new-backfill-for-old** (A)
- Place: "Intuition" and section 4.5
- Idea: a trigger keeps each new row right from now on, a slow worker fills the old rows, and when they meet the whole table is right.
- Rests on: "The two problems converge when the backfill's cursor passes the row that was newest when the trigger went live"
- Steps: 1 a long table with a column `id`. 2 add an empty column `id_bigint`: instant. 3 the trigger goes live: new rows get both values. 4 a worker starts at the top and fills batch after batch. 5 an old row is updated: the trigger fills it too. 6 the worker stops for a while and goes on from the same place. 7 it passes the first new row: no empty cell is left. 8 in one short step the names change.
- Numbers: 1.9B rows, 5,000 per batch, 2,000 rows per second, 11 days from the page.
- Diagram: adds to the architecture flowchart.
- Same idea elsewhere: `ghost-table-catch-up-swap` copies to a second table, this one fills a second column. If only one is built, build `ghost-table-catch-up-swap`.

**one-big-update-or-small-batches** (A)
- Place: "4.6 Broken -> Fixed: the Unbatched Backfill"
- Idea: one huge update keeps every old version until the end and loses all work when it is stopped, small batches free the space as they go.
- Rests on: "If it is killed at hour 6 of an estimated 10-hour run"
- Steps: 1 a table and one update for all rows. 2 each row gets a new version, no old one may go. 3 the table grows to nearly twice its size. 4 hour 6: someone stops it. 5 all work is undone. 6 start again in batches. 7 a batch commits, its old versions are cleared. 8 the next batch uses that space. 9 stop: only one batch is lost.
- Numbers: hour 6 of 10, 5,000 rows from the page.
- Diagram: none.
- Same idea elsewhere: `database_performance_tuning`, `mysql_innodb_internals` Pitfall 5 (undo log), `database_migrations_zero_downtime` Q on batches. One clip.

**backfill-slows-when-replica-lags** (B)
- Place: "4.4 Chunked Backfill With a Lag-Adaptive Cursor"
- Idea: the worker reads how late the replica is, halves its batch when it is too late and grows slowly when all is well.
- Rests on: "batch_size = max(1_000, batch_size / 2)"
- Steps: 1 two lines over time: batch size and replica lag. 2 lag is low, the batch grows by a fifth. 3 checkout traffic rises, the lag goes up. 4 it passes 5 s: the batch is cut in half. 5 the lag falls. 6 after some good batches it grows again.
- Numbers: 5.0 s, 1.0 s, 1.2, 1,000 and 20,000 from the pseudocode.
- Diagram: none.

### Stills

- "4.7 The Six Foreign Keys and the Sequence Type": a row of three boxes that new ids pass: sequence (`integer`, stops at 2,147,483,647), `orders.id` (`bigint`, ok), `order_items.order_id` (`integer`, "out of range"). Two of three still have the old limit after the cutover.
- "4.2 DDL Classification": two columns of statements, "instant" and "reads or rewrites the whole table", with the lock as colour.

### Page faults

- "4.5 Phase 3" rollback: "this transaction can be reversed by renaming the columns back — still cheap". The same transaction makes `id_int_old` nullable and drops the trigger ("new rows leave it NULL"), so each order made after the cutover has no old id. A rename back needs a fill of those rows, or a reverse trigger from the start.
- "4.6": "`replay_lag` climbs unbounded because there is no commit boundary to catch up to". A physical replica replays each log record as it comes and does not wait for the commit. The lag comes from the volume. See "Checked sources" 3.
- "4.6 Fixed": "no single transaction stays open past a few milliseconds" with 5,000-row batches at 2,000 rows per second. That is up to 2.5 seconds per batch.

## schema_design_and_normalization/schema_design_and_normalization.md

The two time axes of a salary row belong to `temporal_and_bitemporal_data`. The connection count per tenant belongs to `connection_pool_management`.

### Clips

**one-fact-one-place** (B)
- Place: "Third Normal Form" in section 3
- Idea: a fact that is copied into each row can be changed in some rows and not in others, and a fact in one row cannot.
- Rests on: "any one of them can be updated wrong"
- Steps: 1 five employees, each row has the zip and the city. 2 the city gets a new name, the update reaches three rows. 3 two rows say something else: the table does not agree with itself. 4 start again: zip and city go to their own table. 5 the five rows keep only the zip. 6 one row changes, all five are right.
- Numbers: zip 94103 from the page. Five rows are `example`.
- Diagram: none.
- Same idea elsewhere: `document_databases` (embed or reference), `design_ecommerce_catalog`.

**nested-sets-renumber-on-insert** (B)
- Place: Q "How do you design a schema for hierarchical data"
- Idea: two numbers per node make a subtree one range, but one new node moves the numbers of all nodes to its right.
- Rests on: "extremely fast reads, slow writes (must update all rgt/lft values on insert)"
- Steps: 1 a small tree. 2 walk round it and number each side as you pass. 3 all below a node lie between its two numbers: one range read. 4 a new leaf comes. 5 every number to the right of it goes up by two. 6 count the rows that changed.
- Numbers: a tree of seven nodes, `example`.
- Diagram: none.
- Same idea elsewhere: `cs_fundamentals` (Euler tour), if that page has it.

### Stills

- Q on hierarchical data: one tree of seven nodes and the rows of all four forms next to it (parent id, closure table, path, nested sets). The page has only prose for four table shapes.
- "EAV Anti-Pattern": one product three ways: rows of name and value, typed columns, one JSONB cell, and the two joins that the first way needs.
- "Soft Delete": three rows with one e-mail address (deleted, deleted, active) and which of them the partial index holds.

### Page faults

- "Pitfall 4": "Users can re-register with a deleted account's email because `UNIQUE (email)` doesn't distinguish deleted from active users". A plain `UNIQUE (email)` stops the new registration. The Q "How do you implement a soft delete pattern safely" on the same page says so.
- Q on schema changes: "`DEFAULT random()` or `DEFAULT now()` must materialise a distinct value per row and rewrites the whole table". `now()` is stable, not volatile, so this default is stored once and the table is not rewritten. See "Checked sources" 19.
- Q "schema-per-tenant vs shared schema": "shared schema + RLS for < 10,000 tenants". Pitfall 5 shows that schema-per-tenant is the one that fails at 10,000 and names the shared schema as the fix. The limit is on the wrong side.
- "Pitfall 3": "worst-case drift per transaction $0.01" from `DOUBLE PRECISION`. The step between two doubles near 10 billion is 0.0000019, so 100,000,000 additions can be off by about $100 in the worst case and not by $1,000,000. A cent per row needs a rounding fault in the code.
- Case study: the covering index has `id`, `title` and `project_id`, not the new `org_id`, so a query that reads `org_id` is not an index-only scan. The new query is not shown.

## schema_design_and_normalization/surrogate_vs_natural_keys.md

### Clips

**random-key-splits-everywhere** (A)
- Place: "Where the inserts land" in section 5 and "WAL amplification, quantified" in section 6
- Idea: keys in time order go to the last leaf page, random keys go to a different page each time, and each page costs a read and a full copy in the log.
- Rests on: "the *set of pages touched* differs by three orders"
- Steps: 1 a row of leaf pages, a small memory, a log. 2 ten keys in order: all go to the last page. 3 that page is copied to the log one time. 4 the page is full, a new last page starts. 5 the same ten rows with random keys: each goes to a different page. 6 each page must come from disk and push another out. 7 each first change copies a full page to the log. 8 a full page in the middle splits into two halves. 9 count: 2,733 pages or 824,200 pages.
- Numbers: 2,733 and 824,200 pages, 22.4 MB and 6.75 GB from the page. Ten rows from the page.
- Diagram: replaces the ASCII block.
- Same idea elsewhere: `storage_engines_internals` Pitfall 4, `mysql_innodb_internals`, `indexing_deep_dive`, finished `btree-split`. One clip, owner here.

**changed-key-rewrites-all-children** (B)
- Place: "Pitfall 1: email as the primary key"
- Idea: when the key has a meaning and the meaning changes, every child row must be written again, and copies outside the database stay wrong.
- Rests on: "The \"one-row\" change touches the entire subtree."
- Steps: 1 a user row with the e-mail as key, six child tables with copies. 2 the e-mail changes. 3 the change goes down: each child row gets a new version. 4 locks and new space grow. 5 the warehouse, the audit table and the billing system keep the old value. 6 start again with a number as key. 7 the e-mail changes: one row, nothing else moves.
- Numbers: six child tables, 400,000,000 rows, 80 GB from the page.
- Diagram: none.

**import-leaves-the-counter-behind** (B)
- Place: "SERIAL vs GENERATED ALWAYS AS IDENTITY"
- Idea: rows that bring their own ids do not move the counter, so later normal inserts get ids that are taken.
- Rests on: "leaving the sequence pointing below the highest existing value"
- Steps: 1 rows 1 to 3, the counter is at 3. 2 an import writes rows 4 to 8 with its own ids. 3 the counter is still at 3. 4 a normal insert gets 4: refused. 5 the next gets 5: refused. 6 start again with `GENERATED ALWAYS`: the import is refused at once.
- Numbers: `example`.
- Diagram: none.

**number-is-gone-after-rollback** (B)
- Place: "Sequence gaps are not a bug"
- Idea: a number is handed out outside the transaction, so a rollback leaves a hole and commits can come in another order than the numbers.
- Rests on: "A sequence allocates outside the enclosing transaction."
- Steps: 1 a counter at 40. 2 T1 takes 41, T2 takes 42. 3 T2 commits: 42 is there, 41 is not. 4 T1 rolls back: 41 never comes. 5 T3 takes 43. 6 the highest id is not the number of rows.
- Numbers: `example`.
- Diagram: none.
- Same idea elsewhere: a reader that asks for "id above the last one I saw" loses a row that commits late. `distributed_transactions` (outbox poller) can use the same clip.

### Stills

- "The UUID versions that matter" and "ULID and Snowflake": four bars with the bit fields, all from the left: UUIDv4 (122 random), UUIDv7 (48 time, 4, 12, 2, 62), ULID (48 time, 80 random), Snowflake (1, 41, 10, 12). The page gives all widths in prose only.
- "Index entry width, exactly": two bars of bytes: 8 header, 8 key, 4 pointer = 20, and 8 header, 16 key, 4 pointer = 28.

### Page faults

- Case study, "The fix": `ADD COLUMN id BIGINT GENERATED BY DEFAULT AS IDENTITY` with the comment "backfilled in 100k-row batches", and `ADD COLUMN public_id UUID NOT NULL DEFAULT uuidv7()`. Both fill all 180 million rows in one statement and rewrite the table under `ACCESS EXCLUSIVE`. `design_10tb_table_migration` section 4.2 lists both cases as a rewrite. The Q on migration to a surrogate key and Pitfall 2 have the same step. The safe way is a nullable column without a default, then batches. See "Checked sources" 19.
- Case study: `audit_events.id` reaches 2,147,483,647 at 10,000 events per second, but the width table gives `payments`, `reminders` and `audit_events` together 260,000,000 rows. One of the two numbers is wrong, or the page must say that old events are deleted.
- "Prefer v7 over v4 unconditionally" and "There is no workload where v4 beats v7 as a primary key". The tradeoff table lists right-edge insert contention for v7 and none for v4, and a range-sharded database puts all v7 inserts on one shard (see `newest-ids-hit-one-shard` in `sharding_and_partitioning`).

## case_studies/design_job_queue_on_postgres/design_job_queue_on_postgres.md

Uses `idle-transaction-blocks-vacuum` (from `postgresql_internals`) for section 4.2. `LISTEN` through a pool belongs to `connection_pool_management`.

### Clips

**skip-locked-workers** (A)
- Place: "4.5 Broken -> fixed: FOR UPDATE without SKIP LOCKED serializes every worker"
- Idea: all workers ask for the first free job, so without the clause they stand in one line behind one row, and with it each takes the next one.
- Rests on: "they are queued behind a single lock, one at a time"
- Steps: 1 a column of pending jobs and four workers. 2 all four ask for the first job. 3 one gets it, three wait at the same row. 4 it is done, the next one looks again and takes job two, two still wait. 5 count: 112.7 per second. 6 start again with `SKIP LOCKED`. 7 the first takes job one, the second steps over it and takes two, then three, then four. 8 all work at once. 9 count: 1,448.4 per second.
- Numbers: both rates and 5 ms per job from the page. Four workers for the ten of the page are `example`.
- Diagram: none.
- Same idea elsewhere: `concurrency_control_and_locking`, `sql_query_optimization`, `workers-skip-locked-rows` in `hld/`. One clip, owner here.

**lease-brings-the-job-back** (A)
- Place: "4.2 The visibility-timeout / lease pattern for crash recovery"
- Idea: a claim has an end time, so a job whose worker died goes back to the queue, and a worker that is only slow makes the job run twice.
- Rests on: "A worker that dies between step 1 and step 3 leaves the row in"
- Steps: 1 a worker writes its name and "until 10:05" on the job and commits. 2 it works with no lock held. 3 it crashes at 10:02. 4 nobody sees it. 5 the reaper comes at 10:06: the time is over, the job is free again. 6 another worker does it. 7 again, but the first worker is slow and not dead. 8 the job goes to a second worker. 9 both finish: the job ran twice, so it must be safe to repeat.
- Numbers: 5 minutes from the page. The clock times are `example`.
- Diagram: adds to the architecture flowchart.
- Same idea elsewhere: SQS visibility timeout in `hld/message_queues`, `backend/messaging_patterns`, `lock-pause-fencing-token` in `hld/`. This one can serve the queue pages.

**retries-spread-by-chance** (B)
- Place: "4.3 Exponential backoff and the dead_letter terminal state"
- Idea: jobs that failed together come back together, and a random part in the wait spreads them.
- Rests on: "does not all retry in the same instant and re-trigger the same overload"
- Steps: 1 a service goes down, many jobs fail at one moment. 2 all wait the same time. 3 all come back at once: it goes down again. 4 the waits double, the wave stays one wave. 5 start again with a random part. 6 the jobs come back one after the other. 7 the service stays up.
- Numbers: the factor 0.5 to 1.0 and the cap of 300 s from the page.
- Diagram: none.
- Same idea elsewhere: `backend/fault_tolerance_patterns` and `hld/` retry pages. They are the better owner if they have the clip.

### Stills

- "4.2" and "4.3": a state diagram with `pending`, `processing`, `done` and `dead_letter`, and on each arrow who moves the job (worker, reaper, operator) and when. The page has four states and no picture of them.

### Page faults

- "4.3": "doubles the delay each retry (1s, 2s, 4s, 8s, ...)". The code has `power(2, attempts + 1)` with `attempts` still at 0 at the first failure, so the steps are 2, 4, 8 and 16 seconds, times 0.5 to 1.0.
- "4.2": the reaper sets the job back to `pending` and does not add to `attempts`. A job that kills its worker each time never gets to `dead_letter`, which the requirements in section 1 ask for. The "done" update also has no `locked_by` check, so a worker whose lease is over can close a job that another worker has.
- "4.4": the index "must match the claim query exactly", but the query has `run_at <= now()` and the index does not. Jobs that wait for a later time stay in the index and each claim steps over them.
- "4.5": 1,448.4 per second is "within a rounding error of the theoretical 2,000/sec ceiling". It is 72% of it.
- "8. Reaper cadence": the time a crashed job waits is bounded "to a small fraction of the lease window". It waits for the rest of the lease, up to 5 minutes, and then for the reaper, up to 90 seconds.
- "4.1": `ROW SHARE` is "compatible with itself and with almost every other lock mode except `ACCESS EXCLUSIVE`". It also conflicts with `EXCLUSIVE`. See "Checked sources" 20.

## newsql_and_distributed_sql/newsql_and_distributed_sql.md

Uses `newest-ids-hit-one-shard` (from `sharding_and_partitioning`) for the hotspot section, `version-check-retry` (from `concurrency_control_and_locking`) for the optimistic family, `n-plus-one-round-trips` (from `sql_query_optimization`) for the five writes in a row, `raft-commit-at-second-answer` for the quorum, `primary-lock-decides` for write intents.

### Clips

**spanner-waits-out-the-doubt** (A)
- Place: "Google Spanner TrueTime - Commit Protocol" in section 5
- Idea: no server knows the exact time, but each knows how wrong it can be, so it waits that long before it says "done".
- Rests on: "This guarantees no future transaction can receive a timestamp"
- Steps: 1 a time line, the clock shows a band from 97 to 103, not a point. 2 server A takes the late end, 103, as the time of T1. 3 the band moves on. The early end is still before 103: wait. 4 the early end passes 103: now 103 is over on every clock. 5 A says "done". 6 server B starts T2 later, its late end is after 103. 7 so T2 has a later time than T1, and the two never spoke. 8 start again without the wait: T2 on a better clock takes 101, before T1.
- Numbers: 100.0, 97 to 103, T1 = 103, T2 = 113 from the worked example. The answer goes out just after 106.0, see the fault below.
- Diagram: adds to the sequence diagram, which has the wait as one note.
- Same idea elsewhere: `consistency_models_and_consensus`, `distributed_transactions`, `design_global_multiregion_oltp`, book pages on Spanner. One clip, owner here.

### Stills

- "Quorum": five nodes with two groups of three. They always share one node. The page has a table of overlap numbers and no picture of the reason.
- "Four architecture families": four small boxes that show who puts a write in order: range leader, one writer over shared storage, primary of each shard, check at commit.

### Page faults

- TrueTime worked example: "real time 109.1 ... earliest > 103.0 -> ACK client". The early end passes 103.0 just after real time 106.0. An answer at 109.1 is a wait of 9.1 ms, which is about three times the error of 3 ms. The page says twice.
- The sequence diagram waits first and then writes to the Paxos group. Section 6 says that Spanner "overlaps it with Paxos replication", and `design_global_multiregion_oltp` says the same. The two must be side by side in the diagram.
- CAP Q: "For Spanner, a zone outage causes that zone's data to become unavailable for writes (the Paxos majority is gone)". A regional configuration has three replicas in three zones, so two of three are left after a zone outage. See "Checked sources" 21.
- "External consistency (linearizability)" is listed as a principle of the whole family. CockroachDB gives serializable transactions and does not promise strict order by real time for unrelated keys. See "Checked sources" 22.
- Case study result: "NA latency: 150ms → 3ms". The scenario gives 150 ms for EU users and 250 ms for APAC users. NA users are next to the old primary in `us-east-1`. The APAC result is not given.

## case_studies/design_social_media_feed_storage/design_social_media_feed_storage.md

Uses `celebrity-fan-out` from `hld/fan_out_and_feeds` for push and pull. It is the main idea of this page, so put the marker at the "Intuition" and at section 5. The deleted post that comes back (section 4.4) is `missed-delete-comes-back` from `hld/failure_detection_and_membership`. The page has a sequence diagram for it, so the clip goes above it.

### Clips

**two-posts-one-key** (A)
- Place: "4.2 Cassandra Feed Schema - the BROKEN version and why it loses posts"
- Idea: a write to a key that is there replaces the row and gives no error, so two posts in one millisecond become one.
- Rests on: "Any second write to the *same* `(user_id, created_at)` pair is not an insert"
- Steps: 1 the feed of one user, rows by time. 2 post A comes at 12:00:00.123: a new row. 3 post B comes with the same time. 4 same key, so it goes into the same row. 5 A is gone, no error. 6 start again with the post id in the key. 7 A makes a row. 8 B makes a second row at the same time. 9 the feed has both.
- Numbers: the clock time is `example`.
- Diagram: none.
- Same idea elsewhere: `wide_column_databases`, `design_chat_message_store`, `time_series_databases`.

### Stills

- "4.7 Celebrity merge": 1,000 authors as a block of cells, and below it 20 groups of 50 that go out at the same time.
- "2. Scale Estimation": one bar chain of the storage: 290 TB, times 6 copies, half by compression, 870 TB, 435 nodes.

### Page faults

- "4.5" and two Qs: "scores simply decay toward zero" and "old high-scoring posts naturally fall out of contention over hours without an explicit sweep". Redis keeps the score that was last written, and the page writes it only on a like, comment or share. A post that gets no more events keeps its last high score. The page needs a job that writes the scores again, or a score that grows with the start time so that new posts win.
- "4.6 Engagement Service": each like sets the 24-hour expiry again, and the nightly job writes "whatever Redis currently holds" to PostgreSQL. After a day without likes the key is gone, the next like starts at 1, and the job replaces the real total with 1. The `posts` table in section 4.1 also has no column for the count.
- "9. Cache stampede": "many followers' concurrent feed requests share the same 60-second cache TTL" for "a popular account". The key is `feed:userId:cursor`, one per reader, and each reader has an own partition. Followers of one account do not share an entry.
- "4.7": `WHERE author_id IN (... 50 ids ...) LIMIT 10` gives 10 rows for all 50 authors together, while the slow version gave 10 for each. It needs `PER PARTITION LIMIT 10`. The filter `created_at > ?` with the page cursor also gives posts that are newer than the cursor, not the next older page. See "Checked sources" 23.
- "4.1" has `is_celebrity` as a generated column with the constant 10000. Section 5 says the limit is "configurable at runtime (a per-user flag flipped by the follower-count trigger, not a schema constant)".
- "4.2": "hundreds of silently dropped feed entries per second". With the numbers of section 2, one user gets 0.0035 writes per second, so the chance of two in one millisecond gives about 6 per second for all 500M users. Bursts can raise it, but the page must say so.
- "9. Tombstone read failures from an under-scheduled repair" says that a missed repair lets tombstones pile up. War story 5 on the same page says that compaction removes them after `gc_grace_seconds` without a repair. The second one is the default. See "Checked sources" 24.
- "11": "10 batches of 50" for 1,000 celebrities. It is 20, as in section 4.7. The quadrant text says "a celebrity's 10M followers", the rest of the page says 100M.

## case_studies/design_global_multiregion_oltp/design_global_multiregion_oltp.md

Uses `spanner-waits-out-the-doubt` (from `newsql_and_distributed_sql`), `read-your-own-write` (from `replication_and_high_availability`) for "order not found", `write-skew-doctors` (from `database_fundamentals`) for the DSQL question, `idempotency-key-retry` from `hld/`.

### Clips

**copies-far-apart-writes-slow** (A)
- Place: "The latency floor" in section 2
- Idea: a write waits for the nearest copy that makes a majority, so the place of the copies sets the time, not the engine.
- Rests on: "The same write, on the same engine, costs"
- Steps: 1 a map with one leader and copies. 2 all three copies in one region: the second answer is there after 1 to 2 ms. 3 start again, one copy in Ireland, one in Singapore: the leader sends to both. 4 Ireland answers after 69 ms: two of three, done. 5 Singapore answers after 220 ms, nobody waits for it. 6 start again with five copies: two at home, two in Ohio, one far away. 7 home and Ohio answer: three of five after 12 ms. 8 three layouts, three times.
- Numbers: 1 to 2, 12, 69 and 220 ms from the page.
- Diagram: none. The page has the layouts as text blocks.
- Same idea elsewhere: `newsql_and_distributed_sql`, `replication_and_high_availability`, `hld/` multi-region pages. One clip, owner here.

**hot-stock-row-split** (A)
- Place: "4.4 The hot-row problem, and the fix"
- Idea: all orders wait in one line for one row, so split the stock into many rows and let each order take one by chance.
- Rests on: "pick a random shard, and retry a bounded number of"
- Steps: 1 one row with the stock, many orders in one line. 2 each holds the row for 12 ms: about 80 per second. 3 split the stock into 64 rows. 4 each order picks one row by chance. 5 many go on at the same time: about 5,300 per second. 6 one order finds an empty row and tries another. 7 before "sold out", add up all rows. 8 the region is empty: take a part from another region in one transaction.
- Numbers: 12 ms, 80, 64, 5,300 from the page.
- Diagram: none.
- Same idea elsewhere: Redis hot counter in `design_social_media_feed_storage`, `design_ecommerce_catalog`, `hld/` sharded counters, `one-key-fills-one-shard` in `hld/`. One clip.

**closed-time-lets-any-copy-answer** (A)
- Place: "What `GLOBAL` actually does, mechanically" in section 4.1 and "4.3 Follower and stale reads"
- Idea: the leader promises "no more writes before this time", so any copy can answer a read for a time before it.
- Rests on: "because it knows no write can"
- Steps: 1 a leader, a far copy, a time line. 2 the leader sends: closed up to 4.2 s ago. 3 a read for "now" at the far copy: it cannot know, so it goes to the leader, 70 ms. 4 a read for "4.2 s ago": the far copy answers, 2 ms. 5 now a `GLOBAL` table: the leader closes a time that is still to come. 6 a read for "now" at any copy: answered at once. 7 a write gets a time after the closed one and must wait until that time is here. 8 reads fast everywhere, writes slow.
- Numbers: 4.2 s, 70 ms, 2 ms, about 800 ms for a write from the page.
- Diagram: none.

**uncertain-read-starts-again** (A)
- Place: "4.6 Clock uncertainty - the failure mode nobody expects"
- Idea: a value that is a little newer than the read can come from a clock that runs ahead, so the read starts again at a later time.
- Rests on: "If a read encounters a value whose timestamp falls inside that interval, it cannot"
- Steps: 1 a time line, the read is at 100. 2 a value at 40: before, take it. 3 a value at 700: after, leave it. 4 a value at 350: the clocks can be 500 apart, so nobody knows. 5 the read goes back and starts at a later time. 6 now 350 is before it: take it. 7 with 250 for 500 the unsure band is half as wide.
- Numbers: 100, 40, 700, 350, 500, 250 from the page.
- Diagram: none.
- Same idea elsewhere: `newsql_and_distributed_sql` (table of time sources), `hybrid-clock-keeps-order` in `consistency_models_and_consensus`.

**home-region-dies-nothing-is-lost** (A)
- Place: "4.7 Survival goals and what a region loss actually looks like"
- Idea: with two copies at home and three away each finished write is already in a second region, so the loss of the home region loses nothing.
- Rests on: "lose the home region -> 3 surviving voters elect a new leaseholder"
- Steps: 1 three copies, all in one region: a write is done in 2 ms. 2 the region goes dark: the rows cannot be read or written. 3 start again with 2 + 2 + 1 copies in three regions. 4 a write is done after home, home and the near partner answer. 5 the home region goes dark. 6 three copies are left, that is a majority. 7 they choose a new leader, the last write is there. 8 writes go on, now slower.
- Numbers: 2 ms, 12 to 25 ms, 70 ms, 2+2+1 from the page.
- Diagram: none.
- Same idea elsewhere: `raft-election`, `zone-loss-spare-capacity` in `hld/` (that one is about load).

### Stills

- "4.2 The residency constraint": two EU regions with 3 + 2 copies against three EU regions with 2 + 2 + 1. Take one region away in each and count what is left.
- "The table-locality map": a map of three home regions, the tables that live at home, and the two that are everywhere.

### Page faults

- "4.5": `idempotency_keys` has `key STRING PRIMARY KEY` in a `REGIONAL BY ROW` table. The comment on `users_email_idx` in section 4.1 says that such a unique value is "checked in every region on INSERT". So the first write of each order asks all regions, which breaks the claim of 12 to 25 ms. The primary key needs the region in it. See "Checked sources" 25.
- "4.5": `home_region STRING` with `REGIONAL BY ROW AS home_region`. Section 4.1 says that the column "must use the database's region enum type".
- "Storage growth": "470 B/order (order + lines + auth)". The table in section 2 gives 200 + 2.4 x 120 + 150 = 638 bytes, so the growth is about 14 TB per year with five copies, not 10. Three years of 10 TB also do not add up to the 43.5 TB on the same page.
- "7. Technologies": "Cluster ops across 6 regions". The design has seven.

## wide_column_databases/wide_column_databases.md

Uses `ring-one-server-leaves` (finished) for the token ring, `quorum-read-meets-write` from `hld/` for `W + R > RF`, `lsm-flush-and-compact` and `lsm-read-skips-files` (from `storage_engines_internals`) for the write path and the read path, `missed-delete-comes-back` from `hld/` for `gc_grace_seconds`, `newest-ids-hit-one-shard` (from `sharding_and_partitioning`) for HBase row keys, `counter-merge-in-any-order` (from `consistency_models_and_consensus`) for counter columns, `paxos-duel` from `hld/` for two conditional writes at the same time. How the bits of a Bloom filter are set belongs to `cs_fundamentals/`.

### Clips

**old-files-drop-whole** (A)
- Place: "Pitfall 2: Tombstone explosion from time-series deletions", also "Compaction Strategies"
- Idea: a delete adds a mark that each read must walk over, but when a file holds one hour of data the whole file can go when its time is over.
- Rests on: "entire SSTables expire and are dropped without tombstone scanning"
- Steps: 1 rows of one sensor in time order. 2 old rows are deleted: each delete writes one more mark. 3 a read for 10 rows walks over 10,000 marks first. 4 start again: rows go into one file per hour, each with an end time. 5 files of different hours are never merged. 6 the clock moves on, the oldest file is past its end time. 7 the file goes in one step. 8 the read finds 10 rows and no marks.
- Numbers: 10 rows, 10,000 marks, 24 hours, 1-hour files from the page.
- Diagram: adds to the state diagram of a tombstone.
- Same idea elsewhere: chunk drop in `time_series_databases`, `design_chat_message_store`, `design_social_media_feed_storage`, partition drop in `sharding_and_partitioning`. One clip.

**quorum-read-heals-old-copy** (B)
- Place: "Q: Explain the read repair mechanism and when it fires."
- Idea: a read asks two copies, sees that they differ, writes the new value to the old copy, and only then answers.
- Rests on: "makes the read wait until the stale replicas acknowledge the repair writes"
- Steps: 1 three copies, one missed the last write. 2 a read asks one copy for the data and one for a short hash. 3 the hashes differ. 4 it reads both in full, the newer time wins. 5 it writes the new value to the old copy. 6 the copy says yes. 7 now the reader gets the answer. 8 a later read cannot see the old value from these two.
- Numbers: copies 3, asked 2 from the page.
- Diagram: adds to the end of the read path flowchart.
- Same idea elsewhere: `quorum-read-meets-write` in `hld/` shows only the overlap.

### Stills

- "Lightweight Transactions": a sequence with the coordinator and three copies, four trips: prepare, read, propose, commit. Below it the two trips of `paxos_variant: v2`. The page has the steps only in words.
- "ScyllaDB": one node with threads that share memory and locks, next to one node with a part of the data for each core.
- "Anti-Patterns", large partition: one long bar of 2.0 GB, 36 bars of 55.6 MB, 1,095 bars of 1.83 MB, with the line at 100 MB. The figures are in a text block.

### Page faults

- Case study, first design: `PRIMARY KEY (device_id, ts)` with `sensor_type` as a plain column, and the comment counts "1440 readings × 4 sensor types = 5760 rows". Four sensors with the same minute have the same key, so they overwrite each other and one row is left. The table has 1,440 rows per day and three of four readings are lost. The fixed table has `sensor_type` in the key, but the page never names this fault. The chart also draws the 5,760 rows.
- The ring diagram is titled "num_tokens=16/node" and draws one range for each node. The text below says that each node has many small ranges. The diagram shows the simple ring that the vnode Q calls the old way.
- "Pitfall 3": the fix is a table with `status` in the partition key. A status has a few values, so all pending orders are in one partition. This breaks best practice 2, "Partition keys must be high-cardinality", unless a bucket is added.

## time_series_databases/time_series_databases.md

Uses `old-files-drop-whole` (from `wide_column_databases`) for chunk drop against `DELETE`, `gap-of-gaps-is-zero` (from `design_metrics_platform`) for the time stamps, `brin-skips-block-ranges` (from `indexing_deep_dive`) for the idea of a small index that skips blocks. Reading only the needed columns belongs to `analytical_databases_and_olap`.

### Clips

**xor-keeps-only-changed-bits** (A)
- Place: "XOR compression (Gorilla algorithm, Facebook 2015)"
- Idea: two readings in a row have almost the same bits, so store only the bits that changed.
- Rests on: "Store only the non-zero portion with leading/trailing zero counts"
- Steps: 1 the bits of 22.1 in a row. 2 the bits of 22.3 below. 3 compare each pair: same gives 0, different gives 1. 4 the start of the row is all 0. 5 store "how many zeros" and the part after them. 6 the next reading is again 22.3: all 0, store one bit. 7 average 1.37 bytes for each point, not 16.
- Numbers: the 32-bit rows of 22.1 and 22.3 are on the page and correct. 1.37 and 16 bytes from the page.
- Diagram: replaces the text block with the three rows, if all bits are kept.
- Same idea elsewhere: `design_metrics_platform` section 4.3, `hld/` metrics case study, `cs_fundamentals/` number representation.

**late-reading-redoes-one-hour** (B)
- Place: "Q: How do continuous aggregates in TimescaleDB differ from PostgreSQL materialized views?"
- Idea: only the hours that got new rows are added up again.
- Rests on: "only the time buckets affected by new data are recomputed, not the entire view"
- Steps: 1 a row of hours, each with its average. 2 new readings go into the last hour: that hour is marked. 3 refresh: only that hour is read and added up. 4 a late reading comes for an hour in the middle. 5 that hour is marked. 6 refresh: only that one. 7 the plain view: every hour is read again.
- Numbers: `example`.
- Diagram: none.
- Same idea elsewhere: incremental models in `data_warehouse_modeling` and `lakehouse_and_table_formats`.

**last-quote-before-the-trade** (B)
- Place: "QuestDB", `ASOF JOIN`
- Idea: walk both lists in time order one time, and give each trade the last quote before it.
- Rests on: "advance the right-hand pointer only forward"
- Steps: 1 trades above, quotes below, both by time. 2 a mark on the first trade, a mark on the first quote. 3 move the quote mark while the next quote is not later than the trade. 4 stop: this is the quote of the trade. 5 next trade: the quote mark goes on from where it is, never back. 6 two trades can have the same quote. 7 both lists read one time.
- Numbers: `example`.
- Diagram: none.
- Same idea elsewhere: `merge-join-two-marks` in `query_execution_and_join_algorithms` finds equal keys. This one finds the last one before. `fintech/` market data and `ml/` point-in-time joins can use it.

**old-points-become-averages** (B)
- Place: "Downsampling and Retention"
- Idea: as points get older, many become one, so old data takes little space and new data stays exact.
- Rests on: "keep resolution only where queries need it"
- Steps: 1 a line of points, one per minute. 2 time goes on, the line gets longer. 3 past 7 days 60 points become one per hour. 4 past 90 days 24 become one per day. 5 the newest week is still one per minute. 6 count: 13 billion points, not 94,608 billion.
- Numbers: 7 days, 90 days, the totals from the page.
- Diagram: none. The page has the counts in a text block and a state diagram for storage tiers, which is a different idea.
- Same idea elsewhere: `hld/` metrics case study.

### Stills

- "Pitfall 1": series as a product. A row of 500 hosts, then 20 endpoints for each, then 5 statuses, then one block for `user_id` that does not fit on the page. 50,000 becomes 50,000,000,000.
- "Native histograms": 12 rows for one label set against one row that holds 12 counts.
- "Which age is where" in Prometheus: head, 2-hour blocks, merged blocks, deletion at 15 days, on one time line.

### Page faults

- "Walk one example" for XOR: "75.200001 XOR 75.200002 ... 12 leading zero bits ... ~36 more leading zeros ... about 16 meaningful bits", total 29 bits. The real result has 37 leading zeros, 3 trailing zeros and 24 meaningful bits, so 37 bits are stored. I computed it with Python `struct`. The Q "share 48+ bits in XOR - stored in 16 bits or less" has the same fault.
- "Downsampling": "1B rows/day at raw resolution = 365B rows/year = petabytes". With the 100 bytes per row that the page uses above it is 36.5 TB, and with 16 bytes it is 5.8 TB.
- Case study results: "Sub-second queries on 1-minute aggregates covering all 100K machines across 90 days". That is 5,000,000 series x 1,440 minutes x 90 days = 648 billion rows. A query that reads all of them does not finish in under a second. The claim holds for one machine or for hourly rows.
- Case study title: "ClickHouse + TimescaleDB hybrid". TimescaleDB has no task in the design, and the 3-year downsampled retention from the requirements has no table.
- PromQL block: "In alertmanager: expr: ... for: 5m". Alert rules are in Prometheus rule files and Prometheus evaluates them. Alertmanager only groups and sends. See "Checked sources" 26.
- "Pitfall 2" and the sparse index Q: "highest-cardinality, most-filtered field should be first in ORDER BY", and a filter on a later column "gains none of this benefit and forces a scan of every granule". The ClickHouse guide says to put the lower-cardinality key columns first when queries filter on several, because then a filter on a later column can still skip granules. See "Checked sources" 27.
- "ClickHouse vs Row-Based": "effectively ~2-4 bytes/row" and one line later "2 columns = 6 bytes". The first one must be per column.

## case_studies/design_metrics_platform/design_metrics_platform.md

Uses `log-first-crash-replay` (from `logging_recovery_and_checkpointing`) for the head and its WAL, `xor-keeps-only-changed-bits` (from `time_series_databases`) for the values, `quorum-read-meets-write` from `hld/` for two of three ingesters, `old-files-drop-whole` for retention by block. Walking two sorted lists of ids together (4.4) belongs to `search_engines`.

### Clips

**gap-of-gaps-is-zero** (A)
- Place: "4.3 The chunk codec", timestamps
- Idea: readings come at a fixed gap, so the change of the gap is 0 and costs one bit.
- Rests on: "has delta 15 every time, so the delta-of-delta is 0 and costs"
- Steps: 1 four time stamps in full, 64 bits each. 2 take the gap between each two: 15, 15, 15. 3 take the change of the gap: 0, 0. 4 write a single bit for each 0. 5 one reading is a second late: the gap is 16, the change is 1, write 9 bits. 6 then the gap is 14, the change is -2, 9 bits more. 7 back to 15. 96% of all time stamps cost one bit.
- Numbers: 15 s, 2 + 7 bits, 96% from the page. The late reading is an `example`.
- Diagram: none.
- Same idea elsewhere: `time_series_databases`, `hld/` metrics case study.

**copies-merge-then-hours-merge** (A)
- Place: "4.5 Blocks, compaction and object storage"
- Idea: the first merge removes the copies, the second merge puts twelve short blocks into one, so the name of each series is stored once, not twelve times.
- Rests on: "because a series that lives all day appears once in a 24-hour"
- Steps: 1 three ingesters each upload the same 2 hours. 2 merge the three: one block, two thirds of the bytes are gone. 3 the same for each 2-hour slice: twelve blocks. 4 each block has a list of names, and the same names are in all twelve. 5 merge six, then two: one block for the day. 6 the data has the same size, the list of names is short now. 7 index per day: 648 GB, 216 GB, 23 GB.
- Numbers: from section 2.
- Diagram: adds to the compaction ladder.
- Same idea elsewhere: `lsm-flush-and-compact` merges versions of a row, this one merges copies and names.

**new-pods-new-series** (A)
- Place: "A rolling-deploy churn storm" in section 9
- Idea: a deploy gives each pod a new name, each name is a new series, and the old ones stay in memory until the next cut, so memory grows while the sample rate is flat.
- Rests on: "every new pod brought new `pod` and `pod_template_hash` values for about 300"
- Steps: 1 four pods, each sends one reading per 15 s to its own series. 2 a pod is replaced: a new name, a new series. The old series gets no more readings but stays in memory. 3 the next pod, and the next. 4 readings per second are the same, series are double. 5 memory passes the limit, the process stops. 6 it starts and reads its log, which has all the series again. 7 go back: drop the pod hash label. 8 the same deploy, no new series.
- Numbers: 300 series per pod, 40% in 25 minutes from the page. Four pods is an `example`.
- Diagram: none.
- Same idea elsewhere: `devops/` Prometheus cardinality, `hld/` metrics case study.

**two-scrapers-one-kept** (B)
- Place: "4.7 Replication, quorum reads and HA-pair deduplication"
- Idea: two servers send the same readings, one is chosen and the other dropped, and the other takes over when the first goes quiet.
- Rests on: "from any replica that is not"
- Steps: 1 two scrapers read the same target. 2 both send. A is the leader: kept. B: dropped. 3 the sum is right. 4 A stops. 5 for a short time nothing is kept: one gap. 6 the time limit passes, B is the leader now. 7 B's readings are kept, same series name. 8 a scraper without its labels: both are kept, the sum is double.
- Numbers: 15 s and one lost scrape from the page.
- Diagram: none.
- Same idea elsewhere: `raft-election` for the leader idea. Not the same.

### Stills

- "The handover": one time line of age. Ingesters hold 0 to 13 hours, store-gateways hold everything that they have found, and the two bars must overlap. The page has it only as a table and a war story.
- "4.6": one block file with the small index-header on local disk and arrows to the byte ranges that are read: two for the lists, then the chunks.

### Page faults

- "4.3": the comment under the code gives 886, 528 and 3,274 bytes, "so the printed output is reproducible". I ran the block as it is on the page. It prints 846 B (1.76), 504 B (1.05) and 3,307 B (6.89). The text, the chart and a Q use the old numbers 1.85, 1.10 and 6.82.
- "4.2 Replay time" and a Q: a churn incident that triples the series "takes three times as long". The page's own model gives 3.3 s for the series and 96 s for the samples. The war story says that the sample rate did not change, so the replay goes from about 100 s to about 106 s. The part that grows by three is the memory.
- "The handover gap": blocks stay on ingesters for 6 hours and queriers ask them for the last 12 hours. That leaves a hole from 6 to 12 hours ago, for all queries. The page says a gap "at roughly 12 to 14 hours ago, only on some queries" and "a 2-hour band". The numbers do not fit each other.

## dynamodb_deep_dive/dynamodb_deep_dive.md

Uses `one-key-fills-one-shard` from `hld/database_sharding` for section 5.3 (one key at 1,000 writes per second while the table is idle), `hot-stock-row-split` (from `design_global_multiregion_oltp`) for write sharding, `newest-ids-hit-one-shard` (from `sharding_and_partitioning`) for the key that is a date, `two-primaries-same-row` (from `replication_and_high_availability`) for two Regions that add 1 at the same time, `lease-stops-two-primaries` (same page) for the leader of a partition, `version-check-retry` (from `concurrency_control_and_locking`) for conditional writes. The bucket of saved tokens (6.3, 4.1) belongs to `hld/` rate limiting.

### Clips

**slow-index-stops-the-table** (A)
- Place: "Pitfall 2: the under-provisioned GSI"
- Idea: each write to the table must also go to the index, so a small index makes writes to a big table fail.
- Rests on: "writes throttle, because DynamoDB throttles table writes when an index cannot"
- Steps: 1 a table that takes 5,000 writes per second, an index that takes 500. 2 a few writes per second: each goes to the table and then to the index. 3 a bulk update sends 3,000 per second. 4 the index takes 500, the rest wait in front of it. 5 the wait is full. 6 new writes to the table are refused, while the table is half idle. 7 give the index the same rate: all writes pass.
- Numbers: 5,000, 500 and 3,000 from the page.
- Diagram: none.
- Same idea elsewhere: `key_value_stores` pitfall 6, `design_dynamodb_single_table_order_service`. One clip.

**query-sees-half-a-transaction** (B)
- Place: "6.6 Transactions"
- Idea: a transaction is all or nothing, but a query that runs at the same time can see some of its writes and not the others.
- Rests on: "can return some of its writes and not others"
- Steps: 1 three items, all old. 2 a transaction changes all three. 3 two are new, the third is on its way. 4 a `Query` reads now: new, new, old. 5 the third is new. 6 again, with `TransactGetItems`: it gets all old or all new. 7 the stream also gets the three at different times.
- Numbers: `example`.
- Diagram: none.
- Same idea elsewhere: `half-done-saga-is-seen` in `distributed_transactions`.

**log-copy-first-tree-later** (B)
- Place: "4.2 The partition and its replication group"
- Idea: when a copy is lost, a new member that holds only the last log entries makes writes safe again in seconds, and the full copy follows.
- Rests on: "seconds rather than waiting minutes to copy a B-tree"
- Steps: 1 three copies, each has a log and a tree. 2 a write is done when two logs have it. 3 one copy is lost. 4 one more loss would stop writes. 5 a new member joins with only the log: seconds. 6 writes have three logs again. 7 a full copy of the tree is built behind it: minutes.
- Numbers: 3 copies, seconds and minutes from the page.
- Diagram: none.
- Same idea elsewhere: `aurora-four-of-six` in `storage_engines_internals` is about loss of a zone. Not the same.

### Stills

- "6.1 Capacity arithmetic": 100 items of 500 bytes. `BatchGetItem` rounds each up to 4 KB: 100 units. `Query` puts them in one row and rounds once: 13 units.
- "Pitfall 3": one long bar of 1,000 items that are read and paid, 5 of them marked as returned, next to a sparse index with only the 5.

### Page faults

- "4.6": the MRSC column lists "No TTL, no LSIs, table must be empty when converted". It does not say that MRSC has no transactions. `key_value_stores` and `design_dynamodb_single_table_order_service` both say so, and the second one rejects MRSC for this reason. A reader of this page would choose wrong. See "Checked sources" 28.
- Case study: the index has 1,500 WCU and the normal peak is "2,400 order writes/s", each with one index write. So the table must have throttled at each normal peak before the sale. The story says that the trouble began with the flash sale.

## case_studies/design_dynamodb_single_table_order_service/design_dynamodb_single_table_order_service.md

Uses `idempotency-key-retry` from `hld/api_design` for the second tap on "Buy", `hot-stock-row-split` (from `design_global_multiregion_oltp`) for the 16 stock buckets, `slow-index-stops-the-table` (from `dynamodb_deep_dive`) for the mega-seller, `lost-update-last-item` (from `database_fundamentals`) for the broken code, `read-your-own-write` (from `replication_and_high_availability`) for the order list that reads a lagging index, `version-check-retry` for a cancel and a payment at the same time.

### Clips

**order-moves-between-short-lists** (B)
- Place: "4.3 Status transitions: a state machine enforced by conditions"
- Idea: an index can hold only the orders that wait for something, because an order joins it when it gets the key and leaves it when the key is removed.
- Rests on: "an order is in GSI3 only while unpaid and in GSI2"
- Steps: 1 a big table with all orders, two short lists beside it. 2 a new order: a row in the table and a line in "not paid". 3 it is paid: it leaves "not paid" and joins "to ship". 4 it ships: it leaves "to ship". The row stays in the table. 5 a second order is not paid. 6 after 30 minutes the sweep reads only the short list and finds it. 7 it is cancelled and the stock goes back.
- Numbers: 30 minutes from the page.
- Diagram: adds to the flowchart.
- Same idea elsewhere: sparse index in `dynamodb_deep_dive`, partial index in `indexing_deep_dive` and `design_job_queue_on_postgres`.

### Stills

- "4.1": one frame that holds the five kinds of item of one order (key record, header, lines, summary, stock). All get in, or none.
- "The item collections": the order collection and the customer collection side by side, with a line from the summary to its order.

### Page faults

- "Writes" in section 2: "per order lifetime = 5 transitions x 6 + 2 = 32 WRU". The states are `PLACED -> PAID -> PACKED -> SHIPPED -> DELIVERED`, which is four transitions, also in the `ALLOWED` table. The result is 26 per order, 15,268 per second on average and not 17,350, and the cost per order is 44 and not 50.
- "4.1 / 4.3": requirement and AP8 say that a second order with the same payment id is refused, and storage counts a 0.2 KB payment item. No code on the page writes `PAYMENT#...`, and the count of 3 items per transition does not have it.
- "4.1": the code tries 3 of the 16 buckets and then raises "out of stock". The other 13 can still have stock until the next rebalance. `design_global_multiregion_oltp` adds up all parts before it says no.

## key_value_stores/key_value_stores.md

Uses `one-more-shard-moves-most-keys` (from `sharding_and_partitioning`) for `hash mod N`, `lock-pause-fencing-token` from `hld/coordination_and_contention` for Redlock, `one-key-fills-one-shard` from `hld/` for the hot key, `slow-index-stops-the-table` (from `dynamodb_deep_dive`) for pitfall 6, `version-check-retry` for `WATCH`, `n-plus-one-round-trips` (from `sql_query_optimization`) for pipelining. HyperLogLog belongs to `cs_fundamentals/probabilistic_and_streaming_structures`. The copy of a page at `fork` belongs to `redis_internals`.

### Clips

**fixed-slots-change-owner** (A)
- Place: "Redis Cluster (horizontal scale + HA)"
- Idea: keys belong to slots and slots belong to nodes, so a new node takes some slots and all other keys stay where they are.
- Rests on: "node membership changes reassign *slots*, so a resharding moves a"
- Steps: 1 a key goes through a hash to a slot number, 7890. 2 a table says which node has this slot: node 2. 3 three nodes, each with about 5,461 slots. 4 a fourth node joins, empty. 5 each old node gives it 1,365 slots, with the keys in them. 6 25% of the keys moved. 7 the slot number of each key is the same as before. 8 with `hash mod N` 75% would have moved.
- Numbers: from the page. Correct.
- Diagram: adds to the flowchart of slots.
- Same idea elsewhere: `redis_internals`, `ring-one-server-leaves` (finished) shows a ring. This one shows a table of slots.

**skip-list-express-lane** (A)
- Place: "Skiplist internal structure (Sorted Set)" in section 5
- Idea: go along the top lane as far as you can, drop one lane, go on, so most entries are never looked at.
- Rests on: "range scans descend from the top level instead of walking every element"
- Steps: 1 seven scores in order in the lowest lane. 2 a few of them are also in the lane above, two in the top lane. 3 find 60: start at the top, 50 is not too far, go. 4 the next is 90, too far: drop a lane. 5 80 is too far: drop. 6 60 is the next one. 7 three stops, not five. 8 for a range, walk on in the lowest lane.
- Numbers: the scores from the diagram on the page.
- Diagram: replaces the text diagram if all three levels stay.
- Same idea elsewhere: `redis_internals`, memtables in `storage_engines_internals`, `java/` ConcurrentSkipListMap, `big-hops-then-small-hops` (from `vector_databases`, the same express lanes with near points in place of sorted keys).

**expired-keys-wait-for-the-sweep** (B)
- Place: "Key Expiration Is Not Eviction"
- Idea: a key is not removed when its time is over. It goes when somebody asks for it or when the sweep picks it by chance.
- Rests on: "A key with a TTL is not freed the moment the TTL passes"
- Steps: 1 keys with clocks. 2 some clocks run out: the keys are still there and still use memory. 3 a client asks for one: it is removed, answer "not found". 4 the sweep takes 20 by chance. 1 is over: remove it, stop. 5 a bulk load gave a million keys the same time. 6 all run out at once: the sweep finds many, so it goes again and again. 7 it stops at 25 ms of each 100 ms, clients wait. 8 with a small random part in each time they run out one after the other.
- Numbers: 20, 10%, 25 ms from the page.
- Diagram: none.
- Same idea elsewhere: `redis_internals`, `early-refresh-by-chance` in `hld/caching` (random times for another reason).

### Stills

- "MULTI/EXEC": two time lines. In `MULTI` the read runs only at `EXEC`, after the new value was already worked out. In Lua the read comes first.
- "Sorted Set": one member, two ways in: by score through the skip list, by name through the hash table, both to one shared string.

### Page faults

- "Pitfall 1": the pause of 3 seconds at a 20 GB dataset is blamed on 5 MB objects, and the fix is to split them. The Q on `fork` says that the pause comes from the copy of the page table and is about 10 ms per GB, so 20 GB is about 200 ms on normal hardware. The object size does not change the page table. 3 seconds needs an old Xen host or huge memory.
- "Persistence Modes": the copy of touched pages is called "the mechanism behind Pitfall 1's multi-second fork pause". Those copies come after the fork. The pause is the page table copy.
- "14. Case Study": "a `skiplist`-encoded ZSet stores every member **twice**". The table below says that the string has "one allocation shared with the dict", and the 100 bytes count it one time.
- "14. Case Study", players around a rank: `ZRANGE (rank-10) (rank+10) REV`. For rank 0 to 9 the start is negative, and Redis counts a negative index from the end, so the answer is empty for the ten best players. The start must be `max(0, rank-10)`.
- "Regional leaderboards": `EXPIRE leaderboard:daily:20240715 86400  # Expires at end of day`. It ends 24 hours after the call, and each new call moves it. The page warns of this very mistake in the Lua limiter. `EXPIREAT` with midnight is needed.
- "Single-table design" uses `GSI1PK = STATUS#OPEN`. Pitfall 6 on the same page calls this key a trap and asks for `STATUS#OPEN#0..9`.
- "Redis Sentinel": "once a majority (quorum) agrees the primary is down, they promote". The quorum is a configured number that only marks the primary as down. The failover needs the votes of a majority of the Sentinels. See "Checked sources" 29.
- "HyperLogLog": "estimate lands within 1e9 x 0.008125". This is one standard error, so about one in three estimates is further away.


## redis_internals/redis_internals.md

Uses `event-loop-freeze` (finished clip) for one slow command, `fixed-slots-change-owner`, `skip-list-express-lane` and `expired-keys-wait-for-the-sweep` (from `key_value_stores`), `lock-pause-fencing-token` (from `hld/`), and `n-plus-one-round-trips` (from `sql_query_optimization`) for the round trip ladder.

### Clips

**rehash-one-bucket-per-command** (A)
- Place: "dict - the hash table, and incremental rehashing".
- Idea: Redis grows its table while it serves commands: each command moves one bucket, so no client waits for the whole move.
- Rests on: "Each dictionary operation moves one bucket forward" and "Writes go only into `ht[1]`, so `ht[0]` only shrinks"
- Steps: 1 table 0 has 4 buckets and they are full. 2 table 1 comes, twice the size, empty. 3 a GET comes: answer it, then move bucket 0. 4 a SET comes: the new key goes into table 1, bucket 1 moves. 5 a GET for a key that is still in bucket 3: look in table 0, found. 6 a GET for a moved key: look in table 0, then in table 1. 7 the last bucket moves. 8 table 0 is freed.
- Numbers: 2x size from the page. 4 and 8 buckets are an example.
- Diagram: adds to the flowchart. The flowchart keeps the serverCron path and the memory peak.

**copy-page-only-on-write** (A)
- Place: "fork, copy-on-write, and the numbers that predict the stall".
- Idea: after a fork, parent and child share all pages. A page is copied only when the parent writes to it.
- Rests on: "The child shares every page; nothing is copied" and "Every page the parent writes during the child's lifetime gets"
- Steps: 1 the parent has 6 pages and a page table. 2 fork: the page table is copied, all commands wait. 3 two page tables point at the same 6 pages. 4 the child writes page 1 to the file. 5 a client changes page 4: the kernel copies page 4 first. 6 the parent has the new page 4, the child still sees the old one. 7 more writes, more copies, the memory bar goes up. 8 the child ends, the old copies are freed.
- Numbers: 4 KB pages, and 48 MB of page table for 24 GB, from the page. 6 pages are an example.
- Diagram: none on the page. This clip is new. `key_value_stores` and `in_memory_databases` can show the same clip.
- Same idea elsewhere: `cs_fundamentals/` can have a clip for `fork` in general. Keep one of the two.

**replica-asks-for-the-missing-part** (A)
- Place: "A full resync, and where it goes wrong" and "Sizing the backlog".
- Idea: the primary keeps the last written bytes in a ring. A replica that comes back in time gets only what it missed. One that comes back late needs a full copy.
- Rests on: "If the replid matches and the offset is still inside the primary's **replication backlog**" and "Any blip longer than 50 ms is a full resync"
- Steps: 1 the primary writes into a ring, the replica follows. 2 the link breaks at offset 100. 3 the primary writes on, the ring fills. 4 the replica comes back: 100 is still in the ring, it gets 101 to 120. 5 the link breaks again, for longer. 6 the ring goes round and writes over the old bytes. 7 the replica asks from 120: not in the ring. 8 the primary forks and sends everything. 9 a larger ring keeps 120: only the missing part goes out.
- Numbers: 1 MB, 20 MB/s, and 50 ms from the page. The offsets are an example.
- Diagram: adds to the sequence diagram, which shows the two answers but not the ring.

**slot-moves-while-clients-ask** (A)
- Place: "The key-by-key migration, command by command" and the `ASK` table.
- Idea: while a slot moves, some of its keys are on the old node and some on the new one. `ASK` sends one command over. `MOVED` changes the map.
- Rests on: "Do **not** update the map. Send `ASKING`, then the command, to that node only" and "This *one key* has already moved; the slot has not"
- Steps: 1 slot 7890 is on node A with 4 keys, the client map says A. 2 B gets IMPORTING, A gets MIGRATING. 3 keys 1 and 2 move to B. 4 the client asks A for key 3: A answers. 5 the client asks A for key 1: A says ASK B. 6 the client sends ASKING and the command to B: answer. The map stays A. 7 keys 3 and 4 move. 8 the slot belongs to B. 9 the client asks A: MOVED, the map changes to B.
- Numbers: slot 7890 from the page. 4 keys are an example.
- Diagram: none on the page for this part. Keep the table of replies and the shell block.

**one-long-entry-moves-all** (B)
- Place: "listpack - and the ziplist bug it exists to fix".
- Idea: in the old layout each entry stored the length of the entry before it, so one longer entry could make all later entries longer too.
- Rests on: "Changing one element can never force a neighbour to change size" and "1 byte when the previous entry was under 254 bytes and 5 bytes otherwise"
- Steps: 1 five entries of 252 bytes, each with a 1 byte note of the length before it. 2 entry 1 grows to 254. 3 the note in entry 2 needs 5 bytes: entry 2 is now 256. 4 the note in entry 3 must grow too, and so on to the end. 5 new layout: each entry notes only its own length. 6 entry 1 grows, the others only move.
- Numbers: 254, 1, and 5 bytes from the page. 252 plus 4 is math.
- Diagram: can replace the text block of the cascade if each line stays in a caption.

### Stills
- "Approximated LFU": a bar of 24 bits, 16 bits for the time of the last decay in minutes, 8 bits for the counter (0 to 255, starts at 5). Below it the same 24 bits as the LRU clock in seconds.
- "Approximated LRU": the pool of 16 entries in order of idle time, 5 sampled keys going in, the idlest one going out, the rest staying for the next round.
- "Memory accounting": nested bars for `allocator_allocated`, `allocator_active`, `allocator_resident`, and `used_memory_rss`, with the two ratios marked between the bars they compare.
- "Capacity arithmetic, after": one 64 GB bar with data, backlog, copy room, and the `maxmemory` line. Do this only after the fault below is fixed.
- "`MULTI`/`EXEC` has no rollback": two small lanes. An error in the queue stops all commands, an error at run time leaves the other commands done.

### Page faults
- "Incident 1", cause: the lock has `EX 30` and is set at 14:22:31. Worker B takes it at 14:23:12, which is 41 seconds later. The lock is over at 14:23:01 with or without a failover, so the failover is not needed to explain the second charge. The same holds for Pitfall 5 ("40 seconds apart").
- "Incident 1", fix: the fence does not stop this second charge. Worker B asks the sequence after worker A, so B has the higher number, the ledger accepts it, and the gateway key `{order_id}:{fence}` is a different key. The order is charged twice. "0, and now structurally impossible" is wrong. The gateway key must depend on the order only, or the ledger must refuse an order that is already charged.
- "Capacity arithmetic, after": the data costs 56 GB, but `maxmemory` is 52 GB with `allkeys-lru`. So Redis removes keys, and idempotency keys and locks are among them. `replica-2` has 44 GB for the same data.
- "Capacity arithmetic, after": copy room is "write rate 9 MB/s x 45 s". Section 6.7 counts touched pages of 4 KB, not written bytes. A write of 100 bytes copies a page of 4,096 bytes, so 0.4 GB can be 40 times too small.
- "Outcome, ninety days on": fork time goes from 11.2 s to 1.9 s "THP off, same hardware". Section 6.7 says the fork cost is the page table, and large pages make the page table smaller. THP off lowers the later copy cost, not the fork time.
- "Outcome, ninety days on": "up to 60 s of writes" before the change. The shipped `save` rules give up to an hour, as the same page says in 6.5 and 8.1.
- "Incident 2": the `save 60 10000` rule "ran several times a night". At 180,000 operations per second with 30% writes, 10,000 changes take less than one second, so the rule fires each minute, all day.
- "Why one slow command is an outage": 50,000 operations per second at 0.02 ms each use all of the time of the one thread, so the queue never gets shorter and p99 cannot be 0.3 ms. The worst wait is also counted two times: a command that comes at the start waits 100 ms, one that comes at the end waits for 5,000 commands, which is 100 ms, not 200. Pitfall 3 has the same sum (140 ms gives 280 ms).
- "Copy-on-write growth", THP on: 2.2 TB cannot happen. Each page is copied at most once, so the limit is one more copy of the 40 GB.
- "How do you size a Redis instance": 1.2 GB for 200 MB of data is a factor of 6. The page says this is where the 1.4 comes from.
- "The 16,384-slot map": the figure draws node D as one block from 12288 to 16383. The note below it says D owns three separate ranges.
- "The RTT ladder": 0.05 ms per GET is 20,000 GETs per second on one thread. The page counts with 180,000 per second in the case study and 0.02 ms in 6.2.

## in_memory_databases/in_memory_databases.md

Uses `expired-keys-wait-for-the-sweep` and `skip-list-express-lane` (from `key_value_stores`), `copy-page-only-on-write` (from `redis_internals`), `ask-all-shards-wait-for-slowest` (from `sharding_and_partitioning`) for the Memcached multi-get, `retries-spread-by-chance` (from `design_job_queue_on_postgres`) for random expiry times, and `cache-gone-small-database` (from `hld/`) for a cold start.

### Clips

**one-thread-per-partition** (A)
- Place: "Volt Active Data Partitioned Execution Model" and the pitfall on the global counter.
- Idea: one worker per partition needs no locks, as long as a job stays in one partition. A job for two partitions stops both.
- Rests on: "Multi-partition transactions block all partitions involved" and "Every transaction becomes multi-partition because the counter is on partition 0"
- Steps: 1 three partitions, each with one worker and a queue. 2 jobs for one partition run one after the other, no locks. 3 a job for partitions 1 and 2 comes: both workers stop. 4 the job runs, then both go on. 5 now each job also adds to a counter on partition 0. 6 each job stops partition 0, all queues grow. 7 fix: each partition has its own counter. 8 a reader adds the three counters.
- Numbers: 100 to 300 microseconds for one partition, and 1 to 5 ms for more than one, from the page.
- Diagram: adds to the flowchart of the partitions.
- Same idea elsewhere: `hot-stock-row-split` cuts one row into parts. This clip is about workers that wait for each other.

### Stills
- "Stated plainly": one bar for a 16 GB machine, with `maxmemory`, the room for copied pages, and the rest, for the four rows of the table (4, 8, 12, and 15 GB).

### Page faults
- "Redis OOM crash with noeviction": `maxmemory` is 8 GB, but "At 7.5GB, memory crosses the limit". 7.5 is below 8. The 80% paragraph repeats it.
- "Fork pause on RDB snapshot": about 1 ms per GB, so 20 ms for 20 GB. `redis_internals` and `key_value_stores` give 9 to 13 ms per GB on good hardware, so about 200 ms.
- "Redis Sorted Set": "stores every member twice". `redis_internals` 4.7 says the member string is stored once and both structures point to it.
- Case study: "1M reads/second - well within Redis Cluster capacity (~500K ops/node x 3 data nodes)". The global sorted set is one key, so it is on one node. The other two nodes cannot serve it.
- Case study: `ZINTERSTORE` with the global sorted set and a friend set fails in Cluster mode when the two keys are in different slots. The page does not say that they need the same hash tag.
- "Prefer structured TTLs over manual deletion": "Explicit deletes create tombstones in AOF". An expired key also adds a `DEL` to the AOF, as `key_value_stores` says. So this is not a reason for a TTL.
- Table "Snapshot restore": "Fast (memory-mapped read)". Redis reads the RDB file from start to end and builds each structure again. See "Checked sources" 30.

## search_engines/search_engines.md

Uses `online-table-copy-swap` (from `hld/`) or `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`) for the alias swap: copy, catch up, switch the name.

### Clips

**two-id-lists-one-walk** (A)
- Place: "Inverted Index", after "Why doc_ids are delta-encoded".
- Idea: a query for two words walks two sorted lists once, side by side, and keeps the ids that are in both.
- Rests on: "Every posting for a term, sorted by doc_id so lists can be merged in one pass" and "the intersection that resolves a two-term AND stops being a single linear merge"
- Steps: 1 two words, each with a sorted list of ids. 2 a mark on the first id of each list. 3 the ids differ: move the mark with the smaller id. 4 again. 5 the ids are the same: keep it, move both marks. 6 one list ends: stop. 7 the kept ids are the answer, and each list was read once.
- Numbers: 17, 21, 22, 242 from the page for the first list. The second list is an example.
- Diagram: none on the page. The page has a text figure of the index only.
- Same idea elsewhere: `merge-join-two-marks` (from `query_execution_and_join_algorithms`) has the same walk on table rows, and `two-pointers` (finished) has two marks on one list.

**searchable-after-refresh** (A)
- Place: "NEAR-REAL-TIME (NRT) INDEXING" and pitfall 5.
- Idea: a new document is safe at once but not in the search results. It becomes visible at the next refresh and gets its final place on disk later.
- Rests on: "The document existed in the translog but hadn't been refreshed into a searchable segment yet" and "Each acknowledged write is already durable, because the translog is fsynced per request by default"
- Steps: 1 a document comes: into the buffer and into the log. 2 the client gets OK. 3 a search looks at the segments: not found. 4 one second later: refresh, the buffer becomes a segment. 5 the same search: found. 6 the machine stops before the flush: the segment in memory is gone. 7 after the start the log is read again: the document is back. 8 flush: segments to disk, the log is cut.
- Numbers: 1 second from the page.
- Diagram: adds to the flowchart. `elasticsearch_internals` can show the same clip beside its state diagram.
- Same idea elsewhere: `log-first-crash-replay` (from `logging_recovery_and_checkpointing`) for the replay part.

**every-shard-sends-its-top** (A)
- Place: "The Deep Pagination Problem".
- Idea: no shard knows which of its rows are on page 1,000, so each one sends all rows up to that page. A cursor removes the need.
- Rests on: "To return rows 9,900-10,000 the coordinator must first collect the top" and "every shard returns exactly `size` rows"
- Steps: 1 three shards, each with its own sorted list. 2 page 1: each sends 2 rows, 6 come in, 2 go out. 3 page 4: each sends 8 rows, 24 come in, 2 go out. 4 the bar of rows in memory goes up with each page. 5 now with a cursor: "start after 29.99". 6 each shard jumps there and sends 2 rows. 7 the bar stays at 6 for each page.
- Numbers: 50,000 for page 100 and 500,000 for page 1,000 from the page. The small rows are an example.
- Diagram: adds to the bar chart, which has only the two totals.
- Same idea elsewhere: `offset-counts-keyset-seeks` (from `sql_query_optimization`) is the same on one table. Here the point is that the cost is multiplied by the shards.

### Stills
- "BM25 Scoring Algorithm": a curve of the TF factor for 1 to 100 occurrences, with the line at 2.2 that it never reaches. The values are in the table (1.0, 1.375, 1.571, 1.774, 1.964, 2.076, 2.174).
- "What is the difference between a nested object and a flattened object": left, two objects (Alice, NYC) and (Bob, LA). Right, two separate lists (Alice, Bob) and (NYC, LA), with the wrong match Alice plus LA marked.

### Page faults
- "Walk one example" of BM25: "worth almost four times as much as the eightieth through hundredth combined". The numbers compared (1.12 and 0.29) are for the second mention and for mentions 21 to 100. For 80 to 100 the gain is 0.02.
- "Zero-Downtime Index Mapping Changes": the four steps copy with `_reindex` and swap the alias. Writes that come during the copy go to the old index and are lost. The interview answer on the same page has the missing step (write to both).
- "ILM configuration": the cold phase only sets `number_of_replicas: 0`. The snapshot mount comes in the frozen phase at 60 days. So from day 30 to day 60 there is one copy and no snapshot, against the text "the snapshot in object storage is the redundancy".
- Case study: "old product listings > 12 months moved to warm tier (force merged, no replicas)". ILM moves whole indexes, and this design has one `products` index that CDC changes all the time. The same page says never to force merge an index that still gets writes.
- Case study: the synonyms are in the index analyzer. `elasticsearch_internals` pitfall 9 calls this a mistake, because each change needs a full reindex.
- "Do not use as a primary database when": "Elasticsearch provides best-effort durability", but the NRT section says each acknowledged write is durable by default.
- "term and match queries": "using `match` on a keyword field (lowercase conversion may miss exact case)". A keyword field has no lowercase step at search time either. See "Checked sources" 35.
- "flattened": "supports `term` and `range` queries, but not aggregations per subfield". See "Checked sources" 32.

## elasticsearch_internals/elasticsearch_internals.md

Uses `searchable-after-refresh`, `two-id-lists-one-walk`, and `every-shard-sends-its-top` (from `search_engines`), `ask-all-shards-wait-for-slowest` (from `sharding_and_partitioning`) for the query phase, `idle-transaction-blocks-vacuum` (from `postgresql_internals`) for a forgotten point in time that holds old segments, and `replica-asks-for-the-missing-part` (from `redis_internals`) for a replica that gets only the operations it missed.

### Clips

**too-large-to-merge-again** (A)
- Place: "Merging - TieredMergePolicy, and why force merge is a trap" and "Deletes and updates".
- Idea: a delete only marks a document. A merge removes it. A segment above 5 GB is never merged again, so its marked documents stay for good.
- Rests on: "A segment at or above this size is never selected for a normal merge again" and "It clears one bit in the segment's `.liv` bitset"
- Steps: 1 four small segments with live documents. 2 two deletes: the documents get a mark, the disk bar does not go down. 3 a merge writes one new segment without the marked ones: the disk bar goes down. 4 now force merge: all becomes one segment of 42 GB. 5 more deletes: marks in the large segment. 6 the merge looks for segments below 5 GB: the large one is skipped. 7 new small segments come and merge, the marks in the large one stay. 8 29% of the documents are dead and still on disk.
- Numbers: 5 GB, 42 GB, and 29% from the page.
- Diagram: none on the page for this. The state diagram has only the path of one segment.
- Same idea elsewhere: `lsm-flush-and-compact` (from `storage_engines_internals`) has the merge, not the trap.

**top-lists-lose-a-word** (A)
- Place: "Aggregations - how a terms agg is computed, and why it can be wrong".
- Idea: each shard sends only its own top words. A word that is just below the cut on each shard is missing in the total, also when it is third overall.
- Rests on: "the merge cannot recover information the shards did not send" and "is invisible to the coordinator"
- Steps: 1 three shards, each with its counts. 2 each shard sorts and sends its top 3. 3 the coordinator adds them up. 4 the answer: a, b, c. 5 now look at word d: it is fourth on each shard, so nobody sent it. 6 its real total is higher than c. 7 each shard sends its top 4: d is in the answer. 8 the error value on the answer goes to 0.
- Numbers: `size * 1.5 + 10` and 25 for size 10 from the page. The counts are an example.
- Diagram: adds to the flowchart, which says "invisible forever" but shows no counts.

**rare-word-leads-the-jump** (B)
- Place: "Postings, delta encoding, and two levels of inlined skip data".
- Idea: the short list leads. For each of its ids the long list jumps to the right block by its headers and opens only that block.
- Rests on: "drives the leapfrog from the *rare* side, and" and "O(1) pointer hops + ONE 256-doc block decode"
- Steps: 1 a long list in blocks with a header (first and last id), a short list of 3 ids. 2 the first rare id: 5300. 3 look at the headers only: jump over three blocks. 4 open block 3, find or do not find. 5 the next rare id: jump on. 6 the last one. 7 three blocks opened, all others never read.
- Numbers: 256 per block, 5300, and the block limits from the page.
- Diagram: adds to the text figure, which shows one jump.

**checkpoint-waits-at-the-gap** (B)
- Place: "Replication - sequence numbers, primary terms, and the checkpoint machinery".
- Idea: each copy knows up to which number it has everything. The lowest of these is the point up to which all copies agree.
- Rests on: "It stalls at the first gap" and "Everything at or below it exists on every in-sync copy"
- Steps: 1 the primary gives numbers 5, 6, 7 to three writes. 2 copy 1 gets 5, 6, 7: its mark is 7. 3 copy 2 gets 5 and 7: its mark stays at 5. 4 the common mark is 5. 5 number 6 comes: copy 2 jumps to 7. 6 the common mark is 7. 7 copy 2 goes away at 7, writes 8 to 10 come. 8 it returns and gets only 8 to 10.
- Numbers: example, in place of 8412 and 8417 on the page.
- Diagram: adds to the sequence diagram of the write path.

### Stills
- "Mapping": left, request ids as field names, one new column for each request. Right, `id`, `user`, `ms` as three fixed columns with a new row for each request.
- "The page cache is not spare capacity": the pie is there. No more needed.

### Page faults
- "The norm is one byte": the table and the main example are wrong for the code of Lucene. With `SmallFloat.intToByte4`, 41 decodes to 40 (not 41), 104 to 104 (not 96), 300 to 280, 318 to 312, and 1000 to 984. So 300 and 318 are in different buckets, and the short answer in section 12 is wrong too. See "Checked sources" 33.
- State diagram "The life of a segment": "flush, translog 512MB or periodic". Sections 6.4, 6.5, and 12 and `search_engines` say 10 GB. See "Checked sources" 31.
- "The analysis chain", item 1: "`match` analyses the *query*" on a `keyword` field. The query uses the analyzer of the field, and for `keyword` that is no analysis. The miss comes from the different case only. See "Checked sources" 35.
- "Why scores are not comparable": IDF for shard 0 is 12.56, not 12.66.
- "Incident 2": 412,887,340 deleted against 1,418,003,912 live is 29%, but of all documents in the shard it is 22.6%. Section 6.6 uses the second way of counting.
- "Incident 2": "170 GB single segments". `store.size` of 2.05 TB counts primaries and replicas, so with 24 shards one segment is 85 GB.
- "Incident 2": 26.8 TB is called about 31% of the tier. The tier has 18 x 8 = 144 TB, so it is 19%. Of the stored 92 TB it is 29%.
- Outcome table: "Daily primary bytes, 2.05 TB before, 0.68 TB after". 2.05 TB is with replicas, 0.68 TB is without. The fair number before is about 1.02 TB.
- The new template has `number_of_shards: 6`. The capacity plan counts with 12.
- "Incident 1" and 6.14: 41,000 and 11,400 fields in one index. The default `index.mapping.total_fields.limit` of 1000 refuses this, as 6.17 says. The page must say that the limit was raised.
- "Incident 1", mitigation: `POST /logs-prod-2026.02.17/_rollover`. Rollover needs an alias or a data stream, not an index name. See "Checked sources" 34.
- "Pitfall 7": a 900 GB shard "takes most of a day to recover at 40 MB/s". It takes 6.3 hours.
- "A worked sizing": "~32 MB/s write per node" is the total of the cluster (10.4 x 3), not one node. The plan also takes 900 GB of raw logs as 900 GB on disk, but section 5.3 measures a factor of 1.53.
- "What they gave up": runtime fields are "queryable but not aggregatable". See "Checked sources" 38.
- "Vector search": default of `num_candidates` is `max(1.5 * k, 100)`. See "Checked sources" 36.
- "Storage economics": `best_compression` is "ZSTD level 9", with blocks of 4,096 documents or 512 KB. See "Checked sources" 37.

## analytical_databases_and_olap/analytical_databases_and_olap.md

Uses `volcano-one-row-per-call` (from `query_execution_and_join_algorithms`) for rows against vectors, `l0-files-pile-up` (from `storage_engines_internals`) for many small inserts that merges cannot follow, `brin-skips-block-ranges` (from `indexing_deep_dive`) for skipping blocks by their lowest and highest value, and `copies-merge-then-hours-merge` (from `design_metrics_platform`) for aggregate states that can be merged.

### Clips

**read-only-the-needed-columns** (A)
- Place: "Row layout versus column layout - what one query actually reads".
- Idea: the same query over the same table. The row store reads each byte of each row. The column store opens two columns and leaves the rest closed.
- Rests on: "a column store never opens the columns a query does not reference" and "every byte read"
- Steps: 1 a small table of 6 rows and 6 columns. 2 stored by row: one long strip, row after row. 3 the query needs type and amount: the read mark walks the full strip. 4 the bar of bytes read is full. 5 the same cells move into column strips. 6 the read mark walks only two strips. 7 the bar is at one third. 8 equal values stand side by side in the type strip and shrink to value and count.
- Numbers: 400 GB and 10 GB from the page. The small table is an example.
- Diagram: adds to the text figure, which stays for the byte sums.
- Same idea elsewhere: `storage_engines_internals` has the same row and column part and uses this clip. `cs_fundamentals/` or `technologies/` (Spark, Parquet) can also have it.

**filter-codes-then-open-the-rest** (A)
- Place: "Late materialization".
- Idea: the filter runs on one small column first. The other columns are opened only at the places that passed.
- Rests on: "producing a selection vector (a bitmap or list of row positions)" and "only then decodes `user_id` and `amount` at those positions"
- Steps: 1 three columns of 8 values, all packed. 2 the text IN becomes the code 3. 3 compare the country column with 3: two places match. 4 the list of places: 2 and 6. 5 open user and amount at 2 and 6 only. 6 add the amounts. 7 the other way: open all 8 rows first, then throw 6 away. The count of opened values is 4 against 16.
- Numbers: example.
- Diagram: none on the page.

**view-sees-only-new-rows** (B)
- Place: "Specialized merge behaviour" and pitfall 6.
- Idea: this kind of view works only at the moment of an insert. Rows that came before it, and rows that are deleted later, do not change it.
- Rests on: "It sees only the block being inserted into the source table" and "the view's aggregates permanently wrong"
- Steps: 1 the source has 5 rows. 2 the view is made: empty. 3 an insert of 2 rows: the view gets 2. 4 the total of the view is 2, the source has 7. 5 a manual fill for the first 5: now 7. 6 a delete of 3 rows in the source: the source has 4, the view stays at 7.
- Numbers: example.
- Diagram: none on the page.

**small-table-to-each-node** (B)
- Place: "The join weakness, quantified".
- Idea: a small table can be copied to each node. Two large tables must both be split again by the key.
- Rests on: "gathered into memory on every node, then the left side streams past it" and "repartition BOTH sides by the join key"
- Steps: 1 three nodes, each with a part of the large table. 2 the small table goes to all three nodes. 3 each node joins alone. 4 now the second table is large: three full copies do not fit. 5 both tables are split by the key: each row moves to the node of its key. 6 each node joins its own keys.
- Numbers: 2 MB and 100 GB per node from the page.
- Diagram: adds to the text figure.
- Same idea elsewhere: `technologies/` (Spark, Trino) probably has this clip. Keep one.

### Stills
- "Cost shape, not cost number": two lines over the hours of use per day. A flat line for a cluster, a rising line for a warehouse, with the crossing marked. No numbers on the axes, because the page gives none.
- "The dividing question is concurrency versus generality": a map with two axes for the five engines, from the engine table.

### Page faults
- 6.1, the "FIXED" batch loop: "so a quiet period still flushes". The time check runs only when the next event arrives, so the last rows of a quiet period wait for it.
- "Row layout versus column layout": 10 GB "after encoding + LZ4 (dict ~30x, bit-pack ~4x) ~ 0.6 GB". With these factors it is 2 / 30 + 8 / 4 = 2.07 GB, so about 190x and not 660x.
- Same figure: 12 columns, but it draws five and "9 more".
- "Granule skipping": the first granule with B is said to be 3. Granule 2 starts with A and the next one starts with B, so B rows can also be in granule 2. It must be read too: 3 granules, not 2.
- Same figure: "Rows decompressed = ALL of them" for a filter on the second key column. ClickHouse can still skip a granule when the first column is the same at both ends, such as granule 5 (C 07:55 to C 08:30). See "Checked sources" 27.
- Case study: "reading 450 MB to produce 2 KB". The same paragraph gives 1.1 million block reads, which is about 8.6 GB.
- Case study: "There was no index that fixed this". An index on `(org_id, ts)` that includes `event_name` and `user_id` answers the query without the table rows. `indexing_deep_dive` teaches this.

## data_warehouse_modeling/data_warehouse_modeling.md

Uses `late-reading-redoes-one-hour` (from `time_series_databases`) for the 3 day window that is loaded again.

### Clips

**join-doubles-the-revenue** (A)
- Place: "Fan-out: joining two facts at different grains".
- Idea: one order with two shipments meets two rows in a join, so its amount is counted twice.
- Rests on: "order B has two shipments, so its revenue row is repeated twice" and "Aggregate each fact to the shared grain, then join"
- Steps: 1 order B with 300, two shipments of 2 and 1. 2 the join: B meets shipment 1, one row with 300. 3 B meets shipment 2, a second row with 300. 4 the sum is 600, the shipped count 3 is right. 5 start again: add up the shipments first, one row with 3. 6 join one row with one row. 7 the sum is 300 and 3.
- Numbers: 30000, 60000, and 3 from the page (shown as 300 and 600).
- Diagram: none on the page. Only the SQL.

**segment-change-moves-old-sales** (A)
- Place: "SCD type 2 versus type 1 on one customer" and the case study.
- Idea: an overwrite moves old revenue to the new segment. A second row keeps old revenue where it was.
- Rests on: "Type 1 rewrites history: order A, placed while the customer was SMB, is now reported as" and "the fact row points at the"
- Steps: 1 customer 42 is SMB, order A of 100 points at this row. 2 the report: SMB 100. 3 in April the customer becomes Enterprise. 4 type 1: the word in the row changes, order A now counts for Enterprise. 5 back: type 2 closes the old row and adds row 977. 6 order B of 300 points at the new row. 7 the report: SMB 100, Enterprise 300.
- Numbers: all from the page.
- Diagram: can replace the text figure if the keys 901 and 977 and both date columns are kept.
- Same idea elsewhere: `temporal_and_bitemporal_data` has the version with two time axes.

**order-before-its-customer** (B)
- Place: "Loading facts: surrogate lookup at the event time".
- Idea: an order comes before its customer. A placeholder row keeps the order in the report, and the real data fills the same row later.
- Rests on: "insert a placeholder dimension row for `customer_id = '77'`" and "let the next dimension load overwrite the"
- Steps: 1 order C for customer 77 comes. 2 no row for 77. 3 an inner join would drop the order. 4 make a row for 77 with Unknown, order C points at it. 5 the report shows 50 under Unknown. 6 customer 77 comes: the same row gets its values. 7 the report shows 50 under the right segment, and order C did not change.
- Numbers: customer 77 and 50.00 from the page.
- Diagram: none on the page.

### Stills
- "Loading facts": a time line with two intervals that share the point 2026-04-01 00:00, once closed (two matches) and once half open (one match).
- "Conformed dimensions and the bus matrix": the matrix itself, processes as rows and dimensions as columns. The page describes it but does not show it.
- "Semi-additive facts": a grid of two accounts and two days, with the sum down (right) and the sum across (wrong).

### Page faults
- "Loading facts", repair by "Re-key: re-run the fact load". The load on this page ends with `ON CONFLICT (order_id, line_no) DO NOTHING`. So order C stays on the unknown member after a second run. It needs a delete first or `DO UPDATE`.

## lakehouse_and_table_formats/lakehouse_and_table_formats.md

Uses `version-check-retry` (from `concurrency_control_and_locking`) as the idea behind the compare and swap, and `l0-files-pile-up` (from `storage_engines_internals`) for merges that fall behind.

### Clips

**new-files-seen-in-one-moment** (A)
- Place: "A commit, step by step".
- Idea: all new files are written while nobody can see them. One pointer moves, and they are all visible at once. A reader that started before keeps its old list.
- Rests on: "Everything expensive happens before the CAS, against files no reader can see" and "A reader resolves the ref once, then reads an immutable commit"
- Steps: 1 the catalog points at version 8, which lists three files. 2 a reader starts and holds version 8. 3 a writer puts two new files in the store: grey, no list names them. 4 it writes the new list and version 9. 5 the pointer moves from 8 to 9: the two files get their colour. 6 the first reader still reads three files. 7 a new reader reads five. 8 if the writer had died in step 4, the two files would stay grey and no reader would see them.
- Numbers: v8, v9, and two new files from the page. Three old files are an example.
- Diagram: adds to the sequence diagram.
- Same idea elsewhere: `technologies/` (Apache Iceberg) has the product page. One clip for both.

**two-writers-one-pointer** (A)
- Place: "Optimistic concurrency, and what \"conflict\" means".
- Idea: two writers work at the same time. The second one finds that the pointer moved, reads again, and tries again. It gives up only when both changed the same file.
- Rests on: "There is no lock. Two writers proceed in parallel and the loser retries" and "appends almost never conflict; updates and deletes conflict when"
- Steps: 1 both read S0. 2 both write new files. 3 A moves the pointer S0 to S1. 4 B tries S0 to S2: refused, the pointer is at S1. 5 B reads S1: only new files, so its own files still fit. 6 B moves the pointer S1 to S3: all files are there. 7 once more, but both rewrote file 2: B stops.
- Numbers: S0 to S3 from the page.
- Diagram: can replace the text figure if the list of checks is kept below it.

**delete-now-or-mark-for-later** (A)
- Place: "Copy-on-write versus merge-on-read, drawn".
- Idea: a delete can rewrite the files now, or leave a small mark that each read must use until the files are rewritten.
- Rests on: "Merge-on-read does not remove the rewrite cost" and "it defers and amortizes it"
- Steps: 1 five files, rows to delete in three of them. 2 rewrite: three new files, the write bar jumps, the read bar stays at zero. 3 again from the start: three small marks, the write bar does not move. 4 a read opens the files and the marks: the read bar goes up. 5 more deletes come: more marks, each read is slower. 6 one rewrite folds all marks in: the write bar jumps once. 7 the read bar is back at zero.
- Numbers: 40 files, 20.5 GB, and 12 KB from the page. Five files are an example.
- Diagram: adds to the text figure, which holds the exact sizes.

**cleanup-removes-a-running-write** (A)
- Place: pitfall 3.
- Idea: files of a write that is not finished look like waste. A cleanup with a cutoff that is too young deletes them, and then the write commits a list of files that are gone.
- Rests on: "write and it deletes files a running job is about to commit, producing a table that references"
- Steps: 1 a long write starts and puts file 1 in the store. 2 it goes on with file 2. No list names them. 3 the cleanup starts and looks for files that no list names and that are older than its cutoff. 4 file 1 is older than the cutoff: deleted. 5 the write commits a list with files 1 and 2. 6 a reader asks for file 1: not there. 7 the same with a cutoff older than the longest write: file 1 stays.
- Numbers: times are an example.
- Diagram: none on the page.

**old-snapshots-hold-old-files** (B)
- Place: "Snapshot isolation and time travel" and pitfall 2.
- Idea: a rewrite makes new files, but the old ones stay as long as an old snapshot names them.
- Rests on: "retained snapshot pins the data files it references, so they cannot be deleted"
- Steps: 1 snapshot 1 names files A and B. 2 a rewrite makes C, snapshot 2 names C. 3 the live size is one file, the stored size is three. 4 again: D, snapshot 3, stored size four. 5 expire snapshots 1 and 2. 6 A, B, and C are named by nobody and go. 7 the stored size is equal to the live size.
- Numbers: example.
- Diagram: none on the page.
- Same idea elsewhere: `idle-transaction-blocks-vacuum` is the same rule for row versions.

**same-name-new-column** (B)
- Place: "Schema evolution by column ID".
- Idea: a column is dropped and a new one with the same name is added. Search by name finds the old values. Search by number finds nothing old.
- Rests on: "No chance of the old decimal values resurfacing as the new int column" and "would have resurrected dropped data after an add-with-the-same-name"
- Steps: 1 an old file with columns 1, 2, and 3 (amount). 2 drop amount. 3 add a new amount, which gets number 4. 4 a read by name: the old values come back under the new column. 5 a read by place: after a drop, each column shows the values of its neighbour. 6 a read by number: 4 is not in the old file, so the cell is empty. That is correct.
- Numbers: the ids 1 to 4 from the page.
- Diagram: adds to the text figure.

**one-small-file-per-commit** (B)
- Place: "The small-file problem is the defining operational failure".
- Idea: each commit leaves one small file in each partition. The data does not grow much, but the number of files to open does, until one rewrite joins them.
- Rests on: "Cost is **per file**, not per byte"
- Steps: 1 one partition, a commit leaves one small file. 2 more commits, the strip of files gets longer. 3 a read opens each file: the count of opened files goes up with it. 4 a rewrite joins them into one large file. 5 the same read opens one file. 6 the next commits start a new tail, so the rewrite must run again.
- Numbers: 288,000 files a day, 10,000 against 2 files from the page.
- Diagram: none on the page. Only a text block with sums.
- Same idea elsewhere: `technologies/` (Iceberg, Spark), `l0-files-pile-up` has the limit where writes stop. Here nothing stops.

### Stills
- "Where the time goes in query planning": a funnel of bars, 400,000, 6,600, 110, 14 files, with the check that removes the rest at each step.
- "Partition evolution and hidden partitioning": a time line with day files on the left and hour files on the right of the change, with one filter that hits both.
- "The three-layer stack": the text figure has five layers. Make it a coloured stack with the layer count right.

### Page faults
- Case study: the backfill is "sorted by `(carrier_id, event_time)` before write", and later "The initial backfill wrote batches without a sort". Only one can be true.
- Case study: the files "had `event_time` bounds spanning whole months", but the table has a partition for each day. A file in a day partition cannot span a month.
- Case study: 7 years of days times 16 buckets is up to 40,880 partitions. A rewrite does not join files of two partitions, so 5,100 files for the full table is not possible.
- Case study: 9 million rows a day for 90 days at 2.6 TB / 4.8 billion rows is about 440 GB, not 190 GB.
- Pitfall 2: "stores roughly 365 copies of itself", then the example has 47 TB for 12 TB, which is about 4 copies. The answer about storage bills repeats it.
- Best practices 2 and two answers: "expiry un-pins files, orphan cleanup then finds them". `expire_snapshots` deletes these files itself. Orphan cleanup is for files of failed writes, which no snapshot ever named. See "Checked sources" 40.
- "The small-file problem": planning is said to be slow because of the footer reads. The page says in "Where the time goes in query planning" that planning reads only the lists. The footers are read later, by the tasks that read the data, and side by side.
- "Where the time goes in query planning": 400,000 files over 5 years are about 219 files a day. The figure has 110 for one day.

## embedded_and_edge_databases/embedded_and_edge_databases.md

Uses `copy-on-write-tree` (from `storage_engines_internals`) for the LMDB figure, `n-plus-one-round-trips` (from `sql_query_optimization`) for many small queries over a network, `group-commit-one-flush` (from `logging_recovery_and_checkpointing`) for batches, `read-your-own-write` (from `replication_and_high_availability`) for the bookmark in D1, and `counter-merge-in-any-order` (from `consistency_models_and_consensus`) for the merge itself.

### Clips

**reader-stays-at-its-mark** (A)
- Place: "SQLite WAL mode - reader/writer timeline".
- Idea: a writer adds new pages to a second file. A reader sees that file only up to the mark it had at its start, so the two never wait for each other. The copy back stops at the oldest mark.
- Rests on: "readers do not block writers and a writer does not block readers." and "WAL buys reader/writer concurrency"
- Steps: 1 the main file with four pages, an empty log file. 2 a write puts a new page 2 in the log and commits. 3 reader 1 starts: its mark is here. 4 a second write adds a new page 2 and a new page 3. 5 reader 1 reads page 2: the version before its mark. Page 3 comes from the main file. 6 reader 2 starts and sees both new pages. 7 the copy back runs only up to the mark of reader 1. 8 reader 1 ends, the rest is copied, and the log starts again.
- Numbers: example.
- Diagram: can replace the sequence diagram, which does not show pages.
- Same idea elsewhere: `redo-log-catches-its-tail` shows another log that cannot be reused in time.

**two-offline-sales-of-one-item** (A)
- Place: "Local-first sync engines and CRDT merge" and the answer about CRDT and server reconciliation.
- Idea: two devices are offline, and each one sells the last item. A merge keeps both sales and goes below zero. A server takes the first and refuses the second.
- Rests on: "each decrementing stock from 1 merge to -1" and "the second decrement is rejected"
- Steps: 1 two devices, stock 1 on both, no network. 2 each sells one: both show 0 at once. 3 the network is back. Merge: 1 minus 1 minus 1. 4 both agree on -1. 5 start again with a server: device A sends first, the server says 0. 6 device B sends: the server refuses. 7 the screen of device B goes back to the state of the server. 8 the user of B is told.
- Numbers: 1 and -1 from the page.
- Diagram: adds to the sequence diagram and the text figure.
- Same idea elsewhere: `hld/` and `backend/` pages about offline sync. Keep one.

**copy-of-a-file-in-use** (A)
- Place: pitfall 5.
- Idea: a plain copy reads the file page by page while the program writes. The copy has old pages and new pages that never existed together.
- Rests on: "A plain filesystem copy of a `.sqlite` file while the database is open and being written is not a"
- Steps: 1 a file with four pages: 100 on page 1 and 0 on page 4. 2 the copy takes page 1: 100. 3 a transfer of 40 is written: page 1 is 60, page 4 is 40. 4 the copy takes pages 2, 3, and 4: 40. 5 the copy has 100 and 40: 140 in total. 6 the backup of the database itself reads one state: 100 and 0, or 60 and 40.
- Numbers: example.
- Diagram: none on the page.
- Same idea elsewhere: `backup_recovery_and_disaster_recovery` (base backup, where the log repairs the copy).

**second-writer-gets-busy** (B)
- Place: "`busy_timeout` and `SQLITE_BUSY`".
- Idea: only one writer at a time. With no wait time the second one fails at once. With a wait time it tries again and gets in.
- Rests on: "it converts an immediate hard failure into a bounded wait"
- Steps: 1 writer A holds the lock. 2 B comes: error at once. 3 start again with a wait of 5 seconds. 4 B tries, waits, tries. 5 A commits. 6 B gets the lock. 7 a third case: A stays longer than 5 seconds, and B still gets the error.
- Numbers: 0 and 5000 ms from the page.
- Diagram: none on the page.

**open-reader-makes-the-file-grow** (B)
- Place: "Two traps that are specific to LMDB", trap 2.
- Idea: one read that never ends keeps all pages that came free after its start. The file grows to its limit although the data does not grow.
- Rests on: "silently prevents space reuse, and the file"
- Steps: 1 a file with a limit line, 6 pages used. 2 a write copies 3 pages, the 3 old ones are free. 3 the next write uses them again: the file does not grow. 4 a reader starts and stays. 5 each write now takes new pages at the end. 6 the file reaches the limit: `MDB_MAP_FULL`. 7 the reader ends, the old pages are free, and writes work again.
- Numbers: 3 pages per write from the page. The rest is an example.
- Diagram: none on the page.
- Same idea elsewhere: `idle-transaction-blocks-vacuum`.

### Stills
- "A query is a function call, not a round trip": three bars on a log scale: 10 to 100 ms, 5 s, 400 s for 10,000 queries.
- "`synchronous` - which crash each level survives": a grid of level and kind of crash with safe, last commits lost, and file broken.

### Page faults
- "Single-writer concurrency arithmetic": the limit of about 3,000 commits a second is for one `fsync` per commit, with `synchronous = NORMAL`. The page says in "SQLite WAL setup" that `NORMAL` syncs only at checkpoints. So the sum is right for `FULL`, not for `NORMAL`.
- Pitfall 3 and trap 1: a larger map size "requires a restart with the environment closed". LMDB lets a process set it again while no transaction is active in that process. See "Checked sources" 41.
- Case study: "the SBO's onboard storage" must be SBC.

## temporal_and_bitemporal_data/temporal_and_bitemporal_data.md

Uses `segment-change-moves-old-sales` (from `data_warehouse_modeling`) for SCD type 2, which has one time axis.

### Clips

**raise-known-one-month-late** (A)
- Place: "The bitemporal plane for Sally's salary" and "What a correction does to rows".
- Idea: a letter in March changes the salary from February on. The old row is closed and not erased, so the table can say what was true and also what was known.
- Rests on: "A correction never erases a rectangle. It cuts the" and "Every cell is answerable and none is ever overwritten"
- Steps: 1 a plane: true in the world to the right, known in the database down. 2 on January 1 one row: 6,000 from January on. 3 payroll on February 25 asks for February 25: 6,000. The cheque is printed. 4 the letter comes on March 15: 6,500 from February 15. 5 the first row is closed at March 15. 6 two new rows start there: 6,000 up to February 15, 6,500 after it. 7 ask for February 25 as known on February 25: 6,000. 8 ask for February 25 as known now: 6,500. The difference is the back pay.
- Numbers: all from the page.
- Diagram: can replace the text grid if both query lines are kept. The flowchart stays.
- Same idea elsewhere: `fintech/` (regulatory reporting and audit trails) can use this clip.

**row-dated-before-its-commit** (A)
- Place: "Transaction time is assigned by the system, at commit, and never edited".
- Idea: a row gets the start time of its transaction and not the commit time. A question about the time between the two shows a row that nobody could read then.
- Rests on: "Transaction-begin timestamps do not follow commit order." and "therefore already shows the"
- Steps: 1 a time line from 10:00:00 to 10:00:06, old price 5 in the table. 2 a long transaction starts at 10:00:00 and writes 6. 3 a reader at 10:00:03 gets 5, which is correct. 4 the long one commits at 10:00:05. Its row says 10:00:00. 5 later somebody asks "as of 10:00:03": the answer is 6. 6 the reader saw 5. The two answers do not agree. 7 with a commit number beside the time, the order is clear.
- Numbers: the times from the page. The prices are an example.
- Diagram: none on the page.
- Same idea elsewhere: `number-is-gone-after-rollback` and `low-number-commits-late` (from `design_chat_message_store`) have the same gap between start and commit.

**one-period-cut-in-two** (B)
- Place: "Splitting a period: what `FOR PORTION OF` does".
- Idea: a change for a part of a period cuts the row at that place and leaves the rest as it was.
- Rests on: "a portion delete inside a row splits it in two"
- Steps: 1 one bar: 120 for the full year. 2 a change from July to December: cut at July 1. 3 the right part becomes 150. 4 a delete for April: two more cuts. 5 the April part goes. 6 three bars stay, and no two of them overlap.
- Numbers: all from the page.
- Diagram: replaces the text figure.

### Stills
- "Sequenced joins without period intersection": three time lines: the salary with its cut at February 15, the department with its cut at March 1, and the result with three parts. The page has only the SQL.
- "Temporal referential integrity": a rider bar from March to December below two policy bars that touch at July 1 (covered), and a second rider that is longer than the policy (refused).

### Page faults
- The table in "Concept Overview", the heading "assigned by the system, at commit", and the first answer say that transaction time is set at commit. "Core Principles" and the table for SQL Server say it is the begin time of the transaction. The clip above exists because of this difference.

## backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md

Uses `async-failover-loses-commits` (from `replication_and_high_availability`) for the data loss of a replica that is behind, and `copy-of-a-file-in-use` (from `embedded_and_edge_databases`) for the plain copy.

### Clips

**replay-stops-before-the-drop** (A)
- Place: "PostgreSQL PITR Architecture" and the pitfall "We have replicas".
- Idea: a `DROP TABLE` reaches the replica at once. A base backup plus the log can be played forward and stopped just before it.
- Rests on: "Base backup + all WAL since that backup = the ability to replay the database to any point in time" and "The DROP TABLE replicates to all replicas within milliseconds"
- Steps: 1 a time line: a base backup at 02:00, then log parts one after another go to the store. 2 at 14:31 somebody drops a table. 3 the replica gets it at once: the table is gone in both. 4 a new server takes the base backup: the state of 02:00. 5 the log is played: the state moves along the line. 6 it stops at 14:30. The table is there. 7 the new server becomes the primary. The writes after 14:30 are not in it.
- Numbers: 02:00 and 14:30 from the page. 14:31 is an example.
- Diagram: adds to the flowchart, which shows parts and not time.
- Same idea elsewhere: `hld/` or `devops/` pages about disaster recovery. One clip.

**newest-copy-of-each-block-wins** (A)
- Place: "PostgreSQL 17 Native Incremental Backup".
- Idea: a full copy on Sunday, then only the changed blocks each day. The restore takes the newest copy of each block.
- Rests on: "sends only the changed blocks" and "Rebuilds a synthetic full data directory from a full backup and its chain of incrementals"
- Steps: 1 eight blocks, all copied on Sunday. 2 on Monday block 2 changes. The log reader notes 2. 3 the Monday backup has block 2 only. 4 on Tuesday blocks 2 and 6 change: the Tuesday backup has 2 and 6. 5 restore: start with Sunday. 6 for each block take the newest: 2 and 6 from Tuesday, the rest from Sunday. 7 if the Monday backup is lost, the chain is broken and the restore is refused.
- Numbers: example. 8 KB against 1024 MB from the page for the caption.
- Diagram: adds to the text figure, which compares only the size.

**log-repairs-the-moving-copy** (B)
- Place: "Percona XtraBackup" and the answer about mysqldump.
- Idea: the copy of a running database has pages from different times. The log that was written during the copy brings all pages to one time.
- Rests on: "copies InnoDB data files directly from disk while MySQL is running" and "It applies the InnoDB redo log during a"
- Steps: 1 three pages, the copy starts. Each page shows its log position. 2 page 1 is copied at 10. 3 the program changes page 1 (12) and page 3 (14). 4 page 3 is copied at 14. 5 the copy has positions 10, 8, and 14: no such state existed. 6 play the log from 10 on: page 1 gets change 12. Page 3 has change 14, skip it. 7 all pages are at 14.
- Numbers: example.
- Diagram: none on the page.
- Same idea elsewhere: `log-first-crash-replay` (in `logging_recovery_and_checkpointing`) has the same rule that skips a page which is new enough.

**one-missing-part-ends-the-replay** (B)
- Place: "Best Practices" (archive on every segment) and the case study.
- Idea: a log part that was never stored is a wall. The parts after it are there, but they cannot be used.
- Rests on: "archive_command must succeed on every segment or you will have gaps in PITR coverage"
- Steps: 1 the parts 1 to 3 go to the store. 2 part 4 fails and nobody sees it. 3 parts 5 and 6 are stored. 4 the disk dies. 5 restore and play 1, 2, 3. 6 part 4 is not there: the replay stops. 7 the loss is from 4 on, not from 6 on.
- Numbers: example.
- Diagram: none on the page.

### Stills
- "RPO and RTO Definitions and Testing": one time line with the failure at 14:37. To the left the last safe point of four methods, to the right the end of the downtime.
- "Walk the base-backup frequency tradeoff": stacked bars for 24, 12, 4, and 1 hours: 18 minutes restore plus the replay, with the 30 minute line.

### Page faults
- "Backing up four times a day instead of once cuts replay from 64 minutes to 11". The table has 10.7 minutes for a backup each 4 hours, which is six times a day. Four times a day is 6 hours: 16 minutes of replay, 34 in total, and that is over the 30 minutes. The storage cost is then six times, not four.
- Case study: "Both targets were met" with a daily base backup. The table on the same page gives 82 minutes for a daily backup. The drill had only 3 hours of log to play.
- Case study: the 3 hours of log that were played and the 3 hours that were never stored are not the same hours. The text uses one number for both and does not say that the base backup was 3 hours older than the target.
- Pitfall "Long PITR replay": 5 TB in 45 minutes is about 1.9 GB/s. The page uses 190 to 200 MB/s in all other sums, and with that it takes about 7 hours.

## case_studies/design_data_warehouse_and_semantic_layer/design_data_warehouse_and_semantic_layer.md

Uses `segment-change-moves-old-sales` and `order-before-its-customer` (from `data_warehouse_modeling`) for type 2 history and the late dimension, `join-doubles-the-revenue` (same page) for the fan trap, and `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`) for build beside, compare, swap.

### Clips

**load-date-finds-the-late-order** (A)
- Place: "Incremental facts, lookback windows and safe backfills" and the war story about the wrong clock.
- Idea: an order from February comes in March. A filter on the order date never sees it. A filter on the load date does.
- Rests on: "Filtering on order date would skip it permanently" and "The filter is on `_loaded_at`, so an order from"
- Steps: 1 two time lines: the order date above, the load date below. Most orders have both on the same day. 2 a run takes all up to March 15. 3 on March 20 order 103 comes, with order date February 25. 4 the next run filters on the order date after March 15: 103 is far to the left and is not taken. 5 all later runs miss it too. 6 start again with a filter on the load date: 103 is in the window. 7 it goes to the partition of February 25.
- Numbers: order 103 and both dates from the page. March 15 is an example.
- Diagram: none on the page.
- Same idea elsewhere: `late-reading-redoes-one-hour` (in `time_series_databases`) is about which hour is computed again. `lakehouse` and `mlops/` pages with incremental loads can use this one.

**average-of-two-averages** (B)
- Place: "The semantic layer: one definition per metric".
- Idea: one order on day 1 counts as much as nine orders on day 2 when the daily averages are averaged.
- Rests on: "Day 1: 1 order of 1,000. Day 2: 9 orders of 100." and "An average of daily ratios weights each day equally"
- Steps: 1 one block of 1,000 on day 1, nine blocks of 100 on day 2. 2 the average of each day: 1,000 and 100. 3 the average of the two: 550. 4 back to the ten orders. 5 pour all into one heap: 1,900. 6 divide by ten orders: 190.
- Numbers: all from the page.
- Diagram: none on the page.
- Same idea elsewhere: `ml/` or `cs_fundamentals/` (statistics). Keep one.

### Stills
- "Bus matrix": three small tables side by side for the three kinds of fact table: only new rows, one row per day, and one row that gets its four dates one after another.

### Page faults
- "Dimension growth": the profile table has 5 tiers x 4 segments x 10 age bands = 200 rows. In the star, the profile table has only the tier and the age band, and the segment is on `dim_customer`. That is 50 rows.
- "Late-arriving facts and late-arriving dimensions", step 2: the placeholder must be updated in place. `load_dim_customer()` on the same page closes it and adds a new version, because the hash is different. Old orders then stay on Unknown.
- "Design Decisions": "40 sources is a small integration problem", and some lines below "a marketplace with a handful of owned OLTP databases".

## case_studies/design_realtime_analytics_platform/design_realtime_analytics_platform.md

Uses `read-only-the-needed-columns` (from `analytical_databases_and_olap`) for the column layout, `watermark-closes-window` (from `hld/`) for the export that waits, `cache-aside-first-read` (from `database_caching_patterns`) for the 30 second cache, and `copies-merge-then-hours-merge` (from `design_metrics_platform`) for states that are merged again.

### Clips

**one-part-for-each-insert** (A)
- Place: "ClickHouse: the MergeTree lifecycle" and the war story about the insert storm.
- Idea: each insert makes one part on disk. One insert per event makes parts faster than the merges can join them, and then inserts are refused. One block per 7.5 seconds makes one part.
- Rests on: "Every `INSERT` creates a new part, so this creates parts at the *event* rate, not a batched rate" and "further inserts are rejected outright"
- Steps: 1 one insert, one small part. 2 three more, a merge joins four into one. 3 the inserts come faster: the row of parts grows, the merge does one step. 4 the limit line at 3,000 is reached. 5 the next insert is refused. 6 start again: the events wait in a buffer. 7 after 7.5 seconds one insert with 86,000 rows makes one part. 8 the merges have time, and the row of parts stays short.
- Numbers: 11,500 a second, 3,000, 7.5 seconds, and 86,000 from the page.
- Diagram: none on the page.
- Same idea elsewhere: `l0-files-pile-up` (in `storage_engines_internals`) slows writes down. This one refuses them and shows the repair. `analytical_databases_and_olap` pitfall about small inserts uses this clip.

**one-user-counted-three-times** (A)
- Place: "Pre-aggregated materialized views for dashboard speed".
- Idea: a user is in three insert blocks. A merge that adds numbers gives 3. A merge that joins sets gives 1.
- Rests on: "separate insert blocks yields three partial rows of unique_users = 1, and the"
- Steps: 1 three blocks for the same hour, user A is in each. 2 each block writes the number 1. 3 the merge adds: 3. That is wrong. 4 start again: each block keeps a set, not a number. 5 the merge joins the sets: A and A and A is one A. 6 now block 4 has A and B: the set has two. 7 the count of events is a plain sum and is right in both cases.
- Numbers: 1, 1, 1, and 3 from the page. Block 4 is an example.
- Diagram: none on the page.

**replayed-block-counts-twice** (A)
- Place: "`ReplacingMergeTree` and why `FINAL` is expensive" and the paragraph after it.
- Idea: the same block comes twice after a crash. The raw table drops the double at the next merge. The hourly sum was already written twice and stays wrong.
- Rests on: "A materialized view runs on each insert block, so a replayed block is counted again in" and "both copies are visible until a merge reconciles them"
- Steps: 1 a block with 3 events goes to the raw table, and 3 goes to the hourly table. 2 the consumer dies before it saves its place. 3 it reads the same block again: a second part with the same 3 events. 4 the hourly table gets another 3. 5 a count on the raw table says 6, a count with the rule for doubles says 3. 6 the merge runs: the raw table has 3. 7 the hourly table still says 6, until the hour is computed again.
- Numbers: example.
- Diagram: none on the page.
- Same idea elsewhere: `crash-before-offset-saved` and `retry-counts-day-twice` (both `hld/`) show how the double comes. This clip shows where it stays.

**last-five-one-minute-buckets** (B)
- Place: "Redis for real-time counters".
- Idea: one small sketch per minute. The answer is the union of the last five, so a user who is active in three of them counts once, and the oldest one drops out.
- Rests on: "Multi-key PFCOUNT returns the cardinality of the UNION of the five one-minute"
- Steps: 1 five buckets with letters for users: AB, B, C, AC, D. 2 the sum of the sizes is 7. 3 the union is A, B, C, D: 4. 4 a new minute starts: bucket 6 gets E. 5 the window moves on: the first bucket is out. 6 the union is now A, B, C, D, E: 5. 7 after 10 minutes the first bucket is deleted.
- Numbers: example. The 10 minutes are from the page.
- Diagram: none on the page.

### Stills
- "Query working set": bars on a log scale: 1 billion events, 4.8 million hourly rows a day, 7,300 rows for one customer and one year.
- "Anomaly detection": a line over one day with the 2 sigma band around it and one point outside.

### Page faults
- "ClickHouse compression": 384 bytes a row, with `ip_address` and `user_agent` (115 bytes). The `events` table does not have these two columns. The rows, the 55 GB a day, and the disk sizes are about 30% too large.
- "A materialized view that silently stopped populating": `events_mv` is broken, but "raw ingestion into `events` continued fine". On this page `events_mv` is what fills `events`. The view that feeds `events_hourly` is another one. The runbook has the same mix.
- "Ingest": partitions by "event_type + hash of org_id", but the Java code sends with `orgId` as the only key.
- "Return 202 Accepted when the brokers acknowledge", and in the answer about Kafka "SDK clients return 202 Accepted immediately".
- "Partitioning by day at 3-year retention": the trouble comes "after roughly a year", but 1,140 day partitions need three years.
- Index figure: `org_id = B` jumps to mark 2. Mark 1 starts with A, so B rows can start inside granule 1, and it must be read too. The same as in `analytical_databases_and_olap`.
- Redis size: 60 KB for each organization counts five buckets. A bucket lives for 10 minutes, so ten exist: 120 KB, and 1.2 GB in total.
- Alerts at 2 sigma: about 4.6% of normal values are outside. With 200,000 series and 288 windows a day that is about 2.6 million false alerts a day. The page does not say this.

## connection_pool_management/connection_pool_management.md

Uses `idle-transaction-blocks-vacuum` (from `postgresql_internals`) for the open transaction, and `littles-law-shop` (from `hld/`) for connections = rate x time.

### Clips

**many-clients-one-server-connection** (A)
- Place: "PgBouncer Transaction Pooling - Multiplexing" and "Transaction pooling vs session pooling".
- Idea: a client needs a database connection only during its transaction. Between two transactions another client uses it.
- Rests on: "Client 1 borrows a server connection, executes its transaction, and returns it; Client 2 immediately gets that same connection for its own transaction"
- Steps: 1 four clients, each with a time line: short transactions and long pauses. 2 session mode: each client holds one connection, and three of four do nothing. 3 transaction mode: one connection. Client 1 takes it and gives it back. 4 client 2 takes it. 5 clients 3 and 4 come at the same time: 4 waits a short time. 6 four clients are done, one connection was busy all the time.
- Numbers: 100 clients on 10 connections from the page. Four clients on one connection are an example.
- Diagram: adds to the flowchart, which shows no time.
- Same idea elsewhere: `backend/` (connection pooling) and `spring/`. One clip.

**setting-stays-on-the-connection** (A)
- Place: pitfall "`SET search_path` leaks across clients in transaction mode" and the pitfall about `PREPARE`.
- Idea: a setting belongs to the server connection and not to the client. The next client gets the connection with the setting of the client before.
- Rests on: "The setting stays on the server connection, and the next client that gets that connection reads and writes tenant 42's tables without an error"
- Steps: 1 clients 42 and 7, two server connections A and B. 2 client 42 gets A and sets its path: A now has the mark 42. 3 A goes back to the pool, the mark stays. 4 client 7 gets A and reads "orders": the rows of tenant 42. No error. 5 client 42 comes again and gets B: its mark is not there. 6 start again with `SET LOCAL` in the transaction. 7 at the commit the mark is gone, and A goes back clean.
- Numbers: tenant 42 from the page.
- Diagram: adds to the sequence diagram about `PREPARE`, which is the other half (step 5).
- Same idea elsewhere: `case_studies/design_multitenant_saas_database` uses this clip.

**slow-call-holds-the-connection** (A)
- Place: pitfall "idle_in_transaction connections" and the case study.
- Idea: code calls a slow service inside a transaction. The connection does nothing for 30 seconds, the pool is empty, and the database has no work.
- Rests on: "application code calls an external payment API with a 30s timeout while holding a DB connection" and "held by code that is not talking to the database at all"
- Steps: 1 a pool with five connections, short queries come and go. 2 a request takes one, writes a row, and calls the payment service. 3 four more do the same. 4 the pool is empty, and the database is idle. 5 the next requests wait and fail after the wait time. 6 start again: write, commit, give the connection back, then call. 7 the same calls run, and the pool has free connections.
- Numbers: 30 s from the page. Five connections are an example.
- Diagram: none on the page.
- Same idea elsewhere: `slow-service-takes-all-threads` (in `hld/resilience_patterns`) is the same for threads. `spring/` (transactions) can use this one.

**new-pods-lock-each-other-out** (B)
- Place: "Connection Storm on Kubernetes Scale-Out".
- Idea: many pods start together and take all connections. The rest fail their health check, start again, and ask again.
- Rests on: "which fails pod health checks, which restarts pods, which attempts even more connections"
- Steps: 1 ten pods, 50 connections, the limit line at 200. 2 90 new pods start, each asks for five. 3 the count hits 200, the rest is refused. 4 the refused pods fail the health check. 5 they start again and ask again. 6 now with one shared pooler per node: the pods ask the pooler, and the count to the database stays flat.
- Numbers: 10 to 100 pods, 5 connections, and 200 from the page.
- Diagram: can replace the flowchart with the loop.

### Stills
- "Why exhaustion arrives suddenly rather than gradually": a curve of the wait over the share of busy connections, from the table (0.04 ms at 0.50 to 48.19 ms at 0.99).

### Page faults
- Chart "With PgBouncer": 50 connections for 50 pods and for 200 pods, with one PgBouncer per node and `default_pool_size = 50`. By the formula on the page the count is nodes x 50. 200 pods need more nodes than 50 pods, so the bar is not 50 and not flat.
- Case study: `max_connections = 500`, but `pg_stat_activity` shows 1,000 connections and 1,000 backends. PostgreSQL refuses each one after 500.
- Case study results: "1000 → 100 (80% RAM reduction)". It is 90%, as the lines below say.
- Case study: "multiplexing 1000 client / 100 server = 10:1". After the change each pod has 5, so 250 clients on 100 connections, 2.5:1.
- Case study: the healthy need is "`2000 QPS × 0.005 s = 10`", but the scenario has 5,000 queries a second. That is 25.
- "Pool sizing formula": "4 cores, no spindle (pure SSD)" but the sum adds 1. With no spindle it is 8.
- The answer about failover: a `max-lifetime` "well under typical failover detection time" is not possible in HikariCP, which does not accept less than 30 seconds. See "Checked sources" 43.
- ProxySQL rules: rule 1 sends each query with `^SELECT` to a replica. This includes `SELECT ... FOR UPDATE`, which must go to the primary. A rule for `^SELECT.*FOR UPDATE` must come first. See "Checked sources" 44.
- "`cl_active` counts client connections currently executing a query". It also counts clients that are idle with nothing to wait for. See "Checked sources" 45.

## database_caching_patterns/database_caching_patterns.md

Uses `cache-stampede-one-refill`, `stale-set-lease`, `early-refresh-by-chance`, `write-back-loses-writes`, `cache-refilled-from-old-replica`, and `cache-gone-small-database` (all from `hld/`). The page `hld/caching` leaves `cache-aside-first-read` to this page.

### Clips

**cache-aside-first-read** (B)
- Place: "Cache-Aside (Most Common)".
- Idea: the first read misses and fills the cache. The next reads are fast. A write deletes the key, and the next read fills it again.
- Rests on: "Reads check Redis first and fall through to the database only on a miss, repopulating the cache with a TTL"
- Steps: 1 app, cache, database. The cache is empty. 2 the app asks the cache: nothing. 3 it asks the database: 20 ms. 4 it puts the value in the cache. 5 three more reads: 0.5 ms each, the database rests. 6 a write goes to the database, and the key is deleted. 7 the next read misses and fills again.
- Numbers: 0.5 ms and 20 ms from the page.
- Diagram: can replace the flowchart.
- Same idea elsewhere: `hld/caching`, `backend/` (caching strategies), `hld/case_studies`. One clip.

**delete-first-lets-the-old-value-back** (B)
- Place: "When to delete: before the DB write, after it, or both."
- Idea: when the key is deleted before the write, a reader has time to put the old value back.
- Rests on: "and repopulate the cache before the write lands -> stale until TTL"
- Steps: 1 cache 1, database 1. 2 the writer deletes the key. 3 a reader misses and reads 1 from the database. 4 it puts 1 in the cache. 5 the writer writes 2: the database has 2, the cache has 1. 6 start again: write 2 first, then delete. 7 the next reader misses and reads 2.
- Numbers: example.
- Diagram: can replace the text figure for the first two cases.
- Same idea elsewhere: `stale-set-lease` shows the race that is left after this repair.

**each-process-asks-once** (B)
- Place: "Hot Key Problem".
- Idea: each process keeps its own copy for 100 ms. The cache server gets one request per process and per 100 ms, and the number of users does not matter.
- Rests on: "the traffic Redis sees for a hot" and "Every row is independent of the 500,000"
- Steps: 1 four processes and one hot key: each read goes to one node, the bar is over the limit. 2 each process keeps a copy. 3 many reads come in: they stop at the copy. 4 the copies end after 100 ms: four requests, one per process. 5 ten times more users: still four requests. 6 the value changes: for up to 100 ms some processes show the old one.
- Numbers: 500,000, 100 ms, and 1,000 from the page. Four processes are an example.
- Diagram: adds to the flowchart.

### Stills
- "Cache stampede on Black Friday": two time lines of the same million keys, one tall peak at 00:05 and a low block from 00:05 to 00:06. The page `hld/caching` lists the same still. Make it once.
- Case study: a funnel of 50,000 requests through both layers, after the numbers are right (see below).

### Page faults
- "Every point of hit rate is worth more than the one before it" and "the same 9-point move from 0.00 to 0.09 would barely register". The formula is a straight line. Each point takes 1,000 queries a second and 0.2 ms away, and 0.00 to 0.09 saves the same 9,000 queries as 0.90 to 0.99. Only the ratio to what is left grows.
- Case study: discounts "live only in Caffeine", so each miss of the first layer (18%) goes to the database: 9,000 queries a second. Inventory lives only in Redis, so 6% of 50,000 is 3,000 more. The 540 counts neither. With a limit of about 8,000 queries the design does not hold.
- "Write-Through" code: the method is `@Transactional` and sets the Redis key inside it, so before the commit. The diagram and the text say after the commit. A rollback leaves a value in the cache that never existed.
- CDN sequence diagram: inside the stale-while-revalidate window the client waits until the origin answers 304. The answer about this directive says that the client gets the old copy at once. The diagram shows a normal check.
- Pitfall "Write-behind losing financial data": a crash "before the 30-second flush" loses "3 minutes" of counts. It can lose 30 seconds at most.
- Stampede diagrams: "10K DB queries at once". The sum below gives 500 at 50 ms, because 10,000 is the number per second.

## database_performance_tuning/database_performance_tuning.md

Uses `vacuum-frees-dead-rows` and `idle-transaction-blocks-vacuum` (from `postgresql_internals`) for table bloat, `transaction-ids-go-round` (same page) for the XID answer, `group-commit-one-flush` and `async-commit-loses-the-tail` (from `logging_recovery_and_checkpointing`) for the write-heavy answer, and `parallel-count-in-parts` (from `planner_and_parallel_execution`).

### Clips

**old-row-count-picks-the-wrong-join** (B)
- Place: pitfall "Missing statistics causing bad query plan".
- Idea: the table grows, but the row count that the planner reads does not. The planner picks a join that is good for a small table only.
- Rests on: "statistics still show 1000 rows" and "chooses nested loop join instead of hash join"
- Steps: 1 a small table, and a note beside it: 1,000 rows. The nested loop is a good pick. 2 a bulk load puts in 100 million rows. The note still says 1,000. 3 the planner reads the note and picks the nested loop again. 4 the loop runs and runs: 30 minutes. 5 `ANALYZE` takes a sample and corrects the note. 6 the planner reads it and picks the hash join: 30 seconds.
- Numbers: 100 million, 1,000, 30 minutes, and 30 seconds from the page.
- Diagram: none on the page.
- Same idea elsewhere: `sql_query_optimization` and `planner_and_parallel_execution` can use this clip.

### Stills
- Pitfall "Checkpoint I/O spike": one time axis of ten minutes with three rows (before, 4 GB only, both changes). Each row shows when a checkpoint writes and how high its write rate is: 16.7, 6.8, and 3.8 MB/s. The times need the repair below first.
- "Read it like this" (autovacuum): a saw line of dead rows with the trigger at 2,000,000 (each 2 days) and at 100,000 (each 2.4 hours).
- "Walk one example" (Amdahl): two bars of one query, 234 ms and 55.5 ms, cut into scan and other work. The small part becomes the large part.

### Page faults
- Case study plan: 500 million rows in 100,000 pages (12,000 hit and 88,000 read) is less than 2 bytes for each row. A row of this table needs at least 50 bytes, so more than 3 million pages. One scan in 4.2 seconds is not possible for that size. The plan also has a filter that removes 499,999,950 rows, so 50 rows match in all, but the estimate is 45,000 and the text speaks of a user with 90 days of rows.
- "Detect bloated tables" query: it selects `tablename` from `pg_stat_user_tables`. The column is `relname`, as the next query on the page has it. The query fails. See "Checked sources" 46.
- Checkpoint sums: the trigger is `max_wal_size` divided by the log rate. PostgreSQL starts at about `max_wal_size / (1 + checkpoint_completion_target)`. With 4 GB, 0.9, and 500 MB a minute that is 4.3 minutes, so the log size is still the trigger and not the 5 minute timer. See "Checked sources" 5.
- Cache tiers: the table gives the OS page cache 0.1 ms and the SSD 0.1 ms. The text then says that the OS cache is a real middle tier that helps. With these numbers it gives nothing. A copy from the OS cache takes microseconds.
- "`shared_buffers` hit rate below 95%" is the alarm line in two answers. The text above says that no such number exists without the storage type, and that 95% on a hard disk is 25 times worse than 99.9%.

## database_performance_tuning/wait_events_and_benchmarking.md

Uses `reads-in-flight` (from `planner_and_parallel_execution`) for asynchronous I/O, and `group-commit-one-flush` (from `logging_recovery_and_checkpointing`) for the wait on the log write.

### Clips
- None. The ideas are samples on a time line and a choice of tools. A still shows each of them.

### Stills
- "Sampling: From Snapshot to History": one session as a time line with short and long waits. Above it five polls by hand that all miss the 200 ms wait. Below it the marks of the sampler each 10 ms, and the count per wait type. The flowchart on the page does not show the miss.
- Pitfall "Trusting a run shorter than one checkpoint cycle": the throughput over four checkpoint cycles, with three windows on it: one between two checkpoints (too good), one inside a checkpoint (too bad), one over all of them.

### Page faults
- Pitfall "Using `-t` instead of `-T`" and its answer are the wrong way round. With `-t` each client runs a fixed number of transactions, so a slower system does the same work and takes longer. It does not finish sooner. With `-T` each system runs for the same time, so a slower system does not run longer, it does fewer transactions. The short answer "`-T` runs for a fixed duration so a slower configuration takes visibly longer" contradicts itself. The real reason for `-T` is that a run of fixed count can end before one checkpoint. See "Checked sources" 47.
- Case study: "`io_method` is pinned to `worker` in every run", but runs (a) and (c) are PostgreSQL 17, which has no `io_method` (the page says that 18 added it).
- Case study: the benchmark is `order_lookup.sql`, one `SELECT`. It writes no log, so it can not show the wait for `WALWriteLock`. The test needs a script that writes.
- Case study: the `pgbench` command has no `-n`. The page says above that a script of its own needs `-n`.
- The name of the wait event is `WALWrite` in the current documentation. `WALWriteLock` is the name up to PostgreSQL 12. The table mixes it with new names (`WALInsert`, `LockManager`). See "Checked sources" 48.

## case_studies/design_banking_ledger/design_banking_ledger.md

Uses `write-skew-doctors` (from `database_fundamentals`) for the race of 4.2, `deadlock-two-transfers` (from `concurrency_control_and_locking`) for 4.4, `outbox-one-commit` (from `distributed_transactions`), `async-failover-loses-commits` (from `replication_and_high_availability`) for the 47 seconds, `old-files-drop-whole` (from `wide_column_databases`) for the month partitions, and `idempotency-key-retry` (from `hld/`).

### Clips

**balance-starts-at-the-last-checkpoint** (B)
- Place: "4.3 BROKEN → FIXED: Balance Calculation at Scale".
- Idea: a balance that adds all rows gets slower each day. With one saved balance per day the sum starts there, and its length stays the same.
- Rests on: "a daily balance checkpoint bounds the scan to" and "it gets slower every day the account"
- Steps: 1 an account with a few rows: the balance is the sum of all, and it is fast. 2 days go by, rows come in, the sum walks over all of them, and the time grows. 3 after 3 years: 54.75 million rows, 27 seconds. 4 start again: each midnight a job writes one row with the balance of that time. 5 a balance query reads the last one and adds only the rows after it. 6 more days go by: the walk stays as short as before.
- Numbers: 50,000 rows a day, 54.75 million, 27 seconds, and about 25 ms from the page.
- Diagram: none on the page.
- Same idea elsewhere: `fintech/` (ledger scaling), `hld/event_sourcing_cqrs` (snapshots of an event stream). One clip can serve all three.

**wrong-entry-stays-and-is-turned-back** (B)
- Place: "4.1 Double-Entry Bookkeeping Schema", the part about corrections.
- Idea: nobody changes a wrong row. A second pair with the opposite sign takes it back, and both stay in the history.
- Rests on: "Corrections never edit history: post a reversing entry with the same"
- Steps: 1 two accounts and an empty list. 2 a transfer writes minus 50 and plus 50: the sum is 0. 3 it went to the wrong account. 4 an `UPDATE` comes: the trigger refuses it. 5 a new pair writes plus 50 and minus 50: both balances are back. 6 the right pair follows. 7 the list has all six rows, and the sum was 0 after each pair.
- Numbers: example.
- Diagram: none on the page.
- Same idea elsewhere: `fintech/` (double-entry ledger design) is the owner if it has this clip.

### Stills
- None. The schema, the topology and the decision tree have diagrams.

### Page faults
- 4.3: the checkpoint can lose money. The delta takes rows with `created_at` after the checkpoint date, and `created_at` is `now()`, the start of the transaction. A payment that starts just before midnight and commits after the job is not in the saved balance and not in the delta. It stays lost for each later day. The clip `row-dated-before-its-commit` shows this. The job must wait until no older transaction is open.
- 4.3: the function compares with `as_of_date::TIMESTAMPTZ`, which is the start of that day. If the row holds the balance at the end of the day, all rows of that day count twice. The page does not say which one it is.
- War story "Double-posted transfer": the per-period check found it. Each copy has a debit and a credit of the same size, so the sum of the period is still zero. Only the check against the external file can find it.
- Capacity: "headroom at target scale" against "≈ 6% headroom" for the same number. The limit for the sharding talk is 51,000 IOPS, but the target peak is 60,000, so it is over the limit on the first day. The stretch case of 15,000 tx/s needs 90,000 IOPS, and the volumes give 64,000.
- Cost: two read replicas with 100 TB of gp3 each for "$9,000/mo combined". The storage alone is about $16,000 at $0.08 per GB. See "Checked sources" 49.
- Intuition: the sum of zero is "enforceable with a `CHECK` constraint". A `CHECK` sees one row. The two on the page test the sign only. The assertion in the code (or a deferred trigger) does the work.
- 4.5: the policy lets a user see and write rows of the user's own accounts only. The transfer in 4.2 locks the other account and writes a row for it, so the policy refuses it when the payment runs with the user's list.
- Sequence diagram: it shows a debit, a credit, and then the insert of both. There is no balance column, so the insert is the debit and the credit. The caption says that the key check is inside the transaction, but the diagram has it before `BEGIN`.
- `idx_transactions_idempotency` repeats the index that the `UNIQUE` constraint already makes.

## case_studies/design_chat_message_store/design_chat_message_store.md

Uses `offset-page-shifts` (from `hld/`) for 4.2, `offset-counts-keyset-seeks` (from `sql_query_optimization`) for the cost of deep pages, `read-your-own-write` (from `replication_and_high_availability`), and `old-files-drop-whole` (from `wide_column_databases`) for the month partitions. This page has the best numbers for `offset-page-shifts`: messages 1000 to 1009, page size 5, 1010 comes in, and 1005 is on both pages. Build the clip with them.

### Clips

**low-number-commits-late** (A)
- Place: "4.5 Offline sync as a since_cursor change feed".
- Idea: a row gets its number at the insert, but others see it at the commit. A device that has read a higher number never asks for the lower one again.
- Rests on: "Device sync poll: everything since the client's last-known global_seq"
- Steps: 1 a log and a device with its cursor at 100. 2 writer A takes number 101 and is still busy. 3 writer B takes 102 and commits. 4 the device asks for all after 100: it gets 102 and moves the cursor to 102. 5 A commits: 101 is there now. 6 the device asks for all after 102: nothing. 101 is lost for this device. 7 start again with a limit: the reader takes only numbers below the oldest open transaction. 8 it waits for A, then gets 101 and 102 in order.
- Numbers: example.
- Diagram: none on the page. The page needs the repair below first, because it does not name this case.
- Same idea elsewhere: `row-dated-before-its-commit` (from `temporal_and_bitemporal_data`) is the same with a time in place of a number. `design_job_queue_on_postgres`, `design_monolith_to_polyglot_migration`, and `backend/` (change feeds) can use this clip.

**one-mark-in-place-of-many-rows** (B)
- Place: "4.3 Read receipts: the high-water-mark cursor that collapses N x M writes".
- Idea: message numbers only go up, so one mark per person says all that a row per message and person says.
- Rests on: "stop tracking every event," and "one row per"
- Steps: 1 four people and a line of messages. 2 a message comes: four rows. 3 five messages: 20 rows, and the table grows. 4 start again: four marks on the line, one per person. 5 a person reads up to message 5: one mark moves. 6 ten more messages: still four marks. 7 who has read message 7: all marks at 7 or after it.
- Numbers: four people from the page (average). In the caption: 3.2 billion rows a day from the page.
- Diagram: none on the page.
- Same idea elsewhere: `hld/realtime_updates` and `hld/case_studies` (chat).

### Stills
- "4.1": the 64 bits of the message id: 41 for the time, 10 for the shard, 12 for the counter, with two ids of the same millisecond. `hld/` probably has it (unique id generator).
- "4.4": two lines over the group size: counter writes per message (3 for 4 people, 499 for 500) and the cost of the count (flat for the size, up with the unread messages).

### Page faults
- 4.5: the cursor on `global_seq` loses events. See the clip above. A `bigserial` gives the number at the insert, and the order of commits is different. The sync page is then not "everything that happened since I was last here".
- 4.5 against 4.1: `sync_log` uses one global sequence for all conversations. 4.1 refuses exactly that ("single point of write contention").
- 4.1: ids from many servers are not in send order. Each server uses its own clock, so a later message can get a lower id. The page promises exact order and uses the id as the mark for "read" and for the pages. Twitter itself calls the ids roughly sorted. See "Checked sources" 50.
- 4.2, last paragraph: `AND created_at <= :cursor_ts` with the time from the cursor id. `created_at` is `now()` of the database and the id has the time of the generator, which is earlier. Messages just before the cursor can have a later `created_at`, and the filter drops them. Take `created_at` from the id, or add a margin.
- 4.2: the first page of the keyset run shows 1010 to 1006, but the cursor is 1005, from the other run. In this run message 1005 is never shown, which is the fault that the section repairs.
- 4.2: "or the new message arriving before page 1 loads" does not skip a row. Page 1 then has the new message. Only a delete above the position skips.
- Section 2: "a single well-tuned PostgreSQL primary handles the write path comfortably". By the design each message is one message row, one `sync_log` row, and three counter updates. That is about 230,000 row writes a second at the peak, and the read marks come on top. `design_banking_ledger` reserves 64,000 IOPS for 20,000 inserts a second.
- Section 10: "a small fraction of what 23 replica" is for one copy of 72.5 TB. Each streaming replica holds the full database, so it is 24 copies, about 1.7 PB after one year.
- Section 10: 7 years by month are 84 partitions, not 252.
- Section 2: "at most `DAU x avg conversations per user`" updates. The mark moves each time that the user reads new messages, so more than once a day per conversation.
- 4.4 says "a few dozen participants" for the limit of the counter, and section 9 says that 4.4 has about 200.

## case_studies/design_multitenant_saas_database/design_multitenant_saas_database.md

Uses `setting-stays-on-the-connection` (from `connection_pool_management`) for 4.4. This page has the best story for it: tenant A sets its id, tenant B gets the same connection and sees the contacts of A. Also uses `move-tenant-four-steps` (from `hld/`) for 4.11, and `check-new-rows-first-old-rows-later` (from `database_migrations_zero_downtime`) for 4.9.

### Clips

**one-import-takes-the-shared-pool** (B)
- Place: "Noisy-Neighbour Arithmetic" and the war story about the bulk import.
- Idea: a tenant with almost no data can take almost half of the shared connections, and all other tenants wait.
- Rests on: "occupy 40 of those 96 backends"
- Steps: 1 many small tenants and one pool of 96 slots, a few are busy. 2 one tenant starts an import: slot after slot takes its colour. 3 it holds 40. 4 the requests of the others wait in a line, and their time grows from 40 ms to 4.2 seconds. 5 a second view: its part of the rows is 0.07%. 6 start again with a limit per tenant and a small pool for imports. 7 the import runs slower, and the others do not wait.
- Numbers: 96, 40, 0.07%, 40 ms, and 4.2 s from the page.
- Diagram: none on the page.
- Same idea elsewhere: `hld/cell_based_architecture` (`shuffle-shard-bad-tenant`) and `slow-service-takes-all-threads` show the same kind of fault with another repair.

### Stills
- "4.3 Indexing a Shared Multi-Tenant Table": two sorted lists of the same rows. In the list by `last_name` the rows of all tenants with the name Smith are together, and one of them is ours. In the list by `(org_id, last_name)` ours is the only one that the search touches.

### Page faults
- Quadrant chart: the axis goes from a small to a large number of tenants. The 7,000 small tenants are at 0.15 and the 500 enterprise tenants at 0.85, so the axis is the wrong way round. With these points the enterprise group is in "Schema-per-tenant sharded wider" and the mid-market group in "Database-per-tenant". The text says the opposite.
- 4.2: a policy `FOR SELECT` only "leaves INSERT/UPDATE/DELETE completely unprotected". With row security on, a command with no policy is refused for all rows. The writes fail, they are not open. See "Checked sources" 51.
- 4.11: the copy is step 2 and the change stream starts in step 3. A change of a row that was already copied is lost when it comes before the stream starts. The stream position must be taken before the copy.
- Section 8 alert and section 10 trigger: both watch for 85% of `max_db_connections` (50 per instance, 400 in all). `default_pool_size` is 12 per instance, so one user stops at 96 connections, 24% of 400. In the import story the pool is full and the alert is silent. Watch the clients that wait (`cl_waiting`).
- Section 2: the table has 4 users per small tenant (28,000), and the connection sum has "10 users avg" (70,000).
- Section 10: "9,500 tenants sharing 13 clusters". It is 6 clusters with 13 nodes.
- 4.10 code: the schema name uses `org.getId()` before the row is saved. The database makes the id, so it is null there.
- Sections 5 and 8 speak of a table of 70 million rows. Section 2 says that the real number is 14 million and that 70 million is the ceiling.

## case_studies/design_ecommerce_catalog/design_ecommerce_catalog.md

Uses `cache-aside-first-read` (from `database_caching_patterns`) for 4.7, `every-shard-sends-its-top` (from `search_engines`) for deep pages, `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`) for the reindex with an alias, `update-lock-stops-upgrade` and `lost-update-last-item` for the strict stock path, and `two-id-lists-one-walk` (from `search_engines`) for the filter on several attributes.

### Clips

**stock-counter-comes-back-too-high** (A)
- Place: "4.5 Redis Inventory Counters" and the war story "Stale-cache oversell during a flash sale".
- Idea: the fast counter is ahead of the copy in the database. When it is lost and filled again from the copy, units come back that are already sold.
- Rests on: "independently repopulated Redis from a stale PostgreSQL read during a brief"
- Steps: 1 the counter has 500, the database copy has 500. 2 sales come in, the counter goes down at once. 3 after 5 seconds the copy gets the value. 4 more sales: the counter is at 300, the copy still says 400. 5 the counter is lost. 6 a new one starts with the copy: 400. 7 100 units that are sold can be sold again. 8 start again for this product with one locked row in the database: one number, no copy, no way back.
- Numbers: 500 units and 5 seconds from the page. 300 and 400 are an example. In the caption: 340 units oversold.
- Diagram: adds to the flowchart, which shows the two ways but not the fault.
- Same idea elsewhere: `write-back-loses-writes` (from `hld/caching`) is the general case. `hld/case_studies` (flash sale) can use this one.

**old-build-overwrites-new-document** (B)
- Place: "Out-of-order events and the reindex-vs-partial-update call".
- Idea: an old event that comes late must not replace a newer document. A version number on each write stops it.
- Rests on: "a stale retry is rejected rather than clobbering fresher data"
- Steps: 1 the price goes from 10 to 12, two events. 2 the first write to the index fails and waits for a retry. 3 the second one lands: 12. 4 the retry lands: the index says 10, and it stays. 5 start again: each write has a version. 6 the second lands with version 2. 7 the retry comes with version 1: refused, the index keeps 12.
- Numbers: example.
- Diagram: none on the page.
- Same idea elsewhere: `polyglot_persistence_patterns`, `elasticsearch_internals`, and `hld/search_systems`. One clip.

### Stills
- None. The two flows, the stock decision, and the cache steps have diagrams.

### Page faults
- 4.6: the version is `updated_at` of the product. A change of price or stock is in another table and does not move it. Two builds then have the same version, and `EXTERNAL_GTE` accepts both, so an older build can still land last and keep an old price. The version must come from the change log (LSN), or each change must also touch `products.updated_at`.
- 4.6: Debezium writes to `ecommerce.public.products`, but the listener reads `products.events`, `pricing.events`, and `inventory.events`. The sink connector and the Java indexer both write the same index.
- Intuition: Redis is "disposable" and can be flushed at any time. For the stock counter this is what makes the oversell: up to 5 seconds of sales are gone. Section 11 gives "~1s max data loss" for the same case.
- 4.5: PostgreSQL is "source of truth" for the stock, but a job writes the Redis value over it each 5 seconds. A merchant's change in PostgreSQL in that time is lost.
- 4.5: the lock path takes "5-10ms" and gives "1K TPS per product". One row locked for 5 to 10 ms gives 100 to 200 sales a second.
- War story about the disk: the disk "went from 68% to 94%", but the block starts at 95%. The rule "never start a reindex when any node is above ~60%" does not help when the reindex doubles the use: 60% becomes 120%. The limit is about 45%.
- Section 2: 580 change events a second are the merchant updates only. `public.inventory` is in the same stream, so the stock updates come on top (up to 830 a second).
- Section 5: "`products.title` and `inventory.quantity` sit on the same row". They are in two tables.
- First diagram: "Redis L1, 30min TTL". In the code L1 is Caffeine with 60 seconds, and Redis is L2.
- 4.2: `CREATE INDEX ON product_attributes ((attributes->>'weight_kg')::FLOAT)` is a syntax error. The whole expression needs its own parentheses. See "Checked sources" 53.
- 4.9: the weekly query groups by the week of the price change. The units of a later week go to the week in which the price started. Group by `se.sale_date`.

## mongodb_internals/mongodb_internals.md
Uses `newest-ids-hit-one-shard` (from `sharding_and_partitioning`) for the ObjectId shard key and the case study, `log-first-crash-replay` (from `logging_recovery_and_checkpointing`) for journal and checkpoint, `async-failover-loses-commits` and `old-primary-goes-back-to-fork` (from `replication_and_high_availability`) for the `w: 1` rollback, `version-check-retry` (from `concurrency_control_and_locking`) for the write conflict, `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`) for resharding, `ask-all-shards-wait-for-slowest` (from `sharding_and_partitioning`) for a query without the shard key, `read-your-own-write` (from `replication_and_high_availability`) for pitfall 7, and `idle-transaction-blocks-vacuum` (from `postgresql_internals`) for the long transaction that holds old versions.

### Clips
**fixed-log-forgets-the-late-reader** (A)
- Place: "Pitfall 3: the oplog window shorter than the maintenance window" and the oplog block in section 5.
- Idea: the oplog has a fixed size. The oldest entries go when new ones come. A reader that stays away too long comes back and finds that its place is gone.
- Rests on: "The window is a time, not a size" and "It comes back too stale to catch up and needs a full initial sync of 4 TB"
- Steps: 1 a tape with a fixed number of cells, new entries come in at one end. 2 the secondary reads along and keeps a mark at its last entry. 3 the secondary stops for a disk change. The mark stays. 4 the writes go on, the oldest cells fall off. 5 a backfill starts: entries come faster, the tail comes nearer to the mark. 6 the tail passes the mark. 7 the secondary comes back: its next entry is not there. 8 it must copy all 4 TB. 9 a longer tape keeps the mark: it reads on from there.
- Numbers: 50 GB, 15 MB/s, 57 minutes, 3 hours, and 4 TB from the page.
- Diagram: adds to the text block with the window lengths.
- Same idea elsewhere: a change stream consumer on this page (pitfall 4), `document_databases`, `replica-asks-for-the-missing-part` in `redis_internals`. The opposite choice, a log that is kept until the disk is full, is `replication-slot-fills-disk` in `postgresql_internals`.

**lookup-shows-a-later-version** (B)
- Place: "6.11 Change streams"
- Idea: the event says what changed, but the full document is read later. If the document changed again, the event shows the later state.
- Rests on: "majority-committed version of the document, which may be newer than the change"
- Steps: 1 the document has status `paid`. 2 update 1 sets `packed`, update 2 sets `shipped`. 3 two events wait in the stream. 4 the consumer takes event 1 and looks up the document: it reads `shipped`. 5 event 2 also shows `shipped`. The state `packed` was never seen. 6 with post-images, each event carries the document as it was after that change. 7 the consumer sees `packed`, then `shipped`.
- Numbers: none. The states are an example.
- Diagram: none on the page for this.

### Stills
- "Primary-secondary-secondary against primary-secondary-arbiter": two rows of three boxes. Mark who has the data, who votes, and who can confirm a majority write. Then the same rows with one data member down: the first can still confirm, the second cannot.
- "WiredTiger cache by host size" (5.5): the bars in the text block are not to scale. One stacked bar for each host (4, 16, 64, and 256 GB) with the share of the cache and the rest.

### Page faults
- Case study, result table: "3.5 hours" for the oplog window after the fix uses 24 MB/s on one shard (300 GB / 24 MB/s = 12,500 s). After the resharding this load is spread over four shards, so each oplog gets about 6 MB/s and the window is about 14 hours.
- Case study, storage check: the resharding needs 1.05 TB free on each shard, but shard 4 holds 1.6 TB on a 2 TB volume, so it has at most 0.4 TB free. The check fails on the shard that needs the change. The page does not say this.
- All other sums on the page were checked and are right.

## document_databases/document_databases.md
Uses finished clip `raft-election` for the election, `fixed-log-forgets-the-late-reader` (from `mongodb_internals`) for the oplog answers, `read-your-own-write` (from `replication_and_high_availability`) for the causal session, `expired-keys-wait-for-the-sweep` (from `key_value_stores`) for the TTL index, `ask-all-shards-wait-for-slowest` and `newest-ids-hit-one-shard` (from `sharding_and_partitioning`) for shard keys, `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`) for `reshardCollection`, `log-first-crash-replay` (from `logging_recovery_and_checkpointing`) for the journal, and `top-n-keeps-ten-rows` (from `query_execution_and_join_algorithms`) for `$sort` with `$limit`.

### Clips
**small-change-rewrites-the-big-document** (B)
- Place: "Pitfall 1" and the case study in section 14.
- Idea: when a list lives inside one document, each small change writes the whole document, and the document grows until it hits the limit.
- Rests on: "and long before that, every new comment rewrites the whole document"
- Steps: 1 one post document with 3 comments. 2 a comment comes: the whole document is written, a small bar. 3 the list grows: the same small comment, a longer bar. 4 the list grows again: the write bar is nearly the full width. 5 the document reaches the 16 MB line: the insert fails. 6 start again with comments as separate documents. 7 a comment comes: only one small document is written. 8 the bar stays small, whatever the number of comments.
- Numbers: 500 bytes, 33,000 comments, and 16 MB from the page.
- Diagram: none on the page for this.
- Same idea elsewhere: `one-long-entry-moves-all` in `redis_internals` is a near relative.

### Stills
- "The 16 MB limit": two bars against one line at 16 MB. 50,000 entries of 200 bytes make 9.54 MB, 50,000 entries of 350 bytes make 16.69 MB.
- "`$match` early": two funnels, the filter first against the filter last, with the number of documents after each stage. The page gives no numbers, so mark them as an example.
- "Queryable encryption": three equal values in clear text. Deterministic encryption gives three equal codes, random encryption gives three different codes. This shows why only the first can be searched by equality and why it tells more to an attacker.

### Page faults
- Case study and the answer on unbounded arrays: both say that the course document passed 16 MB at about 50,000 enrollments. Section 3 computes 9.54 MB for the same document, with room for 33,886 more. Only the larger 350-byte entry passes the limit at 50,000.
- "Why is `w: majority` alone not enough for read-your-writes": the page names `readConcern: "majority"` on the read path as one of two fixes. A majority read on a secondary can still be older than your write. Only the causally consistent session (or a read from the primary) fixes it. `mongodb_internals` has this right. (See "Checked sources" 54.)
- "one grouped oplog entry at commit" (two places): `mongodb_internals` says that a transaction writes as many oplog entries as it needs. (See "Checked sources" 55.)
- Caption of the architecture diagram: the oplog is "a capped collection that new replicas copy on join". A new replica copies the data first and then follows the oplog.
- The advice for the length of the oplog is 24 hours, 24 to 72 hours, and more than 48 hours in three places. Choose one.

## vector_databases/vector_databases.md
### Clips
**big-hops-then-small-hops** (A)
- Place: "HNSW" in section 4 and the first diagram in section 5.
- Idea: the search starts on a level with few points and long links, comes near the target, and then goes down to levels with more points and short links.
- Rests on: "Search starts at the top layer (few nodes) and greedily navigates toward the query vector"
- Steps: 1 three levels: 2 points, 5 points, 10 points. 2 the query Q comes, the search starts at A on the top level. 3 one long hop: from A to G. 4 no point here is nearer: go down to G on the middle level. 5 look at the neighbours of G: none is nearer, go down. 6 on the bottom level the search opens the neighbours: F, H, then E, I. 7 the list of the best is full. 8 five points come back. Most points were never looked at.
- Numbers: 2, 5, and 10 points and the result G, H, I, F, E from the diagram.
- Diagram: replaces the HNSW flowchart in section 5. Keep the labels of the levels and `ef=50`.
- Same idea elsewhere: `skip-list-express-lane` in `key_value_stores`, `llm/embeddings_and_similarity_search`, `llm/faiss_deep_dive`, `llm/rag_fundamentals/retrieval_methods.md`, `book/ddia_2e/04_storage_and_retrieval`. One clip for all.

**nearest-point-in-the-next-cell** (A)
- Place: "IVF (Inverted File Index)" and "Pitfall 2".
- Idea: the points are in cells. If only one cell is searched, a near point just over the border is never seen.
- Rests on: "true nearest neighbors sitting in an adjacent cluster are simply never examined"
- Steps: 1 points on a plane. 2 each point joins its nearest centre: cells appear. 3 a query comes near a border. 4 only the nearest centre counts: one cell lights up. 5 its points are compared, the best one is found. 6 a nearer point is on the other side of the border: it is missed. 7 open the two nearest cells: the nearer point is found. 8 open more cells: more work, the same answer.
- Numbers: 1 of 100 cells about 70% and 10 of 100 cells about 95%, from "Pitfall 2".
- Diagram: adds to the flowchart, which shows which lists are scanned but not why a point is missed.
- Same idea elsewhere: `llm/faiss_deep_dive`, `llm/embeddings_and_similarity_search`. One clip.

**filter-after-search-leaves-four** (A)
- Place: "Multi-Tenancy in Vector Databases" in section 6.
- Idea: the index gives its best candidates first and the filter comes after, so a strict filter leaves too few rows and no error tells you.
- Rests on: "index is scanned, not before. The index returns its candidates, THEN" and "candidates hnsw.ef_search returns by default, and your LIMIT 10 silently"
- Steps: 1 points of ten tenants in ten colours, one query. 2 the index takes the 40 nearest points. 3 the filter keeps tenant 1: 36 points go. 4 four rows are left, the query asked for 10. 5 no error comes. 6 with the iterative scan the ring grows and takes more points. 7 it grows until ten points of tenant 1 are inside. 8 ten rows come back. 9 an index for each tenant: only the points of tenant 1 are there from the start.
- Numbers: 10%, 40, 4, and 10 from the page.
- Diagram: none on the page for this.
- Same idea elsewhere: `disk_ann_and_filtered_search.md` (post-filter row and first answer), `design_vector_search_platform`, `llm/advanced_rag`. One clip.

**cell-centres-stay-where-they-were** (B)
- Place: the answer on the IVFFlat build in section 12.
- Idea: the centres are chosen once. New data in a new place all goes into one old cell.
- Rests on: "centroids do NOT move"
- Steps: 1 points and four centres. 2 cells of about equal size. 3 new points come in a part of the plane with no centre. 4 all of them join the nearest old cell. 5 this cell is now very long: each search in it is slow. 6 rebuild: the centres are chosen again. 7 the cells are equal again.
- Numbers: none. The points are an example.
- Diagram: none on the page for this.

### Stills
- "Similarity Metrics": the two unit vectors a and b on a circle, with the angle of 50.21 degrees and the straight line of 0.8485 between the tips. Below it a long and a short vector with the same direction: cosine says equal, L2 says far apart.
- "Object-Storage Tier": a line chart, monthly cost against queries per month. The server is flat at $313. S3 Vectors is $2.40 plus $79.6 for each million queries. The lines cross at about 3.9 million.
- "Pitfall 4", chunks: one text as a strip. Fixed cuts go through sentences. Cuts with 20% overlap keep the sentence at the border whole in one chunk.

No clip for product quantization: the vector is cut and coded once, and the flowchart shows this well. No clip for rank fusion: a table of two ranks and one sum is enough, and the mistake in the case study (the missing rank counts as rank 1) can be a table with two columns.

### Page faults
- Section 3 says "OpenAI recommends dot product for normalized embeddings". "Pitfall 1" says "OpenAI recommends cosine similarity". (See "Checked sources" 57.)
- The graph size counts `M` = 16 links for each vector, 128 bytes. HNSW lets a point have `2 x M` links on the bottom level, where all points are, so the graph is about two times larger. (See "Checked sources" 56.)
- "Pitfall 3" and the answer on the build memory: they say that the build needs all vectors in memory and can crash the server. In pgvector the build goes on, more slowly, when the graph does not fit in `maintenance_work_mem`. The two texts also give opposite advice: one says that this setting reduces the memory, the other says to raise it. (See "Checked sources" 58.)
- The size limit of pgvector is different in four places: under 10M for HNSW, "Vectors > 50M" for a dedicated store, "past roughly 100M vectors" in the short answer, and a case study with 50M vectors in one HNSW index. By the page's own 6,272 bytes, this index needs about 314 GB of memory. The case study does not say so.
- "At a few hundred thousand queries a month the object tier costs a few dollars": by the page's own $79.6 for each million, 300,000 queries cost about $24, plus $2.40 for storage.
- "PQ throws dimensions away": every dimension is used to choose the code. Only the precision is lost. The page's own steps say this.

## vector_databases/disk_ann_and_filtered_search.md
Uses `filter-after-search-leaves-four` (from `vector_databases`) for the post-filter row in 4.4 and the first answer.

### Clips
**filtered-walk-has-no-way-on** (A)
- Place: "6.4 The overfiltering trap and its fix"
- Idea: a filter makes most points useless, but the links were drawn for all points. The walk stops at a point whose neighbours are all filtered out.
- Rests on: "node on average -- the walk strands itself before it reaches anything" and "it looks at that neighbor's neighbors too"
- Steps: 1 a graph of points with links, a query, a start point. 2 the walk goes from point to point to the nearest one. 3 a filter comes: most points turn grey. 4 the walk starts again: its next neighbours are all grey. 5 it stops, the result is nearly empty, and no error comes. 6 first repair, before the query: extra links between points with the same label. 7 the walk goes through. 8 second repair, during the query: look past a grey neighbour at its neighbours. 9 the walk goes through, with more steps.
- Numbers: 0.1%, 99.8%, and 67.7% recall at 1% kept, from the page.
- Diagram: none on the page for this. The flowchart in 4.4 names the three choices only.
- Same idea elsewhere: `design_vector_search_platform`, Redis vector sets in `redis_internals`. One clip.

**far-link-survives-the-cut** (A)
- Place: "4.1 DiskANN and the Vamana graph" and "6.2 RobustPrune"
- Idea: each point keeps its nearest neighbour and drops the others that this neighbour already covers. A looser rule lets one far link stay, and the far link makes the way short.
- Rests on: "walk the candidates from nearest to farthest" and "some of the survivors are geometrically distant"
- Steps: 1 one point and six candidates around it. 2 take the nearest: a link. 3 this neighbour is nearer to two others than the point is: they go. 4 take the next one that is left: a link. 5 with `alpha` = 1 only short links are left. 6 from one side of the map to the other this takes many hops. 7 again with a larger `alpha`: a candidate goes only if the neighbour is much nearer to it. 8 one far link stays. 9 the same way now takes a few hops, and each hop is one disk read.
- Numbers: the distances are an example, checked with the rule in 6.2.
- Diagram: adds to the code block in 6.2.

**each-hop-reads-one-block** (B)
- Place: "The two-tier memory layout" in 4.1 and the first diagram in section 5.
- Idea: small codes of all vectors are in memory and tell the search where to go next. Only the points on the way are read from disk.
- Rests on: "number of hops × one random read"
- Steps: 1 memory: a small code for each point. Disk: a block for each point. 2 the search starts at one point and reads its block. 3 the block gives the neighbours. 4 the codes in memory say which neighbour is nearest. 5 read that block. 6 again: codes, choice, one read. 7 after a few reads no neighbour is nearer. 8 the exact vectors from the blocks that were read give the final order. 9 the counter shows: a few reads, all other blocks were never touched.
- Numbers: none on the page for the number of hops. Mark the count as an example.
- Diagram: replaces the text block in section 5, but only after the fault below is corrected.

**deleted-points-stay-as-signs** (B)
- Place: "6.6 Deletes, updates, and why churn argues against a graph index"
- Idea: a deleted point must stay in the graph because other points use it as a way. With many deletes, most hops go through dead points.
- Rests on: "accumulates tombstone hops fastest"
- Steps: 1 a graph, the walk takes 3 hops. 2 one point is deleted: it turns grey, its links stay. 3 the walk still goes through it, but it is not in the answer. 4 many deletes: most points on the way are grey. 5 the same search takes more hops and finds fewer live points. 6 a list for each cell instead: delete takes the entry out of one list. 7 nothing else changes. 8 rebuild the graph: the grey points are gone.
- Numbers: none. The hops are an example.
- Diagram: none on the page for this.
- Same idea elsewhere: tombstones in `storage_engines_internals` and `wide_column_databases`, but there they are in sorted files, not in a graph.

### Stills
- "The byte-budget ladder" (section 5): four bars to scale: 6,144, 1,024, 256, and 32 bytes. Show the first cut as a shorter bar and the next two as a thinner bar, so the two ways to save are easy to tell apart.
- "6.4": a bar chart of recall. Plain graph at 20% kept 62.9%, plain graph at 1% kept 0.1%, extra links 99.8%, second hop 67.7%, with the time below each bar (1.6, 1.6, 1.0, and 4.7 ms).

### Page faults
- 4.1, the diagram in section 5, and the answer on SSD reads say that only the final shortlist costs an SSD read, "not per node visited". The same page says that every hop is a random SSD read and gives "1 SSD read/hop" in section 8. In DiskANN the links are on disk too, so each point that the search opens costs a read. (See "Checked sources" 60.)
- 4.1 and the code comment in 6.2 turn the rule around. The formula discards `p'` when `p` is at least `alpha` times nearer to `p'` than the node is. The text says "not too much closer", and the comment says "not much farther".
- 6.2 says that `alpha` = 1 "collapses toward a plain kNN graph". 4.1 says that it is the diversity rule of NSG, which is not a kNN graph.
- 6.4 explains one measurement with two different mechanisms. If the filter comes after the search, the walk uses all links and cannot be stranded: it only finds too few matches. A stranded walk needs a filter during the walk. (See "Checked sources" 59.)
- 4.4 calls `hnsw.iterative_scan` "really pre-filter's allow-list logic". It is still a filter after the search, in rounds, as the rest of the sentence says.
- 6.1: 54,975,581,389 / 12,416 is 4,427,801, not 4,428,873.
- Section 7: 874 ms against 14 ms is about 62 times, not "a two-order-of-magnitude gap".
- The cost of the second-hop search is "2-4x" in 4.4 and "2x-3x" in sections 8, 9, and 12.

## case_studies/design_vector_search_platform/design_vector_search_platform.md
Uses `filter-after-search-leaves-four` (from `vector_databases`) for 4.2 and pitfall 1, `filtered-walk-has-no-way-on` and `deleted-points-stay-as-signs` (from `disk_ann_and_filtered_search`) for the engine table and 4.7, `setting-stays-on-the-connection` (from `connection_pool_management`) for the `SET app.tenant_id` trap, `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`) for the shadow collection and the change of the embedding model, and `move-tenant-four-steps` (from `hld/cell_based_architecture`) for a tenant that moves to the next tier.

### Clips
**rough-list-then-exact-order** (A)
- Place: "4.5 The quantization ladder, and why binary is never used alone"
- Idea: small codes give a rough order. Take more than you need, read the full vectors of those, and sort again.
- Rests on: "phase 1 only has to get the right documents into the" and "RESCORE those 100-200 candidates against the FULL-PRECISION vectors"
- Steps: 1 a row of vectors becomes a row of short bit codes. All codes fit in memory. 2 a query comes: count the different bits, a rough order appears. 3 cut at the number you need: one truly near vector is just below the line and is lost. 4 cut at three times that number: it is now above the line. 5 read the full vectors of this short list from disk. 6 sort by the exact distance: the vector moves up to near the top. 7 cut again at the number you need: the right ones are in.
- Numbers: 192 bytes against 6,144 bytes, 3 times more candidates, 68% and 97.6% recall, all from the page. Show 4 needed and 12 taken as an example.
- Diagram: none on the page for this.
- Same idea elsewhere: `vector_databases` (binary quantization), `disk_ann_and_filtered_search.md`, `elasticsearch_internals` (BBQ), `graph_databases` (search expansion factor), `llm/faiss_deep_dive`, `llm/rag_fundamentals/retrieval_methods.md`. One clip.

### Stills
- "The memory budget": a bar chart of the six rows in the ladder, monthly cost for two copies: 12,800, 6,670, 3,600, 910, 2,070, and 720 dollars.
- "The tiering decision": two stacked bars. Tenants: 9,100, 2,700, and 200. Chunks: 4%, 46%, and 50%. The smallest group of tenants has half of the data. Correct the first fault below before this is drawn.
- "Worked example, k = 60": three columns (BM25 list, dense list, fused list) with a line for each document from column to column. C is third and fourth and ends first.

### Page faults
- The tier table contradicts itself. 200 tenants with more than 5,000,000 chunks each make more than 1,000 million chunks, but the whole corpus is 200 million and this tier has 100 million (500,000 for each tenant). 2,700 tenants with 50,000 or more chunks each make at least 135 million, but the table gives 92 million (34,000 for each tenant).
- "40-million-document enterprise" (section 1) against "40M-chunk filter" (section 3) and "22M documents" in total (section 2). By the page's own 9 chunks for each document, a tenant with 40M documents has 360M chunks, more than the whole corpus.
- "Hash partitioning by tenant_id already does this for tenant_id": a hash partition holds about 142 tenants, so the filter still keeps only 0.7% of the rows. With `ef_search = 100`, less than one row is left. The partition alone does not fix the problem, the iterative scan does the main work.
- The tier table says "partial index per tenant" for the 9,100 small tenants. Section 4.2 says that such indexes are "Viable for tens, not thousands".
- "query embeddings: 3,000 QPS x ~12 tokens ~ negligible": at the peak rate this is 93 billion tokens in a month, about $1,870 at the page's own price. Even at a third of the peak it is far more than the $85 for the documents.
- 4.5: the saving of "$10,000+/month" for the large tier. By the page's own prices, 100M float32 vectors in two copies cost about $6,140 a month and the binary codes cost about $190, so the saving is about $5,950.
- 4.7: the revocation list is checked only in the dense search. The BM25 arm still returns the revoked document. The page's own rule is that both arms must have the same filter. The list also has a TTL of 24 hours, and the page does not show the delete in the store.

## graph_databases/graph_databases.md
Uses `read-your-own-write` (from `replication_and_high_availability`) for bookmarks, `raft-commit-at-second-answer` (from `consistency_models_and_consensus`) for the write in a cluster, `filter-after-search-leaves-four` (from `vector_databases`) for the filter after a vector search, and `rough-list-then-exact-order` (from `design_vector_search_platform`) for the search expansion factor.

### Clips
**record-number-is-the-address** (A)
- Place: "Neo4j Record Files (aligned format)" and "Index-Free Adjacency" in section 3.
- Idea: a node holds the number of its first relationship, and each relationship holds the number of the next one. The number gives the place in the file, so no search is needed.
- Rests on: "the record ID *is* the" and "Random access by record ID: record offset = ID"
- Steps: 1 two files with equal cells: nodes and relationships. 2 start at the node Alice, her cell says relationship 7. 3 7 times 34 gives the place: jump there. 4 this relationship says: other node 3, next relationship of Alice 12. 5 node 3 times 15: jump to Bob. 6 back to the chain: jump to relationship 12, then to the next friend. 7 the chain ends: all friends are found. 8 the same step with an index: from the root down the tree for each hop. 9 the files grow: the tree gets a level, the jump stays one step.
- Numbers: 15 and 34 bytes from the page. The record numbers are an example.
- Diagram: adds to the flowchart in "Index-Free Adjacency".

**filter-before-the-big-node** (B)
- Place: "Pitfall 2: Supernode problem"
- Idea: the walk grows by the number of neighbours at each hop. The same filter saves the work only if it comes before the large node is opened.
- Rests on: "a `WHERE` clause after the expansion still pays the full 10 billion dereferences and only discards"
- Steps: 1 a small graph, one node has very many links. 2 the walk starts: hop 1 opens all links of the large node. 3 hop 2 opens the links of each of them: the counter goes to 10 billion. 4 the filter comes now: most results go, but the work is done. 5 start again, the filter comes first: 500 are left. 6 hop 2 opens only the links of these 500. 7 the counter stops at 100,500. 8 the answer is the same.
- Numbers: 50 million, 200, 500, and 100,000 from the page.
- Diagram: replaces the flowchart in "Pitfall 2". Keep the two labels "mutual + recent" and the edge counts.
- Same idea elsewhere: plain breadth-first search belongs to `cs_fundamentals/`.

**new-link-goes-into-two-chains** (B)
- Place: the answer on limited write throughput in section 12.
- Idea: one new relationship changes the chains of both end nodes, so many writes to one popular node wait for each other.
- Rests on: "splicing the new relationship record into each node's existing chain"
- Steps: 1 two nodes, each with its chain of relationships. 2 a new relationship record is written. 3 it becomes the first in the chain of node A: the pointer of A moves. 4 the same for node B. 5 the old first records get a pointer back. 6 a second writer also wants node B: it waits for the lock. 7 many writers come to node B: a queue. 8 writers to other nodes go on.
- Numbers: none. The records are an example.
- Diagram: none on the page for this.

### Stills
- "Access Control Graph": the path from Alice to a permission through a group, a parent group, a role, and the project scope. The page has only text for this.
- "GraphRAG": two rows. Indexing: chunks, entities, graph, communities, summaries. Query: local search and global search. The text block has this in one narrow column.

### Page faults
- "at 6 degrees of separation ... the relational equivalent is O(n^6)", and "often O(n^k)" in the first answer. The page's own example shows that both engines walk the same 125,000 paths and that the join only adds a factor of `log n`.
- The example counts one index search for each row that is found (125,000). An index on the user column needs one search for each row that is opened (1 + 50 + 2,500 = 2,551) and then reads the neighbours in order. The count of 22.8 times less work is right only if each friend's row is also fetched by its own search.
- "Pitfall 2", total work: 10,000,000,000 + 50,000,000 is 10,050,000,000, not 10,000,100,000. The reduction is 100,000 times, not 99,504.
- "Pitfall 2" does not say how the walk finds the 500 edges without reading the 50 million. Name the way (start from the other end, or an index on the relationship property).
- Case study, query 1: `length(ring)` is a grouping key. With no ring, the query returns no row, not `false`.
- Case study, result: "ring transactions that span 5+ hops", but the query stops at 5 hops (`*2..5`).
- Case study: one more hop adds 262,144 paths to 37,440. The total is 8 times the old one, not "a 7x jump in total work".
- Relationship record: the four chain fields are "first relationship" and "second relationship" of each node on the page. In the file they are the previous and the next relationship. The property store has fixed-size records with extra stores for long values, and the page calls it variable-length. (See "Checked sources" 61.)
- The permission example puts `SCOPED_TO` on the permission in section 6 and on the role in section 12.

## graph_databases/graph_query_languages.md
### Clips
**start-from-the-smaller-side** (B)
- Place: "Query planning: reorder freedom vs fixed walk order" in section 6.
- Idea: the same question can start from the people of one town or from all skis. The answer is the same, the number of links to walk is not.
- Rests on: "Anchoring on the 200-row side" and "so a traversal that happens to start from a high-cardinality vertex set does that"
- Steps: 1 three columns: people, purchases, products. The question: who in Reykjavik bought skis? 2 start from the products: all skis light up. 3 follow every purchase link back to a person. The counter goes to 400,000. 4 keep only the people in Reykjavik. 5 start again from the people in Reykjavik: 200. 6 follow their purchases: the counter stops at 8,000. 7 keep only the skis. 8 the answers are the same. 9 Gremlin keeps the written order, a planner takes the smaller side.
- Numbers: 200, 5,000, 8,000, and 400,000 from the page. The page must first correct its totals, see below.
- Diagram: replaces the second flowchart, if the three labels with the edge counts stay.
- Same idea elsewhere: `old-row-count-picks-the-wrong-join` in `database_performance_tuning` and the join order part of `sql_query_optimization`. Here it is a graph walk.

### Stills
- "Data-layout alignment": two small graphs side by side. Left: four RDF links around the extra node `ex:order1`. Right: one edge from Alice to the skis with two properties. The text block shows rows only.

No other clip: the page compares syntax, and code side by side shows this.

### Page faults
- The example has 400,000 purchase edges in total. By its own averages, 50,000 products with 80 buyers each make 4 million, and the skis alone (5,000 x 80) would be all 400,000. Change the total.
- "Pitfall 1", its answer, and best practice 10: `ex:follows+` "walks every path of every length, which is combinatorial". SPARQL 1.1 defines `+` and `*` so that each node is reached once, with no count of the ways. The cost grows with the size of the reachable graph, not with the number of paths. (See "Checked sources" 62.)
- "Pitfall 2" says that the cross product has 10,000,000 x 50,000 rows "before the WHERE clause even runs". Section 6 of the same page says that the planner uses the index on `city` first. Then the product is 200 x 50,000, or 10 million rows. It is still wrong, but the number is not 500 billion.
- "the only thing a smart engine can optimize is within a step": this is too strong. Some Gremlin engines do change the order of steps. (See "Checked sources" 63.)
- The shortest-path question is not the same in all languages: the Cypher pattern has no direction, the Gremlin one follows `out` only.
- Case study, result: "certification data is queried live". The design above it runs the query on a schedule and keeps the list in a cache.

## polyglot_persistence_patterns/polyglot_persistence_patterns.md
Uses `outbox-one-commit` (from `distributed_transactions`) for the double write and the outbox, `old-build-overwrites-new-document` (from `design_ecommerce_catalog`) for events in the wrong order, `replication-slot-fills-disk` (from `postgresql_internals`) for the disk pitfall, `n-plus-one-round-trips` (from `sql_query_optimization`) for DataLoader, `ghost-table-catch-up-swap` (from `database_migrations_zero_downtime`) for the new Elasticsearch index with an alias, `burst-waits-in-the-queue` (from `hld/scaling_reads_and_writes`) for the lag calculation in section 3, and `replay-shows-the-past` and `replay-until-caught-up` (from `hld/`) for event sourcing.

### Clips
None of its own. The page puts together ideas that other pages own, and the six flowcharts show the paths well.

### Stills
- "Eventual consistency window": a line chart of the backlog. It grows by 1,000 each second for 225 seconds, stays flat at 225,000 while arrivals equal 5,000, and falls only when fewer events come. Second axis: the lag, 45 seconds at the top.
- "Strangler Fig": a strip of six stages with the share of reads (0%, 1%, 100%) and which store takes the writes in each stage.

### Page faults
- "Debezium replication slot disk fill": the pitfall says that an Elasticsearch consumer that is down for 4 hours fills the disk of PostgreSQL. In the page's own design Kafka stands between them, and the failure diagram says "Messages remain in Kafka". The slot grows only when Debezium or Kafka is down.
- The failure diagram: "Debezium's own buffer survives a Kafka outage". The buffer is a small queue in memory. The changes survive because the replication slot keeps the WAL. (See "Checked sources" 64.)
- `max_slot_wal_keep_size` is given as the fix with no cost. When the limit is reached the slot is lost and the connector needs a new snapshot.
- "Zero-downtime mapping change": the steps copy v1 to v2 and swap the alias. Writes that arrive during the copy go to v1 only and are lost at the swap. The steps need a second write, a replay from Kafka, or a stop of the indexer.
- "Schema changes must be backward-compatible (add fields, do not rename or remove)": the pitfall is about old consumers that read new events. The page's own later answer calls this `FORWARD`. (See "Checked sources" 16.)
- The rollback answer: "replaying ... to reconstruct Database B's state". After the cutover the new writes are in B, so it is database A that has to be brought up to date.
- "the outbox entry persists until the Kafka consumer processes it": the outbox row has no link to the consumer. After it is published, Kafka keeps the event.
- Case study: "Fresh price always available on detail page", but the detail page reads Redis first and the page's own chart gives a worst case of 1,800 seconds.

## case_studies/design_monolith_to_polyglot_migration/design_monolith_to_polyglot_migration.md
Uses `offset-counts-keyset-seeks` (from `sql_query_optimization`) for 4.2, `outbox-one-commit` (from `distributed_transactions`) for 4.4, `trigger-for-new-backfill-for-old` (from `design_10tb_table_migration`) for the copy that runs next to the change stream, `old-build-overwrites-new-document` (from `design_ecommerce_catalog`) for the version guard on each upsert, `read-your-own-write` (from `replication_and_high_availability`) for reads from PostgreSQL while MySQL takes the writes, and `same-key-same-partition` (from `hld/message_queues`) for the order of events.

### Clips
**traffic-moves-and-can-come-back** (A)
- Place: section 3 (the four phases), 4.7, and "Rollback cost by phase" in section 8.
- Idea: reads move to the new database in small steps, writes move last, and at each step the way back stays open until the old database is switched off.
- Rests on: "Gradually increase: 0% -> 1% -> 5% -> 10% -> 25% -> 50% -> 100%" and "any red" and "this is the true point of no return"
- Steps: 1 MySQL takes all reads and writes, PostgreSQL is empty. 2 a copy and a change stream fill PostgreSQL. It gets no traffic, only checks. 3 1% of the reads go to PostgreSQL, then 5%, then 10%. 4 a check goes red: back one step. 5 up again to 50% and 100%, 48 hours at each step. 6 after 14 green days the writes move, and the change stream turns round: PostgreSQL to MySQL. 7 for 4 weeks MySQL follows and can still take over. 8 MySQL is switched off: the way back is gone.
- Numbers: 1%, 5%, 10%, 25%, 50%, 100%, 48 hours, 14 days, and 4 weeks from the page.
- Diagram: adds to the phase flowchart, which draws the same boxes five times.
- Same idea elsewhere: `hld/system_migrations`, `move-tenant-four-steps` in `hld/cell_based_architecture` (one customer, not a share of the reads), `database_selection_framework`, `devops/case_studies/design_zero_downtime_infra_migration.md`. One clip for all.

### Stills
- 4.4, naive double write: a rising line of orders that are missing in PostgreSQL, 550 each day, about 42,000 after 11 weeks, with a mark where the first person noticed.
- Section 2, storage: one bar of 5 TB with the parts that the page gives (145 GB orders, 120 GB events) and the part that it does not explain. See the first fault.

### Page faults
- 145 GB for `orders` and 120 GB for `events` make 265 GB of the 5 TB. The page does not say what the other 4.7 TB is. The dump time uses all 5 TB, but the dump command leaves out `events`, and no step loads the old events into ClickHouse.
- 4.1 and 4.4: the connector captures `orders` directly and also the outbox. Each order then arrives two times by two ways. The page does not say which one the PostgreSQL consumer reads. If `orders` is captured, the outbox is not needed for this.
- 4.4: "The dual-write code kept in the original design (below)" is followed by the read router, which writes nothing. Section 2 still adds 3 to 8 ms to each write for a second write that the design has removed.
- The router calls `mysqlOrderRepo.findById(orderId)` with a `UUID`, but the MySQL table has a `BIGINT` id. The way back needs the `legacy_id`.
- After the cutover new orders are made in PostgreSQL with a UUID and no `legacy_id`. The reverse stream has no `BIGINT` to give to MySQL.
- Cutover steps 2 to 5: the lag must be under 5 seconds, not zero, and MySQL is set to read-only after the writes have moved. The last MySQL writes can arrive after the first PostgreSQL writes. For "no order loss, ever", stop the MySQL writes first, wait for zero lag, then switch.
- The router picks the database at random for each request. In phase 2 one customer can see a new status and then the old one. Choose by customer id.
- War story on the backfill: "9.5s for 40 minutes" and then "90 minutes of degraded checkout latency" for the same event.
- "about 7 months" of both stores: phase 1 starts in week 5, the cutover ends in week 24, and 4 weeks follow. That is 24 weeks, about 5.5 months.

## database_security_and_compliance/database_security_and_compliance.md
Uses `setting-stays-on-the-connection` (from `connection_pool_management`) for the tenant setting in a pooled connection.

### Clips
**backups-still-know-the-name** (B)
- Place: "GDPR/CCPA Right to Erasure" in section 6
- Idea: the row is cleaned today, but each backup from before today still has the name. The data is gone only when the last of these backups has passed its keep time.
- Rests on: "erasure is only complete once the backup retention window (for example 35 days) elapses"
- Steps: 1 a user row with a name, and a row of daily backups that all have it. 2 mark the row as deleted: the name is still there. 3 overwrite the name in the row: the table is clean. 4 the backups still have it. 5 a day passes: a new backup without the name comes in, the oldest one goes out. 6 the days go on, the part with the name gets shorter. 7 day 35: the last backup with the name is gone. 8 someone restores a backup in this time: the name is back, so the clean-up must run again.
- Numbers: 35 days from the page. Show 7 boxes, one for each 5 days. Step 8 is not on the page: add a sentence first or leave the step out.
- Diagram: adds to the flowchart.
- Same idea elsewhere: the erasure case study and the privacy page in `backend/`. One clip.

### Stills
- "Walk one example" (rotation): three bars on a time axis. A password in Git never ends, 30 days, 1 hour.
- "OAuth / OIDC Authentication": a sequence diagram with client, PostgreSQL, identity provider, and validator module. The page has only a table and code.
- "PCI DSS v4.0.1 Requirement 3.5.1.2": a grid. Rows: volume encryption, TDE, column encryption. Columns: stolen disk, copied file, backup, a session with `SELECT`. Mark where the data can be read.

No clip for SQL injection: the two code lines side by side show it.

### Page faults
- Case study, `get_patient_ssn`: the function is `SECURITY DEFINER`, so `current_user` is the owner of the function. The access log has the owner in each row and never the clinician. Use `session_user` or the application's user setting. (See "Checked sources" 66.)
- Case study, same function: the table has `ENABLE` but not `FORCE ROW LEVEL SECURITY`, so the owner is not limited by the policy. A clinician can read the SSN of a patient of another organization. (See "Checked sources" 66.)
- Case study: the requirement is "who accessed which patient records", but the audit role has rights on `clinical_notes` only and the session log is `ddl,role`. A `SELECT` on `patients` leaves no record.
- `pg_hba.conf` example: `host replication ... cert`. The `cert` method works only with `hostssl`. The answer on replication has it right. (See "Checked sources" 65.)
- Section 4, flowchart: the layers are in the wrong order for one request. The secret is used and TLS starts before authentication. The text says that a denied request is "rejected and logged before it ever reaches encryption, audit logging".
- pgAudit pitfall: 50,000 statements each second are 180 million lines an hour. 10 GB an hour would be about 55 bytes for each line, and the page's own sample line is about three times longer.

## database_selection_framework/database_selection_framework.md
Uses `traffic-moves-and-can-come-back` (from `design_monolith_to_polyglot_migration`) and `outbox-one-commit` (from `distributed_transactions`) for the answer about moving from PostgreSQL to a NoSQL database, `read-your-own-write` (from `replication_and_high_availability`) for the payment that was charged twice after an old read, and `skip-locked-workers` (from `design_job_queue_on_postgres`) for the queue row in "PostgreSQL for Everything".

### Clips
**one-workload-pushes-out-the-others** (B)
- Place: "PostgreSQL for Everything: Where It Holds and Where It Breaks" in section 8
- Idea: all workloads share the memory of one server. A large vector index takes the places of the hot order pages, and the orders get slow with no change in their own load.
- Rests on: "the vector index evicting hot pages"
- Steps: 1 a memory with 16 places full of hot order pages, each order read finds its page. 2 the first vector searches come: each walk needs pages from all over the index. 3 they take places, order pages go out. 4 an order read finds nothing and goes to the disk. 5 more searches, most places are vector pages, most order reads go to the disk. 6 the vector index moves to its own server. 7 the order pages come back, each order read finds its page again.
- Numbers: 16 places are `example`. The page gives no hit rate, so the clip shows only places.
- Diagram: none, new.
- Same idea elsewhere: `scan-stays-out-of-hot-pages` (from `mysql_innodb_internals`) shows how one engine stops this for table scans.

### Stills
- Migration question ("leading indicator"): a line that doubles each six months against a flat ceiling. It starts 10 times below, crosses the 5 times mark after 6 months, and touches the ceiling after 20 months. Below it, a bar for the length of the migration.
- "Walk one example" (TCO): two lines against fleet size. The managed premium starts at $6,000 a year and grows with the fleet, the engineer time stays at $62,500. They cross at about ten times the size.
- "Benchmark Traps": one curve of latency against connections with a bend, and a mark at 10 connections where the test ran and at 1,000 where production runs. The page has the words only.

### Page faults
- Scorecard, last paragraph: "weighting scale at 30% and consistency at 10%, and DynamoDB overtakes". It does not. The weights then add up to 90%, and PostgreSQL still leads, 3.75 to 3.35. With the missing 10% on scale or on operations PostgreSQL still leads, 4.05 to 3.85 and 4.15 to 3.85. DynamoDB wins only when the scores change too.
- Same paragraph: "no single scoring judgement flips the outcome". A consistency score of 1 in place of 5 gives PostgreSQL 3.25 and DynamoDB 3.45. The claim is true for a change of one point.
- Section 8: "Read and write ceilings differ by three orders of magnitude". The two numbers on the page are 3.75M and 50,000, a factor of 75. The page also says that the 50,000 is not a measured limit.
- "Annual TCO" chart: the bars are different workloads. DynamoDB has 5 TB and 100M writes a day, CockroachDB has nine nodes in three regions, PostgreSQL has one pair with 2 TB. The chart reads as a comparison of the same job.
- Limit for `pgvector`: "< 10M vectors", "Tens of millions of vectors when the index fits in RAM", and "< 5-10M" in three places.
- "Cassandra / DynamoDB (leaderless, horizontal write scale)". A DynamoDB partition has a leader that takes the writes. (See "Checked sources" 13.)
- High-frequency trading answer: it asks for "strict ACID for position management" and then says that all disk writes are async. A crash can then lose a confirmed trade. `async-commit-loses-the-tail` shows this.
- Case study: "same instance class, scale vertically" says two different things. A larger instance is a change of the instance size.

## case_studies/case_studies.md
None of its own. The page is the index of the 14 case studies: tables, a dependency map, and a table of interview questions. It has no process to show. The dependency map is enough as it is.

### Page faults
- Banking Ledger row and the primitives table: "advisory locks for account-level serialization". The banking ledger page never names advisory locks. It uses `SERIALIZABLE` and `SELECT ... FOR UPDATE` in a fixed order. The only case studies with advisory locks are the job queue, which compares them, and the chat store, which says it has none.
- Social Media Feed row: "with HyperLogLog for unique count". That page never names HyperLogLog. The primitives table gives HyperLogLog to E-Commerce and Feed Storage too, and only the analytics platform uses it.
- Primitives table, "Transactional outbox": Global Multi-Region OLTP is in the list, but the page has no outbox.
- Primitives table, "Replication + RPO=0 failover (Patroni)": the migration page is in the list, but it has no Patroni and no failover.
- Primitives table, "PgBouncer pooling at scale": Multi-Tenant SaaS only. The job queue page also uses PgBouncer.
- Chat Message Store row: "every cursor here" lists three cursors and then says "the same fix applied four times". The case study counts the clustering key as the fourth.

## Same ideas in hld.md
The two lists were made at the same time, so 25 ideas have a clip in both. Build each one only once. Where a row has two names on the right, the second one shows a different part of the same idea.

| In this list | In `hld.md` |
|---|---|
| `raft-commit-at-second-answer` | `raft-write-becomes-safe` |
| `raft-old-and-new-majority` | `two-majorities-at-once` |
| `lost-update-last-item` | `last-item-sold-twice` |
| `version-check-retry` | `version-check-and-retry`, `many-senders-three-tries` |
| `skip-locked-workers` | `workers-skip-locked-rows` |
| `quorum-in-a-partition` | `partition-old-answer-or-none` |
| `two-phase-commit-blocks` | `coordinator-dies-after-votes` |
| `saga-undo-in-reverse` | `saga-undoes-backwards` |
| `outbox-one-commit` | `outbox-one-transaction` |
| `n-plus-one-round-trips` | `one-query-per-row` |
| `ghost-table-catch-up-swap` | `online-table-copy-swap` |
| `read-your-own-write` | `own-write-missing-on-replica` |
| `ask-all-shards-wait-for-slowest` | `slowest-shard-decides` |
| `vector-clock-finds-concurrent-writes` | `vector-clock-conflict` |
| `last-write-wins-clock-skew` | `last-write-wins-clock` |
| `spanner-waits-out-the-doubt` | `commit-waits-for-the-clock` |
| `merkle-tree-finds-the-difference` | `merkle-tree-finds-the-difference` |
| `retries-spread-by-chance` | `retry-storm-with-jitter` |
| `replayed-block-counts-twice` | `crash-before-offset-saved`, `retry-counts-day-twice` |
| `low-number-commits-late` | `cursor-skips-a-late-row` |
| `fixed-log-forgets-the-late-reader` | `bookmark-falls-out-of-the-log` |
| `slot-moves-while-clients-ask` | `moved-or-only-ask` |
| `every-shard-sends-its-top` | `each-shard-sends-its-full-top` |
| `async-failover-loses-commits` | `delete-lost-in-the-failover` |
| `traffic-moves-and-can-come-back` | `no-way-back-after-the-switch`, `old-system-loses-one-route-at-a-time` |


## Checked sources
Read on December 23, 2026. The numbers are the ones used in the faults above. Some numbers are missing because the point was not used.

One planned fault was wrong and is removed: number 42. `temporal_and_bitemporal_data` says that PostgreSQL 19 has no `UPDATE ... FOR PORTION OF`, and the PostgreSQL 19 page for `UPDATE` agrees.

Faults with no number come from the pages themselves: a sum that does not work, or two sentences that do not agree. No outside source was used for them.

- 1, confirmed: Raft paper, section 11: Raft "easily supports batching and pipelining requests". etcd performance page: etcd "batches multiple requests together and submits them to Raft".
- 2, confirmed: PostgreSQL docs, Transaction Isolation: the snapshot is "as of the start of the first non-transaction-control statement in the transaction".
- 3, confirmed: `walreceiver.c`: the receiver writes and flushes the log and then tells the startup process how far it can replay.
- 4, confirmed: RocksDB Tuning Guide: "making the size of level 0 similar to size of level 1". The factor of 10 is for the levels after that.
- 5, confirmed: `xlog.c`, `CalculateCheckpointSegments`: the trigger is `max_wal_size` divided by `1.0 + CheckPointCompletionTarget`.
- 6, confirmed: PostgreSQL docs, Routine Vacuuming: VACUUM "removes dead row versions in tables and indexes".
- 7, confirmed: PostgreSQL docs: `hash_mem_multiplier` has the default 2.0.
- 8, confirmed: PostgreSQL docs, Table Partitioning: pruning can also happen "during execution", for values known at the start of the plan.
- 9, confirmed: PostgreSQL docs, Routine Vacuuming: "This will happen even if autovacuum is disabled."
- 11, confirmed: `buf0flu.cc` and `log0chkp.cc`: a sync flush goes up to a target LSN (`lsn_limit`).
- 12, confirmed: MySQL 8.0 manual, InnoDB Recovery and Change Buffer: changes are merged "as the index pages are read to the buffer pool", when the server is nearly idle, and this can go on after a restart.
- 13, confirmed: DynamoDB paper, USENIX ATC 2022: Multi-Paxos for leader election, and "Only the leader replica can serve write and strongly consistent read requests."
- 14, confirmed: Raft paper, figure 3: the two properties are defined as separate rules.
- 15, confirmed: PostgreSQL docs, Table Partitioning: "up to a few thousand partitions fairly well", and planning gets longer "when more partitions remain after the planner performs partition pruning".
- 16, confirmed: Confluent docs, Schema Evolution: backward allows "add optional fields, remove fields", forward allows "remove optional fields, add fields".
- 17, confirmed: PostgreSQL docs: `pg_attribute` has the column `attmissingval`. ALTER TABLE notes: the default is stored "in the table's metadata, where it will be returned when any existing rows are accessed".
- 18, confirmed: gh-ost `main.go`: no flag `dry-run` and no flag `status-interval`. The help of `--execute` says "Default is noop".
- 19, confirmed: PostgreSQL docs, ALTER TABLE: a non-volatile default needs no rewrite. A volatile default and an identity column rewrite the table.
- 20, confirmed: PostgreSQL docs, Explicit Locking: ROW SHARE "Conflicts with the EXCLUSIVE and ACCESS EXCLUSIVE lock modes".
- 21, confirmed: Spanner docs, Instance configurations: three read-write replicas in three zones, and "if a single-zone failure occurs, your database remains available".
- 22, confirmed: Cockroach Labs, consistency model post: "CockroachDB does not offer strict serializability". It promises no stale reads.
- 23, confirmed: Cassandra docs, CQL SELECT: `LIMIT` is for the query, `PER PARTITION LIMIT` is for each partition.
- 24, confirmed: Cassandra docs, Compaction: `only_purge_repaired_tombstones` has the default false.
- 25, confirmed: CockroachDB docs, ALTER TABLE: the optimizer makes a "uniqueness check" for unique indexes that are split by region, unless `skip_unique_checks` is set.
- 26, confirmed: Prometheus docs, Alerting rules: Prometheus checks the rule at each evaluation. Alertmanager groups and sends.
- 27, confirmed: ClickHouse guide to primary indexes: order the key columns "by cardinality in ascending order". A later key column uses the "generic exclusion search".
- 28, confirmed: DynamoDB docs, global table design: "Global tables using MRSC do not support the transaction APIs."
- 29, confirmed: Redis Sentinel docs: "the quorum is only used to detect the failure", and a failover "only happens with the vote of the majority of the Sentinel processes".
- 30, confirmed: `rdb.c` in Redis 7.4: the file is read as a stream by `rdbLoadRioWithLoadingCtx`. There is no `mmap` call in the file.
- 31, confirmed: Elasticsearch docs, Translog: `flush_threshold_size` "Defaults to 10 GB".
- 32, confirmed in part: Elasticsearch docs, Flattened field: it can "perform simple keyword-style aggregations such as `terms`". The page has no example of an aggregation on one subfield.
- 33, confirmed: Lucene `SmallFloat.java`: the encoding was done by hand for 41, 104, 300, 318, and 1000, and gave the values in the fault.
- 34, confirmed: Elasticsearch docs, Rollover: the target is the "Name of the data stream or index alias to roll over".
- 35, confirmed in part: Elasticsearch docs, Keyword: with no `normalizer`, "the keyword is kept as-is". The docs page does not name the search side.
- 36, confirmed: Elasticsearch docs, kNN query: `num_candidates` "Defaults to 1.5 * k if k is set", and "Cannot exceed 10,000".
- 37, confirmed: `Zstd814StoredFieldsFormat.java` on the main branch: best compression is level 3, 240 KB, 2,048 documents.
- 38, confirmed: Elasticsearch docs, Runtime fields: "you can immediately use it in search requests, aggregations, filtering, and sorting".
- 40, confirmed: Iceberg docs, Spark procedures: `expire_snapshots` removes "data files which are uniquely required by those old snapshots". `remove_orphan_files` is for files that no metadata file names.
- 41, confirmed: `lmdb.h`: `mdb_env_set_mapsize` "may be called at later times if no transactions are active in this process".
- 43, confirmed: HikariCP README: the minimum `maxLifetime` is 30000 ms.
- 44, confirmed: ProxySQL guide to read/write split: rule 1 is `^SELECT.*FOR UPDATE`, rule 2 is `^SELECT`.
- 45, confirmed: PgBouncer docs, SHOW POOLS: `cl_active` is for clients "linked to server connections or are idle with no queries waiting to be processed".
- 46, confirmed: PostgreSQL docs, Monitoring: the view has `relname`.
- 47, confirmed: pgbench docs: `-t` is the "Number of transactions each client runs", `-T` is "Run the test for this many seconds".
- 48, confirmed: PostgreSQL docs: the lock event is `WALWrite` in version 18 and `WALWriteLock` in version 12.
- 49, confirmed in part: The AWS EBS pricing page uses $0.08 per GB-month for gp3 in its example. The price list itself did not load.
- 50, confirmed: Twitter post on Snowflake: the ids are "roughly sorted", in mathematical terms "k-sorted".
- 51, confirmed: PostgreSQL docs, Row Security: with no policy "a default-deny policy is used".
- 53, confirmed: PostgreSQL docs, CREATE INDEX: an expression needs parentheses around it, except for a plain function call.
- 54, confirmed: MongoDB docs, Read Concern "majority": "the most recent data on a node may not reflect the most recent version of the data in the system". The table for causal sessions gives "Read own writes" for majority reads and writes inside such a session.
- 55, confirmed: MongoDB docs, Production Considerations: "MongoDB creates as many oplog entries as necessary".
- 56, confirmed: pgvector `hnsw.h`: `HnswGetLayerM` gives `m * 2` for layer 0.
- 57, confirmed: OpenAI embeddings FAQ: "We recommend cosine similarity." A dot product gives the same value for vectors of unit length.
- 58, confirmed: pgvector `hnswbuild.c`: a notice says that the graph no longer fits and "Building will take significantly more time."
- 59, confirmed: Qdrant article on ACORN, the source of the numbers on the page: "The plain graph collapses as filters tighten." The filter works during the walk.
- 60, confirmed: DiskANN paper: the links and the full vector of a point are in the same disk sector, and the search loads them for each point that it opens.
- 61, confirmed: Neo4j 5.26 `RelationshipRecordFormat.java`: previous and next relationship for each of the two nodes. `PropertyRecordFormat.java`: a fixed `RECORD_SIZE`.
- 62, confirmed: SPARQL 1.1, section 9: this matching "does not introduce duplicates (it does not incorporate any count of the number of ways the connection can be made)".
- 63, confirmed in part: Neptune docs: an optimizer tries "to determine the best execution plan". TinkerPop docs: the `match()` step sorts its patterns while it runs, and one of the strategies is `FilterRankingStrategy`.
- 64, confirmed: Debezium docs, PostgreSQL connector: the queue has 8,192 records by default. Replication slots keep the WAL "even during Debezium outages".
- 65, confirmed: PostgreSQL docs, Certificate Authentication: "only available for SSL connections".
- 66, confirmed: PostgreSQL docs, Session Information Functions: `current_user` changes during a function with `SECURITY DEFINER`.

## Totals
| | Count |
|---|---|
| Pages read | 60 |
| Clips, strength A | 114 |
| Clips, strength B | 82 |
| Ideas that also have a clip in `hld.md` | 25 |
| Stills | 123 |
| Page faults | 324 |

## Files on disk and entries
The section has 62 Markdown files. 60 are content pages and 60 have an entry. Missing: none. Entries with no file: none. `README.md` and `CLAUDE.md` have no entry: one is the index of the section and the other has rules for agents.

| Page | A | B | Stills | Faults |
|---|---|---|---|---|
| `analytical_databases_and_olap/analytical_databases_and_olap.md` | 2 | 2 | 2 | 7 |
| `backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md` | 2 | 2 | 2 | 4 |
| `case_studies/case_studies.md` | 0 | 0 | 0 | 6 |
| `case_studies/design_10tb_table_migration/design_10tb_table_migration.md` | 2 | 1 | 2 | 3 |
| `case_studies/design_banking_ledger/design_banking_ledger.md` | 0 | 2 | 1 | 9 |
| `case_studies/design_chat_message_store/design_chat_message_store.md` | 1 | 1 | 2 | 11 |
| `case_studies/design_data_warehouse_and_semantic_layer/design_data_warehouse_and_semantic_layer.md` | 1 | 1 | 1 | 3 |
| `case_studies/design_dynamodb_single_table_order_service/design_dynamodb_single_table_order_service.md` | 0 | 1 | 2 | 3 |
| `case_studies/design_ecommerce_catalog/design_ecommerce_catalog.md` | 1 | 1 | 1 | 11 |
| `case_studies/design_global_multiregion_oltp/design_global_multiregion_oltp.md` | 5 | 0 | 2 | 4 |
| `case_studies/design_job_queue_on_postgres/design_job_queue_on_postgres.md` | 2 | 1 | 1 | 6 |
| `case_studies/design_metrics_platform/design_metrics_platform.md` | 3 | 1 | 2 | 3 |
| `case_studies/design_monolith_to_polyglot_migration/design_monolith_to_polyglot_migration.md` | 1 | 0 | 2 | 9 |
| `case_studies/design_multitenant_saas_database/design_multitenant_saas_database.md` | 0 | 1 | 1 | 8 |
| `case_studies/design_realtime_analytics_platform/design_realtime_analytics_platform.md` | 3 | 1 | 2 | 8 |
| `case_studies/design_social_media_feed_storage/design_social_media_feed_storage.md` | 1 | 0 | 2 | 8 |
| `case_studies/design_vector_search_platform/design_vector_search_platform.md` | 1 | 0 | 3 | 7 |
| `concurrency_control_and_locking/concurrency_control_and_locking.md` | 3 | 1 | 1 | 1 |
| `connection_pool_management/connection_pool_management.md` | 3 | 1 | 1 | 9 |
| `consistency_models_and_consensus/consistency_models_and_consensus.md` | 5 | 3 | 2 | 4 |
| `data_warehouse_modeling/data_warehouse_modeling.md` | 2 | 1 | 3 | 1 |
| `database_caching_patterns/database_caching_patterns.md` | 0 | 3 | 2 | 6 |
| `database_fundamentals/database_fundamentals.md` | 4 | 2 | 2 | 2 |
| `database_migrations_zero_downtime/database_migrations_zero_downtime.md` | 3 | 2 | 2 | 5 |
| `database_performance_tuning/database_performance_tuning.md` | 0 | 1 | 3 | 5 |
| `database_performance_tuning/wait_events_and_benchmarking.md` | 0 | 0 | 2 | 5 |
| `database_security_and_compliance/database_security_and_compliance.md` | 0 | 1 | 3 | 6 |
| `database_selection_framework/database_selection_framework.md` | 0 | 1 | 3 | 8 |
| `distributed_transactions/distributed_transactions.md` | 3 | 3 | 1 | 3 |
| `document_databases/document_databases.md` | 0 | 1 | 3 | 5 |
| `dynamodb_deep_dive/dynamodb_deep_dive.md` | 1 | 2 | 2 | 2 |
| `elasticsearch_internals/elasticsearch_internals.md` | 2 | 2 | 2 | 16 |
| `embedded_and_edge_databases/embedded_and_edge_databases.md` | 3 | 2 | 2 | 3 |
| `graph_databases/graph_databases.md` | 1 | 2 | 2 | 9 |
| `graph_databases/graph_query_languages.md` | 0 | 1 | 1 | 6 |
| `in_memory_databases/in_memory_databases.md` | 1 | 0 | 1 | 7 |
| `indexing_deep_dive/indexing_deep_dive.md` | 3 | 3 | 4 | 2 |
| `key_value_stores/key_value_stores.md` | 2 | 1 | 2 | 8 |
| `lakehouse_and_table_formats/lakehouse_and_table_formats.md` | 4 | 3 | 3 | 8 |
| `logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md` | 5 | 1 | 1 | 1 |
| `mongodb_internals/mongodb_internals.md` | 1 | 1 | 2 | 3 |
| `mysql_innodb_internals/mysql_innodb_internals.md` | 1 | 1 | 1 | 4 |
| `newsql_and_distributed_sql/newsql_and_distributed_sql.md` | 1 | 0 | 2 | 5 |
| `polyglot_persistence_patterns/polyglot_persistence_patterns.md` | 0 | 0 | 2 | 8 |
| `postgresql_internals/planner_and_parallel_execution.md` | 0 | 3 | 2 | 2 |
| `postgresql_internals/postgresql_internals.md` | 4 | 0 | 2 | 3 |
| `query_execution_and_join_algorithms/query_execution_and_join_algorithms.md` | 7 | 3 | 3 | 1 |
| `redis_internals/redis_internals.md` | 4 | 1 | 5 | 12 |
| `replication_and_high_availability/replication_and_high_availability.md` | 4 | 2 | 2 | 2 |
| `schema_design_and_normalization/schema_design_and_normalization.md` | 0 | 2 | 3 | 5 |
| `schema_design_and_normalization/surrogate_vs_natural_keys.md` | 1 | 3 | 2 | 3 |
| `search_engines/search_engines.md` | 3 | 0 | 2 | 8 |
| `sharding_and_partitioning/sharding_and_partitioning.md` | 2 | 1 | 2 | 4 |
| `sql_query_optimization/sql_query_optimization.md` | 2 | 2 | 2 | 3 |
| `storage_engines_internals/storage_engines_internals.md` | 5 | 3 | 2 | 4 |
| `temporal_and_bitemporal_data/temporal_and_bitemporal_data.md` | 2 | 1 | 2 | 1 |
| `time_series_databases/time_series_databases.md` | 1 | 3 | 3 | 7 |
| `vector_databases/disk_ann_and_filtered_search.md` | 2 | 2 | 2 | 8 |
| `vector_databases/vector_databases.md` | 3 | 1 | 3 | 6 |
| `wide_column_databases/wide_column_databases.md` | 1 | 1 | 3 | 3 |
