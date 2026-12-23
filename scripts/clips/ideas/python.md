# Clips, stills and page faults: python

Section: `src/main/java/com/rutik/systemdesign/python/`. A = the page is hard to understand without the clip. B = the clip helps.

## async_patterns_and_pitfalls/async_patterns_and_pitfalls.md

### Clips

**hang-never-trips-the-breaker** (A)
- Place: 6.9, "The trap: a timeout does not trip this breaker"
- Idea: a timeout outside the breaker cancels the call, the cancel passes `except Exception`, so the fault count stays 0 while each call hangs.
- Rests on: "`asyncio.CancelledError` inherits directly from `BaseException` (since 3.8), so the `except Exception:` arm above never sees it."
- Steps: 1 timeout box around the breaker box around a call, count 0, opens at 5. 2 call 1 goes to a dead service and waits. 3 the timeout fires and sends a cancel. 4 the cancel goes past `except Exception`, count stays 0. 5 calls 2 to 5 do the same, breaker still CLOSED. 6 start again with the timeout inside the breaker. 7 each timeout adds 1. 8 at 5 the breaker opens and the next call fails at once.
- Numbers: threshold 5 and "breaker._failures == 0" from 6.9.
- Diagram: adds to the state diagram.
- Same idea: `backend/` and `hld/` breaker pages. Not **breaker-opens-and-tests** (states only).

**break-leaves-the-cleanup-for-later** (A)
- Place: 6.8 cause 2, and Pitfall 5
- Idea: a `break` out of `async for` does not run the generator's `finally`; it runs a loop turn later, and `aclosing()` runs it at the exit.
- Rests on: "asyncio's asyncgen finalizer hook (PEP 525) schedules aclose() as a task, so cleanup lands at least one loop iteration later even in CPython"
- Steps: 1 consumer reads from a generator that holds a connection. 2 it breaks. 3 the code after the loop runs, the connection is still open. 4 the loop puts aclose() in line as a task. 5 one turn later finally runs and closes. 6 start again with aclosing(). 7 at the exit of the block aclose() is awaited. 8 the connection is closed before the next line.
- Numbers: order "after-break, one loop tick, gen-finally" from the code comment.
- Diagram: none on the page.
- Same idea: `iterators_and_generators`, `context_managers_and_exceptions`.

**unheld-task-is-collected** (A)
- Place: 6.8 cause 1, Pitfall 2
- Idea: the loop holds only a weak reference to a task, so a task that nobody keeps can vanish before it ends; a set keeps it until done.
- Rests on: "A weakref set would defeat the purpose — the loop only keeps a weak reference itself, which is exactly why an untracked task can vanish mid-flight."
- Steps: 1 handler makes a task, dashed link from the loop. 2 handler returns "queued". 3 task waits on sleep(2). 4 the collector finds no strong link and drops it, the save never runs. 5 start again: add the task to a set, solid link. 6 task ends and saves. 7 done callback takes it out of the set.
- Numbers: 2 s from the code.
- Diagram: none.
- Same idea: `asyncio_and_event_loop` pages.
- Doubt: Python docs say "may" vanish; keep that word.

Uses **event-loop-freeze** (5.1, 6.1, Pitfall 1), **retry-storm-with-jitter** (6.6), **full-queue-slows-the-sender** (6.5), **breaker-opens-and-tests** (6.9), **littles-law-shop** (6.4).

B: **same-permits-slower-service** (50 permits give 500 req/s at 0.1 s and 100 req/s at 0.5 s).

### Stills
- Pitfall 1 "Walk one example": xychart of the backlog over 10 s, 0 to 4,900 at 500 in and 10 served a second.

### Page faults
- 6.4 code comment: "Illustrative numbers for a 100 req/s downstream limit" then "Semaphore(50) ... 0 × 429 errors" and "≈ 50 / 0.1s = 500 req/s (sustained)". 500 a second is 5 times the limit.
- Best Practice 2: "Set the semaphore value to 80% of the documented rate limit". 6.4 says a semaphore sets a number in flight, not a rate (C = RPS x L).
- Case study, BROKEN: "spawns up to 5,000 concurrent connections per batch". Pitfall 3: "httpx's default Limits are max_connections=100".
- Case study, FIX: `asyncio.timeout(8.0)` wraps `_breaker.call`, the flaw that 6.9 names ("exactly what the case study below does"). The fixed client keeps it.
- 6.9 code: a cancelled half-open probe runs neither arm, so `_half_probes` stays 1 and the state stays HALF_OPEN; each later call raises "probe in progress".
- 7.3 `generate`: returns `StreamingResponse` inside `async with httpx.AsyncClient(...)`. The client closes at the return, before `event_stream` reads it.
- Pitfall 1: "Take Section 1's framing — a FastAPI service at 500 req/s meeting a 100 ms blocking call". Section 1 says 500 concurrent requests and 200ms.

## asyncio_and_event_loop/asyncio_and_event_loop.md

### Clips

**caught-cancel-ends-as-a-result** (A)
- Place: 14 Step 3, and Pitfall 2
- Idea: cancel() only puts an error in at the next await; a wide except takes it, and the task ends as if it had a normal result.
- Rests on: "`except BaseException` catches it, so the child ends as a normal task with the result `\"ERROR\"`, and `task.cancelled()` is `False`."
- Steps: 1 a task waits at await client.get. 2 cancel() is called, the task has not stopped yet. 3 at the await, CancelledError goes in. 4 except BaseException takes it. 5 the task returns "ERROR", cancelled() is False. 6 the caller reads it as a supplier fault. 7 start again with except Exception: the error goes past. 8 the task ends as cancelled.
- Numbers: none.
- Diagram: adds to the exception tree flowchart. Keep both.
- Same idea: `structured_concurrency.md`, `async_patterns_and_pitfalls`.

Uses **one-call-fails-the-others-keep-running** (lld; gather against TaskGroup, 5 and Q3), **pool-serves-in-waves** (backend; Semaphore(3) rounds, 14), **event-loop-freeze** (Pitfall 1), **unheld-task-is-collected**, **task-waits-thread-works-on** (2).

B: **eager-task-runs-on-the-create-line** (6: default factory logs "after create_task" first, eager factory runs the body first). **deadline-cuts-the-third-round** (14: 10 URLs, 3 permits, 2 s, 6 results).

### Stills
- 6 "create_task()": two time lines for A 0.3 s and B 0.1 s, one after the other (0.4 s) and both as tasks (0.3 s). Under them ten 1 s calls, 10.0 s against 1.0 s.

### Page faults
- 4 gather(): "With `return_exceptions=False` (default), the first exception cancels remaining awaitables and propagates." 6 says `gather` "raises the first exception at once and leaves the other awaitables running". The 8 table row "First exception cancels all" has the same fault. Its row "Scope exit cancels children" is also wrong for TaskGroup: a normal exit waits for them.
- 6 eager task start: `quick()` only does `return i` and never appends "ran", so `['after create_task', 'ran']` cannot be the output of the code shown.
- 5 "Event Loop Main Loop": edge "no tasks remain" to "loop exits". 6 says `asyncio.run` stops when the main coroutine ends and then cancels the tasks that are left.
- Q15: "During shutdown, uvicorn sends SIGTERM". SIGTERM is sent to uvicorn, not by it.
- 14 table and walk: "6 of 10 FetchResults" at a 2.0 s deadline needs round 2 to end by 2.0 s, with calls of 1 s or more each (`httpbin.org/delay/1`). Doubt: 3 is the likely count.

## asyncio_and_event_loop/event_loop_internals.md

### Clips

**callback-waits-until-the-loop-wakes** (A)
- Place: Q5, "call_soon_threadsafe wakeup pipe" in section 5
- Idea: call_soon from another thread adds the callback but the loop sleeps on in select; the thread-safe form also sends one byte that wakes it.
- Rests on: "In a test with a 1 s timer pending, a callback from another thread ran after about 0.94 s with `call_soon` and after less than 3 ms with `call_soon_threadsafe`."
- Steps: 1 the loop sleeps in select, a timer is 1 s away. 2 thread A calls call_soon, the callback sits in _ready. 3 the loop sleeps on. 4 the timer wakes it, the callback runs after 0.94 s. 5 start again with call_soon_threadsafe. 6 the callback goes into _ready, one byte goes to the socket pair. 7 select returns, the callback runs, under 3 ms.
- Numbers: 1 s, 0.94 s, 3 ms from Q5.
- Diagram: can replace the sequence diagram of section 5 only if both socket names stay. Else add.
- Same idea: `threading_and_multiprocessing`, `backend/` server pages.

**new-callbacks-wait-for-the-next-tick** (A)
- Place: 6.1, "ntodo ... snapshotted before the drain"
- Idea: the loop counts _ready before it starts, so a callback added during the drain runs one tick later, after a new poll.
- Rests on: "Any callbacks added to `_ready` *during* step 6 — a done-callback calling `call_soon`, a Task rescheduling itself after a bare `yield` — are deferred to the *next* tick."
- Steps: 1 _ready holds A, B, C. 2 the loop notes ntodo = 3. 3 A runs and adds D at the back. 4 B and C run. 5 count is 3, so the loop stops; D stays. 6 next tick: poll with timeout 0, I/O callbacks come in behind D. 7 then D runs.
- Numbers: 3 is an `example`.
- Diagram: adds to the six-step tick flowchart.
- Same idea: none.

Uses **event-loop-freeze** (built, placed here; it already shows the order of 6.4), **unheld-task-is-collected**, **one-call-fails-the-others-keep-running** (Q16).

B: **main-returns-and-the-tasks-are-cancelled** (Pitfall 3: gather not awaited, "fetch ran" never prints).

### Stills
- None. The flowcharts and the walk tables cover the tick, the step and the timeout.

### Page faults
- Q9: "multiple Tasks wait on a single Future (the event's internal future)" for `asyncio.Event`. Event keeps one future for each waiter.
- 6.2: "The `SEND` opcode calls `awaitable.__await__()` to get an iterator". The call is made by `GET_AWAITABLE` before `SEND`.
- 6.2: the Task "receive[s] `self` (the Future) as the `StopIteration`-value or as the yielded value". A yield is not a StopIteration.
- 4.2 table: `asyncio.Handle` and `asyncio.events.Handle` are one class, listed as two.
- 6.6 and Q8: uvloop's `uv_getaddrinfo` is "truly async". libuv runs getaddrinfo on its own thread pool. needs source.
- 6.6 and Q8: "released during entire libuv loop iteration" for the GIL. The Python callbacks in that iteration need the GIL.
- 6.5 flowchart (doubt): `sock_recv` tries `recv` first and adds a reader only when that would block.

## asyncio_and_event_loop/structured_concurrency.md

### Clips

**waiter-leaves-shielded-work-runs-on** (A)
- Place: 6.2 shield, Pitfall 3, Q "shield ... long operations"
- Idea: cancel stops the one that waits at once, but the shielded work goes on with no owner.
- Rests on: "If the outer task is cancelled, the awaiter exits immediately; the shielded\ntask continues running as a detached fire-and-forget task."
- Steps: 1 a task waits on shield(commit) inside a task group. 2 cancel comes. 3 the shield takes the cut: the commit goes on. 4 the waiter gets CancelledError and leaves. 5 the group ends. 6 the commit still runs, no one reads its result. 7 it ends late.
- Numbers: none.
- Diagram: none on the page.
- Same idea: `asyncio_and_event_loop.md` Q18. One clip, owner here.
- Do not use the 6.2 code comment, see Page faults.

Uses **one-call-fails-the-others-keep-running** (section 5 sequence, Q "one task raises", per-task timeouts), **siblings-run-on-after-the-timeout** (14 client time-out), **caught-cancel-ends-as-a-result**.

B: **error-group-splits-by-type** (two `except*` clauses both run on one group; the ASCII tree in 5 shows most of it). **first-answer-cancels-the-rest** (6.5 race).

### Stills
- None. Section 5, the 14 walk tables and the choice flowchart cover the structure.

