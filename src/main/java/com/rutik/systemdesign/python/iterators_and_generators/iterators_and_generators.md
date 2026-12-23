# Iterators & Generators

---

## 1. Concept Overview

Python's iterator protocol provides a unified interface for sequential data access. Any object implementing `__iter__` and `__next__` is an iterator. Generator functions (using `yield`) and generator expressions produce generator objects — lightweight iterators that suspend execution between values and keep their local state in a frame of their own.

Key primitives covered in this module:

- **Iterator protocol**: `__iter__` / `__next__` / `StopIteration`
- **Generator functions**: `yield`, `return`, state suspension
- **`yield from`** (PEP 380, Python 3.3): sub-iterator delegation
- **Generator expressions**: lazy, memory-efficient comprehension syntax
- **Bidirectional generators**: `send()`, `throw()`, `close()`
- **`itertools`**: composable, lazy combinators from the standard library
- **PEP 479** (Python 3.7+): `StopIteration` inside generators becomes `RuntimeError`
- **Generator-based coroutines**: historical path leading to `async`/`await`

---

## 2. Intuition

> A generator is a bookmark in a recipe book: you can stop mid-way, put the book down, and pick up exactly where you left off — without re-reading everything before.

**Mental model**: Think of a generator as a paused function. Each `yield` is a pause point. The caller pulls the next value with `next()`, and the function resumes from exactly where it stopped — local variables, loop counters, and all intermediate state are preserved on the generator's internal frame.

**Why it matters**: Loading a 10 GB file into memory to process it would require 10 GB of RAM. A generator processes one chunk at a time — memory stays constant at O(1) regardless of data size. The same applies to infinite sequences, streaming APIs, and lazy pipelines.

**Key insight**: Python's `for` loop, list comprehensions, `map()`, `filter()`, and `zip()` all speak the iterator protocol. Writing objects or functions that implement this protocol gives you free integration with every Python built-in — no special adapter code required.

---

## 3. Core Principles

**The iterator protocol (two methods, one rule)**

An *iterable* has `__iter__()` returning an *iterator*. An *iterator* has both `__iter__()` (returning `self`) and `__next__()` (returning the next value or raising `StopIteration`). Iterators are always iterables; not all iterables are iterators.

**Lazy evaluation by default**

Generators produce values on demand. Nothing is computed until the caller calls `next()`. This decouples production from consumption and enables infinite streams.

**Single-pass consumption**

A generator object is exhausted after one full traversal. Unlike a list, you cannot rewind. This is a deliberate design choice: generators do not buffer.

**State encapsulation**

A generator function's local variables, argument bindings, and position in the bytecode are stored in the generator's internal frame object. The frame is suspended on `yield` and resumed on `next()`.

**Composability**

Generators chain naturally. The output of one generator is the input of the next. Combined with `itertools`, you can express complex data transformations as a declarative pipeline with no intermediate collections.

---

## 4. Types / Architectures / Strategies

### 4.1 Custom Iterator Class

Implements `__iter__` and `__next__` explicitly. Useful when you need mutable state that cannot be expressed as a simple generator, or when you need to expose public methods alongside iteration.

```python
class CountUp:
    def __init__(self, start: int, stop: int) -> None:
        self._current = start
        self._stop = stop

    def __iter__(self) -> "CountUp":
        return self

    def __next__(self) -> int:
        if self._current >= self._stop:
            raise StopIteration
        value = self._current
        self._current += 1
        return value
```

### 4.2 Generator Function

A function containing at least one `yield` statement. Calling it returns a generator object immediately — no code runs until `next()` is called.

```python
def count_up(start: int, stop: int):
    current = start
    while current < stop:
        yield current
        current += 1
```

### 4.3 Generator Expression

Inline lazy sequence. Syntax mirrors list comprehensions but uses parentheses. Evaluated lazily, never materialised.

```python
squares = (x ** 2 for x in range(1_000_000))
```

### 4.4 `yield from` — Sub-iterator Delegation (Python 3.3+)

Delegates iteration to an inner iterable, transparently forwarding `send()`, `throw()`, and `close()`. The return value of the delegated generator is captured as the value of the `yield from` expression.

```python
def flatten(nested):
    for item in nested:
        if isinstance(item, list):
            yield from flatten(item)
        else:
            yield item
```

### 4.5 Bidirectional Generator (Coroutine-style)

`send(value)` resumes the generator AND delivers a value to the `yield` expression inside it. Pre-`async/await`, this was the primary coroutine mechanism (PEP 342).

```python
def accumulator():
    total = 0
    while True:
        value = yield total
        if value is None:
            break
        total += value
```

### 4.6 Lazy Pipeline

A chain of generators where each stage consumes the previous one. Data flows through the pipeline one item at a time. Total memory usage is proportional to one item, not the full dataset.

```python
# read → parse → filter → aggregate — all lazy
pipeline = aggregate(filter_valid(parse_rows(read_lines("data.csv"))))
```

---

## 5. Architecture Diagrams

### The Iterator Protocol

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Protocol["iter() / next() calls"]
        direction LR
        Caller(["Caller"]) -->|"iter(obj)"| IterDunder["obj.__iter__()"]
        IterDunder --> IteratorObj(["iterator"])
        Caller -->|"next(it)"| NextDunder["it.__next__()"]
        NextDunder --> HasMore{"more values?"}
        HasMore -->|"yes"| NextValue(["next value"])
        HasMore -->|"no"| StopIter["StopIteration"]
    end

    subgraph Desugar["for x in obj — desugared"]
        direction LR
        ForLoop(["for x in obj"]) --> Init["it = iter(obj)"]
        Init --> TryNext{"try: x = next(it)"}
        TryNext -->|"value"| Body["run loop body"] --> TryNext
        TryNext -->|"StopIteration"| Break(["break"])
    end

    class Caller,IteratorObj,NextValue,ForLoop,Break io
    class IterDunder,NextDunder,HasMore,TryNext mathOp
    class StopIter io
    class Init,Body train
```
*`for x in obj` is pure sugar over these two dunder calls — `iter()` fetches the iterator once, then `next()` is polled in a loop until it raises `StopIteration`, which the loop silently converts into `break`.*

### Generator Function Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Created
    Created --> Running: next() / for loop
    Running --> Suspended: yield value<br/>suspends, sends value to caller
    Suspended --> Running: next() called again<br/>resumes exactly after yield
    Running --> Exhausted: return / falls off end
    Exhausted --> [*]: raises StopIteration(return_value)

    note right of Created
        generator_function() call returns a
        generator object — no code runs yet
    end note
    note right of Running
        Generator Frame holds local vars
        and bytecode position while paused
    end note
```
*Calling a generator function does not run any code — it only allocates the frame. Every `next()` resumes execution exactly at the last `yield`, with local variables intact, until `return` (or falling off the end) raises `StopIteration`.*

### Lazy Pipeline Flow

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    FileDisk(["File on Disk"]) --> ReadLines["read_lines()<br/>yields one line"]
    ReadLines --> ParseRows["parse_rows()<br/>yields one parsed dict"]
    ParseRows --> FilterValid["filter_valid()<br/>yields only valid rows"]
    FilterValid --> Aggregate["aggregate()<br/>yields running totals"]
    Aggregate --> Result(["final result"])

    class FileDisk,Result io
    class ReadLines,ParseRows,FilterValid,Aggregate train
```
*Memory footprint at any instant: O(1) — only one row is in flight through the whole pipeline, regardless of file size.*

### `yield from` Delegation

```mermaid
sequenceDiagram
    participant Outer as outer_gen
    participant Inner as inner_gen

    Outer->>Inner: yield from inner_gen
    Note over Outer,Inner: delegation begins — transparent passthrough
    Outer->>Inner: send(x) forwarded
    Inner-->>Outer: yielded value
    Outer->>Inner: throw(exc) forwarded
    Outer->>Inner: close() forwarded
    Inner-->>Outer: StopIteration(ret_val)
    Note over Outer: ret_val becomes the value<br/>of the yield from expression
