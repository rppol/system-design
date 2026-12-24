
## async_cancellation_and_pitfalls/async_cancellation_and_pitfalls.md
**Clips**

- **reserve-the-slot-before-moving-the-message** (A)
  - Heading: 6.2 A cancel-safe `select!` loop
  - Idea: A cancelled `send` takes its message with it, while a cancelled `reserve` leaves the message with the caller.
  - Rests on: "`tx.send(msg)` in a branch loses `msg` if another branch wins."
  - Steps: 1. Fill a channel and move a message from the caller into a waiting `send`. 2. Let the timer win and pull the `send` and its message offscreen. 3. Replay with a reservation request that enters the queue while the message stays with the caller. 4. Let the timer pull only the reservation out. 5. Free a slot and send a new reservation in. 6. Bring the permit back to the caller and move the saved message into the slot.
  - Numbers: One message and one slot for the replay. The flush tick comes from the Kafka case study.
  - Nearest: `full-queue-slows-the-sender`. This shows which object disappears when the wait is cancelled.

**Page faults**

- "Cancellation happens only at `.await`." The page defines cancellation as dropping a future. A future can be dropped before its first poll, so it need never reach an `.await`.

## async_futures_and_pinning/async_futures_and_pinning.md
**Clips**

- **the-future-moves-and-its-pointer-stays** (A)
  - Heading: Why a moved future breaks: the self-reference
  - Idea: Moving a suspended future moves its buffer but leaves its saved pointer aimed at the old address.
  - Rests on: "If that future moves in memory after the first poll, the reference points at the old location."
  - Steps: 1. Poll the future and draw an arrow from its saved slice pointer to its own buffer. 2. Stop at the read with both fields inside the future. 3. Slide the future to a new address and clear the old space. 4. Follow the saved pointer back to the empty space. 5. Replay with `Pin` holding the future in place as the executor comes back to poll it.
  - Numbers: The page moves the future from `0x1000` to `0x8000`. The 1,024-byte buffer moves from `0x1008` to `0x8008`. The pointer keeps `0x1008`.
  - Nearest: `survivors-move-down-and-ids-point-elsewhere`. Here the stale pointer travels inside the same object as the field it points to.

**Page faults**

- "The handler stopped compiling: tonic's generated service needs `Send` futures, and the `Rc` and the `RefMut` were alive across the backend `.await`s." The shown code keeps the `Rc` across the `.await`. The `borrow()` temporary ends at the `let hit` statement, and `borrow_mut()` runs after the `.await`.
- "For a tree walk of 100,000 nodes that is 100,000 allocations." The code boxes each recursive call. With one call per node, the unboxed root leaves 99,999 allocations.
- "Its size is the largest set of locals alive across any one `.await`." The page later includes the state tag in the size and shows `Unresumed { id: u64 }`, which stores data before any `.await`.

## async_runtimes_and_executors/async_runtimes_and_executors.md
**Clips**

- **the-only-wake-hits-a-full-queue** (A)
  - Heading: 6.1 A multi-task executor with `std` only
  - Idea: The example executor can lose a wake when its ready queue is full, leaving a task asleep after its result arrives.
  - Rests on: "A full queue or a stopped executor drops the wake; the task is then never polled."
  - Steps: 1. Move a pending task off the ready queue and leave its waker with a timer. 2. Fill the ready queue with other tasks. 3. Let the timer fire and send the pending task back toward the queue. 4. Drop that wake at the full queue. 5. Drain the queue and show the timer finished with the task still waiting.
  - Numbers: One waiting task, one wake, and two queue slots for the clip. The example takes capacity as an argument.
  - Nearest: `signal-comes-before-the-wait`. Here the task has already registered its waker. The wake reaches a full ready queue and drops there.

**Page faults**

- "The only time a worker sleeps is when every queue is empty." The thread-per-core example says tasks stay on their own core. An idle worker can sleep while another core still has queued work.

## async_runtimes_and_executors/tokio_deep_dive.md
**Clips**

- **half-goes-to-inject-half-goes-to-a-thief** (A)
  - Heading: Overflow and stealing
  - Idea: A full local queue sends a batch to the shared queue, and an idle worker can later take a batch straight from the busy worker.
  - Rests on: "Overflow and stealing both move half a queue at once, so the cost of the shared lock or the atomic handoff is paid once per batch, not once per task."
  - Steps: 1. Bring task 257 to worker A's full local queue. 2. Move tasks 1 through 128 and task 257 to the inject queue. 3. Let other workers drain the inject queue while A is busy. 4. Send idle worker B to A. 5. Slide tasks 129 through 192 from A's queue into B's queue.
  - Numbers: The page gives 256 local slots. Overflow sends 129 tasks to inject and leaves 128 with A. B takes 64 and leaves 64.
  - Nearest: `morsels-for-slow-workers`. This shows both a push into a shared queue and a direct steal from another worker's queue.

- **the-worker-hands-off-its-queue** (A)
  - Heading: 6.3 The blocking pool and `block_in_place`
  - Idea: `block_in_place` keeps the blocking call on its thread and hands the worker's queues to another thread.
  - Rests on: "Before it does, tokio hands the worker's core (its queues and the LIFO slot) to a new thread, so other tasks keep running."
  - Steps: 1. Run two branches of one task on a worker. 2. Start a blocking call in one branch and hold both branches on that thread. 3. Slide the worker queue and LIFO slot to a replacement thread. 4. Run queued tasks on the replacement while the sibling branch waits. 5. Finish the blocking call and let the sibling branch resume.
  - Numbers: Two branches illustrate the page's `join!` example. The scheduler has one LIFO slot per worker.
  - Nearest: `waiting-thread-leaves-its-carrier`. Here the running task stays on its thread and the queued tasks move away.

- **a-deadline-drops-through-the-wheels** (A)
  - Heading: The timer wheel
  - Idea: A timer moves to finer wheels as its deadline nears, then wakes its task at the bottom.
  - Rests on: "Each level is 64 times coarser than the one below, and an entry moves down levels as its deadline approaches."
  - Steps: 1. Put the 10 s timer in slot 2 of level 2. 2. Turn that wheel until 8,192 ms and drop the timer to level 1. 3. Advance to 9,984 ms and drop it to level 0. 4. Advance to 10,000 ms and send the wake from the bottom wheel to the task.
  - Numbers: The example starts at time zero. The page gives 64 slots per level and widths of 4,096 ms, 64 ms, and 1 ms for levels 2, 1, and 0.
  - Nearest: `ring-buffer-goes-round`. This timer moves between rings with different tick widths before it leaves the last ring.

**Page faults**

- "A worker loops: take the LIFO slot task if there is one, else the local queue, else every so often the global queue, else steal, else park on the I/O driver." The queue table says a worker checks inject every `global_queue_interval` ticks or when local work is empty. The periodic check can happen with local work still queued.
- "Before polling a task, the worker sets a budget of 128." The LIFO section says successive LIFO polls share the budget, so each of those polls does not start with 128.

## build_deployment_and_supply_chain/build_deployment_and_supply_chain.md
**Clips**

- **each-audit-bridges-one-version-gap** (A)
  - Heading: 6.9 cargo-vet
  - Idea: A full audit and a chain of delta audits can cover a later crate version, but a missing link breaks that chain.
  - Rests on: "A delta audit reviews only the diff between an audited version and the next one."
  - Steps: 1. Bring three versions of one crate to the gate. 2. Attach the full audit to the first version. 3. Slide a delta audit between the first and second versions. 4. Send the third version toward the gate and stop it at the gap. 5. Fit the second delta into the gap and move the third version through the gate.
  - Numbers: Three illustrative versions, one full audit, and two delta audits. The clip uses the same audit criterion for all three and gives the crate no exemption.
  - Nearest: `approval-on-a-name-covers-unseen-retrains`. Here approval must reach the exact version through a visible chain of reviewed changes.

**Page faults**

- "Same source, same toolchain, same flags, same output bytes." The table in the same section reports different binary hashes with `debug = "line-tables-only"` when only the build path changes.

## case_studies/cross_cutting/memory_budgets_without_a_gc.md
**Clips**

- **freed-buffer-returns-to-its-first-arena** (A)
  - Heading: 6.2 Why glibc RSS climbs with no leak
  - Idea: A task moves to another worker, but its freed buffer goes back to the arena that supplied it.
  - Rests on: "A buffer allocated on thread 3 and dropped on thread 17 goes back to thread 3's arena."
  - Steps: 1. A buffer moves from arena 3 into a task. 2. The scheduler moves the task to worker 17. 3. The task drops the buffer, which returns to arena 3. 4. A new task on worker 17 needs a buffer and gets one from arena 17. 5. The new buffer leaves arena 17 while the free chunk still sits in arena 3.
  - Numbers: Workers 3 and 17 come from the example. The page's 32-core host allows up to 256 arenas at 8 per core.
  - Nearest: `the-worker-hands-off-its-queue`. That clip moves a worker's queues to another thread. This one shows the task move while freed memory returns to its first arena.
- **a-large-free-reroutes-later-buffers** (A)
  - Heading: 6.2 Why glibc RSS climbs with no leak
  - Idea: Freeing a large mapped buffer raises the allocation threshold, so a later buffer of a size that went through `mmap` can go into an arena.
  - Rests on: "When a block between the threshold and 32 MiB is freed, glibc raises the threshold to that size."
  - Steps: 1. A medium buffer goes through the `mmap` gate into its own region. 2. Its region goes back to the kernel when freed. 3. A larger buffer follows that path and raises the gate when freed. 4. Another medium buffer arrives and turns into the arena. 5. Free it into a gap below a live block, where it stays available for reuse.
  - Numbers: The page gives a starting threshold of 128 KiB and a 1 MiB large free. Use 512 KiB for the medium buffer, between those values.
  - Nearest: `one-survivor-pins-the-arena`. That clip shows why free space stays in an arena. This one shows how a prior free changes which path the next allocation takes.

**Page faults**

- "The middle box is allocator-held memory: the live bytes plus the free chunks the allocator keeps for reuse. The outer box is RSS: the middle box plus stacks, the binary, and any memory that never went through the allocator." RSS counts resident pages. The page itself distinguishes a 2 MiB stack reservation from the roughly 64 KiB touched per worker in its example.
- "Alert on `RSS - LIVE`, the allocator-retention line, as well as on RSS." The page's diagram gives a gap of `1,600 - 600 = 1,000 MiB`. Retention is 900 MiB. The other 100 MiB is binary and statics, touched stacks, and memory outside the allocator.
- "Only the top of a heap is returned." The same section gives a second path for glibc allocations. "Allocations of 128 KiB and more start out as separate `mmap` regions, which go back to the kernel on free." The top-of-heap rule needs to be scoped to heap trimming.
- "Drop the permit early and the budget counts bytes that are still in memory." Dropping the permit returns its allowance while the bytes are still live. The budget stops counting those bytes.