### Page faults
- Section 9 lifespan code: "On shutdown, TaskGroup cancels kafka_consumer_loop and waits". A normal exit of the block waits and does not cancel, so a loop that never ends hangs the shutdown. Section 9 says so itself: "A task group waits for all tasks before the `async with` block exits."
- 6.1 text: "it does *not* use `asyncio.wait(..., return_when=ALL_COMPLETED)`". The flowchart under it has the node "asyncio.wait(tasks) ALL_COMPLETED".
- 4.5 and 8 tables: gather "Cancels others by default". `asyncio_and_event_loop.md` 6 and `event_loop_internals.md` say the others keep running.
- 6.2 code comment: "CancelledError is delivered after shield exits". The Q on shield says "the awaiter exits immediately".
- Q "single slow downstream": a per-task timeout "raises `TimeoutError` inside the group, which cancels all siblings". 14 says of the same choice "one slow provider fails alone instead of cancelling its siblings".
- 5, 11, Q "outer task is cancelled" and 14 results: a client disconnect raises `CancelledError` in the handler under uvicorn. Doubt: uvicorn sends `http.disconnect` and does not cancel a plain request handler. needs source.

## c_extensions_and_native_interop/c_extensions_and_native_interop.md

### Clips

**native-call-keeps-the-lock** (A)
- Place: 6.2, Pitfall 1
- Idea: a native call that never lets go of the GIL makes eight threads run one after the other; with detach they run side by side.
- Rests on: "Eight threads calling a 400ms function serialize into 3.2s instead\nof overlapping into 400ms."
- Steps: 1 eight threads, one lock. 2 thread 1 takes it and runs 400 ms of Rust. 3 the other seven wait. 4 they take turns, the clock reaches 3.2 s. 5 start again with py.detach. 6 each thread gives the lock back before the work. 7 eight bars run side by side, done at 400 ms on 8 cores.
- Numbers: 8, 400 ms, 3.2 s from the page.
- Diagram: adds to the crossing flowchart.
- Same idea: `the_gil_and_free_threading`, `threading_and_multiprocessing`.

**borrowed-item-freed-while-still-listed** (A)
- Place: Pitfall 2
- Idea: returning a borrowed reference lets the caller take one count too many, so the object dies while the list still points to it.
- Rests on: "The list still\nholds its own reference, so the count is now one lower than reality."
- Steps: 1 a list holds an object, count 1. 2 first_item hands out the pointer and adds nothing. 3 the caller thinks it owns it. 4 the caller does DECREF: count 0. 5 the object is freed, the list still points there. 6 a later read of the list crashes. 7 start again with INCREF: count 2, then 1, the object lives.
- Numbers: counts 1, 2, 0 are `example`.
- Diagram: none.
- Same idea: `cpython_memory_model` refcounts, `rust/` FFI.

Uses nothing else here.

B: **one-import-turns-the-lock-back-on** (5 second flowchart, Pitfall 5; the flowchart shows most). **slice-moves-no-bytes** (5.4; the ASCII picture shows it). **one-call-or-five-million** (Pitfall 6).

### Stills
- Case study "The accounting": xychart of ms for each event, 21.40, 0.71, 0.52.

### Page faults
- Case study: "At 40,000 events/second" with "Mean time per event: **21.4ms**" needs 856 cores (40,000 x 0.0214 s). The fleet was "24 instances", machine "8-core", so 192 cores.
- 6.2 `checksum_rayon` and Pitfall 1 fixed `compress`: the return type is `PyResult<...>` and the body returns the bare value of `py.detach`, so neither compiles.
- 5.4 shows `mv[:, 1:3]`. CPython `memoryview` raises `NotImplementedError` for a slice in two dimensions.
- 5 first flowchart caption: "The two red nodes are the seal opening and closing". Those nodes use the orange class, and no node is red.
- 6.9 comment: `list(buf)` is "~8 MB of PyObject headers". 8 MB is the pointer array; a million int objects add about 28 MB.
- 3 point 4: "a 200MB array ... costs a 200MB copy plus a million object allocations". 200 MB of 8 byte floats is 25 million.
- Pitfall 5 code: `if ... not sys._is_gil_enabled.__self__ is None: pass` does nothing.
- 6.10: a "Cython `cdef`-typed function" is in a table of calls timed from Python. Python cannot call a `cdef` function.
- Pitfall 3 (doubt): `PyList_GET_ITEM` under `Py_LIMITED_API` should fail to build or load, not slip through to 3.14. needs source.

## case_studies/case_studies.md

Clips: none. An index page. The dependency map is a fine still.

## case_studies/cross_cutting/benchmarking_python_correctly.md

### Clips

No A. The warm-up rewrite of the bytecode is the clip of `performance_and_profiling/the_modern_cpython_runtime.md`; this page can use it at 2 and 6.1.

B: **small-share-caps-the-win** (6.4: a part of 3% made 40% faster gives 1.2%). **two-knobs-moved-at-once** (14: version and PGO change together, the gate flowchart shows the check).

### Stills
- 14 results table: bars 4.18, 4.02, 5.47 ms for each record, marked PGO or no PGO.
- 6.4: one request bar with a 3% slice, before and after the 40% cut.

### Page faults
- 6.3 code: `setup="gc.enable()\nimport gc\n..."` calls `gc` before the import, so it raises `NameError`.
- 4.1: "`-o` prints the best raw timing". `python -m timeit` has no `-o`. needs source.
- 3.1 and 4.1: `timeit` "Handles warm-up" and both tools discard warm-up runs. `timeit` discards nothing; the page's own 6.1 and Pitfall 1 warm up by hand.
- 6.2 and Q: free-threaded single-thread penalty "roughly 5-10%". `c_extensions_and_native_interop.md` says "about 1% to 8%".

## case_studies/cross_cutting/choosing_a_concurrency_model.md

### Clips

No A of its own. The page is a choice guide, and its moving ideas belong to other pages. Uses **event-loop-freeze** (Pitfall 2, 14 step 3), **native-call-keeps-the-lock** (Pitfall 1), **fork-copies-a-held-lock** (Pitfall 5, `threading_and_multiprocessing`).

B: **one-import-turns-the-lock-back-on** (Pitfall 3). **cpu-time-against-wall-time** (6.1; do not make it before the code fault below is fixed).

### Stills
- 6.1: two pairs of time lines over one wall-clock window, four waiting threads and four computing threads under one GIL, with the CPU seconds of each.

### Page faults
- 6.1 code: `return cpu / wall / n_workers` with "Near 1.0: one core was busy the entire time". Under the GIL, `cpu` is about `wall`, so 4 threads give about 0.25, not 1.0. The diagram, Q and 13 use the same threshold.
- Pitfall 4: `reference_index` is a module global "captured by a closure and re-pickled on every submit()". A top-level function is pickled by name and its globals are not sent. A real closure cannot be pickled at all. Only a bound argument (`functools.partial`) is re-sent. The Q and 13 repeat "closure".
- 14 step 2: the new design "does not pay an OS thread per concurrent in-flight audit call". Its code uses `asyncio.to_thread`, which holds one pool thread for each call in flight.
- 8, 4, Q: penalty "roughly 5-10%". `c_extensions_and_native_interop.md` says about 1% to 8%.
- 5 flowchart (doubt): "large" payload goes to a process pool and "small" to an interpreter pool, while the page says both pickle at the same cost.

## case_studies/design_a_cpu_bound_batch_pipeline.md

### Clips

**eight-workers-one-hash-at-a-time** (A)
- Place: 4.1 `ThreadPoolExecutor`, use again at 4.4.
- Idea: eight threads overlap in the 20 ms of C code, then wait in line for the 15 ms of Python hashing; without the GIL the hashes overlap too.
- Rests on: "The ~15ms `phash()` portion does not — it is pure Python bytecode, so every thread serializes on the GIL for that slice."
- Steps: eight lanes, one image each; C parts run side by side; first lane takes the GIL to hash; the others wait in line; hashes finish one by one; count images per second; remove the GIL; hash bars run side by side.
- Numbers: 20 ms and 15 ms (2); 28.6, 62 (4.1), 230 (4.4) images/sec.
- Diagram: adds to 3 "Four ways to run" boxes. Fix the 62 figure first (faults).
- Same idea: **native-call-keeps-the-lock** (`c_extensions_and_native_interop`) is about a C call; this one is the mixed job.

Uses **fork-copies-a-held-lock** (9 Pitfall 1), **one-import-turns-the-lock-back-on** (9 Pitfall 3).

B: **index-shipped-with-every-task** (4.2: 80 MB goes down the pipe on each submit, then once per worker).

### Stills
- 2: one 35 ms image bar, 20 ms C (no GIL held) and 15 ms Python (GIL held).
- 9 Pitfall 2: worker RSS saw-tooth, 180 MB up to 512 MB, killed, restarted.

### Page faults
- 4.1: 62 images/sec from 8 threads. 15 ms under the GIL caps it at 1/0.015 = 66.7, so 62 fits, but 4.1 also says the GIL serializes; 7.5x for processes on 6 fast + 6 slow cores is a doubt.
- 2: 16.2 cores is computed from 463/s, then "1,400,000 / 86,400" at 3x is fine; "Cores needed at peak" 48.6/0.70 = 69.4 ok.
- 3 component list: "one of the four models"; 4.4 audit needs "Pillow's wheel" support, 11.x with `#8199` open. needs source.
- 4.3: quotes "submit()/map() serialize the callable and arguments using pickle" as "PEP 734's own description"; `choosing_a_concurrency_model.md` gives the same words as the `concurrent.futures` docs. needs source.
- 8(c) and 9 Pitfall 2: `max_tasks_per_child` is "available on `multiprocessing.Pool`; achievable with `ProcessPoolExecutor` by recycling the pool". `ProcessPoolExecutor` has a `max_tasks_per_child` argument since 3.11. `multiprocessing.Pool` calls it `maxtasksperchild`.
- 9 Pitfall 3: a fall back "from the measured 230/sec back toward 62/sec" is "a 3.7x capacity loss"; 230/62 = 3.7 ok. 8(e) and Pitfall 3 say the check "catches this only if it happens before any extension import re-enables the GIL"; a check catches it only after the import.
- 9 Pitfall 4 and Q: 1.8 ms x 463 = 833 ms of CPU per second "roughly 2.4% of the total core-second budget". The budget is 16.2 core-seconds per second, so it is 5%.
- 10: interpreter RSS "~78 MB" x 8 = 620 MB ok, but 24 x 78 MB assumes one process holding 24 interpreters (ok); "processes ... multiply per-worker overhead" fine.
- Q "Pool.map vs imap_unordered": `ProcessPoolExecutor.map` returns an iterator, not a list, and has no `imap_unordered`.
- Q and 4.2: says "closure captured the table"; the code uses `functools.partial`, not a closure.
- 4.2 (doubt): 8 workers x 80 MB index loads, yet the parent also builds `reference_index`; fine. 6: "six and a half years (January 2013 to October 2019)" is 6 years 9 months.

## case_studies/design_a_high_throughput_logging_pipeline.md

### Clips

**full-log-queue-drops-the-oldest** (A)
- Place: 4.2, with 3 sequence diagram and 10.
- Idea: a stalled sink fills the queue while the request keeps returning; unbounded grows memory, bounded throws the oldest record out.
- Rests on: "On a full queue, drop the OLDEST buffered record to make room for the newest one, rather than blocking the caller or raising."
- Steps: request enqueues, returns; listener sends to the sink; sink stalls, listener stuck; queue fills to 2,000; next record pushes the oldest out; drop counter ticks; sink recovers; queue drains.
- Numbers: 400/s x 5 s = 2,000 (2); about 1 MiB; unbounded about 745 MB in an hour (4.2).
- Diagram: adds to 3 "Sequence: one log call while the network sink is stalled".
- Same idea: **full-queue-slows-the-sender** (hld) blocks the sender instead; `stdlib_datetime_and_logging` can use this clip.

**fork-leaves-the-listener-behind** (A)
- Place: 9.4.
- Idea: after `fork` the child has the queue but no thread that drains it.
- Rests on: "The child process starts with exactly one thread (the one that called `fork()`), so the `QueueListener`'s background thread simply does not exist in the child"
- Steps: parent: request thread, queue, listener thread; fork copies memory; only one thread appears in the child; child logs; records pile up; nothing reads; start the listener inside the child; queue drains.
- Numbers: none.
- Diagram: none on the page.
- Same idea: **fork-copies-a-held-lock** (`threading_and_multiprocessing`) is the lock half. One clip with two endings is also possible.

B: **record-walks-up-to-the-parent-logger** (9.5: `propagate` True writes it twice; `stdlib_datetime_and_logging` can share it). **side-path-skips-the-redaction** (9.6: formatter redacts the string only). **f-string-is-built-before-the-level-check** (9.3).

