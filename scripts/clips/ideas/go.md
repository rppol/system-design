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

## cgo_and_ffi/cgo_and_ffi.md
**Clips**

- **long-c-call-loses-its-p** (A)
  - Heading: 6.2 The call path, in the runtime's terms
  - Idea: A short C call returns with its Go scheduler slot still attached, while a long call can lose the slot and queue for another.
  - Rests on: "Only if the call is still running when `sysmon` next sweeps, after roughly 20 µs, does the P get retaken and given to another M so goroutines keep running."
  - Steps: 1. Move the call from the goroutine stack to the OS thread's system stack. 2. Send it into C with the P still attached. 3. Return the short call to Go on that P. 4. Replay with a long call and move its P to another thread at the sweep. 5. Return the long call to the Go run queue while all Ps are busy. 6. Move it onto the next free P.
  - Numbers: 45 ns for the short call, roughly 20 µs to the sweep, and 200 ms for the long call, all from §6.2.
  - Nearest: `waiting-thread-leaves-its-carrier`. Here the native call holds the OS thread while the scheduler slot moves, and the returning goroutine can queue for a slot.
- **one-preamble-produces-two-definitions** (A)
  - Heading: 6.1 The preamble and what `import "C"` generates
  - Idea: The build copies one C function definition into two generated files, and the two copies collide at link time.
  - Rests on: "**A file containing `//export` may not define C functions in its preamble**, only declare them, because that preamble is emitted into two generated files and the definitions would be duplicated."
  - Steps: 1. Feed a preamble with a C function body and a Go export into cgo. 2. Split the preamble into two generated files. 3. Send both compiled definitions to the linker and stop at the collision. 4. Move the body to one separate C file. 5. Send two declarations and one compiled definition to the linker. 6. Let the link finish.
  - Numbers: Two generated files from §6.1. The fixed example has one definition.
  - Nearest: `both-exports-added-one-kept`. Here code generation duplicates a single source definition, and the duplicate stops the link.

**Page faults**

- "A pointer to a Go desk handed over at the bridge is only valid while the visitor stands there" omits §6.5's pinned pointer, which C can retain across calls. The same analogy hands off the P before the crossing, while §6.2 keeps it attached until `sysmon` retakes it.
- "Every `C.CString` needs a `defer C.free` on the next line, with no exceptions" conflicts with "Free explicitly inside the loop."
- `// BROKEN: one boundary crossing per element. 10M elements = ~450 ms of pure overhead,` counts only `C.intern`. `C.CString` and `C.free` also cross. That is 30 million crossings, or 1.35 s at the page's flat 45 ns per crossing.
- `// about 135 us of pure boundary overhead per image before any work happens.` The loop makes two cgo calls per row. At 3,000 rows and 45 ns per call, that is 270 µs per image and 324 ms of CPU per second at 1,200 images/s.

## channels_and_select/channels_and_select.md
**Clips**

- **one-receive-refills-its-slot** (A)
  - Heading: 6.3 Send, receive and the direct-copy fast path
  - Idea: A receive from a full channel takes the oldest item and puts the first waiting sender's item into the same slot.
  - Rests on: "When a receiver takes from a **full buffered** channel that also has parked senders, it must copy `buf[recvx]` out *and* move the head sender's value into the slot it just vacated, preserving FIFO order."
  - Steps: 1. Fill a two-slot ring with A and B. 2. Park the senders carrying C and D in that order. 3. Copy A from its slot to the receiver. 4. Copy C into A's slot and wake C's sender. 5. Advance the read pointer to B, with D's sender still waiting.
  - Numbers: Two slots and four items for the clip. The order follows §6.3.
  - Nearest: `full-queue-slows-the-sender`. Here the receiver refills the exact slot and wakes the first queued sender in the same operation.
- **one-select-removes-four-wait-entries** (A)
  - Heading: 6.2 The `sudog`
  - Idea: One blocked `select` leaves a wait entry on each channel, and one successful handoff clears the entries from all four queues.
  - Rests on: "A goroutine blocked in a `select` over four channels has **four** `sudog`s, one on each channel's wait queue, and whichever fires first is responsible for removing the other three."
  - Steps: 1. Bring one goroutine to four empty channels. 2. Put one wait entry on each channel and park the goroutine. 3. Deliver a value through one channel and take that entry off its queue. 4. Wake the goroutine and remove its entries from the other three queues. 5. Send a later value to one of those channels and show that the old waiter is gone.
  - Numbers: Four entries, one handoff, and three other entries removed, from §6.2.
  - Nearest: `first-to-start-cancels-the-other`. Here one goroutine registers in several queues, and one handoff removes its unused registrations.
- **close-rejects-senders-but-keeps-buffered-items** (A)
  - Heading: 6.4 Close: a broadcast that wakes everyone
  - Idea: Closing a full channel wakes its blocked senders to panic while receivers can still take the items accepted before close.
  - Rests on: "And values already in the buffer survive: `for v := range ch` after `close` drains the buffer first and only then ends."
  - Steps: 1. Fill a channel with A and B. 2. Park a sender carrying C. 3. Close the channel and wake the parked sender to a panic. 4. Move A and B to the receiver in order. 5. Let the next receive finish immediately with `ok == false`.
  - Numbers: Two slots and one blocked sender for the clip. The drain and wake rules come from §6.4.
  - Nearest: `full-queue-three-policies`. Here closing rejects an already parked send while preserving both items in the buffer.

**Page faults**

- "it makes the system **lie to you for 100 seconds**" confuses queue delay with fill time. At 2,000 surplus events/s, 1,000,000 slots take 500 s to fill. A three-second burst adds 6,000 events. Draining a full queue with no new arrivals takes 100 s at 10,000 events/s.
- "**2. Every channel operation takes the channel's lock.**" §6.1 says `len(ch)` and `cap(ch)` read without the lock. §6.9 also says `cap(ch)` is immutable, so it is not merely advisory.
- Diagram 1 shows waiters on both `recvq` and `sendq` with three items in a six-slot buffer. Under §6.3's rules, a receiver can take an item and a sender can use a free slot.
- The "roughly `map[a:5000 b:5000]`" demo fills both one-slot channels before the loop. The first `a <- 1` inside the loop blocks before `select` runs.
- `// Drain urgent completely before touching normal.` If urgent work arrives after the outer `default` and both cases are ready in the inner `select`, the normal case can win.
- "Every one of those has the same two properties: exactly one goroutine closes each channel, and every blocking send sits in a `select` with a cancellation case." The semaphore is never closed, and both the semaphore and worker pool use plain blocking sends.
- "Two, sender to buffer to receiver" omits the direct-copy path in §6.3. A buffered channel skips the buffer when a receiver is waiting.
- `// idempotent: two Shutdown calls are safe` applies only to `close(s.done)`. The second shutdown still calls `close(s.events)` and panics.
- "it holds 48 MB of events averaging 16 minutes old." At 8,000 arrivals/s, the million queued items at first fill span the last 125 s of arrivals. Their average age is about 62.5 s. The 8,000-slot replacement holds 16 seconds of the stated 500 events/s surplus, not one second.
- `// FIX: one Timer for the life of the loop, Reset per iteration. Zero allocations.` The fix resets only after a flush. The original starts a fresh 10 ms idle window after each event. The replacement can flush during steady arrivals.
- `// bounded shutdown, not an unbounded wait` applies only to the final `select`. The three preceding `Wait()` calls have no deadline. Also, the enricher can exit on `done` before it drains its inputs.

## concurrency_patterns_and_pitfalls/concurrency_patterns_and_pitfalls.md
**Clips**

- **wait-returns-before-work-registers** (A)
  - Heading: 6.4 `errgroup` versus a hand-rolled `WaitGroup`
  - Idea: The parent sees an empty wait group and publishes an empty manifest while the upload goroutines have yet to register.
  - Rests on: "`wg.Go` removes the two classic `WaitGroup` bugs at once: an `Add` that never got a matching `Done` on an error path, and an `Add(1)` written *inside* the goroutine where `Wait` can race past it."
  - Steps: 1. Put the upload goroutines in the scheduler queue with their registrations still inside them. 2. Move the parent through `Wait` while the count is zero. 3. Send an empty manifest downstream. 4. Start the uploads and register them too late. 5. Replay with registration before launch. 6. Release the parent after the uploads finish and send the filled manifest.
  - Numbers: Zero listed files out of 400 uploads in Pitfall 5.
  - Nearest: `done-mark-written-too-early-loses-the-message`. Here completion is inferred from a zero count before the workers register.
- **or-channel-leaves-its-losing-watchers-parked** (A)
  - Heading: 6.7 The or-channel: broadcasting to an unknown number of waiters
  - Idea: One input wakes the output's listeners while the other input watchers stay parked.
  - Rests on: "It is a leak unless the inputs are all eventually closed."
  - Steps: 1. Send one watcher to each of three input channels. 2. Park listeners at the output. 3. Close one input and let its watcher close the output. 4. Let all output listeners leave. 5. Hold the two remaining watchers at their open inputs.
  - Numbers: One watcher per input and one winner from §6.7. Three inputs for the clip.
  - Nearest: `first-to-start-cancels-the-other`. Here the first signal releases the downstream listeners and leaves the unused upstream watchers behind.
- **fake-clock-jumps-when-the-last-worker-blocks** (A)
  - Heading: 6.9 Testing it deterministically
  - Idea: A test clock waits for the last runnable goroutine to block, then jumps to the next timer.
  - Rests on: "Inside a `synctest` bubble the clock only advances when **every** goroutine in the bubble is durably blocked, so a test of a 30-second drain deadline runs in microseconds and is deterministic under CI load rather than flaky."
  - Steps: 1. Park a goroutine on a drain timer. 2. Keep a second goroutine moving while the fake clock holds still. 3. Park the second goroutine. 4. Jump the fake clock to the deadline. 5. Move the timed waiter back onto the run queue.
  - Numbers: The 30-second drain deadline comes from §6.9. Two goroutines for the clip.
  - Nearest: `pause-waits-for-the-last-thread`. Here the last blocked goroutine lets simulated time jump and a timer wake its waiter.

**Page faults**