## case_studies/cross_cutting/unsafe_review_and_soundness_checklist.md
**Clips**

- **the-lower-bound-runs-out-first** (A)
  - Heading: 10.3 Trusting `size_hint`
  - Idea: An unchecked append treats an iterator's lower bound as a ceiling and writes past the space it reserved.
  - Rests on: "An iterator whose `size_hint` returns `(0, None)` and then yields 1,000 items writes past the allocation."
  - Steps: 1. Start with a full vector and an iterator holding a row of items. 2. The iterator sends its zero lower bound to `reserve`, which adds no slots. 3. The first item leaves the iterator and the unchecked write crosses the vector's edge. 4. Replay with `extend`. 5. The vector makes room before the first item enters.
  - Numbers: `(0, None)` and 1,000 items come from the page. Starting with a full vector makes the first write cross the edge.
  - Nearest: `full-array-doubles`. That clip shows growth when an array fills. This one shows a valid size hint bypassing the check that would trigger growth.

**Page faults**

- "The compiler checks nothing inside the promise." The page's own `byte_at` example puts `get_unchecked` inside the block. The compiler still checks its argument and result types. The block leaves the bounds precondition to the author.
- "An iterator whose `size_hint` returns `(0, None)` and then yields 1,000 items writes past the allocation." The function accepts any `Vec<u32>`. With 1,000 spare slots it stays within the allocation. The write crosses the edge when `capacity() - len()` is less than 1,000.

## case_studies/design_a_fast_developer_tool.md
**Clips**

- **the-file-shrinks-under-the-scan** (A)
  - Heading: 9.2 The `mmap` prototype and the editor that saved mid-read
  - Idea: An editor truncates a file under a mapped reader, while a reader that already copied the bytes can finish its scan.
  - Rests on: "When the truncation landed while `sift` was scanning the map, the access past the new end raised `SIGBUS`, and the language server died."
  - Steps: 1. A mapped reader and a copying reader open the same file. 2. The copying reader moves the bytes into its own buffer. 3. Both scan cursors advance. 4. The editor truncates the file and removes the pages ahead of the mapped cursor. 5. The mapped cursor reaches the missing page and the server stops. 6. The other cursor walks over its private bytes and finishes.
  - Numbers: The page gives about 1 microsecond to copy a 4.5 KB file and about 2 seconds to re-index after a crash.
  - Nearest: `reader-never-sees-half-a-file`. That clip shows publication of a whole file. This one shows truncation removing bytes from under an active mapping.
- **an-equal-parse-stops-the-edit** (A)
  - Heading: 4.9 Server mode: salsa-style incremental recompute
  - Idea: An edit reaches the parser, but the linter reuses its result when the new parse equals the saved parse.
  - Rests on: "If the parse result is equal to the old one, `lint` does not rerun, because none of its inputs changed."
  - Steps: 1. Send a trailing blank line from the editor into the parser. 2. Bring the saved parse and the fresh parse together at the comparison. 3. The two match, so the saved lint result goes back to the editor. 4. Send an edit that changes a token. 5. The parses differ, so the fresh parse goes to the linter and a fresh result comes back.
  - Numbers: The page gives about 80 microseconds to parse a 125-line file and a 30 ms editor budget. The blank line example assumes it leaves the parse result equal.
  - Nearest: `delta-rule-rewrites-one-key-and-leaves-the-rest`. That clip limits which stored entry an update changes. This one reruns an upstream step and stops the change when its output matches.

**Page faults**

- "The read itself is bounded, single-open and UTF-8 checked:" The code's stricter claim is "At most `max` bytes." The call to `take(max + 1)` can read one more byte before it rejects the file.
- "If any field differs, re-lint." The content tier says "A matching content hash is still a hit, and the entry's stat fields are refreshed." It can reuse diagnostics when length or modification time differs.
- "The arena's one trap is retained capacity." The example puts 233,000 lines at "about 56 MiB of nodes at 10 nodes per line" and says "Sixteen workers that each meet one big file hold 900 MiB." At 24 bytes per node, that is 55,920,000 bytes per worker, about 53.3 MiB, or about 853 MiB for 16 workers before spare capacity. The stated figures approximate decimal MB.

## case_studies/design_a_high_performance_l7_proxy.md
**Clips**

- **the-ready-instance-takes-the-request** (A)
  - Heading: 4.2 Request path: a tower stack inside hyper
  - Idea: Move the ready service instance into the request future so its reserved permit travels with it.
  - Rests on: "The tower docs give the fix: `std::mem::replace(&mut self.inner, clone)`, which keeps the instance that is ready and leaves the fresh clone behind."
  - Steps: 1. A permit moves from the limiter to the service that was polled. 2. In the broken path, a clone carries the request into the future while the permit stays on the original. 3. The clone reaches the call with no permit. 4. Replay with the clone moved into the original slot. 5. The ready original carries both the request and its permit into the future.
  - Numbers: The example limits a connection to 256 requests in flight. Follow one permit through one call.
  - Nearest: `reserve-the-slot-before-moving-the-message`. That clip shows what cancellation does to a message. This one shows a permit tied to a particular service instance.
- **the-reaper-takes-the-last-reference** (A)
  - Heading: 4.5 Config reload: `arc-swap`, and where the old snapshot dies
  - Idea: A reaper keeps the old route table until its readers leave, so it can free the table off the request worker.
  - Rests on: "In Rust, the old snapshot is freed by `drop`, on whichever thread drops the last `Arc`."
  - Steps: 1. The config pointer switches to the new table while a request still holds the old one. 2. In the first run, the request releases the last reference and its worker frees the table while tasks queue behind it. 3. Replay the swap and send the old config reference to the reaper. 4. The reaper waits while the reader holds its reference. 5. The reader releases it and the reaper frees the table while the worker takes its next task.
  - Numbers: The page gives a 120 MiB table, about 2 million allocations, and 30 to 45 ms to free them. The first reaper design waits 30 seconds. The retry design waits for sole ownership.
  - Nearest: `one-survivor-pins-the-arena`. That clip shows one live item retaining memory. This one shows a deliberate handoff that changes which thread does the work when the last reference goes away.

**Page faults**

- "The reaper thread takes the swap's reference and holds it for a grace period longer than the longest request (30 s here), then drops it." The same paragraph says a slow request can outlive that grace period and pay for the drop. The 30-second wait alone does not establish which thread frees the table.
- "That gap is fragmentation, and no amount of tuning the code's allocation rate will close it on glibc." The section itself says reducing per-request allocations from 61 to 22 reduces fragmentation. RSS also includes resident memory outside the measured live heap, so the full gap cannot be assigned to fragmentation.

## case_studies/design_a_pyo3_python_extension.md
**Clips**
- **missing-wheel-sends-install-to-the-compiler** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: An empty wheel slot sends one platform through a source build while the other platforms install binaries.
  - Rests on: "Alpine arm64 images fell back to the sdist."
  - Steps: 1. Wheel files slide from build jobs into a platform and ABI grid. 2. The musllinux arm64 slot stays empty. 3. Install requests reach the grid, and matching wheels slide back. 4. The Alpine arm64 request turns toward the source archive, which feeds a Rust compiler. 5. Run the same request with the binary-only gate shut. It stops at the empty slot.
  - Numbers: The release expects 8 platforms × 3 ABIs = 24 wheels. The incident shipped 23. One image build went from 40 seconds to 6 minutes.
  - Nearest: `cold-runner-recovers-the-builder-layer` shows CI recovering a build layer. Here the installer turns a missing release binary into a build on the user's machine.

**Page faults**
- "A release is 8 platforms times 3 ABIs, and a missing cell in that grid reaches the user as a Rust compiler error from an sdist build." The ABI grid shows that GIL builds on 3.15 and 3.16 can still load `cp311-abi3`. The incident also says installs "failed or compiled from source", so even an sdist fallback can succeed.
- "Sixteen shards keep 8 threads from queueing on one lock." The code picks `hash_one(word) % SHARDS`. Eight threads encoding the same word go to the same lock.

## case_studies/design_a_sensor_node_firmware.md
**Clips**
- **stack-grows-out-of-ram** (A)
  - Heading: 4.4 Stack overflow: flip-link and the 64 KB region
  - Idea: Moving the stack below the statics makes the same downward overflow hit the RAM boundary and trigger a reset.
  - Rests on: "flip-link puts the stack below the statics, so an overflow leaves the RAM region and raises a `HardFault`."
  - Steps: 1. Show two memory strips with the same statics and stack in opposite orders. 2. Push task frames and an interrupt frame downward in both strips. 3. In the default layout, push a frame into the timestamp data. 4. In the flipped layout, push the same frame past the RAM boundary. 5. Reset that node and send its saved fault reason to the gateway.
  - Numbers: §4.4 gives 64 KB retained RAM, a 46 KB statics gate, and a 16 KB stack budget. The incident adds a 6 KB local array.
  - Nearest: `the-lower-bound-runs-out-first` shows a write passing a buffer limit. Here the linker moves what lies in the overflow's path, changing corruption into a fault.

- **trial-boot-swaps-the-old-pages-back** (A)
  - Heading: 4.5 Updates: embassy-boot A/B swap with a trial boot
  - Idea: The bootloader saves the old image as it installs the trial image, so a failed trial can swap the old pages back.
  - Rests on: "On reset the bootloader swaps the two partitions page by page, in both directions, and boots the result."
  - Steps: 1. Slide the incoming image into DFU. 2. Use the spare page to save an old ACTIVE page before a new page takes its place. 3. Advance a progress mark in flash after each completed swap step. 4. Cut and restore power, then resume from the flash mark. 5. Boot the trial image and send a test message toward the gateway. 6. When the test fails, reset and swap the saved image back into ACTIVE.
  - Numbers: §4.5 gives 96 ACTIVE pages and 97 DFU pages at 4 KB each. The extra DFU page supports the swap. The progress record uses 8 + 16 × 96 = 1,544 bytes.
  - Nearest: `to-wipe-one-page-move-all-others` moves live data before an erase. Here both images survive the exchange, and a failed trial sends the old image back.

**Page faults**
- "Every task is a `static` whose size the compiler computes, so a RAM overrun is a link error, not a field crash." §4.4 says "Static allocation does not bound the stack." The stack overflow incident shows a run-time RAM overrun.
- "The swap copies 97 pages both ways." The partition map gives ACTIVE 96 pages. DFU's 97th page is workspace, so there are 96 image pages to exchange.
- "The bootloader starts the watchdog with a 5-second timeout (`32768 * 5` ticks of the 32.768 kHz clock) before it jumps to the application, through `WatchdogFlash::start`." The trial code allows 120 seconds for the gateway round trip and shows no watchdog pet during that wait. A reply after 5 seconds needs a pet path the example does not show.

