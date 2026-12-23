# Threading & Multiprocessing

---

## 1. Concept Overview

Python offers three distinct models for concurrent and parallel execution:

- **Threading** (`threading` module): multiple OS threads sharing the same CPython interpreter and memory space. The Global Interpreter Lock (GIL) allows only one thread to execute Python bytecode at a time, making threads suitable for I/O-bound work but not CPU-bound work.
- **Multiprocessing** (`multiprocessing` module): spawns separate OS processes, each with its own GIL and memory space. True parallelism for CPU-bound work. Communication requires pickling data across process boundaries.
- **`concurrent.futures`**: high-level executor abstraction over both models. `ThreadPoolExecutor` wraps threads; `ProcessPoolExecutor` wraps processes. Preferred for most application code.

Python 3.8 added `multiprocessing.shared_memory` for zero-copy shared buffers across processes. Python 3.13 shipped free-threaded mode (no GIL) experimentally as a separate build (`python3.13t`, configured with `--disable-gil`); Python 3.14 made it officially supported (PEP 779) as `python3.14t`, with the single-thread overhead down to roughly 1% on macOS aarch64 to 8% on x86-64 Linux. Python 3.14 also added `concurrent.interpreters` and `concurrent.futures.InterpreterPoolExecutor` (PEP 734), a third parallelism model beside threads and processes: each worker is an interpreter with its own GIL inside one OS process. Arguments and results are still pickled.

See `../the_gil_and_free_threading/the_gil_and_free_threading.md` for why multiprocessing outperforms threading for CPU-bound work.
See `../asyncio_and_event_loop/asyncio_and_event_loop.md` for the asyncio alternative to threading for I/O-bound concurrency.

---

## 2. Intuition

> A restaurant kitchen: threading is like multiple cooks sharing one knife — only one can chop at a time (the GIL), but they all use the same counter (shared memory). Multiprocessing is like opening three separate kitchens — each has its own knife and counter, so they truly work in parallel, but moving ingredients between kitchens (pickling) takes time.

**Mental model**: Threading saves latency by overlapping I/O waits. Multiprocessing saves wall-clock time by adding CPU cores.

**Why it matters**: A FastAPI service that calls a slow third-party API benefits from threading or asyncio — the thread releases the GIL during socket I/O. A service that runs CPU-heavy Python code benefits from `ProcessPoolExecutor`, because each process has its own GIL. Libraries that release the GIL, such as Pillow and NumPy, can also use several cores from threads (Section 14).

**Key insight**: The GIL is not a flaw in the threading model — it is a deliberate CPython design that guarantees safe memory management at the cost of parallel CPU execution. Choosing between threading and multiprocessing is fundamentally a question of whether your bottleneck is I/O wait or CPU cycles.

---

## 3. Core Principles

**GIL behavior**: CPython's GIL is released during I/O operations (socket reads, file reads, `time.sleep`), C-extension computation in extensions that release it (NumPy, Pillow JPEG decode), and subprocess calls. Python bytecode execution itself holds the GIL, and so does an extension that never releases it.

<!-- clip native-call-keeps-the-lock -->

**Thread safety**: Shared mutable state across threads is unsafe unless protected by a synchronization primitive. The GIL does not make Python code thread-safe — it merely ensures individual bytecode instructions are atomic. A `+=` on a shared integer is NOT safe because it compiles to multiple bytecodes (LOAD, ADD, STORE).

**Pickling contract**: `multiprocessing` serializes all arguments and return values via `pickle`. Only picklable objects can cross process boundaries. Module-level functions, built-in types, and `functools.partial` are picklable. `lambda` functions, closures capturing local state, and file handles are not.

**Daemon threads**: A daemon thread is killed automatically when all non-daemon threads (including `main`) exit. Non-daemon threads keep the process alive until they finish. Default is `daemon=False`.

**Process creation cost**: `fork()` is cheap (copy-on-write) — it duplicates the parent's memory pages without re-running module imports. On macOS (Python 3.8+) and Windows, the default start method is `spawn` — it imports the entire module from scratch, adding ~0.1–0.3s startup overhead per process. As of Python 3.14, Unix platforms other than macOS switched their default from `fork` to `forkserver` (macOS and Windows are unchanged — they already defaulted to `spawn`). `forkserver` starts one clean, single-threaded server process at pool creation and forks each worker from it, which sidesteps the classic `fork`-in-a-threaded-process deadlock: a plain `fork()` copies whatever state a lock was in at the instant of the fork, but not the other threads that might have held it, so a child can inherit a lock permanently held by a thread that no longer exists in it. Request `fork` explicitly when you still need it, via `multiprocessing.get_context("fork")`.

<!-- clip fork-copies-a-held-lock -->

---

## 4. Types / Architectures / Strategies

| Strategy | Module | GIL Released? | Shared Memory? | Best For |
|---|---|---|---|---|
| `threading.Thread` | `threading` | During I/O / C extensions | Yes (risky) | I/O-bound, callbacks |
| `ThreadPoolExecutor` | `concurrent.futures` | During I/O / C extensions | Yes (risky) | I/O-bound pool |
| `multiprocessing.Pool` | `multiprocessing` | N/A (separate GIL) | No (pickle) | CPU-bound batch |
| `ProcessPoolExecutor` | `concurrent.futures` | N/A (separate GIL) | No (pickle) | CPU-bound pool |
| `InterpreterPoolExecutor` | `concurrent.futures` [3.14] | N/A (per-interpreter GIL) | No (pickle, queues) | CPU-bound in one OS process |
| `SharedMemory` | `multiprocessing.shared_memory` | N/A | Yes (raw bytes) | Large data CPU-bound |
| `subprocess` | `subprocess` | Yes | No (pipes/files) | External programs |

**Thread pool sizing heuristics**:
- I/O-bound: `max_workers = min(32, (os.process_cpu_count() or 1) + 4)` (Python default for `ThreadPoolExecutor`)
- CPU-bound: `max_workers = os.process_cpu_count()` [3.13], one process per CPU that this process may use (the default of `ProcessPoolExecutor`). It counts logical cores, so with hyper-threading it is twice the number of physical cores
- Database connection pools: match `max_workers` to your DB connection pool size (typically 10–20)

**`InterpreterPoolExecutor` [3.14]**: each worker runs its tasks in its own sub-interpreter (PEP 684, one GIL per interpreter). You submit tasks the same way as with `ThreadPoolExecutor`/`ProcessPoolExecutor` via `concurrent.futures`. It gives parallelism without a new OS process: the first task of a one-worker pool returned after 28 ms, against 115 ms for a spawned process (CPython 3.15.2, Apple silicon). It does not save the pickling or the imports. The worker pickles the callable, its arguments, and the result, as `ProcessPoolExecutor` does, and each interpreter imports its own copy of every module. Sub-interpreters do not share a Python heap, so a task that must exchange data while it runs uses a queue (`concurrent.interpreters.create_queue()`). A C extension that does not declare support for a per-interpreter GIL, such as NumPy or Pillow, fails to import there.

---

## 5. Architecture Diagrams

**Threading — shared memory, serialized bytecode**:

```mermaid
sequenceDiagram
    participant M as Main Thread
    participant W1 as Worker Thread 1
    participant W2 as Worker Thread 2

    M->>W1: submit task
    Note over W1: GIL acquired, execute bytecode
    Note over W1: GIL released (I/O wait)
    Note over W2: GIL acquired, execute bytecode
    Note over W1: I/O completes, GIL acquired
    Note over W2: GIL released
    Note over W1: execute bytecode
    W1-->>M: result returned
    Note over W1,W2: Shared heap - both threads read/write the same objects
```

