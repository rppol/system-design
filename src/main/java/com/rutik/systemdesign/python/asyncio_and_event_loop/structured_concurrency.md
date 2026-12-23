# Structured Concurrency in Python
Deep-dive sub-file extending [asyncio & Event Loop](asyncio_and_event_loop.md).

---

## 1. Concept Overview

Structured concurrency is a programming paradigm that constrains the lifetime of concurrent tasks
to a well-defined lexical scope. Every task spawned inside a scope must complete — or be cancelled —
before the scope exits. The scope is called a **nursery** (Trio) or **task group** (asyncio, anyio).

The core guarantee: a parent coroutine never advances past the closing brace of its concurrency
scope until every child task has either returned, raised, or been cancelled. No task can outlive its
creator's scope. This eliminates the entire class of bugs associated with fire-and-forget tasks.

Python implementations:

| Library | API | Minimum Python |
|---------|-----|---------------|
| `trio` 0.33 | `trio.open_nursery()` | 3.10 |
| `anyio` 4.x | `anyio.create_task_group()` | 3.10 |
| `asyncio` | `asyncio.TaskGroup` | 3.11 |

Python version scope: the APIs are 3.11+ (`asyncio.TaskGroup`, `asyncio.timeout()`,
`ExceptionGroup`, `except*`); all examples use `X | None` union syntax, and runtime behaviour is
stated for 3.14.

---

## 2. Intuition

> A task group is like a project sprint: every ticket (task) must be resolved before the sprint
> closes, and if one ticket blocks the whole sprint, all others are cancelled so the team can
> regroup.

**Mental model.** Unstructured concurrency lets you launch tasks like fireworks — you light the
fuse, they fly off, and you have no guarantee they land safely. Structured concurrency gives every
task a container: the container does not dissolve until every task inside it has finished or been
deliberately cancelled.

**Why it matters.** In production code the most common source of memory leaks, hung connections,
and silent data loss in async Python is `asyncio.create_task()` without tracking: a background
task raises an exception, the exception is swallowed by the default `Task` exception handler, and
the caller has no idea. `asyncio.TaskGroup` makes this impossible at the language level.

**Key insight.** Structured concurrency is not just a convenience wrapper around `gather` — it is
a fundamental shift in ownership. Under `TaskGroup`, every task has one clear owner (the group),
the group has one clear owner (the enclosing coroutine), and exception handling, cancellation, and
cleanup propagate bottom-up through this ownership tree, exactly like stack unwinding in synchronous
code.

---

## 3. Core Principles

**Lexical scope = task lifetime.** A task group is an async context manager. All tasks created
inside it must finish before the `async with` block exits. This gives tasks the same "you can
reason about their lifetime from the code structure" guarantee that local variables have.

**Exception propagation.** If any task raises an unhandled exception, the task group immediately
cancels all remaining tasks, then re-raises. When multiple tasks fail simultaneously, all exceptions
are bundled into an `ExceptionGroup` [3.11]. The caller can inspect each sub-exception via
`except*` syntax.

**Cancellation propagation.** When the outer task is cancelled (e.g., by a request timeout or a
disconnect watcher), `CancelledError` propagates into the task group, which cancels every child task. There
is no way for a child to outlive a cancelled parent — cancellation flows down the ownership tree.

**No implicit fire-and-forget.** There is no `detach()` or `daemonize()` on a `TaskGroup` task.
If you want a long-lived background task, it must be created in a scope whose lifetime matches the
background task's intended lifetime (e.g., application lifespan, not request scope).

**Fail-fast semantics.** Task groups default to fail-fast: the first exception cancels siblings.
This avoids the half-success, half-failure states that `gather(return_exceptions=True)` can produce
silently.

---

## 4. Types / Architectures / Strategies

### 4.1 asyncio.TaskGroup [3.11]

The standard library implementation. Fail-fast by design. Raises `ExceptionGroup` when one or more
tasks fail.

```python
import asyncio

async def main() -> None:
    async with asyncio.TaskGroup() as tg:
        task_a = tg.create_task(fetch_user(1))
        task_b = tg.create_task(fetch_user(2))
    # Both tasks completed here; results accessible via task_a.result()
    print(task_a.result(), task_b.result())
```

### 4.2 anyio.create_task_group()

Cross-backend API that works identically on asyncio and Trio. The recommended choice for library
code that should not couple to a specific backend.

```python
import anyio

async def main() -> None:
    async with anyio.create_task_group() as tg:
        tg.start_soon(fetch_user, 1)
        tg.start_soon(fetch_user, 2)
```

Note the shape: `start_soon(func, *args)` takes a *function plus its arguments*, not an already-made
coroutine object — that is what lets anyio name and re-create the task. Since anyio 4.14 it returns
a `TaskHandle`, and the same release added `tg.create_task()` as an asyncio-shaped alias that also
returns one, so the old "anyio gives you no handle" limitation is gone. Use `await tg.start(func,
*args)` when you need to wait for the task to signal readiness (via `task_status.started()`) before
the scope continues.

### 4.3 trio.open_nursery() — the original

The nursery pattern originated in Trio, by Nathaniel J. Smith; his 2018 essay "Notes on structured
concurrency, or: Go statement considered harmful" is what gave the idea its name and its argument.
asyncio TaskGroup and anyio both implement the same semantics. Trio's nursery has one extension not present in asyncio:
`cancel_scope.shield`, which protects a block from external cancellation.

### 4.4 Cancellation Scopes

anyio provides `CancelScope`, a primitive for deadline-based cancellation that composes with
task groups:

```python
import anyio

async def with_deadline() -> None:
    with anyio.CancelScope(deadline=anyio.current_time() + 5.0) as scope:
        await long_operation()
    if scope.cancelled_caught:
        # Deadline was hit; handle gracefully
        ...
```

Convenience wrappers:
- `anyio.move_on_after(seconds)` — scope exits silently when deadline passes
- `anyio.fail_after(seconds)` — scope raises `TimeoutError` when deadline passes

asyncio [3.11] provides the equivalent with `asyncio.timeout()`:

```python
async def with_timeout() -> None:
    try:
        async with asyncio.timeout(5.0):
            await long_operation()
    except TimeoutError:
        ...
```

### 4.5 gather vs TaskGroup comparison

| Dimension | `asyncio.gather` | `asyncio.TaskGroup` [3.11] |
|-----------|-----------------|--------------------------|
| Exception handling | Raises the first error, the others keep running; `return_exceptions=True` returns errors as results | Always fail-fast; `ExceptionGroup` wraps multiple failures |
| Return values | Returns list in call order | Via `task.result()` on each handle |
| Cancellation of group | An outer cancel reaches the children; after a first error you must cancel the rest yourself | Outer task cancel propagates to all children |
| Task lifetime guarantee | None — tasks can outlive their launch site | Guaranteed: scope exit = all tasks done |
| Multiple exceptions | `gather` loses all but the first (without `return_exceptions`) | All captured in `ExceptionGroup` |
| Python version | 3.4+ | 3.11+ |
| Recommended for | Simple parallel calls in 3.8–3.10 code | All new 3.11+ code |