## case_studies/design_a_zero_copy_storage_engine.md
**Clips**
- **only-the-leaf-takes-a-reference-count** (A)
  - Heading: 4.3 Hot-page refcounts: borrow inside, count at the edge
  - Idea: Readers borrow the branch pages together and take a counted reference only for the leaf that leaves the call.
  - Rests on: "Each one must take exclusive ownership of the line from whichever core touched it last."
  - Steps: 1. Send reads from several cores to the same root. 2. Pass the root's cache line from core to core as readers take and release references. 3. Replay the reads with the transaction holding the snapshot. 4. Let the reads pass through the root and branches together. 5. Send each returned leaf guard out with a reference to its own page.
  - Numbers: §4.3 gives 6 pages per read, 32 cores, and 500,000 reads per second. Two updates per read give 1 million atomic operations per second on the root line.
  - Nearest: `two-counters-on-one-line` shows separate counters sharing a cache line. Here all readers update the same counter until branch traversal switches to borrows.

- **the-kernel-keeps-the-buffer-after-cancel** (A)
  - Heading: 4.9 io_uring and owned buffers
  - Idea: Moving the buffer into the I/O operation keeps its address valid after the waiting future is dropped.
  - Rests on: "If the caller drops the future after submission, the borrow ends and the caller can free or reuse the buffer, and the kernel then writes into memory that someone else owns."
  - Steps: 1. Send the buffer address to the kernel. 2. Drop the waiting future and hand the borrowed buffer's slot to a second caller. 3. Let the first read land in that slot. 4. Replay with the buffer moving into the operation. 5. Drop the waiter again, and keep the slot with the runtime until the kernel reports completion. 6. Release the slot for reuse.
  - Numbers: The read example uses one 4,096-byte buffer and a file offset of `page_no * 4096`.
  - Nearest: `borrowed-item-freed-while-still-listed` shows a stale reference after a free. Here a submitted kernel write outlives the waiter, and the ownership transfer delays reuse until completion.

## case_studies/design_an_async_event_ingest_pipeline.md
**Clips**
- **one-paused-partition-keeps-the-poll-loop-moving** (A)
  - Heading: 4.3 Backpressure into a consumer that must keep polling
  - Idea: A full partition queue parks its chunk off the poll loop, and prefetched events that overflow the open chunk go back for replay.
  - Rests on: "If that chunk fills while the partition is paused, the consumer drops it and seeks the partition back to the chunk's `first` offset."
  - Steps: 1. Send chunks from the poll loop into separate partition queues. 2. When partition 17 fills, park its next chunk and pause new fetches for that lane. 3. Keep the poll loop moving through the other lanes. 4. Route prefetched events into partition 17's open chunk. 5. When it fills, discard it and move the read cursor back to its start. 6. When a queue slot opens, send the parked chunk, then fetch the discarded events again.
  - Numbers: §4.3 gives 64 partitions, 63 other lanes, and a 2 MiB limit per paused partition across one parked chunk and one open chunk.
  - Nearest: `full-queue-slows-the-sender` shows backpressure reaching the sender. Here one lane stops fetching while the shared poll loop runs, and prefetched data can take a replay path.

- **receipts-bridge-a-gap-in-the-log** (A)
  - Heading: 4.7 The offset watermark
  - Idea: A receipt covers a range with missing offsets, so once the first upload finishes the cursor can cross the gap and collect the receipts already waiting.
  - Rests on: "A's range ends at 2003, the start of B, so the compacted gap is covered and the watermark can cross it."
  - Steps: 1. Put A, B, and C on an offset strip with empty slots between A and B. 2. Extend A's receipt strip across the empty slots to B's start, as in the diagram. 3. Send B's receipt to the tracker, then C's. Both wait while the cursor stays at 1000. 4. Send A's receipt. 5. Move the cursor across A, B, and C to 3500.
  - Numbers: The diagram gives A `[1000, 2003)`, B `[2003, 3000)`, and C `[3000, 3500)`, with receipts arriving B, C, A.
  - Nearest: `watermark-closes-window` uses a watermark to close a time window. Here a missing receipt holds the cursor, and a tiled offset range carries it across records that never arrive.

- **cancelled-waiter-leaves-the-compression-slot-held** (A)
  - Heading: 4.5 zstd belongs on the blocking pool
  - Idea: A compression job keeps its permit after its waiter is cancelled, so a replacement job waits for the work to end.
  - Rests on: "A permit held by the awaiting future would be released at the drop, and a seventh compression could start while the sixth still runs."
  - Steps: 1. Fill six compression slots. 2. Queue a seventh chunk. 3. Cancel one waiter while its compressor keeps running. 4. Show the wrong path releasing the permit and letting the seventh chunk start. 5. Replay with the permit on the compressor. 6. Release the permit when the job ends and admit the seventh chunk.
  - Numbers: §4.5 gives a cap of 6 jobs and about 4 ms per 1 MiB chunk.
  - Nearest: `cancelled-request-still-runs` shows work surviving cancellation. Here the permit's path determines whether that work still counts against the cap.

**Page faults**
- "A's range ends at 2003, the start of B, so the compacted gap is covered and the watermark can cross it." §4.1 sets `next` to the last event offset plus one. A's last event is 1997, so that rule gives 1998. The shown tracker would stop there because B starts at 2003.
- "A clean shutdown produces no duplicates, because every receipt that exists is committed." In §4.7, B and C have receipts while A is missing, yet the watermark stays at 1000. If shutdown drops A's upload, the final commit cannot cover B or C, and the next owner reads them again.
- "Impact: 23 rebalances in 11 minutes, every one dropped all open objects, the brokers served 46 GiB of re-reads, and lag took 52 minutes to clear instead of the expected 19." With a 300-second poll timeout, serial evictions of successive owners account for at most 2 rebalances in 660 seconds. The other rebalances need another trigger or overlapping timeouts.

## case_studies/design_an_incremental_rust_migration.md
**Clips**
- **rust-handle-goes-to-the-wrong-allocator** (A)
  - Heading: 9. Common Pitfalls & War Stories
  - Idea: A C error path sends a Rust allocation to the wrong heap after Rust switches allocators.
  - Rests on: "When the team later set `#[global_allocator]` to mimalloc in the staticlib, that `free()` handed a mimalloc block to glibc and corrupted the heap."
  - Steps: 1. Send a Rust handle from the shared system heap to the C extension. 2. Run the error path and show `free()` sending the block back to that heap. 3. Switch Rust's allocation path to mimalloc and send another handle to C. 4. Repeat the error path and send the mimalloc block into glibc's heap. 5. Replay with `dp_free`, which sends the block back to mimalloc.
  - Numbers: The incident happened at 25% rollout. The kill switch stayed on for 19 hours.
  - Nearest: `freed-buffer-returns-to-its-first-arena` shows the allocator routing a free back to the right arena after a thread move. Here the caller chooses the free function, and the wrong choice crosses allocator boundaries.

## channels_atomics_and_shared_state/channels_atomics_and_shared_state.md
**Clips**

- **one-sender-keeps-shutdown-waiting** (A)
  - Heading: 10.4 The leftover `Sender`
  - Idea: An empty channel keeps its receiver waiting while the original sender still exists.
  - Rests on: "The function that created the channel kept its own `tx` after handing clones to the producers."
  - Steps: 1. Fan sender clones out from `main` to the producers. 2. Move the last messages through the queue to the receiver. 3. Remove the clones as the producers exit. 4. Leave the receiver waiting at the empty queue while `main` still holds `tx`. 5. Drop `tx` and let the receiver exit.
  - Numbers: Four producers send 1,000 messages each in §6.1, for 4,000 messages and one original sender.
  - Nearest: `dead-run-leaves-the-lock`. Here one surviving sender keeps an empty channel open after all producers exit.

- **only-the-slow-reader-skips** (A)
  - Heading: 6.3 tokio channels
  - Idea: A broadcast ring overwrites old messages, and each receiver skips only the messages it missed.
  - Rests on: "A `broadcast` receiver that falls more than the ring capacity behind gets `RecvError::Lagged(n)` and skips `n` values."
  - Steps: 1. Feed events into the ring while both receivers follow. 2. Pause one receiver and keep the other taking events. 3. Wrap the write head over unread slots. 4. Resume the paused receiver and jump its cursor to the oldest event still in the ring. 5. Align both receivers at the next live event.
  - Numbers: The ring has 256 slots in §6.3. If 258 events arrive while one receiver is paused, it skips 2.
  - Nearest: `full-log-queue-drops-the-oldest`. Here the fast receiver already got the overwritten events, so the gap appears only in the slow receiver's stream.

**Page faults**

- "The §6.12 measurements show a factor of 30 to 100 between the best and worst ways to read the same config value." The slowest `RwLock<Arc<Config>>` run took 148 ns per read. Even the slowest plain atomic run took 0.6 ns, so the gap in that comparison is at least 247 times.
- "The thread-local is per process, so this sketch supports one `Published` per process; arc-swap has no such limit." The page says "Each thread caches the `Arc` it last saw and refreshes it only when the version changes, so the hot path is one `Acquire` load and a thread-local read." Each thread has its own cache slot. That slot lacks a `Published` identity, which is what limits the sketch to one instance.

## closures_and_iterators/closures_and_iterators.md
**Clips**

- **one-call-takes-the-capture** (A)
  - Heading: 6.1 Capture modes and the `Fn` traits
  - Idea: Two `move` closures can own the same kind of value, yet only the one that gives its value away is consumed by the call.
  - Rests on: "Moving a capture out makes it `FnOnce` only."
  - Steps: 1. Move separate `"orders"` strings from two caller frames into two closures. 2. Send a call into the first closure and send its length back, leaving the string inside. 3. Send a second call through the same path. 4. Call the second closure and move its string out to the caller. 5. Show that the second closure has no path for another call.
  - Numbers: `"orders"` is 6 bytes. The read path uses the two calls from `call_fn`, which sum to 12. The example's `call_fn` borrows `name`. The clip adds `move` to show that an owned capture can also be read twice.
  - Nearest: `the-ready-instance-takes-the-request`. Here an owned capture can stay in the closure across repeated calls or leave with the result and consume the closure.