**Multiprocessing — separate heaps, data crosses via pickle**:

```mermaid
sequenceDiagram
    participant M as Main Process
    participant W1 as Worker Process 1
    participant W2 as Worker Process 2

    M->>W1: pickle(args)
    M->>W2: pickle(args)
    Note over W1: own GIL<br/>execute(args)
    Note over W2: own GIL<br/>execute(args)
    W1-->>M: pickle(result)
    W2-->>M: pickle(result)
    Note over M,W2: Separate heaps - no sharing, each process runs a full Python interpreter
```

**`concurrent.futures` state machine**:

```mermaid
stateDiagram-v2
    [*] --> Pending: submit(fn, x)
    Pending --> Running: worker picks up task
    Pending --> Cancelled: cancel() before RUNNING
    Running --> Finished: fn(x) completes or raises
    Cancelled --> CancelledNotified: waiters notified
    Finished --> [*]: result() returns or re-raises
    CancelledNotified --> [*]
```

**`queue.Queue` internal structure**:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    P(Producer threads) -->|"put(item)"| Q(Queue<br/>deque + Condition)
    Q -->|"get(block=True)"| C(Consumer threads)
    Q -.->|"Condition.notify() wakes waiters"| C

    class P req
    class Q base
    class C train
```

**Choosing a concurrency model**:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["New workload"]) --> B{"I/O-bound or<br/>CPU-bound?"}
    B -->|"I/O"| C{"Needs shared<br/>in-process state?"}
    C -->|"Yes"| D(["thread pool"])
    C -->|"No, async"| E(["asyncio"])
    B -->|"CPU"| F{"Array per task<br/>over 10MB?"}
    F -->|"Yes"| G(["SharedMemory<br/>multiprocessing"])
    F -->|"No"| H(["process pool"])
    B -->|"External binary"| I(["subprocess"])

    class A io
    class B mathOp
    class C mathOp
    class F mathOp
    class D train
    class E train
    class H train
    class G base
    class I frozen
```

*Synthesizes the decision criteria from Sections 3, 4, and 9 into one path: I/O-bound work stays on threads (or `asyncio` for async codebases); CPU-bound work moves to processes, and once a task's array exceeds ~10 MB the copy through the pipe (about 40 ms for 100 MB, Section 6.8) and the extra copy in each worker favor `SharedMemory`.*

---

## 6. How It Works — Detailed Mechanics

### 6.1 `threading.Thread`

```python
import threading
import time
from typing import Any

def fetch_url(url: str, results: list[str], index: int) -> None:
    # Simulates I/O; GIL is released during actual socket I/O
    time.sleep(0.1)
    results[index] = f"response from {url}"

def run_parallel_fetch(urls: list[str]) -> list[str]:
    results: list[str] = [""] * len(urls)
    threads: list[threading.Thread] = []

    for i, url in enumerate(urls):
        t = threading.Thread(
            target=fetch_url,
            args=(url, results, i),
            daemon=True,          # killed if main exits unexpectedly
            name=f"fetcher-{i}",
        )
        threads.append(t)
        t.start()

    for t in threads:
        t.join(timeout=5.0)     # wait at most 5 s per thread

    return results

# Introspection
print(threading.current_thread().name)   # MainThread
print(len(threading.enumerate()))        # count of live threads
```

### 6.2 Synchronization Primitives

**Lock — mutual exclusion**:

```python
import threading

_counter = 0
_lock = threading.Lock()

def increment(n: int) -> None:
    global _counter
    for _ in range(n):
        with _lock:              # equivalent to _lock.acquire() / _lock.release()
            _counter += 1

# Non-blocking acquire with timeout:
acquired = _lock.acquire(blocking=True, timeout=1.0)
if acquired:
    try:
        ...
    finally:
        _lock.release()
```

**RLock — reentrant lock**:

```python
import threading

class SafeCounter:
    def __init__(self) -> None:
        self._lock = threading.RLock()   # NOT threading.Lock — see pitfall below
        self._value = 0

    def increment(self) -> None:
        with self._lock:
            self._value += 1
            self._log()          # calls another method that also acquires the lock

    def _log(self) -> None:
        with self._lock:         # RLock: same thread re-acquires without deadlocking
            print(f"value={self._value}")

# With threading.Lock(), the nested with _lock: would deadlock.
```

**Semaphore — limit concurrent access**:

```python
import threading
import time

_pool_semaphore = threading.Semaphore(5)   # max 5 concurrent DB connections

def query_db(query: str) -> str:
    with _pool_semaphore:       # blocks if 5 others already inside
        time.sleep(0.05)        # simulate DB call
        return f"result for {query}"
```

**Event — signal between threads**:

```python
import threading

_ready = threading.Event()

def producer() -> None:
    time.sleep(1.0)
    _ready.set()           # unblock all waiters

def consumer() -> None:
    _ready.wait(timeout=5.0)   # blocks until set() or timeout
    if _ready.is_set():
        print("producer signaled ready")
    _ready.clear()             # reset for reuse
```

**Condition — wait for a predicate**:

```python
import threading
import queue

_cond = threading.Condition()
_buffer: list[int] = []

def consumer() -> None:
    with _cond:
        _cond.wait_for(lambda: len(_buffer) > 0)   # atomically releases lock and waits
        item = _buffer.pop(0)
    print(f"consumed {item}")

def producer(item: int) -> None:
    with _cond:
        _buffer.append(item)
        _cond.notify()         # wake one waiter; notify_all() wakes all
```

**Barrier — synchronize N threads at a checkpoint**:

```python
import threading

_barrier = threading.Barrier(3)   # wait for all 3 threads

def worker(worker_id: int) -> None:
    print(f"worker {worker_id} reached barrier")
    _barrier.wait()               # all 3 must reach here before any proceeds
    print(f"worker {worker_id} proceeding")
```

### 6.3 Thread-Local Storage

```python
import sqlite3
import threading
from typing import Optional

_local = threading.local()

def set_request_id(request_id: str) -> None:
    _local.request_id = request_id

def get_request_id() -> Optional[str]:
    return getattr(_local, "request_id", None)

# One connection for each worker thread, for a library that is not thread-safe:
def get_connection(path: str) -> sqlite3.Connection:
    if not hasattr(_local, "conn"):
        _local.conn = sqlite3.connect(path)
    return _local.conn

# SQLAlchemy scoped_session uses threading.local internally to bind
# one Session object per thread.
```

### 6.4 `queue.Queue` — Thread-Safe Communication

```python
import queue
import threading
from typing import Any

def worker(q: queue.Queue[Any]) -> None:
    while True:
        try:
            item = q.get(block=True, timeout=1.0)
        except queue.Empty:
            break
        process(item)
        q.task_done()      # signal that this item is processed

def process(item: Any) -> None:
    pass

def run_worker_pool(items: list[Any], num_workers: int = 4) -> None:
    q: queue.Queue[Any] = queue.Queue(maxsize=100)   # bounded to prevent OOM

    threads = [threading.Thread(target=worker, args=(q,), daemon=True)
               for _ in range(num_workers)]
    for t in threads:
        t.start()

    for item in items:
        q.put(item)         # blocks if maxsize reached — applies backpressure

    q.join()                # blocks until all task_done() calls match put() calls

# Variants:
# queue.LifoQueue()     — LIFO (stack), useful for depth-first work
# queue.PriorityQueue() — min-heap; items must be comparable tuples (priority, item)
```

