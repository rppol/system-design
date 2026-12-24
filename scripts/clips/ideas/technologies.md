
## apache_airflow/apache_airflow.md
**Clips**

- **worker-schedules-the-next-task-before-the-tick** (A)
  - Heading: 6.1 The scheduler loop
  - Idea: A finishing worker moves its direct downstream task to `scheduled` before the next scheduler pass.
  - Rests on: "To avoid that, a worker that just finished a task runs a small "mini-scheduler" pass (`schedule_after_task_execution`, on by default) that immediately checks its own DAG run for any direct downstream tasks now eligible to schedule, and schedules them right away instead of waiting for the next scheduler loop."
  - Steps: 1 A scheduler tick sweeps past two copies of a task chain. 2 The first task in each chain finishes just after the sweep. 3 On one side, the downstream task waits for the next sweep. 4 On the other, the finishing worker moves the eligible task to `scheduled`. 5 The next sweep moves each scheduled task to the executor queue when slots permit.
  - Numbers: The heartbeat is 5 s by default in §6.1. The two chains are illustrative.
  - Nearest: `slow-run-fixed-rate-against-fixed-delay`. Here a worker moves a dependent task before the next scheduler pass can discover it.

- **a-skipped-branch-stops-the-join** (A)
  - Heading: 6.24 Trigger-rule reference
  - Idea: A branch produces one success and one skip, and the join rule decides whether work continues.
  - Rests on: "The single most common mistake: a join task after a `@task.branch` left on the default `all_success` gets marked `skipped` (because a branch skips siblings), silently dropping the rest of the pipeline."
  - Steps: 1 Send a task to a fork in each of two lanes. 2 Send work down one branch and a skip marker down the other. 3 Move the completed branch's success marker to both joins. 4 Show the default join send a skip marker downstream. 5 Show the `none_failed_min_one_success` join send work downstream.
  - Numbers: One success and one skip are the smallest example that distinguishes the two rules in §6.24.
  - Nearest: `first-to-start-cancels-the-other`. Here the paths meet again, and the skipped path can stop work after the join.

**Page faults**

- "Three edits, each unlocking the next bottleneck: 13.0 min, 7.0 min, 4.0 min." The example makes two edits. The 13-minute run is the baseline. The wave counts are 13, 7, and 4.
- "A `poke` sensor occupies one of these scarce slots for its entire wait; 1,000 concurrent S3 waits consume 1,000 slots against a `parallelism` of 32, so the cluster deadlocks before any real work is scheduled." Under the page's cluster-cap model, at most 32 sensors can hold slots. The other 968 must wait.
- "The scheduler runs a tight loop every `scheduler_heartbeat_sec` (5s default)." The throughput table in §6.32 says the loop runs continuously and explicitly says it does not run once per `scheduler_heartbeat_sec`.
- "Every arrow is a scheduler-enacted row update." Section 6.22 assigns the Celery result-state write to the worker, via the database in 2.x or the Task Execution API in 3.0.
- "**[3.0]** introduces the pluggable **auth manager** interface (FAB remains the default; enterprises swap in an external one)." Section 6.17 says Simple Auth is the default unless `auth_manager` is set to `FabAuthManager`.
- "The DAG processor parses all files in one interpreter, so one team's slow import degrades everyone's scheduling." Section 6.1 says the processor forks multiple workers to parse files in parallel, with two by default.
- "A data team runs 500 pipelines feeding a warehouse plus a weekly model retrain, on Airflow 3.0 atop Kubernetes." The case-study code publishes `features` from a daily DAG, and every update can trigger `retrain`. The code has no weekly gate.

## apache_airflow/assets_partitions_and_the_state_store.md
**Clips**

- **signoff-takes-a-second-path-to-the-run** (A)
  - Heading: 5.1 A conditional asset expression
  - Idea: A manual signoff can launch a run while a data update still waits for the other input.
  - Rests on: "`reconcile_region` fires the moment either branch is satisfied: `region_drop` **and** `dim_region` both updated, **or** a human directly updates `qc_signoff` to force a run."
  - Steps: 1 Move a region-drop token from its producer to a two-input gate. 2 Hold it there while the reference-table input stays empty. 3 Move a reference-table token to the gate and send a run to the output. 4 Reset and move another region-drop token to the same gate. 5 Move a signoff token through a separate path and send a run to the same output while the reference input is empty.
  - Numbers: Two required data inputs and one independent signoff come from `(region_drop & dim_region) | qc_signoff` in §5.1.
  - Nearest: `two-hydrogens-wait-for-one-oxygen`. Here a separate input can reach the same output while the required pair is incomplete.

**Page faults**

- "**Partitioning is a mapping problem, not a filtering problem.** A partition mapper does not decide *whether* a downstream run happens — it decides *which* downstream partition key an upstream event maps to." The `AllowedKeyMapper` row in §4.1 says it passes only keys on its allow-list. A rejected key has no downstream target.
- "`triggering_asset_events` is populated in the run context with exactly which asset events caused this run to fire — the mechanism that lets `merge()` know *which* region partition to process, rather than re-scanning the whole table on every trigger." The producer declares the partition with `add_partitions([region])`, while `merge()` reads `event.extra`. The example never puts the partition key in `extra`. A signoff-only run also gives the loop no region-drop event to process.
- "Only after every consumer in a dependency chain had been running successfully on asset triggers for at least a week did the team remove the now-redundant time-based schedule from the producer DAGs, closing the parallel-running period." The migration gives the root producers no replacement trigger. Adding an outlet lets a producer emit an event after it runs. Removing its only schedule stops those runs.

## apache_flink/apache_flink.md
**Clips**

- **four-slots-hold-twenty-operator-instances** (A)
  - Heading: 4.2 Parallelism and slot sharing
  - Idea: Each slot holds one parallel copy of the whole pipeline, even when its operators run as separate tasks.
  - Rests on: "By default, all operators in the same **slot sharing group** (the default group, unless explicitly split) can pack their parallel instances into the same slot — so a job with parallelism 4 across a source, three transforms, and a sink typically needs only 4 slots total, one full pipeline slice per slot, rather than one slot per operator instance."
  - Steps: 1 Lay out the five operator cards in order. 2 Split each card into four copies. 3 Slide one copy of each operator into each of four slot boxes. 4 Send records through the five cards in each box, with the card boundaries still visible.
  - Numbers: The page gives one source, three transforms, one sink, and parallelism 4. Five operators × 4 copies = 20 instances in four slots.
  - Nearest: `one-thread-per-partition`. Here each resource slot takes a copy of every stage.

- **the-idle-input-lets-go-of-the-watermark** (A)
  - Heading: 10.4 Watermark stalling on an idle Kafka partition froze all windowed output
  - Idea: An idle input holds back the shared watermark until Flink takes that input out of the minimum.
  - Rests on: "`WatermarkStrategy.withIdleness(Duration.ofMinutes(1))` (§6.1) added to the source's watermark strategy, excluding an idle partition from the watermark-minimum calculation once it stops producing, letting the remaining active partitions continue advancing the global watermark."
  - Steps: 1 Send records down two input lanes. 2 Stop one lane at watermark 02 and advance the other to 10. 3 Hold the shared marker at 02 while records pile up in the first window. 4 After one minute of silence, slide the idle lane's marker out of the minimum. 5 Move the shared marker to 10 and release the window result.
  - Numbers: The one-minute idle limit is from §10.4. Watermarks 02 and 10 and the window `[00,10)` are from §6.1. The two-lane layout is illustrative.
  - Nearest: `watermark-closes-window`. Here the learner sees a silent input pin the watermark, then let it advance without sending a record.

- **the-first-barrier-takes-the-queued-records** (A)
  - Heading: 6.2 Checkpointing: asynchronous barrier snapshotting
  - Idea: An aligned checkpoint waits for the slow input's barrier, while an unaligned checkpoint saves its in-flight records for recovery.
  - Rests on: "When a task receives a barrier on all its input channels, it asynchronously snapshots its own local state to the configured checkpoint storage and forwards the barrier downstream."
  - Steps: 1 Send barriers down two inputs and put a queue of records ahead of the slow barrier. 2 Let the fast barrier reach the task and park the records behind it. 3 Drain the slow queue through the task, then send the snapshot to storage when the slow barrier arrives. 4 Reset to the same queues and switch to unaligned mode. 5 When the fast barrier arrives, send it downstream and copy the slow input's in-flight records into the checkpoint. 6 On restore, move those saved records back through the task.
  - Numbers: Two inputs show the page's first-barrier versus all-barriers rule. Queue size is illustrative.
  - Nearest: `marker-saves-every-state`. Here the same delay shows two choices for the queued records: wait for them to pass or save them for replay.

**Page faults**