- "yes, `Go` respects the group ctx" conflicts with §4.3's description of `Go` waiting for a free slot. Cancellation alone does not release a caller blocked at `SetLimit`.
- "200 requests/second at 150 ms p99 needs 30 in flight (Little's Law)." The product is 30, but Little's Law uses mean latency. The case study's `667 events/s per pod x 35 ms p99 = 24` is also a sizing estimate, rounded up from 23.345.
- `defer stop() // restores default handling, so a SECOND Ctrl-C kills a wedged process` runs at function exit. The explicit `stop()` is after the HTTP drain, so a second interrupt during that drain can still be intercepted. The later `g.Wait()` also has no shutdown deadline.
- "roughly 21 of 24 goroutines backed up the **last** shard and three shards were never touched at all" implies at most four distinct shards backed up and at least 20 untouched. Identical filenames that overwrite one another also cannot leave 24 files.
- "At 8,000 events/second that is 8,000 permanently blocked goroutines per second per pod." The page gives 8,000 events/s for the fleet. With 95% rejected before the writes, roughly 400 events/s fleet-wide reach the leak, or about 33 per pod with an even split.
- `return err // offset NOT committed: Kafka will redeliver` overlooks the other workers. A worker can commit a higher offset from the same partition before this worker fails, advancing the committed offset past the failed event.

## context_and_cancellation/context_and_cancellation.md
**Clips**

- **cancel-trips-a-blocked-read-deadline** (A)
  - Heading: 4.4 `AfterFunc`: running code on cancellation
  - Idea: A cancellation callback moves a socket's read deadline to the present so a blocked read can return.
  - Rests on: "`context.AfterFunc(ctx, f)` registers `f` to run **in its own goroutine** as soon as `ctx` is done, and returns a `stop func() bool` that unregisters it."
  - Steps: 1. Send a read to a socket and leave it waiting for data. 2. Close the context's `Done` channel. 3. Start the callback on a separate goroutine. 4. Move the socket's read deadline to the present. 5. Wake the blocked reader and send its timeout error back to the caller.
  - Numbers: One blocked read and one callback. §4.4 sets the deadline to `time.Now()`.
  - Nearest: `cancelled-request-still-runs`. Here the cancellation signal takes a second path through the socket deadline and releases the read.
- **audit-keeps-the-trace-and-gets-a-new-clock** (A)
  - Heading: 4.2 The six derivation functions
  - Idea: An audit write takes the request's trace ID onto a detached branch with its own deadline.
  - Rests on: "It keeps the trace id, drops the dead clock."
  - Steps: 1. Carry a trace ID and deadline into the search request. 2. Branch off an audit write with the same trace ID. 3. Give the audit branch its own timer. 4. Finish the response and cancel the request branch. 5. Let the audit write reach its store with the original trace ID. 6. Replay with a stuck write and show the audit timer cancel its branch.
  - Numbers: The case study gives the audit write a two-second timeout.
  - Nearest: `waiter-leaves-shielded-work-runs-on`. Here the surviving branch keeps the request's data and gets a separate, bounded lifetime.

**Page faults**

- "At 500 requests per second that is 15,000 abandoned queries occupying a pool of 50 connections" confuses outstanding work with occupied connections. At most 50 queries can hold a connection. The product `500 × 30` counts 30 seconds of arrivals.
- "Six pointer hops and six interface comparisons for one lookup." The shown match takes three parent hops and three key comparisons. Putting a frequently read value nearer the starting context shortens the walk.
- "so the whole subtree transitions to cancelled before any external observer can see a half-cancelled tree." Step 4 closes the parent's `Done` before step 5 cancels the children. A waiter can wake on the parent while a child's `Done` is still open.
- "One goroutine per derivation, alive until one side finishes." A custom wrapper that forwards the standard parent's `Done` and `Value` can still use the parent's child map.
- "Model-server degradation stopped affecting edge latency at all" conflicts with `g.Wait()`. A slow optional backend still holds up the response until it returns or hits its deadline. Its error is ignored after that wait.
- "A p99 of 40 ms for pricing and 180 ms for the model server means pricing is given four times the budget it can use." Both receive the same budget. At the full 400 ms edge budget minus the 40 ms response reserve, that is up to 360 ms, or nine times pricing's p99.

## data_structures_and_memory_layout/data_structures_and_memory_layout.md
**Clips**

- **slice-window-sends-append-to-a-new-array** (A)
  - Heading: Strategy 3: the full slice expression `s[a:b:c]` when handing out a window
  - Idea: A cap at the end of a shared window sends an append to a new array and protects the next element in the parent.
  - Rests on: "The consumer's first `append` is then forced to allocate, and it can never write into the elements after `b` that the parent still owns."
  - Steps: 1. Mark `1, 2` in the parent row. 2. Send `99` through the uncapped window into the slot holding `3`. 3. Reset the row and put a stop at the capped window's edge. 4. Copy `1, 2` into a new row. 5. Send `99` to the new row and leave `3` in place.
  - Numbers: §6.3 gives the windows length 2 and capacities 5 and 2. The first append writes to parent index 3.
  - Nearest: `full-array-doubles`. Here the parent has room, but the window's cap sends the write elsewhere.

- **one-rune-takes-two-byte-slots** (A)
  - Heading: 6.9 Strings, bytes, and runes
  - Idea: A byte cut can split a rune, while a UTF-8 walk takes both bytes before it advances.
  - Rests on: "Indexing gives a `byte`, which is why `s[1]` prints 195 and slicing a string mid-rune produces garbage."
  - Steps: 1. Lay `héllo` out as six byte tiles. 2. Cut after the first two tiles and send them to a decoder. 3. Let `h` through and show the first half of `é` yield a replacement rune. 4. Reset and walk the row by rune. 5. Pull both tiles for `é` through together, then start the next rune at offset 3.
  - Numbers: §6.9 gives six bytes, five runes, byte 195 at offset 1, and rune starts at 0, 1, 3, 4, and 5.
  - Nearest: `forced-text-lands-off-the-token-edge-and-healing-steps-back`. Here a decoder consumes both bytes of a rune and advances by its byte width.

**Page faults**

- "Go copies handles, never storage." §6.1 says assigning a `[1000]int` copies all 8,000 bytes.
- "Reordering removes both:" The diagram shows three tail padding bytes in `Good`. Padding falls from 11 bytes to 3.
- "Since 1.18 the threshold moved to **256 elements** and the large-slice formula became a smooth ramp that starts near 1.5x and decays toward 1.25x as the slice gets bigger:" At 256, the formula gives `256 + (256 + 768) / 4 = 512`, or 2x before rounding.
- `j1, _ := json.Marshal(Resp{Items: a[:0:0]}) // {"items":null}`. The code already appended `1` to `a`. The zero-length view is non-nil and marshals as `[]`.
- "The reason is Principle 4: a growth rehashes and moves every entry, so an address into the table would dangle." §6.6 says large maps have independently growing tables. One table's growth does not move entries in the others.
- `fmt.Println(string(s[1]))               // "Ã"  -- an invalid decode of half a rune`. `string(195)` encodes U+00C3 as valid UTF-8. The conversion does not decode the original byte.
- "`Builder` copies each byte roughly twice without `Grow` and exactly once with it." §6.11 gives 380 KB of growth copies to produce 100 KB. With the initial writes, that is about 480 KB, or 4.8 copies per output byte.
- "Because `cap` extended across the whole 4,096-entry buffer, that write landed on `b.pending[b.n]`". `Flush` sets `b.n` to 0 before it returns. The append uses the saved slice length, which is the old `b.n`.

## database_sql_and_data_access/database_sql_and_data_access.md
**Clips**

- **pool-cap-moves-the-outage** (A)
  - Heading: An orders API that returned 504 on every endpoint while the database sat idle
  - Idea: The same cursor leak exhausts Postgres with an unlimited pool and strands requests inside the API with a capped pool.
  - Rests on: "That protected Postgres and converted the leak into a different outage: with the ceiling in place, 25 leaked connections emptied the pool in about 90 seconds, and every query in the process then blocked until its 3-second deadline."
  - Steps: 1. Send connections from Postgres to API cursors. 2. Let handlers leave early and strand those connections. 3. In the unlimited run, open replacements until Postgres turns the payment service away. 4. Replay with a pool cap. 5. Watch API requests queue and expire as the payment service still gets through.
  - Numbers: The case study gives a 500-connection server cap, a 25-connection API cap, and a 3-second request deadline.
  - Nearest: `each-failed-request-keeps-a-connection`. Here the same leak moves the point of refusal from the shared database to the API's queue.

- **transaction-waits-on-its-own-lock** (A)
  - Heading: Transactions
  - Idea: A helper that queries through `db` can borrow a second connection and wait for the lock held by its own caller.
  - Rests on: "The helper's query blocked on the locks the outer transaction still held."
  - Steps: 1. Move one connection from the pool into a transaction. 2. Take a row lock through that connection. 3. Send the helper's query through a second connection to the locked row. 4. Leave the helper waiting at the row and the caller waiting at the commit. 5. Replay with the helper using `tx`, then commit and return the connection.
  - Numbers: The Transactions section describes one goroutine and two connections. The replay uses the transaction's one connection.
  - Nearest: `deadlock-two-transfers`. Here a single caller creates the wait by routing its own helper through a second connection.

**Page faults**

- "An `*sql.Rows` you forget to close holds its connection out of the pool until the process exits." The object model lists full iteration as another release path. The `rows.Err()` section also says an iteration error releases it.
- "The helper's query blocked on the locks the outer transaction still held." In the ten-transaction example, all ten pool connections are already pinned. The helpers wait in Go for a connection before they can reach a row lock.
- "Peak was above 3,000 connections against a `max_connections` of 500." The case study also says the service held 2,900. A server capped at 500 cannot accept either count. Attempts and open connections are different counts.
- "That combination means exactly one thing." A full pool and few active queries can also come from idle transactions holding their connections, as the Transactions section describes.
- "Four of the six fixes are configuration and one is a `defer`." Fix 1 alone sets four pool options. Fixes 2 through 6 add a ping, bind a value, close rows, make a non-nil slice, and check the iteration error.

## errors_and_panics/errors_and_panics.md
**Clips**