Without `maxsize`, a producer that is faster than the workers fills the memory. With it, `put()` makes
the producer wait. The clip shows another way to slow the sender: it does the job itself.

<!-- clip full-queue-slows-the-sender -->

When the work already comes from a generator, 3.15 can skip the queue:
`threading.serialize_iterator(gen)` lets several threads call `next()` on one generator, each item
going to exactly one thread, and `threading.concurrent_tee(gen, n)` gives `n` threads every item.
A bare generator shared across threads raises `ValueError: generator already executing`; see
[Iterators and Generators](../iterators_and_generators/iterators_and_generators.md).

### 6.5 `concurrent.futures.ThreadPoolExecutor`

```python
from concurrent.futures import ThreadPoolExecutor, as_completed, Future
import requests

def fetch(url: str) -> str:
    return requests.get(url, timeout=10).text

def fetch_all(urls: list[str]) -> list[str]:
    results: list[str] = []

    with ThreadPoolExecutor(max_workers=10) as executor:
        # submit() returns Future immediately
        future_to_url: dict[Future[str], str] = {
            executor.submit(fetch, url): url for url in urls
        }

        for future in as_completed(future_to_url):   # yields as each finishes
            url = future_to_url[future]
            try:
                results.append(future.result())
            except Exception as exc:
                print(f"{url} raised {exc}")

    return results

# Simple map — blocks until all complete, preserves order:
def fetch_all_ordered(urls: list[str]) -> list[str]:
    with ThreadPoolExecutor(max_workers=10) as executor:
        return list(executor.map(fetch, urls, timeout=30))
```

### 6.6 `multiprocessing.Pool`

```python
from multiprocessing import Pool
import os

def resize_image(args: tuple[str, int, int]) -> str:
    """Module-level function — required for pickling."""
    path, width, height = args
    # Pillow work here...
    return f"resized:{path}"

def process_images(paths: list[str]) -> list[str]:
    num_workers = os.cpu_count() or 4
    with Pool(processes=num_workers) as pool:
        # map: blocks until all done, loads all results into memory
        results = pool.map(resize_image, [(p, 800, 600) for p in paths])

        # starmap: unpacks each tuple into arguments, for a function such as f(path, width, height)

        # imap: lazy iterator, lower memory for large datasets
        for result in pool.imap(resize_image, [(p, 800, 600) for p in paths], chunksize=10):
            print(result)

        # apply_async: fire-and-forget, returns AsyncResult
        ar = pool.apply_async(resize_image, args=(("img.jpg", 800, 600),))
        result3 = ar.get(timeout=10)

    return results
```

### 6.7 Shared Memory (Python 3.8+)

```python
from multiprocessing import shared_memory, Process
import numpy as np

def worker_shared(shm_name: str, shape: tuple[int, ...], dtype: str) -> None:
    """Attach to existing shared memory — no data copy."""
    existing_shm = shared_memory.SharedMemory(name=shm_name)
    array = np.ndarray(shape, dtype=dtype, buffer=existing_shm.buf)
    array[:] = array * 2        # modify in-place, main process sees it
    existing_shm.close()

def demonstrate_shared_memory() -> None:
    data = np.array([1.0, 2.0, 3.0, 4.0], dtype=np.float64)
    shm = shared_memory.SharedMemory(create=True, size=data.nbytes)

    shared_array = np.ndarray(data.shape, dtype=data.dtype, buffer=shm.buf)
    shared_array[:] = data      # copy once into shared memory

    p = Process(target=worker_shared, args=(shm.name, data.shape, str(data.dtype)))
    p.start()
    p.join()

    print(shared_array)         # [2. 4. 6. 8.] — modified by worker without pickling

    shm.close()
    shm.unlink()                # must unlink to free OS shared memory

# Value and Array — simpler typed shared memory:
from multiprocessing import Value, Array

def increment(counter) -> None:     # module level: spawn and forkserver pickle the target
    for _ in range(1000):
        with counter.get_lock():
            counter.value += 1

def counter_demo() -> None:
    counter = Value('i', 0)        # 'i' = signed int; has built-in lock
    arr = Array('d', range(10))    # 'd' = double; also has built-in lock

    procs = [Process(target=increment, args=(counter,)) for _ in range(4)]
    for p in procs:
        p.start()
    for p in procs:
        p.join()

    print(counter.value)    # 4000
```

### 6.8 Pickling Cost — Concrete Numbers

```python
import time
from concurrent.futures import ProcessPoolExecutor

import numpy as np

def size(a: np.ndarray) -> int:
    return a.nbytes

if __name__ == "__main__":
    arr = np.random.rand(12_500_000)   # 100 MB of float64
    with ProcessPoolExecutor(max_workers=1) as pool:
        pool.submit(size, arr[:1]).result()          # start the worker first
        start = time.perf_counter()
        pool.submit(size, arr).result()
        print(f"{time.perf_counter() - start:.3f}s")   # about 0.04 s to the worker
```

The figures in this section are medians on Apple silicon with CPython 3.15.2 and NumPy 2.5.5.
`pickle.dumps` and `pickle.loads` alone need about 15 ms together for this array, because both copy
one block of memory. Most of the time goes to the pipe. A `list` with 2.5 million floats (20 MB of data)
is slower for each byte: about 0.05 s to the worker, and about 0.1 s when the worker sends the list back.

**Pickle vs shared memory — the 100 MB transfer cost**:

```mermaid
xychart-beta
    title "Passing a 100MB array to one worker"
    x-axis ["pickle to worker", "pickle there and back", "copy into SharedMemory", "SharedMemory attach"]
    y-axis "Time (milliseconds)" 0 --> 120
    bar [40, 110, 13, 0.2]
```

*The pickled array crosses a pipe (about 40 ms), and a result of the same size crosses it again. With `SharedMemory` the parent copies the array into the block once (13 ms), and each worker attaches to it in 0.2 ms. Every further worker or task costs only the attach, and the array is in memory once.*

**In plain terms.** "Every byte you hand a worker process gets serialized, copied through a pipe, and
deserialized — so IPC has a throughput, measured in MB per second, exactly like a disk." Once you
know that rate, the cost of a payload is a division.

| Symbol | What it is |
|--------|------------|
| `100 MB / 0.04 s` | The measured time to the worker, restated as a rate |
| `R` | Throughput of pickle and pipe, about `2,500 MB/s` for a dense float64 array, about `400 MB/s` for a list of floats |
| `size / R` | Time to move one task's payload across the process boundary, one way |
| `2x` or more | A result of the same size makes the trip again |
| SharedMemory | Rate does not apply — the worker maps the same physical pages, so cost is O(1) |

**Walk one example.** Turn the single measurement into a per-payload lookup:

```
  R = 100 MB / 0.04 s = 2,500 MB/s   ->   0.4 ms per MB

  array per task       cost to worker   verdict
  ----------------     --------------   -------
     0.1 MB              0.04 ms        less than the 0.1 ms that any task costs
     1.0 MB              0.4 ms         small, ignore it for tasks of 10 ms or more
    10.0 MB              4.0 ms         the rule-of-thumb boundary
   100.0 MB             40.0 ms         comparable to a whole task: use SharedMemory
```

**What the formula is telling you.** "Spinning up processes only pays off when the compute you moved
off the main core is worth more than the spawn plus the serialization you added." Below that
crossover a process pool is strictly slower than a plain `for` loop, which is the single most common
way `multiprocessing` disappoints people.