- "e1  ts=03   watermark -> 00     window still open, e1 buffered" gives 00. The stated rule gives 03 − 05 = −02. The example gives no rule that rounds this up to 00.
- "e6  ts=02   watermark stays 10 (e6 does not advance it), ts=02 < 10 AND past the 1-minute allowedLateness window -> routed to the side output, never contributes to any window result" expires the window too soon. The window fires at watermark 10. With 60 seconds of allowed lateness, cleanup is at about 70. The watermark is still 10.
- "A task failure and a checkpoint failure are recovered the same way: the job (or a scoped part of it) restarts from the last completed checkpoint." The page's case study sets `execution.checkpointing.tolerable-failed-checkpoints` to 3 so one checkpoint failure does not restart the job.
- "On restore, Flink matches savepoint state to the running job by UID; a mismatched UID means that operator's state silently comes back empty rather than failing the restore, because a missing UID is, from the runtime's point of view, indistinguishable from \"this operator is new and legitimately starts from scratch.\"" Section 6.3 says unmatched saved operator state requires `--allowNonRestoredState`. The §10.3 restore story does not say that this flag was set.
- "A job with a `keyBy` shuffle between two otherwise-independent stages typically splits into multiple regions at that boundary, so a failure downstream of the shuffle does not force the upstream source to re-read and reprocess data it already emitted successfully." Section 6.8 defines regions by pipelined edges. A pipelined `keyBy` shuffle still connects its two stages in the same region.
- "Backoff doubles (times a configurable multiplier) after each consecutive failure, up to a cap, resetting after a period of stability" conflicts with the default multiplier of 1.5 in the same row. Before jitter, a 1-second delay grows to 1.5 seconds, not 2.
- "The rescale request is accepted, the job restarts from a savepoint — and comes back up still running at 32, with no error surfaced anywhere obvious." The explanation says the ceiling is above 32 and that the request clamps to that ceiling. Those two claims do not explain a return to 32.
- "Making that guarantee hold **through** a sink to an external system additionally requires the sink itself to participate in the checkpoint protocol via **two-phase commit**:" Section 3 also allows an idempotent sink. The case study uses an at-least-once Kafka sink with an idempotent consumer.
- "// fixed: transaction.timeout.ms comfortably exceeds checkpoint interval, // while staying under the broker's transaction.max.timeout.ms ceiling" says the timeout is under the ceiling. The example sets it to 900,000 ms, equal to the stated broker ceiling.

## apache_iceberg/apache_iceberg.md
**Clips**

- **three-delete-files-feed-one-bitmap** (A)
  - Heading: 6.8 Positional deletes, equality deletes, and how deletion vectors change the read path
  - Idea: Watch repeated position deletes pile up in separate v2 files, then see the same positions fold into one v3 bitmap.
  - Rests on: “Under v3, that join becomes a **single bitmap lookup**: the deletion vector for a given data file is a Puffin-encoded roaring bitmap keyed by row position, and checking "is this row deleted" is an O(1) bit test rather than a merge against a separate file's rows.”
  - Steps: 1. Send the same three batches of delete cards down two lanes. 2. In the v2 lane, each batch lands in its own file. 3. In the v3 lane, each batch feeds the next bitmap. Both cards for position 41 land on the same bit. 4. Pass sample rows through the v2 lane, where the reader gathers the marks from all three files. 5. Pass the same rows through the v3 lane, where each row goes to one bit. 6. Drop the marked rows from both lanes and line up the survivors.
  - Numbers: §5.5 shows 200,000 rows, three batches, and four distinct positions in the visible sample: 41, 88, 5200, and 199981. Position 41 appears twice.
  - Nearest: `delete-now-or-mark-for-later` shows when the rewrite happens. This clip shows how repeated position deletes change the path a reader takes.

- **one-filter-splits-across-two-specs** (A)
  - Heading: 6.5 Partition evolution
  - Idea: One date filter takes two paths because older files keep their original layout when new writes start landing in month partitions.
  - Rests on: “Existing data files keep the partition spec ID they were written under (`spec-id` in the manifest), and old manifests are never rewritten to pretend the old files were partitioned the new way.”
  - Steps: 1. Send January and early February rows into two unpartitioned files. 2. Add a month partition rule and send later February and March rows into separate month bins. 3. Send a February filter to both layouts. 4. Open both old files in this example and let only February rows through. 5. In the new layout, stop at the March bin's manifest entry and open only the February file. 6. Bring the early and late February rows together.
  - Numbers: The switch from unpartitioned files to `month(shipped_at)` comes from §10.5. The mid-February switch and four files are illustrative. The old files have no usable date bounds in this example.
  - Nearest: `brin-skips-block-ranges` shows one filter skipping ranges in one layout. This clip shows the same filter taking different paths through two layouts that coexist in one table.

- **the-rewrite-leaves-the-new-file-in-place** (A)
  - Heading: 6.25 Concurrent compaction versus concurrent writes — how a long rewrite avoids losing new data
  - Idea: A compaction can replace the files it picked before an append while keeping the file that arrived during the rewrite.
  - Rests on: “When it commits, its requirement is not "the table hasn't changed at all" (which would make compaction on a busy table nearly impossible to ever land) but a narrower one: "the specific files I am replacing are still present and haven't themselves been replaced by someone else."”
  - Steps: 1. Mark two files as input to a compaction. 2. Move copies of their rows into one replacement file. 3. While that file is staged, append a third file to the current snapshot. 4. Check the two marked inputs against the current file list. 5. Swap those inputs for the replacement and leave the third file in the list. 6. Replay with a second compaction that takes one marked input first. Stop the first swap when its check finds the input missing.
  - Numbers: Two inputs, one replacement, and one appended file are illustrative. The append and overlapping rewrite cases come from §6.25.
  - Nearest: `two-writers-one-pointer` shows which writer wins the pointer swap. This clip shows why a later append can survive the rewrite while a change to a marked input stops it.

**Page faults**

- §5.3 shows “(40 files, avg 4 MB)” before compaction and `[480 MB]` plus `[160 MB]` after. The totals are 160 MB and 640 MB. The file-open count drops by 20x, but those totals contradict the claim that the data is “byte-identical in aggregate.”
- §5.5 says “three deletes accumulated over three separate merge-on-read writes.” The visible entries alone mark four distinct positions: 41, 88, 5200, and 199981. The diagram also says “merged in place on every delete,” while §2 says “Nothing in an Iceberg table is ever mutated.”
- §6.12 says “`rollback_to_snapshot` and `set_current_snapshot` both move the `main` ref backward,” then says “`set_current_snapshot` will point at any snapshot, ancestor or not.” The second claim permits moves that the first rules out.
- §10.1 prescribes “plus `rewrite_position_delete_files` on the same cadence.” The same story says the sink produced equality-delete files. §6.11 defines that procedure as compacting positional-delete files.
- §10.6 says “cutting distinct partition values from millions to 16” and also partitions by `month(order_date)`. There are up to 16 bucket values per month, so two months can have 32 distinct partition values.
- §10.10 proposes comparing “`main`'s current `snapshot-id` against the most recent entry in `db.table.history`.” §6.14 says `.history` records when each snapshot became current. A wrong move of `main` can therefore put the same wrong snapshot ID in both places.
- §14 says the live CDC sink's commits were “arriving every 20 seconds throughout the four-day backfill” and that `main` then fast-forwarded onto the backfill branch. That is up to 17,280 live commit intervals. Once a live commit and a backfill commit land on separate sides of the fork, the live tip is no longer an ancestor of the backfill tip. §5.6 shows a valid fast-forward starting at `s44`, the fork point, rather than at `s47`, the live tip. The same fault applies to the fix in §10.3.
- §14 says “every commit the CDC sink or the compaction job attempted during that window lost the compare-and-swap race.” Under §6.3, building the rewrite leaves the pointer in place. Only a successful commit moves it, so the rewrite itself could not cause those losses before it landed.
- §14 says “every change is visible to analysts within the sink's flush interval.” That interval is 20 seconds, but the same section reports a median of about 90 seconds from WAL commit to queryable data. The one-interval claim cannot hold for end-to-end visibility.

## apache_spark/apache_spark.md
**Clips**

- **reducers-pull-slices-from-every-map-file** (A)
  - Heading: 6.4 The shuffle
  - Idea: Each mapper stores all destinations in one file, and each reducer uses the index to fetch only its own slice from every file.
  - Rests on: "A reducer fetches its byte range from every map output, up to `spark.reducer.maxSizeInFlight` (48 MB) at a time."
  - Steps: 1 Three mappers send blue and orange rows into their own files. 2 Each file groups the rows by color and sends the slice boundaries to an index beside it. 3 The blue reducer sends a lookup to each index. 4 Three blue slices travel to the blue reducer. 5 Three orange slices travel to the orange reducer.
  - Numbers: Three mappers and two reducers are illustrative. Three files times two slices gives six slice transfers. The page gives 48 MB as the default in-flight limit.
  - Nearest: `node-returns-reducer-merges`. Here, two reducers use byte ranges to pull different parts of the same map files.

- **a-finished-shuffle-changes-the-next-join** (A)
  - Heading: 6.2 Adaptive Query Execution
  - Idea: Spark measures shuffle output and can switch the pending join to broadcast, letting tasks read large-side blocks locally where possible.
  - Rests on: "Catalyst runs once before execution. AQE loops back after each query stage finishes, using measured sizes to coalesce partitions, split skew and change join strategy for the stages that have not run yet."
  - Steps: 1 Both inputs write blocks to executor disks under a sort-merge plan. 2 Size reports travel from the completed stages to the driver. 3 The small-side blocks travel to the driver. 4 Copies go from the driver to each executor. 5 Large-side blocks travel from local disks to the join tasks, where matching rows join.
  - Numbers: Use an illustrative 8 MB small side, below the page's 10 MB default broadcast threshold.
  - Nearest: `hash-join-build-then-probe`. This shows completed shuffle output changing the route before the join starts.

**Page faults**

- "Invalid casts, integer overflow and division by zero now raise errors instead of returning `NULL`" groups overflow with the old `NULL` cases. The §6.7 row for `2147483647 + 1` gives the old result as "Wraps to a negative number".
- "A nightly job sessionizes events per user (30-minute inactivity gap), joins sessions to a 300 GB user dimension and a product table, and writes a sessions table that the morning dashboards and the ML feature pipeline read." The revised code joins products to events before `.transform(sessionize)`.

## cilium/cilium.md
**Clips**

