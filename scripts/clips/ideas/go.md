## build_deployment_and_supply_chain/build_deployment_and_supply_chain.md

- Reuse `source-edit-busts-the-install-layer` (devops) for §5 layer caching. Reuse `keep-serving-until-the-news-arrives` (backend) for §5 shutdown and §14 step 4.
- B `copy-only-the-go-binary` (§6.7). Copy the binary from the build stage to the runtime stage. The size ladder already shows the payoff.
- Still (§6.11). Draw an import tree beside a call graph. Group the 18 example findings as 1 with a call trace, 6 in imported packages, and 11 in required modules.

### Page faults

- §5 ladder gives 84 MB for Debian. §2 gives 78 MB base plus 8.9 MB binary, which rounds to 87 MB.
- §14 calls the drop from 1.21 GB to 11.4 MB "91x". At 1,000 MB/GB it is about 106x. The 91x figure fits §2's 1 GB to 11 MB.
- §8 says "Larger (libc statically included)" for `CGO_ENABLED=0`. §6.1 describes pure-Go replacements for the libc calls.
- §4.4 says "Same reachability analysis, from a built binary" and §6.11 says "runs the same analysis using the buildinfo embedded by the toolchain". Doubt: binary mode has less evidence than source mode. needs source.
- §12 calls `GOPROXY` "a comma-separated fallback chain" that "keeps building through an outage of your own proxy". Check which errors permit comma fallback. needs source.
- §6.6 says to use `toolchain go1.27.2` and "let `GOTOOLCHAIN` fetch exactly that". Check whether a newer local toolchain can still win. needs source.
- §6.4 and §10.6 attribute a missing VCS stamp to clone depth alone. needs source.

## case_studies/case_studies.md

No candidates. The page lists reading paths and already maps their dependencies.

## case_studies/cross_cutting/benchmarking_go_correctly.md

- B `benchmark-timer-stalls-the-world` (§6.3). Repeated timer calls pause other goroutines between work items. Doubt: check how much of the quoted cost the benchmark can time.
- Still (§6.4). Draw 16 parallel operation lanes under one 256 ns wall-clock span. Each operation lasts 256 ns, and 256 / 16 = 16 ns/op of aggregate throughput.

### Page faults

- §14 says "The scanner saves 0.211 core-seconds/second over encoding/json/v2" and calls it "one eighth of a vCPU". One eighth is 0.125. The rounded inputs give 0.305 - 0.094 = 0.211, about one fifth.
- §6.5 says the U test "cannot reach p < 0.05 with fewer" than six samples. For two sets of four distinct ranks, complete separation has exact two-sided p = 2 / C(8,4) = 0.02857. Check the tool's warning separately. needs source.
- §6.3 and §10 attribute 328 ns/op of the measured time to timer calls. Check when the clock runs relative to each `ReadMemStats` call. needs source.
- §6.5 says "`ParseSmall` genuinely did not change." The same section says the comparison could not distinguish the groups. Failure to detect change does not prove equality.

## case_studies/cross_cutting/gc_and_memory_budgets.md

### A `live-heap-squeezes-out-allocation-room`

§5, The death spiral. Growing live data leaves so little room that each new burst of allocations sends the collector back over the same live objects.

> `GOMEMLIMIT` is soft, so as the live heap approaches it the runtime does not fail — it collects more and more often, because the space between "current heap" and "the limit" is the only room it has to allocate into.

1. Move allocations from requests into free heap slots below the soft limit.
2. Sweep dead blocks from the heap into free slots. Leave reachable blocks in place.
3. Add long-lived blocks from new requests. Make the free strip between live blocks and the limit narrower.
4. Send the same burst from requests to the heap. Start a new sweep after fewer allocations.
5. Loop the collector over the live blocks. Only small batches of dead blocks return to free slots.
6. Let new live blocks cross the soft line when the collector hits its CPU limit. Keep the hard container line separate.