| Symbol | What it is |
|--------|------------|
| `K` | Number of tasks |
| `t` | Compute seconds per task |
| `W` | Worker processes |
| `spawn` | One-time pool startup, `~0.1-0.3 s` on macOS/Windows `spawn` (Section 3) |
| `K * t` | Sequential total — what you are trying to beat |
| `ceil(K/W)` | Rounds: a task is not split, so 10 tasks on 4 workers need 3 rounds |
| `spawn + K*(MB/R) + ceil(K/W)*t` | Pool total: startup, then serialization, then divided compute |

**Walk one example.** Ten tasks, four workers, 1 MB of arguments each, worst-case `spawn = 0.3 s`.
Solve for the task duration at which the pool finally breaks even:

```
  break-even:  K*t  =  spawn + K*(1/2500) + ceil(10/4)*t
               10t  =  0.3 + 10(0.0004) + 3t
                7t  =  0.304
                 t  =  0.0434 s  =  43.4 ms per task

  t per task    sequential      pool of 4                       result
  ----------    ----------      ---------                       ------
     5 ms         0.050 s       0.3 + 0.004 + 0.015 = 0.319 s   6.4x SLOWER
    43.4 ms       0.434 s       0.3 + 0.004 + 0.130 = 0.434 s   break-even
   500 ms         5.000 s       0.3 + 0.004 + 1.500 = 1.804 s   2.8x faster
```

The case study in Section 14 sits just past the crossover: 56 ms per image, so its process pool is
only 1.2 times as fast as the loop. With 5 ms of work, the same code is six times *slower* than a
`for` loop, because the spawn cost is fixed. Raising `K` helps, because one start serves more tasks.
Raising `W` does not help a short task: `W` only divides the one term that was already small.

---

## 7. Real-World Examples

**FastAPI background CPU task using ProcessPoolExecutor**:

```python
from concurrent.futures import ProcessPoolExecutor
from fastapi import FastAPI, BackgroundTasks
import asyncio

_cpu_executor = ProcessPoolExecutor(max_workers=4)
app = FastAPI()

def heavy_computation(data: list[float]) -> float:
    return sum(x ** 2 for x in data)

@app.post("/compute")
async def compute(data: list[float]) -> dict[str, float]:
    loop = asyncio.get_running_loop()
    result = await loop.run_in_executor(_cpu_executor, heavy_computation, data)
    return {"result": result}
```

**Request-ID propagation in FastAPI**:

```python
import uuid
from contextvars import ContextVar

from fastapi import FastAPI, Request
from starlette.middleware.base import BaseHTTPMiddleware

_request_id: ContextVar[str] = ContextVar("request_id", default="unknown")
app = FastAPI()

class RequestIDMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        _request_id.set(request_id)
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

def get_current_request_id() -> str:
    return _request_id.get()

app.add_middleware(RequestIDMiddleware)
```

A `threading.local` is wrong here. All requests run on the thread of the event loop, so during
`await call_next(request)` the next request overwrites the ID. Each request has its own context, and
Starlette copies the context into the thread that runs a sync endpoint.

**Subprocess for external programs**:

```python
import subprocess
import shlex

def run_ffmpeg(input_path: str, output_path: str) -> tuple[int, str, str]:
    cmd = f"ffmpeg -i {shlex.quote(input_path)} -vcodec libx264 {shlex.quote(output_path)}"
    proc = subprocess.run(
        shlex.split(cmd),
        capture_output=True,
        text=True,
        timeout=300,
    )
    return proc.returncode, proc.stdout, proc.stderr
```

---

## 8. Tradeoffs

| Dimension | `threading` | `multiprocessing` | `asyncio` | `InterpreterPoolExecutor` [3.14] |
|---|---|---|---|---|
| CPU-bound speedup | None (GIL) | Linear with cores | None | Linear with interpreters |
| I/O-bound speedup | Yes | Yes (overkill) | Yes (best) | Yes (overkill) |
| Memory overhead | ~8 MB per thread | ~30 MB per process | ~few KB per coroutine | Less than a process, more than a thread |
| Shared state | Easy but risky | Hard (pickle / SharedMemory) | Easy (single thread) | Hard (pickle or queues, no shared heap) |
| Startup cost | < 1 ms | ~100–300 ms (spawn) | Negligible | Tens of ms: new interpreter, modules imported again |
| Debugging | Hard (race conditions) | Hard (IPC) | Medium (traceable) | Hard (isolation, no shared state) |
| GIL interaction | Blocked for bytecode | Independent GIL | Single GIL, coop yield | One GIL per interpreter |
| Best use case | I/O-bound + legacy sync | CPU-bound batch | I/O-bound async | CPU-bound in one OS process, pure Python or extensions that declare support |

**Put simply.** "Each concurrency model charges a fixed rent per unit of concurrency, and the three
rents differ by three orders of magnitude." The memory row above is not a tiebreaker — at high
concurrency counts it is usually the row that decides the architecture outright.

| Symbol | What it is |
|--------|------------|
| `N` | Number of concurrent units you need in flight |
| `8 MB / thread` | Default stack reservation per OS thread (`ulimit -s`, typical Linux) |
| `~30 MB / process` | Per-worker RSS: a full interpreter plus its imported modules |
| `~2 KB / coroutine` | A `Task` object plus its frame. No stack reservation at all |
| `N x rent` | Total footprint — linear in `N`, which is what makes it a hard wall |

**Walk one example.** Price 10,000 concurrent connections three ways:

```
  model            rent each     N = 10,000            verdict
  -----            ---------     ----------            -------
  threads            8 MB        78.1 GB               impossible on any normal host
  processes         30 MB       292.9 GB               absurd
  coroutines         2 KB        19.5 MB               fits in a container's spare RAM

  threads vs coroutines: 8 MB / 2 KB = 4096x more memory per unit of concurrency.
```

The thread stack is *reserved* address space, not resident memory, so a real 10,000-thread process
will not actually touch 78 GB of RAM — but the scheduler cost and the reservation still make it
unworkable, which is why the Section 9 rule sends high-fan-out I/O to `asyncio` rather than to a
larger thread pool. At the other end, `N = 20` changes nothing: 160 MB of threads versus 40 KB of
coroutines is a rounding error, and you should pick on code simplicity instead. The memory argument
only bites once `N` reaches the hundreds.

**`Pool.map` vs `Pool.imap`**:

| | `map` | `imap` |
|---|---|---|
| Returns | `list` (all at once) | Iterator (lazy) |
| Memory | Loads all results | Streams one at a time |
| Ordering | Preserved | Preserved (`imap`) or not (`imap_unordered`) |
| Use case | Small datasets | Large / streaming datasets |

---

## 9. When to Use / When NOT to Use

**Use `threading.Thread` / `ThreadPoolExecutor` when**:
- Work is I/O-bound: HTTP calls, DB queries, file reads
- You need shared in-process state across tasks
- Task count is high and you want to avoid process spawn overhead
- You are wrapping C extensions that release the GIL (Pillow, lxml, NumPy I/O)

**Use `multiprocessing.Pool` / `ProcessPoolExecutor` when**:
- Work is CPU-bound and holds the GIL: parsing, text processing, math in pure Python
- Each task is independent and can be serialized via pickle
- You need true parallelism across multiple CPU cores
- Data per task is small enough that the copy is a small part of the task (arrays under ~10 MB)