### Stills
- 9.6: `LogRecord` with two readers, formatter (masked) and a second queue (raw), then the Filter placed before the fork.
- 9.2: one deploy time line, SIGTERM, 10 s grace, records left in the queue.

### Page faults
- 4.5 and 10: the filter is added to logger `app.cache` with `keep_fraction`; fine. But 4.5 comment says the filter "runs regardless of the logger's own level" and the text below says it "runs after the level check". The two disagree.
- 4.7: `dictConfig` builds a `queue` handler with its own `queue.Queue`, then the listener is built on a variable `log_queue` that the config never creates. The listener drains a different queue.
- 4.7: filter `otel_correlation` and the `app` logger are fine, but `root` also uses `queue`; `"queue": {"()": "queue.Queue", ...}` inside a `()` factory handler is passed as a plain dict. needs source.
- 4.2 text: "The unbounded version fails closed ... bounded version fails open"; fine. 4.2 code comment: 400 x 3600 x 517 B = 745 MB ok (decimal).
- 2: "~36 bytes each with its JSON key" for two 32-hex ids, then `span_id` is 16 hex and the lines add 46 + 30 = 76. 265 + 76 = 341 ok.
- 9.2: `.start()` runs the listener "as a non-daemon thread by default in most configurations". CPython starts it as a daemon thread. needs source.
- 8b: queue over 80% and drop counter fine. 8d: `_shutdown` calls `listener.stop()`; on a full queue `stop()` uses `put_nowait` for the sentinel and can raise `queue.Full`. needs source.
- 4.1: says the `finally` hook is needed for `SIGTERM`; ok.
- 10: 36.6 GiB x 30 = 1,098 GiB ok. 0.60 x 36.6 + 0.4 x 36.6 x 0.01 = 22.1 ok.

## case_studies/design_a_memory_efficient_cache.md

### Clips

**key-evicted-between-the-check-and-the-read** (A)
- Place: 4.7, again at 9 Pitfall 5.
- Idea: two threads run without a GIL; one finds the key, the other evicts it before the first reads it.
- Rests on: "two threads can now genuinely observe \"key present,\" have it evicted mid-flight by another thread, and dereference it"
- Steps: full cache; thread A checks key k, present; thread B inserts and evicts k; A reads k; `KeyError`; both bump a counter from the same value; one count is lost; add the lock; A finishes first, then B.
- Numbers: 5 to 9 crashes; 104,884 of 159,990 counted (4.7 table).
- Diagram: none; adds to the 4.7 table.

**lock-held-across-the-fetch** (A)
- Place: 9 Pitfall 4 and 4.8.
- Idea: with the lock around the 40 ms fetch, 16 misses on different keys run one after another; lock only the bookkeeping and they overlap.
- Rests on: "every concurrent miss for *any* key serialized behind whichever thread was mid-fetch"
- Steps: 16 threads miss; one takes the lock and fetches; others queue; bars run end to end; last one ends at 640 ms; move the lock; 16 fetches overlap; all end near 40 ms.
- Numbers: 40 ms, 16, 640 ms (9).
- Diagram: adds to 3 flowchart.
- Same idea: **slow-call-holds-the-connection** is the pool form; this is the lock form.

**value-dies-on-the-next-line** (A)
- Place: 4.5 and 9 Pitfall 2.
- Idea: a `WeakValueDictionary` holds no strong reference, so the new object dies when the statement ends.
- Rests on: "pure refcounting reclaims `Big(key)` the instant the assignment statement finishes"
- Steps: make `Big(1)`, count 1; store weak arrow; statement ends, count 0; object freed; entry drops; next line reads; `KeyError`; give the cache a strong reference; entry stays.
- Numbers: counts 1 and 0.
- Diagram: none.
- Same idea: **unheld-task-is-collected** (`async_patterns_and_pitfalls`) has the same shape.

B: **two-objects-keep-each-other-alive** (4.6; `cpython_memory_model` owns cycles). **both-miss-both-compute** (4.8: two misses on one key compute twice). **instance-method-cache-pins-self** (9 Pitfall 3; `decorators_and_closures` owns it). The LRU move-to-front uses the LRU clip of `cs_fundamentals`.

### Stills
- 4.4: `lru_cache` dict pointing into a circular doubly linked list with the root node, and the three code paths by `maxsize`.
- 10: the 200 MiB budget bar (180 MiB base, 160 MB at 100,000 entries).

### Page faults
- 4.1: `sys.getsizeof(lst)` is called on `list(range(1000))`; "8856 bytes" for `lst2` while the first list gives 8,056. 25,520 = 16,000 (1000 objects of 16) + 9,520; doubt, needs a run.
- 4.1: "small ints 0-256 are cached singletons ... most of those 1000 getsizeof calls are re-measuring the same 28-byte int objects". `range(1000)` gives 1000 different values, and only 257 of them are cached.
- 4.2: "both interpreters" text says `data_model_and_objects` measured 96 vs 56 bytes; here 136.1 vs 96.1. Delta 40 ok.
- 4.5: the `get_broken` comment trap is fine. 4.7 table: GIL build "`evictions_lost_counter` value (expected ceiling ...)" is a name doubt.
- 2: "2.4 worker-sec/sec" = 60 x 0.04 ok.
- 9 Pitfall 1: 100,000 x 1.6 KB = 160 MB "on this service's 200 MiB ceiling, enough alone to trigger the OOM killer". 160 MB is under 200 MiB.
- 10: "200 MiB / 1,600 B =~ 131,072" ok. 1.6 KB - 40 B = 1.56 KB ok.
- 3: the flowchart edge goes from `invalidate` into the `get_or_compute` node; cosmetic.
- Intuition: "`lru_cache`'s \"thread-safe\"" ok. 8-15x over `cachetools`: 13.1/1.64 = 8, 15.5/1.00 = 15.5 ok. 2-4x over own cache: 13.1/5.9 = 2.2, 15.5/3.8 = 4.1 ok.

## case_studies/design_a_plugin_system.md

### Clips

**half-built-module-answers-the-import** (A)
- Place: 4.5, over the sequence diagram.
- Idea: the host module is half run when the plugin imports from it, so the name it wants is missing; move the class to a leaf module and the loop is gone.
- Rests on: "Python finds `mytool.registry` already in `sys.modules` — a cache hit, so it does **not** re-run `registry.py` — but the module object sitting there is only **partially populated**"
- Steps: `import registry`; entry added to `sys.modules`, empty; line 1 scans plugins; plugin imports `registry`; cache hit on the half module; name missing; `ImportError`; base class moves to `plugin_api`; same run succeeds.
- Numbers: none.
- Diagram: replaces the 4.5 sequence diagram.
- Same idea: `the_import_system` Pitfall 1 owns circular imports; make the clip once, this case can use it.

B: **one-broken-plugin-is-walled-off** (3 sequence diagram shows it well). **last-plugin-to-load-takes-the-name** (9 Pitfall 3). **one-heavy-import-eats-the-start-budget** (2 and 10; a still is enough). Reload keeping old instances belongs to `the_import_system`.

### Stills
- 2: one time bar for eager start, 5 ms floor, 9 to 74 ms scan, plugin imports, against the 100 ms line; a second bar with one numpy plugin (226 ms).

### Page faults
- 2: "a `numpy`-shaped dependency footprint ... more than double the entire 100ms budget" ok. The table has `csv` (stdlib) at 31.7 ms, and the next text takes "N = 20 lightweight, stdlib-only plugins at ~2ms each".
- 3 flowchart: "Every distribution is checked ... before anything is imported". The scan loops back from `isolate` to `scan`, so a failure rescans; it should go to the next entry point.
- 4.1: the version check reads `API_VERSION` from the class; 3 component list says every plugin module exposes `MYTOOL_API_VERSION`.
- 4.3 and 4.5: `ExportPlugin` subclasses register on `_registry`, fine. 4.5 BROKEN: `ExportCSV(..., format_name="csv")` but the broken base class has no `__init_subclass__`, so it raises `TypeError` even in the order said "to survive".
- 4.4: "§9 (`from typing import Callable` above is elided ...) reinforces this" is a broken sentence.
- 9 Pitfall 3: the fix says "`PluginRegistry.__init__` in §4.1 should raise"; the code there does not.
- 9 Pitfall 5: "the module's Pitfall 4" points at another file without saying so.
- 10: "N light plugins only (~2ms each): budget holds until roughly N ~ 20-30" then "5 + 74 + 30*2 = 139ms already exceeds". The two disagree; with a 74 ms scan the limit is N about 10.
- 10: "DEFERRED ... 14-79 ms" ok.
- 6: pluggy quote and "1400+ plugins". needs source.

## case_studies/design_a_streaming_etl.md

### Clips

**one-next-call-pulls-one-record** (A)
- Place: 3, "Where backpressure actually comes from".
- Idea: nothing moves until the writer asks, so one record at a time passes down the chain and a slow writer slows the read.
- Rests on: "One next() call pulls exactly one record through the whole chain. No stage runs ahead of the one behind it."
- Steps: six idle stages; writer calls `next`; the call walks back to the reader; one line comes forward; batch holds it; repeat until full; write; writer slows, reader waits; swap in `sorted()`, every record piles up.
- Numbers: 640 bytes a record, 4 GB, 160 GB (2); batch 5,000 (4.2).
- Diagram: replaces the 3 sequence diagram.
- Same idea: **pipeline-pulls-one-item-at-a-time** in another list. Use that clip here and in `iterators_and_generators` instead of making this one.

**retry-appends-the-same-rows-twice** (A)
- Place: 9 War story 4, fix in 8b.
- Idea: an append writer that dies at two thirds leaves a file that the retry adds to; a temp file and one rename replace it.
- Rests on: "the retry's output was appended *after* the surviving partial data from the failed attempt, rather than replacing it."
- Steps: write batches by append; crash at two thirds; retry from the top; file holds two thirds twice; again with a temp file; crash leaves only `.tmp`; retry writes a new one; `os.replace` swaps it in.
- Numbers: two thirds (9).
- Diagram: none.
- Same idea: **second-run-changes-nothing-or-appends-again** in another list; use one.

Uses **external-merge-sort** (4.7).

B: **generator-is-empty-the-second-time** (War story 2; `iterators_and_generators` owns it). An f-string built for a disabled level is named in the logging case.

### Stills
- 4.6 and 8c: two memory lines against records read, flat (streaming) and climbing (`sorted`), with the 4 GB line.

### Page faults
- 4.2 `write_partitioned`: `open_files.setdefault(key, open(...))` opens a new file on every batch for every key, used or not. It leaks handles.
- 4.2 and 9 War story 4 against 8b: the main writer opens in `"a"` mode, which War story 4 says doubles data on retry. The atomic writer of 8b is not what 4.2 uses, and writing one partition over many batches cannot use it as shown.
- 4.7 FIXED: `merged` is read after `TemporaryDirectory` work, inside it, fine; `chunk_size=200,000` x 640 B = 128 MB ok.
- 9 War story 1: "`155e6 x 640 B ~= 99 GB`" contradicts "RSS crossed the 4 GB ceiling once `sorted()` had pulled and held roughly 155-160 million records". 4 GB holds about 6 million.
- 9 War story 1: the run "previously completing in under 3 hours" was killed at 3 h 40 min; 10 says the full run takes 4.8 hours.
- 9 War story 3: the run has 250,000,000 / 5,000 = 50,000 batches; the text "250,000/5,000 = 50,000" is wrong (250,000,000).
- 9 War story 3: "`debug(\"writing batch: %s\", batch)` ... only formats if emitted" ok.
- 4.5: protocol 5 out-of-band needs `buffer_callback`; "`pickle.dumps(obj)` ... already gets this behavior on [3.14]" is wrong, without `buffer_callback` buffers are copied in-band.
- 4.5: "where the default is still lower" for 3.11 to 3.13 is right (4).
- 4.1: `parse_records` yields `None` for bad lines and `run_pipeline` drops them; 1 and 8d say they go to dead-letter "inline in parse_records". The code writes nothing.
- 8d: says War Story 2 is about fanning out; ok.
- 10: 14,500/s gives 4.8 h ok. 8d/11 Q: "6 hours 250 million records in" garbled wording.

## case_studies/design_a_validation_library.md

### Clips