- **the-first-failed-item-stays-for-the-next-reader** (A)
  - Heading: 6.9 Peeking and windows
  - Idea: `take_while` drops the first item it rejects, while `next_if_map` keeps that item for the next read.
  - Rests on: "`peekable` plus `next_if` leaves that item in place."
  - Steps: 1. Feed `125 GOTO 10` into two iterator lanes. 2. Pull `1`, `2`, and `5` into each lane's number parser. 3. Pull the space into each lane. 4. Drop it from the `take_while` lane and hold it in the peek slot in the other lane. 5. Send both remainders to the next reader, with the space leading only in the second lane.
  - Numbers: 3 leading digits and 1 rejected space from the §6.9 input. The remainders are `GOTO 10` and ` GOTO 10`.
  - Nearest: `first-rejected-draft-token-ends-the-cycle`. Here the same boundary item either vanishes or passes intact to a second reader.

## collections_and_strings/collections_and_strings.md
**Clips**

- **a-hit-sends-the-new-key-to-the-heap-and-back** (A)
  - Heading: Counting 400,000 events per second by key
  - Idea: Looking up a borrowed key lets a hit reuse the scratch buffer and sends only a miss to the allocator for a stored key.
  - Rests on: "Format into one reused buffer, look up by `&str`, and allocate only on a miss."
  - Steps: 1. Send a repeated service and endpoint pair into both lanes. 2. In the first lane, allocate a fresh key, find the existing entry, and send the fresh key back to the allocator. 3. In the second lane, send a view from the scratch buffer to the same entry and reuse the buffer. 4. Send an unseen pair to that lane. 5. Copy its bytes from the scratch buffer into a new stored key.
  - Numbers: The case study gives 400,000 events per second and about 40 bytes per stored key. The old path allocates at least once per event. The scratch-buffer path allocates zero times on a hit once the buffer fits.
  - Nearest: `second-load-winner-finds-the-filled-cache`. Here the stored entry is already present, and the wasted allocation is the lookup key itself.

- **the-empty-vector-keeps-the-burst-buffer** (A)
  - Heading: 10.4 Production war stories
  - Idea: A large request grows a reusable buffer, and clearing its contents leaves the allocation live until an explicit shrink.
  - Rests on: "One client sent a 64 MiB request, the buffer grew to 64 MiB, and `clear()` kept it."
  - Steps: 1. Send a large request into one connection's buffer and expand its heap block. 2. Process the request and clear the bytes, leaving the connection attached to the empty block. 3. Repeat on other connections so empty blocks accumulate. 4. Run the shrink after each large request and return the spare capacity to the allocator.
  - Numbers: 64 MiB per large request and a `64 * 1024` byte shrink target from §10.4. The target is 64 KiB.
  - Nearest: `one-survivor-pins-the-arena`. Here the allocation stays live after every element leaves, because the vector keeps its capacity.

**Page faults**

- "every owning collection is a small header on the stack (pointer, capacity, length, maybe a hasher) and a heap block that it alone frees." The empty `Vec` in §6.1 has zero capacity and no heap allocation.
- "That removed every allocation for more than 99% of events." The case gives 400,000 events/s for 60 seconds, or 24 million events, and about 2 million distinct keys. If the window starts empty, those keys require about 2 million first-seen inserts, leaving at most 91.7% allocation-free events. The stated rate needs a warm map or a different workload.

## databases_sqlx_and_diesel/databases_sqlx_and_diesel.md
**Clips**

- **the-compiler-replays-an-old-schema-answer** (A)
  - Heading: 10.2 CI breaks because `query!` cannot reach a database
  - Idea: Offline compilation can accept a query from its saved description after the live database schema stops accepting it.
  - Rests on: "Without the check job, a stale `.sqlx/` file lets a query that no longer matches the schema compile and fail at runtime."
  - Steps: 1. Send a query from `cargo sqlx prepare` to Postgres and save the returned description. 2. Move the saved file into CI. 3. Remove a column used by the query from the live schema. 4. Feed the old description to the offline build and let the query through. 5. Send the query to the live database and return an error. 6. Replay with the live check job and stop the build there.
  - Numbers: One JSON file per query in §5.1. The missing column is an illustrative schema change.
  - Nearest: `cache-key-misses-the-code-change`. Here the SQL text stays the same. A saved schema answer passes compilation, then the same query fails against the live database.

- **rollback-goes-ahead-of-the-next-borrower** (A)
  - Heading: 6.5 Transactions
  - Idea: Dropping a transaction queues a rollback on its connection, so cleanup can finish after the task has gone.
  - Rests on: "`Drop` cannot run async code, so sqlx queues a `ROLLBACK` that runs on the next use of the connection, including when it goes back to the pool."
  - Steps: 1. Move a connection from the pool to the transfer task. 2. Send the debit to Postgres and leave it uncommitted. 3. Cancel the task before the credit and leave `ROLLBACK` on the connection. 4. Return the connection toward the pool and send the rollback to Postgres. 5. Undo the debit and let the next borrower use the connection.
  - Numbers: Two updates in §6.5. The clip cancels after the first and before the second or the commit.
  - Nearest: `cancelled-waiter-leaves-the-compression-slot-held`. Here cancellation adds a rollback to the connection, and the database reverses a write before the next borrower's query.

- **three-column-arrays-pass-the-bind-limit** (A)
  - Heading: 6.6 Batching instead of N+1
  - Idea: A bulk insert puts each column in one bound array, then Postgres joins corresponding elements back into rows.
  - Rests on: "That is 3 binds for any row count."
  - Steps: 1. Feed three-field item rows into two lanes. 2. In the `VALUES` lane, move each field into its own bind slot until the next row will not fit. 3. In the `UNNEST` lane, split the fields into three column arrays. 4. Send the arrays through three bind slots. 5. Join the elements by position at Postgres and insert the rows.
  - Numbers: §6.6 gives 65,535 bind slots and 3 fields per row. `VALUES` fits 21,845 rows exactly. Row 21,846 would need 65,538 binds. The array form uses 3.
  - Nearest: `four-calls-or-one-page-call`. Here both insert forms use one round trip. The visible change is how the fields fit into the bind slots.

**Page faults**

- "The MSRV column matters for libraries: sqlx 0.9.0 and sea-orm 2.0.4 need Rust 1.94, so a crate that depends on them cannot keep an older MSRV." The §4.1 table has no MSRV column.

## embedded_rust_and_bare_metal/embedded_rust_and_bare_metal.md
**Clips**

- **the-host-holds-up-the-motor-interrupt** (A)
  - Heading: 200 µs of jitter from one log line
  - Idea: A full logging buffer stalls a write inside a critical section, so the motor interrupt waits for the host to make room.
  - Rests on: "With RTT in blocking mode the call waited for the host to drain the buffer, and interrupts stayed masked the whole time."
  - Steps: 1. The CPU enters the critical section and shuts the interrupt gate. 2. A log record reaches the full RTT buffer and stops. 3. A motor interrupt reaches the shut gate and waits. 4. The host pulls bytes out of RTT, and the log record moves in. 5. The CPU leaves the section, and the motor interrupt crosses the gate.
  - Numbers: The page gives 20 kHz and 200 µs of jitter. A 20 kHz loop has a 50 µs period, so 200 µs spans four periods.
  - Nearest: `parent-waits-child-waits-pipe-is-full`. Here the blocked write also holds an unrelated hardware interrupt outside the CPU.

- **the-lock-lets-only-higher-interrupts-through** (A)
  - Heading: 6.7 RTIC 2
  - Idea: Taking the `setpoint` lock raises the running task's priority, so the motor interrupt waits while an interrupt above the ceiling can still run.
  - Rests on: "`lock` in the priority-1 task raises the running priority to the highest priority of any task sharing `setpoint` (3), so `control` cannot preempt it inside the lock, while interrupts above priority 3 still run."
  - Steps: 1. A low-priority task takes the lock and raises the interrupt gate to the ceiling. 2. The motor interrupt reaches the gate and waits. 3. A higher interrupt crosses the gate, takes over the CPU, and returns. 4. The low-priority task resumes, releases the lock, and lowers the gate. 5. The waiting motor interrupt crosses and takes over the CPU.
  - Numbers: The page gives task priority 1 and ceiling 3. Use priority 4 as an example above the ceiling.
  - Nearest: `waiting-thread-asks-for-the-lock`. Here the motor interrupt waits before its handler can run, while a higher interrupt passes.

**Page faults**

- "Every microsecond inside it is added latency for every interrupt." In a 200 µs section, a masked interrupt that arrives 150 µs after entry waits 50 µs for the gate to open.
- "These two compile on the host with `std`." The first example gives E0277 because `RefCell<u32>` is not `Sync`.
- "RAM use rose by 2 KB for the second buffer, out of 256 KB." Each frame is 1,024 bytes. The second frame adds 1 KiB. Both static frames together take 2 KiB.

## enums_pattern_matching_and_type_driven_design/enums_pattern_matching_and_type_driven_design.md
**Clips**

- **the-wildcard-sends-bank-transfers-to-card-charging** (A)
  - Heading: A new variant hidden by a wildcard
  - Idea: A wildcard routes a bank-transfer invoice to card charging, while an explicit match stops the build at the missing arm.
  - Rests on: "It compiled, went to the wildcard, and the service tried to charge a card that did not exist for every bank-transfer invoice."
  - Steps: 1. Add a bank-transfer variant to the payment enum in both builds. 2. The wildcard build passes and goes into service. 3. A bank-transfer invoice reaches the match, goes down the wildcard route, and reaches an empty card slot. 4. In the explicit build, the compiler checks each variant against the arms. 5. The new variant reaches a gap, and the build stops before it can take invoices.
  - Numbers: The page adds one variant, `BankTransfer`, and gives no invoice count.
  - Nearest: `first-route-takes-the-payments-page`. Here the same missing route can stop the build before any invoice arrives.

- **the-snapshot-moves-out-of-the-queue-slot** (A)
  - Heading: A 4 KB variant in a hot queue
  - Idea: Boxing the rare snapshot moves its bytes out of the queue slot, so small messages travel through smaller slots too.
  - Rests on: "Boxing the snapshot (`Snapshot(Box<[u8; 4096]>)`) brought each slot down to the size of the largest small variant."
  - Steps: 1. Small control messages enter wide slots and leave most of each slot empty. 2. A snapshot enters and fills the payload space in one slot. 3. On the second pass, the snapshot bytes move into a heap box and its pointer enters the queue. 4. Small messages and snapshot pointers advance through the same narrow slots. 5. The receiver takes the pointer and follows it to the snapshot.
  - Numbers: The page gives 4,096 bytes and 100,000 slots. That much payload space per slot totals 409,600,000 bytes before enum overhead. The page gives no boxed slot size.
  - Nearest: `register-drawer-fits-fewer-blocks`. Here one variant moves its payload out of line, which shrinks the shared slot for every variant.

**Page faults**

- "`Result<u64, String>  24 bytes    [ cap | ptr | len ]                     u64 in String's niche" A `u64` has 2^64 possible values. The capacity niche can mark the variant, but it cannot hold every `u64` value. The payload needs a separate word.