---

## 5. Architecture Diagrams

### Structured vs Unstructured Task Lifetime

```mermaid
sequenceDiagram
    participant Caller
    participant A as Task A
    participant B as Task B
    participant C as Task C

    Note over Caller,C: UNSTRUCTURED (create_task) - caller does not wait
    Caller->>A: create_task()
    Caller->>B: create_task()
    Caller->>C: create_task()
    Note over Caller: returns immediately,<br/>while A, B, C still run
    B-->>Caller: done (result discarded)
    C-->>Caller: raises exception
    Note over Caller: exception lost - only<br/>logged to stderr
    Note over A: still running after<br/>caller has exited

    Note over Caller,C: STRUCTURED (TaskGroup) - scope waits for all
    Caller->>A: create_task()
    Caller->>B: create_task()
    Caller->>C: create_task()
    B-->>Caller: done
    C-->>Caller: raises exception
    Caller->>A: cancel()
    A-->>Caller: cancelled
    Note over Caller: ExceptionGroup raised only<br/>after every task exits
```
*Bare `create_task()` lets the caller return before Task A and Task C finish, silently losing Task C's exception; `TaskGroup` blocks the caller until every child finishes, cancels stragglers the moment one fails, and always surfaces the failure.*

### Exception Group Hierarchy

```
ExceptionGroup("unhandled errors in TaskGroup", [
    ValueError("invalid user id 99"),
    ConnectionError("upstream timeout on shard 3"),
])

    ExceptionGroup
    ├── ValueError
    └── ConnectionError

Handled with:
    try:
        async with asyncio.TaskGroup() as tg:
            ...
    except* ValueError as eg:
        for e in eg.exceptions:
            log.error("Validation error: %s", e)
    except* ConnectionError as eg:
        for e in eg.exceptions:
            log.error("Connection error: %s", e)
```

### Cancellation Propagation Tree

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    RH(["Request Handler<br/>(asyncio Task)"]) -->|"opens the scope,<br/>later CancelledError"| TG["TaskGroup scope<br/>__aexit__ catches it"]
    TG -->|"start,<br/>later cancel"| KIDS

    subgraph KIDS["Child tasks"]
        FU["fetch_user()"]
        FP["fetch_permissions()"]
        FC["fetch_config()"]
    end

    DISC(["Timeout or<br/>disconnect watcher"]) -.->|"cancel()"| RH
    KIDS -.->|"all three ack"| TG
    TG -.->|"re-raise<br/>CancelledError"| UV(["caller"])

    class RH io
    class TG mathOp
    class FU,FP,FC req
    class DISC lossN
    class UV frozen
```
*The request handler owns the TaskGroup, which owns three sibling fetch tasks; a `cancel()` on the handler delivers `CancelledError` down through `__aexit__`, every task cancels and acknowledges, and the exception re-raises to the caller. uvicorn does not make this call when a client disconnects: it only queues an `http.disconnect` message.*

---

## 6. How It Works — Detailed Mechanics

### 6.1 TaskGroup Internals (CPython 3.11)

`asyncio.TaskGroup` is implemented in `Lib/asyncio/taskgroups.py`. On `__aexit__`:

1. If the body raised, or the parent task was cancelled, call `self._abort()` to cancel every
   still-running child.
2. Wait for all tasks with `while self._tasks: await self._on_completed_fut` — a single Future the
   group re-creates each pass, resolved when the last child finishes.
3. Collect exceptions the child done-callbacks accumulated in `self._errors`.
4. If the body or any task raised, build an `ExceptionGroup` and raise it.
5. If the group itself was cancelled externally, re-raise `CancelledError`.

Step 2 is a `while` loop rather than a single await for a specific reason spelled out in the CPython
comment: `_on_completed_fut` can be cancelled more than once if the parent task is cancelled
repeatedly. Each time that happens the group calls `_abort()` again and loops, which is what gives
fail-fast semantics even when a second task fails after the first. Note that it does *not* use
`asyncio.wait(..., return_when=ALL_COMPLETED)` — a common guess, but the group needs to react to a
new failure the instant a done-callback records it, not at a `wait()` boundary.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START(["__aexit__ called"]) --> Q1{"exception in body<br/>or parent cancelled?"}
    Q1 -->|"yes"| CANCELALL["cancel all tasks<br/>and wait"]
    Q1 -->|"no"| WAIT["await _on_completed_fut<br/>until no task is left"]
    CANCELALL --> WAIT
    WAIT --> COLLECT["collect exceptions via<br/>task.exception()"]
    COLLECT --> Q2{"any task or the<br/>body raised?"}
    Q2 -->|"yes"| BUILD(["build ExceptionGroup<br/>and raise"])
    Q2 -->|"no"| Q3{"group cancelled<br/>externally?"}
    Q3 -->|"yes"| RERAISE(["re-raise<br/>CancelledError"])
    Q3 -->|"no"| DONE(["scope exits cleanly"])

    class START io
    class Q1,Q2,Q3 mathOp
    class BUILD,RERAISE lossN
    class CANCELALL mathOp
    class WAIT,COLLECT req
    class DONE train
```
*`TaskGroup.__aexit__` runs this fixed decision sequence on every exit, re-cancelling stragglers if a second exception arrives while the first is still being handled — the mechanism behind fail-fast semantics.*

### 6.2 CancelledError and Shielding

`asyncio.CancelledError` is a subclass of `BaseException` (not `Exception`) since Python 3.8, so
bare `except Exception` does not accidentally catch it. Cancellation flows like this:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["parent.cancel()"]) --> B["task.__step() raises<br/>CancelledError at current<br/>await point"]
    B --> C["its TaskGroup catches<br/>CancelledError"]
    C --> D["cancels all<br/>sibling tasks"]
    D --> E["waits for siblings"]
    E --> F["re-raises CancelledError"]
    F --> G(["parent handles it<br/>(e.g. a timeout turns it<br/>into TimeoutError)"])

    class A io
    class B mathOp
    class C req
    class D,E mathOp
    class F lossN
    class G frozen
```
*Because `CancelledError` is a `BaseException` (not `Exception`) since Python 3.8, cancellation always reaches the TaskGroup, which cancels every sibling and waits for them before re-raising to the parent.*

To protect a critical section from cancellation (e.g., a database commit):

```python
import asyncio

async def safe_commit(session) -> None:
    # If the outer task is cancelled, this await raises CancelledError at once,
    # and the commit runs on as its own task. Keep a reference to that task.
    commit = asyncio.create_task(session.commit())
    _commits.add(commit)                 # module-level set
    commit.add_done_callback(_commits.discard)
    await asyncio.shield(commit)