Numbers from §5 and §6.2. Use a schematic heap and the page's 50% GC CPU limit. Add to the state diagram.

- B `pool-keeps-the-outlier-buffer` (§10.4). A 32 MB buffer returns to the pool and travels to the next caller, who only needs 4 KB.
- Still (§6.7). Draw a request time bar split into application work, mark assist, and resumed application work. Align the assist with concurrent marking.

### Page faults

- §6.1 says "663 MB of extra memory for the second halving". The table gives 1,105 - 663 = 442 MB, twice the first increment of 663 - 442 = 221 MB. §12 says "three times as expensive".
- §6.5 says "headroom >= 2.0   -> GOGC=100 will never bind." Its controller example says "GOGC=100 binds first". The latter is the intended result in the simplified budget.
- §10.2 gives 3.6 GiB minus 3.4 GB as "only 200 MB of headroom". With decimal GB, that is about 465 MB before other runtime memory.
- §10.3 gives 900 MB + 1.2 GB = 2.1 GB as the kill point for a 2 GiB pod. 2 GiB is 2.147 GB. The example needs another charged term or matching units.
- §5 chart uses a MB axis but plots the 630 MiB limit at 630. 630 MiB is about 661 MB. The prose says half-height teeth occur twice as often, while both GOGC lines peak on the same ticks.
- §6.1 presents a heap-only target as the full rule. §6.3 lists stack and global roots. Check their role in the target and the difference between a target and a collection trigger. needs source.
- §6.4 labels `/memory/classes/os-stacks:bytes` "goroutine stacks". Check the separate heap-stacks class. For the soft-limit measure, check total minus released heap bytes. needs source.
- §14 calls the 604 MB result peak RSS after an OOM with 1.92 GB as the before peak and a 2 GiB limit. The 1.92 GB figure needs a sampling qualifier or an account of other cgroup charges.

## case_studies/design_a_cross_platform_cli_tool.md

### A `cancelled-context-drops-the-abort`

§4.5, The cleanup context. The first Ctrl-C stops the local wait. The server keeps deploying until it receives a separate abort request.

> Once the reconcile context is cancelled, every call made with it fails instantly — including the abort call you need to make.

1. Send start and poll requests from the CLI to the server.
2. Send Ctrl-C from the terminal to the CLI. Stop the polls at the local wait.
3. Move the abort request to the cancelled context gate. Drop it before it can reach the network.
4. Restart at Ctrl-C. Route the abort through a fresh context with a deadline.
5. Deliver the abort to the server. Return its reply before the CLI exits.

Numbers from §4.5. The cleanup context has 5 s. Add the failed path to the sequence diagram.

- B `warning-breaks-the-json-pipe` (§9.2). A warning enters the JSON pipe and stops `jq`. Route the warning to stderr on replay.
- B `os-exit-loses-the-log-tail` (§9.5). Log lines wait in the writer. Exit discards them. Returning the error lets the deferred flush send them to disk.

### Page faults

- §2 says "CDN egress ~250 GB/week". The listed rates give 12,000 × 0.6 × 9.8 MB × 3 + 3,400 × 9.8 MB × 7 = 444.92 GB/week if each CI rebuild pulls the full archive.
- §2 says stripping "costs you readable stack traces from the field". The Go build page §6.3 says Go file names and line numbers survive stripping.
- §4.3 says "flush it exactly once" but shows "~14 syscalls" with a 64 KiB buffer. A full buffer writes before the final flush. The broken loop makes 900 × (6 + 1) = 6,300 explicit print calls. Explain the measured ~11,000 writes or check the measurement.
- §4.4 assigns 143 to SIGTERM. Its `run()` returns 130 for every `context.Canceled` error. The trap handler in §4.5 gives the signal cause needed to distinguish them.
- §4.7 calls rename atomic on the same filesystem and describes two renames on Windows. Those are separate name changes with a gap between them. Check platform guarantees. needs source.
- §1 says the 30 ms startup target is cold. §10 says "p95, warm page cache". State which test applies.