- **the-backend-replies-around-the-load-balancer** (A)
  - Heading: 6.2 Packet path: pod-to-Service (ClusterIP)
  - Idea: Direct Server Return sends the request through the load-balancing node and the reply straight from the backend to the client.
  - Rests on: "A remote client (from outside the cluster, or via NodePort) hits the tc-level datapath instead: the packet is DNAT'd from VIP to backend IP and, unless DSR is enabled, SNAT'd so the reply naturally routes back through the same node."
  - Steps: 1 A client sends a request to the load-balancing node. 2 The node forwards it to a backend. 3 In the first run, the reply goes back through the node to the client. 4 In the second run, the request follows the same outward path. 5 The backend sends the reply straight to the client.
  - Numbers: One client, one load-balancing node, and one backend are illustrative. The load-balancing node sees both directions in the first run and only the request in the second.
  - Nearest: `the-client-address-stays-on-the-local-path`. This shows the reply bypassing the load-balancing node while the request still crosses it.

- **netkit-skips-the-host-backlog** (A)
  - Heading: 6.13 netkit: the pod device that replaces veth
  - Idea: Netkit redirects the packet during transmit and removes the host backlog handoff that veth needs.
  - Rests on: "When a pod sends, `veth_xmit` hands the packet to the host-side peer as if it had just arrived from a NIC: it goes onto the CPU's backlog queue, a second softirq pass picks it up, and only then does Cilium's tc program on the host-side `lxc*` device run and redirect it to the physical NIC."
  - Steps: 1 A pod sends a burst through veth to the host-side peer. 2 The packets stack up in the CPU backlog. 3 A second softirq pass pulls packets from the queue and sends them through `tc` to the NIC. 4 The same burst leaves a pod through netkit. 5 The BPF program sends the packets straight from the transmit path to the NIC.
  - Numbers: Use three packets per burst for the clip. The page identifies one backlog handoff and a second softirq pass on the veth path.
  - Nearest: `short-timer-behind-a-long-one`. Here, the second path removes the queue and the separate pass that drains it.

**Page faults**

- "Cilium's central move is to put Service load balancing, NetworkPolicy enforcement, identity resolution, NAT, encryption and flow export all inside this same in-kernel, map-backed machinery, instead of layering four separate systems each re-deriving \"which pod is this packet from and where should it go.\"" Section 6.4 says HTTP policy redirects matching traffic to userspace Envoy for enforcement.
- "It was caught during the audit-mode staging window, visible as a spike in `hubble_drop_total` for DNS traffic in that namespace well before enforcement, and fixed by adding the explicit `kube-dns` allow before the policy was ever promoted to enforce" describes policy drops during audit. Section 6.17 says audit mode logs the verdict it would apply and allows the traffic. The observed result should describe audited denies.

## debezium_change_data_capture/cdc_across_failover_and_into_the_lakehouse.md
**Clips**

- **the-standby-ack-holds-back-the-cdc-feed** (A)
  - Heading: 5.1 A failover slot's timeline, primary to promotion to resumption
  - Idea: The primary can commit a change while its CDC copy waits for the standby to confirm receipt of the WAL.
  - Rests on: "The step that fails silently is the one between steps 3 and 5: if `synchronized_standby_slots` on the primary never named the standby's physical slot, the logical slot could advance past what the standby has durably received, and the \"seamless\" resumption in step 6 resumes from a position the new primary cannot actually serve."
  - Steps: 1 A commit sends its WAL record to the primary log. 2 One copy sets out for the standby while the CDC event waits at the logical sender. 3 The standby saves the WAL and sends a receipt back. 4 The CDC event moves to Debezium. 5 After promotion, Debezium reconnects to the standby's synced slot and the next event comes from that node.
  - Numbers: Use WAL positions 100 and 110 as illustrative markers. Both sides start at 100. The receipt for 110 releases the CDC event.
  - Nearest: `raft-commit-at-second-answer`. Here, the write has committed and the standby receipt gates a separate change feed.

- **a-delete-key-finds-its-file-and-row** (A)
  - Heading: CDC Across Failover and Into the Lakehouse
  - Idea: A maintenance task uses the primary-key index to turn a delete by key into a bit at the old row's position in its file.
  - Rests on: "**`ConvertEqualityDeletes`**, a Flink table-maintenance task, finds the position of each deleted row through a primary-key index and replaces the equality deletes with deletion vectors."
  - Steps: 1 A delete for key `4711` goes from the stream to an equality-delete file. 2 The maintenance task sends the key to the index. 3 The index returns the data file and row position. 4 A mark travels to that position in the file's bitmap. 5 A reader checks the bitmap and passes over the old row.
  - Numbers: `4711` is the page's example key. Use row position 3 for the clip. The page requires Iceberg format version 3 for conversion.
  - Nearest: `three-delete-files-feed-one-bitmap`. This shows how the writer starts with a key and maintenance finds the file and position before it can set a bit.

**Page faults**

- "\"your RDS for PostgreSQL 17 instance is using them\" depends on four parameter-group settings (§6.2)" gives the wrong count and section. Section 6.3 lists five settings.
- "PostgreSQL's pre-17 slot, MySQL's file:pos offset, and SQL Server's CDC capture job all share this defect in different clothes" puts SQL Server's CDC position in the server-bound group. Section 6.5 says its change tables replicate and the recorded LSN is valid when a synchronous secondary is promoted.

## debezium_change_data_capture/debezium_change_data_capture.md
**Clips**

- **a-heartbeat-write-releases-the-wal** (A)
  - Heading: 10.2 The slot never advanced, and everything looked healthy
  - Idea: A heartbeat write gives an idle connector a log position it can confirm, so PostgreSQL can recycle WAL from busy tables outside the publication.
  - Rests on: "That write generates WAL in the publication, the connector decodes it, and it now has a fresh LSN to confirm."
  - Steps: 1. Slide writes from busy tables into the WAL. 2. Send them past the publication gate while the outbox lane stays empty. 3. Send a heartbeat to Kafka and leave the WAL clamp in place. 4. Send an upsert from the connector to the captured heartbeat table. 5. Pass its WAL record through the publication gate to the connector. 6. Send the position back to PostgreSQL, move the clamp forward, and recycle the old blocks.
  - Numbers: §6.4 uses 10 seconds as a normal heartbeat interval. §6.1 uses `10000` ms and upserts heartbeat row `1`.
  - Nearest: `replication-slot-fills-disk`. Here a healthy reader gets no captured changes, and a write it makes itself releases WAL from other tables.

- **one-write-enters-through-both-paths** (A)
  - Heading: 6.7 The initial snapshot, phase by phase
  - Idea: A write between the slot's start and the snapshot's read point reaches the sink once from the snapshot and once from the log.
  - Rests on: "So a row can be emitted twice — once as `r` and once as `c`/`u`."
  - Steps: 1. Pin the WAL at `L0`. 2. Insert a row and send its copy into the WAL after the pin. 3. Take the snapshot and send that same row down the snapshot lane. 4. Insert a second row after the read point and send it into the WAL lane only. 5. Close the snapshot lane and start the log reader at the pin. 6. Send both inserts to the sink. The first key arrives again, and the second arrives for the first time.
  - Numbers: `L0` comes from §6.7. Two inserts illustrate the two sides of the read point. They produce three deliveries.
  - Nearest: `changes-before-the-dual-write-are-lost`. Here the two paths overlap, and the learner sees the same insert arrive through both.

- **live-events-pull-matches-from-the-chunk** (A)
  - Heading: 6.8 Incremental snapshots — the watermark algorithm
  - Idea: Live events pass through while their keys remove matching rows from a held snapshot chunk.
  - Rests on: "**Remove from the chunk every key seen in that window**, then emit the survivors as `r` events."
  - Steps: 1. Send `u(k7)` through the live lane. 2. Move the low marker into the log and load the chunk into a holding tray. 3. Send `u(k3)`, `u(k42)`, and `d(k9)` through the live lane. 4. Pull the matching cards out of the tray as those events pass. 5. Move the high marker through the log and release the cards left in the tray.
  - Numbers: §5.3 gives keys `k1` through `k50`. Three matches leave 47 snapshot rows. The `k7` event is outside the window, so its card stays.
  - Nearest: `highest-version-wins-from-any-index`. Here live events remove matching cards from a separate batch before that batch reaches the sink.

- **the-end-marker-waits-for-the-missing-row** (A)
  - Heading: 6.13 Ordering — per key yes, per table conditionally, across tables never
  - Idea: A consumer holds changes from separate topics until the transaction's end marker and all its changes arrive.
  - Rests on: "A consumer can buffer until it has seen `END` with a matching total count and then apply the transaction atomically."
  - Steps: 1. Send an order and its line item into separate topics. 2. Let the line item reach the consumer first and park it in the transaction tray. 3. Slide `END` into the tray while the order is still in transit. 4. Bring in the order and place it before the line item using `transaction.total_order`. 5. Move both changes into the sink in one commit.
  - Numbers: The order and line item come from §6.13. The clip uses two changes, so `END` calls for two and the tray waits while it has one.
  - Nearest: `gather-keeps-every-page-until-the-last`. Here a separate end marker can arrive before the missing change, and per-event order puts the changes back in sequence.

- **an-empty-outbox-still-sends-an-event** (A)
  - Heading: 6.16 The outbox `EventRouter` — defaults and mechanics
  - Idea: An insert and an immediate delete leave the outbox empty while the insert travels through the WAL to Kafka.
  - Rests on: "The delete matters — the row exists only long enough to be written to the WAL, so the table stays empty while the WAL still carries the insert."
  - Steps: 1. Slide the outbox row into the table and put its insert record on the WAL. 2. Pull the row out and put its delete record after the insert. 3. Commit and move the log records to the connector. 4. Pass the insert through `EventRouter` to `outbox.event.Order` and drop the cleanup delete. 5. Show the empty table beside the event waiting in Kafka.
  - Numbers: One insert and one delete in the Quarkus example leave zero outbox rows and produce one domain event.
  - Nearest: `outbox-one-transaction`. Here the row disappears inside that transaction, and its insert still reaches the broker.

**Page faults**