```

`asyncio.shield` is a blunt instrument — it does not set a deadline. Prefer anyio's
`CancelScope(shield=True)` when you need to also set a timeout on the shielded block.

<!-- clip waiter-leaves-shielded-work-runs-on -->

### 6.3 asyncio.timeout() vs asyncio.wait_for()

Both enforce a deadline but differ in composability:

```python
# asyncio.wait_for() [3.4+] — functional, wraps a single coroutine
# Problem: wraps only one coroutine; not composable with TaskGroup
result = await asyncio.wait_for(fetch_data(), timeout=2.0)

# asyncio.timeout() [3.11] — context manager; wraps any block including TaskGroup
# This is the modern approach
async with asyncio.timeout(2.0):
    async with asyncio.TaskGroup() as tg:
        tg.create_task(fetch_data())
        tg.create_task(fetch_metadata())
# If either task takes > 2 s total, TimeoutError is raised;
# TaskGroup cancels the other task automatically.
```

Their cancellation semantics are now identical, because they are the same code: since 3.12
`wait_for` is implemented as `async with timeouts.timeout(timeout): return await fut`, with only a
special case for `timeout <= 0`. Both are therefore proper cancel scopes — each intercepts
`CancelledError` and translates it to `TimeoutError` only when its own deadline caused the
cancellation, letting a parent's cancellation pass through untouched. The remaining difference is
purely one of shape: `wait_for` takes exactly one awaitable, so it cannot wrap a `TaskGroup`, an
`async with`, or a multi-step block. That is the reason to reach for `asyncio.timeout()`, not any
correctness gap.

### 6.4 BROKEN → FIX: fire-and-forget task leaks

```python
from dataclasses import dataclass
import asyncio

@dataclass
class Item:
    id: int
    payload: str

async def process_item(item: Item) -> None:
    await asyncio.sleep(0.1)  # Simulate I/O
    if item.id == 3:
        raise ValueError(f"Bad item: {item.id}")
    print(f"Processed {item.id}")

# BROKEN: fire-and-forget create_task — exceptions are silently swallowed
async def process_batch_broken(items: list[Item]) -> None:
    for item in items:
        asyncio.create_task(process_item(item))  # Tasks outlive function; exceptions lost
    # Function returns immediately; tasks still running in the background.
    # If process_item raises, the default Task done callback logs a warning
    # to stderr but the caller never knows. The batch may be half-processed.

# FIX: TaskGroup ensures all tasks complete and exceptions propagate  [3.11]
async def process_batch(items: list[Item]) -> None:
    async with asyncio.TaskGroup() as tg:
        for item in items:
            tg.create_task(process_item(item))
    # Execution only reaches here when ALL tasks are done.
    # If any task raised, ExceptionGroup is raised to the caller.
    # If multiple tasks raised, all exceptions are in ExceptionGroup.exceptions.

# Calling code handles the exception group:
async def main() -> None:
    items = [Item(i, f"data_{i}") for i in range(5)]
    try:
        await process_batch(items)
    except* ValueError as eg:
        for exc in eg.exceptions:
            print(f"Validation failure: {exc}")
```

### 6.5 Fan-out with Early Termination

Use case: search across multiple backends; return as soon as any one succeeds.

On 3.15, `TaskGroup.cancel()` is the supported early exit. It cancels every unfinished child and
the group body, and the `async with` block exits normally, with no `CancelledError` and no
`ExceptionGroup`. It is idempotent, and calling it before the block is entered cancels the group on
entry.

```python
import asyncio
from collections.abc import Coroutine
from typing import Any

async def race[T](*coros: Coroutine[Any, Any, T]) -> T:   # [3.15]
    """Return the result of the first coroutine to succeed."""
    winner: list[T] = []

    async with asyncio.TaskGroup() as tg:
        async def _run(coro: Coroutine[Any, Any, T]) -> None:
            result = await coro
            if not winner:
                winner.append(result)
                tg.cancel()   # stop the siblings; the group exits cleanly

        for coro in coros:
            tg.create_task(_run(coro))

    if not winner:
        raise RuntimeError("All coroutines completed without a result")
    return winner[0]
```

On 3.11-3.14 there is no `cancel()`, so the winner raises a private exception into the group and
the caller catches it with `except*`:

```python
import asyncio
from collections.abc import Coroutine
from typing import Any, TypeVar

T = TypeVar("T")

class FirstResultFound(Exception):
    def __init__(self, result: Any) -> None:
        self.result = result

async def race(*coros: Coroutine[Any, Any, T]) -> T:
    """Return the result of the first coroutine to succeed."""
    missing = object()
    winner: Any = missing

    async def _wrapper(coro: Coroutine[Any, Any, T]) -> None:
        result = await coro
        # Signal success by raising into the task group.
        # All siblings will be cancelled.
        raise FirstResultFound(result)

    try:
        async with asyncio.TaskGroup() as tg:
            for coro in coros:
                tg.create_task(_wrapper(coro))
    except* FirstResultFound as eg:
        # `return` is a SyntaxError inside an except* block -- so is `break` and
        # `continue`. Assign here and return after the handler instead.
        winner = eg.exceptions[0].result

    if winner is missing:
        raise RuntimeError("All coroutines completed without a result")
    return winner

# Usage:
async def search_all(query: str) -> dict:
    return await race(
        search_elastic(query),
        search_postgres(query),
        search_redis_cache(query),
    )
```

anyio has had the same early exit for years as `tg.cancel_scope.cancel()` on
`anyio.create_task_group()`; `TaskGroup.cancel()` brings it to the stdlib.

### 6.6 Parallel API Calls with Per-Task Timeout

```python
import asyncio
import httpx

async def fetch_with_timeout(
    client: httpx.AsyncClient,
    url: str,
    timeout: float,
) -> dict:
    async with asyncio.timeout(timeout):
        response = await client.get(url)
        response.raise_for_status()
        return response.json()

async def fetch_all(urls: list[str]) -> list[dict | BaseException]:
    results: dict[str, dict | BaseException] = {}
    async with httpx.AsyncClient() as client:
        async with asyncio.TaskGroup() as tg:
            tasks = {
                url: tg.create_task(
                    fetch_with_timeout(client, url, timeout=3.0),
                    name=f"fetch:{url}",
                )
                for url in urls
            }
    # All tasks complete (or group raises ExceptionGroup on failure)
    return [tasks[url].result() for url in urls]
```

---

## 7. Real-World Examples

**FastAPI request handler.** Every request spawns multiple I/O operations: DB query, cache lookup,
external enrichment API. A `TaskGroup` runs them in parallel and guarantees cleanup if one call
fails or the request is cancelled:

```python
from fastapi import FastAPI
import asyncio

app = FastAPI()

@app.get("/user/{user_id}")
async def get_user_profile(user_id: int) -> dict:
    async with asyncio.TaskGroup() as tg:
        user_task = tg.create_task(db.fetch_user(user_id))
        perms_task = tg.create_task(db.fetch_permissions(user_id))
        prefs_task = tg.create_task(cache.get_preferences(user_id))
    # All three completed; if any failed, ExceptionGroup propagates to 500 handler
    return {
        "user": user_task.result(),
        "permissions": perms_task.result(),
        "preferences": prefs_task.result(),
    }