- **same-message-loses-the-original-error** (A)
  - Heading: 6.2 Wrapping with `%w`
  - Idea: Two formatted errors can display the same text while only the `%w` path carries the original error back to the caller.
  - Rests on: "`%w` is the only verb that preserves the operand."
  - Steps: 1. Send an `os.ErrNotExist` token out of a failed open. 2. In one lane, enclose it in a wrapper that carries the token. 3. In the other lane, send the same printed text onward and leave the token behind. 4. Let the caller open both results. 5. Match the original token in the first lane and leave the second match slot empty.
  - Numbers: The wrap-chain diagram uses one sentinel and two wrappers. One `%w` per wrapper keeps one link to the next error.
  - Nearest: `error-stays-in-the-unopened-box`. Here both results reach the caller with identical text, but one loses the object the caller needs to match.

- **one-extra-frame-misses-recover** (A)
  - Heading: 6.7 Panic and recover mechanics
  - Idea: The same recovery helper catches a panic when deferred directly and misses it when a deferred wrapper calls it.
  - Rests on: "The distinction is exact: `recover` must be called by the function that was deferred."
  - Steps: 1. Send a panic up the work stack. 2. Run the directly deferred helper and let it take the panic off the stack. 3. Replay with a deferred wrapper. 4. Move the recovery call one frame deeper as the wrapper calls the helper. 5. Let the panic pass the helper and unwind to process exit.
  - Numbers: Pitfall 3 adds one call frame. §6.7 gives exit status 2 for an unrecovered panic.
  - Nearest: `error-raised-in-middleware-misses-the-handlers`. Here one extra call makes recovery fail even on the same goroutine.

**Page faults**

- "so `errors.As(&target)` with either form matches". A value receiver lets both `T` and `*T` implement `error`. It does not make a `T` error assignable to a `*T` target, or the reverse.
- "after `recover` returns, the panicking stack is gone". The next code block calls `debug.Stack()` after `recover()` returns, while the deferred function is still running.
- "It compiled, it stopped the crashes, and it stopped the diagnostics: each panicking message was silently dropped mid-transaction with rows already written." The same pitfall calls bare `defer recover()` a no-op. It cannot stop those crashes.
- "The HTTP layer's `errors.Is(err, store.ErrNotFound)` returned false, so a missing user produced a 500." The proposed `%w` fix still wraps `sql.ErrNoRows`. It needs the translation to `store.ErrNotFound` described in §7 to satisfy that check.
- "**A parse failure silently acked**". The shown branch only returns. With the stated SQS delivery model, the visibility timeout makes an unacked message eligible for redelivery.
- "Only infrastructure failures" are said to "reach Wait and stop the consumer." Every function passed to `g.Go` returns `nil`. A publish error stays in `dispatch` and cannot reach `Wait` through the shown code.

## escape_analysis_and_performance/escape_analysis_and_performance.md
**Clips**

- **returned-pointer-takes-two-paths** (A)
  - Heading: Reading `-m` on a worked example
  - Idea: The compiler places the same returned point in the caller's stack frame or on the heap, depending on where its address can go.
  - Rests on: "A struct can be stack-allocated at one call site and heap-allocated at another."
  - Steps: 1. Slide the body of `newPoint` into `main` during compilation. 2. Follow the address to `sum`, where it stops. 3. Place the point in `main`'s frame and remove it when the frame pops. 4. Replay with the address flowing through `stash` into `sink`. 5. Place the point on the heap from the start and leave it reachable after the frame pops.
  - Numbers: The worked example uses `point{1, 2}`, with two `int` fields. The compiler report traces the heap path to `sink = p`.
  - Nearest: `opaque-op-cuts-the-compiled-region`. Here removing a call boundary lets the compiler follow an address and decide where to place its object.

- **lookup-borrows-insert-keeps-the-key** (A)
  - Heading: `[]byte` and `string` conversions
  - Idea: A lookup can borrow bytes from scratch space, while a new map entry needs key bytes that survive scratch reuse.
  - Rests on: "Note that **map assignment is not elided, only lookup**: `counts[string(b)]++` allocates, because the key must be retained if it is new."
  - Steps: 1. Build a key in scratch space. 2. Send a temporary view to the map and find the existing entry. 3. Drop the view and reuse the scratch space. 4. Send a new key through the lookup and miss. 5. Copy its bytes into durable storage, insert the key, and reuse the scratch space again.
  - Numbers: The case study uses a 128-byte scratch array. The existing-key benchmark reports zero allocations, and the text gives one string allocation per new key.
  - Nearest: `copy-page-only-on-write`. Here the copy lets a stored key outlive the scratch bytes used to find it.

**Page faults**

- "When the proof fails, the compiler rewrites the value into a `runtime.newobject` call and the collector inherits it forever." The boxing section gives a reported escape that uses a static table and allocates nothing. The tradeoff table also says heap values last until unreachable.
- "Five of the six shapes cost nothing." The fifth shape avoids a heap allocation by using a stack temporary. It still copies bytes into that temporary.
- `// Go 1.26+: 0 allocs/op for the common small n, because the buffer never escapes.` The sample passes `buf` to `io.ReadFull` with an unknown `io.Reader`. Its indirect `Read` call is the kind of escape the page's own rules describe.
- "**9 allocations per request removed.**" The benchmark gives nine per `logPoint` call, and the text gives 12 points per request. One call per point would cost `12 × 9 = 108` allocations, above the measured total of 35.

## generics_and_type_parameters/generics_and_type_parameters.md
**Clips**

- **two-slices-meet-behind-any** (A)
  - Heading: `comparable`, and the trap that moved from compile time to run time
  - Idea: An `any` wrapper passes the compile check, but two wrapped slices jam the equality check when their dynamic types match.
  - Rests on: "The compiler's job was to allow `map[any]bool`-shaped generic code; the price is that the failure surfaces as a runtime panic in `==` instead of a compile error."
  - Steps: 1. Send a bare slice type to the compiler gate and bounce it back. 2. Send `any` through the gate. 3. Move the target slice beside `1`, then beside `"x"`. Each pair passes through as unequal. 4. Bring the target beside the third item. Their type tags match. 5. Both slices reach the equality gate and jam it.
  - Numbers: The `Index` example has 3 items. The third item and the target are both `[]int{1, 2}`.
  - Nearest: `check-mode-passes-and-the-run-breaks`. This shows two different checks and the exact pair that triggers the runtime failure.

- **cache-hit-takes-the-miss-road** (A)
  - Heading: A typed in-memory cache for a request-scoped service
  - Idea: A cache returns a stored record, but the caller's stale type assertion sends the request to the downstream service.
  - Rests on: "Two of the three call sites asserted to the wrong type after a refactor renamed a struct."
  - Steps: 1. Send a merchant ID to the cache. 2. Carry the stored record back to the caller. 3. Stop the record at the old type slot. 4. Send the request down the miss path. 5. Repeat with more IDs and watch requests pile up at the merchant service.
  - Numbers: The case study reports a hit rate from 94% to 0% and traffic from 400 to 6,800 requests per second, a 17-fold rise.
  - Nearest: `new-model-queries-miss-old-vectors`. Here the lookup finds the stored item and the caller discards it.

**Page faults**

- `out[i] = v * factor` cannot compile with `E cmp.Ordered`. The page lists `~string` in that constraint, and `*` requires numeric operands.
- "`[]int` still fails outright, because slices support no comparison at all." A slice fails `comparable`, but it can be compared with `nil`.

## generics_and_type_parameters/generics_implementation_and_gcshape.md
**Clips**

- **one-body-three-method-addresses** (A)
  - Heading: What is actually in a dictionary
  - Idea: Calls with different pointer types enter the same compiled body and use their own dictionaries to reach different methods.
  - Rests on: "The dictionary is a static, read-only symbol, one per instantiation."
  - Steps: 1. Move three concrete pointer calls toward one compiled body. 2. Attach each call's dictionary address ahead of its slice argument. 3. Send the first two calls through the same entry. 4. Follow each dictionary to a different `Score` method and bring the result back to the sum. 5. Repeat with the third call.
  - Numbers: The profile example names 3 pointer instantiations, `*Doc`, `*User`, and `*Session`. They use 1 body and 3 dictionaries.
  - Nearest: `supernet-paths-share-one-set-of-weights`. This shows calls sharing code and then splitting by the method address each call brings.

- **interface-slice-builds-a-second-row** (A)
  - Heading: The measurement
  - Idea: The interface call builds a new row of interface values before summing, while the generic call takes the original pointer slice.
  - Rests on: "The alternative forces a **conversion at the boundary**: turning `[]*Doc` into `[]Scorer` is an allocation and an O(n) copy that a type parameter deletes outright."
  - Steps: 1. Put the same row of document pointers before both callers. 2. Open a second row on the interface side. 3. Copy each pointer into it and pair it with a method table. 4. Move the new row into `SumIface`. 5. Move the original row straight into `SumGeneric`.
  - Numbers: Workload A uses 1,000 entries and reports 16,384 bytes in 1 allocation for the interface conversion.
  - Nearest: `array-detours-through-the-host-and-back`. This shows each pointer gaining a method table in a new slice while the documents stay in place.

**Page faults**

- "Five instantiations, three compiled bodies, three dictionaries." One dictionary per instantiation gives five dictionaries.
- "Two types that answer identically get the same compiled body." On the page's 64-bit machine, `int64` and `float64` have the same size, alignment, and pointer layout. The table gives them separate stencils.
- "The pattern: **pointer-free type arguments get bespoke, fast code; anything containing a pointer shares a body and pays the dictionary.**" The table gives `string` and `struct{ s string; n int }` their own stencils and lists a pointer in both layouts.
- "Same source, different shape, different compiler behaviour." The shown `SumGeneric` requires `Score() int`. `int` has no `Score` method, and the diagnostic names `Number.Add`.
- "3.2x faster than either." The table gives `41,200 / 12,900 ≈ 3.2` and `43,700 / 12,900 ≈ 3.4`.

## go_fundamentals_and_idioms/go_fundamentals_and_idioms.md
**Clips**

- **parse-error-dies-at-the-brace** (A)
  - Heading: Diagram 2: how `:=` shadows an outer `err`
  - Idea: The parser sends its error to an inner slot that disappears before the return reads the outer slot.
  - Rests on: "The inner one holds the real failure and is discarded at the closing brace; the outer one is what `return err` reads."
  - Steps: 1. Put an empty error slot outside the `if` block. 2. Send malformed input into the parser. 3. Drop the parse error into a second slot inside the block. 4. Sweep that slot away at the closing brace. 5. Send the outer `0` and `nil` back to the caller.
  - Numbers: The broken `parseAmount` has 2 `err` slots and 2 `amount` slots. The outer return pair is `0, nil`.
  - Nearest: `local-hides-the-failed-command`. This shows the error entering a separate variable slot that vanishes at block exit.