## case_studies/design_a_grpc_edge_proxy.md

### A `half-close-keeps-the-reply-pump-open`

§4.2, The two pumps. The client can finish sending while the reverse pump still carries the reply.

> `io.EOF` from `ss.RecvMsg` becomes `cs.CloseSend()`

1. Send request messages from the client through the proxy's send pump to the upstream.
2. Send the client's end-of-input signal into the send pump.
3. Move the half-close from the send pump to the upstream. Keep the reverse path open.
4. Send headers and the final response from the upstream through the reverse pump to the client.
5. Carry upstream trailers back to the client and finish the reverse pump.

Numbers from §4.2. Two pumps. Use schematic message counts. Add to the §3 architecture diagram and the six termination paths table.

- Reuse `old-readers-keep-the-old-page` (cs_fundamentals) at §4.4 for the snapshot swap. The Go page uses a time limit for retiring connections.
- Reuse `keep-serving-until-the-news-arrives` (backend) for the endpoint drain in §4.7 and §8.
- B `raw-grpc-codec-passes-the-buffers` (§4.1). Move the same chunks through the codec and compare with a decode and re-encode detour.
- B `listener-passes-to-the-new-process` (§4.7). The child inherits the listener, then new connections land there while old streams drain. The sequence diagram already carries most of the idea.
- Still (§4.3). Draw a pooled backing array with separate receive, frame, and send references. Mark the release each owner makes and the return at zero.

### Page faults

- §2 TLS arithmetic gives 520 MB/s for each of decrypt and encrypt. Its own payload estimate is 260 MB/s across requests plus responses. Each byte is decrypted once and encrypted once, for about 520 MB/s total across both operations.
- §2 and §10 multiply rate by upstream p99 under Little's Law and call it average concurrency. The law uses mean time. 50,000 × 0.008 = 400 is a sizing scenario, not the measured mean.
- §2 gives 6.4 MiB of stream stacks. 400 × 2 × 8 KiB = 6.25 MiB.
- §4.4 says "Four properties worth naming" but lists three. The retirement loop also skips an old cluster if a replacement uses the same name with a different transport.
- §4.5 starts with 100 retry tokens. Ten failures leave 90, above the 50 threshold. At the stated below-half cutoff it takes 51 failures from a full bucket.
- §4.6 compares one connection's 4,096 cap to 400 streams across 800 connections and calls it aggregate headroom. The configured aggregate cap is 3,276,800 streams before other limits.
- §4.8 promises all error traces after 1% head sampling. A downstream tail rule cannot restore spans the head sampler discarded.
- §8 labels 3,400 MiB "85% of the container limit". 4 GiB × 0.85 = 3,481.6 MiB. 3,400 MiB is about 83%.
- §9 puts 42 × 4 MiB of window beside RSS growth from 1.4 to 3.9 GiB. The window sum is 168 MiB. Other costs are needed to explain the change.
- §6 and §5 describe Envoy's resource margins as 20 to 40%. §5 gives 1.4 versus 0.4 GiB, a 71% drop, and 9.5 versus 4.5 µs, a 53% drop.

## case_studies/design_a_high_throughput_ingest_service.md

### A `pooled-frame-overwrites-a-borrowed-string`

§4.1, The zero-allocation decode path. Returning a buffer to the pool can change bytes a batch still refers to.

> A pooled read buffer is overwritten on the very next read, so a string carved from it is valid for exactly one frame.

1. Read a frame from the socket into a pooled buffer.
2. Move its field header into a batch slot. Keep its arrow pointed at the original buffer.
3. Send the buffer back through the pool to the next read. Move new bytes into the same cells.
4. Flush the batch. Follow the old arrow to the replacement bytes.
5. Replay from the first frame. Copy its field bytes into the slab before returning the buffer.
6. Refill the buffer. Flush the batch from its separate slab cells.