No A. The page rests on class-creation order, which `metaclasses_and_metaprogramming` owns, and the 3 diagrams show the build and the error flow well.

B: **error-path-grows-a-name-at-each-level** (4.5: `zip_code` becomes `address.zip_code`). **class-statement-builds-the-init-once** (3 and 4.4: fields, annotations, source text, compile, then only run). **one-default-list-shared-by-all** (9 Pitfall 2; a mutable default page owns it).

### Stills
- 4.6: two lines against field count (2 to 40), slow and fast, or bars of the ratio. Only after the fault below is fixed.
- 4.4: the generated `__init__` text for `User` beside the class body.

### Page faults
- 4.6: the harness reads `cls.__dict__.get("__annotations__")`, which returns the same dict and builds nothing. So the 1.56x to 2x ratio does not measure the "rebuilds a dict of size `K`" cost that the text explains, and "object-for-object identical" hides it.
- 4.4: "The `exec`'d source is kept on `cls.__generated_source__`". `_generate_init` never sets it. 11 Q repeats it.
- 9 Pitfall 3: a caller sending `"1' OR '1'='1"` "gets accepted". `int()` raises `ValueError` on it.
- 10: "4 top-level fields + 1 nested 2-field model"; the `User` of 3 and 4.4 has `username`, `age`, `address`.
- 10 and 4.6 (doubt): about 1,500 ns for each field in 10, about 450 to 570 ns for each field in the 4.6 table, same machine.
- 4.6 FIXED `__set__` drops the `_MISSING`, default and coercion handling of 4.2.

## collections_and_data_structures/collections_and_data_structures.md

### Clips

No new A. The structures have clips in other lists. Uses **full-array-doubles** (6.1 over-allocation), **deleted-slot-keeps-the-way** (6.2 probing), **half-the-tree-costs-nothing** (Q6 `heapify`), **the-window-keeps-only-possible-maxima** (7 sliding window), **ring-buffer-goes-round** (`deque(maxlen)`, 6.4).

B: **front-pop-shifts-every-item** (Pitfall 4: `pop(0)` moves all, `popleft` moves none). **perturb-splits-two-colliding-keys** (6.2). **a-read-creates-the-key** (Pitfall 2). **write-through-one-row-changes-all** (Pitfall 5; a still is enough).

### Stills
- Pitfall 5: outer list with three arrows to one inner list, beside three separate rows; same for `rows[:]` against `deepcopy`.
- 8 memory: `list` pointers to boxed objects beside `array` values in line, with the byte sums.
- Q11: `ChainMap` as layers, lookup going down, write on the top map.

### Page faults
- 3: "paying an O(n) copy only on capacity doubling"; Q1: "doubles (approximately)" and the Short line "doubles capacity". The same page says growth is about 1.125.
- 14: the fixed `get_top_k` takes "~22ms" and the load is 500 reads each second. That is 11 CPU seconds each second, so the fix also falls behind.
- 14 demo: 500,000 draws of six random digits give about 393,000 different users, not the "500,000 users" of the comment.
- 8 table and Q16: floats, "about 28 MB of separately allocated boxed `float` objects". A `float` is 24 bytes, so about 24 MB, 32 MB in all, 4x. 28 bytes is the `int` of the walk-through. 13 repeats it.
- 9 flowchart caption: "seven collections"; it has eight results.

## context_managers_and_exceptions/context_managers_and_exceptions.md

### Clips

**exit-runs-before-the-rows-are-read** (A)
- Place: 10 Pitfall 8, with 6.7.
- Idea: a context manager as a decorator wraps only the call, which for a generator just builds the object, so the block is closed before any row is read.
- Rests on: "`__exit__` runs right after that, so the transaction, lock, or timer covers nothing"
- Steps: call `export_rows()`; `__enter__`; generator object made, no body run; `__exit__`, commit; loop asks for row 1; query runs outside; move `with` into the body; it now stays open to the last row.
- Numbers: none.
- Diagram: none.

**error-comes-back-in-at-the-yield** (A)
- Place: Q2, Q3, 6.2.
- Idea: the generator stops at `yield` while the block runs, and an error in the block is thrown in at that very line, so cleanup below it runs only inside `finally`.
- Rests on: "`__exit__` to call `generator.throw(exc)`, which re-raises inside the generator at the `yield` point."
- Steps: `__enter__` runs to `yield`; generator waits; block raises; error thrown in at `yield`; no `try`: lines below skipped; with `try/finally`: cleanup runs; error goes on to the caller.
- Numbers: none.
- Diagram: none.

B: **return-in-finally-drops-the-error** (Pitfall 7). **error-group-splits-by-type** (6.6; same clip as in the structured concurrency entry). **stack-closes-what-was-already-open** (6.3 partial entry; **four-holds-let-go-in-turn** in another list shows the order).

### Stills
- 6.5: the three exception objects for `from e`, bare `raise`, and `from None`, with `__cause__`, `__context__` and `__suppress_context__` arrows. The 6.5 diagram almost does it.

### Page faults
- 6.3 code comment: "callback fires first". `out` is entered after the callback is registered, so `out` closes first; the page's own table says so.
- 6.4: teardown runs "after the response is sent". Q9: "before the response is fully flushed". needs source.
- 6.4 and Q9: FastAPI against Starlette as the one that wraps `yield` dependencies. needs source.
- 5 FastAPI caption: "`__aexit__` (red ...)"; the node is green.
- 14 BROKEN comment: "`__exit__` does not re-raise; exception is silently lost". It returns `None`, so the error goes on, as PROBLEM 1 below says.
- Pitfall 3 comment: "original traceback is lost". A `raise` inside `except` keeps it as `__context__`. 13 repeats it.
- 14 docstring: `TransactionError` "chained to the original exception"; the code chains it `from rollback_err`.
- 3 and 6.1: fine.

## core_language_idioms/core_language_idioms.md

### Clips

**one-default-list-fills-up-across-calls** (A)
- Place: 10 Pitfall 2, Q4.
- Idea: the default list is built once when `def` runs, and each call without the argument writes into that same list.
- Rests on: "The default value `[]` is evaluated once when the `def` statement is executed, not once per call."
- Steps: `def` runs; one list hangs on the function; call `add_item("a")`; call returns `['a']`; call `add_item("b")` gets the same list; returns `['a', 'b']`; use `None`; each call makes its own list.
- Numbers: none.
- Diagram: none.
- Same idea: `collections_and_data_structures` Pitfall 6, `decorators_and_closures`; one clip for all.

B: **file-is-gone-between-the-check-and-the-open** (6.3 TOCTOU; **both-looked-before-the-news-arrived** in another list has the same shape).

### Stills
- 6.3: two cost lines against success rate `p`, crossing at about 0.78.
- 6.1: names pointing into the cached int table up to 256, two separate objects at 257.

### Page faults
- 14: "without changing observable behaviour". The fix always sets `result["ssl"]`, where the old code left the key out when `ssl` was absent, and it drops `port` 0, `host` "" and `max_connections` 0.
- 5 xychart caption: "EAFP's ~5.0 µs exception cost". 6.3 code comment and 9 say the cost is the failed `open()`, and raise and catch take under 1 µs.
- 6.3: "The code comment above says \"use EAFP when success is the common case (>50% of calls succeed)\"". The code comment has no 50%.
- Q9: a list comprehension of 10 million results costs "roughly 80 MB" for the references; the `int` objects are not counted.

## cpython_memory_model/cpython_memory_model.md

### Clips

**collector-takes-away-the-inside-arrows** (A)
- Place: 6.3, Q4.
- Idea: two objects that name each other keep a count of 1 after the program drops them, and the collector finds them by taking the inside references off a copy of each count.
- Rests on: "it temporarily subtracts internal references within the candidate set. Objects whose adjusted count reaches zero are unreachable and can be freed."
- Steps: two nodes, names `a` and `b`, counts 1; link each to the other, counts 2; `del a`, `del b`, counts 1; nothing outside points in; collector copies the counts; takes off inside arrows; both copies reach 0; both freed.
- Numbers: counts 1, 2, 1, 0.
- Diagram: none; adds to 6.3.

**one-survivor-pins-the-arena** (A)
- Place: 6.4, Section 2 key insight, Q6.
- Idea: freed blocks go back to their pool, but the OS gets memory back only when a whole 1 MiB arena is empty.
- Rests on: "One surviving 32-byte object holds its 16 KiB pool open. One non-empty pool holds its whole 1 MiB arena open."
- Steps: arenas fill with 32-byte objects; free almost all; blocks go to free lists; one block stays in each arena; resident size does not drop; free the last one in one arena; only that arena leaves.
- Numbers: 32 B, 16 KiB pool, 1 MiB arena, 64 pools.
- Diagram: adds to the 5.1 flowchart.

B: **weak-registry-lets-the-result-go** (14 Steps 3 to 5; same idea as **value-dies-on-the-next-line**). **frozen-pages-stay-shared-after-the-fork** (Q11: a traverse writes counts, so each worker copies the page).

### Stills
- 6.6: the `nested` list as a tree with byte counts: 72 for the outer list, 88 and 88, six ints at 28, total 416.

### Page faults
- 6.4: "Allocate 1,000,000 short-lived 32-byte objects ... those 64 survivors land in 64 different arenas". 1,000,000 x 32 B = 30.5 MiB, about 31 arenas, not 64.
- 6.4 code: after `del big_list` "RSS ... will NOT drop significantly". All objects are freed with no survivor, so by the page's own rule the arenas go back. needs source.
- Section 2: `malloc_trim(0)` "reclaims that address space". It works on the glibc heap, not on pymalloc arenas. needs source.
- 9: "`__del__` finalizers — these prevent GC from breaking cycles". Pitfall 5 and Q14: "since PEP 442 a `__del__` never blocks cycle collection". Section 2 leans the first way too.
- 6.6 `deep_size`: "Recursively compute total memory usage of obj and all referents". `for item in obj` over a dict gives keys only, so dict values are not counted.
- 14: "The fix is a one-line type annotation change". The fix changes the object built, from a `dict` to a `WeakValueDictionary`.
- 6.2: `getrefcount` "3 while inside" may differ on 3.14. needs source.

## data_model_and_objects/data_model_and_objects.md

### Clips

**merge-takes-a-head-only-when-no-list-holds-it-back** (A)
- Place: 5 MRO diamond.
- Idea: C3 builds the order one class at a time and refuses a class that still stands behind another in some list.
- Rests on: "Take the class at the front of the first list you can — but only if it does not appear *behind* the front of some other list"
- Steps: three lists `[B,A,object]`, `[C,A,object]`, `[B,C]`; head B is free, take it; head A is in a tail, refuse; try C, take it; A is now free, take it; take object; result `D B C A object`.
- Numbers: 4 takes, 1 refusal.
- Diagram: adds to the MRO diamond.

**super-walks-the-order-not-the-parent** (A)
- Place: 6.5 and Pitfall 5, Q4.
- Idea: `super()` in B goes to C, the next in D's order, so each class runs once; a call that names the parent jumps over C.
- Rests on: "`super()` in `B.who` resolves to `C`, not to `B`'s literal parent `A`"
- Steps: order line `D B C A`; with names: D calls B, B calls `A.setup`; C is skipped; with `super()`: D to B; B to C; C to A; prints unwind A2, C2, B2, D2.
- Numbers: none.
- Diagram: none.

B: **instance-entry-hides-a-method-but-not-a-property** (4.4; the lookup flowchart shows the order). **asking-for-the-dict-makes-it** (6.3 measurement trap).

### Page faults
- Pitfall 5 comment: "calls A.setup twice; C.setup never called". `D.setup` calls only `B.setup`, which calls `A.setup` once.
- 6.3 table: object header "48 bytes, paid either way", but slots is "32-byte object base plus 3 x 8".
- 8: table is "for a three-attribute class"; its 400-byte row is the two-attribute figure from 6.4.
- 6.7 `Vector2D`: `__eq__` uses coordinates, `__lt__` uses length. With `total_ordering`, two vectors of equal length are each greater than the other.
- 6.7: `__iadd__` changes `x` and `y`, which `__hash__` reads, so a vector in a set is lost after `+=`.
- 14 `DistanceFromOrigin` docstring comment: "instance can override if needed". Discussion 1 says the assignment raises `AttributeError`.
- 14 code comment: "NaivePoint3D is not hashable". The same comment and the metrics table say it hashes by id.
- 6.7, 6.8 and 14 name the class in its own annotations; on 3.13, which the page measures on, that raises `NameError` without `from __future__ import annotations`.