```

**Celery-style worker with structured fanout.** A task processor fans out sub-tasks using a
`TaskGroup` so the worker cannot advance to `ack()` until all sub-tasks are done — preventing
partial processing acknowledgment:

```python
async def process_order(order_id: str) -> None:
    async with asyncio.TaskGroup() as tg:
        tg.create_task(update_inventory(order_id))
        tg.create_task(charge_payment(order_id))
        tg.create_task(send_confirmation_email(order_id))
    await queue.ack(order_id)  # Only reached when ALL sub-tasks succeeded
```

**aiohttp / httpx batch downloader.** Download N URLs with bounded concurrency using
`asyncio.Semaphore` inside a `TaskGroup`:

```python
import asyncio
import httpx

async def download_all(urls: list[str], max_concurrent: int = 20) -> list[bytes]:
    sem = asyncio.Semaphore(max_concurrent)
    results: dict[int, bytes] = {}

    async def _download(idx: int, url: str) -> None:
        async with sem:
            async with httpx.AsyncClient() as client:
                resp = await client.get(url)
                results[idx] = resp.content

    async with asyncio.TaskGroup() as tg:
        for i, url in enumerate(urls):
            tg.create_task(_download(i, url))

    return [results[i] for i in range(len(urls))]
```

**anyio in library code.** Libraries like httpx and Starlette (under FastAPI) use anyio internally so
they work under both asyncio and Trio:

```python
import anyio

async def parallel_queries(queries: list[str]) -> list[list[dict]]:
    results: list[list[dict]] = [[] for _ in queries]

    async def _run(idx: int, q: str) -> None:
        results[idx] = await db.execute(q)

    async with anyio.create_task_group() as tg:
        for i, q in enumerate(queries):
            tg.start_soon(_run, i, q)

    return results
```

---

## 8. Tradeoffs

### asyncio.TaskGroup vs asyncio.gather

| Dimension | `gather` | `TaskGroup` |
|-----------|---------|-------------|
| Exception semantics | Raises the first error, the others keep running; `return_exceptions=True` silently captures | Fail-fast always; `except*` for selective handling |
| Multiple exceptions | Only first raised (without `return_exceptions`) | All in `ExceptionGroup` |
| Task handles | Returns results in call order | `task.result()` on individual handles |
| Cancellation scope | An outer cancel reaches the children; after a first error you must cancel the rest yourself | Outer task cancel propagates automatically |
| Composability with `timeout` | `async with asyncio.timeout(...)` or `wait_for` around the `gather` | `async with asyncio.timeout(...)` wraps the whole group |
| Early exit pattern | Requires workaround | `tg.cancel()` [3.15], or raise a sentinel exception to cancel siblings |
| Available since | 3.4 | 3.11 |
| Recommendation | Legacy 3.8–3.10 code | All new 3.11+ production code |

### asyncio vs anyio TaskGroup

| Dimension | `asyncio.TaskGroup` | `anyio.create_task_group()` |
|-----------|--------------------|-----------------------------|
| Backend | asyncio only | asyncio + Trio |
| Spawn call | `create_task(coro)` — takes a coroutine object | `start_soon(func, *args)` / `create_task(...)` — takes a function; both return a `TaskHandle` since anyio 4.14 |
| `start()` for initialization | Not built-in | `await tg.start(func, *args)` — waits for `task_status.started()` |
| Cancel scope | `asyncio.timeout()` | `anyio.CancelScope`, `move_on_after`, `fail_after` |
| Shield | `asyncio.shield()` | `CancelScope(shield=True)` |
| Library compatibility | asyncio ecosystem only | httpx, FastAPI |
| `ExceptionGroup` | Yes | Yes (anyio wraps Trio exceptions into ExceptionGroup) |

### Trio Nursery vs asyncio TaskGroup

| Feature | `trio.open_nursery()` | `asyncio.TaskGroup` |
|---------|----------------------|---------------------|
| Cancel scope as first-class primitive | Yes | Via `asyncio.timeout()` [3.11] |
| `nursery.start()` | Yes — waits for initialization | Not natively available |
| Strict structured concurrency | Yes — no way to detach | Yes — no detach |
| Ecosystem | Trio-only | asyncio (dominant ecosystem) |

---

## 9. When to Use / When NOT to Use

**Use `asyncio.TaskGroup` when:**
- Running 2+ I/O-bound coroutines that should all complete before proceeding.
- You need guaranteed exception propagation — no silent failures acceptable.
- Python 3.11+ is available. 3.10 reached end-of-life on 2026-10-01 (3.10.22 was its final
  release), so 3.11 is the oldest supported CPython and every supported version has `TaskGroup`.
- Cancellation of the outer task (e.g., HTTP request timeout) must propagate to all children.
- Building FastAPI endpoints that fan out to multiple services.

**Use `anyio.create_task_group()` when:**
- Writing library code that must run under both asyncio and Trio.
- You need `tg.start()` — the "wait for task to signal readiness" pattern used in server startup.
- You want `move_on_after` / `fail_after` cancel scopes without importing `asyncio` directly.

**Use `asyncio.gather` when:**
- Supporting Python 3.8–3.10 and cannot upgrade.
- You need `return_exceptions=True` and are deliberately handling partial failure.
- You have a small number of static coroutines known at call time.

**Do NOT use `asyncio.create_task` without tracking when:**
- You need to know if the task succeeded.
- The task performs mutations (DB writes, external calls) — partial execution is dangerous.
- The function that launches the task may be called in a request context that ends before the task.

**Do NOT use `TaskGroup` for persistent background workers.** A task group waits for all tasks
before the `async with` block exits. For an application-lifetime background task (e.g., a queue
consumer), create the task in a lifespan context manager, not inside a request handler's TaskGroup.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START(["need 2+ coroutines<br/>to run concurrently"]) --> Q1{"failure OK to ignore?<br/>(e.g. telemetry)"}
    Q1 -->|"yes"| LEAF1(["untracked create_task<br/>+ explicit error callback"])
    Q1 -->|"no"| Q2{"must outlive this<br/>request/scope?"}
    Q2 -->|"yes"| LEAF2(["create in lifespan<br/>TaskGroup instead"])
    Q2 -->|"no"| Q3{"library code needing<br/>asyncio + Trio?"}
    Q3 -->|"yes"| LEAF3(["anyio task group"])
    Q3 -->|"no"| Q4{"stuck on<br/>Python 3.8-3.10?"}
    Q4 -->|"yes"| LEAF4(["asyncio.gather()<br/>can return exceptions"])
    Q4 -->|"no"| LEAF5(["asyncio.TaskGroup"])

    class START,LEAF1 io
    class Q1,Q2,Q3,Q4 mathOp
    class LEAF2 frozen
    class LEAF3 req
    class LEAF4 base
    class LEAF5 train
```
*Every concurrency-primitive choice above collapses to one routing decision: ignorable failure keeps a bare `create_task`, an outlives-the-scope task moves to `lifespan`, dual-backend library code needs `anyio`, pre-3.11 code falls back to `gather`, and everything else is `asyncio.TaskGroup`.*