- **two-locks-guard-one-map** (A)
  - Heading: Pitfall 4: a value receiver on a type with a mutex
  - Idea: A value receiver copies the mutex and the map reference, so a reader and a writer can lock different mutexes and reach the same map.
  - Rests on: "A map and a channel behave like references because the value you copy is already a pointer to a runtime structure."
  - Steps: 1. Send a reader through `Get` and copy the cache fields into its frame. 2. Keep both map references pointed at the original map. 3. Let the reader take the copied lock and the writer take the original lock. 4. Send both to the map and collide. 5. Replay with a pointer receiver and make the second operation wait at the shared lock.
  - Numbers: The broken path shows 2 locks and 1 map. The fixed path shares 1 lock.
  - Nearest: `fork-copies-a-held-lock`. Here both locks can be acquired, so both operations reach the shared data.

**Page faults**

- "There is exactly one way to let a function mutate a caller's value: pass a pointer." Diagram 3 says element writes through a copied slice header reach the caller's backing array.
- "`var` is the only declaration form legal at package level, and the only one that lets you state a type without an initialiser." `var` is the package-level form for variables. The page also shows package-level `type`, `const`, and `func` declarations.

## go_vs_java_and_python/go_vs_java_and_python.md
**Clips**

- **old-objects-keep-coming-back-to-mark** (A)
  - Heading: 10.6 Comparing Go's GC to G1 on pause time and stopping there
  - Idea: Go revisits reachable old objects on each collection, while G1 can collect young objects without scanning the old generation in full.
  - Rests on: "What they had not measured was throughput: the service allocated heavily, and Go's non-generational collector rescans long-lived objects every cycle where G1's young collection would have skipped them."
  - Steps: 1. Fill both heaps with long-lived objects and send in a burst of short-lived objects. 2. Run Go's mark work through the long-lived objects while G1 collects the young region. 3. Drop the dead objects from both heaps. 4. Send in another burst. 5. Repeat the scans and show Go doing the old-object work again.
  - Numbers: The case reports GC CPU rising from 6% to 19%, a rise of 13 percentage points, and 40% more instances at the same request rate.
  - Nearest: `big-object-skips-eden`. This shows repeated collection work on objects that stay alive across bursts.

**Page faults**

- "Both numbers were accurate and neither was relevant: the monolith ran on 24 long-lived instances that restarted twice a month, so startup cost roughly 96 seconds of downtime per month across the fleet, and the 3.2 GB was mostly the ledger's in-memory index, which Go would also have to hold." The page's inputs give `24 × 2 × 4 = 192` instance-seconds per month. Fleet downtime depends on how the restarts overlap.
- `100,000 x 8 MB default = 782 GiB` uses the same binary units as the adjacent rows. `100,000 × 8 MiB = 781.25 GiB`, which rounds to 781 GiB.
- "One body per GC shape; `int` and `int64` share, all pointers share one" conflicts with the linked generics page, which gives `int` and `int64` separate stencils.

## goroutines_and_the_scheduler/goroutines_and_the_scheduler.md
**Clips**

- **global-work-breaks-the-ping-pong** (A)
  - Heading: 6.3 The 1-in-61 global-queue check
  - Idea: A periodic check pulls a goroutine from the global queue while two local goroutines keep handing each other the next turn.
  - Rests on: "Without this, a pair of goroutines that keep waking each other into `runnext` would hold a P forever and anything sitting in the global queue — including goroutines pushed there by `runqputslow` — would never run."
  - Steps: 1. Fill the local queue. 2. Move half its entries and the incoming goroutine to the global queue. 3. Show two local goroutines taking turns through `runnext` while the spilled batch waits. 4. At the periodic check, move the head of the global queue onto the P. 5. Run it, then resume the local handoffs.
  - Numbers: The local queue holds 256. The spill moves 128 + 1 = 129. The check uses 61 and takes one, per §6.2 and §6.3.
  - Nearest: `short-job-passes-the-long-one`. Here a periodic check interrupts repeated local handoffs to serve a separate queue.

- **signal-inserts-a-call-into-the-loop** (A)
  - Heading: 3. Core Principles
  - Idea: A signal inserts a scheduler call into a tight loop so a waiting goroutine can run on the only P.
  - Rests on: "The signal handler checks that the goroutine is at an *asynchronously preemptible* point and, if so, injects a call to `asyncPreempt`, which spills registers and re-enters the scheduler."
  - Steps: 1. Run the same tight loop on both sides. 2. Move `main` from its timer to the run queue on both sides. 3. Send `SIGURG` to the newer runtime's thread. 4. At a safe instruction, insert the call and move the registers into a stack frame. 5. Give that P to `main` while the old loop keeps its P.
  - Numbers: One P in the §6.6 example. Go 1.13 and 1.14 are the versions it compares.
  - Nearest: `attach-waits-for-the-next-bytecode`. Here the signal inserts a call into a loop that makes no calls of its own.

- **stack-moves-and-its-pointers-follow** (A)
  - Heading: 6.8 Stacks that grow by copying
  - Idea: A goroutine's stack moves as it grows and shrinks, with its internal pointers redirected before the old space is freed.
  - Rests on: "Stacks also shrink: during a GC cycle, a goroutine using less than **one quarter** of its stack has it halved, so a goroutine that once needed 1 MB does not hold it forever."
  - Steps: 1. Show a pointer from one frame to a slot in another. 2. Bring in a frame that will not fit. 3. Copy the live frames to a larger stack. 4. Move the pointer to the copied slot and free the old stack. 5. Pop frames until less than a quarter is live. 6. At GC, move the live frames and redirect the pointer again.
  - Numbers: The page doubles 2 KB to 4 KB to 8 KB. An illustrative 1 KB live on the 8 KB stack is below the 2 KB threshold, so it halves to 4 KB.
  - Nearest: `full-array-doubles`. Here pointers inside live frames follow the copied slots, and GC can move the stack again when it shrinks.

**Page faults**

- "`sysmon`, a threadless monitor loop, retakes a P from a thread stuck in a syscall for more than 20 microseconds and preempts a goroutine that has been running for more than 10 milliseconds." §6.5 says `sysmon` runs on a dedicated thread.
- "Because the licence count is fixed and small, the runtime can afford to give each licence its own **lock-free 256-entry run queue** — the fast path of `go f()` is a bounds check and a store, with no atomic and no lock at all." §6.1 says that path does an atomic swap of `runnext`.
- "61 is prime specifically so that it does not resonate with any periodic pattern in the workload." A workload with a 61-tick period still lines up with every check.
- "A pthread reserves 512x what a goroutine allocates." The page's full goroutine cost gives 1,048,576 ÷ 2,448 ≈ 428. The 512 ratio uses stack bytes alone.
- "1 goroutine runs at a time, quota is consumed evenly across the period". At full demand, one goroutine can spend 50 ms of CPU time in the first 50 ms, then wait out the remaining 50 ms.
- "Upgrading to Go 1.27 fixed it with no code: the runtime read `cpu.max` and set `GOMAXPROCS=4`." The next sentence says the inherited environment variable still required a startup code change.

## grpc_and_protobuf_in_go/grpc_and_protobuf_in_go.md
**Clips**

- **unknown-field-rides-through-the-proxy** (A)
  - Heading: The generated message struct
  - Idea: An older proxy carries an unknown field through to a reader that can decode it.
  - Rests on: "`unknownFields` holds fields this binary's schema does not know about, so a proxy can round-trip a message written by a newer producer without dropping data."
  - Steps: 1. Send two field tiles from the new writer. 2. Move the known tile into the old proxy's decoded message. 3. Set the unknown tile aside as raw bytes. 4. Put both tiles back on the wire. 5. Move both into decoded fields at the new reader.
  - Numbers: Use `id` at tag 1 and `display_name` at tag 3 from the schema. The proxy's older schema is illustrative.
  - Nearest: `old-reader-steps-over-the-new-field`. Here the skipped bytes leave the proxy intact and become a decoded field downstream.

- **one-stream-lane-closes-before-the-other** (A)
  - Heading: Bidirectional stream lifecycle
  - Idea: The client closes its send lane while the server keeps sending queued replies on the same RPC.
  - Rests on: "The asymmetry is the thing to memorise: `io.EOF` from the server's `Recv` means *the client finished sending*; `io.EOF` from the client's `Recv` means *the whole RPC completed successfully*."
  - Steps: 1. Send requests and replies in opposite directions. 2. Send a half-close behind the last request. 3. Stop the server reader at EOF. 4. Move the pending replies from the server queue to the client. 5. Send the final status, then show EOF at the client.
  - Numbers: The `Sync` example has one reader, one writer, and 64 queue slots. Show two pending replies for illustration.
  - Nearest: `answer-waits-until-the-upload-ends`. Here replies already flow during the upload, and the same reply lane stays open after the upload closes.

**Page faults**

- "Opaque messages are built with a generated builder (`LogEntry_builder{...}.Build()`) rather than a struct literal." The page also says everything shown works at all three API levels. Its `User` literal and direct `DisplayName` and `Contact` access require exported fields.
- "`status.FromError` returns `ok == false` for an error that never crossed a gRPC boundary, which is how you tell \"the server said no\" from \"our own code failed before we asked\"." The same section creates `st.Err()` locally. `FromError` recognizes that status error without a wire crossing.
- "Ten clients, ten connections, twenty pods: ten pods idle." Ten pods is the minimum idle count. The later example has eight callers land on one pod.
- The keepalive example claims "roughly 12 reconnects per minute per client" from a 5-second setting. The same paragraph gives a 10-second minimum, which allows at most six cycles per minute from that timer alone.

## http_clients_and_resilience/http_clients_and_resilience.md
**Clips**