## dataclasses_enums_and_data_modeling/dataclasses_enums_and_data_modeling.md

### Clips

**changed-key-is-still-inside-but-not-found** (A)
- Place: 10 Pitfall 7.
- Idea: the dict files a key under the hash it had at insert, so a later change to a hashed field leaves the entry where no lookup goes.
- Rests on: "the object becomes unreachable by its own current value while still occupying a slot"
- Steps: insert `MutableKey("a")`; filed under hash of "a"; lookup with "a" works; set `k.tag = "b"`; lookup with "b" goes to another slot, empty; lookup with "a" finds the slot, but the tags differ; `list(d.keys())` still shows it.
- Numbers: none.
- Diagram: none.
- Same idea: `collections_and_data_structures` and any page on `__hash__`; one clip for all.

B: **registry-keeps-the-class-that-was-thrown-away** (6.3, Pitfall 4; two boxes show it). **frozen-shell-list-inside-still-grows** (Pitfall 2; a still is enough).

### Page faults
- 6.3 and Pitfall 4 code: two separate `class Point` / `class Handler` statements, so `is` would be False without `slots=True` too. The examples do not show the claim.
- 6.3: "see Section 10, Pitfall 5". The stale class is Pitfall 4.
- 4.1 table: `pydantic.BaseModel` hashable "Yes". Only a frozen model is.
- 6.12, 7 and 13: a misspelled member such as `Mode.WRTIE` is called a `NameError`. It raises `AttributeError`.
- 14 Outcome: "per Section 8's break-even discussion". Section 8 here has none; it is on the data model page.

## debugging_and_introspection/debugging_and_introspection.md

### Clips

**attach-waits-for-the-next-bytecode** (A)
- Place: 5.2 and 10 Pitfall 3.
- Idea: remote attach only sets a flag, and a main thread blocked in `recv()` never looks at it until the call returns.
- Rests on: "which is why a main thread blocked in `recv()` runs the script only after the call returns or a signal arrives."
- Steps: main thread sits in `recv()`; `pdb -p` writes the script path; sets the flag bit; debugger waits, no prompt; thread has not looked; data arrives, `recv` returns; next safe point reads the flag; script runs; `py-spy` could have read the stack all along.
- Numbers: bit 5 of `eval_breaker`.
- Diagram: adds the blocked case to the 5.2 sequence.

**crash-log-number-goes-to-a-socket** (A)
- Place: 10 Pitfall 2, Q4.
- Idea: `faulthandler` keeps only the file number, and when the file closes the next socket gets that number.
- Rests on: "`faulthandler` stores the descriptor number, not the object."
- Steps: open crash log, number 7; `faulthandler` notes 7; file object is collected, 7 free; `socket()` gets 7; segfault; handler writes to 7; traceback lands in the database connection.
- Numbers: the number 7 is an example, not from the page.
- Diagram: none.

B: **lines-stop-reporting-one-by-one** (6.5 `DISABLE` against `settrace`; the 5.3 flowchart gives the result).

### Page faults
- 14: restarting the container is counted as losing "1/48 of capacity". The restart takes all 4 workers of the pod. Also the other 3 workers could answer `/healthz`, so 3 failed probes in a row is in doubt.
- 10 Pitfall 3: a handled signal "wakes the call with `EINTR` so the pending script can run". Python retries the call after `EINTR`. needs source.

## decorators_and_closures/decorators_and_closures.md

### Clips

**five-lambdas-read-one-cell** (A)
- Place: 10 Pitfall 1, Q9.
- Idea: the lambdas hold the box for `i`, not the number, so they all read what the loop left in it.
- Rests on: "All five lambdas share the same cell pointing to `i`."
- Steps: loop makes lambda 0; it points at cell `i`; lambdas 1 to 4 point at the same cell; cell shows 0, 1, 2, 3, 4; loop ends; all five calls read 4; `lambda i=i` copies the value at each step; calls give 0 to 4.
- Numbers: 5 lambdas, `[4,4,4,4,4]`.
- Diagram: none.

Uses **one-default-list-fills-up-across-calls** (Pitfall 2; main entry in core language idioms).
B: **cache-keeps-every-self-alive** (Pitfall 3; the state diagram shows it). **wrappers-go-on-bottom-up-and-run-top-down** (5 and Q10; diagram shows it). **third-delay-is-never-slept** (14; the table shows it).

### Stills
- 6.7: average latency against hit rate, showing the fall from 0.2 ms at 90% to 0.1 ms at 95%.

### Page faults
- Pitfall 2: `action_a()` is shown printing `['called']`. Both decorations append to the one list before any call, so both calls print `['called', 'called']`.
- 14 requirements and the `predict` docstring give waits of 1s, 2s, 4s; the walk-through shows 3 attempts give only 1s and 2s. The docstring also says "Retries up to 3 times".
- 14 docstring: retries "HTTP 5xx errors". `raise_for_status` raises `HTTPStatusError` for 4xx too, and the code retries it.

## design_patterns_in_python/design_patterns_in_python.md

### Clips

**two-threads-both-find-no-instance** (A)
- Place: 10 Pitfall 1, Q14.
- Idea: the thread switch falls between the `None` check and the assignment, so two singletons get built.
- Rests on: "thread B also sees `None` and constructs its own instance, leaving two distinct objects alive."
- Steps: `_instance` is `None`; A reads `None`; switch; B reads `None`; B builds object 2 and stores it; A resumes, builds object 1, stores over it; two callers hold different objects; with a lock B waits at the door and gets the same one.
- Numbers: switch interval 5 ms (Q14).
- Diagram: none.
- Same idea: any check-then-set race; one clip can serve them.

B: **new-command-throws-away-the-redo** (6.6; the two stacks with contents). **lambda-leaves-the-weak-set-at-once** (Pitfall 4; same idea as **value-dies-on-the-next-line**).
Uses **window-that-follows-the-clock** (6.5 rolling limit), if its picture fits a list of times.

### Page faults
- 6.6 `MoveCommand`: `_positions` has `default_factory=dict`, so each command keeps its own positions and two moves of one entity never add up.
- 6.4 `EventBus`: a `WeakSet` also drops a bound method such as `obj.on_event` at once. Q4 speaks of listener methods as if they stay while the owner lives; only 13 names `WeakMethod`.
- 10 Pitfall 1: "FIX 1: metaclass with double-checked locking". The code takes the lock on each call and checks once.
- 10 Pitfall 1 and 8: the module singleton is safe "by GIL". The import lock does this. needs source.
- Q16: "The case study's Pitfall 6". Pitfall 6 is in section 10.

## file_io_and_serialization/file_io_and_serialization.md

### Clips

**reader-never-sees-half-a-file** (A)
- Place: 7.2, 13 item 3, Q2.
- Idea: writing over a file lets a reader see it half done; writing to `.tmp` and then `replace()` swaps the name in one step.
- Rests on: "Never overwrite a file in place; partial writes leave corrupt files visible to concurrent readers."
- Steps: config holds the old text; open with `w` empties it; half the new text lands; reader reads half; again: write `config.tmp`; reader still reads the old; `replace()` moves the name; reader gets the whole new text.
- Numbers: none.
- Diagram: none.

Uses **saved-says-the-call-but-not-the-disk** (6.2 and Q6 `flush` against `fsync`, in cs_fundamentals).
B: **read-after-write-finds-nothing** (Pitfall 5, the cursor at the end). **rename-stops-at-the-disk-edge** (Pitfall 6).

### Page faults
- 4.2 quadrant chart: Pickle sits above Protobuf and msgpack on speed. 8 calls pickle "Moderate"; 11 gives it ~200 MB/s against ~500 and ~400.
- Q11: orjson "serializes `Decimal` as a string by default". orjson raises on `Decimal` without a `default=` function. needs source.
- 13 item 2: ruff `UP015` or bugbear `B014` for the encoding rule. Neither checks a missing encoding. needs source.
- 6.1 comment: "rename() raises if target exists". Q2 says POSIX allows the overwrite.
- 6.7: "PNG IHDR (first 25 bytes of any PNG)". 8 + 4 + 4 + 13 = 29.
- 14 parse cost: a CSV job is timed with the JSON and orjson throughput figures.
- 14: the upload is streamed, capped and "discarded" inside the handler, but Starlette has spooled the whole upload before the handler runs. needs source.
- 14: `compute_totals` is a sync call inside `async def`, so a 500 MB file stops the event loop while it parses. Same as **event-loop-freeze**.
- 3 and Q1: the default encoding is the locale's. 3.15, which the page covers, makes UTF-8 the default (PEP 686). needs source.

## functional_programming/functional_programming.md

### Clips
No A. The lazy pipeline (5, 6.2, 13 item 3) uses **pipeline-pulls-one-item-at-a-time**. Pitfall 5 uses **one-default-list-fills-up-across-calls**.
B: **cache-answers-with-the-old-global** (Pitfall 1, once its code calls `scale(5)` first). **any-stops-and-reduce-walks-on** (Pitfall 3, one item against 1,000,000).

### Stills
None. The page's diagrams and tables cover its relations.

### Page faults
- Pitfall 1: no `scale(5)` runs before `_multiplier = 3`, so the call returns 15. The comment says "returns 10 (cached from first call), not 15".
- Q4: a `deque` "will use the `list` implementation". `deque` does not inherit from `list`, so it gets the base function.
- 9: "generators and `map` do not support `break`". A `for` loop over either one can `break`.
- 14: the job runs "without loading the entire file into memory", but the endpoint does `await file.read()` and passes the whole string on.
- 14: "100 lines shorter than the equivalent imperative version". The baseline shown is about 25 lines and the rewrite is longer.
- 14: `run_etl` is `async def` and calls the sync `build_pipeline`, so 500,000 rows stop the event loop. Same as **event-loop-freeze**.
- 5 second diagram: "raise ValidationError". The 6.3 code raises `ValueError`.
- Q12: `cache` is "slightly faster" than `lru_cache(maxsize=None)` and also "equivalent" to it. `cache` is that call. needs source.
- Q3: `partial` "carries the original function's identity". A partial object has no `__name__` of its own. needs source.
- Q3: `partial` can fill only leading positions and keywords. 3.14 adds `functools.Placeholder`. needs source.

## iterators_and_generators/iterators_and_generators.md

### Clips

**generator-pauses-and-keeps-its-place** (A)
- Place: 6.2, the lifecycle diagram in 5, Q2.
- Idea: the call runs no code; each `next()` runs to the next `yield`, stops there, and the locals wait in the frame.
- Rests on: "Each `yield` is a pause point. The caller pulls the next value with `next()`, and the function resumes from exactly where it stopped"
- Steps: call makes a generator object, nothing runs; `next()` runs to `yield`, gives 1; frame stops with count = 1; `next()` goes on, gives 2; again, 3; function returns; caller gets `StopIteration` with the return value.
- Numbers: count 1, 2, 3 and "done" (6.2).
- Diagram: adds to the lifecycle state diagram.

**sent-value-lands-at-the-paused-yield** (A)
- Place: 6.7, Q5, Pitfall 5.
- Idea: `send(v)` makes the paused `yield` line evaluate to `v`, and the generator runs on to the next `yield`, so it must reach the first one before it can take a value.
- Rests on: "`send(value)` resumes the generator and delivers `value` as the result of the currently-suspended `yield` expression"
- Steps: `send(10)` on a new generator fails, no `yield` waits; `next()` runs to `yield`, gives 0.0; `send(10)` drops 10 into `value`; total 10, count 1, gives 10.0; `send(20)`, gives 15.0; `send(30)`, gives 20.0.
- Numbers: 6.7 `running_average`.
- Diagram: none.

Uses **pipeline-pulls-one-item-at-a-time** (4.6, 6.5, 14, and the `list()` break), **five-lambdas-read-one-cell** (Q13), **error-comes-back-in-at-the-yield** (`throw()`, 6.7).
B: **generator-is-empty-the-second-time** (Pitfall 1). **fast-copy-makes-tee-hold-the-rows** (Q7). **groupby-starts-a-new-group-at-each-change** (Q12, A B A makes three). **stray-stop-ends-the-outer-loop-quietly** (6.8, Q4).