```python
from contextlib import asynccontextmanager
from fastapi import FastAPI
import asyncio

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Background worker lives for the application lifetime, not request lifetime
    async with asyncio.TaskGroup() as tg:
        consumer = tg.create_task(kafka_consumer_loop())
        yield  # Application serves requests here
        consumer.cancel()  # a normal exit only waits, and this loop never ends by itself

app = FastAPI(lifespan=lifespan)
```

---

## 10. Common Pitfalls

**Pitfall 1: Using `except Exception` to catch ExceptionGroup.**
`ExceptionGroup` is a subclass of `Exception`, so `except Exception as eg` catches it, but you
lose type-specific handling. Always use `except* SpecificError` [3.11] to handle each error type
selectively. `except Exception` catches the whole group as a single opaque blob.

```python
# WRONG: catches ExceptionGroup as a single opaque Exception
try:
    async with asyncio.TaskGroup() as tg:
        ...
except Exception as e:
    log.error("something failed: %s", e)  # Hides which tasks failed

# RIGHT: except* routes each exception type to the right handler
try:
    async with asyncio.TaskGroup() as tg:
        ...
except* ValueError as eg:
    for e in eg.exceptions:
        log.warning("Validation: %s", e)
except* httpx.HTTPStatusError as eg:
    for e in eg.exceptions:
        log.error("HTTP error: %s", e)
```

**Pitfall 2: Blocking the event loop inside a task.**
A task that calls `time.sleep()`, reads a large file with `open()`, or performs CPU-heavy work
blocks the entire event loop — all other tasks in the TaskGroup stall. The practical rule: never
call blocking I/O or CPU work inside an `async def` without offloading to a thread pool.

```python
import asyncio

# WRONG: blocks event loop for all tasks in the group
async def process_file(path: str) -> bytes:
    return open(path, "rb").read()  # Synchronous; blocks event loop

# RIGHT: offload to thread pool
async def process_file(path: str) -> bytes:
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, lambda: open(path, "rb").read())
```

**Pitfall 3: Misusing `asyncio.shield` in a TaskGroup.**
`asyncio.shield` prevents the inner coroutine from receiving `CancelledError`, but it does not
prevent the TaskGroup from being cancelled. The shielded task keeps running detached from the
original scope — effectively becoming a fire-and-forget task if the TaskGroup is cancelled. Use
`asyncio.shield` only for short critical sections (DB commits, cleanup), never for long operations.

**Pitfall 4: Creating TaskGroup tasks after the group body exits.**
`tg.create_task()` raises `RuntimeError: TaskGroup <...> is finished` once the `async with` block
has exited, and `RuntimeError: TaskGroup <...> is shutting down` if the group has begun cancelling
because a sibling failed. (Two more guard the other end: `has not been entered` and `has already
been entered`.) The distinction is useful when reading a traceback — "is shutting down" means you
raced a failure, not that you outlived the scope. This happens when a callback or thread tries to
submit work to a TaskGroup that has already collected results. Cache task handles before the group
closes.

**Pitfall 5: TaskGroup in wrong scope causes deadlock on shutdown.**
A FastAPI application that creates a `TaskGroup` inside an endpoint handler but then tries to
gracefully drain tasks on shutdown will deadlock if the shutdown signal arrives while a request
handler is blocked waiting for its TaskGroup. Always match TaskGroup lifetime to the corresponding
work scope (request → request handler, application → lifespan).

**Pitfall 6: anyio `start_soon` takes a function, not a coroutine object.**
`tg.start_soon(_fetch(item))` is wrong — anyio wants `tg.start_soon(_fetch, item)`. Passing an
already-constructed coroutine is the single most common anyio mistake for people arriving from
asyncio's `create_task(coro())`, and it fails at call time rather than producing a subtle bug. On
results: `start_soon()` has returned a `TaskHandle` since anyio 4.14 (and `tg.create_task()` was
added in the same release as an asyncio-shaped alias), so the older "collect results in a shared
list because there is no handle" workaround is no longer forced. The shared-container pattern below
still reads well and remains safe, because a single-threaded event loop only runs one task at a
time between `await` points.

```python
import anyio

async def collect_results(items: list[str]) -> list[dict]:
    results: list[dict] = []

    async def _fetch(item: str) -> None:
        data = await fetch(item)
        results.append(data)  # Safe: single-threaded asyncio event loop

    async with anyio.create_task_group() as tg:
        for item in items:
            tg.start_soon(_fetch, item)

    return results  # All tasks done; results fully populated
```

---

## 11. Technologies & Tools

| Tool | Role | Structured Concurrency API | Notes |
|------|------|---------------------------|-------|
| `asyncio` (stdlib) | Event loop + tasks | `asyncio.TaskGroup` [3.11], `asyncio.timeout` [3.11] | No external dependency; asyncio only |
| `anyio` 4.x | Backend-agnostic async | `anyio.create_task_group()`, `CancelScope`, `move_on_after` | Works on asyncio + Trio; recommended for libraries |
| `trio` 0.33 | Alternative async framework | `trio.open_nursery()`, `trio.CancelScope` | Origin of structured concurrency in Python; strict nursery model; requires 3.10+ |
| `asyncio.TaskGroup` | Stdlib SC | Built-in | No pip install needed; Python 3.11+ |
| `taskiq` | Distributed task queue | Uses asyncio internals | Structured dispatch per worker cycle |
| `aiormq` / `aio-pika` | AMQP client | Per-message TaskGroup | Combine with TaskGroup for parallel message processing |
| `httpx` | HTTP client | Async client compatible with TaskGroup | httpx internally uses anyio |
| `uvicorn` / `hypercorn` | ASGI servers | None on a disconnect: the app gets an `http.disconnect` message | To stop work, watch `request.is_disconnected()` and cancel the task group |

---

## 12. Interview Questions with Answers

**Q: What is structured concurrency and how does it differ from unstructured concurrency?**
**Short:** Structured concurrency means a scope doesn't exit until every task inside it finishes or is cancelled.

Structured concurrency means every spawned task has a well-defined scope: the scope does not exit
until all tasks inside it complete or are cancelled. Unstructured concurrency (bare `create_task`)
lets tasks outlive their launch site, silently swallowing exceptions and preventing reliable
cancellation. The difference is analogous to structured vs `goto`-based control flow in imperative
code.

**Q: Why is `asyncio.create_task()` dangerous without tracking?**
**Short:** An untracked Task can be garbage-collected, and its exceptions are only logged, never raised.