- **closing-the-body-starts-a-drain** (A)
  - Heading: 6.2 The response body: close everywhere, let the Transport drain
  - Idea: After the caller closes an unread HTTP/1 body, the transport either drains the remaining bytes and returns the connection to the pool or drops it.
  - Rests on: "Since Go `[1.27]` the `Transport` **drains an unread HTTP/1 body asynchronously on Close, for up to 50 ms or 256 KB**, and skips the drain when the response carries `Connection: close`."
  - Steps: 1. Send two responses with unread bytes behind their headers. 2. Let both callers close and leave. 3. Drain the fast tail into discard and return its connection to the pool. 4. Let the other tail stall past the drain limit and drop its connection. 5. Route the next request through the saved connection on one side and through a fresh dial on the other.
  - Numbers: The page gives 50 ms and 256 KB. The two response tails are illustrative.
  - Nearest: `reader-stops-after-the-first-packet`. Here a background reader clears the leftover bytes and frees the connection for another request.

- **a-late-fin-splits-the-replay-path** (A)
  - Heading: 6.4 What Go's client retries, and what it will not
  - Idea: A server close crosses a request on a reused connection, and only the client with a replayable body can send it again.
  - Rests on: "That single retry exists to paper over an unavoidable race: the server may have closed an idle connection microseconds before you wrote a request onto it, and the FIN had not arrived yet."
  - Steps: 1. Park a connection in each client pool. 2. Send a FIN from each server. 3. Move a buffered upload and a pipe upload toward their servers before the FINs arrive. 4. Drop both failed connections. 5. Replay the buffered body on a new connection while the pipe upload returns an error.
  - Numbers: Pitfall 5 gives a 60-second server idle timeout and a 90-second client idle timeout, leaving a 30-second gap between the two timers.
  - Nearest: `first-byte-ends-the-safe-retry`. Here the failure is the same on both sides, and the ability to rebuild the request body decides which one replays.

**Page faults**

- "Construct a `Client` per request and you construct a `Transport` per request, and a per-request pool is not a pool." §6.1 says a nil `Transport` uses the shared `http.DefaultTransport`.
- "If you dispatch 80 rides an hour to the same destination, 78 of those cabs are built from scratch and scrapped on return." One cab can serve all 80 rides if it returns before each departure. The cap applies to idle cabs.
- §5 lists `closed: ~1,998` and `new dials/s: ~1,950` for the same steady state. With the implied waves of 80 every 40 ms, 78 closes and 78 dials per wave both give 1,950 per second.
- "`Client.Timeout` is per `Do` call, so wrapping three retries around a client with a 3-second timeout produces a 9-second worst case plus backoff, not a 3-second one." The first attempt plus three retries gives 4 × 3 = 12 seconds plus backoff. The §6.3 example makes three attempts total.
- §6.3 says `ctx.Err()` "stops you from starting a fourth attempt against a dead clock." The loop condition `attempt < 3` already bars a fourth attempt.
- "Count it as a failure, but hand the response back so the caller can read it." `breakerRT` returns a response with an error. The checkout caller reads and closes the body only when `Do` returns a nil error.
- The checkout case calls 2.7 CPU-seconds per second "most of two cores on a 4-core pod." Its 1,800 handshakes/s are fleet-wide. At 1.5 ms each, that is 2.7 cores across 30 pods, or 0.09 cores per pod on average.
- The checkout case uses roughly 720 leaked descriptors per second to reach 65,536 in about 90 seconds per pod. At the stated average of 60 orders/s per pod, a 40% leak rate gives 24 descriptors/s and about 45.5 minutes from zero. The same fleet-to-pod mix-up affects the port estimate. At 60 connections/s per pod, 60 seconds of `TIME_WAIT` gives about 3,600 per pod.

## idiomatic_api_and_package_design/idiomatic_api_and_package_design.md
none

**Page faults**

- "`package postgres`" is introduced with "It has never heard of package order." Its `Save` and `ByID` signatures use `order.Order` and `order.ID`, so it needs to import `order`.
- "It also means adding a method to `*Uploader` is a non-breaking change, whereas adding one to an exported `Uploader` interface breaks every external implementor." §6.6 gives a counterexample to the first claim. The added method can make a selector ambiguous in a type that embeds `*Uploader`.
- "It is not implementable outside it: the unexported method reserves the right to add methods later." An external struct can embed the exported `Handler` interface and get the unexported method by promotion.
- "The driver type never escapes." The case study wraps the default error with `%w`, so a caller can still recover the driver's error type with `errors.As`.

## interfaces_methods_and_embedding/interfaces_methods_and_embedding.md
**Clips**

- **a-nil-error-sends-the-charge-back** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Boxing a nil error pointer adds a type tag that sends a successful charge back through the retry loop.
  - Rests on: "The retry layer read `if err != nil { retry() }`, which was true on every success, so every successful charge was retried up to the layer's limit of 3 attempts."
  - Steps: 1. Send a charge to the gateway. 2. Return an empty pointer to the interface box and slide its type tag into the first slot. 3. Send the box through the nil check, which sends the charge back to the gateway. 4. Repeat until three authorizations reach the ledger. 5. Replay with `validate`'s fix applied to `charge`: return a box with both slots empty and send the charge straight out of the loop.
  - Numbers: Two interface words from §5. Three attempts from the pitfall, so one original charge plus two duplicates.
  - Nearest: `two-slices-meet-behind-any`. That clip sends two values to an equality check. Here a type tag alone sends successful work back through a retry loop.
- **two-promoted-methods-block-shutdown** (A)
  - Heading: 10. Common Pitfalls
  - Idea: A second `Close` method at the same embedding depth removes the route from `Server` to either closer.
  - Rests on: "A minor dependency bump added `Close() error` to `Metrics`, which already existed on `Tracer`."
  - Steps: 1. Send a shutdown call through `Server` to `Tracer.Close`. 2. Slide the new `Metrics.Close` into the same depth row. 3. Trace both paths up to the same `Server.Close` slot and remove both paths when they meet. 4. Send the next shutdown call to the `io.Closer` check. 5. Route it past cleanup and leave the open handles in place.
  - Numbers: One promoted `Close` before the update, two candidates at the same depth after it, and zero promoted `Close` methods after the tie.
  - Nearest: `one-preamble-produces-two-definitions`. That collision stops the build at link time. This collision leaves the service running and bypasses cleanup.

**Page faults**

- "That is why adding a method to a type can never break a distant package" conflicts with Pitfall 4. Adding `Metrics.Close` removed `Server`'s promoted `Close` and changed the shutdown path.
- "satisfied by types whose `==` cannot panic" conflicts with §6.8. `any` satisfies `comparable` as a type argument, and the page shows that comparing two `any` values holding slices can panic.
- "The direct loop compiles to two multiplies and an add with no call." `t += r.Area()` does one multiply and one add per iteration.
- "the body is never inlined" conflicts with the next item, which says profile-guided optimization can restore inlining with a type check.
- "nil `*Base` panics on call" conflicts with the receiver table. A pointer-receiver method can accept and handle a nil receiver.
- "**The first design (all four problems).**" The code labels three problems, and the case study lists three failures.

## json_and_serialization/json_and_serialization.md
**Clips**

- **two-order-ids-land-on-one-float** (A)
  - Heading: A webhook ingest service that corrupted 214,000 order IDs
  - Idea: Two distinct order IDs converge on one `float64` value, and Kafka carries that shared ID to an order lookup.
  - Rests on: "Order ID 1,700,000,000,000,000,123 decoded into `any` as a `float64`, which snapped it to the nearest representable value 256 apart."
  - Steps: 1. Send two order cards with distinct IDs into the webhook handler. 2. Slide both cards onto the same tick on a `float64` ruler. 3. Send both out through Kafka with the ID from that tick. 4. Route both cards to the same order. 5. Replay the cards through the raw-payload path and let the typed consumer send them to separate orders.
  - Numbers: The case study gives `1,700,000,000,000,000,123` and a spacing of 256. The adjacent ticks are `1,700,000,000,000,000,000` and `1,700,000,000,000,000,256`, at distances 123 and 133. Use the lower tick as the second order's ID.
  - Nearest: `small-adds-stop-moving-the-sum`. That clip rounds away an addition. Here rounding merges two order IDs and sends two records to one order.

**Page faults**

- "no distinction between a missing key and a null one" conflicts with the page's examples. The missing-key rule leaves a field untouched, while a slice field sent as `null` is present in the object.
- "Integers above 2^53 = 9,007,199,254,740,992 lose exactness." The page's own table shows that `9,007,199,254,740,994` is exact.
- "214,000 records over six weeks carried an ID that was off by up to 256" uses the gap between floats as the rounding error. At the stated spacing of 256, nearest rounding can move an ID by at most 128.
- "Protobuf's 40 bytes come from replacing every key name with a one-byte field tag and every number with a varint." The `98.5` score accounts for nine bytes as a double, one tag byte plus eight fixed-width bytes. The other fields total 31 bytes.
- "A local alias has the same memory layout and field set but no methods" conflicts with the example. `type alias Money` defines a distinct type. `type alias = Money` would retain `Money`'s methods.
- "Every one of the three incidents came from the same root cause: the service decoded data it had no reason to read." The `null` ack came from `s.recentErrors`, a nil slice independent of the decoded request.
- "**The batch endpoint, streamed.**" The code checks whether `Token()` returned an error but never checks which token it read. It also sends a success ack without consuming the closing `]`, unlike the streaming example in §6.

## net_http_server/net_http_server.md
**Clips**

- **the-handler-spends-the-write-budget** (A)
  - Heading: Where each of the four timeouts bites
  - Idea: The write deadline starts when the headers arrive, so handler work can use nearly all the time available to send the response.
  - Rests on: "It is armed before your handler runs, so a handler that spends 29 seconds computing has 1 second to send its bytes."
  - Steps: 1. Move the last request header into the server and start the clock. 2. Move the request through the handler while 29 seconds elapse. 3. Feed the response bytes onto a slow link with one second left. 4. Close the write gate at the deadline and leave the unsent bytes behind.
  - Numbers: The page gives a 30-second deadline and 29 seconds of handler work. `30 - 29 = 1` second for the response.
  - Nearest: `thirty-second-call-inside-a-sixty-second-box`. This clip follows one deadline across handler work and onto the response link.