- "A `table.include.list` scoped to one outbox table means the WAL retained behind a stalled slot is bounded by *outbox traffic*, not by every write in the database." §6.4 says "the retained WAL grows at the speed of the *uncaptured* traffic." That also invalidates the case study's twelve-day headroom. At its whole-database rate of 38 GB/h, 400 GB lasts about 10.5 hours.
- "`source.ts_ms` minus the envelope `ts_ms` is your end-to-end capture lag, and confusing the two produces a lag metric that is always zero." The page puts the source commit before connector processing. Capture lag is processing time minus commit time.
- "Every value below is the **real default** read from `PostgresConnectorConfig.java` at `v3.6.0.Final`, not a placeholder." The example sets `plugin.name` to `pgoutput`, `snapshot.max.threads` to `4`, and `heartbeat.interval.ms` to `10000`. The table gives their defaults as `decoderbufs`, `1`, and `0`.
- "A key that changed inside the window has a log event that is, by construction, at a later position than the chunk's read." The low marker is written before the `SELECT`. A change can fall between the low marker and the read, so it can already be in the chunk.
- "`signal.enabled.channels` defaults to **`source`**, meaning the connector polls a table in the source database." The same section says "The table must be in `table.include.list` — the connector reads it through the change stream, not with a separate query, which is what makes signals ordered relative to the data."
- "With **JSON** the bytes serialise as **base64**, so `19.99` arrives as `"B58="` with `"scale": 2` sitting in the schema you probably are not reading (§10.8)" `B58=` decodes to `0x079F`, or 1951. At scale 2 that is 19.51. The bytes for 1999 encode as `B88=`.
- "Redelivery is a no-op, reordering is a no-op, and the final state is correct regardless of arrival order." Step 2 writes `shippedAt` and omits `status`. Step 6 reads `shippedAtEpochMs` and `status`, so it gets version `0` and an empty status. The `<=` guard lets an older event with the same version overwrite a newer one.
- The capacity table gives Kafka storage as "**~1.1 TB**" with "340/s x 1.1 KB x 30 days x RF 3, before compression". At the stated rate, `340 × 1.1 × 2,592,000 × 3` is 2,908,224,000 KB, or about 2.91 TB before compression.

## envoy_proxy/envoy_proxy.md
**Clips**
- **retry-loops-behind-the-router** (A)
  - Heading: 4.3 Filter taxonomy — where each type can and cannot act
  - Idea: One request crosses the downstream filters once, then each upstream attempt crosses its own filters.
  - Rests on: "A retry re-runs upstream filters but not downstream ones."
  - Steps: 1. Move a request from the client through authentication to the router. 2. Send the first attempt through an upstream filter to host A. 3. Bring a failure back to the router. 4. Send a second attempt through the upstream filter to host B while the authentication lane stays empty. 5. Move B's reply back through the router to the client.
  - Numbers: One downstream pass and two upstream passes. The second pass is one illustrative retry.
  - Nearest: `slow-request-runs-three-times`. This shows where the retry starts and which filters it bypasses.
- **panic-reopens-the-unhealthy-paths** (A)
  - Heading: 5.7 Endpoint lifecycle — three independent transition sources
  - Idea: When another host fails, panic mode sends requests back to hosts the balancer had excluded.
  - Rests on: "“Panic routed” is the state that surprises people at 3am: once fewer than `healthy_panic_threshold` (**default 50%**) of the cluster is healthy, Envoy sends traffic to **every** host including the ejected and the failing ones, because a partial chance of success beats a guaranteed 503 from an empty pool."
  - Steps: 1. Send requests from Envoy to five hosts in one priority. 2. Close two host paths after failed checks and send requests to the other three. 3. Return a failed check from a third host. 4. Reopen all five paths. 5. Send requests down the reopened paths and show replies from healthy hosts and failures from unhealthy hosts.
  - Numbers: Five hosts for the example. Three of five is 60%. Two of five is 40%, below the page's 50% threshold.
  - Nearest: `breaker-opens-and-tests`. Here a drop in fleet health restores regular traffic to excluded hosts before they recover.
- **new-process-takes-the-listening-socket** (A)
  - Heading: 6.22 Hot restart, draining, and Kubernetes reality
  - Idea: A new Envoy takes over the listening socket while the old Envoy drains the connections it already accepted.
  - Rests on: "Envoy's **hot restart** is a genuinely impressive piece of engineering: a new process starts with `--restart-epoch N+1`, connects to the old process over a Unix domain socket, **inherits its listening sockets** so not a single connection is refused, shares a memory region so stats counters continue rather than resetting, and the old process drains and exits."
  - Steps: 1. Send client connections through the listening socket to the old process. 2. Start the new process and connect it to the old one over a Unix socket. 3. Pass the listening socket handle to the new process. 4. Send new connections to the new process while existing connections finish on the old one. 5. Remove the old process after it drains.
  - Numbers: Two process epochs, `N` and `N+1`. The page gives 600 s for draining and 900 s for forced parent shutdown.
  - Nearest: `daemon-restarts-and-the-shim-keeps-the-app`. Here the listener passes between proxy processes while each process serves the connections it accepted.

**Page faults**
- "At 10, a deploy that made half your pods bad leaves five of ten bad pods serving, because Envoy refuses to eject more than 10% of the cluster." Five start bad. Pitfall 3 says one is ejected, so four bad pods remain.
- "`no_traffic_interval` (**60s**) is a nice detail: a cluster receiving no real requests is checked ten times less often, so a large mesh with hundreds of mostly-idle clusters does not spend its life health checking." The example uses a 5 s interval. `60 ÷ 5 = 12`.
- "**The detection floor is `interval x unhealthy_threshold`.**" If a host fails just before a probe, three quick failures at 5 s intervals can arrive at about 0, 5, and 10 s. The first probe need not wait 5 s.
- "You configured three attempts and bought one and a half." `num_retries: 3` allows four attempts including the first. With a 15 s total and a 10 s first attempt, the second gets at most 5 s minus backoff.
- "When an upstream fails wholesale, the budget caps amplification at 1.2x instead of letting a 3x retry multiplier turn a partial outage into a total one (§12 Q9)." With five active requests, the floor allows three concurrent retries. That is `8 ÷ 5 = 1.6x` concurrent load.
- "Your real ceiling is `limit x number of proxies`, and in a mesh that number changes with every autoscale (§10 pitfall 5, §12 Q6)." §6.14 says eight workers multiply the per-cluster connection limit by eight within a single proxy. The formula omits that multiplier for connection limits.
- "The release cadence is unusually strict and worth internalizing for planning: a minor release **every quarter on the 15th**, an extended maintenance window of roughly **12 months** per line, and a documented deprecation policy where a field is announced deprecated in release N, runtime-guarded off in N+1, and removed in N+2." The version anchor dates Envoy 1.40.0 to October 13, 2026.

## envoy_proxy/gateway_api_and_inference_extension.md
**Clips**
- **the-picker-sends-back-a-pod-address** (A)
  - Heading: 6.4 The Endpoint Picker Protocol — how a scoring decision becomes a routing decision
  - Idea: Envoy holds the request while the picker chooses a Pod from the caller's allowed subset and sends back its address.
  - Rests on: "A caller can constrain the EPP's choice up front by setting **`envoy.lb.subset_hint`** → `x-gateway-destination-endpoint-subset` in the request's filter metadata; the EPP then must pick only from that subset."
  - Steps: 1. The request enters Envoy and takes the route to its pool. 2. The request waits while its headers, body, and subset hint travel to the picker. 3. The hint closes access to a Pod with a matching prefix, leaving the allowed Pod in play. 4. The allowed Pod's address travels back to Envoy. 5. The held request moves directly to that Pod.
  - Numbers: `10.0.4.7:8000` is the page's example address. The two Pods are for the clip.
  - Nearest: `turn-two-lands-on-a-cold-pod`. This shows the request waiting while a separate call rules out the warm Pod and returns the address Envoy uses.
- **shed-or-queue-at-saturation** (A)
  - Heading: 6.5 Scoring signals and flow control
  - Idea: A saturated pool drops an early negative-priority request when flow control is off, or queues it and serves a later higher-priority request first when flow control is on.
  - Rests on: "With it off, a saturated pool causes the gateway to immediately reject sheddable requests (any request carrying a **negative priority**) with `429`, dropping them rather than queueing."
  - Steps: 1. Requests fill the model server's pending queue. 2. With flow control off, a negative-priority request reaches the picker and a rejection goes back to the client. 3. Replay with flow control on. The same request moves into the picker's queue. 4. A higher-priority request arrives and moves ahead of it. 5. As the server frees space, the higher-priority request goes first and the earlier request follows.
  - Numbers: `5` is the default per-backend `queueDepthThreshold`. `429` is the rejection status. The clip uses two incoming requests.
  - Nearest: `smallest-bill-runs-next`. This shows the same request get dropped in one run and wait behind a later arrival in the other.

**Page faults**
- "Gateway API decides which **Service** gets a request; the Inference Extension decides which **Pod inside that Service** gets it, using signals only the model server itself can see." Section 4.1 calls `InferencePool` "the backend, standing in for a `Service`".
- The case study leaves flow control off "before adding priority-based shedding on top of it." Section 6.5 says "With it off, a saturated pool causes the gateway to immediately reject sheddable requests (any request carrying a **negative priority**) with `429`, dropping them rather than queueing." Shedding already occurs with flow control off.

## hashicorp_vault/hashicorp_vault.md
**Clips**