```
*Unlike a manual `for item in sub: yield item` loop, `yield from` transparently forwards `send()`, `throw()`, and `close()` into the sub-generator and captures its `StopIteration.value` as the expression's own result.*

---

## 6. How It Works — Detailed Mechanics

### 6.1 Iterator Protocol Deep Dive

`iter(obj)` calls `type(obj).__iter__(obj)`. `next(it)` calls `type(it).__next__(it)`. When `__next__` has no more values, it must raise `StopIteration`. The `for` statement desugars exactly to this protocol — there is no magic beyond these two dunder methods.

```python
from typing import Iterator


class Range10:
    """Reimplements range(10) to show the protocol explicitly."""

    def __init__(self) -> None:
        self._i = 0

    def __iter__(self) -> "Range10":
        # Must return an iterator. For self-iterators, return self.
        return self

    def __next__(self) -> int:
        if self._i >= 10:
            raise StopIteration
        value = self._i
        self._i += 1
        return value


# Desugared for loop:
obj = Range10()
it: Iterator[int] = iter(obj)    # calls obj.__iter__()
while True:
    try:
        x = next(it)              # calls it.__next__()
    except StopIteration:
        break
    print(x)                      # 0 1 2 ... 9
```

Separating *iterable* from *iterator* allows multiple independent traversals:

```python
class MultipassRange:
    def __init__(self, n: int) -> None:
        self._n = n

    def __iter__(self) -> Iterator[int]:
        # Returns a FRESH iterator each time — not self.
        return iter(range(self._n))


r = MultipassRange(5)
print(list(r))   # [0, 1, 2, 3, 4]
print(list(r))   # [0, 1, 2, 3, 4]  — works again
```

### 6.2 Generator Functions — State Suspension

A function containing `yield` compiles to a generator function. Calling it creates a generator object with its own stack frame. No code executes until `next()` is called.

```python
from collections.abc import Generator


def stateful_counter(start: int) -> Generator[int, None, str]:
    """
    Yields[int], receives sends of type None, return value is str.
    The type hint triple: Generator[YieldType, SendType, ReturnType]
    """
    count = start
    while count < start + 3:
        count += 1
        yield count
    return "done"   # the fourth next() raises StopIteration("done")


gen = stateful_counter(0)
print(next(gen))    # 1   — count becomes 1, yields, suspends
print(next(gen))    # 2   — resumes, count becomes 2, yields
print(next(gen))    # 3

# Proving local state is preserved:
# 'count' lives in gen.gi_frame.f_locals, not on the Python call stack.
import inspect
frame = gen.gi_frame
print(frame.f_locals["count"])   # 3
```

<!-- clip generator-pauses-and-keeps-its-place -->

`return` inside a generator raises `StopIteration` with the return value:

```python
def limited(n: int):
    for i in range(n):
        yield i
    return "finished"


g = limited(2)
print(next(g))   # 0
print(next(g))   # 1
try:
    next(g)
except StopIteration as exc:
    print(exc.value)   # "finished"
```

### 6.3 `yield from` — Full Delegation (Python 3.3+)

`yield from expr` is equivalent to the following **only for simple iteration**:

```python
for item in expr:
    yield item
```

But `yield from` additionally:
- Captures the `StopIteration.value` of the sub-generator as its own expression value
- Forwards `send()` calls into the sub-generator
- Forwards `throw()` calls into the sub-generator
- Calls `close()` on the sub-generator when the outer generator is closed

```python
def inner() -> Generator[int, int, str]:
    received = yield 1
    print(f"inner received: {received}")
    yield 2
    return "inner_done"


def outer() -> Generator[int, int, None]:
    result = yield from inner()   # result = "inner_done"
    print(f"outer got return value: {result}")
    yield 3


g = outer()
print(next(g))      # 1   — inner yields 1
print(g.send(42))   # inner received: 42  →  prints; then inner yields 2  →  2
print(next(g))      # outer got return value: inner_done  →  outer yields 3  →  3
```

This is the foundation for `asyncio`. `await coro` is internally `yield from coro`.

### 6.4 Generator Expressions — Memory Comparison

```python
import sys

# Materialised list: all 10 million integers allocated at once
lst = list(range(10_000_000))
print(sys.getsizeof(lst))   # 80,000,056 bytes — 56-byte header + 8 bytes per slot.
                            # list(range(...)) is pre-sized exactly via __length_hint__;
                            # [x for x in range(10_000_000)] over-allocates to 89,095,160.

# Generator expression: only the generator object exists
gen = (x for x in range(10_000_000))
print(sys.getsizeof(gen))   # 216 bytes on 3.15 (200 on 3.14): the generator object itself

# The values are computed on demand:
print(next(gen))   # 0
print(next(gen))   # 1
# Memory stays at 216 bytes throughout iteration.
```

**What this actually says.** "A list pays for every element the moment it is built; a generator pays
only for a bookmark." The list's cost is a straight line in `n`, the generator's is a flat line that
never rises — that flatness is the entire reason a pipeline can outlive the dataset it processes.

| Symbol | What it is |
|---|---|
| `n` | How many elements the sequence will eventually produce |
| `8 x n` | The list's pointer array — one 8-byte `PyObject*` slot per element on 64-bit CPython |
| `28 bytes` | Size of one CPython `int` object (`sys.getsizeof(0)`) — what each pointer points at |
| `sys.getsizeof(lst)` | Measures the pointer array plus the list header only, never the pointed-to objects |
| `sys.getsizeof(gen)` | The generator struct: code pointer, frame pointer, flags. Has no `n` term in it |

**Walk one example.** Push 10,000,000 integers through both shapes and watch which term grows:

```
                             list                          generator expression
  pointer array       8 B x 10,000,000 =  80,000,056 B      none
  int objects        28 B x  9,998,975 = 279,971,300 B      1 live at a time =        28 B
    (3.15 keeps -5..1024 as immortal singletons: 0..1024, 1,025 values, are free)
  ------------------------------------------------------------------------------------------
  true resident                          359,971,356 B                          about 244 B

  n =         10   ->  list      80 B +        0 B      generator   constant
  n =  1,000,000   ->  list   8,000,000 B + 28,000,000 B  generator constant
  n = 10,000,000   ->  list  80,000,000 B + 280,000,000 B generator constant
                             ^ both terms linear in n     ^ no n term at all
```

Two things fall out of that table. First, `sys.getsizeof()` on a list is an **undercount**: it reports
the 80 MB pointer array and stays silent about the 280 MB of `int` objects hanging off it, so the
honest figure for the list is 360 MB, roughly 4.5x the number the call prints. (The printed value
also depends on how the list was built — `list(range(...))` is pre-sized exactly at 80,000,056
bytes, while a comprehension over-allocates as it grows and lands near 89 MB. The slope matters,
the last digit does not.) Second, the generator's size has no `n` in it anywhere, which is why the
same 216 bytes covers `n = 10` and `n = 10,000,000` alike.

Generator expressions support conditions and multiple `for` clauses:

```python
# Lazy: only even squares of odd numbers in range
result = (
    x ** 2
    for x in range(100)
    if x % 2 != 0
    if x ** 2 % 3 == 0
)
```

### 6.5 Lazy Pipeline — O(1) Memory Regardless of File Size

```python
import json
from collections.abc import Generator, Iterator
from typing import Any


def read_lines(path: str) -> Generator[str, None, None]:
    """Yields one raw line at a time. File handle held open during iteration."""
    with open(path, encoding="utf-8") as fh:
        yield from fh   # fh is itself a line iterator


def parse_json(lines: Iterator[str]) -> Generator[dict[str, Any], None, None]:
    """Parses each line as JSON, skipping malformed lines."""
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        try:
            yield json.loads(stripped)
        except json.JSONDecodeError:
            pass


def filter_valid(
    records: Iterator[dict[str, Any]],
    required_keys: frozenset[str],
) -> Generator[dict[str, Any], None, None]:
    """Yields only records containing all required keys."""
    for record in records:
        if required_keys.issubset(record):
            yield record