## error_handling_and_panics/error_design_for_libraries_and_applications.md
**Clips**

- **the-response-and-the-error-chain-part-at-the-handler** (A)
  - Heading: 5.2 Where an error changes audience
  - Idea: The handler sends the client a safe response while the original cause and its context go to the log.
  - Rests on: "The response body carries a safe message, and the full chain goes only to the log."
  - Steps: 1. A disk failure leaves storage with its cause and an `Unavailable` kind. 2. The error moves up the call stack and picks up context. 3. At the handler, the kind selects the response status. 4. The full chain goes to the log. 5. A separate response with a safe message goes to the client.
  - Numbers: The mapping table gives HTTP 503 for `Unavailable`.
  - Nearest: `record-walks-up-to-the-parent-logger`. Here the error reaches a fork, and the response and the full chain go to different readers.

**Page faults**

- "An error that borrows its input cannot be boxed, sent to another thread, or wrapped by `anyhow`." The case study uses a box that needs `'static`. A `Box<dyn Error + 'a>` can hold a borrowed error, and a scoped thread can receive one if it is `Send` and the input outlives the scope. `anyhow::Error` still requires `'static`.

## error_handling_and_panics/error_handling_and_panics.md
**Clips**

- **the-guard-unlocks-and-leaves-a-warning** (A)
  - Heading: 6.9 Mutex poisoning
  - Idea: A panic releases the mutex and marks it poisoned, so the next caller gets a warning with the guard and can check the data.
  - Rests on: "The data is still there: `PoisonError::into_inner()` gives you the guard, and `Mutex::clear_poison()` resets the flag."
  - Steps: 1. A worker takes the guard and increments the counter. 2. The worker panics, and unwinding drops the guard. 3. The lock opens, and a poison marker stays on it. 4. The next caller takes the guard out of the error and checks the counter. 5. The caller clears the marker, and the next lock call gets the guard through the normal path.
  - Numbers: The example starts at 0, adds 1 before the panic, and reads back 1.
  - Nearest: `fork-copies-a-held-lock`. Here the lock opens, and the next caller can take the guard and inspect the data.

- **the-second-panic-stops-cleanup** (A)
  - Heading: 10.5 Production war stories
  - Idea: A destructor panics during unwinding, so the process aborts before cleanup reaches the outer frames.
  - Rests on: "During an unrelated panic, the flush fails too, and the second panic aborts the process with \"panic in a destructor during cleanup\"."
  - Steps: 1. The first panic starts in an inner frame. 2. Unwinding reaches the pool guard and starts its destructor. 3. The guard sends a flush to the connection and gets an error back. 4. The error reaches `expect()` and starts a second panic. 5. The process stops with outer frames still waiting for cleanup.
  - Numbers: The page describes two panics. It gives no count for the remaining frames.
  - Nearest: `break-leaves-the-cleanup-for-later`. Here cleanup has started, and a failure inside it ends the process before the rest can run.

**Page faults**

- "The type checker knows which error type each function returns, so a new failure mode is a compile error at every call site that does not handle it." In the case study, the loader returns an error and the caller's `unwrap()` compiles. The worker panics when the error arrives.

## ffi_and_language_interop/ffi_and_language_interop.md
**Clips**

- **the-callback-route-closes-before-the-box-is-freed** (A)
  - Heading: Wrapping a C telemetry SDK that stores callbacks
  - Idea: The SDK keeps calling a heap-owned closure after the setup call returns, and the registration guard closes the callback route before it frees the closure.
  - Rests on: "The guard's `Drop` calls `sdk_off_event` first and then frees the box with `Box::from_raw`, in that order, so the SDK thread cannot call a freed closure."
  - Steps: 1. Rust puts the closure on the heap and sends its pointer and trampoline to the SDK. 2. The setup frame leaves while the SDK keeps the callback route. 3. An event travels from the SDK thread through the trampoline to the closure. 4. The guard calls `sdk_off_event`. New calls stop, and any call already in flight must finish before the box can be freed. 5. Rust frees the box, and later events have no route to it.
  - Numbers: The page gives about 200 events per second. The old callback ran 2 seconds after `wire` returned.
  - Nearest: `the-kernel-keeps-the-buffer-after-cancel`. Here a registration can deliver repeated calls, and teardown must close that route before freeing the target.

**Page faults**

- "So every boundary between Rust and another language goes through the C ABI: `extern "C"` functions, `#[repr(C)]` types, raw pointers and integers." The JNI example uses `extern "system"`. The page says this selects `stdcall` on 32-bit Windows and C elsewhere.

## grpc_with_tonic/grpc_with_tonic.md
**Clips**

- **the-next-hop-gets-only-the-time-left** (A)
  - Heading: 6.6 Forwarding the remaining budget
  - Idea: The handler subtracts time already spent and its reply reserve before it sends a deadline to the next service.
  - Rests on: "The handler reads the header, keeps a reserve for its reply, and sets the rest on the next call:"
  - Steps: 1. A request carries a full time bar from the client to the handler. 2. The database call uses up the front of the bar. 3. The handler cuts a reply reserve from the back. 4. The middle strip travels with the inventory call. 5. Replay with a slower database. The reply reserve no longer fits, and the request turns back before it reaches inventory.
  - Numbers: The example starts with 300 ms. The database takes 120 ms, and the reply reserve is 20 ms. That leaves 160 ms. At 290 ms, only 10 ms remain, which cannot cover the reserve. The helper also requires at least 5 ms for the next call.
  - Nearest: `each-hop-asks-for-a-smaller-token`. Here elapsed work eats into the bar before the handoff, and the next call can be stopped before it starts.

**Page faults**

- "Without that line the inventory call runs with no deadline at all." The page's inventory example says the server still has its own ceiling: "The server never received `grpc-timeout`, so each abandoned call kept a database connection for up to 10 s, the server's own ceiling."

## library_api_design_and_semver/library_api_design_and_semver.md
**Clips**

- **one-crate-turns-off-another-crates-method** (A)
  - Heading: Other incidents in the same family
  - Idea: One crate enables a feature on a shared dependency and removes a method another crate calls.
  - Rests on: "A second crate in the same build turned the feature on, and a third crate that called `https` broke."
  - Steps: 1. Two dependency edges converge on one `Client` build. 2. An `https` call from one crate fits into the method slot. 3. The other crate sends `no-tls` into the shared build. 4. The method slot slides out. 5. The first crate sends the same call and hits the empty slot during compilation.
  - Numbers: Two callers share one dependency build, as in the `no-tls` incident.
  - Nearest: `two-companies-one-cache-key`. Here one caller's feature changes the shared build and removes a method the other caller needs.

**Page faults**

- "None of them change a function signature in the source." The tighter-bound example changes `fn spawn<F: Future>(f: F)` to `fn spawn<F: Future + Send>(f: F)`.
- "A rename is three releases, not one:" The procedure names two releases. Version `1.6.0` adds and deprecates. Version `2.0.0` removes.
- "A default body makes the addition minor." The page's compatibility table lists "Add a trait item with a default" as "Possibly-breaking".
- "After 1.0 each of those additions is itself a major change." The table classifies "Add a private field to a struct that already has one" as "Minor".

## lifetimes_and_the_borrow_checker/lifetimes_and_the_borrow_checker.md
**Clips**

- **the-first-token-blocks-the-second-call** (A)
  - Heading: 10.1 A method that borrows all of `self` for its result
  - Idea: An elided return lifetime ties the first token to the parser, so the second call cannot borrow the parser while that token is live.
  - Rests on: "With an elided `Option<&str>`, rule 3 ties each token to `&mut self` and the second call is E0499 (section 10.1)."
  - Steps: 1. The parser cursor moves past `GET` and sends out a slice. 2. The compiler draws a tether from that slice back to the parser. 3. The second call reaches the parser and hits the live tether. 4. Replay with the explicit return lifetime and anchor the tether to the input buffer. 5. The cursor advances again, and both slices reach the print call.
  - Numbers: Rule 3 and two calls come from the page. In `GET /index HTTP/1.1`, the slices cover byte ranges `0..3` and `4..10`.
  - Nearest: `only-the-leaf-takes-a-reference-count`. Here the return signature determines which object stays borrowed and whether the next mutable call can start.

- **the-short-borrow-cannot-enter-the-static-slot** (A)
  - Heading: 6.5 Variance in practice
  - Idea: A mutable reference to a slot cannot shorten the slot's promised lifetime, because a write could leave a dangling reference there.
  - Rests on: "Without that rule, `hello` would point at freed memory after the block."
  - Steps: 1. The `hello` slot points to a literal outside the inner block. 2. Inside the block, a reference to `world` approaches that slot through `assign`. 3. In a replay where the write is allowed, `world` drops at the block edge and the arrow from `hello` ends at empty space. 4. Rewind and show the compiler stop the write. 5. Send a reference to the literal into the shorter `local` slot. The write passes.
  - Numbers: Two slots, `hello` and `local`, and one inner block come from the example.
  - Nearest: `borrowed-item-freed-while-still-listed`. Here the learner sees the compiler block the write that would create the dangling reference, then allow the write in the other direction.

**Page faults**

- "`T: 'static` is a bound that says `T` holds no non-static borrows, which every owned type such as `String` satisfies." An owned container can hold a local borrow. The table's unqualified `Arc<T>` fails the page's own rule when `T` is a reference to a local.

## macros_declarative_and_procedural/macros_declarative_and_procedural.md
**Clips**

- **the-token-tail-stops-at-the-depth-limit** (A)
  - Heading: 6.5 Recursion and counting
  - Idea: A recursive matcher sends the remaining tokens into a deeper expansion each time, while a flat repetition sends all tokens into sibling expansions.
  - Rests on: "`count!` is a \"tt muncher\": each step consumes one token and recurses."
  - Steps: 1. A row of tokens enters `count!`. 2. The first token becomes `1`, and the tail drops into the next expansion. 3. Repeat until the tail hits the depth limit with tokens left. 4. Send the same row through `count_flat!`. 5. The tokens fan out into sibling `replace_with_unit!` calls, then the unit values join one array.
  - Numbers: The page gives 200 tokens and a default depth limit of 128. The flat form produces 200 units with one outer expansion and one layer of helper calls.
  - Nearest: `open-calls-fill-the-stack`. Here the same token row takes two shapes, a nested chain that hits the limit and a flat row that fits.

**Page faults**

- "`count_flat!` expands in one step into a slice of units whose length is a constant, which has no depth limit." The shown template emits `replace_with_unit!($t)` for each token. Those helper calls need another expansion layer. Input length does not increase that depth.
- "A `macro_rules!` template that names an item without `$crate` works only where it was written." The page's `hashmap!` template uses `::std::collections::HashMap` to reach the same item from the caller's scope.