- **standby-sends-the-client-back-to-the-balancer** (A)
  - Heading: 6.3 Integrated Storage (Raft)
  - Idea: A standby advertises the load balancer as the active node, so the client can circle back to the same standby.
  - Rests on: "Setting them to a load-balancer address is a classic bootstrap failure — the standby redirects the client to the load balancer, which sends it back to the standby."
  - Steps: 1 Send a request from the client through the balancer to a standby. 2 Send a redirect from the standby back to the client. 3 Follow it through the balancer and land on the same standby again. 4 Replay with the active node's address in the redirect. 5 Send the request straight from the client to the active node and bring the reply back.
  - Numbers: One client, one balancer, one standby, and one active node. The clip follows one possible route through the balancer.
  - Nearest: `old-request-climbs-the-chain-and-the-answer-walks-back`. Here the redirect returns to the client and sends the request around the same route again.

- **new-pools-arrive-before-old-sockets-close** (A)
  - Heading: The migration, and the number that reshaped it
  - Idea: Pods open pools with fresh credentials while sockets from the old pools still hold database slots.
  - Rests on: "Worse, the five-minute TTL had triggered the connection-pool overlap: at every boundary, two generations of pools coexisted, and PostgreSQL's `max_connections` was hit on three databases."
  - Steps: 1 Fill database slots with sockets from the old pools. 2 Send fresh credentials from Vault to the pods. 3 Remove the old roles while their open sockets stay in place. 4 Send new sockets to the same slots. 5 Turn back the sockets that cannot fit. 6 Close the old sockets and let a retry take a freed slot.
  - Numbers: §6.5 gives 200 pods × 10 sockets = 2,000 requested connections per generation and up to 4,000 across both. Use 3,000 slots as an illustrative cap so the first generation fits.
  - Nearest: `closed-sockets-refill-the-port-pool-too-slowly`. Here the old sockets are still open after their roles are dropped, and fresh pools compete with them.

- **snapshot-brings-back-the-old-database-password** (A)
  - Heading: 6.5 The database secrets engine
  - Idea: Restoring Vault brings back its old copy of the privileged password while PostgreSQL keeps the rotated one.
  - Rests on: "The cost is real and must be accepted deliberately: **you can never log in as that user again**, and restoring an old Vault snapshot will restore an old, now-wrong password for it."
  - Steps: 1 Copy Vault's state into a snapshot while its password matches PostgreSQL's. 2 Rotate the password and put the fresh copy on both sides. 3 Pull the saved copy out of the snapshot and restore it into Vault. 4 Send a login from Vault to PostgreSQL and watch it bounce. 5 Stop a waiting credential request before the database can create a role.
  - Numbers: One snapshot, one privileged account, and two password versions from the rotation example.
  - Nearest: `rollback-stops-at-the-network`. Here a restored password reaches a live database that has already replaced it, blocking new credential issuance.

- **forced-revoke-erases-the-lease-and-leaves-the-role** (A)
  - Heading: 6.9 Leases
  - Idea: Forced revocation clears Vault's lease entry while the account it tracks stays in the database.
  - Rests on: "`-force` is the emergency valve when the target database is unreachable and Vault's retry queue is growing without bound."
  - Steps: 1 Send a normal revocation from Vault to the database. 2 Close the route and send the failed request back to the retry queue. 3 Send a forced revocation to Vault and pull the lease out of its records. 4 Reopen the route and show the database role still in place. 5 Send a separate cleanup request to remove the role.
  - Numbers: One lease and one role illustrate the page's prefix operation. The page gives no retry count.
  - Nearest: `done-mark-written-too-early-loses-the-message`. Here Vault deliberately drops the tracking record, leaving a real account for separate cleanup.

- **one-token-releases-one-parked-response** (A)
  - Heading: 6.17 Response wrapping and cubbyhole
  - Idea: A courier carries a token while the response stays in Vault, then the first unwrap releases the response and consumes the token.
  - Rests on: "**Response wrapping** takes any Vault response and, instead of returning it, stores it in the cubbyhole of a brand-new single-use token and returns that token:"
  - Steps: 1 Slide the response into a cubbyhole inside Vault. 2 Send the token to a courier and pass it to the recipient. 3 Send the token back to Vault. 4 Move the response out to the recipient and remove the token and cubbyhole. 5 Send a copy of the token back and return an error.
  - Numbers: The example gives one unwrap and a 5-minute token TTL.
  - Nearest: `first-to-start-cancels-the-other`. Here the first request takes a parked response out of storage and consumes the handle that could retrieve it.

- **rekey-changes-the-shares-rotate-changes-the-write-key** (A)
  - Heading: 6.23 Operating Vault
  - Idea: Rekey replaces the shares used to open Vault, while rotation adds a key for future writes and keeps the old key available for reads.
  - Rests on: "Neither re-encrypts existing data, and neither is the other's substitute."
  - Steps: 1 Send three old shares from their holders to Vault. 2 Send five replacement shares back to the holders and discard the old shares. 3 Read an existing record through its original key. 4 Slide a fresh key into the keyring during rotation. 5 Send a new write through the fresh key. 6 Read both records through their separate keys.
  - Numbers: The rekey command sets five shares and a threshold of three. Use two key terms to show one rotation.
  - Nearest: `two-keys-until-the-mail-is-through`. Here the share exchange and key rotation happen at separate layers, and records written before rotation keep using their original key.

**Page faults**