def pipeline(path: str) -> Iterator[dict[str, Any]]:
    lines = read_lines(path)
    records = parse_json(lines)
    valid = filter_valid(records, frozenset({"id", "amount", "ts"}))
    return valid


# Usage — only one record lives in memory at any point:
for record in pipeline("transactions.jsonl"):
    process(record)
```

**The idea behind it.** "Peak memory is set by how many *stages* the pipeline has, not by how many
*records* flow through it." Adding a fourth or a fortieth stage costs one more in-flight item;
adding ten million more records costs nothing at all. That is the whole trade a lazy chain makes.

| Symbol | What it is |
|---|---|
| `n` | Number of records in the source — 80 million in the case study below |
| `k` | Number of generator stages chained together (`read -> parse -> filter -> ...`) |
| `s` | Size of one item in flight — roughly 200 B for a raw line, 800 B for a parsed row dict |
| `k x s` | Peak memory of the lazy chain. `n` does not appear, which is what "O(1)" means here |
| `n x s` | Peak memory the moment any one stage is wrapped in `list(...)` — the lazy chain collapses |

**Walk one example.** Hold `s = 800` bytes and vary each knob independently:

```
  vary the STAGE COUNT k (n fixed at 80,000,000 records)
    k =  3 stages ->  3 x 800 =      2,400 B
    k = 10 stages -> 10 x 800 =      8,000 B
    k = 40 stages -> 40 x 800 =     32,000 B      still under 32 KB

  vary the RECORD COUNT n (k fixed at 3 stages)
    n =         10 ->  3 x 800 =      2,400 B
    n =  1,000,000 ->  3 x 800 =      2,400 B
    n = 80,000,000 ->  3 x 800 =      2,400 B     n never enters the sum

  now materialise ONE stage with list(...) -- n re-enters, multiplied by s
    80,000,000 x 800 B = 64,000,000,000 B = 64 GB     OOM on any machine
```

The middle block is the payoff and the bottom block is the failure mode: `list()` anywhere inside a
chain converts a `k x s` cost into an `n x s` cost, a jump of about 27 million-fold here
(`80,000,000 / 3`).
This is why the "BROKEN pattern" in Section 14 is broken — nothing about the stage functions
changed, only where the data was allowed to pile up.

### 6.6 `itertools` — Key Functions with Real Examples

```python
import itertools
from collections.abc import Iterator
from typing import Any
import requests


def fetch_pages(base_url: str, params: dict[str, Any]) -> Iterator[list[dict]]:
    """Infinite generator yielding successive pages from a paginated API."""
    page = 1
    while True:
        response = requests.get(base_url, params={**params, "page": page}, timeout=10)
        response.raise_for_status()
        data = response.json()
        if not data:
            return
        yield data
        page += 1


def fetch_all_items(base_url: str, max_pages: int = 10) -> Iterator[dict]:
    """Lazily stream individual items, capped at max_pages pages."""
    pages = fetch_pages(base_url, params={"per_page": 100})
    capped = itertools.islice(pages, max_pages)   # stop after max_pages pages
    for page in capped:
        yield from page                            # flatten page list into items


# chain — concatenate multiple iterables without materialising
combined = itertools.chain([1, 2], [3, 4], [5])  # 1 2 3 4 5

# takewhile / dropwhile
evens_only = list(itertools.takewhile(lambda x: x % 2 == 0, [2, 4, 6, 7, 8]))
# [2, 4, 6]  — stops at first odd

# groupby — consecutive groups (sort first!)
data = sorted([{"k": "a"}, {"k": "a"}, {"k": "b"}], key=lambda d: d["k"])
for key, group in itertools.groupby(data, key=lambda d: d["k"]):
    print(key, list(group))

# product — cartesian product (useful for parameter sweeps)
params = list(itertools.product([0.01, 0.001], [32, 64], ["relu", "gelu"]))
# 2 * 2 * 2 = 8 combinations, lazily

# accumulate — running totals
running_sum = list(itertools.accumulate([1, 2, 3, 4, 5]))  # [1, 3, 6, 10, 15]

# starmap — map with argument unpacking
results = list(itertools.starmap(pow, [(2, 3), (3, 2), (10, 2)]))  # [8, 9, 100]

# pairwise — overlapping consecutive pairs [3.10]
readings = [100, 105, 103, 110]
deltas = list(itertools.pairwise(readings))
# [(100, 105), (105, 103), (103, 110)]  — one shorter than the input, each (a, b)
# adjacent. Replaces the old zip(seq, seq[1:]) trick for consecutive-element work
# such as sensor deltas, timestamp gaps, or detecting a decrease between readings.
```

**Chunking a stream into fixed-size batches.** The pre-3.12 recipe pulls `n` items at a
time from a shared iterator with `islice`, stopping when a pull comes back empty — this is
the version worth understanding because it shows *how* lazy chunking works, and it is still
the right fallback below 3.12:

```python
def chunked_islice(iterable, n):
    """Yield successive n-sized batches from iterable (pre-3.12 fallback)."""
    it = iter(iterable)
    while batch := list(itertools.islice(it, n)):   # islice returns a lazy islice
        yield batch                                  # object, so list() makes it a
                                                       # reusable, sized batch
```

`itertools.batched(iterable, n)` [3.12] is the primary tool for this now — same idea,
built in, and faster:

```python
for batch in itertools.batched(range(10), 3):
    print(batch)
# (0, 1, 2)
# (3, 4, 5)
# (6, 7, 8)
# (9,)              <- final batch is SHORT (1 item, not 3) unless strict=True

for batch in itertools.batched(range(10), 3, strict=True):   # [3.13]
    print(batch)
# ValueError: batched(): incomplete batch
```

Two precise differences from the hand-rolled recipe: `batched` yields **tuples** (the
`chunked_islice` recipe above yields `list`s, and a bare `islice` call yields a lazy
`islice` object), and `batched`'s final batch is **short** rather than padded unless you
pass `strict=True` [3.13], which raises `ValueError` on a ragged final batch instead of
silently returning it.

### 6.7 `send()`, `throw()`, and `close()`

```python
from collections.abc import Generator


def running_average() -> Generator[float, float | None, None]:
    """
    Bidirectional generator acting as a stateful accumulator.
    send(value) adds to the running total; yields the current average.
    """
    total = 0.0
    count = 0
    while True:
        value = yield total / count if count else 0.0
        if value is None:
            return
        total += value
        count += 1


gen = running_average()
next(gen)          # Prime the generator (advance to first yield). Returns 0.0.
gen.send(10.0)     # total=10, count=1, yields 10.0
gen.send(20.0)     # total=30, count=2, yields 15.0
gen.send(30.0)     # total=60, count=3, yields 20.0
```

<!-- clip sent-value-lands-at-the-paused-yield -->

`throw()` and `close()` use the same paused `yield`, but they put an exception there:

```python
def resilient_processor() -> Generator[str, str, None]:
    """Demonstrates throw() — inject an exception into a suspended generator."""
    while True:
        try:
            item = yield "ready"
            yield f"processed: {item}"
        except ValueError as exc:
            yield f"error: {exc}"


gen2 = resilient_processor()
next(gen2)                           # "ready"
gen2.send("hello")                   # "processed: hello"
next(gen2)                           # "ready"
gen2.throw(ValueError("bad input"))  # "error: bad input"


def cleanup_demo() -> Generator[int, None, None]:
    """close() injects GeneratorExit; try/finally guarantees cleanup."""
    try:
        for i in range(100):
            yield i
    finally:
        print("cleanup: releasing resources")   # always runs on close()