- **the-first-body-write-sends-the-status** (A)
  - Heading: 6.5 Writing the response, and the two ordering rules
  - Idea: The first body write commits an implicit `200`, so a later `500` never reaches the client.
  - Rests on: "The second `WriteHeader` is ignored and the server logs `http: superfluous response.WriteHeader call from ...`."
  - Steps: 1. Bring the handler's error message to the response writer. 2. Send a `200` header ahead of the message. 3. Bring the handler's `500` to the writer and drop it at the closed header slot. 4. Replay with `http.Error` and send the `500` ahead of the same message.
  - Numbers: `200` and `500` come from the broken and fixed examples.
  - Nearest: `client-has-200-before-the-commit`. Here the body write creates the `200` and locks out the status the handler already knows it wants to send.
- **flush-walks-through-the-writer-wrapper** (A)
  - Heading: 6.6 `ResponseController`: streaming without abandoning timeouts
  - Idea: `ResponseController` follows `Unwrap` through a logging writer and reaches the writer that can flush the event.
  - Rests on: "`ResponseController` finds the underlying writer through any wrapper exposing `Unwrap() http.ResponseWriter`."
  - Steps: 1. Wrap the server's writer in a logging writer. 2. Send an event through both writers into the output buffer. 3. Stop a direct `Flusher` check at the logging writer and leave the event waiting. 4. Send the controller through `Unwrap` to the server's writer. 5. Flush the event from the buffer to the client.
  - Numbers: One wrapper and one underlying writer from the logging example. Show one event.
  - Nearest: `final-method-runs-on-the-empty-proxy`. Here a controller walks through the wrapper to run the operation on the underlying writer.

**Page faults**

- "now unambiguous for everything else" is false for the proposed `ServeMux` fix. The exact route leaves both wildcard match sets intact. They still overlap at `/users/me/posts`, and the last registration still panics.
- "`Timeout` middleware skipped for the SSE route" conflicts with the fixed code. `Chain(mux, ..., Timeout(3*time.Second), Auth)` wraps the entire mux, including the SSE route. The code shows no bypass.
- "SSE opts out per connection, below" conflicts with `SetWriteDeadline(time.Now().Add(30 * time.Second))`. The handler sets another finite deadline when it gets an event.
- "client hung up, or the server is shutting down" overstates what closes `r.Context().Done()`. §6.7 says `Shutdown` lets active requests finish. The code does not tie those request contexts to the signal context.
- "Pitfall 1 — the zero-value `Server` that ran out of file descriptors" conflicts with "The pod's file-descriptor limit of 65,536 was not reached". The incident reports an OOM kill.
- "TLS handshake rate went from 36/second to 1,600/second" does not follow from the stated reconnect rate. `24,000 / 30 = 800` per second, or `48,000` per minute, as Pitfall 2 reports. The case study gives no source for the extra handshakes.

## observability_and_opentelemetry/observability_and_opentelemetry.md
**Clips**

- **derived-logger-drops-the-wrapper** (A)
  - Heading: Context-carried attributes: the trace id in every line
  - Idea: A logger derived with `With` slips past the handler that adds trace IDs.
  - Rests on: "Every `log.With(...)` after that logs without a trace id."
  - Steps: 1. Send a log record and its context into the wrapper. 2. Move the trace ID from the context onto the record. 3. Send a `With` call through the wrapper to the inner handler. 4. Move the returned inner handler into the derived logger. 5. Send its next record straight to JSON, leaving the trace ID behind. 6. Replay with `WithAttrs` wrapping the returned handler, so the ID reaches JSON.
  - Numbers: Two overrides in the example. About 70% of log lines lacked `trace_id` in the incident.
  - Nearest: `flush-walks-through-the-writer-wrapper` follows a wrapper chain for one call. Here a call returns a new logger that loses the wrapper for later calls.

- **new-label-sets-merge-into-overflow** (A)
  - Heading: Dashboards went flat at 2000 series and nobody got paged
  - Idea: At the SDK cap, new label sets lose their identities in a shared series while the total keeps counting them.
  - Rests on: "Totals still add up, so the request-rate panel looks normal, but per-customer panels stop showing new customers and a per-route SLO query can miss a route that started failing after the cap was hit."
  - Steps: 1. Send two customers' requests to separate counters. 2. Fill the remaining slots. 3. Route requests from a new customer and route into the same overflow counter. 4. Send another request from an existing customer to its own counter. 5. Move counts from all counters into the total. 6. Follow the new route's query to an empty result.
  - Numbers: The page gives a cap of 2,000. Show two named slots and one overflow slot as a small model.
  - Nearest: `one-label-multiplies-the-series` grows a series for each label set. Here the series stop growing, but the events keep flowing into one shared count.

- **old-buckets-merge-to-make-room** (A)
  - Heading: Metrics
  - Idea: An exponential histogram merges adjacent buckets to make room for a wider range.
  - Rests on: "The exponential form adapts its scale to the observed range and produces at most `MaxSize` buckets."
  - Steps: 1. Drop short requests into buckets on two tracks. 2. Send 40-second requests down both tracks. 3. On the fixed track, drop them all past the 10-second boundary into `+Inf`. 4. On the exponential track, slide adjacent bucket counts together as the scale drops. 5. Drop the long requests into buckets on the widened track.
  - Numbers: The incident gives 10 seconds and 40 seconds. The example sets `MaxSize: 160` and `MaxScale: 20`.
  - Nearest: `one-outlier-coarsens-every-step` widens a grid. Here counts already stored in separate buckets move together to fit new measurements.

**Page faults**

- "The series count is the product of every label's cardinality." That gives the potential combinations if every combination occurs. The same page shows the SDK merging combinations after a cap.
- "11 buckets + _sum + _count            = 13 series per label combination" uses the 11 finite boundaries in the code. A classic histogram also has a `+Inf` bucket, so there are 14 series per combination. The page's inputs give 16,800 series before `user_id`, 3.36 billion after it, and 6.72 TB at 2 KB per series.
- "The day the 2001st combination appears, the SDK folds every new combination into a single series tagged `otel.metric.overflow=true`." The page also says the SDK collects at most 2,000 attribute sets. Keeping 2,000 named sets plus one overflow set gives 2,001.
- "tail sampling in the collector keeping 100% of errors and 100% of traces above 1 second." The same sentence puts a 5% head sampler before the collector. The collector can keep only the errors and slow traces it receives.
- "give the flush a **fresh** context with its own 25-second budget" disagrees with the code. `srv.Shutdown(drain)` and `shutdown(drain)` share one deadline. If the server takes 20 seconds, the flush gets at most 5.

## packages_modules_and_tooling/packages_modules_and_tooling.md
**Clips**

- **same-replace-sends-two-builds-apart** (A)
  - Heading: Pitfall 2 — a `replace` directive shipped to consumers
  - Idea: A committed `replace` sends the SDK's own build to a local checkout while a consumer's build uses the published module.
  - Rests on: "Consumers were unaffected — a dependency's `replace` is ignored — so nobody noticed for four months."
  - Steps: 1. Send an SDK CI build and a consumer build toward the same `go.mod`. 2. Turn the SDK build at `replace` toward `../payments`. 3. Send the consumer build past that directive to the published dependency. 4. Put a changed field on the published path and watch the consumer build stop there. 5. Move the local path into `go.work` and send both CI and consumer builds to the published copy.
  - Numbers: The case study uses `v1.44.0` and reports six weeks of SDK CI builds against the local copy.
  - Nearest: `second-build-pulls-another-library` shows two builds fetching different dependencies. Here the same directive routes one build and is skipped by the other because the SDK has a different role in each build.

**Page faults**

- "Nothing upgrades unless you type `go get`." The MVS example shows how adding a requirement can raise a transitive version. A new requirement for `C v1.7.0` raises the previous selection of `C v1.4.0`.
- "a committed local path breaks every consumer" conflicts with “a dependency's `replace` is ignored.” The local path can affect the SDK's own CI, where the SDK is the main module.
- "`go list -deps ./client` dropped from 140 external modules to 6." That command lists packages. The pipeline counts package paths, so it does not establish either module count.
- "It only stops the go command from asking a public log about a path that would leak an internal repository name." The example also shows `GOPRIVATE` supplying the default for `GONOPROXY`, which bypasses the proxy for matching paths.

## profiling_and_tracing/execution_tracer_and_flight_recorder.md
**Clips**

- **the-trigger-copies-time-before-it** (A)
  - Heading: 4.5 The flight recorder `[1.25]`
  - Idea: The slow request ends and triggers a snapshot that carries its earlier stall out of the rolling trace.
  - Rests on: "Old events fall off the back; `WriteTo` snapshots whatever is currently in the window into a file `go tool trace` can open."
  - Steps: 1. Feed event blocks into the recorder as the request runs. 2. Leave a long gap between the request's block and wake events. 3. When the request finishes, start an on-demand trace on one track and copy the recorder's window to a file on the other. 4. Feed later events into both tracks until the live recorder drops the stall. 5. Open both files and follow the block and wake events in the saved recorder window.
  - Numbers: The recorder example asks for 3 seconds of history and sets `MaxBytes` to 32 MiB. The case study triggers at 150 ms.
  - Nearest: `full-trace-buffer-evicts-before-it-decides` loses a trace while waiting for a decision. Here a trigger copies the preceding runtime history into a file that survives later eviction.

**Page faults**

- "only 3 samples land here, all inside the 2.4 ms of real work" conflicts with the diagram's 100 Hz sampler. Its ticks are 10 ms apart, so at most one lands in that single 2.4 ms running slice.
- "off-CPU  40.7 ms   (94.4% of latency )   <- the answer, invisible to pprof" counts all 4.1 ms of GC assist as off-CPU. The time spent doing mark work during an assist runs on the CPU. The row does not say how much of the assist was waiting.
- "The last `MinAge` seconds" conflicts with section 6.7, which says “the real window is shorter than `MinAge` asked for” when the byte cap wins.
- "Every blocking syscall detaches its P and forces the runtime to create a fresh OS thread" conflicts with the event table's “whether the P was handed off.” A handoff can also use an existing thread.
- "The stalls lasted under 200 ms" conflicts with the case study's captured stall, which includes a 584 ms blocking syscall.

## profiling_and_tracing/profiling_and_tracing.md
**Clips**