- "### 4.4 Seal taxonomy — three, and only one of them lets Vault start unattended" The table lists two automatic methods, cloud KMS and HSM.
- "Five is the ceiling worth paying for; beyond that, write latency rises and fault tolerance does not." Seven Raft nodes need four for quorum and tolerate three failures. Five nodes tolerate two.
- "A role's `default_ttl` / `max_ttl` overrides them again." §5.5 takes the minimum at each layer. With a 1-hour role default and a 30-minute mount default, its formula gives 30 minutes and §6.9's rule gives 1 hour. The same conflict applies to the caps.
- "At each hour boundary two generations of connection pools overlapped, PostgreSQL's `max_connections` of 100 was overwhelmed, and the outage was blamed on Vault." The first generation alone asks for 200 × 10 = 2,000 connections, 20 times the stated cap.
- "The bars are the cost." The next sentence says "four TTLs," but the table has three rows: 1 hour, 30 minutes, and 5 minutes.
- "**The five-minute TTL that doubled the load and changed nothing.**" The change from 60 to 5 minutes multiplies issuance and revocation rates by 12. The 60-to-30-minute change doubles them.
- "**Overrides everything, everywhere, unconditionally**" §6.15 says the most specific path wins. A broader deny and a more specific grant can match one request, and the more specific rule applies.
- "The **defensive denies at the bottom** cost nothing today and are the reason a later well-intentioned `path "sys/leases/*"` grant cannot quietly widen into `sys/seal`." The sample deny is for `transit/keys/orders-pii`. The `sys/leases/*` grant cannot match `sys/seal` in the first place.
- "The Injector and the CSI provider deliberately avoid creating one." §4.9 lists native Kubernetes Secrets as optional for CSI through `secretObjects`.
- "**The `[2.0]` breaking changes** are all security hardening, and all four will break something:" The table lists six changes.
- "The regulator asked for rotation every 24 hours and revocation within fifteen minutes. Why does an 8-hour TTL satisfy both, and why would a 5-minute TTL satisfy neither *better*?" Eight hours covers rotation. The case study says prefix revocation meets the 15-minute requirement independently of TTL.

## hashicorp_vault/workload_identity_and_the_end_of_stored_secrets.md
**Clips**

- **pod-deletion-stops-only-its-own-token** (A)
  - Heading: 10. Common Pitfalls (Production War Stories)
  - Idea: A legacy Secret sends the same token to every pod on a service account, while projected tokens have separate lifetimes tied to their pods.
  - Rests on: "It sits, valid indefinitely, mounted into every pod using that SA, discovered only during a security review three months later."
  - Steps: 1. Copy one token from the legacy Secret into two pods. 2. Move both copies from the pods through the same verifier. 3. On the projected path, send a request for each pod from the kubelet to the API server. 4. Move a distinct token back to each pod and retain a copy of each for a later check. 5. Remove one pod in each path. 6. Send the retained tokens to the verifier. Both legacy copies pass. Only the surviving pod's projected token passes.
  - Numbers: Two pods per path are illustrative. The projected token in §6.3 requests 3,600 seconds. The legacy token in the example has no expiry.
  - Nearest: `ten-minute-certificate-and-no-key-to-steal`. Here, deleting one pod stops its token while its neighbour's token keeps working.

**Page faults**

- "Verification requires network reachability to the issuer, always." The next sentence allows preloaded keys, and §6.4 describes direct validation against a configured trust bundle.
- "Of the original 4,000, roughly 3,500 (Phases 1–3) end the migration with no static credential behind them at all" counts the 1,400 Kubernetes entries in the starting total. Phase 1 says an unspecified subset was already dynamic. The inventory adds up to 4,000 entries, so the starting number of static credentials was lower than 4,000.

## intel_openvino/intel_openvino.md
**Clips**

- **one-unsupported-op-sends-the-tensor-back** (A)
  - Heading: 6.11 HETERO Mechanics
  - Idea: HETERO sends an intermediate tensor to the CPU for an unsupported operation, then returns the result to the GPU for the rest of the graph.
  - Rests on: "HETERO splits **one graph across devices op-by-op**: ops the GPU supports run on the GPU, the rest fall to the CPU, and OpenVINO inserts the transfers."
  - Steps: 1. Slide three connected operations toward the GPU. 2. Move the unsupported middle operation to the CPU lane. 3. Feed the input into the first GPU operation. 4. Send its output across to the CPU operation. 5. Send the CPU result back to the last GPU operation. 6. Move the final result out of the GPU lane.
  - Numbers: The three-operation chain is illustrative. Its middle operation causes two device transfers.
  - Nearest: `pipeline-split-takes-turns-tensor-split-reads-together`. Here, one unsupported operation sends the tensor off the GPU and back within a single inference.

**Page faults**

- "`reshape()` to static shapes or use bounded dims." Section 6.16 says bounded dimensions are dynamic and the NPU needs static shapes. A bound of 1 to 512 still admits 512 sizes for that dimension.
- "For video pipelines, **remote tensors** (`ov::RemoteTensor`) let you keep a decoded frame in GPU memory and infer on it with **zero host-copy** (§6.25)." Section 6.25 covers CPU streams and throughput. Section 6.26 covers remote tensors.

## keycloak_identity_and_access_management/keycloak_identity_and_access_management.md
**Clips**

- **the-gateways-scope-opens-another-api** (A)
  - Heading: 6.6 Token exchange: standard V2 against legacy V1
  - Idea: A V2 exchange can draw an optional scope from the gateway's registration and open an API the incoming token could not reach.
  - Rests on: "In V2, the requesting client's optional scopes apply, so exchange can **add** scopes and audiences that the subject token did not have."
  - Steps: 1. Send an incoming token toward two API gates. It passes the first and stops at the second. 2. Pass the token from the gateway to Keycloak for exchange. 3. Move an optional scope from the gateway's registration into the exchange and attach the second API's audience to the outgoing token. 4. Send the outgoing token through the second API gate. 5. Replay the exchange with the downscope policy in place and stop the expanded token at Keycloak.
  - Numbers: Two API gates and one optional scope are illustrative. Section 6.6 says V2 allows several audience values.
  - Nearest: `each-hop-asks-for-a-smaller-token`. Here, the gateway's own scope opens a route the incoming token could not use.

**Page faults**

- "Nine pods at 7 vCPU each give 63 vCPU, which covers the total with one zone lost (six pods, 42 vCPU, still above the 23-vCPU subtotal)." Six pods cover the 23.2 vCPU subtotal. They fall 16 vCPU short of the 58 vCPU target with headroom.
- "Disabling a user takes effect within 5 minutes everywhere and at once on the billing and admin APIs, which use introspection with a 30-second cache." A cached positive result can still grant access for up to 30 seconds.
- "Wait longer than the longest token lifetime that the old key signed, which means the offline session max if offline tokens are in use, not only the access token lifespan." Section 6.2 says the offline session max applies only when **Offline Session Max Limited** is on. Using offline tokens does not by itself give them a 60-day cap.

## nvidia_triton_inference_server/dynamo_and_the_nvidia_serving_stack.md
**Clips**

- **the-warm-worker-can-lose** (A)
  - Heading: 6.1 The KV-Aware Router
  - Idea: A request can finish sooner on a worker that must rebuild its prefix if the worker with the cached prefix is busy decoding.
  - Rests on: "The router's cost model separately estimates the request's decode cost (from its active blocks) and its prefill cost (from the blocks it would need to newly compute), and routes to minimize the sum, not just the cache hit rate in isolation."
  - Steps: 1. Slide a prompt into the router. 2. Line up its prefix blocks with the blocks on two workers. 3. Send it to the worker with the full match and stream the output. 4. Replay with ongoing streams filling that worker's decode lane. 5. Send the prompt to the free worker, which builds the missing blocks and streams the output.
  - Numbers: Two workers and three prefix blocks are illustrative. One worker holds all three, and the other holds one and builds two.
  - Nearest: `turn-two-lands-on-a-cold-pod`. Here the router sees the warm worker and sends the request to the colder worker when decode load outweighs prefix reuse.

- **decode-waits-while-prefill-moves-on** (A)
  - Heading: 6.4 Disaggregated Serving — the Prefill → Decode Handoff, Step by Step
  - Idea: KV blocks move directly between GPU pools while the source GPU starts another prompt and the destination waits for the blocks.
  - Rests on: "On completion, the prefill worker's KV cache blocks are transferred via NIXL directly into the decode worker's cache pool — non-blocking, so the prefill GPU is free to start the next request's prefill immediately rather than waiting on the transfer."
  - Steps: 1. Send a prompt from the frontend to the prefill GPU. 2. Build its KV blocks in that GPU's cache. 3. Move the blocks across the network into the decode GPU's cache. 4. Slide a second prompt onto the prefill GPU while the first blocks are still crossing. 5. Stream the first prompt's output from the decode GPU back to the client.
  - Numbers: One prefill worker and one decode worker from the deployment example. Two prompts show the overlap, and the first prompt's cache crosses once as described in §5.2.
  - Nearest: `one-unsupported-op-sends-the-tensor-back`. Here the cache makes a one-way handoff, and the source GPU starts a different request during the transfer.

**Page faults**

- "A round-robin LB in front of multiple LLM-serving replicas means every follow-up turn has roughly a 1-in-N chance of missing the node that holds its prior context, forcing a full prompt recompute on a majority of turns as replica count grows." With one warm replica among N equally likely destinations, 1/N is the hit rate and (N−1)/N is the miss rate. The same section gives 5 misses in 6, about 83%. That also contradicts §5.3's claim of a full recompute "on every turn of a conversation".
- "14. Case Study — Splitting a Mixed Fleet: 40 CV Models Stay, 3 LLMs Move" counts all 40 as CV. The body gives 37 CV models plus 3 tabular models.

## nvidia_triton_inference_server/nvidia_triton_inference_server.md
**Clips**

- **the-idle-session-leaves-a-hole** (A)
  - Heading: 4.2 Scheduler Types
  - Idea: Direct batching keeps an idle session's place in the batch, while Oldest batching packs ready requests from different sessions.
  - Rests on: "Two strategies: **Direct** (a fixed slot per sequence) and **Oldest** (batch the oldest ready requests across sequences)."
  - Steps: 1. Send three colored sessions to one instance. 2. Hold the middle session's next request at the client. 3. Slide the other two requests into their fixed slots, leaving a hole between them. 4. Replay with Oldest and slide the two ready requests together into the batch. 5. Send the late request to the same instance on a later execution.
  - Numbers: Three sessions, two ready requests, and one idle session are illustrative. The strategies are from §4.2, and the same-instance rule is from §6.4.
  - Nearest: `fixed-slots-change-owner`. Here the idle slot keeps its owner, and the replay shows how a different scheduler packs the ready work.

- **unequal-inputs-join-and-split-by-offset** (A)
  - Heading: 6.13 Ragged Batching
  - Idea: Two unequal inputs join end to end for one execution, and an offset tensor tells the backend where each input starts and ends.
  - Rests on: "Without ragged batching, a request of length 37 and one of length 512 cannot batch and each runs alone; with it they concatenate into a length-549 buffer with offsets `[0, 37, 549]`, so both share one kernel launch."
  - Steps: 1. Slide a short strip and a long strip into the queue. 2. Show them going to the GPU in separate launches. 3. Replay and join the strips end to end. 4. Send the joined strip and its offset markers to the backend in one launch. 5. Use the markers to separate the two input ranges.
  - Numbers: The page gives 37 and 512 elements. Their sum is 549, so the two ranges are `[0, 37)` and `[37, 549)`.
  - Nearest: `bytes-have-no-borders`. Here the offset tensor lets one model execution take unequal inputs packed into a single buffer.

- **the-handle-travels-the-tensor-stays** (A)
  - Heading: 6.11 Shared-Memory I/O — Zero-Copy Input/Output
  - Idea: A client on the same host gives Triton access to an input already in GPU memory by sending a small request that names the registered region.
  - Rests on: "**CUDA shared memory** — the client writes directly into a GPU buffer and registers it with `RegisterCudaSharedMemory` (passing a CUDA IPC handle), so an already-on-GPU tensor never round-trips through host memory."
  - Steps: 1. Place an input tensor in the client's GPU buffer. 2. Show the ordinary socket path copying it through host memory and back to the GPU. 3. Replay and send a small registration handle to Triton. 4. Send an inference request that names the region. 5. Run inference from the original GPU buffer.
  - Numbers: The section's example uses 602,112 bytes for system shared memory. The same tensor size illustrates CUDA sharing: 3 × 224 × 224 × 4 bytes = 602,112 bytes.
  - Nearest: `netkit-skips-the-host-backlog`. Here only the control message crosses to the server, and the input stays at its original GPU address.

- **the-next-model-builds-its-own-batch** (A)
  - Heading: 6.23 Ensemble Configuration — the Scheduling Graph
  - Idea: Intermediate results from several detector executions can meet in one larger classifier batch inside the ensemble.
  - Rests on: "Each step model keeps its *own* batching and instance config, so the detector can batch 8 while the classifier batches 32."
  - Steps: 1. Send requests into the ensemble from several clients. 2. Move the inputs through the detector in groups of eight. 3. Feed each group's results into the classifier queue. 4. Bring four groups together for one classifier execution. 5. Split the labels back into replies for the original callers.
  - Numbers: The page gives batch sizes of 8 and 32. Four groups of 8 fill 32 classifier slots in this example, with one classifier input per detector result.
  - Nearest: `wait-a-little-match-together`. Here completed results from several upstream batches form a different batch at the next model.

**Page faults**

- "`request_count / exec_count` = avg batch size" and "Confirm the change with the ratio `nv_inference_request_count / nv_inference_exec_count`, which is the average batch size and should rise from ~1 toward 8-16; then re-run `perf_analyzer` at production concurrency, because a 2 ms delay is pure added latency for a model that never sees two requests at once." The page's §6.9 example sends 8 samples in one request. For one execution, requests divided by executions gives 1, while inferences divided by executions gives 8. The §6.24 instruction "divide by requests for avg batch" gives samples per request. Average execution batch size is `nv_inference_count / nv_inference_exec_count`.
- "Anchor the tradeoff on the arithmetic from §6.25: INT8 roughly **doubles throughput over FP16** for the same model and batch, which is the number that justifies the extra build-pipeline complexity." Section 6.25 compares INT8 at 7 ms with FP32 at 14 ms. It gives no FP16 measurement.
- "Precision is decided when the model **artifact** is produced, never by a field in `config.pbtxt`:" Section 6.22 sets `precision_mode` to `FP16` in `config.pbtxt` for the TensorRT accelerator, which converts ONNX subgraphs at load time.
- "Triton implements the KServe v2 protocol plus Triton extensions; the endpoints a senior operator should know (each has an HTTP form on 8000 and a gRPC RPC on 8001):" The same table lists `GET /metrics` on port 8002.

## ray_distributed_computing/ray_distributed_computing.md
**Clips**

- **the-copy-survives-but-the-reference-fails** (A)
  - Heading: The mental model is under `## 2. Intuition`
  - Idea: A surviving copy can replace lost data while its owner lives, but the same copy cannot serve a reference after the owner dies.
  - Rests on: “That one sentence explains most of Ray's failure behaviour: lineage reconstruction can rebuild a lost value, but if the owner dies, every reference to the object becomes an `OwnerDiedError`, whatever copies still exist.”
  - Steps: 1. A driver sends a task to a worker and hands a reference to a reader. 2. The worker puts the result in its store, and a copy moves to a second store. 3. The first store fails, so the reader fetches from the second. 4. The driver dies. 5. Another read fails while the copy stays on screen.
  - Numbers: Two stores and one reader for the clip. Recovery order comes from section 5.4.
  - Nearest: `lost-disk-comes-back-from-the-rest` shows data recovery from surviving material. Here the surviving data serves one read, then becomes unreachable through the same reference when its owner dies.

- **the-middle-task-passes-only-the-reference** (A)
  - Heading: 6.1 Tasks, actors and the `ray.get` discipline
  - Idea: A nested reference crosses a middle task while the data takes a direct path from its store to the final task.
  - Rests on: “Nested refs let you pass data through a pipeline stage without ever moving it to that stage's node.”
  - Steps: 1. Put a large value in the first node's store. 2. Send its reference as a top-level argument to the middle node. 3. Show the value cross the network while the middle task waits to start. 4. Replay with the reference inside a list. 5. The middle task starts and forwards the list to the final node. 6. The final task calls `ray.get`, and the value crosses directly from the first node to the final node.
  - Numbers: Three nodes for the clip. The page gives no payload size.
  - Nearest: `the-handle-travels-the-tensor-stays` shows a handle reaching a consumer on the same host. Here a task forwards the reference across nodes, and the final consumer fetches the data along a path that bypasses that task.

- **small-results-fill-the-driver** (A)
  - Heading: 6.3 The object store, spilling and sizing
  - Idea: Lowering the inline size limit sends the same shards to object stores that can spill them to disk.
  - Rests on: “Results under `max_direct_call_object_size` (100 KiB default) never enter the object store; they live in the memory of the submitting process.”
  - Steps: 1. Workers finish a stream of small shards. 2. The shards pass under the default size limit and fly to the driver. 3. The driver's memory fills while the object stores stay empty. 4. Replay with the lower limit. 5. The same shards go to the object stores, and full stores spill shards to disk.
  - Numbers: Use 16 KiB shards for the clip. The page gives a 100 KiB default and an 8,192-byte example in pitfall 6. That is 8 KiB, so `8 < 16 < 100`.
  - Nearest: `one-key-fills-one-shard` shows a key concentrating traffic. Here a size limit sends results to the driver, and lowering it moves the same results to storage that can spill.

- **one-free-cpu-admits-many-actors** (A)
  - Heading: 6.4 The default scheduling algorithm
  - Idea: A default actor needs a free logical CPU to start, then another actor can use the same CPU to start while the first stays alive.
  - Rests on: “An actor that declares no resources still needs a node with one free CPU to *start*, then uses none, so many such actors can share one CPU.”
  - Steps: 1. A task takes the node's only CPU slot. 2. Two actor requests arrive and wait. 3. The task finishes and frees the slot. 4. The first actor passes through the slot and stays on the node. 5. The second passes through the same slot and joins it.
  - Numbers: The page gives 1 logical CPU to schedule and 0 to run. The clip uses two actors and one slot.
  - Nearest: `slot-freed-before-the-fetch-starts` shows a slot released before a fetch. Here the slot admits another actor while the first actor stays on the node and can take calls.

- **workers-exit-before-the-gcs-returns** (A)
  - Heading: 6.8 GCS fault tolerance
  - Idea: Running work survives a brief GCS outage, but a longer outage makes raylets exit before the GCS returns.
  - Rests on: “Each raylet retries the GCS and **exits after 60 seconds** by default (`RAY_gcs_rpc_server_reconnect_timeout_s`), which marks its node dead.”
  - Steps: 1. Stop the GCS while workers run tasks and serve existing objects. 2. Raylets send reconnect attempts while new actor requests wait. 3. Restore the GCS from durable storage before the deadline, and show the waiting requests move. 4. Replay with recovery after the deadline. 5. Raylets exit and work stops before the GCS comes back.
  - Numbers: The default deadline is 60 seconds. Use recovery at 40 and 70 seconds in the two runs.
  - Nearest: `dark-cluster-keeps-its-workload` shows work continuing during a control-plane outage. Here failed reconnects reach a deadline and remove the workers that kept the work running.

**Page faults**

- “### 6.10 KubeRay: the three CRDs, autoscaling, GCS FT” counts three. The section names four, `RayCluster`, `RayJob`, `RayService`, and `RayCronJob`.
- “The `DEFAULT` scheduling strategy sorts nodes to favour ones that already hold the task's large arguments, then low utilization, then picks randomly from the top k (section 6.4).” Section 6.4 defines the top-k score by utilization alone. Its account gives two lightly loaded nodes the same score even when only one holds the task's arguments.
- “FIX: keep ownership in a process whose lifetime matches the data (a detached actor, or the long-lived job driver), and stage durable results in external storage; `ray.put` objects are never recoverable.” Section 5.4 says “look for another copy, else re-run the creating task (up to its retry limit), and never recover from owner death.” A surviving copy can supply a `ray.put` value while its owner lives. The missing fallback is reconstruction by rerunning a task.

## temporal_durable_execution/temporal_durable_execution.md
**Clips**
- **the-timer-outlives-the-worker** (A)
  - Heading: 6.5 Timers and the durable clock
  - Idea: A worker hands a wait to the Service, and the Service wakes a different worker when the timer fires.
  - Rests on: "Between those two moments the execution consumes **zero worker memory, zero threads and zero polls**."
  - Steps: 1. Send `StartTimer` from the worker to History. 2. Move the timer into History's queue. 3. Remove the worker while the timer stays in place. 4. Move the due timer out of the queue and put a workflow task on the shared queue. 5. Have a replacement worker pick up the task.
  - Numbers: The §6.5 example waits 30 days and writes two timer events.
  - Nearest: `replay-reads-the-log`. Here the Service holds the wait and creates the task that wakes the workflow.

- **cancel-rides-the-heartbeat-reply** (A)
  - Heading: 6.4 Activities in depth
  - Idea: A cancellation waits at the Service until the running activity sends a heartbeat and gets it back in the reply.
  - Rests on: "**A heartbeat is the ONLY channel by which an activity learns it has been cancelled.**"
  - Steps: 1. Start two copies of the same activity side by side. 2. Send a cancellation to the Service in each lane. 3. Send a heartbeat from one worker and return the cancellation on its reply path. 4. Stop that worker's activity while the other keeps working.
  - Numbers: Two lanes compare the same activity with and without a heartbeat.
  - Nearest: `cancel-crosses-a-fill`. Here the cancel waits for a message from the work it must stop.

- **the-activity-comes-back-in-the-reply** (A)
  - Heading: 6.4 Activities in depth
  - Idea: A worker with a free slot gets the activity in the reply to its workflow task completion and skips the Matching round trip.
  - Rests on: "When a workflow schedules an activity on the same task queue and the completing worker has a free slot, the Service returns the activity task in the response to the workflow task completion, skipping one matching round trip."
  - Steps: 1. Send the same completion command up both lanes. 2. In the normal lane, move the activity to Matching. 3. Send a poll from a worker to Matching and return the activity on that poll. 4. In the eager lane, put the activity in the completion reply and move it straight into the waiting slot.
  - Numbers: One free slot and one shared task queue in the §6.4 example. The eager path saves one Matching round trip.
  - Nearest: `worker-schedules-the-next-task-before-the-tick`. Here the reply carries the task itself back to the worker that scheduled it.

- **the-sticky-task-falls-back-with-the-full-log** (A)
  - Heading: 6.8 Task queues and matching
  - Idea: A private queue holds a task for its cached worker, then sends it to the shared queue with a full replay when that worker fails to pick it up.
  - Rests on: "If the sticky worker does not pick the task up within 5 seconds — because it died, is saturated, or was drained by a deploy — the task falls back to the shared task queue and any worker takes it, replaying the full history first."
  - Steps: 1. Send a task and a short strip of new events to a worker with cached state. 2. Remove that worker. 3. Park the next task in its private queue while another worker polls the shared queue. 4. Send the parked task to the shared queue when the wait ends. 5. Feed the full log into the replacement worker before it advances the workflow.
  - Numbers: The private queue waits 5 seconds in §6.8. §6.22 uses a 5,000-event history as its replay example.
  - Nearest: `turn-two-lands-on-a-cold-pod`. Here the task waits in the old worker's queue before it can move, and its fallback needs the full log.

- **the-buffer-moves-to-a-fresh-run** (A)
  - Heading: 6.11 Continue-As-New and the limits
  - Idea: Continue-As-New carries queued work into a fresh run under the same workflow ID while the old history stays with the closed run.
  - Rests on: "The workflow returns a special "continue as new" result carrying the input for the next run."
  - Steps: 1. Feed signals through handlers into the old run's buffer. 2. Hold the handoff until the last active handler drops its item into the buffer. 3. Carry the unprocessed items into a fresh run and leave the old log behind. 4. Send the next signal through the same workflow address into the fresh run. 5. Pull the carried items from its buffer for processing.
  - Numbers: The subscription example rolls over after 12 cycles of 30 days each, or 360 days. The history limit applies per run at 51,200 events.
  - Nearest: `the-call-ends-and-the-retry-carries-the-state`. Here a healthy run closes on purpose, and the same public address routes later signals into a run with a fresh history.

- **the-test-clock-jumps-when-all-work-waits** (A)
  - Heading: 6.17 Testing
  - Idea: The test clock waits while a workflow can run, then jumps to the next timer when all workflows are waiting on timers.
  - Rests on: "It runs a real Temporal server (or an in-process equivalent) whose clock jumps forward whenever every workflow is blocked on a timer — so a 30-day sleep completes in microseconds and the whole test suite stays fast."
  - Steps: 1. Park one workflow at its timer while a second keeps working. 2. Move the second workflow into its own timer wait. 3. Jump the clock to the earlier timer and send that workflow back to the worker. 4. Hold the next jump while the worker runs it. 5. When all remaining work is waiting, jump to the next timer and release its workflow.
  - Numbers: Two workflows show the gate. The 30-day timer comes from the test example in §6.17.
  - Nearest: `the-idle-input-lets-go-of-the-watermark`. Here every workflow must be waiting, and the clock jump makes one runnable again.

**Page faults**
- "Read the "written by" column: the worker writes only `*TaskCompleted` events, and every other event is the server reacting." §6.2 says, "The worker returns a **command list**, and the History service turns commands into events after validating them."
- "Temporal guarantees an activity runs *at least* once." §6.4 gives a zero-attempt case. `ScheduleToStart` can expire before a worker picks up the activity, and Temporal does not retry it.
- "**Fix:** `StartToClose` is not optional." The §6.4 table says, "**One of this or `ScheduleToClose` is required**".
- "Long-lived executions guarantee that **old histories will be replayed by new code**." The same section says, "With **Pinned** behaviour, an execution stays on the version it started on for life."
- "Six days later it hits **51,200 events** and the server *terminates* it". At one poll every 30 seconds, six days gives 17,280 polls. At the page's estimate of six events per poll, that is 103,680 events. The run would hit 51,200 in about three days.
- "So the total is ~`3N + 3` for N activities". The §6.1 example counts 120 activity events and 126 workflow-task events for 40 activities and two sleeps, or 246 before timer events. The formula gives 123 and omits the workflow tasks between activities.
- "Six months later support needs "all executions for tenant X", which requires a custom search attribute, which requires advanced visibility, which requires Elasticsearch **and a backfill of the existing index**." §4.3 also lists OpenSearch and says modern PostgreSQL and MySQL support advanced visibility for some workloads.
- "Each of the nine steps is an **activity** with `StartToClose` sized to the step and an idempotency key of `workflowId + activityId`." The next bullet describes the SSO step as a signal wait with a 60-day timer. The capacity table counts it among the nine activities.
- "Sticky task times out in 5s, another worker replays, the activity retries under its policy, the idempotency key prevents a duplicate bucket". §6.8 applies the 5-second wait to a workflow task on a sticky queue. Under §6.4, a worker crash during an activity is detected by the heartbeat or `StartToClose` timeout.

## temporal_durable_execution/versioning_and_safe_deploys.md
**Clips**

- **reset-and-pin-at-the-same-event** (A)
  - Heading: 6.2 Configuring Worker Deployments
  - Idea: A pin change sends the full history to the fixed build, while Reset-with-Move sends only the history through the reset point and applies the pin in the same operation.
  - Rests on: "Where the two builds are not compatible, use **Reset-with-Move** instead, which resets the execution to a known event and applies the version override atomically at that point:"
  - Steps: 1. Feed an event strip through the bad worker. 2. Move the pin and send the full strip to the fixed worker. 3. Stop the strip where the fixed worker first disagrees. 4. Return to the original state and split the strip at event 42. 5. Send the prefix and the new pin together to the fixed worker. 6. Append fresh events to the reset run.
  - Numbers: Event 42 comes from the reset command. The mismatch after it is illustrative.
  - Nearest: `replay-stops-before-the-drop`. Here the full strip first stalls on a different build, then the reset moves the prefix and the pin together.

- **old-pollers-block-the-next-build** (A)
  - Heading: 10. Common Pitfalls (Production War Stories)
  - Idea: Polls keep even a drained version in the registry, so the next build has to wait for a drained version to go quiet.
  - Rests on: "**Fix:** drainage tracking from day one (§6.3), and a policy of actively retiring old worker pools rather than letting them idle — a version with pollers but zero open executions still blocks GC."
  - Steps: 1. Fill the registry with version cards as poll requests reach them. 2. Move the last open execution off the oldest card while its worker keeps polling. 3. Send the next build's first poll to the full registry and bounce it back. 4. Stop the oldest worker's polls and let the five-minute window pass. 5. Slide the oldest card out when the new build polls again. 6. Slide the new card into the free slot.
  - Numbers: 100 slots, the rejected 101st version, and five minutes without pollers come from §6.3.
  - Nearest: `leaked-claim-pins-a-card`. Here the work has drained, but each poll keeps the version in the registry until a full quiet window passes.

- **wake-reaches-a-session-before-it-can-switch** (A)
  - Heading: Rollout sequence
  - Idea: A signal reaches an idle session on its old build, where a workflow task learns the target before the next Continue-As-New moves the session.
  - Rests on: "The team sends each a lightweight internal signal (a no-op "wake" event with no user-visible effect) specifically to force a workflow task, let the target-version-changed flag refresh, and let genuinely idle sessions notice the promoted version at their own next natural Continue-As-New."
  - Steps: 1. Route a new session to the promoted build. 2. Let an active old session reach Continue-As-New and cross while an idle session stays on the old lane. 3. Send a wake signal to the idle session on that lane. 4. Send its workflow task through the old worker and hand the session the target version. 5. Run its next turn on the old worker. 6. At Continue-As-New, pass its state to the new build and leave the old history behind.
  - Numbers: The case study puts the wake sweep at two weeks, with roughly 6,000 sessions still pinned. The three sessions are illustrative.
  - Nearest: `the-buffer-moves-to-a-fresh-run`. Here a wake signal gets through to the old worker, and the session learns the target before it can cross to that build.

**Page faults**

- "Every one of those six deploys will, at some point, be replayed against this execution's event history by whichever worker picks up its next task." §4.4 gives the counterexample for Pinned executions. "It needs no patch branches, ever, because it never sees new code."
- "Every version moves through **Inactive → Active → Draining → Drained** (§5.2)." §5.2 says, "A Deployment Version that never becomes Active never drains either — it just sits Inactive until garbage collection reclaims it."

## trino/trino.md
**Clips**

- **build-keys-reach-the-scan-before-the-files-leave** (A)
  - Heading: 6.7 Dynamic filtering
  - Idea: Keys from the build side travel back to the probe scans and stop files with no possible match from leaving storage.
  - Rests on: "It collects candidate values from a join's build (smaller) side while it's being processed and uses them to filter the probe (larger) side before it's fully scanned — a runtime predicate the static query plan couldn't have known in advance."
  - Steps: 1. Send dimension rows to two build tasks. 2. Hold both probe scans while the build tasks pick out their keys. 3. Send the key sets to the coordinator. 4. Merge the sets and send the result to both probe scans. 5. Remove file requests whose partitions have no matching key. 6. Send only the remaining files from storage to the workers.
  - Numbers: Two build tasks and two probe scans are illustrative. The wait comes from `<catalog>.dynamic_filtering_wait_timeout`.
  - Nearest: `a-finished-shuffle-changes-the-next-join`. Here keys travel back to the scans and prevent storage reads. The join plan stays in place.

- **the-replacement-reads-the-saved-exchange** (A)
  - Heading: 6.5 Fault-tolerant execution (Project Tardigrade)
  - Idea: A replacement worker reads saved exchange pages and reruns the failed task while completed upstream tasks stay finished.
  - Rests on: "**`TASK`** retries only the individual failed task, reusing everything already computed upstream of it."
  - Steps: 1. Send pages from two upstream tasks to external exchange storage. 2. Feed those pages to a downstream worker. 3. Lose the worker and its partial work. 4. Move the failed task to a replacement worker. 5. Feed the same saved pages to the replacement. 6. Send its finished output to the next stage.
  - Numbers: Two upstream tasks and one failed task are illustrative. §6.5 gives a default maximum of 1GB per spooled file.
  - Nearest: `the-first-barrier-takes-the-queued-records`. Here ordinary exchange output survives the worker and feeds a retry of one task, with no checkpoint barrier.

**Page faults**

- "Without resource groups, any single query can consume `query.max-memory`'s full ceiling on every node it touches simultaneously, and with no `maxQueued`/`hardConcurrencyLimit` in place, nothing stops a burst of similarly heavy queries from queueing behind each other and starving every other workload." §6.2 defines the default 20GB as a cluster-wide cap. At 20GB each, two nodes would use 40GB and exceed it.
- "A table nobody has ever run `ANALYZE` on, or one behind a connector that doesn't support statistics at all, forces `join-distribution-type` back onto rough heuristics — the planner may broadcast a table that is actually far larger than 100MB if its size estimate is wrong, or fail to reorder a join that would trivially benefit from it." §4.4 says `AUTOMATIC` "falls back to `PARTITIONED` without them". A stale low estimate can explain a broadcast. The two sections disagree on what happens when statistics are absent.
- "**Configuration properties** (`etc/config.properties`, `etc/catalog/<name>.properties`) are set once per node at startup and require a restart to change — `retry-policy`, `query.max-memory`, and everything else this section has covered so far is one of these." §6.7 already lists `<catalog>.dynamic_filtering_wait_timeout` as a session property, and §6.11 says it takes effect without a restart.