**Use `multiprocessing.shared_memory` when**:
- Data per task exceeds ~10 MB (NumPy arrays, large buffers)
- You need zero-copy access from multiple processes
- Multiple workers need to read the same large read-only dataset

**Use `subprocess` when**:
- You need to run an external binary (ffmpeg, git, pandoc)
- The tool is a separate process with its own lifecycle
- Communication is via stdin/stdout/files rather than Python objects

**Do NOT use**:
- `threading` for CPU-bound work — GIL negates any parallelism gain
- `multiprocessing` for I/O-bound work in async FastAPI — asyncio handles it more efficiently
- Bare `threading.Thread` when `ThreadPoolExecutor` suffices — manual thread management is error-prone
- `Pool.map` with very large lists when `Pool.imap` would avoid loading all results into memory

---

## 10. Common Pitfalls

### Pitfall 1: Daemon Thread Without Cleanup

```python
# BROKEN: daemon=True on a thread that must complete before exit
import threading

def flush_metrics() -> None:
    import time
    time.sleep(2.0)
    print("metrics flushed")   # may never print — daemon killed when main exits

t = threading.Thread(target=flush_metrics, daemon=True)  # BROKEN: daemon=True
t.start()
# main exits immediately, daemon thread killed before sleep(2.0) completes
```

```python
# FIX: daemon=False, which is the default
import threading

def flush_metrics() -> None:
    import time
    time.sleep(2.0)
    print("metrics flushed")   # prints before the interpreter exits

threading.Thread(target=flush_metrics).start()   # FIX
# At shutdown, Python joins every non-daemon thread before it runs the atexit callbacks.
```

### Pitfall 2: `lambda` Passed to `multiprocessing.Pool`

```python
# BROKEN: lambda is not picklable — PicklingError at runtime
from multiprocessing import Pool

data = [1, 2, 3, 4, 5]

with Pool(processes=4) as pool:
    results = pool.map(lambda x: x ** 2, data)   # BROKEN: PicklingError
# PicklingError: Can't pickle <function <lambda> at 0x...>: it's not found as __main__.<lambda>
```

```python
# FIX 1: module-level function
from multiprocessing import Pool

def square(x: int) -> int:       # module-level — picklable
    return x ** 2

if __name__ == "__main__":       # spawn and forkserver import this module in the workers
    with Pool(processes=4) as pool:
        results = pool.map(square, [1, 2, 3, 4, 5])   # FIX: works correctly

# FIX 2: functools.partial for parameterized functions
from multiprocessing import Pool
import functools

def power(x: int, exp: int) -> int:
    return x ** exp

cube = functools.partial(power, exp=3)   # partial is picklable

if __name__ == "__main__":
    with Pool(processes=4) as pool:
        results = pool.map(cube, [1, 2, 3, 4, 5])
```

A worker gets the module and the name of the function, imports the module, and finds the function
there. The clip shows this with two interpreters in one program, and a worker process does the same.

<!-- clip only-the-name-crosses-the-wall -->

### Pitfall 3: Race Condition on Shared Mutable State

```python
# BROKEN: read, compute, write back from several threads, so updates get lost
import threading

totals = {"cost": 0}

def cost(item: int) -> int:
    return 1

def worker() -> None:
    for item in range(200_000):
        totals["cost"] = totals["cost"] + cost(item)   # BROKEN: another thread can write in between

threads = [threading.Thread(target=worker) for _ in range(4)]
for t in threads:
    t.start()
for t in threads:
    t.join()

print(totals["cost"])   # expected 800000; one run on 3.15 gave 600000, on 3.14t about 220000
```

```python
# FIX 1: use threading.Lock
import threading

_lock = threading.Lock()

def worker() -> None:
    for item in range(200_000):
        value = cost(item)             # slow work stays outside the lock
        with _lock:
            totals["cost"] += value    # FIX: read and write as one step

# FIX 2: share nothing, each thread returns its own sum
from concurrent.futures import ThreadPoolExecutor

def subtotal(items: range) -> int:
    return sum(cost(item) for item in items)

with ThreadPoolExecutor(max_workers=4) as executor:
    total = sum(executor.map(subtotal, [range(200_000)] * 4))
print(total)   # always 800000
```

One call to `list.append`, `dict[key] = value`, or `list.pop` is safe in CPython, also in the
free-threaded build, where the built-in types have internal locks. The race is in two calls that
belong together.

### Pitfall 4: Deadlock from Lock Ordering

```python
# BROKEN: thread A acquires lock1 then lock2; thread B acquires lock2 then lock1
import threading

lock1 = threading.Lock()
lock2 = threading.Lock()

def thread_a() -> None:
    with lock1:
        with lock2:   # BROKEN: waits for lock2 while holding lock1
            pass

def thread_b() -> None:
    with lock2:
        with lock1:   # BROKEN: waits for lock1 while holding lock2
            pass

# Fix: always acquire locks in a consistent global order
# or acquire with a timeout, release what you hold, and retry
```

The clip shows the same ring with two rows of a database. PostgreSQL finds the ring and stops one of
the two. `threading.Lock` has no such check, so without a timeout both threads wait for ever.

<!-- clip deadlock-two-transfers -->

---

## 11. Technologies & Tools

| Tool | Type | GIL? | Best For | Limitation |
|---|---|---|---|---|
| `threading.Thread` | Thread | Yes | I/O-bound tasks | No CPU parallelism |
| `ThreadPoolExecutor` | Thread pool | Yes | I/O-bound pools | No CPU parallelism |
| `multiprocessing.Pool` | Process pool | No | CPU-bound batch | Pickle overhead |
| `ProcessPoolExecutor` | Process pool | No | CPU-bound with futures | Pickle overhead |
| `InterpreterPoolExecutor` | Sub-interpreter pool | Per interpreter | CPU-bound, no process spawn | No shared heap, thin C-extension support |
| `multiprocessing.shared_memory` | IPC | No | Large NumPy arrays | Manual lifecycle |
| `multiprocessing.Value/Array` | IPC | No | Simple typed counters | Fixed size |
| `queue.Queue` | In-process | Yes | Thread-safe communication | Single process only |
| `multiprocessing.Queue` | IPC | No | Cross-process queues | Pickle overhead |
| `subprocess` | External proc | Released | Shell commands, binaries | No Python sharing |
| `Ray` | Distributed | No | Multi-machine parallelism | Heavy dependency |
| `Dask` | Parallel DataFrame | No | Large data / ML pipelines | Setup complexity |

---

## 12. Interview Questions with Answers

**Q1: What is the GIL and how does it affect threading vs multiprocessing?**
**Short:** Threads still help I/O-bound work since the GIL releases during blocking calls, but only multiprocessing parallelizes CPU-bound work.
The GIL (Global Interpreter Lock) is a mutex in CPython that allows only one thread to execute Python bytecode at a time. For I/O-bound work, threads still provide speedup because the GIL is released during blocking I/O system calls. For CPU-bound work, threads offer no parallelism — only multiprocessing bypasses the GIL by running separate interpreter instances in separate OS processes. If your profiling shows > 80% CPU time with < 20% I/O wait, choose `ProcessPoolExecutor`.

**Q2: When should you use `ThreadPoolExecutor` over `ProcessPoolExecutor`?**
**Short:** Use ThreadPoolExecutor for I/O-bound work and ProcessPoolExecutor for CPU-bound work, since only the latter bypasses the GIL.
Use `ThreadPoolExecutor` for I/O-bound work (HTTP calls, database queries, file reads) where threads spend most of their time waiting on system calls and the GIL is released. Use `ProcessPoolExecutor` for CPU-bound work (parsing, text processing, math in pure Python) where Python bytecode execution is the bottleneck. `ThreadPoolExecutor` starts in < 1 ms per task; `ProcessPoolExecutor` pays a ~100–300 ms spawn overhead but achieves true CPU parallelism.