- **the-delivery-log-keeps-what-gc-frees** (A)
  - Heading: 4.2 The four heap views, and why picking the wrong one wastes a week
  - Idea: Short-lived objects fill the allocation history while a smaller stream of retained objects fills the live heap.
  - Rests on: "`inuse_*` is a photograph of the warehouse right now."
  - Steps: 1. Send a large stream of decoder objects and a smaller stream of session objects into the heap. 2. Copy each arrival into its site's allocation history. 3. Sweep the decoder objects out of the heap and leave the sessions in the map. 4. Repeat until the decoder dominates the history and sessions dominate the live heap. 5. Slow the decoder stream and show the session pile still growing.
  - Numbers: The incident gives 62% of cumulative allocation to JSON decoding and 94% of live bytes to the session map. Cutting allocation rate by 40% still left RSS at 6 GB after 36 hours.
  - Nearest: `old-objects-keep-coming-back-to-mark` follows old objects through GC. Here each allocation enters two records, and only the live record loses the objects GC frees.

- **new-goroutine-gets-the-tag-at-birth** (A)
  - Heading: 4.4 pprof labels — attribution instead of aggregation
  - Idea: A new goroutine inherits its creator's pprof labels, while an existing worker needs the job to carry those labels.
  - Rests on: "Work handed to a long-lived worker loses its attribution unless the job carries the label set and the worker re-applies it with `pprof.SetGoroutineLabels`."
  - Steps: 1. Clip a tenant tag onto a request goroutine. 2. Start a child and copy the tag onto it as it leaves. 3. Pass another job through a channel to an existing worker, leaving the tag behind. 4. Collect samples from both workers and send only the child's samples to the tenant view. 5. Replay with the job carrying the tag through the channel. 6. Have the worker apply the tag before it runs, so its samples reach the tenant view too.
  - Numbers: One new goroutine and one existing worker illustrate the two paths on the page.
  - Nearest: `queued-task-loses-its-user` shows a queue losing identity. Here the parallel branch shows exactly when pprof copies the tag, and the profile shows where the two workers' samples land.

**Page faults**

- "4.1 The seven profiles the runtime exposes" heads a table with eight rows, including `goroutineleak` and `threadcreate`.
- "`profile` burns 30 seconds of CPU on demand." The 30 seconds are wall time. The page's own example records 94.31 CPU-seconds in 30 wall-seconds.
- "40,883 goroutines parked at one line of `fanout.go` is a leak with an address." The plain profile shows where they are blocked. Section 6.7 says it cannot tell whether they can still wake.
- "Rate 1 stack-walks every one of them." Rate 1 records every blocking event. The reported 400k channel operations per second can include operations that never block.
- "339 of them never made it above 1% of the profile" conflicts with the tenant breakdown. Two other tenants have 5.72% and 4.43%.

## reflection_and_unsafe/reflection_and_unsafe.md
**Clips**

- **the-write-stops-at-the-copy** (A)
  - Heading: 6.4 Settability, addressability, and `Elem()`
  - Idea: Passing a value makes a copy that rejects the write, while passing its address lets reflection reach and change the original.
  - Rests on: “It holds a copy.”
  - Steps: 1. Copy `3.4` from `x` into a separate box. 2. Send `7.1` toward the box and show the write bounce off. 3. Copy the arrow to `x` into a second box. 4. Follow that arrow out of the box to `x`. 5. Slide `7.1` into `x` and push `3.4` out.
  - Numbers: `3.4` and `7.1` come from the `SetFloat` example.
  - Nearest: `copy-keeps-the-number-and-shares-the-list`. Here the write to a reflected copy visibly stops, then dereferencing a copied pointer opens a path to the original.

**Page faults**

- “Every unsafe bug is a `uintptr` that outlived the thing it pointed at.” Pitfall 4 corrupts map keys with `unsafe.String` and a reused buffer. It uses no `uintptr`.
- “a `uintptr` may exist only inside the expression that consumes it” conflicts with pattern 2, which allows an opaque token. The page's `addrOf` example returns one.
- “every method on it panics.” The page calls `IsValid()` on the zero `reflect.Value` to detect a missing field.
- “Everything expensive happens once per type, for the life of the process” overstates what `planFor` does. Two callers can both miss `Load` and build the plan before either reaches `LoadOrStore`.
- “The field marshalled under a name with a leading space, which every JSON client treated as an unknown key and dropped.” The example puts the space after the comma. The name stays `request_id`, and the option ` omitempty` is ignored.

## sync_primitives_and_memory_model/sync_primitives_and_memory_model.md
**Clips**

- **the-lock-stops-letting-newcomers-cut-in** (A)
  - Heading: 4.2 `sync.Mutex` — two modes, one word
  - Idea: A newcomer can beat a woken waiter in normal mode, but starvation mode passes ownership straight to the front of the queue.
  - Rests on: “The mode clears when a waiter acquires and finds either that it waited under 1 ms or that it was the last one in the queue.”
  - Steps: 1. Move one goroutine into the lock and park another at the front of the queue. 2. Release the lock and wake the waiter. 3. Let a running newcomer grab the lock before the waiter reaches it. 4. Show the waiter return to the front after more than 1 ms. 5. On the next unlock, pass the key straight to that waiter and send new arrivals to the back. 6. Hand the key to the last waiter and reopen the direct path.
  - Numbers: The page gives a 1 ms threshold, equal to `1e6` ns.
  - Nearest: `lock-losers-wait-in-line`. This queue changes how the key moves. A newcomer can grab it in one mode, and only the front waiter gets the handoff in the other.

- **the-next-collection-drops-the-spare-buffers** (A)
  - Heading: 6.6 `sync.Pool` mechanics
  - Idea: The first GC moves unused buffers to a spare cache where callers can still get them, and the next GC drops the leftovers.
  - Rests on: “At the start of every GC cycle, the current contents move to a **victim cache** and the victim cache from the previous cycle is dropped.”
  - Steps: 1. Return two buffers to the pool. 2. Sweep both from the active pool into the victim cache. 3. Send one buffer from that cache to a caller. 4. On the next sweep, drop the untouched buffer. 5. Send a later caller through the empty pool to `New`.
  - Numbers: Two buffers illustrate the paths. Two GC cycles come from the page.
  - Nearest: `used-pages-get-a-second-chance`. Here the first sweep moves buffers into a second cache that can still supply a caller before the next sweep empties it.

**Page faults**

- “Sharding cut contention by a further factor of about 47.” The shown arithmetic gives `12,000 / 256 ≈ 47` tenants per shard, including the tenant itself. That is a 256-fold drop in average group size. The page gives no measurement of a 47-fold drop in contention.
- “Replacing the labelled counter with an `atomic.Uint64` per shard, drained every second by one background goroutine, kept per-tenant throttle metrics without paying for the label lookup on the hot path.” The shown increment records no tenant. Even a counter per shard cannot tell which tenants contributed.
- “It runs by default under `go test`, which means this bug is caught by *any* test in the package” conflicts with the testing page's list of default vet checks. That list excludes `copylocks`.

## sync_primitives_and_memory_model/the_go_memory_model.md
**Clips**

- **one-buffer-slot-lets-the-reader-leave-early** (A)
  - Heading: 6.4 Reading a happens-before argument out loud
  - Idea: An unbuffered send waits for the worker to write its result and receive, while one buffer slot lets the sender read the result box while it is still empty.
  - Rests on: “Therefore `print(a)` is guaranteed to print `hello, world`.”
  - Steps: 1. Send the main goroutine to the channel with `0` and park it there. 2. Move `hello, world` from the worker into the shared box. 3. Move the worker to the receive end and pass `0` across. 4. Let the sender continue to the shared box and pick up the result. 5. Replay with one empty slot. 6. Drop `0` into that slot and let the sender reach the empty result box before the worker moves.
  - Numbers: Capacity `0` and `1`, and the sent value `0`, come from §6.4.
  - Nearest: `send-and-wait-or-keep-sending`. This shows what the wait publishes back to the sender: a separate result the receiver wrote before taking the signal.

**Page faults**

- “The map assignment is a multiword write” conflicts with §4.2, which says “A map value is a pointer, but the map's internal structure is not.” Assigning `f.m` copies the map value. It does not copy the internal state.
- “The only things safe to read without synchronisation are package-level variables initialised in `init` or a package-level `var` declaration, because package initialisation is an edge to `main.main`.” The page also lists the `go` edge. A write before `go` can safely publish a local value to the goroutine it starts.
- “The second `Load` returning the same value establishes that no new writer entered between the two loads, so the values read in step 3 came from the generation step 4 ordered.” The code reads `s.ns` and `s.route` before the final check. On an iteration it discards, those reads can already have raced with a writer. It can also accept an unwritten slot because its initial sequence `0` is even.
- “Both statements are true and neither is the question the memory model asks.” The preceding claim that each producer owns a distinct slot fails at wraparound. Positions `i` and `i+4096` select the same slot, so two overlapping writers can make the sequence even while both are still writing.

## testing_benchmarking_and_fuzzing/testing_benchmarking_and_fuzzing.md
**Clips**

- **the-database-closes-before-the-subtests-start** (A)
  - Heading: 4.3 Parallelism, cleanup, and helpers
  - Idea: Parallel subtests wait for the parent function to return, so the parent's `defer` closes their database before they resume, while `t.Cleanup` closes it after they finish.
  - Rests on: “`t.Cleanup(func() { db.Close() })` runs after every subtest completes, parallel or not.”
  - Steps: 1. Open the database and send each subtest from the parent to the `t.Parallel()` gate. 2. As the parent returns, close the database and open the gate. 3. Let the subtests reach the closed database and bounce off. 4. Replay with cleanup waiting at the end of the subtest lanes. 5. Open the gate and let the subtests query the open database. 6. Close the database after the last subtest exits.
  - Numbers: Pitfall 2 gives 140 subtests. Show three as stand-ins.
  - Nearest: `freed-while-the-method-still-runs`. Here the children have yet to start their queries. The same parent return closes the database and releases the children.

**Page faults**