### Stills
None. 5 and 9 carry the protocol, lifecycle, delegation and choice.

### Page faults
- Pitfall 4: `[(lambda: i)() for i in range(3)]` is the "same problem". Each lambda is called at once, so it gives [0, 1, 2].
- Q8: "The event loop would `send()` futures into generators". The generators yield futures out to the loop, and the loop sends results back.
- Q10: generator expressions "cannot use `send()`, `throw()`, or `close()`". They are generator objects and have all three; only the sent value has no use.
- 9: `Executor.map` "submits every item up front". 3.14 adds a `buffersize` argument. needs source.

## metaclasses_and_metaprogramming/metaclasses_and_metaprogramming.md

### Clips

**class-body-fills-a-dict-then-becomes-a-class** (A)
- Place: 5.2, Q15.
- Idea: a `class` statement runs its body into a dict first, and only then hands name, bases and dict to the metaclass, with the descriptor and subclass hooks run inside `type.__new__`.
- Rests on: "The `class` keyword is not a declaration — it is an expression that invokes a callable (the metaclass) with three arguments"
- Steps: `__prepare__` gives an empty dict; body runs, `x = 1` lands in it; `Meta.__new__` takes name, bases, dict; `type.__new__` builds the class; `__set_name__` runs on each descriptor; `Bar.__init_subclass__` runs; `Meta.__init__` runs; name `Foo` is bound.
- Numbers: none. Order of the last four is from how `type.__new__` works; Q15 has it wrong, see faults.
- Diagram: replaces 5.2.
- Same idea: `design_patterns_in_python`, `data_model_and_objects`.

Uses **half-built-module-answers-the-import** (Pitfall 6).
B: **lookup-stops-at-the-first-of-three-places** (5.3, 5.5, one name in class and instance). **hook-reads-its-own-name-and-calls-itself** (Pitfall 1).

### Stills
None. 5 and 14 have the chain, the lookup, the conflict and the flow.

### Page faults
- Q15 steps 6 to 8: `__set_name__` and `__init_subclass__` come after the name is bound. Both run inside `type.__new__`, as 6.5 says for the first one.
- Q15 steps 3 and 4: `Meta(...)` "invokes `Meta.__call__`". It goes through the metaclass of `Meta`, so `type.__call__`.
- 5.3: with no non-data descriptor the chart raises `AttributeError`. A plain class attribute such as `x = 1` is returned.
- 6.6 comment: this is what "`type.__getattribute__` does for obj.name". For an instance it is `object.__getattribute__`.
- 5.5: a miss costs 7 probes, two walks of the MRO. CPython looks up the type once, through a cache. needs source.
- Q13: `ABCMeta` strips `ABC` from `bases`. It does not; `ABC` stays in the MRO.
- 6.3 output: on 3.13 and later the namespace also holds `__firstlineno__` and `__static_attributes__`. needs source.
- Pitfall 1 comment: `self.target = target` "triggers `__getattribute__`". Assignment calls only `__setattr__`.
- 7.1: Django `Field.__set__` tracks dirty fields for partial `UPDATE`. needs source.
- 7.2: each `FieldInfo` is a descriptor that registers itself by `__set_name__`. needs source.
- 14 cost walk: 300,000 is called "scans" and set against 2 scans. It counts fields; in scans it is 100,000 against 2.

## packaging_and_project_tooling/packaging_and_project_tooling.md

### Clips
No A. The page is configuration, tools and tables. Its one clip-shaped idea, layer order (14 cache arithmetic), uses **source-edit-busts-the-install-layer** (devops).
B: **tests-import-the-folder-not-the-package** (Q11, flat against src layout). **job-trades-its-identity-for-a-short-token** (6 publishing, Q12; `supply_chain_and_publishing` owns it).

### Stills
None. 4, 5 and 6 cover the lock choice, build, resolve and dependency tables.

### Page faults
- 14 Dockerfile: the project is never installed, `src/` goes to `/app/src`, and `CMD` imports `payment_service`. That path is not on `sys.path`, so the import fails.
- 10 first pitfall: pins `anyio==4.14.2` and `starlette==1.3.1`, then breaks "until" releases 4.4.0 and 0.38.0, which are older. An `==` pin also does not move on a new release.
- 14: `pip freeze` output fails when pip resolves "an unlisted transitive dep". `pip freeze` lists all of them.
- 14 cache walk: "cold rebuild, pip t = 90 s". Key outcomes gives 90 s as the pip time for a warm, source-only build.
- 10 `py.typed`: mypy "silently ignores all type information". mypy reports `import-untyped`. needs source.
- 6 publish workflow: `python -m build` with no step that installs `build`. needs source.
- 13: `python -m build --dry-run`. `build` has no such flag. needs source.
- 8 table: `poetry shell` is built in, and hatch and poetry manage no Python versions. Both have changed. needs source.

## packaging_and_project_tooling/supply_chain_and_publishing.md

### Clips

**cooldown-outlasts-the-bad-release** (A)
- Place: 6 "Cooldowns", 7 Ultralytics, 14 Fix 1.
- Idea: a resolver that skips releases younger than three days never sees a bad one that is pulled within hours.
- Rests on: "A package version published an hour ago has had zero time for the community, automated scanners, or PyPI's own malware detection to look at it"
- Steps: a time line; bad 8.3.41 appears; a nightly job with no cooldown takes it; the job with `P3D` takes the version before; about 12 hours later the bad one is pulled; three days pass; the cooldown job never had it; last, an urgent fix is also held, so it needs an override.
- Numbers: 8.3.41 live about 12 hours (7), `P3D` (6).
- Diagram: none.

Uses **highest-version-wins-from-any-index** (devops; 4, 6, first pitfall). The page adds that uv's default `first-index` stops it.
B: **new-wheel-slips-into-an-old-release** (6, 14-day window). **branch-name-runs-in-the-publish-job** (Ultralytics, close to **logged-string-becomes-code**).

### Stills
None. 4 and 5 show the attacks, hops and attestation.

### Page faults
- 2 says "the 2025 LiteLLM compromise". 7 dates it March 24, 2026.
- 6 hash pinning: "even a byte-for-byte identical package ... still hashes differently". Same bytes give the same hash. 8 table repeats it.
- 6, 14-day window: a new file on an old release is picked up by "every lock file that resolved to that version". A hashed lock rejects a file whose hash it does not hold.
- Ultralytics Q: a stolen short-lived credential explains it. The attacker published 8.3.45 and 8.3.46 days later with the stolen token, so that token did not expire in minutes.
- 14 Fix 2: "Every CI run now produces" an SBOM. The upload step has no `if: always()`, so a failing audit uploads nothing.
- 14 outcome: 3 days matches the time quarantine "has historically needed". 1 says it acts "within hours instead of days".
- First pitfall, pip fix: installing from the internal index alone fails if the package's dependencies are only on PyPI.
- 6, verification: "not \"someone at Anthropic\"" is stray text.

## performance_and_profiling/performance_and_profiling.md

### Clips

**each-append-copies-the-whole-prefix** (A)
- Place: 6.4 Pattern 1, Q12.
- Idea: `s += frag` makes a new string and copies all the old bytes, so the copied bytes grow with the square of the count, and `join` sizes once and copies each piece once.
- Rests on: "Strings are immutable, so `+=` cannot extend anything — it allocates a brand new string and copies everything you already had into it."
- Steps: add fragment 1, copy 10 bytes; fragment 2, a new block, copy 20; fragment 3, copy 30; the copied total grows as a stack; fragment 1000 copies 10,000; total 5,005,000; `join` measures once; copies each piece once, 10,000.
- Numbers: 6.4 walk, 10 bytes a fragment. Say that CPython can often resize in place.
- Diagram: none.

Uses **stacks-become-a-flame-graph** (hld; 4.2, 6.5, Q4). The specialise and deoptimise state diagram in 5 belongs to `the_modern_cpython_runtime`.
B: **rare-frame-gets-three-samples** (6.5 walk, 3 hits of 3000). **untouched-part-caps-the-speed-up** (8, Amdahl, two bars).

### Stills
None. 5, 6.11 and 11 have diagrams for the pipeline, trampoline and tool choice.

### Page faults
- 14 results: after the fix `json.loads` is 28 ms and validation 98 ms, but total P99 is 68 ms. The parts exceed the whole and miss the 100 ms SLO.
- 14 code, "FIX 3": `_value = Record.model_fields["value"]` is never used, so there is no third fix.
- 14 profile: rows from `pydantic/validators.py` are Pydantic v1. v2 validates in Rust. needs source.
- 14 timeit: 89 ms to parse about 600 KB. The page's other page rates `json` at about 100 MB/s, so about 6 ms.
- 6.2 `dis`: local is "3 meaningful ops" and global "5 ops". Both listings and Q11 have the same four.
- Pitfall 4 fix: "run with gc enabled". `timeit.repeat` turns GC off, as 6.7 says, and the code does not turn it on.
- Q5 and 6.4: the lambda costs a frame "per comparison". The key runs once per element, as Q5 also says.
- 6.4 Pattern 4: `attrgetter` is 33% faster (Q5 says 30-40%). `functional_programming` measures 5-10%.
- 6.3 table: `LOAD_ATTR_INSTANCE_VALUE` needs the attribute in slot 0. It caches whatever offset it saw. needs source.
- 4.1 and 6.8: `cProfile` is built on `sys.setprofile`. Since 3.12 it uses `sys.monitoring`. needs source.
- 6.4 Pattern 1: `+=` 10 times slower than `join`, with the in-place resize the page describes. needs source.

## performance_and_profiling/the_modern_cpython_runtime.md

### Clips

**instruction-rewrites-itself-then-goes-back** (A)
- Place: 5 state diagram, 6.1 to 6.3. Also the diagram in `performance_and_profiling.md` 5.
- Idea: one instruction runs, gets rewritten in place for the type it sees, checks that type on every later run, and goes back when another type comes.
- Rests on: "After roughly eight consistent-type observations, the interpreter replaces the generic opcode with a specialized variant"
- Steps: a line of bytecode with `BINARY_OP`; ints run through it, a counter goes down; at zero it turns into `BINARY_OP_ADD_INT`; each run passes a small type check and takes the short path; a str arrives; check fails; long path for that run; the opcode turns back to `BINARY_OP`.
- Numbers: "roughly eight" from the page; see faults.
- Diagram: adds to the state diagram.
- Same idea: `the_gil_and_free_threading`, `rust/` and `java/` JIT pages (there the JIT compiles whole methods, so not the same clip).

B: **each-line-reports-once-and-goes-quiet** (6.6, `DISABLE`). **templates-are-glued-and-the-holes-filled** (6.4).

### Stills
- 6.4: three machine-code templates end to end with a store and a reload at each joint, against one trace that keeps the value in a register.

### Page faults
- 10 Pitfall 1 and 14: one call "never crosses" the warm-up threshold. `dot` loops 1,000 times inside that call, so its instructions warm up.
- Pitfall 4 comment: "there is no documented sys/sysconfig runtime check for the JIT". 6.5 documents `sys._jit`.
- 6.3 example: `str(x) + "!"` always adds two strings, so the site is not polymorphic. The text half admits it.
- 6.1 `dis`: `abs` shows as `CALL_INTRINSIC_1`, then as `CALL_PY_EXACT_ARGS` with a "pure-Python callee". `abs` is a C built-in.
- 14 corrected result: run 3 is set against run 2, but run 3 uses Clang 19 and run 2 uses the older Clang. Two things change.
- 6.2: the guard is paid "specialized or not". A generic opcode has no guard.
- 6.1, 6.3: warm-up of about 8 runs, and no more tries after a failed site. Later versions warm up sooner and retry with backoff. needs source.

## stdlib_datetime_and_logging/stdlib_datetime_and_logging.md

### Clips

**parent-waits-child-waits-pipe-is-full** (A)
- Place: 10 Pitfall 5.
- Idea: the parent waits for the child to end before it reads, the child fills the pipe and stops in the middle of a write, and neither moves again.
- Rests on: "Both sides block on each other: the parent waits for exit before it ever reads, while the child blocks mid-write once the ~64 KB pipe buffer fills"
- Steps: parent, pipe, child; parent calls `wait()` and sleeps; child writes, the pipe fills; 64 KB, no room; child stops mid-write; two waiting arrows make a circle; again with `communicate()`: parent takes bytes out, child ends, `wait` returns.
- Numbers: about 64 KB on Linux (page).
- Diagram: replaces the still in Pitfall 5.