**Q3: What is a deadlock and how do you avoid it?**
**Short:** A deadlock happens when threads wait on each other's locks in a cycle, and consistent lock ordering prevents it.
A deadlock occurs when two or more threads are each waiting for a lock held by another, creating a circular dependency where none can proceed. To avoid deadlocks: (1) always acquire multiple locks in a consistent global order, (2) use `lock.acquire(timeout=...)` with retry logic, (3) use `threading.RLock` when the same thread needs to re-acquire a lock, and (4) prefer higher-level abstractions like `queue.Queue` that eliminate explicit lock management.

**Q4: What is a race condition and how do you detect one?**
**Short:** A race condition occurs when the result depends on unpredictable thread scheduling order, corrupting shared state.
A race condition occurs when the outcome depends on the non-deterministic scheduling order of threads. Example: two threads read `x = 0`, both increment to `1`, both write `x = 1` — one increment is lost. Detection methods: (1) stress-test with `sys.setswitchinterval(1e-6)`, so that threads switch far more often, (2) run the same test on a free-threaded build, where the threads really overlap, (3) build CPython and your C extensions with `--with-thread-sanitizer` to find races in C code, (4) audit all shared mutable state access.

**Q5: Why is `lambda` not picklable for `multiprocessing.Pool`?**
**Short:** lambda has no importable qualified name, so pickle cannot serialize it for a multiprocessing.Pool worker to reconstruct.
`pickle` serializes objects by reference — it stores the module path and qualified name of a callable, then reconstructs it in the worker process by importing that name. `lambda` functions are anonymous and have no qualified name in any module, so `pickle` cannot store a reference to them. Module-level named functions work because workers can `import module; getattr(module, "function_name")`. `functools.partial` wraps a picklable function with bound arguments and is itself picklable.

**Q6: What is thread-local storage and when should you use it in FastAPI?**
**Short:** threading.local gives each thread its own value. In async code all requests share one thread, so request data belongs in a ContextVar.
Thread-local storage (`threading.local()`) gives each thread its own independent copy of a variable — reads and writes in thread A do not affect thread B's view. Use it for a resource that belongs to a thread, such as one connection for each worker of a pool, or a library with per-thread state (SQLAlchemy scoped sessions). Do not use it for request data in FastAPI. All async handlers run on the thread of the event loop, so during an `await` another request overwrites the value. A sync dependency and its sync endpoint can run on two different threads of the pool, so the endpoint may not find the value. Use `contextvars.ContextVar` for a request ID or a user: each request has its own context.

**Q7: How does `queue.Queue` achieve thread safety?**
**Short:** queue.Queue wraps a deque with a Condition variable, so put and get block and notify safely without manual locking.
`queue.Queue` internally uses a `collections.deque` protected by a `threading.Condition` (which wraps a `threading.Lock`). `put()` acquires the lock, appends to the deque, and calls `notify()` to wake a waiting consumer. `get()` acquires the lock, calls `wait()` if the deque is empty (atomically releasing the lock), and pops once notified. The `task_done()` / `join()` mechanism uses another `Condition` on the same lock and a pending-tasks counter to block `join()` until all items are processed.

**Q8: What is the difference between `Pool.map` and `Pool.imap`?**
**Short:** Pool.map materializes the full result list upfront, while Pool.imap yields results lazily as an iterator instead.
`Pool.map(fn, iterable)` converts the iterable to a list upfront, distributes chunks to workers, waits for all results, and returns a fully materialized list — suitable for small to medium datasets where all results fit in memory. `Pool.imap(fn, iterable, chunksize=1)` returns an iterator that yields results lazily as they complete, preserving order. `Pool.imap_unordered` yields results as soon as any worker finishes, ignoring order — fastest for heterogeneous task durations. For a 10 GB dataset, `imap` avoids loading 10 GB into memory simultaneously.

**Q9: How does `multiprocessing.shared_memory` differ from `multiprocessing.Value`?**
**Short:** multiprocessing.Value holds one typed primitive with a built-in lock, while shared_memory offers a raw arbitrary-size buffer.
`multiprocessing.Value('i', 0)` provides a single typed C value (int, float, etc.) backed by shared memory, with a built-in `RLock` for safe concurrent access. It is limited to primitive types and fixed size. `multiprocessing.shared_memory.SharedMemory` creates a raw bytes buffer of arbitrary size in OS shared memory, accessible via `memoryview`. Combined with NumPy, it enables zero-copy sharing of large arrays — a worker attaches to a 100 MB NumPy array in about 0.2 ms, against about 40 ms to pickle it through the pipe. `SharedMemory` requires explicit `close()` and `unlink()` lifecycle management.

**Q10: What is `concurrent.futures.as_completed` and when do you use it?**
**Short:** as_completed yields futures in the order they finish, unlike executor.map which preserves the original submission order.
`as_completed(futures)` returns an iterator that yields `Future` objects in the order they complete — not the order they were submitted. Use it when: (1) you want to process results as soon as they arrive (streaming dashboard), (2) tasks have variable duration and you don't want fast tasks to wait for slow ones, (3) you need early termination on first error. In contrast, `executor.map()` preserves submission order by buffering completed results until their turn.

**Q11: How do you safely pass large NumPy arrays to worker processes?**
**Short:** multiprocessing.shared_memory lets worker processes read a NumPy array with zero copying instead of pickling it.
Option 1: `multiprocessing.shared_memory.SharedMemory` — write array into shared buffer once, pass only the `shm.name` string to workers, reconstruct with `np.ndarray(..., buffer=shm.buf)`. Zero-copy for reads; coordination needed for writes. Option 2: memory-mapped files (`np.memmap`) — workers open the same file path, OS page cache handles sharing. Good for read-only datasets. Option 3: pickle (default), about 0.4 ms for each MB of a dense array, plus a full copy in each worker. Rule of thumb: divide the array size by the pickle rate. If the result is a real part of the task time, or if many workers need the same array, SharedMemory is worth the complexity. From about 10 MB it usually is.

**Q12: What happens if a worker process in `ProcessPoolExecutor` raises an exception?**
**Short:** A worker exception is pickled back to the main process and re-raised when you call future.result() there.
The exception is caught in the worker, pickled, and sent back to the main process. When you call `future.result()`, the exception is re-raised in the main thread. If the worker crashes hard (segfault, OOM kill), the future raises `concurrent.futures.process.BrokenProcessPool`. You should catch `Exception` from `future.result()` individually per future, and wrap the entire executor in a try/finally to ensure `executor.shutdown(wait=True)` is called (the context manager does this automatically).

**Q13: How does `threading.Barrier` work and what is it useful for?**
**Short:** threading.Barrier blocks exactly n threads until all of them arrive, then releases every one simultaneously.
`threading.Barrier(n)` provides a synchronization point where exactly `n` threads must call `barrier.wait()` before any of them proceeds past it. Each call decrements an internal counter; when it reaches zero, all waiting threads are released simultaneously. Useful for: parallel test setup (all workers must finish initialization before any starts the actual load), phased parallel algorithms (all workers complete phase 1 before any starts phase 2), and tournament-style parallel benchmarks.