`create_task` schedules a coroutine as a Task but does not hold a reference to the Task object if
the caller discards it. Python's garbage collector can destroy the Task before it completes, and any
exception raised by the Task is only logged to stderr via a warning — it is never raised to the
caller. Use `TaskGroup` or explicitly store and await task handles to avoid this.

**Q: What does `asyncio.TaskGroup` do when one task raises an exception?**
**Short:** TaskGroup cancels every sibling, waits for them to finish, then raises an ExceptionGroup.

It cancels every remaining sibling, waits for all of them to finish, then raises an `ExceptionGroup`.
The wait is not optional — `__aexit__` loops on an internal completion Future until `self._tasks` is
empty, so the group never propagates while a child is still unwinding. The group carries the original
exception plus any raised by tasks that failed before cancellation reached them, and it is still an
`ExceptionGroup` when exactly one task failed, which is why `except ValueError:` will not catch it
and `except* ValueError:` will.

**Q: How do you stop a `TaskGroup` early without an `ExceptionGroup`?**
**Short:** On 3.15 call tg.cancel(): it cancels unfinished children and the body, and the block exits normally; on 3.11-3.14 raise a private exception and catch it with except*.

`TaskGroup.cancel()` [3.15] is a non-exceptional early exit. It calls `cancel()` on every child
that is not done and on the group body, and `async with` then exits without raising
`CancelledError` or `ExceptionGroup`. A child can call it once the goal is met (first search
backend to answer), the body can call it on an event, or code holding a reference to the group or
its bound `cancel` method can call it from outside. It is idempotent, and calling it before the
block is entered cancels the group on entry. On 3.11-3.14 the only option is a sentinel exception:
the winning child raises it, the group cancels the siblings, and the caller unwraps it with
`except* Sentinel`, which costs an extra class and a handler where `return` is a `SyntaxError`.
anyio's `tg.cancel_scope.cancel()` gives the same clean exit on any version.

**Q: What is `ExceptionGroup` and how do you handle it with `except*`?**
**Short:** ExceptionGroup wraps multiple exceptions, and except* catches matching ones recursively without short-circuiting.

`ExceptionGroup` [3.11] is a new built-in that wraps multiple exceptions into a single value.
`except* ValueError as eg` catches all `ValueError` instances inside any nested `ExceptionGroup`
(recursively), giving them to you as `eg.exceptions` — a tuple of matching exceptions. Multiple
`except*` clauses can handle different types from the same group. Unlike regular `except`, `except*`
does not short-circuit after the first match; all clauses run.

**Q: How does `asyncio.timeout()` [3.11] differ from `asyncio.wait_for()`?**
**Short:** asyncio.timeout() is a composable cancel scope that can wrap a whole TaskGroup, unlike wait_for().

`asyncio.timeout()` is a context manager (a cancel scope) that can wrap any block of code,
including a `TaskGroup`. `wait_for()` is a function that wraps a single coroutine and does not
compose well with `TaskGroup`. Additionally, `timeout()` correctly interacts with the cancellation
mechanism — it translates only its own cancellation to `TimeoutError`, not external cancellations,
avoiding double-cancel edge cases present in older `wait_for` implementations.

**Q: What happens to a `TaskGroup` when the outer task is cancelled (e.g., by a request timeout)?**
**Short:** An outer cancellation cancels every child task in the TaskGroup before CancelledError is re-raised.

`CancelledError` is delivered to the task currently awaiting inside the `TaskGroup`. The
`TaskGroup.__aexit__` handler catches this, cancels all child tasks, waits for them to finish, then
re-raises `CancelledError`. The result is that a cancel reliably cleans up all in-flight
sub-tasks (database cursors, HTTP connections, locks) before the request coroutine exits. A client
disconnect alone does not start this: uvicorn sends an `http.disconnect` message and does not cancel
the handler, so a watcher on `request.is_disconnected()` has to call `cancel()`.

**Q: What is `anyio.CancelScope` and when should you use it over `asyncio.timeout()`?**
**Short:** anyio.CancelScope is the backend-agnostic cancel scope, useful when code must also run under Trio.

`anyio.CancelScope` is anyio's cancel scope primitive. Use it when you need: (a) backend-agnostic
code (anyio supports both asyncio and Trio), (b) `scope.cancel()` to cancel a block from within
(early-exit pattern), (c) `scope.shield = True` to protect from external cancellation, or (d)
`move_on_after` / `fail_after` convenience wrappers. Use `asyncio.timeout()` in asyncio-only code
where anyio is not a dependency.

**Q: How do you run tasks with bounded concurrency using TaskGroup?**
**Short:** Combining a Semaphore with TaskGroup bounds concurrency while still propagating exceptions reliably.

Combine `asyncio.Semaphore` with `TaskGroup`. The semaphore limits how many tasks run concurrently
while the TaskGroup ensures all tasks complete before the scope exits. Do not use a separate
semaphore in conjunction with `gather`; that pattern does not propagate exceptions reliably.

**Q: What is the `tg.start()` pattern in anyio and when is it needed?**
**Short:** anyio's TaskGroup.start() waits until the started task signals readiness via task_status.started().

`await anyio.TaskGroup.start(func, *args)` starts the task and does not return until that task calls
`task_status.started(value)`. This is the standard pattern for servers and background workers
that need to signal "I am ready and listening" before the caller proceeds. `asyncio.TaskGroup` does
not have a direct equivalent; the closest is using an `asyncio.Event` to synchronize readiness.

**Q: Why should `asyncio.shield` not be used for long operations?**
**Short:** shield lets the shielded coroutine run on as a detached fire-and-forget task after outer cancellation.

`asyncio.shield` prevents the inner coroutine from receiving `CancelledError`, but the outer
awaiter does receive it. If the outer task is cancelled, the awaiter exits immediately; the shielded
task continues running as a detached fire-and-forget task. This is exactly the unstructured
concurrency problem `TaskGroup` is designed to prevent. Use `shield` only for short, critical
cleanup operations (milliseconds, not seconds).

**Q: How do you detect that a `CancelScope` absorbed a cancellation in anyio?**
**Short:** Checking scope.cancelled_caught after the with block tells you whether its deadline absorbed a cancellation.

Check `scope.cancelled_caught` after the `with` block exits. If `True`, the scope's deadline or
explicit cancel absorbed a cancellation. Use this to implement fallback logic:

```python
with anyio.move_on_after(1.0) as scope:
    result = await slow_api_call()
if scope.cancelled_caught:
    result = default_value  # Deadline hit; use fallback
```

**Q: What is the difference between `start_soon` and `create_task` return values?**
**Short:** start_soon takes a function plus args while create_task takes an already-built coroutine object.