**record-walks-up-to-the-parent-logger** (A)
- Place: 5 logging hierarchy, Q3, Q12.
- Idea: one record passes the level of its own logger, then visits the handlers of every parent without a new level check, so two handlers print it twice until `propagate=False` stops it.
- Rests on: "A record is emitted by every handler attached to loggers in the chain (propagation)."
- Steps: tree `root`, `app`, `app.api`, `app.api.users`; an INFO record starts at the bottom; own level passes; it climbs; handler on `app` writes line 1; it climbs past a root set to WARNING; root handler writes line 2; set `propagate=False` on `app`; the next record stops there, one line.
- Numbers: levels from the 5 diagram.
- Diagram: adds to the tree in 5.
- Same idea: B in `design_a_high_throughput_logging_pipeline`; use this one there.

**oldest-log-file-falls-off** (A)
- Place: 14, "The rotation config does not survive this rate".
- Idea: files of fixed size fill and shift along, the sixth push deletes the oldest, and the lines of an incident are gone within the hour.
- Rests on: "at 4,000 requests/minute it holds **less than a single hour** of history"
- Steps: one file fills; 10 MiB after 9.9 min, renamed `.1`; new file; `.1` to `.5` stand in a row; mark the file with the 00:30 lines; each rotation pushes it one place; it falls off; clock 02:00, on-call looks, nothing.
- Numbers: 10 MiB, 5 backups, 66.67 records/s, 9.9 min, 59.4 min. 265 bytes is doubtful, see faults; show times as "about".
- Diagram: none.

B: **utc-numbers-get-a-local-label** (Pitfall 6). **shell-reads-the-name-as-a-second-command** (Pitfall 2, Q7: one string cut at `;` against one argv item). **listener-not-stopped-loses-the-queued-lines** (6.7, Q19).
Uses **full-log-queue-drops-the-oldest** (6.7). The repeated and skipped hour (6.1 still) is **hour-that-is-skipped-and-hour-that-repeats** (java).

### Stills
None. 5 and 6.1 cover tree, awareness chain, DST gap and repeat.

### Page faults
- 6.7: `QueueHandler.enqueue` "by default calls the queue's blocking `put()`". CPython calls `put_nowait`, so a full queue raises and `handleError` reports it. needs source.
- Pitfall 6 and Q17: `astimezone()` with no argument on a naive UTC value "shifts" it. It keeps the numbers and only adds the local offset.
- 6.3 and 14: `LogRecord.__init__.__code__.co_varnames` lists parameters and locals, not record attributes, so `levelname`, `created`, `thread` and the rest all land in the JSON.
- 14 sample line and 265 bytes: it shows 10 fields, but the formatter above writes many more, so volume and retention are wrong.
- 5: "Each logger checks its own level, then walks up". Parent logger levels are not checked on the way up. needs source.
- Q4: after a library's `basicConfig`, a later `dictConfig` "may fail silently". `dictConfig` replaces the root handlers. needs source.
- Q1: `datetime.now().timestamp()` gives "wrong results" by machine zone. Local time read as local gives the right epoch.
- 7.1 comment "14 days of compressed archives". The handler does not compress.
- 6.1 text: a time in the DST gap "raises or silently normalizes". `zoneinfo` does neither. needs source.
- 4 and 6.5: `argparse.FileType` is deprecated since 3.14. needs source.

## strings_bytes_encoding_and_regex/strings_bytes_encoding_and_regex.md

### Clips

**engine-tries-every-split-before-it-says-no** (A)
- Place: 5 backtracking diagram, 6.7, Q8.
- Idea: with `(a+)+b` and no `b`, the engine must try every way to cut the run of `a` into groups, and one more `a` doubles the ways.
- Rests on: "Remove the `b` and every one of the `2^(n-1)` paths must be walked to prove failure."
- Steps: four tiles `aaaa`; the engine brackets all four, looks for `b`, none; it gives one back, tries `aaa|a`; then `aa|aa`, `aa|a|a`, down to `a|a|a|a`; eight tries, all fail; add one `a`, sixteen; with a `b` at the end the first try wins at once; `a+b` has one bracket.
- Numbers: 4 and 8, 5 and 16, 20 and 524,288, 30 and 54 s (6.7, at 10M steps/s).
- Diagram: replaces the fan in 5.

B: **one-wide-character-widens-the-whole-string** (name from java; 6.1, 1 MB to 4 MB). **two-spellings-of-one-letter** (6.5c). **value-stays-outside-the-query-text** (6.5b, f-string against t-string).
Uses **each-append-copies-the-whole-prefix** (Pitfall 2), **same-bytes-two-readers** (cs_fundamentals; Pitfall 5, Q13), **native-call-keeps-the-lock** (14, why a process and not a thread).

### Stills
- 6.5c: `é` as one code point U+00E9 against two, U+0065 and U+0301, with `len` 1 and 2.

### Page faults
- 7.1: `latin-1` stands before `cp1252` and decodes any byte, so `cp1252` is never tried.
- 7.1: `utf-8` decodes a BOM file without error, so `utf-8-sig` is never tried and the mark stays in the first header.
- 14: the blocklist `(\(.*?[+*]\))+` needs no quantifier after the group, so it rejects the harmless `(\d+)`.
- 14: comment "hangs the event loop thread". The route is `def`, and the text below says "sync worker thread".
- 9: for user templates "use `.format_map()`". 8.3 says `string.Template`. `format_map` allows `{x.__class__}`.
- 3 item 5: "`re.match` recompiles the pattern on every call" and, in the same sentence, an internal cache.
- 4.5 and 8.3: f-strings are 3 times `%`. Q12: 1.5 to 2 times `%` and 3 times `.format()`.
- 7.2: the second print shows `'utf-8'`. The code replaces `-` with `_`, so it prints `'utf_8'`.
- Pitfall 1: reading UTF-8 as cp1252 "silently replaces" sequences. It decodes them as wrong characters or raises.
- Pitfall 2: every `+=` copies the whole prefix. `performance_and_profiling` says CPython often resizes in place.
- 6.1 and 5: `getsizeof` 149, 250, 448 need header sizes of 48, 48 and 44 bytes. needs source.

## testing_with_pytest/testing_with_pytest.md

### Clips

**patch-swaps-the-name-nobody-reads** (A)
- Place: 10 Pitfall 4.
- Idea: the tested module copied the name at import, so a patch on the library moves a name that no call goes through.
- Rests on: "BROKEN: patches the original location, not where the test subject imported it"
- Steps: module `email_lib` with a name `send` that points at the real function; `app.notifications` imports it, a second name points at the same function; patch the first name to a mock; the code calls through the second; the real email leaves; mock count 0; patch `app.notifications.send`; the call reaches the mock.
- Numbers: none.
- Diagram: none, new.

**row-left-behind-fails-the-next-test** (A)
- Place: 10 Pitfall 1, 6.1.
- Idea: one session-wide connection keeps what a test wrote, so a later test fails in the suite and passes alone.
- Rests on: "Debugging this class of failure takes hours because the tests pass when run individually but fail in suite order."
- Steps: one connection, one table; `test_a` inserts alice; test ends, row stays; `test_b` counts, expects 0, gets 1, red; run `test_b` alone, green; now per-test transaction: insert, rollback after the test; `test_b` counts 0.
- Numbers: one row (6.1).
- Diagram: none, new.
- Same idea: Q16 and 14, `LIMIT = 5` set on the module stays for later tests.

B: **each-worker-builds-its-own-session-fixture** (9, xdist: N workers, one port, N times).
Uses **planted-bug-survives-a-weak-test** (6.9; backend), **random-input-shrinks-to-one** (6.6, Q8; backend), **minute-edge-lets-double-through** (14 fixed window; hld).

### Stills
- 6.5: the session loop holds the pool, each test runs in its own loop, and the await crosses between them.

### Page faults
- 6.2 `test_sqrt`: the test raises the `ValueError` itself inside `pytest.raises`, so it tests nothing.
- 5 pipeline: session fixtures are set up and torn down "for every test". They live once per run, as the scope diagram says.
- 14 broken test: the comment and Q16 say it breaks `test_rate_limit_boundary`. That test stands earlier in the file and runs first.
- 14: "sliding-window" limiter (Problem, Key design decisions, Q13), but the text says these are fixed windows, "not truly sliding ones".
- 7 `seeded_db` calls `commit()`. With a rollback-after-test `db` fixture the row stays. The page does not show which `db` it uses, so this is a doubt.
- 9: `-n auto` "forks" workers. xdist starts them as new processes. needs source.

## the_gil_and_free_threading/subinterpreters_and_interpreter_pools.md

### Clips

**only-the-name-crosses-the-wall** (A)
- Place: 10 Pitfall 1, 6.1, Q2.
- Idea: the call sends a module name and a function name, and the other side must find that function by its own import.
- Rests on: "`call()` pickles its target by module name and qualified name, then looks that name up inside the *target* interpreter's own import of that module"
- Steps: two interpreters with a wall; a slip `workers_mod.square` goes over; the other side imports `workers_mod` itself; finds `square`; 7 goes in, 49 comes back; now a slip `__main__.read_x`; the other `__main__` is empty; `NotShareableError`.
- Numbers: 7 and 49 (10).
- Diagram: none, new.
- Same idea: spawn pickling in `threading_and_multiprocessing`. See the fault on the lambda.

B: **second-import-copies-the-first-dict** (Pitfall 3, single-phase extension, init runs once). **each-interpreter-fills-its-own-global** (Pitfall 2; the grid in 5 shows the split).

### Stills
None. 5 has containment, error path, sharing path, cost bars and grid.

### Page faults
- 14: `numpy.seterr` is the thing to isolate, but Pitfall 3 says NumPy does not properly support sub-interpreters.
- 14: one pool of 8 workers serves every plugin, so two plugins share an interpreter and its heap. The stated isolation is not met.
- 14 code: `_load_plugin` and `score_row` live in the script. Pitfall 1 and 13 say a `call()` target must be in an importable module.
- 6.1 passes `lambda: 21 * 2` to `call()`. 10 and 13 say a target goes by name only and never a lambda. 3.14 also sends stateless functions by code. needs source.
- 8 table: "most extensions default to working". Pitfall 3 and Q6 say the default is shared GIL only, and Q15 says such an extension can fail to import.
- Q1: the pool saves a "re-imported module tree". 3 and 6.6 say every interpreter imports again.

## the_gil_and_free_threading/the_gil_and_free_threading.md

### Clips

**waiting-thread-asks-for-the-lock** (A)
- Place: 3 item 2, 5 Diagram 1, Q2.
- Idea: the holder has no timer. A thread that waits 5 ms raises a flag, and the holder drops the lock at its next check.
- Rests on: "A thread that is alone therefore\nnever drops the GIL on a timer"
- Steps: thread A alone holds the lock, runs past 5, 10, 15 ms; B arrives and waits with a 5 ms clock; the clock ends; B sets the drop flag; A runs on to its next check point; A drops; B takes the lock; now A waits with its own clock.
- Numbers: 5 ms (3, 6.1).
- Diagram: adds to Diagram 1; Diagram 3 shows the turns without the flag.

**switch-lands-between-read-and-write** (A)
- Place: 10 Pitfall 2, 3 item 4.
- Idea: two threads read the same count, each adds one and writes, and one add is lost only when the lock changes hands between the read and the write.
- Rests on: "It is not closed, only rarely hit."
- Steps: count 0, two threads, one lock; A reads 0, adds, writes 1 with no check point inside, so no harm; put `sleep(0)` after the read; A holds 1 as the old value and drops the lock; B reads 1, writes 2; A reads nothing new and writes 2; one add gone; with a lock around both, 3.
- Numbers: expected 200,000, measured 50,054 (page).
- Diagram: none, new.
- Same idea: **lost-update-last-item** (database) is the row form. This one shows the check point.

**owner-counts-alone-visitors-count-apart** (A)
- Place: 5 Diagram 4, Q7.
- Idea: the free-threaded build splits the count of an object in two, so the thread that made it adds without a lock and other threads use a second count.
- Rests on: "Splitting the refcount into an owner-only local shard and a cross-thread shared delta is what removes\nthe lock from the hot path"
- Steps: one object, two number boxes; thread A made it; A adds and takes away in the local box, no lock; thread B adds in the shared box with an atomic step; both at once, no wait; the two boxes are added for the true count.
- Numbers: none on the page; use 1, 2, 3 and say so.
- Diagram: replaces Diagram 4 after the fault on "GC merge" is checked.