## modules_crates_and_cargo/editions_toolchains_and_msrv.md
**Clips**

- **the-read-guard-drops-before-else** (A)
  - Heading: 6.4 The `if let` rescope, shown
  - Idea: Edition 2024 releases the temporary read borrow before the `else` branch tries to write.
  - Rests on: "On edition 2024 the `Ref` from `slot.borrow()` drops before the `else` block runs, so `borrow_mut` succeeds."
  - Steps: 1. An empty slot gives a read guard to the `if let` test. 2. The value fails the match, and control moves into `else`. 3. In edition 2021 the guard stays attached, so the write hits it and panics. 4. Replay in edition 2024. The guard drops at the branch edge. 5. The write enters the slot and leaves `7` inside.
  - Numbers: The example starts with `None` and writes `Some(7)`. The two runs use editions 2021 and 2024.
  - Nearest: `deadlock-two-transfers`. Here one path holds the guard that blocks its own write, and the edition moves the release to the branch edge.

- **the-lockfile-skips-the-msrv-choice** (A)
  - Heading: 6.2 `rust-version` and the resolver
  - Idea: A locked dependency bypasses the resolver's MSRV preference until Cargo resolves that dependency again.
  - Rests on: "A committed `Cargo.lock` that already holds a newer dependency stays as it is until you run `cargo update`."
  - Steps: 1. Feed the broad Tokio requirement and the crate's MSRV into a fresh resolver. 2. Send a compatible candidate to the build while the newer candidate stays on the shelf. 3. Replay with a lockfile that already holds the newer candidate. 4. That candidate goes straight to the old compiler and the build stops. 5. Release the locked choice by updating the dependency so it goes through selection again.
  - Numbers: Section 10.3 gives `rust-version = "1.75"`, `tokio = "1"`, and Tokio `1.54.1` with MSRV `1.85`. It gives `~1.53` as the older pin and names no patch version.
  - Nearest: `second-build-pulls-another-library`. Here the lockfile bypasses a version preference that would apply during fresh resolution.

**Page faults**

- "Every item below is `[ed2024]` and stabilized in 1.85." The list includes let chains. Section 6.5 requires Rust `1.88`, three releases after `1.85`.
- "A `#![feature(...)]` attribute compiles only on nightly." The same section gives an exception: "`RUSTC_BOOTSTRAP=1` makes a stable compiler accept feature gates."

## modules_crates_and_cargo/modules_crates_and_cargo.md
**Clips**

- **the-public-path-skips-the-private-module** (A)
  - Heading: 10.1 A `pub` item behind a private module
  - Idea: A public re-export gives the caller a path to the same function through `billing`.
  - Rests on: "The re-export picks the public name."
  - Steps: 1. Send a lookup from `main` into `billing`. 2. Stop it at the private `tax` door with `rate` visible behind it. 3. Run a second path from `billing::tax_rate` to the same `rate` function. 4. Send the lookup down that path and return `20` to `main`.
  - Numbers: `20` comes from `rate()` in both examples.
  - Nearest: `only-the-name-crosses-the-wall`. The same function gains a second path while the original path stays blocked.
- **the-host-feature-crosses-into-firmware** (A)
  - Heading: 14. Case Study
  - Idea: Resolver 1 merges the host build script's `serde/std` request into firmware, while resolver 3 keeps the two builds apart.
  - Rests on: "The firmware's `heapless`-based code shared a build with a build script that enabled `serde/std`, and resolver 1 unified that into the firmware's normal `serde` dependency."
  - Steps: 1. Send the build script and firmware requests toward `serde` on separate lanes. 2. Merge them at one `serde` build and attach the host's `std` piece. 3. Send that output to firmware and stop it at the `no_std` boundary. 4. Replay with two `serde` builds. 5. Send the `std` piece back to the host and let the firmware build pass.
  - Numbers: Resolver `1` and resolver `3` come from the case study. The lanes show its two dependency roles.
  - Nearest: `one-crate-turns-off-another-crates-method`. Here the fix splits host and target feature requests for the same dependency.

**Page faults**

- "It must set `resolver` explicitly." Section 10.3 gives the omitted case: "The resolver is a workspace-wide setting read only from the root, and a virtual workspace without `resolver` uses resolver 1."

## observability_tracing_and_opentelemetry/observability_tracing_and_opentelemetry.md
**Clips**

- **spawn-splits-the-trace-before-sampling** (A)
  - Heading: A payment service that lost its slow traces
  - Idea: Spawned work without a parent span reaches the tail sampler in separate traces, so the sampler can drop the work that explains a slow request.
  - Rests on: "Each became a root trace, so the Collector's latency rule judged them alone and they were fast."
  - Steps: 1. Send a payment request along a timeline. 2. Peel fraud and ledger work off into separate traces at `spawn`. 3. Slide all three traces through the sampler one at a time. 4. Keep the long request and drop the two short traces in this run. 5. Replay with the parent span attached at `spawn` and join both child spans to the request. 6. Send the whole trace through the sampler together.
  - Numbers: The case keeps traces over `500 ms` and `2%` of the rest. Its later ledger span took `310 ms`. A `600 ms` request is an illustrative value above the cutoff.
  - Nearest: `half-a-trace-on-each-gateway`. Here `spawn` creates separate trace IDs before the spans reach a single sampler.

**Page faults**

- "The batch processor exports every 5 seconds and the process ended between exports." The `5,000 ms` setting is the scheduled delay. A full `512`-span batch can trigger export before the timer fires.
- "18% of spans gone, one log line" has no denominator for the full test. For the pause described, `6,000 × 2 = 12,000` spans arrive. With an empty `2,048`-span queue and no drain, `9,952` drop, about `83%` of arrivals during the pause.

## ownership_borrowing_and_raii/ownership_borrowing_and_raii.md
**Clips**

- **the-push-waits-for-the-length-read** (A)
  - Heading: 6.3 Shared xor mutable, NLL and two-phase borrows
  - Idea: `v.push(v.len())` reserves a mutable borrow, lets the length read finish, then activates the borrow for the push.
  - Rests on: "The compiler handles method calls with a two-phase borrow: it reserves the mutable borrow, evaluates the arguments with shared access, and activates the mutable borrow only for the call itself."
  - Steps: 1. Move a reservation from `push` to the edge of the vector. 2. Let `len()` reach the vector through the shared read path. 3. Send `4` back to `push` and close the read path. 4. Move the reservation into the exclusive slot and append `4`. 5. Release the slot when `push` returns.
  - Numbers: The example starts with `[1, 2, 3]` and first appends `4`. The length read returns `4`, so the final vector is `[1, 2, 3, 4, 4]`.
  - Nearest: `the-first-token-blocks-the-second-call`. Here the mutable borrow is already reserved when the shared read starts.
- **the-staged-writes-leave-an-empty-slot** (A)
  - Heading: A transaction guard for an in-memory store
  - Idea: `mem::take` moves the staged writes into commit and puts an empty vector in the field that `Drop` will inspect.
  - Rests on: "The field is left as an empty `Vec`, the destructor sees \"nothing staged\" and stays quiet, and no string is copied:"
  - Steps: 1. Slide two writes into `Txn.staged`. 2. Block a plain move out of the field at compile time. 3. Replay with `mem::take` and slide an empty vector into the field as the full vector moves out. 4. Send the two entries into the store. 5. Run `Drop` and show it reaching the empty field. 6. Replay an early exit and send the still-staged entries to discard.
  - Numbers: Two writes are illustrative. The case specifies zero string copies on commit.
  - Nearest: `the-empty-vector-keeps-the-burst-buffer`. Here the original buffer leaves with its entries and an empty vector takes its place.

**Page faults**

- "Vec and array elements drop front to back." The page spells `Vec` as code: "`Vec` and array elements drop front to back." Array elements have that order. The `Vec` trace in section 6.4 shows one observed order, which `Vec` does not guarantee.
- "The fix is to bind the block result to a local first." In `let x = { &String::from("1234") }.len();`, the block result is a reference. Bind the owned `String` in the outer scope so it lives through the call to `len()`.

## performance_and_zero_cost_abstractions/performance_and_zero_cost_abstractions.md
**Clips**

- **the-dot-product-checks-length-at-the-door** (A)
  - Heading: 6.2 Bounds-check elimination
  - Idea: Taking `&b[..n]` before the dot product moves the check on `b` ahead of the loop.
  - Rests on: "`dot_sliced` shows the general trick: a single `&b[..n]` or `assert!(b.len() >= n)` before the loop gives LLVM the fact it needs."
  - Steps: 1. Feed two rows into `dot_indexed` and send each pair through the `b` bounds check. 2. Shorten `b` and watch the loop stop at the first missing partner. 3. Replay with `dot_sliced` and stop the short row before any pair enters. 4. Restore the full row and pass it through the length check once. 5. Send every pair through the loop without a check on each `b` index.
  - Numbers: Show `3` items in `a` and either `2` or `3` in `b`. These counts are illustrative. The page supplies the single check before the loop.
  - Nearest: `the-lower-bound-runs-out-first`. Here a safe slice check moves the failure ahead of the loop.
- **the-fifth-item-moves-the-inline-array-out** (A)
  - Heading: 6.7 Allocation discipline
  - Idea: A `SmallVec` moves its existing items to the heap when the next item exceeds its inline capacity.
  - Rests on: "`SmallVec<[T; N]>` stores up to N items inline and spills to the heap after that."
  - Steps: 1. Slide four tags into slots inside the value. 2. Bring a fifth tag to the full slots. 3. Allocate a heap buffer and move the first four tags into it. 4. Slide the fifth tag into the heap buffer. 5. Move the `SmallVec` handle and leave the five tags in the heap buffer.
  - Numbers: Use `N = 4` from the page's example of lists with `1 to 4` tags. Item `5` is the first spill.
  - Nearest: `full-array-doubles`. The first move crosses from inline storage to the heap.

**Page faults**

- "A `clone()` in a loop is a real allocation." Section 4.1 lists `Rc` and `Arc` clones as counter increments. Those clones can run in a loop without allocating.
- "An iterator chain, a closure passed to a generic function, a newtype around a `u64` and an `Option<&T>` all compile to the same machine code as the hand-written loop, the direct call, the bare integer and the nullable pointer." Section 6.1 gives iterator chains that can keep extra control flow, including a `chain` whose `next` checks which half it is in on each item.

## profiling_and_benchmarking/profiling_and_benchmarking.md
**Clips**