Both return a handle today; the real difference is what they take as an argument.
`asyncio.TaskGroup.create_task(coro)` accepts an already-constructed coroutine object and returns an
`asyncio.Task`, whose `.result()` you read after the group exits. `anyio.TaskGroup.start_soon(func,
*args)` accepts the function plus its arguments — passing `func(args)` is the classic porting bug —
and since anyio 4.14 it returns a `TaskHandle`; that release also added `anyio.TaskGroup.create_task()`
as an asyncio-shaped alias. Before 4.14 `start_soon` returned `None`, which is why so much anyio code
still collects results into a shared list; that pattern is still safe, because a single-threaded event
loop runs one task at a time between `await` points, but it is no longer required.

**Q: How does TaskGroup interact with `asyncio.timeout()` when both are nested?**
**Short:** A nested asyncio.timeout() cancels the TaskGroup's children first, then converts CancelledError into TimeoutError.

`asyncio.timeout()` creates a cancel scope that, when its deadline expires, cancels the current
task. If the current task is waiting inside a `TaskGroup`, the TaskGroup's `__aexit__` receives the
`CancelledError`, cancels all child tasks, waits for them, then re-raises `CancelledError`. The
`asyncio.timeout()` context manager then translates this specific `CancelledError` (from its own
deadline) into `TimeoutError`. The result: a single `TimeoutError` is raised to the caller with
all child tasks cleanly cancelled.

**Q: In production, how do you prevent a single slow downstream from holding up all tasks in a group?**
**Short:** Put asyncio.timeout() inside each task's own coroutine rather than around the whole TaskGroup.

Apply `asyncio.timeout()` inside each individual task's coroutine, not around the entire
`TaskGroup`. Each task gets its own deadline. If one task times out, it raises `TimeoutError`
inside the group, which cancels all siblings — the caller gets an `ExceptionGroup` containing one
`TimeoutError`. If you want the group to complete even when one task times out, use
`return_exceptions`-style try/except inside each task and collect errors manually.

**Q: What changed in Python 3.11 that makes it the baseline for structured concurrency?**
**Short:** Python 3.11 introduced TaskGroup, asyncio.timeout(), and ExceptionGroup/except* together as one baseline.

Three features landed simultaneously: (1) `asyncio.TaskGroup` — the structured concurrency
primitive, (2) `asyncio.timeout()` — composable cancel scope, (3) `ExceptionGroup` and `except*` —
multi-exception handling syntax. All three are interdependent; `TaskGroup` raises `ExceptionGroup`,
which requires `except*` to handle properly. Backporting is possible via `exceptiongroup` on PyPI,
but the native 3.11 implementation is tightly integrated with the CPython C extension layer.

---

## 13. Best Practices

**Always use `TaskGroup` (or anyio equivalent) for parallel I/O in production code on 3.11+.**
Treat bare `asyncio.create_task` without tracking as a code smell in new code. The only legitimate
use of untracked `create_task` is for truly fire-and-forget work where failure is acceptable (e.g.,
telemetry span export), and even then prefer `asyncio.ensure_future` with an explicit error
callback.

**Match TaskGroup lifetime to work scope.** Request-scoped work goes in the request handler's
TaskGroup. Application-lifetime work (queue consumers, health-check loops) goes in the lifespan
context manager's TaskGroup. Mixing scopes causes subtle shutdown and exception-propagation bugs.

**Prefer `anyio.create_task_group()` in library code.** Applications can choose their event loop
backend; libraries must support both asyncio and Trio. Using anyio makes your library composable
with the entire Python async ecosystem.

**Use `asyncio.timeout()` instead of `asyncio.wait_for()` for all new code.** `asyncio.timeout()`
is composable, correct in cancellation edge cases, and can wrap arbitrary blocks. Reserve
`wait_for` only when targeting Python 3.10 or earlier.

**Handle `ExceptionGroup` with `except*` per exception type.** Map each exception type to a
specific recovery strategy. Log unexpected types and re-raise so they surface in your error
tracker. Never silently swallow an `ExceptionGroup` with `except Exception`.

**Use `asyncio.Semaphore` inside tasks, not outside the TaskGroup.** Placing the semaphore inside
each task's coroutine (as `async with sem`) is the correct pattern. Placing it outside the
TaskGroup startup loop does not limit concurrency — it only serializes task creation.

**Test cancellation explicitly.** Use anyio's built-in pytest plugin (`@pytest.mark.anyio`, no
extra package to install) or `asyncio.wait_for(coro, timeout=0)` to
confirm your coroutines handle `CancelledError` cleanly: run cleanup, do not suppress the error,
release acquired resources. A task that does `except BaseException: pass` is broken; it swallows
cancellation and prevents the TaskGroup from exiting.

**Prefer `tg.start()` for background services in anyio.** When starting a background worker that
must be ready before the outer scope continues, use `await tg.start(my_worker)` with
`task_status.started()` in the worker. This avoids fragile `asyncio.Event` + `create_task`
synchronization patterns.

---

## 14. Case Study

### Parallel Enrichment Pipeline in FastAPI

**Scenario.** A B2B SaaS API receives a `POST /enrich-company` request with a company domain.
It must in parallel: (1) fetch firmographic data from Clearbit (~300 ms), (2) check the company's
tech stack from BuiltWith (~500 ms), (3) query an internal graph DB for connections (~150 ms). The
SLA is p99 < 800 ms. Prior implementation used sequential `await` calls, giving p99 of ~1100 ms.

**Stated plainly.** The whole scenario is one comparison: `sum` versus `max`. Sequential `await`
makes the three enrichment calls add up; a `TaskGroup` makes them overlap so only the slowest one is
visible. Nothing gets faster — the ordering of the waits changes.

| Symbol | What it is |
|--------|------------|
| `L_clearbit`, `L_builtwith`, `L_graph` | Per-provider latencies: 300, 500, 150 ms |
| `sum(L_i)` | Sequential wall time — every `await` waits for the previous one to return |
| `max(L_i)` | Concurrent wall time — all three started before the first suspension |
| `sum - max` | Milliseconds the restructure removes. Pure waiting, no work |
| `sum / max` | The speedup factor. Bounded by how uniform the latencies are |

**Walk one example.** Push the three stated provider latencies through both shapes:

```
  provider                latency
  ----------------------- --------
  Clearbit                 300 ms
  BuiltWith                500 ms   <- the straggler
  internal graph DB        150 ms

  sequential   300 + 500 + 150      =  950 ms of pure waiting
  concurrent   max(300, 500, 150)   =  500 ms
  removed      950 - 500            =  450 ms
  speedup      950 / 500            =  1.9x

  measured p99: 1,100 ms -> 540 ms   (560 ms cut, 50.9% reduction)
```

The measured `540 ms` sits just above the arithmetic floor of `500 ms`; the extra ~40 ms is
serialization, framework overhead, and p99 tail on the straggler. And note the ceiling: BuiltWith's
500 ms is irreducible. Making Clearbit twice as fast changes nothing at all, because `max` does not
care about the non-dominant terms. The only remaining lever on this endpoint is BuiltWith itself.