Uses **native-call-keeps-the-lock** (Q6, 3 item 5), **one-import-turns-the-lock-back-on** (Q15). Diagrams 2 and 3 show overlap and turns, so no clip.
B: **return-reads-the-count-after-the-unlock** (Pitfall 3, see fault).

### Stills
- 14: speed-up against workers 1, 2, 4, 8, two lines: predicted 1, 1.86, 3.25, 5.20 and measured 1, 1.96, 3.25, 3.31.

### Page faults
- 4 Strategy 4 lists Pillow codecs as releasing the GIL. 14 says Pillow holds it for decode, resize and encode.
- 14: the proof is `grep -c ALLOW_THREADS` = 0. Pillow releases through its own `ImagingSectionEnter` macro, so the grep misses it. needs source.
- 14: a 4-core machine, but Amdahl "predicts 5.20x" for 8 workers and the gap is blamed on disk writes. 4 cores cap it near 4x.
- 3 item 2: 5 ms is how long a waiter waits, "not a quantum the holder spends". 6.1 and Q13 call it the maximum the holder keeps the lock.
- Pitfall 3 "FIX": `return PyLong_FromLong(shared_counter)` reads the shared count outside the mutex.
- Q10: asyncio "avoids race conditions entirely for I/O-bound code". State can change across an `await`.
- Start-up cost: 50 to 100 ms (11, 13 item 3) against a couple of ms under forkserver and tens under spawn (4, 8).
- 4 Strategy 2: "`forkserver` on POSIX and `spawn` on macOS". macOS is POSIX.
- 5 Diagram 4: the two counts meet in "GC merge". The merge is part of reference counting, not of the collector. needs source.

## the_import_system/the_import_system.md

### Clips

**half-built-module-answers-the-import** (A)
- Place: 5.2 and Pitfall 1. `case_studies` entries use this clip.
- Idea: a module goes into the cache before its body runs, so the second file in a loop finds it half empty.
- Rests on: "The single most consequential step is `bind` happening before `exec`: the module object exists, fully addressable, before a single line of its own code has run."
- Steps: `import a`; empty `a` goes into `sys.modules`; line 1 of `a` asks for `b`; empty `b` goes in; line 1 of `b` asks `a` for `a_func`; cache hit, `a` is not run again; the name is not there; `ImportError`; again with `import a`: the box is enough, both finish.
- Numbers: none.
- Diagram: replaces the 5.2 sequence diagram.

**reload-leaves-the-old-class-behind** (A)
- Place: 6.3, Pitfall 4.
- Idea: reload puts a new class into the same module, and old objects and old names still point at the old one.
- Rests on: "`h` was constructed from the *previous* `Handler` class object, and Python instances do not migrate to a replacement class definition after the fact."
- Steps: module box holds `Handler` v1; `h` is made from it; another file takes `Handler` by name; the file changes; reload runs the body in the same box; a v2 class takes the name; `h` still points at v1; `isinstance` says False; a fresh object says v2.
- Numbers: none.
- Diagram: none, new.

**lazy-import-runs-at-first-use** (A)
- Place: 14 step 5, 6.6.
- Idea: a lazy import binds the name at once and runs the module only when a line first touches it.
- Rests on: "bind the name immediately but defer both the finder/loader lookup and the cost of executing the target module's body until the first time the name is actually used"
- Steps: a clock; eager file: `cloud_sdk` body runs first, 64.1 ms; `plotting_lib` 31.3 ms; then `sync` starts; lazy file: two names bound, no body runs; `sync` starts at once; `export` runs; the first touch of `cloud_sdk` runs its body; `plotting_lib` never runs.
- Numbers: 64.1, 31.3, 108.1 to 3.1 ms (14; see faults).
- Diagram: none, new.

**two-imports-each-hold-one-lock** (A)
- Place: Pitfall 7.
- Idea: before 3.15 two threads that start from two ends of one package can each wait for the other's module.
- Rests on: "A holds `pkg.sub` and needs\n`pkg.sub.mod`, B holds `pkg.sub.mod` and needs `pkg.sub` to finish."
- Steps: two threads, two module locks; A takes `pkg.sub`; B takes `pkg.sub.mod`; A runs `__init__` and asks for `mod`: waits; B asks for the parent: waits; stuck, or one gets a half module; 3.15: B must take the parent first, so it waits at the start and both finish.
- Numbers: none.
- Diagram: none, new.
- Same idea: two locks in opposite order (**deadlock-two-transfers**, database; **two-first-uses-wait-for-each-other**, lld).

B: **first-finder-to-answer-wins** (6.1, Pitfall 2: `json.py` in the project is found before the stdlib). **second-import-stops-at-the-cache** (5.1).

### Stills
- 6.5: the import tree from the log as nested bars, `requests` 18,664 us total, 11,207 us self.
- 14: two stacked bars, 108.1 ms before and 3.1 ms after, after the sums are fixed.

### Page faults
- 6.1: the registry has only `plugins.greeter`. `import plugins.greeter` imports `plugins` first, which nothing serves, so it raises `ModuleNotFoundError`.
- 3 item 2: a body runs "once, full stop". `reload()` and deleting the key from `sys.modules` run it again (3 item 1, 6.3).
- 6.9: the statement does an attribute walk "to bind x.y.z's name". `import x.y.z` binds `x`.
- 11: the row for the verbose import trace names the tool "Python". The flag `-v` is missing.
- Q "`Path.copy()` cost and import cost": `Path.copy()` has nothing to do with the question or the answer.
- 14: "99.4% of the cost is `cloud_sdk` (64.1 ms) and `plotting_lib` (31.3 ms)". (64.1 + 31.3) / 108.1 = 88%.
- 14 step 4: total 3,060 us with self 850, `requests` 2,210 and subcommands 640. 850 + 2,210 + 640 = 3,700.
- 14 step 1: the listed parts add to 98,425 us, the total says 108,110. doubt, the output is cut with `head`.
- 4.1: a namespace package has a "`None` loader". needs source.

## the_type_system_and_typing/protocols_and_structural_typing.md

### Clips
No A. The page compares shapes of types, which hold still.
B: **name-check-passes-then-the-call-fails** (4.2, 11: `close = 42` passes `isinstance`, then the call raises).

### Stills
- 3.4: four `read` signatures against the protocol, two rows each (what it takes, what it returns), pass or fail.

### Page faults
- Pitfall 6 "FIX option 1: cache the check outside the loop": the list comprehension still runs `isinstance` once for each item.
- Pitfall 4, Q and 8 table ("Mixin methods: Not possible"): method bodies are never inherited. A class that names the protocol as a base does inherit them (PEP 544). needs source.
- 6.1: "mypy reads `__protocol_attrs__`". mypy reads the source and does not run the code.
- 7.2: `numpy.ndarray` and `UUID` implement `__get_pydantic_core_schema__`. Neither type has the method. needs source.
- Pitfall 5: with an invariant `T`, `list[Dog]` "would also fail". Structural matching compares the members, and `Iterator` is covariant. doubt, needs source.

## the_type_system_and_typing/the_type_system_and_typing.md

### Clips

**cat-lands-in-the-list-of-dogs** (A)
- Place: 6.6 "Walk one example", Pitfall 1.
- Idea: if a list of dogs may pass as a list of animals, a cat goes in through the wide name and comes out through the narrow one.
- Rests on: "but the underlying object is really a `list[Dog]`"
- Steps: a list with one dog, name `dogs`; a function takes it under the name `animals`; it appends a cat, allowed for that name; back to `dogs`; `dogs[1].bark()` fails; rewind: the checker refuses at the call; with `Sequence` there is no append, so the same list passes.
- Numbers: none.
- Diagram: adds to the variance flowchart in 5.

Uses nothing else. B: **missing-name-fails-at-first-read-not-at-import** (Pitfall 4, 3.14 default).

### Stills
- 6.2 and 6.3: bound against constraints, an open tree under one type beside a closed list of two boxes.

### Page faults
- 6.3: `decode(data: AnyStr) -> AnyStr` returns `data.decode()` for bytes, a `str`, while the comment says "return bytes". Q13 repeats the signature.
- 6.4 "WITHOUT ParamSpec" and Q4: `func: F) -> F` with a bound TypeVar keeps the signature for callers. Both say it is lost.
- 3 item 7: TypeVars "are scoped per function/class", then reuse of one `T` puts unrelated functions in "the same binding". 9 and Pitfall 2 repeat it. Reuse is normal.
- Budget decoding: 100,000 calls at 1 us is 100 ms of a 100 ms budget. The next paragraph says the budget is "consumed twice over".
- Section numbers: 4.13 to 4.17 stand inside section 6, between 6.10 and 6.11.
- 6.2: `minimum(1, "x")` is "accepted". The join of `int` and `str` may fail the bound. doubt, needs a mypy run.
- 6.5: `from_json(cls, data)` in the protocol has no `@classmethod`.

## threading_and_multiprocessing/threading_and_multiprocessing.md

### Clips

**fork-copies-a-held-lock** (A)
- Place: Q18, 3 "Process creation cost". Other pages use this name.
- Idea: fork copies the lock as held and leaves behind the thread that would free it.
- Rests on: "that lock's \"held\" state is copied into the child, but the thread that would eventually release it does not exist there"
- Steps: parent with two threads and one lock; thread 2 takes the lock; thread 1 forks; the child gets the memory, lock shut, one thread only; thread 2 frees the parent's lock; the child asks for its lock and waits for ever; with forkserver: a one-thread server forks, the lock is open, the child runs.
- Numbers: none.
- Diagram: none, new.
- Same idea: **child-gets-a-lock-nobody-holds** (B, cs_fundamentals). Build one.

Uses **switch-lands-between-read-and-write** (3 "Thread safety", Q4), **full-queue-slows-the-sender** (6.4), **global-variable-answers-with-the-other-user** (7 request ID, see fault), **deadlock-two-transfers** (Pitfall 4, Q3), **only-the-name-crosses-the-wall** (Pitfall 2, Q5).
B: **waiting-consumer-gives-the-lock-back** (6.2 Condition, Q7). **copy-through-the-pipe-against-one-shared-block** (6.7, 6.8). **exit-cuts-the-daemon-thread** (Pitfall 1). **forkserver-child-misses-the-late-setting** (Q16).

### Stills
- 6.8: two lines, loop against pool of 4, time per task on the x axis, crossing at 46.7 ms.

### Page faults
- 14: 10 images at 0.82 s on 4 workers need 3 rounds, at least 2.46 s. The page gives 2.1 s and 2.0 s.
- 14 Approach 4: "14.4 MB × ~10 MB/s pickle = 0.14s". At 10 MB/s it is 1.44 s. At the page's 200 MB/s it is 0.07 s.
- 7: request ID in `threading.local` inside an async middleware. All requests share the loop thread, so one overwrites another across `call_next`. Q6 says it "does not propagate across `await`".
- 6.7 `counter_demo`: `Process(target=increment)` with a nested function fails to pickle under spawn and forkserver.
- Q11: use SharedMemory "if worker startup time (0.1–0.3s) exceeds pickle time". The test points the wrong way.
- 4: `max_workers = os.cpu_count()` is "one process per physical core". `cpu_count` counts logical cores.
- Pitfall 1 FIX: the `atexit` join adds nothing. Python joins non-daemon threads before `atexit` runs.
- Pitfall 3: `list.append` from threads loses items. CPython keeps `append` safe, also without the GIL. needs source.
- 9 and 14: Pillow releases the GIL. `the_gil_and_free_threading` 14 says Pillow holds it for decode, resize and encode.
- 14 endpoint: `contents` is read and never saved, and `file.filename` goes into the path unchecked.
- 6.8: pickling a 100 MB float array takes about 0.5 s. doubt, needs a run.
- 4: `InterpreterPoolExecutor` avoids pickle. Arguments of `submit` are pickled. needs source.
- Q4: PyPy has a "`racedetector` mode". needs source.
- 12: the order runs Q14, Q16, Q17, Q18, Q15.

## TOTALS

pages 40, A clips 52 (`half-built-module-answers-the-import` stands twice, build once), B clips 92, stills 35, page faults 292.