- **the-stack-walk-loses-the-caller** (A)
  - Heading: 5.2 Why stacks break without frame pointers
  - Idea: A frame-pointer sampler can find the hot leaf but lose its callers when the saved links are missing.
  - Rests on: "With frame pointers each frame stores the previous `rbp`, so the walk is a linked list."
  - Steps: 1. Push the request frames onto the stack until `parse_number` is on top. 2. Land a sample on `parse_number` and follow its saved links back to `handle_req`. 3. Replay the same call with a missing link. 4. Stop the sample's walk at the gap. 5. Drop the full and truncated samples into separate profile trees so only the full tree shows the callers.
  - Numbers: The section 5.2 diagram shows four frames from `handle_req` to `parse_number`.
  - Nearest: `stacks-become-a-flame-graph`. This shows where a caller goes missing before the sample reaches the graph.
- **the-optimizer-empties-the-timed-loop** (A)
  - Heading: 6.7 `black_box` and what the optimizer does to a benchmark
  - Idea: An unused checksum of known input can vanish before timing starts, while `black_box` on both ends keeps the checksum in the timed loop.
  - Rests on: "Wrapping the output stops dead code elimination."
  - Steps: 1. Feed the same known bytes into each loop turn. 2. Send each result to an unused output and remove the checksum from the compiled loop. 3. Run the timer over the empty loop. 4. Replay with the bytes passing through an input `black_box`. 5. Send each checksum through an output `black_box` while the timer runs.
  - Numbers: Section 6.7 uses `1,024` bytes with value `7` and `1,000,000` requested iterations.
  - Nearest: `each-answer-worked-out-once`. Here the compiler can erase the work entirely when no output is used.

**Page faults**

- "Wrapping the input stops constant folding and hoisting." The same section says `black_box` is best-effort. It can help preserve the work that depends on its input, but it cannot guarantee that all folding or hoisting stops.

## rust_vs_cpp_go_java_and_python/rust_vs_cpp_go_java_and_python.md
none

**Page faults**

- `ratio: about 1000x`. The displayed densities give 1,000 ÷ 0.2 = 5,000×.
- `2.0 or more` and `1.3 to 2.0` both include 2.0. The first row says adopt. The second says pilot.

## serde_and_serialization/serde_and_serialization.md
**Clips**

- **the-buffer-replays-and-loses-the-error** (A)
  - Heading: 10.2 `untagged` hides the real error
  - Idea: An untagged payload goes through six variant readers, and the error that explains the failure gets discarded before the caller sees it.
  - Rests on: "The real cause was a timestamp in milliseconds that overflowed the `u32` seconds field of the intended variant."
  - Steps: 1. Feed the payload into a buffer. 2. Replay the buffered value through each variant reader in turn. 3. At the intended reader, send the timestamp to the `u32` field and let it bounce out. 4. Drop each reader's error into a bin and send one generic error back. 5. Replay with a `type` tag that sends the buffer straight to the intended reader. 6. Send the rejected value and expected type back to the caller.
  - Numbers: Section 10.2 gives 6 variants and the timestamp 1,730,851,200,000. The `u32` maximum is 2³² − 1 = 4,294,967,295.
  - Nearest: `engine-tries-every-split-before-it-says-no`. Here the whole buffered value visits different readers, and the tagged path sends the specific error back.

- **an-escape-breaks-the-borrowed-slice** (A)
  - Heading: 6.3 Zero-copy deserialization
  - Idea: A plain string can point into the input, but an escaped string needs storage for the decoded bytes.
  - Rests on: "A borrowed field points into the input buffer."
  - Steps: 1. Slide `abc` and `a\"b` into separate input buffers. 2. Draw a field's pointer over the three plain bytes. 3. On the escaped path, show the backslash sitting inside the span the field wants to borrow. 4. Send that borrow back as an error. 5. On the `Cow` path, move the decoded bytes into a separate allocation and point the field there.
  - Numbers: Illustrative strings. `abc` stays at 3 bytes. `a\"b` takes 4 input bytes and decodes to 3 bytes, excluding the outer JSON quotes.
  - Nearest: `a-hit-sends-the-new-key-to-the-heap-and-back`. Here the input bytes determine whether the result can point into the source or needs a decoded copy.

**Page faults**

- "Any derived type works with any format, with no runtime reflection." Section 6.6 says postcard cannot read types that use `untagged`, internal tags, or `flatten`.
- "An externally or adjacently tagged enum streams." Section 4.2 qualifies the adjacent case with `Streams if the tag comes first`.
- "`&'de str` cannot represent a JSON string with an escape such as `\"` or `é`, because the unescaped text does not exist in the input." The next sentence says a literal UTF-8 `é` has no escape and can be borrowed. An escaped spelling is `\u00e9`.
- "The rule they wrote down: borrow inside one request, own anything that crosses a function or task boundary, and version anything that is stored." Section 6.3 returns a borrowed `Event` across a function boundary. Its input buffer belongs to the caller and stays live.

## smart_pointers_and_interior_mutability/smart_pointers_and_interior_mutability.md
**Clips**

- **the-array-hits-the-stack-before-the-heap** (A)
  - Heading: 6.1 `Box`: recursive types, trait objects and sizes
  - Idea: An unoptimized `Box::new` can overflow the stack while building an array intended for the heap.
  - Rests on: "`Box::new(value)` builds `value` first and then moves it to the heap."
  - Steps: 1. Show an empty heap slot beside a small thread stack. 2. Build the array on the stack as zero bytes flow in. 3. Stop the stack path at its limit before any array reaches the heap. 4. Replay with `vec!` sending the bytes straight to the heap. 5. Pass the boxed-slice handle back to the caller.
  - Numbers: Section 6.1 uses `4 << 20` = 4,194,304 bytes, twice the stated 2 MiB stack size.
  - Nearest: `stack-grows-out-of-ram`. Here the stack limit stays fixed and the array takes a different path.

- **a-weak-link-lets-the-value-drop** (A)
  - Heading: 5.3 A cycle that never frees
  - Idea: Changing one link to `Weak` lets the values in a reference cycle drop, while the last weak handle can hold the dead allocation open.
  - Rests on: "When the strong count reaches zero the value is dropped, but the allocation stays until the last `Weak` also goes."
  - Steps: 1. Give two nodes a local owner each and link them with strong arrows in both directions. 2. Remove both locals and leave both nodes held in place by the arrows. 3. Replay with one arrow changed to `Weak` and add a weak observer outside the pair. 4. Remove the locals again and let the two values fall away as their strong links go. 5. Send the observer's upgrade attempt back empty. 6. Remove the observer and free the remaining allocation.
  - Numbers: Section 6.4 starts each node at 2 strong owners and leaves each at 1 after the locals drop. Section 5.2 gives a 16-byte count header on 64-bit targets.
  - Nearest: `collector-takes-away-the-inside-arrows`. Here one link stops counting as ownership, and the value and its allocation leave at different times.

**Page faults**

- "`Rc` and `Arc` turn it into a directed acyclic graph, where a node has several owners and dies when the last owner lets go." Section 6.4 builds a strong `Rc` cycle. Both nodes keep a strong count of 1 after the local owners drop.
- "Dropping `root` frees it even though `leaf` still points at it." Section 5.2 gives the distinction. The root value drops, and the leaf's weak link keeps the allocation alive.

## testing_fuzzing_and_miri/testing_fuzzing_and_miri.md
**Clips**

- **the-failing-sequence-loses-its-extra-steps** (A)
  - Heading: 14. Case Study
  - Idea: A property test removes operations and replays what remains until one refill on a full bucket still breaks the capacity rule.
  - Rests on: "It shrank one failure to a single `refill` on a full bucket."
  - Steps: 1. Feed a strip of `take`, `advance`, and `refill` cards through the bucket. 2. When tokens spill past capacity, send the strip back to the test runner. 3. Pull cards out and replay the shortened strip. 4. Restore a card if its removal stops the spill. 5. Run the last `refill` card alone and show tokens spilling from the full bucket.
  - Numbers: The case study gives a capacity of 200 tokens and a final failing sequence of 1 operation. The intermediate strips are illustrative.
  - Nearest: `interval-shrinks-to-one-number`. Here a shorter sequence must run again and produce the same failure.

- **the-test-clock-jumps-when-work-stops** (A)
  - Heading: 6.11 Async tests with paused time
  - Idea: When the tasks wait on timers, Tokio jumps the test clock to the next retry instead of waiting for wall time.
  - Rests on: "When every task is waiting on a timer, Tokio jumps the clock forward to the next timer."
  - Steps: 1. Send the first call out at simulated time 0 and bounce it back. 2. Park the task at the 1-second timer. 3. Jump the test clock to the timer and send the second call out. 4. Let it fail and park the task 2 seconds farther along. 5. Jump to simulated time 3 seconds and send the final call out. 6. Return its error while the wall clock has barely moved.
  - Numbers: The test uses 3 attempts and waits of 1 + 2 = 3 simulated seconds.
  - Nearest: `a-deadline-drops-through-the-wheels`. Here the clock jumps to each deadline as soon as the runtime has no work to run.

**Page faults**

- "The Rust compiler removes whole classes of bugs before a test runs: use-after-free, data races, null dereferences and unchecked error paths in safe code." Section 6.6 gives a safe-code counterexample to the last claim. An `unwrap` on a length field can still panic.

## threads_send_sync_and_locks/threads_send_sync_and_locks.md
**Clips**

- **the-writer-stays-out-during-downgrade** (A)
  - Heading: 6.6 `RwLock` and `downgrade` `[1.92]`
  - Idea: An atomic downgrade lets a writer read its own update before a queued writer can change the data.
  - Rests on: "`downgrade` changes the lock from exclusive to shared atomically, so no other writer can get in between the write and the read that follows it."
  - Steps: 1. Let writer A take the write guard and push an item into an empty vector. 2. Queue writer B at the same lock. 3. Show A drop the guard and B enter before A gets a read guard. 4. Send B's item into the vector, then let A read length 2. 5. Replay with A passing directly from the write guard to the read guard. 6. Let A read length 1 while B waits, then let B enter when A drops the guard.
  - Numbers: Illustrative run of `append_and_read` with 2 writers and 1 append each. A sees 1 + 1 = 2 with the intervening write and 1 with the downgrade.
  - Nearest: `readers-first-or-writers-first`. Here the same holder changes access without releasing the lock, so the queued writer gets no opening.

**Page faults**

- "The only way to reach the `T` is through the `MutexGuard` that `lock()` returns, and dropping the guard unlocks." Section 14 calls `counts.into_inner()` to take the map out of the mutex without acquiring a guard.
- "**A panic while a std lock is held poisons it.**" Section 6.5 limits `RwLock` poisoning to a write guard and lists cases where poisoning can be skipped.

## traits_generics_and_trait_objects/monomorphization_vtables_and_dispatch_cost.md
**Clips**