Numbers from §4.1. Use two schematic frames. The page's input buffer is 64 KiB and its copy is about 380 B. Add to the decode-to-shard link in §3.

### A `full-go-channel-stalls-the-tcp-sender`

§4.5, Why an unbounded channel is a latency bomb. A blocked channel send can propagate a stall from the service to its TCP peer.

> The handler goroutine blocks on the channel send. It is therefore not reading the request body.

1. Send bytes from the producer through the socket buffer and handler to the ingest queue.
2. Stall the queue drain. Let frames fill its slots.
3. Park the handler at the full channel. Let incoming bytes fill the kernel receive buffer.
4. Send a zero window from the kernel to the producer. Park the producer's write.
5. Drain queue slots. Move data from the socket to the handler again and send a window update to the producer.

Numbers from §4.5. Use a schematic queue and the real zero window. Add to the admission gate in §3 for `policyBlock`.

- Reuse `longer-queue-only-later-answers` (backend) for §4.5 unbounded buffering, `batch-leaves-when-full-or-late` (ml) for §4.3 timers, and `live-heap-squeezes-out-allocation-room` (Go GC budgets) for §4.4.
- B `partial-batches-leave-on-shutdown` (§4.6). The last frames move from the queue into slabs, and even part-filled slabs travel to Kafka before exit.
- Still (§4.3). Plot shard count against fill time, starting at 10 ms per shard. Mark 16 at 160 ms, the timer at 200 ms, and 64 at 640 ms without a timer.

### Page faults

- §2 calls 45 million burst events "extra". 750,000 × 60 = 45 million total. Above baseline, (750,000 - 500,000) × 60 = 15 million, or 5.7 GB at 380 B each.
- §2 says "Reserve for GC (5%): 1.6 core-sec/s". 16 × 0.05 = 0.8, leaving 8.8 and 17.6 µs/event with the other reservations unchanged.
- §2 and §4.2 use p99 as mean service time under Little's Law. The 90 ms scenario needs 100 × 0.09 = 9 slots at that time, not 8.
- §4.1 and §5 call 0.21 core-s/s "an eighth of a vCPU". 422 ns × 500,000/s = 0.211, about a fifth.
- §4.5 gives a 50 ms queue budget and rounds 25,000 slots up to 32,768. The full queue gives 65.5 ms at 500k/s and 81.9 ms at 400k/s.
- §4.5 gives 77 s from a 200 MiB baseline to a 3,300 MiB soft limit at 42 MB/s. (3,300 - 200) × 2^20 / 42,000,000 = 77.4 s, but §5 treats reaching that soft limit as an OOM time without a soft limit.
- §1 says "durably enqueued in-process". §5 says the chosen in-memory enqueue "Loses up to the in-flight window on `SIGKILL`". Its stated upper bound also omits sealed batches and Kafka client buffers.
- §9 says 3.5 million misattributed events in 9 h at 500k/s and 1 in 12,000. The stated rate gives 1.35 million.
- §10 calls 1,410 ns "Full hot path" and adds it to 188 ns decode and 0.30 core-s/s shard append as if separate. Its displayed rows total 5.875 core-s/s before removing overlapping work.
- §5 says shard-by-tenant preserves order. §4.2 lets separate workers produce successive batches in parallel. Show how publishing preserves each tenant's order.

## case_studies/design_a_kubernetes_controller.md

### A `a-busy-key-gets-one-place-in-line`

§4.2, The informer, the shared cache, and the workqueue. Many updates to a key in flight lead to one extra pass after its worker releases it.

> `K` cannot be handed to a second worker while a worker holds it; a re-add during processing is remembered and re-queued once after `Done(K)`

1. Move two notices for key K from the informer to one queue slot.
2. Move K to the first worker. Free the queue slot.
3. Send more notices for K to the queue. Route them to one pending mark beside the first worker.
4. Send a different key through the queue to a second worker.
5. Return K from the first worker at `Done(K)`. Move the pending mark into one queue slot.
6. Let a worker take K again and read the current object from the cache.