gen3 = cleanup_demo()
next(gen3)   # 0
next(gen3)   # 1
gen3.close() # prints "cleanup: releasing resources"; GeneratorExit propagated
```

### 6.8 PEP 479 — `StopIteration` Propagation Rule (Python 3.7+)

Before Python 3.7, a bare `raise StopIteration` inside a generator bubbled up and silently terminated the `for` loop consuming that generator. This caused subtle bugs when a helper function called inside the generator raised `StopIteration` unexpectedly.

PEP 479 (enforced unconditionally from Python 3.7) converts any `StopIteration` escaping a generator body into `RuntimeError`. You must use `return` to signal exhaustion.

```python
# BROKEN — pre-3.7 style, raises RuntimeError in 3.7+
def broken_gen():
    for item in [1, 2, 3]:
        yield item
    raise StopIteration   # RuntimeError: generator raised StopIteration

# FIX — use return; StopIteration is raised automatically
def fixed_gen():
    for item in [1, 2, 3]:
        yield item
    return              # generator completes cleanly
```

---

## 7. Real-World Examples

### 7.1 FastAPI Streaming Response

```python
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
import asyncio

app = FastAPI()


async def event_stream(n: int):
    """Async generator for server-sent events."""
    for i in range(n):
        yield f"data: tick {i}\n\n"
        await asyncio.sleep(0.5)


@app.get("/stream")
async def stream_endpoint():
    return StreamingResponse(event_stream(20), media_type="text/event-stream")
```

### 7.2 Database Cursor — Chunked Reads

```python
from collections.abc import Generator
from typing import Any

import psycopg


def stream_query(
    conn: psycopg.Connection,
    query: str,
    chunk_size: int = 1000,
) -> Generator[list[tuple[Any, ...]], None, None]:
    """Yields rows in chunks without loading the full result set into memory."""
    # A named cursor is a PostgreSQL server-side cursor: rows stay on the server
    # and are pulled in batches, so the client never holds the full result set.
    with conn.cursor(name="server_side_cursor") as cur:
        cur.itersize = chunk_size
        cur.execute(query)
        while rows := cur.fetchmany(chunk_size):
            yield rows


# 10 million rows; the client holds one chunk at a time
for chunk in stream_query(conn, "SELECT * FROM events"):
    for row in chunk:
        process(row)
```

Without the `name=` argument the cursor is client-side and `execute()` buffers the entire result
set locally before `fetchmany` returns anything — the generator would still be lazy while the
memory was already gone.

### 7.3 Infinite Sequence with `itertools.islice`

```python
import itertools
from collections.abc import Generator


def fibonacci() -> Generator[int, None, None]:
    a, b = 0, 1
    while True:
        yield a
        a, b = b, a + b


# Take first 20 Fibonacci numbers without list comprehension
first_20 = list(itertools.islice(fibonacci(), 20))
# [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181]
```

### 7.4 Configuration File Walker

```python
import os
from pathlib import Path
from collections.abc import Generator


def walk_configs(root: Path, suffix: str = ".yaml") -> Generator[Path, None, None]:
    """Lazily yields all config files under root, any depth."""
    for dirpath, _, filenames in os.walk(root):
        for fname in filenames:
            if fname.endswith(suffix):
                yield Path(dirpath) / fname


# Memory: only one Path object live at a time, regardless of directory depth
for config in walk_configs(Path("/etc/app")):
    load_config(config)
```

---

## 8. Tradeoffs

| Aspect | Custom Iterator Class | Generator Function | Generator Expression |
|---|---|---|---|
| Lines of code | High (boilerplate) | Low | Lowest |
| Readability | Explicit, verbose | Natural | Concise for simple transforms |
| Public API | Can expose extra methods | Only iteration | Only iteration |
| State complexity | Explicit attributes | Implicit (frame locals) | None (expression only) |
| `send()` / `throw()` | Via custom methods | Supported natively | Present, but no code can use the sent value |
| Reusability | Reusable if `__iter__` returns fresh iterator | Single-pass | Single-pass |
| Debugging | Full frame inspection | `gi_frame` available | Hard to inspect |
| Performance | Slight overhead (method calls) | Faster than class | Fastest |

| Feature | Generator | `itertools` | List |
|---|---|---|---|
| Memory | O(1) | O(1) | O(n) |
| Random access | No | No | Yes |
| Multiple passes | No | No | Yes |
| Composability | High | Very high | Low |
| Parallelism | Requires wrapping | Requires wrapping | Direct |

---

## 9. When to Use / When NOT to Use

The detailed bullets below answer "should I use a generator at all?" The decision tree first picks *which* construct — list, `tee()`, a generator, or `itertools` — by walking the same questions in the order a reviewer would actually ask them:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Entry(["Choosing an<br/>iteration construct"]) --> Q1
    Q1{"Need random<br/>access by index?"} -->|"yes"| UseList(["list"])
    Q1 -->|"no"| Q2{"Multiple passes<br/>over the data?"}
    Q2 -->|"yes"| UseListTee(["list, or<br/>itertools.tee()"])
    Q2 -->|"no"| Q3{"Larger than RAM,<br/>infinite, or a<br/>lazy pipeline?"}
    Q3 -->|"no"| UseEither(["either — lazy eval<br/>adds little benefit"])
    Q3 -->|"yes"| Q4{"Need send/throw<br/>or try-finally<br/>cleanup?"}
    Q4 -->|"yes"| UseGenFunc(["generator function"])
    Q4 -->|"no"| Q5{"Simple one-line<br/>transform?"}
    Q5 -->|"yes"| UseGenExpr(["generator expression"])
    Q5 -->|"no"| UseItertools(["compose with itertools"])

    class Entry,UseEither io
    class Q1,Q2,Q3,Q4,Q5 mathOp
    class UseList,UseListTee frozen
    class UseGenFunc,UseGenExpr train
    class UseItertools base
```
*Each leaf maps directly to a row in the Tradeoffs table above: "random access" and "multiple passes" push you to a fully materialised (`frozen`) list, while everything memory- or state-sensitive lands on the generator (`train`) side.*

### Use generators when:

- Processing files or streams larger than available RAM
- Building lazy pipelines where not all values may be consumed
- Producing infinite or very long sequences (Fibonacci, timestamps, polling loops)
- Implementing the iterator protocol for a custom class without boilerplate
- Writing generator-based state machines or protocol handlers
- Yielding items from a recursive traversal (trees, graphs, directory walks)

### Do NOT use generators when:

- You need random access by index (`lst[42]`) — convert to list first
- You need multiple passes over the same data — use a list or `itertools.tee()`
- The sequence is small enough that lazy evaluation adds no benefit
- You need to know the length before iterating — `len()` raises `TypeError` on generators
- The caller needs to inspect or filter the full sequence before acting — materialise it
- Parallel processing with `concurrent.futures` — `Executor.map` accepts a generator, but it
  submits every item up front by default, so the whole sequence is drained into pending futures
  before the first result arrives and the laziness you wanted is gone. Pass `buffersize=` [3.14] to
  limit how many submitted items may wait, or submit one `itertools.islice` window at a time

---

## 10. Common Pitfalls

### Pitfall 1 — Consuming a Generator Twice

```python
# BROKEN: generator is exhausted after first pass
def evens(n: int):
    for i in range(n):
        if i % 2 == 0:
            yield i


gen = evens(10)
first_pass = list(gen)    # [0, 2, 4, 6, 8]
second_pass = list(gen)   # []  — silent empty result, not an error
print(second_pass)        # []  — expected [0, 2, 4, 6, 8], got nothing
```

```python
# FIX option A: convert to list if you need multiple passes
gen = evens(10)
data = list(gen)          # materialise once
first_pass = data
second_pass = data        # reuse the list

# FIX option B: use itertools.tee for independent lazy iterators
import itertools
gen = evens(10)
copy1, copy2 = itertools.tee(gen, 2)
# Warning: tee buffers diverged elements in memory — not free
list(copy1)   # [0, 2, 4, 6, 8]
list(copy2)   # [0, 2, 4, 6, 8]
```

### Pitfall 2 — `raise StopIteration` Inside a Generator (PEP 479)