**Problem.** The engineering team replaced sequential calls with `asyncio.gather` — latency dropped
to ~550 ms. However, production revealed two issues: when the Clearbit API returned HTTP 429, the
exception was silently swallowed by `gather(return_exceptions=True)`, and the response was returned
with `clearbit: None` (missing data), which downstream consumers treated as "no data found" rather
than a transient error. Additionally, when a request timed out at the Nginx layer (800 ms), the
three sub-requests continued running for their full duration, holding open three HTTP connections
for up to 500 ms after the client had disconnected.

**Solution with TaskGroup + asyncio.timeout().**

```python
import asyncio
import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

class EnrichmentResult(BaseModel):
    domain: str
    firmographics: dict | None
    tech_stack: list[str] | None
    connections: list[dict] | None

async def fetch_clearbit(client: httpx.AsyncClient, domain: str) -> dict:
    resp = await client.get(
        f"https://company.clearbit.com/v2/companies/find?domain={domain}",
        headers={"Authorization": "Bearer CLEARBIT_KEY"},
    )
    resp.raise_for_status()  # httpx.HTTPStatusError on 4xx/5xx
    return resp.json()

async def fetch_builtwith(client: httpx.AsyncClient, domain: str) -> list[str]:
    resp = await client.get(f"https://api.builtwith.com/v21/api.json?KEY=...&LOOKUP={domain}")
    resp.raise_for_status()
    return [t["tag"] for t in resp.json().get("Results", [])]

async def fetch_graph_connections(domain: str) -> list[dict]:
    return await graph_db.query("MATCH (c:Company {domain: $d})-[:CONNECTED]->(p) RETURN p", d=domain)

@app.post("/enrich-company")
async def enrich_company(domain: str) -> EnrichmentResult:
    firmographics: dict | None = None
    tech_stack: list[str] | None = None
    connections: list[dict] | None = None

    async with httpx.AsyncClient(timeout=httpx.Timeout(6.0)) as client:
        # Total SLA: 700 ms (leaves 100 ms for serialization + overhead)
        #
        # NOTE the two nested try statements. A single try may carry either except*
        # clauses or plain except clauses, never both -- "cannot have both 'except'
        # and 'except*' on the same 'try'" is a SyntaxError, not a runtime error, so
        # flattening these two handlers would stop the module from importing at all.
        try:
            try:
                async with asyncio.timeout(0.7):
                    async with asyncio.TaskGroup() as tg:
                        firm_task = tg.create_task(fetch_clearbit(client, domain))
                        tech_task = tg.create_task(fetch_builtwith(client, domain))
                        conn_task = tg.create_task(fetch_graph_connections(domain))
                firmographics = firm_task.result()
                tech_stack = tech_task.result()
                connections = conn_task.result()

            except* httpx.HTTPStatusError as eg:
                for e in eg.exceptions:
                    if e.response.status_code == 429:
                        raise HTTPException(
                            status_code=503, detail="Rate limited by upstream provider"
                        )
                    if e.response.status_code >= 500:
                        raise HTTPException(status_code=502, detail="Upstream provider error")
                raise

        except TimeoutError:
            # Overall deadline exceeded. Every task is done by now (TaskGroup.__aexit__
            # has already awaited them), so .exception() is safe -- but a cancelled task
            # would raise CancelledError from .result(), hence the two guards.
            for task, name in (
                (firm_task, "firmographics"),
                (tech_task, "tech_stack"),
                (conn_task, "connections"),
            ):
                if task.cancelled() or task.exception() is not None:
                    continue
                if name == "firmographics":
                    firmographics = task.result()
                elif name == "tech_stack":
                    tech_stack = task.result()
                else:
                    connections = task.result()

    return EnrichmentResult(
        domain=domain,
        firmographics=firmographics,
        tech_stack=tech_stack,
        connections=connections,
    )
```

**What it means.** The inline comment `# Total SLA: 700 ms (leaves 100 ms for serialization +
overhead)` is a budget subtraction, not a round number someone liked. The deadline handed to
`asyncio.timeout()` is the SLA *minus* everything the SLA must also pay for — so the timeout value
is derived, and it must be re-derived whenever the SLA or the overhead estimate moves.

| Symbol | What it is |
|--------|------------|
| `SLA` | The externally promised p99 ceiling — 800 ms |
| `O` | Non-network overhead inside the budget: Pydantic serialization, framework, response write |
| `D = SLA - O` | The deadline passed to `asyncio.timeout()`. 700 ms here |
| `max(L_i)` | Fastest the fan-out can possibly finish — 500 ms |
| `D - max(L_i)` | Slack: how much a provider may degrade before the deadline starts firing |

**Walk one example.** Lay the budget out end to end, then find the breaking point:

```
  SLA promise                                       800 ms
  minus overhead reserve (O)                      - 100 ms
  ----------------------------------------------- --------
  deadline D given to asyncio.timeout(0.7)          700 ms

  fastest possible fan-out  max(300, 500, 150)      500 ms
  slack before timeouts begin   700 - 500           200 ms

  breaking point
    BuiltWith degrades 500 -> 700 ms   deadline exactly met, zero margin
    BuiltWith degrades 500 -> 701 ms   TimeoutError; TaskGroup cancels all three
    Clearbit degrades  300 -> 700 ms   also fires -- ANY task can blow the budget
```

**Why the slack number is worth writing down.** `200 ms` is the endpoint's real tolerance for
downstream degradation, and it is 40% of the current fan-out time — a provider can get 1.4x slower
before customers see errors. That single figure tells you how urgent a "BuiltWith p99 is creeping
up" alert is. Note also that the deadline is shared, not per-task: it wraps the whole `TaskGroup`,
so the three tasks compete against one 700 ms budget rather than getting 700 ms each. The per-task
alternative discussed in Section 12 changes this: when each task also catches its own `TimeoutError`,
one slow provider fails alone instead of cancelling its siblings.

**Results after migration.**
(Illustrative composite, not a published incident report — the arithmetic is what transfers.)
- p99 latency: 540 ms (down from 1,100 ms sequential; comparable to `gather` but with correct error semantics).
- Silent data-loss incidents driven to zero: with `gather(return_exceptions=True)` a swallowed 429
  is indistinguishable from "no data", so the failure rate was whatever the upstream's 429 rate
  happened to be; with `except*` it is a 503 the caller can see.
- Connections held after the client has gone: at most until the 700 ms deadline. `asyncio.timeout`
  triggers `CancelledError`, TaskGroup cancels all three sub-requests, `httpx.AsyncClient` closes the underlying connections
  in its `__aexit__`.
- Error budget: explicit `except* HTTPStatusError` maps upstream 429s to 503 (retriable), which
  the API gateway retries automatically — client sees a successful eventual response instead of a
  silent `None`.

**Key lesson.** `TaskGroup` + `asyncio.timeout()` is not faster than `gather` for the happy path.
The win is correctness: exceptions surface deterministically, cancellation propagates reliably, and
the code structure reflects the ownership model — the request handler owns the enrichment tasks,
and the enrichment tasks do not outlive the request.