**Q14: When would you choose `subprocess` over `multiprocessing`?**
**Short:** Choose subprocess for running external non-Python binaries, and multiprocessing for parallelizing Python functions themselves.
Choose `subprocess` when: (1) running external binaries that are not Python (ffmpeg, git, curl, pandoc), (2) the tool has its own memory management and you just need its output, (3) you need shell piping or redirection, (4) you want to run system commands for orchestration. Choose `multiprocessing` when: (1) running Python functions in parallel, (2) you need to pass Python objects (not just strings) efficiently, (3) you need shared memory or `Value`/`Array`. `subprocess` has lower overhead for invoking external tools and avoids the Python object serialization problem entirely.

**Q15: How does the `multiprocessing` start method differ across platforms, and what changed in Python 3.14?**
**Short:** Python 3.14 defaults non-macOS Unix to forkserver; macOS and Windows were already on spawn and are unchanged.
Python 3.8+ set macOS's default start method to `spawn`; Windows has only ever supported `spawn`. `spawn` starts a fresh Python interpreter and re-imports the main module (adds ~0.1–0.3s per worker) but is always safe. As of Python 3.14, Unix platforms other than macOS also moved off `fork` — their new default is `forkserver`, which keeps one clean, single-threaded server process alive and forks each worker from it, avoiding both `spawn`'s full re-import cost and `fork`'s deadlock risk. Plain `fork()` duplicates the parent's memory (cheap, copy-on-write) but is unsafe once the parent has other threads: a child inherits whatever state a lock was in at fork time without inheriting the thread that owned it, so a lock held by a thread that does not exist in the child can never be released. Use the `if __name__ == "__main__":` guard on every platform: `spawn` and `forkserver` import the main module in the child, and without the guard that import starts the pool again. Request `fork` explicitly with `multiprocessing.get_context("fork")` when its speed is needed and the parent process is known to be single-threaded at fork time.

**Q16: Python 3.14 changed the default `multiprocessing` start method on Linux from `fork` to `forkserver`. What can this break, and how do you fix it?**
**Short:** forkserver forks from a clean server process instead of the caller, so code relying on inherited caller-process state at fork time breaks.
Code that assumed `fork` semantics — reading module-level globals or open file descriptors that were set up in the *calling* process just before `Pool()` was created — can silently see stale or missing state under `forkserver`, because workers are forked from a separate, early-started server process rather than from the process that called `Pool()`. Symptoms: a worker missing a database connection or config value the main process set right before spawning workers, or a worker that can no longer see a file descriptor the parent opened afterward. The fix is not to fight the new default: pass required state explicitly as function arguments (which get pickled and delivered to every start method) rather than relying on inherited process globals. If you have already audited the code as single-threaded and fork-safe and need the old behavior, request it explicitly with `multiprocessing.get_context("fork")`.

**Q17: How do you choose between `ThreadPoolExecutor`, `ProcessPoolExecutor`, `InterpreterPoolExecutor`, and a free-threaded build?**
**Short:** Pick by bottleneck and isolation needs: I/O favors threads, CPU-bound favors processes or interpreters, true shared-memory CPU parallelism favors free-threading.
Start from the bottleneck: if the workload is I/O-bound, `ThreadPoolExecutor` is simplest and cheapest — the GIL releases during the blocking call, so threads overlap fine. If it is CPU-bound and tasks are naturally independent with small arguments, `ProcessPoolExecutor` gives true parallelism at the cost of pickling arguments and results and a ~100–300ms-per-worker spawn. If the start of worker processes is the cost that hurts, `InterpreterPoolExecutor` [3.14] gives each worker its own GIL inside one OS process. Arguments and results are still pickled, nothing is shared, and a C extension without support for a per-interpreter GIL, such as NumPy or Pillow, fails to import. If you need CPU-bound tasks to share a single mutable heap directly — no pickling, no queues — a free-threaded build (`python3.14t`) is the only option, but it requires auditing every C-extension dependency for free-threaded support and adding your own locks around every piece of shared mutable state, since the GIL was your only synchronization before.

**Q18: Why does calling `fork()` in a process that already has threads risk a deadlock?**
**Short:** fork() copies only the calling thread into the child, so a lock another thread held at fork time can never be released there.
`fork()` duplicates the parent's entire address space, including the current state of every lock, but it starts the child with exactly one thread — the one that called `fork()`. If a different thread in the parent happened to be holding a lock (or was in the middle of acquiring one) at the moment of the fork, that lock's "held" state is copied into the child, but the thread that would eventually release it does not exist there. Any code in the child that later tries to acquire that same lock blocks forever. This is why forking after some library has already spun up background threads (a log listener, a metrics thread, a thread of a database driver) is a classic source of intermittent, hard-to-reproduce hangs. `forkserver` and `spawn` avoid the problem entirely by never forking a process with extra threads in it — `forkserver`'s server process is deliberately kept single-threaded, and `spawn` starts a brand-new interpreter with no inherited threads at all.

---

## 13. Best Practices

1. **Prefer `concurrent.futures` over raw threads/processes**: `ThreadPoolExecutor` and `ProcessPoolExecutor` provide lifecycle management, exception propagation, and `Future` handles. Raw `Thread` is appropriate only when you need fine-grained control (daemon status, custom join logic).

2. **Size thread pools to match the bottleneck**: For DB-bound work, match `max_workers` to your connection pool size (typically 10–20). For pure I/O, `min(32, process_cpu_count + 4)` is the Python default. For CPU-bound, set `max_workers = os.process_cpu_count()`.

3. **Use `queue.Queue` for producer-consumer, not shared lists**: `Queue` eliminates explicit lock management and handles backpressure via `maxsize`. Always call `task_done()` after processing to enable `q.join()`.

4. **Set `daemon=True` only for threads that can be safely abandoned**: Worker threads that flush logs, persist metrics, or hold database connections must be `daemon=False`, the default. Python joins them before it exits.

5. **Always write module-level functions for `multiprocessing`**: Functions passed to `Pool.map` must be picklable. Use `functools.partial` for parameterization. Never use `lambda` or closures.

6. **Call `shm.unlink()` exactly once per `SharedMemory` object**: `close()` detaches the mapping; `unlink()` deletes the OS shared memory segment. Forgetting `unlink()` leaks kernel resources (visible in `/dev/shm` on Linux). Use a `try/finally` block.

7. **Protect `multiprocessing.Value` with its lock**: `Value` has a `get_lock()` method returning its `RLock`. Always use `with counter.get_lock(): counter.value += 1`: a single read or write takes the lock by itself, but `+=` is a read and then a write.

8. **Prefer `asyncio` over threading for new FastAPI I/O work**: `async def` endpoints in FastAPI run on the event loop without threads. Reserve threads for legacy sync libraries that cannot be made async. Use `asyncio.get_running_loop().run_in_executor(_cpu_executor, fn, arg)` to offload CPU work from an async handler.

9. **Profile before parallelizing**: Use `cProfile` or `py-spy` to confirm your bottleneck. Threading helps I/O-bound code only when the GIL is actually released. A task that holds the GIL 95% of the time gains nothing from 16 threads.

10. **Use `concurrent.futures.as_completed` with timeouts for fault-tolerant pipelines**: `future.result(timeout=30)` raises `TimeoutError` rather than hanging. Cancel futures before shutdown: `for f in pending_futures: f.cancel()`.

---

## 14. Case Study

### Parallel Image Resizing Service