Numbers from §4.1 and §4.2. Show two of the eight workers and use schematic event counts. Add to the workqueue in §3.

- Reuse `lost-event-still-converges` and `resume-point-ages-out-of-history` (devops) at §3 and §4.10. Reuse `finalizer-holds-the-object-until-cleanup` (devops, B) at §4.8.
- Reuse `lock-pause-fencing-token` (hld) at §4.6 for the old leader that resumes. This page calls for idempotent external writes.
- B `status-write-wakes-its-own-reconciler` (§9.1). Follow the timestamp write to a watch event, back to the queue and through the same worker. Related to `thumbnail-triggers-itself` (devops).
- B `one-get-starts-a-type-wide-cache` (§9.3). One lookup starts a list and watch for the type, and the returned objects pile up in memory.
- Still (§8 and §11). Compare the fake client, envtest, and kind as boxes containing the actual components each starts. Check the GC claim before drawing.

### Page faults

- §2 labels the five lists "protobuf wire bytes", including CacheCluster CRs. Check CRD wire encoding. The shown sum is 104.8 MB, which rounds to 105 MB. needs source.
- §4.1 watches the CR and three owned types, while §2 counts five active watches and §4.1 disables cached Secret reads. Show what starts the fifth informer.
- §4.2 uses `5ms * 2^failures` but gives 5 ms for failure 1. Its table uses exponent failures minus 1.
- §4.6 says the old leader "will fail on its next API-server write" and then says "the lease check is not on the write path". A stale lease by itself does not imply a write conflict.
- §4.5 says generation increments "only when `spec` changes". §6 then calls a Flux annotation "a spec change". An annotation is in metadata.
- §9.1 claims 3,200 writes/s at ~40 ms/reconcile. With §4.1's eight workers and one write each, the stated times give 8 / 0.04 = 200 writes/s. This also exceeds the stated 50 QPS client budget.
- §10 says 0.058 writes/s is "0.005% of the write budget." It is 0.0048% of 1,200 writes/s cluster capacity and about 0.24% of the controller's 24 writes/s share.
- §11 says envtest exercises "owner-reference GC". §7 lists only the API server and etcd. Check which components perform collection. needs source.

## case_studies/design_a_realtime_websocket_fanout.md

- Reuse `slow-phone-blocks-all` (hld, B there) at §4.4 and §9. This page makes the stalled shard broadcaster visible. Reuse `missed-messages-after-reconnect` (hld) at §5 and `retry-storm-with-jitter` (hld) at §4.8.
- B `heartbeat-shards-send-in-turn` (§4.5). Compare a pile of pings from synchronized tickers with batches spread across 30 s.
- B `one-frame-feeds-many-sockets` (§4.3). Send references to one frame into per-socket queues and let the writers drain at different rates.
- Still (§4.1 and §10). Draw the naive, tuned, and chosen per-connection layouts. Show which design retains a separate writer, pulls from the write-buffer pool, and counts kernel sockets outside process RSS.

### Page faults

- §4.1 says the tuned design gets 82% of the reactor's memory win. With that table it is (33.5 - 15.4) / (33.5 - 10.1) = 77.4%. The 82% figure uses the TLS-inclusive 53 GiB baseline from §2, which does not match the table's TLS scope.
- §4.3 copies `s.conns` under `RLock` and reads its elements after unlock. §4.2 mutates those same elements in `add` and `remove`. A slice header copy still shares the entries.
- §4.2 and §11 call removal "swap-remove". The code clears the slot and appends its index to a free list.
- §4.4 calls close nonblocking. `trySend` calls `closeSlow` inline and `WriteControl` can wait up to its deadline. §4.6 also receives from a possibly closed queue without the receive-ok check before using `g.bytes`.
- §4.4 gives 160 B per connection as 160 MiB at one million. It is 160 MB or about 153 MiB. The same unit mix gives 800 MiB for 800 MB.
- §4.7 says the millionth connection fails at 1,048,576 FDs on account of a handful of other FDs. Its §9 example gets to 1,048,570 connections.
- §5 says two goroutines per 50,000 connections cost 0.1 core-s/cycle. Using §2's 2 µs/stack gives 0.2 core-s.
- §5 rules out shared compressed frames because of the per-connection dictionary. Check the negotiated no-context-takeover case, including the behavior of the named Go library. needs source.
- §10 says "TLS in-process via sidecar" and omits record buffers from the shown memory budget while charging in-process TLS in the CPU table. State where it terminates and charge each cost to that process.