- “A team added `t.Parallel()` to 140 subtests and every one began failing with "sql: database is closed", but only in CI, because locally `-parallel` was 1 on their configured runner.” As §6.3 explains, a limit of 1 caps concurrency after the parent returns. The parent's `defer` still runs first.
- “The tolerance means it cannot assert the actual backoff SCHEDULE, so a bug that made the delays 1s/1s/1s instead of 1s/2s/4s would still pass.” `1 + 1 + 1 = 3` seconds. The test accepts 6.5 to 7.5 seconds.
- “this single test was 1.1% of the suite's entire flake rate.” One failure in 30 runs is 3.33% of runs. The suite's stated rate is 3.1%. A 1.1% share of that rate would be 0.0341% of runs.
- “Two production incidents in one quarter were later traced to races that a single clean `-race` run would have caught.” A run that reports either race is a failing run. §6.6 also says a run can miss races on paths it never takes.
- “Fuzzing without a property to check finds only panics.” §4.7 also lists hangs, which need no property check.
- “5 (2 backoff, 3 fuzzing)” leaves out the nine test-order bugs reported in Step 4. The case study describes `2 + 9 + 3 = 14` bugs, and one of the first two was a rate-limiter refill bug.

## the_runtime_and_garbage_collector/the_runtime_and_garbage_collector.md
**Clips**

- **erased-pointer-sends-the-object-to-mark** (A)
  - Heading: 3. Core Principles
  - Idea: The deletion barrier saves a live object when a goroutine moves its last link behind the collector.
  - Rests on: "Go's barrier actually maintains the **weak invariant**: a black object may point to a white object provided that white object is also reachable from some grey object, which is a strictly cheaper contract to enforce."
  - Steps: 1) The scanner passes A and queues B. 2) A goroutine copies B's link to white C into A. 3) The goroutine erases B's link, and the barrier sends C to the mark queue. 4) The scanner passes B, then takes C from the queue. 5) Replay with no barrier so the sweep takes C while A still points to it.
  - Numbers: Three objects and two pointer writes for the sketch.
  - Nearest: `collector-takes-away-the-inside-arrows`. This clip shows a goroutine moving a live link across the scan boundary and the erased link creating mark work.

- **swept-pages-take-two-roads** (A)
  - Heading: Where memory goes back to the OS
  - Idea: Sweeping frees slots for Go to reuse, and a later scavenger pass returns free pages to the OS.
  - Rests on: "A background **scavenger** goroutine returns free pages with `MADV_DONTNEED` on Linux, which drops RSS immediately for those pages at the cost of a page fault when they are next touched."
  - Steps: 1) The sweeper clears dead objects from two pages. 2) Both pages move to Go's free list with their physical frames still attached. 3) An allocation takes one page straight from the list. 4) The scavenger returns the other page's frame to the OS. 5) A later write to that page faults and gets a frame back.
  - Numbers: Two pages for the sketch. In Pitfall 4, RSS stayed at 7.4 GiB for four minutes after the job freed 6 GiB, then fell to 1.4 GiB after `debug.FreeOSMemory()`.
  - Nearest: `memory-comes-on-the-first-touch`. This clip shows the two paths after sweeping and why only the returned page needs another fault.

- **index-keeps-the-lookup-and-cuts-the-mark-path** (A)
  - Heading: 7. Real-World Examples
  - Idea: An index of offsets lets lookups reach every record in a slab while the collector skips the pointer-free contents.
  - Rests on: "The lesson generalises: large, long-lived, pointer-free data is cheaper as one big `[]byte` (or off-heap) than as a map of small structs, because the collector's cost tracks *pointers*, not bytes."
  - Steps: 1) A lookup follows a map pointer to a loose record. 2) The mark walk fans out along the map's record pointers. 3) The records slide into one slab and the map gets offsets. 4) The same lookup uses its offset to reach the same record. 5) The mark walk reaches the slab and passes over its contents.
  - Numbers: Pitfall 5 gives 12 million entries and 340 ms versus 22 ms of mark CPU per cycle, about 15.5 times as much before the change.
  - Nearest: `old-objects-keep-coming-back-to-mark`. This clip shows how changing the layout cuts the paths that one Go mark pass must follow.

**Page faults**

- "The two stop-the-world phases scan goroutine stacks' roots and finish bookkeeping." The phase table puts root scanning in concurrent mark. The hybrid barrier section says mark termination no longer rescans every stack.
- "Up to `t3` the peak is simply `2 x live`, exactly what `GOGC=100` prescribes." The page's formula includes roots. Its example gives `300 + (300 + 12) = 612 MiB`, versus `2 × 300 = 600 MiB`.
- "`GOGC=off` plus a hard `GOMEMLIMIT`" conflicts with the page's statement that the GC CPU limiter lets memory exceed `GOMEMLIMIT`.
- "`goroutine stacks, 20k x 8 KiB        160 MiB`" gives the wrong size. `20,000 × 8 KiB = 156.25 MiB`. With the other listed amounts, the total is 1,104.25 MiB, still above 1,024 MiB.
- The Pitfall 2 trace gives `850 MB goal` with `41 MB stacks` and an 850 MiB limit. The page's own formula gives a limit-derived goal of at most `850 - 41 = 809 MiB` before other runtime costs.
- "The map holds no strong reference, so an entry nobody else holds is dropped at the next cycle: this deduplicates live values, it does not retain hot ones." The same section says GC only queues the cleanup. The map entry remains until the callback deletes it.

## time_io_and_stdlib_essentials/time_io_and_stdlib_essentials.md
**Clips**

- **json-leaves-the-stopwatch-behind** (A)
  - Heading: 2. Intuition
  - Idea: A JSON round trip removes the monotonic reading, so the same start instant produces a different elapsed time after a wall clock step.
  - Rests on: "A `time.Time` that went through JSON and came back has a wall reading and no monotonic reading, so a subtraction that was rock-solid in a unit test goes negative in production the one night NTP steps the clock backwards by 40 ms."
  - Steps: 1) Take a start mark from each clock and pair them. 2) Keep one pair local and send a copy through JSON, where only the wall mark passes. 3) Advance both clocks, then step the wall clock back. 4) Send both starts to the elapsed-time check with the same end reading. 5) Draw the local interval forward on the stopwatch and the decoded interval backward on the wall clock.
  - Numbers: The 40 ms backward step is from the page. With 20 ms of work in the sketch, the results are `+20 ms` and `20 - 40 = -20 ms`.
  - Nearest: `last-write-wins-clock-skew`. This clip shows serialization removing one reading and forcing the elapsed-time check onto the clock that moved.

- **the-last-bytes-arrive-with-eof** (A)
  - Heading: 6.6 `io` as an algebra
  - Idea: A read can carry data and EOF together, so taking the exit first can throw away valid bytes.
  - Rests on: "Code that checks the error before processing `p[:n]` loses the last chunk of every stream that returns them together."
  - Steps: 1) Send a full chunk from the reader to the output. 2) Send a short chunk and an EOF marker in the same return. 3) Let the EOF marker open the exit and carry the short chunk away with it. 4) Replay and move the short chunk to the output first. 5) Let the EOF marker end the loop.
  - Numbers: An example 4-byte buffer gets 4 bytes, then 2 bytes with EOF. The outputs hold 4 and 6 bytes.
  - Nearest: `one-stream-lane-closes-before-the-other`. Here the data and the end marker arrive in the same return, and the order of the checks decides whether the data survives.

- **the-sniffed-prefix-goes-back-in-front** (A)
  - Heading: 4.2 The `io` interface algebra
  - Idea: `MultiReader` feeds the saved prefix to the next reader before it continues from the source's advanced position.
  - Rests on: "Prepend a sniffed header back onto a stream"
  - Steps: 1) Pull the prefix from the stream into a scratch buffer. 2) Move the source cursor past those bytes. 3) Let the detector inspect the scratch buffer. 4) Feed the buffered prefix to the parser. 5) Switch to the unread source when the prefix ends.
  - Numbers: The code sets aside 512 bytes and replays `head[:n]`. Show a source with more than 512 bytes so both readers supply data.
  - Nearest: `body-can-be-read-only-once`. This clip shows how the saved bytes rejoin the unread stream without moving the source cursor back.

- **one-more-byte-proves-the-body-is-too-large** (A)
  - Heading: 4.2 The `io` interface algebra
  - Idea: A one-byte probe tells an exact-size body from a longer body with the same prefix.
  - Rests on: "Truncation at `n` bytes."
  - Steps: 1) Send two bodies with the same prefix toward two readers. 2) Stop both reads at the limit and show the same bytes in each result. 3) Replay with room for one more byte. 4) Let one source end and the other send one extra byte. 5) Pass the exact-size body and route the longer one to the 413 response.
  - Numbers: Section 6.8 sets the limit at `8 << 20`, or 8,388,608 bytes. The probe reads up to 8,388,609 bytes.
  - Nearest: `announced-bytes-too-few`. Here one extra read distinguishes two bodies that look identical at the cap, with no announced length needed.

**Page faults**

- "The loop simply ends and the program reports success on 41% of the file." The stated import count is `90,412 ÷ 118,000 ≈ 76.62%`. Section 6.10 also says `scanner.Err()` reports `bufio.ErrTooLong`.
- "Marshal, unmarshal, `Round`, `Truncate`, `UTC`, `Local` and `In` all return a `Time` with no monotonic part." The page's JSON round trip shows that marshal produces encoded data. Unmarshal restores the wall-only `Time`.
- The heading says "half the samples were negative". The impact paragraph gives 11%. If the stated 40 ms bounds clock error between hosts, a true p99 of 180 ms could fall to 140 ms at most, so clock skew alone cannot explain 4 ms.
- The tradeoff table says `io.LimitReader` + `ReadAll` fails with "a typed 413". The example sends 413 explicitly after testing `len(body) > maxBody`.
- "The documented contract is that `Wait` closes the pipes after seeing the command exit, so any read after `Wait` is a race with the close." Once `Wait` returns, it has already closed the pipe.
- "BROKEN: six defects in forty lines." The code numbers seven defects.
- "Every retained entry pointed at the same 64 KB array, so `pending` looked like 40,000 distinct lines and was in fact 40,000 copies of the most recent one, while pinning the buffer." The slice headers can keep different offsets and lengths into the array. Sharing the array does not make each entry a copy of the last line.
- The case study attributes "340 live tickers" to rotated files. Section 6.3 says unreferenced tickers can be collected from Go 1.23 onward. The shown `tail` keeps the ticker only in a local variable.
- "The final ship happens inside tail's ctx.Done branch, bounded by a 20s context so it always completes inside the 30s grace period." The branch passes the already canceled `ctx` to `s.ship`. The code creates no 20-second context.