```python
# BROKEN: pre-3.7 pattern, raises RuntimeError in Python 3.7+
def read_until_sentinel(items, sentinel):
    for item in items:
        if item == sentinel:
            raise StopIteration   # RuntimeError: generator raised StopIteration
        yield item


list(read_until_sentinel([1, 2, -1, 3], -1))
# RuntimeError: generator raised StopIteration
```

```python
# FIX: use return to terminate the generator
def read_until_sentinel(items, sentinel):
    for item in items:
        if item == sentinel:
            return           # StopIteration raised automatically, cleanly
        yield item


list(read_until_sentinel([1, 2, -1, 3], -1))   # [1, 2]
```

### Pitfall 3 — `yield from list` vs `yield from generator` and `.send()` Propagation

```python
# SUBTLE: yield from on a list iterates fine, but the moment anyone sends a
# non-None value into the outer generator it raises — a plain iterator has no
# .send(), and yield from does not paper over that.

def outer_broken():
    result = yield from [10, 20, 30]
    # result is always None: a list iterator's StopIteration carries no value
    print(f"result from list: {result}")   # always None


g = outer_broken()
print(next(g))      # 10        — plain iteration is fine
print(g.send(99))   # AttributeError: 'list_iterator' object has no attribute 'send'


def inner_gen():
    v = yield 10
    print(f"inner received: {v}")
    v = yield 20
    print(f"inner received: {v}")
    yield 30


def outer_fixed():
    # yield from a generator — .send() IS forwarded into inner_gen
    result = yield from inner_gen()
    print(f"result: {result}")


g2 = outer_fixed()
print(next(g2))      # 10
print(g2.send(99))   # inner received: 99  →  20
print(g2.send(88))   # inner received: 88  →  30
```

The rule to carry away: `yield from` forwards `send`/`throw`/`close` **only if the delegate
actually implements them**. `yield from` an ordinary iterable and you get iteration and nothing
else — `send(None)` (equivalently `next()`) still works, because `yield from` special-cases it into
a plain `__next__`, but any non-`None` send blows up with `AttributeError` at the delegation point,
not at the call site you wrote. If a stage might ever be sent a value, delegate to a generator.

### Pitfall 4 — Late Binding in Generator Expressions

```python
# BROKEN: the variable 'i' is captured by reference, not by value
funcs = [lambda: i for i in range(3)]
print([f() for f in funcs])   # [2, 2, 2] — i is 2 at call time

# Same issue when the lambdas come out of a generator expression and run after it ends
funcs = list((lambda: i) for i in range(3))
print([f() for f in funcs])   # [2, 2, 2]

# Not affected: each lambda runs at once, while i still has its value
print([(lambda: i)() for i in range(3)])   # [0, 1, 2]
```

```python
# FIX: use a default argument to capture the current value
funcs = [lambda i=i: i for i in range(3)]
print([f() for f in funcs])   # [0, 1, 2]
```

### Pitfall 5 — Forgetting to Prime a Generator Before `send()`

```python
# BROKEN: send() before first next() raises TypeError
def echo():
    while True:
        value = yield
        print(f"echo: {value}")


gen = echo()
gen.send("hello")   # TypeError: can't send non-None value to a just-started generator
```

```python
# FIX: call next(gen) or gen.send(None) first to advance to first yield
gen = echo()
next(gen)           # prime: advance to first yield
gen.send("hello")   # echo: hello
```

### Pitfall 6 - Sharing One Generator Across Threads

A thread pool drains one generator of work items. Under load a worker dies with
`ValueError: generator already executing`: a generator frame can run in one thread at a time, and
a second `next()` that arrives while the first is still inside the frame is rejected, not queued.
On a free-threaded build the risk widens: the Python docs state that sharing any iterator across
threads is not thread-safe and threads "may see duplicate or missing elements".

```python
import threading

def jobs():
    for i in range(1_000_000):
        yield i

# BROKEN: four threads call next() on the same generator
source = jobs()
workers = [threading.Thread(target=lambda: [handle(j) for j in source]) for _ in range(4)]
```

```python
# FIX [3.15]: serialize next() with a lock; each item goes to exactly one thread
source = threading.serialize_iterator(jobs())

# Or wrap the generator function once, so every iterator it returns is serialized
@threading.synchronized_iterator
def jobs():
    for i in range(1_000_000):
        yield i

# When every thread must see every item, use concurrent_tee in place of itertools.tee
left, right = threading.concurrent_tee(jobs(), n=2)
```

On 3.14 and earlier, wrap `next()` in a `threading.Lock` yourself, or feed a `queue.Queue` from
one producer thread. `itertools.tee()` is not a fix: its copies are not safe to consume from
different threads.

---

## 11. Technologies & Tools

| Tool / Library | Purpose | When to Reach For It |
|---|---|---|
| `itertools` (stdlib) | Composable lazy combinators: `chain`, `islice`, `groupby`, `product`, `tee`, etc. | Default choice for any iterator manipulation |
| `more-itertools` (PyPI) | 170+ additional recipes: `chunked`, `windowed`, `partition`, `spy`, `peekable` | When `itertools` lacks the combinator you need |
| `toolz` / `cytoolz` | Functional programming utilities, lazy by default; `cytoolz` is C-accelerated | Functional pipelines in data processing code |
| `boltons` | `iterutils` module — `chunked_iter`, `windowed_iter`, `unique_iter` | Utility-heavy projects already using boltons |
| `aioitertools` | `asyncio`-compatible versions of `itertools` for async generators | Async pipelines, streaming APIs |
| `anyio` | Async iteration utilities with backend-agnostic support | Libraries that need to run on asyncio and trio |

### Python Version Notes

| Feature | Introduced | Notes |
|---|---|---|
| `yield` | Python 2.2 | Basic generator functions |
| Generator expressions | Python 2.4 | `(x for x in ...)` syntax |
| `send()` / `throw()` / `close()` | Python 2.5 (PEP 342) | Bidirectional generators |
| `yield from` | Python 3.3 (PEP 380) | Sub-iterator delegation, coroutine foundation |
| PEP 479 (`StopIteration` → `RuntimeError`) | 3.5 opt-in, **3.7 enforced** | Breaking change for pre-3.7 code |
| Async generators (`async def` + `yield`) | Python 3.6 (PEP 525) | `async for` iteration |
| `__aiter__` / `__anext__` | Python 3.5 | Async iterator protocol |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between an iterable and an iterator?**
**Short:** An iterable's __iter__ returns an iterator, while an iterator itself implements both __iter__ and __next__.

An iterable implements `__iter__()` and returns an iterator. An iterator implements both `__iter__()` (returning `self`) and `__next__()` (returning the next item or raising `StopIteration`). A list is iterable but not itself an iterator; calling `iter(lst)` produces a `list_iterator` which is an iterator. You can call `iter()` on a list multiple times to get independent traversals; you cannot on an iterator.

**Q2: What happens when you call a generator function?**
**Short:** Calling a generator function runs no code immediately; it just returns a generator object that starts executing on the first next().

No code inside the function runs. Calling a generator function returns a generator object immediately. Execution begins only when `next()` is called on the generator object. The function body runs until it hits a `yield`, at which point the yielded value is returned to the caller and the function suspends, preserving all local variables and execution position in its internal frame.

**Q3: What does `yield from` do that a simple `for x in sub: yield x` loop does not?**
**Short:** yield from transparently forwards send(), throw(), and close() into the sub-generator, which a manual for loop discards.