## case_studies/design_an_embedded_kv_store.md

### A `a-page-fault-keeps-its-go-run-slot`

§4.5, mmap versus explicit reads. A thread stalled on a major mapped-file fault holds a Go run slot that explicit I/O can let the scheduler reuse.

> The goroutine stays `_Grunning`, the P stays attached to the blocked M, and **no other goroutine can run on that P for the duration of the fault**.

1. Move a Go read task from the run queue to a thread holding a P, its Go run slot.
2. Send the thread into the kernel on a major mapped-file fault. Keep the slot tied to it.
3. Put an unrelated ready task at the head of the queue. Make it wait until the fault completes and frees a slot.
4. Replay with an explicit `pread`. Move the thread into the kernel and pass its slot to another thread while I/O waits.
5. Let the unrelated task run on that slot. Return the I/O task when its data arrives.

Numbers from §4.5. Show one slot in close-up and use the page's eight-slot example to show the full stall. Use schematic timing. Add to the read path in §3.

- Reuse `group-commit-one-flush` and `fsync-retry-lies` (database) at §4.4 and §4.7. Reuse `old-snapshots-hold-old-files` (database) and `pooled-frame-overwrites-a-borrowed-string` (Go ingest) for §4.8.
- B `values-stay-while-keys-compact` (§4.3). Move keys and offsets through LSM levels while large values remain in the log. Point reads follow an extra hop.
- Still (§4.2). Draw scattered pointer-linked nodes beside one byte arena with offset links. Show what the collector scans and what the skiplist reader follows.

### Page faults

- §4.2 starts bump allocation at zero but uses offset zero as nil. The allocator needs a reserved prefix. A shown node is 16 + 20 × 4 = 96 B before keys and values. 500,000 such nodes use 48 MB, so 1 KiB values cannot also fit in a 64 MiB arena.
- §4.4 says 40 µs per fsync needs no batching at 50,000 writes/s. A serial sync rate would be 25,000/s even before writes. Its drain loop also appends a nil request if the channel is closed during the drain.
- §1 promises no partially applied batch after a crash. §4.4 writes individual records and §4.7 replays until the first bad record. Show what lets recovery reject the valid prefix of a partially written batch.
- §4.7 calls almost all modern SSD 4 KiB aligned writes atomic on power loss. Check the device's advertised atomic power-fail limits. needs source.
- §5 Decision 4 says this design uses raw heap blocks and Pebble goes further with off-heap memory. §3 and §10 put this design's 4 GiB cache off heap.
- §10 puts `Runtime, stacks, allocator metadata` under "invisible to GOMEMLIMIT". The GC budget page §6.2 includes runtime-managed stacks and metadata.
- §10 says 10 bits per key × 100 million = 125 MiB. That gives 125 MB or 119.2 MiB. Its stated 380 MiB scannable heap also exceeds the metadata and structs in the table after excluding 320 MiB of arenas and the filters.
- §2 says p99 read latency after is 0.9 ms. §10 says 190 µs. Distinguish the workloads or measurement windows.
- §10 derives 15 months and 4 months from 4x and 30x the same endurance rate. Their lifetime ratio would be 30 / 4 = 7.5 at equal rated lifetime, rather than 15 / 4 = 3.75. State the assumed rated write budget.