**Scenario**: A media platform needs to resize 10 uploaded JPEG images (average 8 MB each, 4000×3000 px) to 800×600 px thumbnails. We benchmark four approaches to select the production strategy. The results are medians of 5 runs with 10 synthetic JPEGs of that size on Apple silicon (10 cores, CPython 3.15.2, Pillow 13.0.0).

**Setup**:

```python
# BROKEN: lambda passed to Pool — PicklingError
from multiprocessing import Pool
from pathlib import Path

image_paths = [f"/images/img_{i}.jpg" for i in range(10)]

with Pool(processes=4) as pool:
    # lambda is not picklable: raises PicklingError at runtime
    results = pool.map(
        lambda path: resize_to_thumbnail(path, width=800, height=600),   # BROKEN
        image_paths
    )
# PicklingError: Can't pickle <function <lambda> at 0x...>: it's not found as __main__.<lambda>
```

```python
# FIX: module-level function
from multiprocessing import Pool
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor, as_completed
from multiprocessing import shared_memory
import numpy as np
from PIL import Image
import time
import os
from pathlib import Path

# Module-level — picklable
def resize_image_file(path: str, width: int = 800, height: int = 600) -> str:
    """Resize a JPEG and save; returns output path."""
    img = Image.open(path)
    img.thumbnail((width, height), Image.LANCZOS)
    out_path = path.replace(".jpg", "_thumb.jpg")
    img.save(out_path, "JPEG", quality=85)
    return out_path

def resize_and_return_array(path: str, width: int = 800, height: int = 600) -> bytes:
    """Return resized image as raw bytes (for pickling comparison)."""
    img = Image.open(path)
    img.thumbnail((width, height), Image.LANCZOS)
    arr = np.array(img)
    return arr.tobytes()   # pickle this across process boundary

def resize_into_shared(shm_name: str, slot: int, path: str, width: int = 800, height: int = 600) -> None:
    """Write resized image array directly into shared memory slot."""
    existing_shm = shared_memory.SharedMemory(name=shm_name)
    img = Image.open(path)
    img.thumbnail((width, height), Image.LANCZOS)
    arr = np.array(img, dtype=np.uint8)   # shape: (600, 800, 3)
    offset = slot * arr.nbytes
    np.copyto(
        np.ndarray(arr.shape, dtype=arr.dtype, buffer=existing_shm.buf, offset=offset),
        arr
    )
    existing_shm.close()
```

**Approach 1 — Sequential (baseline)**:

```python
def sequential_resize(paths: list[str]) -> float:
    start = time.perf_counter()
    for path in paths:
        resize_image_file(path)
    elapsed = time.perf_counter() - start
    print(f"Sequential: {elapsed:.2f}s for {len(paths)} images")
    return elapsed

# Result: 0.56s for 10 images, 56 ms per image
```

**Approach 2 — ThreadPoolExecutor (4 workers)**:

```python
def threaded_resize(paths: list[str]) -> float:
    start = time.perf_counter()
    with ThreadPoolExecutor(max_workers=4) as executor:
        futures = {executor.submit(resize_image_file, path): path for path in paths}
        for future in as_completed(futures):
            future.result()   # re-raise any exception
    elapsed = time.perf_counter() - start
    print(f"ThreadPoolExecutor (4 workers): {elapsed:.2f}s")
    return elapsed

# Result: 0.18s, 3.1x faster
# Why threads help here: Pillow releases the GIL while it decodes, resizes,
# and encodes to a file, so 4 threads overlap this work on 4 cores.
```

**Approach 3 — ProcessPoolExecutor (4 workers)**:

```python
def process_resize(paths: list[str]) -> float:
    start = time.perf_counter()
    with ProcessPoolExecutor(max_workers=4) as executor:
        list(executor.map(resize_image_file, paths))
    elapsed = time.perf_counter() - start
    print(f"ProcessPoolExecutor (4 workers): {elapsed:.2f}s")
    return elapsed

# Result: 0.46s, only 1.2x faster than sequential
# The start of 4 workers, each with its own imports, takes longer than the images.
# With a pool that lives as long as the service, the start is paid once.
```

**Approach 4 — Shared Memory (return large arrays without pickle)**:

```python
def shared_memory_resize(paths: list[str]) -> float:
    from multiprocessing import Pool

    n_images = len(paths)
    thumb_shape = (600, 800, 3)
    thumb_bytes = int(np.prod(thumb_shape))     # 1,440,000 bytes per image
    total_bytes = n_images * thumb_bytes

    # Allocate shared buffer for all thumbnails
    shm = shared_memory.SharedMemory(create=True, size=total_bytes)

    start = time.perf_counter()
    with Pool(processes=4) as pool:
        pool.starmap(
            resize_into_shared,
            [(shm.name, i, path) for i, path in enumerate(paths)]
        )
    elapsed = time.perf_counter() - start

    # Read all results from shared memory — zero-copy
    all_thumbs = np.ndarray((n_images, *thumb_shape), dtype=np.uint8, buffer=shm.buf)
    print(f"SharedMemory resize (4 procs): {elapsed:.2f}s, result shape={all_thumbs.shape}")

    shm.close()
    shm.unlink()
    return elapsed

# Result: 0.40s, against 0.41s for a Pool that returns the pixels as bytes
# Pickle overhead: 10 images x 1.44 MB = 14.4 MB / 2,500 MB/s = 6 ms, lost in the start of the workers.
# For 100 MB arrays per image, shared memory saves about 0.04s for each image.
```

**Benchmark Summary**:

```mermaid
xychart-beta
    title "Resize 10 images: wall-clock time by approach"
    x-axis ["Sequential", "ThreadPool ×4", "ProcessPool ×4", "SharedMemory ×4"]
    y-axis "Time (seconds)" 0 --> 0.6
    bar [0.56, 0.18, 0.46, 0.40]
```

*Threads win because Pillow releases the GIL and a thread starts in under 1 ms. Both process variants pay for the start of 4 interpreters, which is most of their time for only 10 images. SharedMemory changes little at 1.44 MB per result.*

**Production Decision**:

For JPEG resizing where images are written to disk: `ThreadPoolExecutor` at 4-8 workers is the simplest and the fastest of the four. For CPU-bound array code that holds the GIL and returns large NumPy results: a long-lived `ProcessPoolExecutor` + `SharedMemory` avoids the copy through the pipe for 100+ MB results.

```python
# Production FastAPI endpoint
import asyncio
import os
import tempfile
from concurrent.futures import ThreadPoolExecutor

from fastapi import FastAPI, UploadFile

app = FastAPI()
_resize_pool = ThreadPoolExecutor(max_workers=8)

def save_and_resize(contents: bytes) -> str:
    # The server picks the path. A client controls file.filename, so it never goes into a path.
    with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as source:
        source.write(contents)
    try:
        return resize_image_file(source.name)
    finally:
        os.unlink(source.name)

@app.post("/resize")
async def resize_uploaded(file: UploadFile) -> dict[str, str]:
    contents = await file.read()
    loop = asyncio.get_running_loop()
    # Offload blocking file and Pillow work to thread pool; event loop stays unblocked
    out_path = await loop.run_in_executor(_resize_pool, save_and_resize, contents)
    return {"output": out_path}
```

---

*See `../the_gil_and_free_threading/the_gil_and_free_threading.md` for why multiprocessing outperforms threading for CPU-bound work, including free-threaded Python 3.13 benchmarks.*

*See `../asyncio_and_event_loop/asyncio_and_event_loop.md` for the asyncio alternative to threading for I/O-bound concurrency, including `asyncio.TaskGroup` and structured concurrency patterns.*