`yield from` transparently delegates `send()`, `throw()`, and `close()` into the sub-generator, and captures its `StopIteration.value` as the expression result. A manual `for` loop discards sent values (the sub-generator's `yield` expressions always receive `None`) and does not propagate `throw()` or `close()` into the sub-generator. This transparent delegation is how `await` is implemented — `await coro` desugars to `yield from coro`.

**Q4: Explain PEP 479. What problem does it solve?**
**Short:** PEP 479 turns a StopIteration that escapes a generator body into a RuntimeError, so it can no longer silently end an outer loop.

PEP 479, enforced from Python 3.7, converts any `StopIteration` exception that escapes a generator body into `RuntimeError`. Before this, if a helper called inside a generator raised `StopIteration` unexpectedly (for example, calling `next()` on an exhausted iterator), it would silently terminate the `for` loop consuming the generator — a very hard-to-debug bug. The fix is to never `raise StopIteration` inside a generator; use `return` instead, which raises `StopIteration` safely through the generator machinery.

**Q5: How does `.send(value)` work? What is required before the first `send()`?**
**Short:** send(value) delivers value to the currently suspended yield, so the first call must be next(gen) or gen.send(None) to prime it.

`send(value)` resumes the generator and delivers `value` as the result of the currently-suspended `yield` expression inside the generator. Before the first `send()`, the generator has not yet reached any `yield`, so there is no suspended expression to deliver a value to. Therefore, the first call must be `next(gen)` or `gen.send(None)` to advance to the first `yield`. Sending a non-None value before priming raises `TypeError: can't send non-None value to a just-started generator`.

**Q6: Why does a list of 10 million integers cost hundreds of megabytes while a generator expression over the same range costs about 200 bytes?**
**Short:** A ten-million-element generator expression costs a flat 200 bytes or so because it stores a bookmark, not the materialized values.

A list evaluates everything eagerly and stores it, while a generator stores only a bookmark. The list is an 80,000,056-byte pointer array — 8 bytes per slot — plus the 10 million `int` objects those pointers reach, 28 bytes each, so the honest total is about 360 MB rather than the 80 MB `sys.getsizeof` reports (it is not recursive). A generator expression is one generator object of 216 bytes on 3.15: a code pointer, a frame, and flags. Its size has no `n` term at all, so the same 216 bytes covers 10 elements and 10 million alike.

**Q7: When would you use `itertools.tee()` and what is the hidden cost?**
**Short:** itertools.tee() creates independent iterators from one iterable, but buffers unread elements if the copies fall out of lock-step.

`tee(it, n)` creates `n` independent iterators from a single iterable. Use it when you need to make multiple passes through a one-pass iterator (generator) without materialising it. The hidden cost: internally, `tee` buffers any elements that one copy has consumed but the other has not yet seen. If one copy races far ahead of the other, the buffer can grow to O(n) in memory — potentially as large as a materialised list. If both copies are consumed in lock-step, the buffer stays small.

**Q8: What is the generator-based coroutine pattern and how does it relate to `async/await`?**
**Short:** Generator-based coroutines predate async/await, and await expr is essentially syntactic sugar for yield from expr.

Before `async/await` (Python 3.5), coroutines were written as generator functions using `yield` and `yield from`. A generator would `yield` a future out to the event loop, and the loop would resume it with `send()` when the future was done. `await expr` in Python 3.5+ is syntactic sugar for `yield from expr` with additional restrictions (only awaitable objects allowed). Async generators (Python 3.6+) combine `async def` with `yield` and are iterated using `async for`.

**Q9: How do you handle cleanup (releasing resources) in a generator?**
**Short:** Cleanup in a generator belongs in a try/finally block, since gen.close() injects GeneratorExit at the suspended yield.

Use a `try`/`finally` block inside the generator. When `gen.close()` is called, Python injects a `GeneratorExit` exception at the suspended `yield`. The `finally` block runs whether the generator is closed early or exhausted normally. This guarantees file handles, database connections, and locks are released even if the caller stops iterating before the generator is exhausted.

**Q10: What are the limitations of generator expressions compared to generator functions?**
**Short:** A generator expression has nowhere to store a sent value, and it allows no multi-line logic or try/finally cleanup.

A generator expression makes a normal generator object with `send()`, `throw()`, and `close()`, but you write no `yield` in it, so a sent value is lost and an injected exception cannot be caught inside. It does not support multi-line logic, cannot have `try`/`finally` for cleanup, and is harder to debug (no function name, limited tracebacks). Use a generator function when you need bidirectional communication, cleanup guarantees, complex state, or readable multi-step logic.

**Q11: Can a generator be used with `len()`? How do you count elements efficiently?**
**Short:** len() fails on a generator because it is lazy, so counting elements without materializing means using sum(1 for _ in gen).

No — `len()` raises `TypeError: object of type 'generator' has no len()`, because a generator is lazy and cannot know its length without running to completion. To count without materialising, use `sum(1 for _ in gen)`, which consumes the generator in O(1) memory but leaves it exhausted. If you need both the length and the elements, materialise once: `items = list(gen); n = len(items)`. Note that a custom class can supply `__length_hint__` to give consumers like `list()` a sizing hint without promising an exact `len()`.

**Q12: What is `itertools.groupby` and what is the most common mistake when using it?**
**Short:** itertools.groupby only groups consecutive equal-key elements, so it silently produces wrong groups on unsorted input.

`groupby(iterable, key)` yields consecutive groups — `(key_value, group_iterator)` pairs for runs of consecutive elements with the same key. The most common mistake is using it on unsorted data: `groupby` only groups consecutive equal-key elements, so `[A, B, A]` produces three groups (`A`, `B`, `A`), not two. Always sort by the key before calling `groupby`. The second common mistake is exhausting the group iterator before moving to the next key — each group iterator becomes invalid when `groupby` advances to the next key, so you must consume or materialise it immediately.

**Q13: Why do `[lambda: i for i in range(3)]` all return `2` when called, and how do you fix it?**
**Short:** Lambdas built in a loop share one cell and read its final value at call time, so [lambda: i for i in range(3)] all return 2.

Every lambda created in the loop captures the variable `i` by reference, not by its value at creation time, so all three closures share the same cell and see whatever `i` equals after the loop finishes — which is `2`. This is late binding: a closure looks up a free variable in its enclosing scope at call time, not at definition time, and by the time any of the three lambdas is actually invoked, the loop has already finished and `i` has settled on its final value. The fix is to force early binding by capturing the current value as a default argument: `[lambda i=i: i for i in range(3)]`, which creates a new parameter `i` per lambda that is bound at definition time. This trap applies equally to generator expressions and any closure built inside a loop, not just list comprehensions.

**Q14: How do you design a custom iterable class that supports multiple independent traversals?**
**Short:** A custom iterable supports multiple passes only if __iter__ returns a fresh iterator object on every call instead of self.

Make `__iter__` return a fresh iterator object on every call instead of returning `self`, so each `for` loop or `iter()` call gets its own independent position in the sequence. The module's `MultipassRange` example delegates to `iter(range(self._n))` inside `__iter__`, which constructs a brand-new `range_iterator` each time — calling `list(r)` twice on the same `MultipassRange` instance produces the full sequence both times. Contrast this with a class that implements `__next__` on itself and returns `self` from `__iter__` (like `Range10` in the same section): once exhausted, every subsequent `iter()` call returns the same spent iterator, and a second pass silently produces nothing. Use the "return a fresh iterator" pattern whenever callers need to iterate the same object more than once.

**Q15: What do the three type parameters in `Generator[YieldType, SendType, ReturnType]` represent?**
**Short:** In Generator[YieldType, SendType, ReturnType], the three parameters describe what a generator yields, receives, and returns.

They are, in order, what the generator gives out, what it takes in, and what it finishes with. `YieldType` is the type produced by each `yield` and received by the caller from `next()`. `SendType` is the type the caller passes back via `gen.send(value)`, which becomes the result of the `yield` expression inside the generator. `ReturnType` is the type carried by `StopIteration.value` when the generator finishes via `return`. A generator that only produces values and never receives sent data or returns a final value is more precisely annotated as `Iterator[YieldType]`, which is shorthand for `Generator[YieldType, None, None]`. Get all three parameters right and static type checkers can catch a caller sending the wrong type into `.send()` or ignoring a meaningful return value.

**Q16: In the memory-efficient CSV case study, why is `aggregate_by_merchant` the only stage whose memory grows with the data, and what does it scale with?**
**Short:** aggregate_by_merchant is the only stage whose memory grows with distinct merchant IDs, not with the number of rows processed.

Every stage before it — `read_lines`, `parse_rows`, `filter_valid` — is a generator that holds at most one line or one row dict in memory at a time, so their memory footprint is O(1) regardless of file size. `aggregate_by_merchant` must accumulate a running total per merchant in a `defaultdict`, so its memory is proportional to the number of *distinct* merchant IDs, not the 80 million rows processed — the case study assumes roughly 50,000 merchants at about 150 bytes each, for 7.5 MB total. This is why the same pipeline processes a 10 GB file in about 7.5 MB of peak memory — the streaming stages contribute under 2 KB between them: cardinality of the aggregation key, not row count, is what determines memory for any stage that must remember state across the stream. Design pipelines so only the final aggregation stage buffers, and keep every upstream stage a pure pass-through generator.

**Q: Why does sharing one generator between threads fail, and how do you fix it?**
**Short:** A generator frame runs in one thread at a time, so a concurrent next() raises ValueError; on 3.15 wrap it in threading.serialize_iterator, earlier use a lock or a queue.

A generator keeps one suspended frame. If thread B calls `next()` while thread A is still inside
that frame, CPython raises `ValueError: generator already executing` instead of waiting. On a
free-threaded build, plain iterators shared across threads can also skip or duplicate items. 3.15
adds `threading.serialize_iterator(it)`, which takes a lock around `__next__()` (and `send()`,
`throw()`, `close()`) so each item goes to exactly one caller, the `@threading.synchronized_iterator`
decorator for generator functions, and `threading.concurrent_tee(it, n)`, which gives each thread
its own iterator over every item. On 3.14 and earlier, guard `next()` with a `threading.Lock` or
have one producer push items into a `queue.Queue`.

**Q: How does `itertools.batched` [3.12] differ from a hand-rolled `islice`-based chunker?**
**Short:** batched yields tuples and its final batch is short unless strict=True [3.13] raises instead.

`itertools.batched(iterable, n)` is the built-in replacement for the classic recipe `it = iter(iterable); while batch := list(itertools.islice(it, n)): yield batch` — both pull `n` items at a time from a shared iterator and stop when a pull comes back empty, but they differ in two concrete ways. `batched` yields **tuples**, while the hand-rolled recipe above yields whatever container you wrap the `islice` call in (commonly a `list`), and a bare `islice(it, n)` call by itself yields a lazy `islice` object rather than either. And when the input does not divide evenly by `n`, both approaches produce a **short final batch** by default — `batched(range(10), 3)` ends with `(9,)`, one item instead of three — but `batched` alone can pass `strict=True` [3.13] to turn that short final batch into a `ValueError` instead of silently returning it, which matters when a ragged final batch would signal a bug (a batch size that must evenly divide a fixed-record file, for example).

**Q: What does `itertools.pairwise` [3.10] replace, and what does it return?**
**Short:** pairwise(iterable) replaces zip(seq, seq[1:]) and returns overlapping consecutive (a, b) tuples.

`itertools.pairwise(iterable)` returns successive overlapping pairs — `pairwise('ABCD')` yields `('A','B'), ('B','C'), ('C','D')` — and replaces the older `zip(seq, seq[1:])` idiom, which requires the sequence to already be a materialised, sliceable object (a `list` or `tuple`) since you cannot slice a lazy iterator. `pairwise` works directly on any iterable, including a one-pass generator, because it holds only the previous element in a local variable rather than slicing. It is the natural tool for consecutive-element work: computing deltas between sensor readings, detecting a decrease between adjacent timestamps, or diffing neighboring rows in a sorted stream. Note that the output is always one element shorter than the input, and it yields nothing at all for an input of length 0 or 1.

---

## 13. Best Practices

**Prefer generators over lists for large or unbounded sequences.** If you do not need random access, sorting, or multiple passes, a generator uses less memory and starts faster.

**Always use `return` (not `raise StopIteration`) inside generator functions.** PEP 479 converts `raise StopIteration` to `RuntimeError`. Use `return` unconditionally.

**Prime bidirectional generators before the first `send()`.** Call `next(gen)` or `gen.send(None)` first. Consider a decorator that auto-primes:

```python
import functools
from collections.abc import Generator
from typing import Any


def auto_prime(func) -> Any:
    @functools.wraps(func)
    def wrapper(*args, **kwargs) -> Generator:
        gen = func(*args, **kwargs)
        next(gen)
        return gen
    return wrapper
```

**Use `try`/`finally` for resource cleanup in generators.** This guarantees cleanup runs whether the generator is exhausted or closed early via `gen.close()`.

**Annotate generators with `Generator[YieldType, SendType, ReturnType]` or `Iterator[YieldType]`.** Use `Iterator` when there is no `send()` or return value. Use `Generator` when either is present.

**Use `itertools` before writing custom loops.** `chain`, `islice`, `takewhile`, `groupby`, `starmap`, and `accumulate` are C-implemented and faster than equivalent Python loops.

**Sort before `groupby`.** `itertools.groupby` groups consecutive elements; it does not aggregate globally. Always sort by the grouping key first.

**Materialise when you need multiple passes.** If you know you will iterate twice, convert to a list upfront rather than regenerating or using `tee()` with large divergence.

**Profile before optimising pipelines.** Generator pipelines have per-item overhead (frame resume, `__next__` call). For very tight loops over small data, a list comprehension can be faster. Use `cProfile` or `py-spy` to measure.

**Keep each generator stage single-purpose.** A pipeline of small, testable generators (`read → parse → validate → transform → aggregate`) is easier to test, debug, and modify than one large generator doing everything.

---

## 14. Case Study

### Building a Memory-Efficient CSV Processing Pipeline

**Scenario**: A fintech company needs to process daily transaction export files of ~10 GB each. The files contain 80 million rows in CSV format. A data engineering team's initial implementation crashes with an `MemoryError` in production.

**Memory baseline**:

```python
import pandas as pd

# BROKEN: loads entire file into memory at once
df = pd.read_csv("transactions.csv")   # MemoryError on a 10 GB file
# A CSV of mostly string columns expands several times over in a DataFrame:
# every value becomes a boxed Python object under the default object dtype,
# plus the index and the parser's own buffers.
totals = df.groupby("merchant_id")["amount"].sum()
```

The problem: `pd.read_csv()` is eager. All 80 million rows are parsed and stored before a single aggregation is computed, and the in-memory form is a multiple of the file size, not a fraction of it. No 16 GB machine holds that.

**Fix — generator pipeline with O(1) memory**:

```python
import csv
import gzip
from collections import defaultdict
from collections.abc import Generator, Iterator
from decimal import Decimal
from pathlib import Path
from typing import Any


# Stage 1: read raw lines
def read_lines(path: Path) -> Generator[str, None, None]:
    """
    Yields one decoded line at a time from a (optionally gzip-compressed) CSV.
    Memory: one line in memory at any instant.
    """
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, mode="rt", encoding="utf-8", newline="") as fh:
        yield from fh  # fh is a line iterator; delegation via yield from


# Stage 2: parse CSV lines into dicts
def parse_rows(
    lines: Iterator[str],
    expected_columns: int = 8,
) -> Generator[dict[str, Any], None, None]:
    """
    Parses each line as a CSV row. DictReader consumes the header itself.
    Memory: one dict per row.
    """
    reader = csv.DictReader(lines, restkey="__extra__", restval=None)
    for row in reader:
        # DictReader PADS short rows with restval, so len(row) stays at the header
        # width and a length check alone will not catch them. Test for the two real
        # malformations explicitly: an over-long row lands under restkey, and a
        # short row leaves a None where a value should be.
        if "__extra__" in row:
            continue
        if len(row) != expected_columns or any(v is None for v in row.values()):
            continue
        yield row


# Stage 3: validate and type-coerce rows
def filter_valid(
    rows: Iterator[dict[str, Any]],
) -> Generator[dict[str, Any], None, None]:
    """
    Validates required fields and coerces types.
    Skips rows with missing or non-numeric amounts.
    Memory: one dict per row.
    """
    required = {"transaction_id", "merchant_id", "amount", "currency", "timestamp"}
    for row in rows:
        if not required.issubset(row):
            continue
        try:
            row["amount"] = Decimal(row["amount"])
        except Exception:
            continue
        if row["currency"] not in {"USD", "EUR", "GBP"}:
            continue
        yield row


# Stage 4: aggregate — this stage must buffer, but only the aggregation result
def aggregate_by_merchant(
    valid_rows: Iterator[dict[str, Any]],
) -> dict[str, Decimal]:
    """
    Accumulates per-merchant totals.
    Memory: O(distinct merchant IDs) — typically thousands, not millions.
    This is the only stage that grows with cardinality, not row count.
    """
    totals: dict[str, Decimal] = defaultdict(Decimal)
    for row in valid_rows:
        totals[row["merchant_id"]] += row["amount"]
    return dict(totals)


def process_transaction_file(path: Path) -> dict[str, Decimal]:
    """
    Composes the pipeline. Data flows one row at a time through all stages.
    Peak memory: about 7.5 MB, essentially all of it the aggregation dict --
    the streaming stages together hold under 2 KB.
    """
    lines = read_lines(path)
    rows = parse_rows(lines)
    valid = filter_valid(rows)
    return aggregate_by_merchant(valid)


# Usage
result = process_transaction_file(Path("transactions_20240601.csv"))
print(f"Processed {len(result)} merchants")
```

**Memory trace at runtime**:

```
Stage                     Objects alive simultaneously
---------                 -----------------------------------------------
read_lines                1 file handle, 1 line string (~200 bytes)
parse_rows                1 csv.DictReader, 1 row dict (~800 bytes)
filter_valid              1 validated row dict (~800 bytes)
aggregate_by_merchant     accumulation dict: 50,000 merchants * ~150 bytes = 7.5 MB

Total peak: ~7.5 MB of pipeline data — fits in any Lambda, any pod, any laptop.
The streaming stages contribute under 2 KB of that; everything else is the dict.
Pandas approach: the whole 10 GB file, expanded, before the first group is summed.
```

**Read it like this.** "The aggregation dictionary is priced by how many *different* merchants exist,
not by how many transactions they made." Swapping row count for key cardinality is the single
substitution that turns a 10 GB problem into a 7.5 MB one.

| Symbol | What it is |
|---|---|
| `n` | Rows streamed through the pipeline — 80,000,000 in this file |
| `c` | Cardinality: the number of *distinct* `merchant_id` values, about 50,000 here |
| `~150 B` | Cost of one `defaultdict` entry — key string, `Decimal` value, hash-table slot |
| `c x 150` | Memory of `aggregate_by_merchant`. The only term in the whole pipeline that can grow |
| `n / c` | Rows per merchant — 1,600 here. Every one of them folds into an existing entry, free |

**Walk one example.** Hold the 80,000,000 rows fixed and move only the cardinality:

```
  c =        1 merchant   ->        1 x 150 B =         150 B
  c =    1,000 merchants  ->    1,000 x 150 B =     150,000 B   (0.15 MB)
  c =   50,000 merchants  ->   50,000 x 150 B =   7,500,000 B   (7.5 MB)  <- this file
  c = 5,000,000 merchants -> 5,000,000 x 150 B = 750,000,000 B  (750 MB)  <- would hurt

  rows per merchant at c = 50,000:  80,000,000 / 50,000 = 1,600
  those 1,600 rows cost 0 extra bytes -- each one does totals[key] += amount in place
```

The bottom line is the part worth saying out loud in an interview: **1,600 of every 1,600 rows are
free.** Only the row that introduces a *new* key allocates. So the danger signal for any streaming
aggregation is not "how big is the file" but "how unique is the group-by key" — swap
`merchant_id` for `transaction_id` and `c` becomes `n`, the dictionary becomes 12 GB, and the same
code OOMs on the same machine that ran it in 7.5 MB.

**BROKEN pattern — loading stage into a list (destroys lazy pipeline)**:

```python
# BROKEN: materialises all 80 million rows between stages
def process_broken(path: Path) -> dict[str, Decimal]:
    lines = read_lines(path)
    rows = list(parse_rows(lines))         # 80M dicts at ~800 B = 64 GB
    valid = list(filter_valid(iter(rows))) # second full copy of the survivors
    return aggregate_by_merchant(iter(valid))
```

```python
# FIX: never materialise intermediate stages; pass generators directly
def process_fixed(path: Path) -> dict[str, Decimal]:
    lines = read_lines(path)
    rows = parse_rows(lines)       # generator, not list
    valid = filter_valid(rows)     # generator, not list
    return aggregate_by_merchant(valid)
```

**Peak-memory comparison.** These are order-of-magnitude figures derived from the layout arithmetic
above, not a published benchmark — the point is the exponent, and you should measure your own file
before quoting any of them:

| Approach | Peak memory | Where it comes from | Outcome |
|---|---|---|---|
| `pd.read_csv()` (full load) | tens of GB | 80M rows x 8 boxed columns, all resident | OOM on a 16 GB box |
| `pd.read_csv(chunksize=100_000)` | hundreds of MB | one 100k-row frame plus parser buffers | Works; memory set by chunk size |
| Generator pipeline (this module) | 7.5 MB | the aggregation dict; stages hold under 2 KB | Memory set by key cardinality |
| Generator pipeline, 4 worker processes | ~4 x 7.5 MB | one dict per worker, merged at the end | Same shape, 4x the dicts |

```mermaid
xychart-beta
    title "Peak memory by approach, 80M-row 10 GB CSV"
    x-axis ["pd.read_csv (full load)", "pd.read_csv (chunk 100k)", "Generator pipeline", "Generator x 4 workers"]
    y-axis "Peak memory (MB)" 0 --> 40000
    bar [40000, 400, 7.5, 30]
```
*The full eager load fills the chart and still OOMs a 16 GB box; the two generator bars on the right are invisible at this scale. The structural point is that chunked pandas moves peak memory from `n` to `chunk_size` — still a row-count term — while the generator pipeline removes the row-count term entirely and leaves only key cardinality.*

**Adding `itertools` to cap processing for testing**:

```python
import itertools

def process_sample(path: Path, max_rows: int = 100_000) -> dict[str, Decimal]:
    """Process only the first max_rows rows — for fast CI tests."""
    lines = read_lines(path)
    rows = parse_rows(lines)
    valid = filter_valid(rows)
    capped = itertools.islice(valid, max_rows)   # stop after max_rows
    return aggregate_by_merchant(capped)
```

**Extending the pipeline to batch writes.** If this pipeline instead had to bulk-upsert
`valid` rows into a warehouse table rather than aggregate them in memory, the same
`islice`-pulling-from-a-shared-iterator idea chunks the stream into fixed-size batches. The
pre-3.12 hand-rolled version:

```python
def chunked(rows, n):
    it = iter(rows)
    while batch := list(itertools.islice(it, n)):
        yield batch

for batch in chunked(valid, 5_000):
    bulk_upsert(batch)          # one round trip per 5,000 rows, not per row
```

`itertools.batched(valid, 5_000)` [3.12] replaces `chunked()` directly — same chunking
behavior, built in, yielding tuples instead of lists, and with the final short batch
raising instead of silently shipping if `strict=True` [3.13] is passed.

**Key lessons from this case study**:

1. Generator pipelines compose with zero boilerplate — each stage is an independent, testable function.
2. `yield from fh` on a file handle is idiomatic Python for lazy line reading.
3. Only the aggregation stage (`defaultdict`) grows with data cardinality — and that growth is bounded by distinct keys (merchants), not row count.
4. Adding `itertools.islice` to any pipeline gives you a free sampling/testing mode without changing any stage's logic.
5. The `try`/`finally` pattern in `read_lines` (implicit via `with`) guarantees the file handle is released even if the caller stops iterating early — for example, if `filter_valid` raises an exception on row 42.
