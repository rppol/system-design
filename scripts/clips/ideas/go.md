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