- **small-shells-feed-one-body** (A)
  - Heading: The inner non-generic function
  - Idea: Each input type gets its own small adapter, and the adapters send the same kind of reference into one shared body.
  - Rests on: "The real body is compiled once."
  - Steps: 1. Send six reader types into the compiler. 2. Fan them out into six full copies of the processing body. 3. Replay with the body moved out of the generic function. 4. Send each type through its own small adapter. 5. Merge the adapters' `&mut dyn Read` outputs into one shared body.
  - Numbers: Six reader types and a 300-line body come from “Where the bloat comes from.” The shell pattern comes from `load`.
  - Nearest: `each-append-copies-the-whole-prefix`. Here the full copies give way to per-type adapters that converge on one compiled body.

- **known-vtable-loses-the-detour** (A)
  - Heading: Devirtualization and its limits
  - Idea: LLVM brings the method body into the caller when it can see which vtable the call uses.
  - Rests on: "Devirtualization happens when the coercion to `dyn` and the call meet in one function after inlining."
  - Steps: 1. Send a circle reference down each of two lanes. 2. In `opaque`, follow the vtable pointer to the method slot. 3. Follow that slot to the method and send its result back. 4. In `visible`, pull the known method body into the caller. 5. Send the radius through both multiplies in place.
  - Numbers: Two `fmul` instructions in the measured `visible` IR. One indirect call in `opaque`.
  - Nearest: `the-optimizer-empties-the-timed-loop`. Here the computation stays and the call route disappears.

**Page faults**

- “A generic call lets LLVM inline and vectorize, and a `dyn` call stops both.” The measured `visible` example uses `dyn`, yet LLVM inlines the method and emits two `fmul` instructions.
- “Random type order added 3.5 to 4.5 ns per element for both enum and `dyn`, and sorting the same data by type removed nearly all of it.” The `Box<dyn>` medians give `5.74 - 0.84 = 4.90 ns`. The enum medians give `4.38 - 0.72 = 3.66 ns`.

## traits_generics_and_trait_objects/traits_generics_and_trait_objects.md
**Clips**

- **upcast-swaps-the-vtable-arrow** (A)
  - Heading: Trait upcasting `[1.86]` and downcasting with `Any`
  - Idea: A plugin reference keeps pointing at the same object as its vtable changes, then a successful downcast returns a typed reference to that object.
  - Rests on: "Since 1.86 a `&dyn Plugin` coerces to `&dyn Any` because `Any` is a supertrait."
  - Steps: 1. Send the data arrow from `&dyn Plugin` to `Metrics`. 2. Send its second arrow to the `Plugin` vtable. 3. At the upcast, keep the data arrow in place and route the second arrow to the `Any` vtable. 4. Send the `Metrics` type check through `Any`. 5. Return a typed reference to the same object and read its count.
  - Numbers: Two pointer fields from the page's memory diagram. The `Metrics` example supplies count `7`.
  - Nearest: `the-public-path-skips-the-private-module`. Here a live reference changes its dispatch table and can recover its concrete type.

- **backend-call-returns-a-second-dispatch-table** (A)
  - Heading: 14. Case Study
  - Idea: A call through the store's vtable returns a boxed future with its own vtable for polling.
  - Rests on: "`BoxFuture<'a, T>` is one concrete type for every implementor, so each method has one vtable entry."
  - Steps: 1. Send `get` to the selected store through the store vtable. 2. Move the backend's future into a pinned heap box. 3. Send the boxed handle back to the handler. 4. Move the task holding that handle to another worker. 5. Follow the future's vtable to poll it and deliver the result to the handler.
  - Numbers: Three backend choices in the case study. One heap allocation per `get` or `put`.
  - Nearest: `the-ready-instance-takes-the-request`. Here the service call hands off to a second vtable for polling, with the future body fixed in place as the task moves.

**Page faults**

- “You may implement a trait for a type only if the trait or the type is local to your crate (E0117).” The page also gives the allowed `impl From<MyType> for Vec<u8>`. Both `From` and `Vec<u8>` are foreign. The local type is a trait argument.

## unsafe_rust_and_undefined_behavior/unsafe_rust_and_undefined_behavior.md
**Clips**

- **the-two-models-remove-different-borrows** (A)
  - Heading: Stacked Borrows: one place, one stack of permissions
  - Idea: Stacked Borrows removes `a` when `b` is created, while Tree Borrows disables `b` when `a` writes.
  - Rests on: "It reports the error one line later, at the write through `b`, because the write through `a` disabled `b`."
  - Steps: 1. Send `p` to the same cell in both lanes. 2. Put `a` above `p` in the stack and below `p` in the tree. 3. Create `b`, pushing `a` out of the stack and adding a sibling in the tree. 4. Send the write through `a` to both lanes. 5. Stop it at the stack and let it reach the cell in the tree, disabling `b`. 6. Send the write through `b` to the tree and stop it at the disabled branch.
  - Numbers: One `u32` cell, one raw pointer, and two mutable reborrows from the page's example.
  - Nearest: `the-first-token-blocks-the-second-call`. Here both reborrows are created, and the models reject different writes.

- **unwinding-reaches-slots-the-writer-never-filled** (A)
  - Heading: 10.5 `set_len` before the writes, and a panic in between
  - Idea: A panic sends vector cleanup through empty slots when the vector claims its full length before the writes finish.
  - Rests on: "When the closure panicked on bad input, unwinding dropped the `Vec`, which ran destructors on `n` uninitialized elements."
  - Steps: 1. Reserve four slots and put all four inside the vector's length marker. 2. Move two values into the first two slots. 3. Stop the third write with a panic. 4. Send cleanup across the claimed range until it reaches an empty slot. 5. Replay with a guard that moves the length marker back to the two written slots before cleanup. 6. Drop only those two values.
  - Numbers: The page uses `n`. Four slots and two completed writes illustrate `n - 2 = 2` unwritten slots.
  - Nearest: `the-lower-bound-runs-out-first`. Here cleanup reaches unwritten slots inside the allocation. The writes stay in bounds.

**Page faults**

- “When the closure panicked on bad input, unwinding dropped the `Vec`, which ran destructors on `n` uninitialized elements.” After `k` successful writes, only `n - k` slots are uninitialized.
- “Creating `b` from `p` invalidates `a`.” That code comment describes Stacked Borrows. The page's Tree Borrows account says the write through `a` succeeds and disables `b`.

## web_services_axum_tower_and_hyper/web_services_axum_tower_and_hyper.md
**Clips**

- **streamed-chunks-pass-the-extractor-limit** (A)
  - Heading: 6.2 A production router
  - Idea: A handler that reads frames directly bypasses the extractor's body limit, while a request body layer counts those frames.
  - Rests on: "It does not apply to a body you stream yourself with `Body::poll_frame`; use tower-http `RequestBodyLimitLayer` when you stream."
  - Steps: 1. Send three frames with no declared total length into the extractor lane. 2. Collect the first two and reject the body when the third crosses the cap. 3. Replay through a handler that reads frames directly and pass all three to it. 4. Put the request body limit layer in that lane. 5. Pass the first two frames to the handler and stop the third at the layer.
  - Numbers: The page sets `256 * 1024` bytes. Three illustrative 100 KiB frames reach 200 KiB after two and 300 KiB after three.
  - Nearest: `middleware-reads-the-body-and-the-handler-waits`. Here the handler can receive early frames before the body layer stops a later frame.

**Page faults**

- “An explicit 25 s drain deadline turned that into a clean abort of one connection.” The shown `handle.abort()` targets the server task. The code has no handle for the long-poll connection.
- “Shutdown got a 25 s drain deadline, the readiness probe failed 5 s before the accept loop stopped, and `terminationGracePeriodSeconds` stayed at 30.” If the readiness lead runs inside the grace period, `5 + 25 = 30 s`. That leaves no margin before SIGKILL.
- “Timed-out requests produced no span and no latency metric, and the dashboard showed a healthy p99 during an outage.” An outer timeout can drop the inner response future before `TraceLayer` records completion. The inner trace service has already received the request and created its span.

## webassembly_and_wasi/webassembly_and_wasi.md
**Clips**

- **the-offset-comes-back-before-the-bytes-go-in** (A)
  - Heading: 6.2 The raw ABI under the bindings
  - Idea: The guest allocates the buffer, and the host uses the returned offset to fill it before calling the guest again.
  - Rests on: "The host calls `buf_alloc`, writes the bytes into linear memory at the returned offset, calls `checksum`, and then calls `buf_free`."
  - Steps: 1. Send the length from the host to `buf_alloc`. 2. Allocate a range in guest memory and send its offset back. 3. Copy the host bytes into that range. 4. Send offset and length to `checksum` and bring the result back. 5. Send the same pair to `buf_free` and release the range.
  - Numbers: Each offset and length is 32 bits on `wasm32`. `checksum` returns one `u32`.
  - Nearest: `only-the-name-crosses-the-wall`. Here the offset returns first, the payload moves into the range it names, and a final call frees that range.

- **equal-fuel-stops-at-equal-work** (A)
  - Heading: 6.7 Embedding wasmtime: limits, fuel and epochs
  - Idea: Fuel stops fast and slow guests at the same metered instruction, while a shared epoch clock can stop them at different points in the loop.
  - Rests on: "It is deterministic: the same input stops at the same instruction on every machine, which suits billing and reproducible limits."
  - Steps: 1. Send the same input into two copies of a loop. 2. Run one faster and draw fuel from each store as it works. 3. Stop the slow copy later at the same instruction. 4. Replay with an epoch deadline and send ticks from one host clock to both stores. 5. At the deadline, stop each copy when it next reaches an epoch check. 6. Hold on the different loop positions.
  - Numbers: `50_000_000` fuel units and a five-tick deadline come from the code. The prose uses a 10 ms tick.
  - Nearest: `quota-used-up-then-wait`. Here the same two guests stop at equal work with fuel and can stop at unequal work with a shared clock.

**Page faults**

- “A guest gets no CPU, memory or capability budget unless the host configures one: fuel or epochs for time, a `ResourceLimiter` for memory and instances, and an explicit `Linker` for imports.” Section 10.5 gives a guest that used a full worker thread with neither fuel nor epochs. Section 6.7 also lists default resource and stack limits.
- “With a 10 ms tick and a deadline of 5, a guest stops 40 to 50 ms after the call starts.” The five ticks count from when the deadline is set. The code sets it before instantiation, and the guest observes it only at an epoch check. The call start does not fix the stop time.
- “The async APIs require `T: Send` for the store's host data, so host state must not hold an `Rc` or a `RefCell` (see §10.1).” `RefCell<Vec<u8>>` is `Send`. In the shown `Rc<RefCell<Vec<u8>>>`, `Rc` prevents the move.
- “The table in §8.3 is this crate.” The supplied page has no §8.3.
