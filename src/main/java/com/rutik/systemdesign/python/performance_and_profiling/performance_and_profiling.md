# Performance & Profiling

---

## 1. Concept Overview

Performance profiling in Python is the practice of measuring where a program spends its time and memory, then applying targeted optimizations to the identified hot paths. The toolchain spans multiple granularities: process-level sampling (`py-spy`), function-level call counting (`cProfile`), line-by-line timing (`line_profiler`), memory allocation tracking (`memory_profiler`, `tracemalloc`), and bytecode inspection (`dis`).

CPython 3.11 introduced the specializing adaptive interpreter — a significant architectural change that makes the interpreter observe frequently-executed bytecode paths and rewrite them to faster, type-specific variants at runtime. This alone delivered ~25% throughput improvement over Python 3.10 on the pyperformance benchmark suite, with hot numeric loops seeing 2-3x speedups. CPython 3.13 introduced an experimental JIT compiler under PEP 744, and CPython 3.14 shipped binary releases of it. The JIT turns a hot path into micro-operations, runs a few small optimization passes over them, and then uses copy-and-patch: it stitches together small pre-compiled machine-code templates, one per micro-operation, and patches in the operands. It runs no full compiler backend, so it compiles fast and wins modestly (there is no official speedup percentage for the 3.14 JIT, and it was often observed to be slower than the plain interpreter depending on the build's C compiler). CPython 3.14 separately introduced an experimental tail-calling interpreter (`--with-tail-call-interp`, requires Clang 19+), with an official geomean of 3-5% over an equivalent build without the flag.

Beyond the interpreter itself, Python code performance depends heavily on data structure choice, algorithmic complexity, loop structure, attribute access patterns, and whether the hot path can be offloaded to compiled code via NumPy vectorization, Cython, mypyc, cffi, or C extensions.

---

## 2. Intuition

> A racing team does not redesign the entire car after every practice lap — they study the telemetry, find the one corner costing 0.4 seconds, and fix only that. Profiling is your telemetry.

**Mental model**: Every Python program has a performance distribution — a small fraction of lines, typically 10-20%, account for 80-90% of execution time. Profiling is the act of measuring that distribution precisely so optimization effort is never wasted on cold paths.

**Why it matters**: Intuition about where Python is slow is almost always wrong. Developers optimize string formatting while a quadratic list search burns 90% of the CPU. Profiling replaces guesswork with measurement.

**Key insight**: Python bytecode is interpreted by CPython one instruction at a time. Each attribute lookup, function call, and global variable access carries overhead invisible in the source code. `dis` makes this overhead visible; the specializing adaptive interpreter in 3.11+ reduces it automatically for hot paths — but only for code patterns it can predict.

---

## 3. Core Principles

**Measure before optimizing.** Profile first; identify the bottleneck; optimize only the hot path. Premature optimization adds complexity without measurable benefit.

**Use the right tool for the granularity you need.** `cProfile` answers "which function?"; `line_profiler` answers "which line within the function?"; `py-spy` answers "what is the production process doing right now?".

**Prefer algorithmic improvements over micro-optimizations.** Changing O(n^2) to O(n log n) is always worth more than aliasing an attribute lookup.

**Understand the CPython object model cost.** Every Python object is a heap-allocated `PyObject` with a reference count and a `__dict__` or type slot lookup. Operations that look O(1) in source can be expensive in bytecode.

**Benchmark with statistical rigor.** A single `time.time()` measurement is noise. `timeit.repeat(number=10_000, repeat=7)` gives a distribution; take the minimum as the stable signal (eliminates OS scheduling jitter).

**Profile in an environment close to production.** CPU frequency scaling, garbage collector activity, and import-time work all affect measurements on a developer laptop vs a production server.

---

## 4. Types / Architectures / Strategies

### 4.1 Deterministic Profiling (cProfile, line_profiler)

Hooks into every function call and return. `cProfile` (since 3.12) and `line_profiler` (since 5.0, on 3.12 and later) do this through `sys.monitoring`. Records exact call counts and cumulative time. Overhead: 1.5-3x slowdown — not suitable for production traffic. Best used in staging with realistic workloads.

### 4.2 Statistical (Sampling) Profiling (py-spy)

Samples the call stack at a fixed interval (100 Hz by default). Overhead: <1%. Safe to attach to a running production process without code modification or restart. Trade-off: does not record exact call counts; low-frequency code paths may be missed.

### 4.3 Memory Profiling (memory_profiler, tracemalloc)

`memory_profiler` decorates functions and reports RSS delta per line. `tracemalloc` (stdlib [3.4+]) records allocation traces with file and line information, enabling peak allocation and leak detection. `tracemalloc.take_snapshot()` / `.compare_to()` pattern finds allocation growth between checkpoints.

### 4.4 Bytecode Inspection (dis)

`dis.dis(func)` disassembles a function to its bytecode. Useful for understanding the real cost of a Python expression before running it. Key opcodes: `LOAD_FAST` (local, 1 array lookup), `LOAD_GLOBAL` (lookup in the module `__dict__`, then in `__builtins__`), `LOAD_ATTR` (type slot + instance dict), `CALL` (argument marshaling + frame push/pop), `BINARY_OP`.

### 4.5 Compilation-Based Acceleration

- **Cython**: Annotate Python with C types; compile to `.so` / `.pyd`. Works best for CPU-bound numeric loops.
- **mypyc**: Compiles mypy-annotated pure Python to C extensions without Cython syntax. Used by the mypy team internally — achieved 4x speedup on mypy itself.
- **NumPy vectorization**: Replace Python loops over numeric arrays with NumPy ufuncs operating on contiguous memory. SIMD-accelerated by NumPy's C layer.
- **cffi / ctypes**: Call into existing C libraries without writing a C extension.

### 4.6 Micro-benchmarking (timeit)

`timeit` runs a code snippet in a tight loop and reports total elapsed time. Eliminates interpreter startup from measurement. Always disable GC during timing (`timeit` does this by default). Use `repeat()` for variance estimation.

---

## 5. Architecture Diagrams

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Src(["Python Source Code"]) --> Comp("CPython Compiler<br/>compile()")
    Comp --> CodeObj("Code Object<br/>bytecode + constants")
    CodeObj --> Loop("CPython Interpreter Loop<br/>ceval.c")
    Loop --> Spec("Specializing Adaptive<br/>Interpreter (3.11)<br/>2 warmup runs")
    Spec --> Exec(["Execution<br/>frames + value stack"])
    Exec --> CProf("cProfile hook<br/>sys.monitoring, call/return")
    Exec --> LineProf("line_profiler hook<br/>sys.monitoring, per line")
    Exec -.-> PySpy("py-spy<br/>external process sampling")
    Exec --> TraceMalloc("tracemalloc hook<br/>allocation per malloc")

    class Src io
    class Comp,Loop,Spec mathOp
    class CodeObj base
    class Exec train
    class CProf,LineProf,TraceMalloc req
    class PySpy frozen
```

*Source-to-execution pipeline: the specializing adaptive interpreter (3.11) rewrites hot bytecode after 2 executions (8 in 3.11), then four independent hooks attach at the execution stage with very different costs — three instrument the interpreter directly, while py-spy alone samples the process from outside.*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Run(["cProfile.run()"]) --> Stats("pstats.Stats")
    Stats --> Sort("sort_stats<br/>by cumtime")
    Sort --> Print("print_stats(20)")
    Print --> Snake(["snakeviz<br/>browser flamegraph"])
    Print --> Gprof(["gprof2dot<br/>call graph"])

    class Run io
    class Stats base
    class Sort,Print mathOp
    class Snake,Gprof io
```

*Profiling output pipeline: raw call/return counts collected by `cProfile.run()` flow into `pstats.Stats`, get sorted by cumulative time, and either print inline or feed a flamegraph/call-graph visualizer.*

**py-spy Output**

```
py-spy top --pid PID              # live top-like view
py-spy record -o profile.svg      # SVG flamegraph, no restart needed
```

```mermaid
stateDiagram-v2
    [*] --> Generic
    state "LOAD_ATTR (generic)" as Generic
    state "LOAD_ATTR_INSTANCE_VALUE<br/>(specialized, type-checked inline)" as Specialized
    Generic --> Specialized: 2 executions
    Specialized --> Generic: after about 50 misses, look again
```

*Instruction lifecycle for a single `LOAD_ATTR` site: it starts generic and specializes after 2 executions (8 in 3.11). An object of another type misses the check and runs the generic code once. After 52 such misses, CPython looks at the type again and picks a form for it, or the generic form. The same cycle applies to `CALL`, `BINARY_OP`, and `COMPARE_OP` (see the table in 6.3).*

<!-- clip instruction-rewrites-itself-for-the-type-it-sees -->

---

## 6. How It Works — Detailed Mechanics

### 6.1 cProfile — Function-Level Profiling

```python
import cProfile
import pstats
import io

# Method 1: command line
# python -m cProfile -s cumtime script.py

# Method 2: programmatic
def expensive_operation() -> None:
    total = 0
    for i in range(1_000_000):
        total += i * i

pr = cProfile.Profile()
pr.enable()
expensive_operation()
pr.disable()

stream = io.StringIO()
stats = pstats.Stats(pr, stream=stream)
stats.sort_stats("cumtime")       # sort by cumulative time
stats.print_stats(10)             # top 10 functions
print(stream.getvalue())
```

Key columns in cProfile output:

| Column    | Meaning                                          |
|-----------|--------------------------------------------------|
| `ncalls`  | Number of calls (recursion shown as `3/1`)       |
| `tottime` | Time spent in this function excluding callees    |
| `cumtime` | Time including all callees (what you sort by)    |
| `percall` | `tottime / ncalls` or `cumtime / ncalls`         |

**Reading the output**: The function with highest `tottime` (not `cumtime`) is the actual hot function — it is where cycles are burned, excluding wait time in callees.

### 6.2 dis — Bytecode Inspection

```python
import dis

def add_local(n: int) -> int:
    x = 0
    for i in range(n):
        x += 1
    return x

# Global version — slower
counter = 0
def add_global(n: int) -> None:
    global counter
    for i in range(n):
        counter += 1

dis.dis(add_local)
# Key output:
#   LOAD_FAST       'x'    <- 1 array index lookup
#   LOAD_SMALL_INT  1      (LOAD_CONST before 3.14)
#   BINARY_OP       +=
#   STORE_FAST      'x'
# Total: 4 ops for the increment, 2 of which are array operations.
# CPython can merge neighbours, such as STORE_FAST_LOAD_FAST

dis.dis(add_global)
# Key output:
#   LOAD_GLOBAL     'counter'  <- dict lookup in module __dict__
#   LOAD_SMALL_INT  1
#   BINARY_OP       +=
#   STORE_GLOBAL    'counter'  <- dict store in module __dict__
# Total: 4 ops too, but 2 of them are dict operations (slower)
```

`LOAD_FAST` is an array index into the frame's `fastlocals` — O(1) with no hashing. `LOAD_GLOBAL` looks in `globals()` first, and only when the name is not there in `builtins`. So a module global costs one lookup and a built-in such as `len` costs two. The specialized forms (3.11+) remember the place in the dict and skip the hashing.

Practical implication: hoist frequently-accessed globals into locals at the top of a hot function:

```python
def process_records(records: list[dict]) -> list[str]:
    # hoist built-ins used in tight loop
    _str = str
    _append = list.append
    results: list[str] = []
    for r in records:
        _append(results, _str(r["id"]))
    return results
```

### 6.3 CPython 3.11 Specializing Adaptive Interpreter [3.11]

CPython 3.11 changed the bytecode dispatch loop from a monomorphic interpreter to one that observes executed instructions and replaces them with faster, type-specific variants after 2 warm-up executions (8 in 3.11).

Examples of specializations:

| Generic opcode   | Specialized variant              | Speedup condition                     |
|------------------|----------------------------------|---------------------------------------|
| `LOAD_ATTR`      | `LOAD_ATTR_INSTANCE_VALUE`       | value inside the object, at the cached offset |
| `CALL`           | `CALL_PY_EXACT_ARGS`             | pure Python function, exact arg count |
| `BINARY_OP`      | `BINARY_OP_ADD_INT`              | both operands are `int`               |
| `COMPARE_OP`     | `COMPARE_OP_INT`                 | both operands are `int`               |

CPython does not publish a single cumulative pyperformance-vs-3.10 geomean covering every release since 3.11 — only the 3.11 figure below is an official "vs 3.10" number. Later interpreter changes are each benchmarked against their *own* stated baseline, and mixing them into one normalized index would misrepresent what was actually measured:

| Change | Measured result | Baseline it was measured against |
|---|---|---|
| 3.11 specializing adaptive interpreter | ~25% faster (range 10-60%; hot int loops 2-3x) | Python 3.10, official CPython pyperformance figure |
| 3.14 tail-call interpreter (`--with-tail-call-interp`) | ~3-5% geomean faster | a Clang-19 build of 3.14 *without* the flag — not vs 3.10 |
| 3.14 copy-and-patch JIT (PEP 744) | No official percentage published | often slower than the plain interpreter, depending on the build compiler |
| 3.15 JIT | ~7-8% geomean faster | the standard 3.15 interpreter with all optimizations, x86-64 Linux |
| 3.15 JIT | ~11-12% geomean faster | the 3.15 *tail-calling* interpreter with all optimizations, AArch64 macOS, not vs the standard interpreter |

Individual 3.15 JIT benchmarks range from roughly 15% slower to over 100% faster than a no-JIT build, depending on the workload (3.15 whatsnew, excluding the `unpack_sequence` microbenchmark).

Hot numeric loops comparing ints can be 2-3x faster in 3.11 vs 3.10 because `BINARY_OP_ADD_INT` inlines the C-level integer addition and skips the generic `PyObject_Add` dispatch.

### 6.4 Common Slow Patterns and Fixes (with timeit numbers)

**Pattern 1: String concatenation in a loop**

```python
import timeit

# SLOW: O(n^2) due to immutable string copying
def concat_plus(n: int) -> str:
    s = ""
    for i in range(n):
        s += str(i)
    return s

# FAST: single allocation + join
def concat_join(n: int) -> str:
    return "".join(str(i) for i in range(n))

# The worst case: the text is an attribute of an object
class Page:
    def __init__(self) -> None:
        self.body = ""

    def add(self, text: str) -> None:
        self.body += text       # copies the whole text on every call
```

Building a text from pieces of 10 characters took this long on CPython 3.15 (Apple silicon):

| Pieces | `self.body +=` | local `s +=` | `"".join(list)` |
|--------|----------------|--------------|-----------------|
| 1,000 | 0.08 ms | 0.02 ms | 0.01 ms |
| 10,000 | 7.6 ms | 0.26 ms | 0.13 ms |
| 100,000 | 679 ms | 2.6 ms | 1.2 ms |

<!-- clip each-append-copies-the-whole-prefix -->

**Read it like this.** "Strings are immutable, so `+=` cannot extend anything — it allocates a brand
new string and copies everything you already had into it. Do that `n` times and you have copied the
prefix `n` times." The quadratic is not in the loop count; it is in the bytes moved.

| Symbol | What it is |
|--------|------------|
| `n` | Number of fragments appended |
| `L` | Average fragment length in bytes |
| `s += frag` | Allocate `len(s) + len(frag)`, copy both in, discard the old `s` |
| `L * n(n+1)/2` | Total bytes copied by the `+=` loop — the triangular sum, `O(n^2)` |
| `L * n` | Total bytes copied by `"".join(...)` — one sizing pass, one buffer, `O(n)` |

With only 4 pieces, `+=` copies 1 + 2 + 3 + 4 = 10 pieces and `join` copies 4.

**Walk one example.** The row with `n = 1000` pieces of `L = 10` bytes, when every `+=` copies:

```
  iteration i copies the whole prefix built so far:

    i =    1  ->     10 bytes
    i =    2  ->     20 bytes
    i =    3  ->     30 bytes
    ...
    i = 1000  -> 10,000 bytes

  += total  = 10 x (1000 x 1001 / 2) = 10 x 500,500 = 5,005,000 bytes
  join total= 10 x 1000                             =    10,000 bytes

  ratio = 5,005,000 / 10,000 = 500.5x the bytes moved
```

The local `s +=` in the table does not grow like that, and the reason is worth knowing. CPython can
resize the string in place when the target is a local variable and no other reference to the string
exists. Then the old bytes often stay where they are. The attribute `self.body` never gets this, so
10 times more pieces cost about 90 times more time. A local variable loses it too as soon as a second
name or a list holds the same string. It is a detail of CPython, so use `join` and do not rely on it.

**Pattern 2: List append vs pre-allocation**

```python
# SLOW: repeated append with occasional realloc
def build_append(n: int) -> list[int]:
    result = []
    for i in range(n):
        result.append(i * i)
    return result

# FAST: pre-allocate, then index-assign
def build_preallocated(n: int) -> list[int]:
    result = [0] * n
    for i in range(n):
        result[i] = i * i
    return result

# n=100_000 on CPython 3.15: append ~2.0ms, preallocated ~1.9ms, about 5% faster
# append grows the list in steps, so most calls copy nothing
```

**Pattern 3: Attribute lookup in tight loop**

```python
import math

# SLOW: attribute resolved every iteration
def compute_slow(values: list[float]) -> list[float]:
    return [math.sqrt(v) for v in values]

# FAST: hoist attribute to local
def compute_fast(values: list[float]) -> list[float]:
    sqrt = math.sqrt            # local alias — LOAD_FAST not LOAD_ATTR
    return [sqrt(v) for v in values]

# 1M values on CPython 3.15: slow ~20ms, fast ~18ms, about 10% faster
```

**Pattern 4: attrgetter over lambda for sort key**

```python
from operator import attrgetter
from dataclasses import dataclass

@dataclass
class Record:
    name: str
    score: float

records = [Record(f"user_{i}", float(i % 100)) for i in range(10_000)]

# SLOW: lambda is a Python function call for each element
slow = sorted(records, key=lambda r: r.score)

# FAST: attrgetter is a C-level callable — no Python frame per call
fast = sorted(records, key=attrgetter("score"))

# 10_000 records on CPython 3.15: lambda ~0.28ms, attrgetter ~0.20ms, about 30% less
```

**Pattern 5: Generator vs list comprehension for single-pass consumption**

```python
# SLOW: builds full list in memory before sum
total_list = sum([x * x for x in range(1_000_000)])

# FAST: generator — computes lazily, no intermediate list allocated
total_gen = sum(x * x for x in range(1_000_000))

# Memory: list builds 8MB object; generator ~120 bytes overhead
# Speed: comparable, but memory footprint dramatically lower
```

### 6.5 py-spy — Production-Safe Sampling Profiler

`py-spy` is a sampling profiler written in Rust. It reads the target process's memory to reconstruct the Python call stack without injecting code into the interpreter.

```bash
# Install
pip install py-spy

# Live top view (like Unix top for Python functions)
py-spy top --pid 12345

# Record flamegraph — works on running production process
py-spy record -o profile.svg --pid 12345 --duration 30

# Profile a script from start (no existing process needed)
py-spy record -o profile.svg -- python -m uvicorn app.main:app

# Dump current stack traces (like kill -3 for Java)
py-spy dump --pid 12345
```

Key properties:
- Overhead: <1% CPU (samples at 100 Hz by default, configurable with `--rate`)
- Does not require code modification or process restart
- Handles native extensions — shows C frames if compiled with debug symbols
- Flamegraph SVG is self-contained and openable in any browser

**The idea behind it.** "A sampling profiler never measures time — it takes a photograph of the stack
100 times a second and reports what fraction of the photographs each function appeared in." That is
why its cost is independent of how many function calls your program makes, and also why its accuracy
depends entirely on how long you let it run.

<!-- clip stacks-become-a-flame-graph -->

| Symbol | What it is |
|--------|------------|
| `r` | Sample rate, `100 Hz` by default (`--rate`). One photograph every `10 ms` |
| `d` | Recording duration in seconds (`--duration`) |
| `n = r * d` | Total samples collected — the entire statistical budget |
| `f` | The true fraction of runtime spent in some frame |
| `n * f` | Samples that frame is expected to appear in |
| `1 / sqrt(n*f)` | Relative standard error on that frame's estimate. Fewer hits, noisier answer |

**Walk one example.** The `--duration 30` command shown above, at the default rate:

```
  n = 100 Hz x 30 s = 3000 samples      (each one covers 10 ms of runtime)

  frame's true share    expected hits    relative error    usable?
  ------------------    -------------    --------------    -------
       50%                  1500              2.6%         yes, solid
       10%                   300              5.8%         yes
        1%                    30             18.3%         shaky -- record longer
      0.1%                     3             57.7%         no -- statistically invisible
```

Two consequences follow directly. First, the fix for a noisy flamegraph is a longer `--duration`, not
a higher `--rate`: error falls as `1/sqrt(n)`, so quadrupling the recording halves the error either
way, but a longer run does it without raising overhead. Second, py-spy structurally cannot see the
long tail — a function that is genuinely 0.1% of runtime gets about 3 hits in 30 seconds and is
indistinguishable from noise. That blind spot is exactly what `cProfile` covers, and it is the real
reason the two tools coexist rather than one replacing the other.

### 6.6 Cython and mypyc

**Cython example** — numeric loop:

```python
# math_ops.pyx  (Cython source)
# cython: language_level=3
def sum_of_squares(int n) -> int:
    cdef int i
    cdef long long total = 0
    for i in range(n):
        total += i * i
    return total
```

```python
# setup.py
from setuptools import setup
from Cython.Build import cythonize

setup(
    ext_modules=cythonize("math_ops.pyx", compiler_directives={"boundscheck": False}),
)
# Build: python setup.py build_ext --inplace
# Result: math_ops.cpython-311-x86_64-linux-gnu.so
# Speedup vs pure Python: 10-50x for tight numeric loops
```

**mypyc** — no Cython syntax required, just mypy type annotations:

```bash
pip install mypy
mypyc my_module.py
# Produces: my_module.cpython-311-...so
# mypy team achieved 4x speedup on the mypy codebase itself
```

mypyc limitations: decorated functions, closures with free variables, and highly dynamic patterns are not fully supported. Best for pure-Python, well-typed utility modules.

### 6.7 timeit for Micro-Benchmarks

```python
import timeit
import gc

# Basic usage
result = timeit.timeit(
    stmt="[x**2 for x in range(100)]",
    number=100_000,
)
print(f"Total time: {result:.3f}s")

# With setup code (not included in timing)
result = timeit.timeit(
    stmt="data.sort()",
    setup="import random; data = list(range(1000)); random.shuffle(data)",
    number=10_000,
)

# Statistical approach — take the minimum of 7 runs
times = timeit.repeat(
    stmt="sum(range(10_000))",
    repeat=7,
    number=1_000,
)
print(f"Min: {min(times)*1000:.2f}ms  Stddev: {(max(times)-min(times))*1000:.2f}ms")

# Command line equivalent
# python -m timeit -n 1000000 -r 7 "1 + 1"
```

GC note: `timeit` disables garbage collection during timing by default (`gc.disable()`). For benchmarks that allocate heavily, consider explicitly enabling GC to measure realistic production behavior:

```python
timeit.timeit(stmt, setup="import gc; gc.enable()", number=10_000)
```

### 6.8 `sys.monitoring` [3.12] — the Modern Low-Overhead Hook

Before PEP 669, every instrumentation tool (coverage, debuggers, tracers) had to choose between `sys.settrace` (a single global trace function, invoked on nearly every line, opcode-interpreter overhead measured around 2000% for typical debugger use) and `sys.setprofile` (call/return only, 1.5-3x). `sys.monitoring`, added in Python 3.12, replaces both with an event-based API that lets a tool subscribe only to the specific events it needs — line, call, jump, exception, and others — and CPython dispatches them through the same specializing interpreter machinery rather than forcing a full de-optimization of every frame. Coverage tools and debuggers have moved to it because the overhead is around 5% instead of orders of magnitude:

```python
import sys

PYTHON_LINE = sys.monitoring.events.LINE
TOOL_ID = sys.monitoring.PROFILER_ID

def on_line(code, line_number):
    print(f"{code.co_filename}:{line_number}")

sys.monitoring.use_tool_id(TOOL_ID, "my-tracer")
sys.monitoring.register_callback(TOOL_ID, PYTHON_LINE, on_line)
sys.monitoring.set_events(TOOL_ID, PYTHON_LINE)

# ... run the code you want to observe ...

sys.monitoring.set_events(TOOL_ID, sys.monitoring.events.NO_EVENTS)
sys.monitoring.free_tool_id(TOOL_ID)
```

Reach for `sys.monitoring` directly when building a custom tracer, coverage tool, or debugger-style instrumentation; `cProfile` uses it since 3.12, and `line_profiler` since its version 5.0. `cProfile` still costs 1.5-3x, because it asks for every call and every return.

### 6.9 PEP 799 — the `profiling` Package and Tachyon `[3.15]`

Python 3.15 adds a new stdlib `profiling` package with two submodules: `profiling.tracing` (a deterministic profiler, successor to the role `cProfile` plays today) and `profiling.sampling`, whose sampling profiler is code-named **Tachyon**. Tachyon can attach to an already-running process by PID — the same production-safe workflow `py-spy` popularized — and it explicitly supports free-threaded builds, sampling multiple threads without the GIL serializing what it observes. It ships alongside, not instead of, `py-spy`: `py-spy` remains a separate Rust tool with a mature flamegraph/SVG output; `profiling.sampling` is the stdlib's own answer to the same job.

The existing `profile` module (the pure-Python profiler that predates `cProfile`) has a published removal lifecycle: it starts raising `DeprecationWarning` in Python 3.15, every use of it warns starting in 3.16, and it is removed in 3.17. `cProfile` is unaffected — this lifecycle only retires the older, pure-Python `profile` module.

### 6.10 The C/Native Extension Boundary

When profiling points at Python-level overhead that a pure-Python fix cannot close, the next lever is compiled code — but which kind, and at what cost, is itself a decision worth making deliberately rather than reflexively:

- **PyO3 + maturin** is the modern path for writing a Python extension in Rust; `maturin build` produces an installable wheel directly from a `Cargo.toml` project. `pydantic-core`, `ruff`, `uv`, and `tiktoken` are all Rust extensions built this way.
- **Cython** and **mypyc** (Section 6.6) stay the Python-source-compatible options — you keep writing Python (with optional Cython type annotations, or plain mypy-annotated code for mypyc) rather than learning a second language.
- **`Py_LIMITED_API`** restricts an extension to CPython's Stable ABI. A wheel built against it is tagged `abi3` and installs unmodified across CPython minor versions — one wheel for 3.10 through 3.14 instead of one per minor version.
- On a free-threaded build, an extension must opt in explicitly: declaring `Py_mod_gil = Py_MOD_GIL_NOT_USED` in the module definition tells the free-threaded interpreter the extension is safe without the GIL. An extension that does **not** declare this re-enables the GIL for the *entire process* the moment it is imported (with a `RuntimeWarning`) — one unaudited native dependency cancels the entire benefit of a free-threaded build (see `../the_gil_and_free_threading/the_gil_and_free_threading.md`).
- **PEP 803** defines `abi3t`, a Stable ABI variant for free-threaded builds (`PyObject` becomes opaque under it), with the wheel tag convention `abi3.abi3t` for a single wheel that supports both the normal and free-threaded Stable ABI.

### 6.11 Native profilers: `perf`, eBPF, and frame pointers `[3.15]`

`py-spy` and Tachyon show Python frames. When the time is inside a C extension, a native library,
or the interpreter itself, you need a system profiler (`perf` on Linux, `samply`, eBPF tools such
as `bpftrace` or Parca) that unwinds the native stack. Those tools unwind fastest and most reliably
by following frame pointers, and distro builds of CPython were usually compiled without them.

PEP 831 makes CPython 3.15 build with `-fno-omit-frame-pointer` and `-mno-omit-leaf-frame-pointer`
by default. The flags are exported through `sysconfig`, so extensions built by tools that read
Python's build configuration inherit them. A native library built separately (a Rust crate, a
vendored C++ library) must enable equivalent flags itself, because one component without frame
pointers breaks the unwind chain for every stack that passes through it.

Frame pointers give the native stack. To see Python function names in the same stack, turn on
the perf trampoline (3.12+, Linux; `samply` on macOS from 3.15):

```bash
# 3.15 build: native frames unwind cleanly; -X perf adds Python function names
perf record -F 999 -g -o perf.data python -X perf -m uvicorn app.main:app
perf report -g -i perf.data

# Same switch from the environment, for a process you launch through a supervisor
PYTHONPERFSUPPORT=1 perf record -F 999 -g -o perf.data python worker.py
```

`python -m sysconfig | grep HAVE_PERF_TRAMPOLINE` shows whether the build supports `-X perf`.

**How the trampoline works.** Without it, every Python function shows up in `perf` as the same
C frame, `_PyEval_EvalFrameDefault`, because `perf` sees only machine code and every Python call
runs through that one interpreter function. With `-X perf`, CPython compiles a small trampoline
at a unique address for each code object before it runs, and the trampoline calls the evaluator.
It appends one line per trampoline to `/tmp/perf-<PID>.map` (`address size py::func:/path/file.py`).
`perf report` resolves an address it cannot find in any ELF file by looking it up in that map, so
the native stack now carries one named frame per Python call.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Call(["Python call<br/>handle_request()"]) --> Tramp("trampoline<br/>unique address")
    Tramp --> Eval("_PyEval_EvalFrameDefault<br/>runs the bytecode")
    Tramp -.->|"one line per code object"| Map("/tmp/perf-PID.map<br/>addr size py::name")
    Perf(["perf report"]) -->|"unknown address"| Map

    class Call,Perf io
    class Tramp mathOp
    class Eval base
    class Map req
```

The trampoline can also be switched on for one region of code from inside the process. The
`sys` call takes precedence over `-X perf`, which takes precedence over `PYTHONPERFSUPPORT`:

```python
import sys

sys.activate_stack_trampoline("perf")  # 3.12+, Linux
try:
    rebuild_index()
finally:
    sys.deactivate_stack_trampoline()
```

`-X perf` relies on frame pointers to walk from the trampoline back to its caller. On a build or
extension without them, `-X perf_jit` or `PYTHON_PERF_JIT_SUPPORT=1` (both 3.13+) writes DWARF
unwind data to `/tmp/perf-<PID>.dump` instead. That mode needs `perf` 6.8 or later (or 6.7.2),
costs more at runtime because CPython emits unwind data for every function, and adds a merge step:

```bash
perf record -F 9999 -g -k 1 --call-graph dwarf -o perf.data python -X perf_jit worker.py
perf inject -i perf.data --jit --output perf.jit.data
perf report -g -i perf.jit.data
```

The default DWARF stack copy is 8192 bytes per sample; deep stacks come out truncated unless you
raise it with `--call-graph dwarf,16384`, at the cost of fewer samples per second.

**The honest senior point:** most "rewrite it in Rust/Cython" wins people report are mostly algorithmic — a linear scan replacing a quadratic one, or a single allocation replacing thousands, ported at the same time as the language change gets credited to the language change. Profile first, confirm the bottleneck really is per-object Python bytecode overhead rather than an avoidable algorithmic cost, and only then decide the native-extension boundary is worth its build-chain, packaging, and ABI complexity.

---

## 7. Real-World Examples

**Django/DRF API slowdown**: A queryset serializing 500 ORM objects took 400ms. `cProfile` showed 95% of time in `__get__` of DRF field descriptors. Fix: use `values_list()` + manual dict construction — 40ms.

**NumPy vectorization for data pipeline**: A pandas `apply(lambda row: ...)` loop over 2M rows took 18s. Rewritten as NumPy array operations: 0.3s — 60x speedup.

**FastAPI endpoint with repeated regex**: A validation route compiled `re.compile(pattern)` inside the handler on every request. Moving compile to module-level saved 800 microseconds per request at 2,000 RPS — 1.6 CPU cores freed.

**Memory leak in ML inference service**: `tracemalloc` snapshots taken every 60 seconds revealed that a `list` of numpy arrays was accumulating in a module-level cache with no eviction. Fix: `functools.lru_cache` with `maxsize=128` — RSS stabilized at 2GB vs growing to OOM after 6 hours.

**Production profiling with py-spy**: A Celery worker showed 70% CPU but tasks completed slowly. `py-spy top` showed the hot frame was `json.loads` on large payloads — `orjson.loads` reduced task time 45%.

---

## 8. Tradeoffs

| Approach                   | Speedup Potential | Effort    | Portability | Risk                          |
|----------------------------|------------------|-----------|-------------|-------------------------------|
| Algorithmic improvement    | 10-1000x         | Medium    | High        | Low                           |
| Local variable aliasing    | 5-30%            | Low       | High        | Low                           |
| NumPy vectorization        | 10-100x          | Medium    | High        | Requires numeric data         |
| orjson / ujson             | 3-5x             | Very Low  | High        | orjson API differs slightly   |
| Cython                     | 5-100x           | High      | Low (build) | C compile chain required      |
| mypyc                      | 2-5x             | Medium    | Medium      | Limited dynamic Python        |
| C extension (manual)       | 10-200x          | Very High | Low         | Memory safety, ABI changes    |
| PyPy (alternative runtime) | 2-10x            | Low       | Medium      | C extension compatibility     |
| CPython 3.11 upgrade       | ~25%             | Low       | High        | None for most code            |

```mermaid
quadrantChart
    title Effort vs speedup potential by optimization technique
    x-axis Low effort --> High effort
    y-axis Low speedup --> High speedup
    quadrant-1 High effort high payoff
    quadrant-2 Best ROI first
    quadrant-3 Low priority
    quadrant-4 Reconsider
    "Algorithmic improvement": [0.5, 0.95]
    "NumPy vectorization": [0.48, 0.76]
    "Cython": [0.78, 0.73]
    "C extension (manual)": [0.95, 0.82]
    "mypyc": [0.48, 0.44]
    "PyPy (alt runtime)": [0.25, 0.62]
    "orjson / ujson": [0.08, 0.55]
    "Local var aliasing": [0.2, 0.2]
    "CPython 3.11 upgrade": [0.08, 0.31]
```

*Plotting the table above by effort (x) and speedup potential (y) makes the ROI clusters visible at a glance: `orjson` and PyPy sit in the low-effort/solid-payoff quadrant, the 3.11 upgrade costs almost no effort but pays only about 25%, and C extensions and Cython demand the most engineering for their gains.*

**What the formula is telling you.** "The Speedup Potential column is what you get on the part you
touched — what you get on the *whole program* is throttled by how big that part was." A 100x
optimization on 10% of the runtime is a 1.11x program. This is Amdahl's Law, and it is the reason
"profile first" is a principle rather than a suggestion.

| Symbol | What it is |
|--------|------------|
| `f` | Fraction of total runtime spent in the code you are about to optimize |
| `k` | Local speedup you achieve there — the table's "Speedup Potential" column |
| `1 - f` | Everything you did not touch. Unchanged, and it still has to run |
| `1 / ((1-f) + f/k)` | Overall program speedup |
| `1 / (1-f)` | The ceiling. Even `k = infinity` cannot beat this |

**Walk one example.** Take `orjson` at its stated `3-5x` and apply it at two different profile
weights — the same optimization, two different programs:

```
  k = 5x local speedup

  f = 0.10  ->  1 / (0.90 + 0.10/5) = 1 / 0.92 = 1.09x overall   (ceiling 1.11x)
  f = 0.50  ->  1 / (0.50 + 0.50/5) = 1 / 0.60 = 1.67x overall   (ceiling 2.00x)
  f = 0.90  ->  1 / (0.10 + 0.90/5) = 1 / 0.28 = 3.57x overall   (ceiling 10.0x)

  Now push k to infinity -- make the JSON step literally free:

    f = 0.10  ->  1.11x        f = 0.50  ->  2.00x        f = 0.90  ->  10.0x
```

Read the `f = 0.10` row twice. Making that step *instantaneous* buys 1.11x, so the difference between
a 5x library swap and perfection is 2 percentage points of program runtime. That is the whole
argument against optimizing before profiling: without `f` you cannot tell a 3.57x opportunity from a
1.09x one, and they look identical in the source. It is also why the "Algorithmic improvement" row
tops the table — changing complexity class raises `k` without bound *and* usually applies to a large
`f`, which is the only combination that moves the ceiling.

---

## 9. When to Use / When NOT to Use

**Use profiling and optimization when:**
- A user-facing endpoint has a P99 latency exceeding SLO.
- Batch jobs take longer than the data arrival window (e.g., hourly job runs 90 minutes).
- Memory usage grows unboundedly over time (leak investigation).
- CPU utilization causes autoscaling cost issues at high traffic.
- A background worker saturates a CPU core and creates queue backlog.

**Do NOT optimize when:**
- The code runs once at startup (import-time logic, CLI arg parsing).
- The bottleneck is I/O wait (network, disk) — CPU optimization is irrelevant.
- The code path runs < 1,000 times per day — human time > compute time.
- Tests have not been written — optimizations without tests cause correctness regressions.
- You have not profiled — "optimize" based on assumption is always wrong.
- The team does not own the hot dependency — file a bug upstream or add a cache layer.

---

## 10. Common Pitfalls

### Pitfall 1: Measuring with wall-clock time

```python
# BROKEN: time.time() includes OS scheduling jitter, GC pauses, I/O waits
import time

start = time.time()
result = sum(range(1_000_000))
end = time.time()
print(f"Elapsed: {end - start:.4f}s")
# Result varies by ±30% between runs on the same machine
```

```python
# FIX: use timeit for microbenchmarks; cProfile for function attribution
import timeit

elapsed = timeit.timeit("sum(range(1_000_000))", number=100)
print(f"Average per run: {elapsed/100*1000:.2f}ms")
# Result stable within ±2% across runs
```

### Pitfall 2: Premature optimization without profiling

```python
# BROKEN: developer assumes dict lookup is the bottleneck, rewrites in Cython
# cython: language_level=3
def lookup_many(cdef list keys, dict data):
    cdef int i
    cdef list results = []
    for i in range(len(keys)):
        results.append(data[keys[i]])
    return results
# Spent 3 days writing C glue — actual profiler shows 95% time in network I/O
```

```python
# FIX: profile first with cProfile or py-spy; let data drive the decision
import cProfile
import pstats
import io

def find_bottleneck(func, *args):
    pr = cProfile.Profile()
    pr.enable()
    func(*args)
    pr.disable()
    stream = io.StringIO()
    pstats.Stats(pr, stream=stream).sort_stats("tottime").print_stats(5)
    print(stream.getvalue())

find_bottleneck(my_endpoint_handler, sample_request)
# cProfile shows 90% in requests.get() — add a connection pool, not Cython
```

### Pitfall 3: Profiling with cProfile in production

`cProfile` records every call and return and slows the program 1.5-3x. Running it in production causes latency spikes visible to users. Use `py-spy` (sampling, <1% overhead) for production investigation.

### Pitfall 4: Not accounting for GC in benchmarks

```python
# PITFALL: timeit turns GC off, so this number leaves out the GC work
# that the same code causes in production
elapsed = timeit.timeit("[[] for _ in range(1000)]", number=10_000)

# FIX: turn GC on in the setup and take the minimum across repeats
times = timeit.repeat(
    "[[] for _ in range(1000)]",
    setup="import gc; gc.enable()",
    number=10_000,
    repeat=7,
)
print(f"Best: {min(times)*1000:.2f}ms")
```

### Pitfall 5: Micro-optimizing the wrong loop

After profiling reveals a hot function, developers sometimes optimize a secondary loop within it rather than the primary one. Always check `tottime` vs `cumtime` — optimize the function with highest `tottime`.

### Pitfall 6: A benchmark that measured the compiler, not the change

CPython 3.14's tail-call interpreter (`--with-tail-call-interp`) was widely reported with a 9-15% speedup figure before release. That number was wrong. Nelson Elhage's investigation showed the reported gain was primarily an accidental workaround for a regression in LLVM 19's tail-duplication limits — the "tail-call" build happened to route around a code-generation regression that also affected the *baseline* build it was compared against, so most of the measured gap was the regression, not the optimization. Against a properly corrected baseline (a Clang-19 build with the regression's effect controlled for), the real gain from the tail-call interpreter is 1-5%, consistent with the official 3-5% geomean CPython eventually published.

```python
# BROKEN: benchmark methodology, not code — comparing two builds where only one
# happens to dodge an unrelated compiler regression, then attributing the whole
# gap to the feature flag under test
# baseline build:      clang-19, --without-tail-call-interp   (hits the regression)
# treatment build:      clang-19, --with-tail-call-interp      (happens to route around it)
# "9-15% faster!" -- mostly measuring the regression, not the interpreter change
```

The lesson generalizes past this one flag: when a benchmark compares two builds that differ by more than the single variable under test — here, a compiler regression present in one code path and not the other — the measured delta is not attributable to the change you think you are testing. Always benchmark against a baseline built with the exact same toolchain and toolchain version, and be suspicious of a result that is dramatically larger than the mechanism plausibly explains.

---

## 11. Technologies & Tools

| Tool              | Granularity      | Overhead   | Production-Safe | Flamegraph | Output Type                 |
|-------------------|------------------|------------|-----------------|------------|-----------------------------|
| `cProfile`        | Function         | 1.5-3x     | No              | Via snakeviz | Stats table / pstats      |
| `line_profiler`   | Line             | 3-5x       | No              | No           | Annotated source + timing |
| `py-spy`          | Function (stack) | <1%        | Yes             | Yes (SVG)    | SVG flamegraph / top view |
| `memory_profiler` | Line (memory)    | 5-10x      | No              | No           | Annotated source + MB     |
| `tracemalloc`     | Allocation site  | 2-3x       | Careful         | No           | Snapshot diff / top allocs|
| `VizTracer`       | Function + args  | 1-2x       | No              | Yes (JSON)   | Chrome trace viewer       |
| `scalene`         | Line (CPU/GPU/mem) | Low     | Careful         | Yes (HTML)   | CPU-vs-native time split + memory |
| `perf` + `-X perf` | Native + Python stack | Low (sampling) | Yes, Linux | Via `perf script` | Mixed native/Python call graph; frame pointers on by default in 3.15 builds |

**What it means.** "The Overhead column is a multiplier on wall-clock time, not a percentage added to
it — `3x` means a request that took 100 ms now takes 300 ms while the profiler is attached." Read as
a multiplier, the Production-Safe column stops being a judgement call and becomes arithmetic.

| Symbol | What it is |
|--------|------------|
| `T` | True runtime with no profiler attached |
| `m` | Overhead multiplier from the table (`1.5-3x` for cProfile, `<1.01x` for py-spy) |
| `m * T` | What users actually experience while profiling is on |
| `(m - 1) * T` | Pure tax — time added that measures nothing about your code |
| `<1%` | py-spy's cost, because it samples from outside the process and never hooks a call |

**Walk one example.** A 100 ms endpoint under each tool, against a 200 ms P99 SLO:

```
  tool               multiplier    100 ms becomes     added tax     SLO (200 ms)
  ----               ----------    --------------     ---------     ------------
  py-spy               1.01x           101 ms            1 ms       PASS
  VizTracer            1-2x         100-200 ms        0-100 ms      borderline
  cProfile             1.5-3x       150-300 ms       50-200 ms      FAILS at 3x
  line_profiler        3-5x         300-500 ms      200-400 ms      FAILS
  memory_profiler      5-10x       500-1000 ms      400-900 ms      FAILS badly
```

Note that the tax is proportional, so it lands hardest on exactly the endpoints you most want to
investigate — the slow ones. A 600 ms P99 handler under `line_profiler` becomes 1.8-3.0 seconds,
which will trip client timeouts and retry storms and change the very behaviour you were measuring.
That distortion, not just the raw slowdown, is why the workflow in Q10 of Section 12 starts with
py-spy in production and only escalates to the deterministic profilers on a staging replica.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q(["What do you<br/>need to know?"]) --> Prod{"Running in<br/>production?"}
    Prod -->|"yes, need under 1% overhead"| PySpy("py-spy<br/>stack sampling")
    Prod -->|"no, staging is fine"| Gran{"What granularity?"}
    Gran -->|"which function?"| CProf("cProfile<br/>exact call counts")
    Gran -->|"which line?"| LineProf("line_profiler<br/>per-line timing")
    Gran -->|"memory growth?"| Trace("tracemalloc<br/>allocation snapshots")

    class Q io
    class Prod,Gran mathOp
    class PySpy train
    class CProf,LineProf,Trace req
```

*Production-safety and required granularity are the two decisions that route you to a specific tool: py-spy is the only one safe to attach directly to a live process, so everything else waits for a staging replica.*

**Additional tools:**

- `snakeviz`: Browser-based interactive icicle chart for cProfile output. `pip install snakeviz; snakeviz profile.prof`
- `pyinstrument`: Sampling profiler with call tree output in terminal. Friendlier output than cProfile for quick investigation.
- `memray` (Bloomberg): Allocation tracer with flamegraph support; tracks C-level allocations. Better than `memory_profiler` for production debugging.
- `austin`: Frame stack sampler like py-spy; outputs in Austin format compatible with FlameGraph tool.

---

## 12. Interview Questions with Answers

**Q1: What is the difference between `tottime` and `cumtime` in cProfile, and which do you use to find the actual bottleneck?**
**Short:** tottime excludes callee time and cumtime includes it, so sorting by tottime finds the function actually burning CPU cycles.

`tottime` is time spent inside a function excluding callees; `cumtime` is total time including all nested calls. To find the function actually burning CPU cycles, sort by `tottime` — a function with high `cumtime` but low `tottime` is slow only because it calls slow children, not because its own code is inefficient.

**Q2: Why is `LOAD_GLOBAL` slower than `LOAD_FAST`, and how can you exploit this in a hot loop?**
**Short:** LOAD_GLOBAL looks a name up in a dictionary, or in two for a built-in, while LOAD_FAST is a direct array index, so local aliases help hot loops.

`LOAD_GLOBAL` performs a dictionary lookup in `globals()` and falls through to `builtins` if not found: one dict operation for a module global, two for a built-in. The specialized forms (3.11+) cache the place in the dict, so the gap is smaller in warm code. `LOAD_FAST` is a direct array index into the frame's `fastlocals` array. In a tight loop, hoist frequently-accessed globals and built-ins into local variables at function entry: `sqrt = math.sqrt` before the loop reduces each access to a `LOAD_FAST`.

**Q3: How does CPython 3.11's specializing adaptive interpreter work, and what speedup does it deliver?**
**Short:** It rewrites a bytecode instruction to a form for the types it sees after a few executions (2 since 3.12), for about 25% more speed than 3.10.

The interpreter observes each bytecode instruction at runtime. After 2 executions (8 in 3.11), it replaces the generic opcode with a specialized variant — for example, `LOAD_ATTR` becomes `LOAD_ATTR_INSTANCE_VALUE` when the value is stored inside the object, and it remembers the offset. Each execution first checks that the type still matches. A mismatch runs the generic code once, and after 52 mismatches CPython chooses the form again. This delivered ~25% throughput improvement over Python 3.10 on the pyperformance benchmark suite, with hot integer loops seeing 2-3x speedup. [3.11]

**Q4: When would you choose `py-spy` over `cProfile`, and why?**
**Short:** py-spy samples a running process via OS-level inspection with under 1% overhead, unlike cProfile's 1.5-3x instrumentation cost.

Use `py-spy` when you need to profile a running production process without modifying code or restarting it, and when you cannot afford >1% latency overhead. `py-spy` uses OS-level process inspection (ptrace on Linux, task_for_pid on macOS) to sample the call stack at 100 Hz — overhead is under 1%. `cProfile` records every function call and return, adding 1.5-3x overhead and requiring code instrumentation, making it unsuitable for production traffic.

**Q5: What is the performance difference between `sorted(key=lambda x: x.attr)` and `sorted(key=attrgetter("attr"))`, and why?**
**Short:** attrgetter takes roughly 30% less time than an equivalent lambda in sorted(key=...), because it is a C callable with no Python frame per call.

`attrgetter` is implemented in C and performs attribute access without creating a Python function frame. The lambda is a Python function, so each call pushes and pops a frame. `sorted` calls `key` once for each element, not once for each comparison. For 10,000 records on CPython 3.15 the sort took about 0.20 ms with `attrgetter` and 0.28 ms with the lambda. The saving in time grows with the list, and its share stays about the same.

**Q6: How does `tracemalloc` differ from `memory_profiler`, and when would you use each?**
**Short:** memory_profiler measures OS-level RSS deltas per line, while tracemalloc traces the Python allocator to attribute memory precisely.

`memory_profiler` measures RSS (resident set size) delta per line using OS-level memory queries — it shows the total process memory footprint change. `tracemalloc` hooks Python's memory allocator and records allocation traces with file and line number, enabling you to identify which code path allocated specific objects and track peak allocation. Use `memory_profiler` for quick "which function is bloating RSS" investigation; use `tracemalloc` for precise allocation auditing and leak detection by comparing snapshots over time.

**Q7: Explain the `timeit.repeat()` pattern and why you should take the minimum, not the mean.**
**Short:** timeit.repeat() should be read by its minimum value, since that is the stable lower bound and the mean is skewed by GC and OS noise.

`timeit.repeat(stmt, number=N, repeat=R)` runs the statement `N` times per trial and repeats for `R` trials, returning a list of `R` total times. You take the minimum because it represents the fastest your hardware can execute the code path with minimal OS interference. The mean is skewed upward by GC pauses, OS scheduling preemptions, and cache misses that are not intrinsic to the code being measured. The minimum is the stable lower bound; variance above it is noise.

**Q8: What are the practical limitations of Cython, and when is mypyc a better choice?**
**Short:** Cython needs a C toolchain and non-standard syntax, while mypyc compiles ordinary type-annotated Python with no syntax changes.

Cython requires a C compiler toolchain at build time and produces platform-specific `.so` files, complicating packaging and cross-platform distribution. Cython syntax (`cdef`, `cpdef`) is non-standard Python and requires separate `.pyx` files. mypyc compiles standard mypy-annotated Python — no syntax changes, same source file, easier CI integration. mypyc is better for well-typed, non-dynamic Python codebases where you want speedup without a build system change. Cython is better for tight numeric loops that need explicit C type declarations and Numpy buffer protocol integration.

**Q9: How would you use `dis` to verify that a Python optimization actually changes the bytecode?**
**Short:** Comparing dis.dis() output for two versions of a function proves an optimization changed the bytecode before benchmarking it.

Call `dis.dis(original_func)` and `dis.dis(optimized_func)`, count the number of opcodes in the hot section, and confirm that the optimized version has fewer or cheaper opcodes. For example, confirming that `global_x += 1` generates `LOAD_GLOBAL` + `STORE_GLOBAL` while `local_x += 1` generates `LOAD_FAST` + `STORE_FAST` proves the optimization is real at the bytecode level before benchmarking.

**Q10: A FastAPI endpoint takes 600ms P99. Walk through your profiling workflow.**
**Short:** Diagnosing a slow endpoint starts with py-spy in production, then cProfile and line_profiler on staging to isolate the exact line.

Step 1: attach `py-spy` to the production worker to get a flamegraph without disruption — identify the top frame. Step 2: if the hot frame is in Python code (not I/O), run `cProfile` on a staging replica with a realistic request payload to get function-level `tottime`. Step 3: use `line_profiler` on the identified hot function to find the exact line. Step 4: check if the bottleneck is algorithmic (fix logic), a slow library call (switch to faster library like `orjson`), or a repeated attribute lookup in a loop (local alias). Step 5: benchmark the fix with `timeit` and load-test on staging to confirm P99 improvement before deploying.

**Q11: What does the `dis` module reveal about `x += 1` for a global vs local variable, and what is the opcode count difference?**
**Short:** A local x += 1 compiles to fast array opcodes, while the global form uses LOAD_GLOBAL/STORE_GLOBAL dictionary operations instead.

For a local variable, `x += 1` compiles to `LOAD_FAST x`, `LOAD_SMALL_INT 1`, `BINARY_OP +=`, `STORE_FAST x` — 4 opcodes, 2 of which are fast array operations. For a global variable, it compiles to `LOAD_GLOBAL x`, `LOAD_SMALL_INT 1`, `BINARY_OP +=`, `STORE_GLOBAL x` — 4 opcodes but `LOAD_GLOBAL` and `STORE_GLOBAL` each perform a dictionary operation. On CPython 3.14, one million increments took about 10 ms with the local and 14 ms with the global. So the count of opcodes is the same, and the kind of opcode makes the difference.

**Q12: How does the `join()` pattern for string building avoid the O(n^2) behavior of `+` concatenation?**
**Short:** "".join(fragments) allocates one buffer after measuring total length, avoiding the O(n^2) copying that += concatenation causes.

Python strings are immutable. In general, each `s += fragment` allocates a new string object of length `len(s) + len(fragment)`, copies both strings into it, and discards the old `s`. Over `n` fragments, total bytes copied sum to 0 + 1 + 2 + ... + n = O(n^2). `"".join(fragments)` first computes the total length in one pass, allocates one buffer of that size, then copies each fragment once — O(n) total bytes copied. CPython can resize in place when `s` is a local variable with no other reference, so there the gap is only about 2x. With an attribute such as `self.body`, every `+=` copies: 10,000 pieces of 10 characters took 7.6 ms, and `join` took 0.13 ms.

**Q13: What does `line_profiler` add over `cProfile`, and what does it cost?**
**Short:** line_profiler reports per-line timing inside one function at roughly 3-5x overhead, higher than cProfile's per-function view.

`line_profiler` reports execution time for every individual line inside a decorated function, not just an aggregate per function like `cProfile`. Decorate the target function with `@profile` and run `kernprof -l -v script.py` to get an annotated source listing showing hits and time per line, pinpointing exactly which line inside a slow function is the bottleneck. The overhead is higher than cProfile's 1.5-3x, roughly 3-5x, because it must instrument every line rather than every function call. Reserve it for the specific function cProfile already identified as hot, rather than running it across an entire codebase.

**Q14: Why is `time.time()` around a code block an unreliable way to benchmark Python code?**
**Short:** time.time() around a code block includes OS scheduling jitter and GC pauses, making its readings vary by roughly plus or minus 30%.

`time.time()` measures wall-clock time, which includes OS scheduling jitter, GC pauses, and background I/O that have nothing to do with the code being measured. A single `time.time()` measurement of `sum(range(1_000_000))` can vary by roughly ±30% between runs on identical hardware because of this noise. `timeit`, by contrast, disables the garbage collector during the run and repeats the statement many times, producing results stable to within about ±2% across runs. Reserve `time.time()` for coarse-grained request-level latency logging, and use `timeit` whenever a 10-20% difference actually matters.

**Q15: Why does `timeit` disable garbage collection by default, and when should you re-enable it?**
**Short:** timeit disables garbage collection by default so an unrelated GC pause does not inflate the measurement of the code under test.

`timeit` calls `gc.disable()` before running the timed statement so that an unrelated GC pause triggered by prior allocations does not inflate the measurement. This isolates the code under test from garbage-collection noise, but it also means the benchmark no longer reflects production behavior where GC is always enabled and does periodically pause execution. Re-enable it explicitly with `setup="import gc; gc.enable()"` when benchmarking heavily allocating code and you specifically want realistic end-to-end numbers including GC overhead. For most micro-benchmarks comparing two implementations, leaving GC disabled is the right default since it isolates the comparison from allocation-pattern noise.

**Q16: How does `memray` improve on `memory_profiler` for production memory debugging?**
**Short:** memray traces every allocation, including inside C extensions, letting it attribute memory that memory_profiler's RSS deltas miss.

`memray` traces every memory allocation, including allocations made inside C extensions, and renders the results as an interactive flamegraph. `memory_profiler` only reports line-by-line RSS deltas measured from the OS, which misses allocations freed within the same line and cannot attribute memory to a call stack inside a C extension like NumPy or a database driver. `memray`, built by Bloomberg, hooks the allocator itself, so it shows exactly which Python and native call stack is responsible for each byte allocated. Use `memray` when investigating a leak involving third-party C extensions; `memory_profiler` remains adequate for quick pure-Python line-level checks.

**Q17: How does the CPython 3.14 JIT deliver a speedup, and why is that speedup modest rather than dramatic?**
**Short:** The JIT stitches pre-compiled machine-code templates together after a few small optimization passes, so it compiles fast but wins less than a full tracing JIT.
CPython's JIT (PEP 744, experimental in 3.13, shipping binary releases in 3.14) translates a hot path into micro-operations, runs a few small optimization passes over them (for example, it removes guards that are already known to pass), and then uses copy-and-patch: it stitches a small pre-compiled machine-code template for each micro-operation together and patches in the actual operands. That is fast to compile, because no full compiler backend runs. It also optimizes far less than a tracing JIT such as PyPy's. The 3.14 JIT has no register allocation; 3.15 adds a basic form. There is no official speedup percentage for the 3.14 JIT, and it was observed to be slower than the plain interpreter in some builds depending on the compiler used, which is why it shipped as an opt-in, still-experimental feature rather than the default.

**Q18: When should you reach for `sys.monitoring` instead of `sys.settrace`, and what does it cost you to keep using `sys.settrace`?**
**Short:** sys.monitoring costs roughly 5% overhead against sys.settrace's roughly 2000% for typical debugger-style instrumentation.
`sys.settrace` installs a single global trace function that CPython calls on nearly every line, forcing every frame in the interpreter out of its specialized fast paths for as long as tracing is active — measured overhead for typical debugger use is around 2000%. `sys.monitoring` (PEP 669, added in 3.12) replaces this with an event-subscription API: a tool registers only for the specific events it needs (line, call, exception, and others) and CPython dispatches them without forcing a blanket de-optimization, bringing overhead down to roughly 5%. Reach for `sys.monitoring` directly whenever you are building new instrumentation — a custom tracer, coverage tool, or debugger; `cProfile` (since 3.12) and `line_profiler` (since 5.0) already use it.

**Q19: What went wrong with the original 9-15% benchmark for CPython 3.14's tail-call interpreter, and what is the real number?**
**Short:** The 9-15% figure mostly measured an unrelated LLVM 19 compiler regression instead of the tail-call interpreter itself; the real gain is 1-5%.
The widely-quoted 9-15% figure compared a build with `--with-tail-call-interp` against a baseline build without it, but the baseline happened to trigger a code-generation regression in LLVM 19's tail-duplication limits that the tail-call build incidentally avoided — so most of the measured gap was the compiler regression, not the interpreter change under test. Nelson Elhage traced this down; against a baseline that controls for the regression, the real gain is 1-5%, which lines up with CPython's own published geomean of 3-5% versus a same-compiler baseline. The general lesson: a benchmark comparing two builds is only valid if the builds differ by exactly the one variable you intend to measure.

**Q: How do you profile a service whose time goes into C extensions, not Python code?**
**Short:** Use a native sampling profiler such as Linux perf with python -X perf, which on 3.15 builds unwinds cleanly because CPython ships with frame pointers enabled.

Python-level profilers stop at the boundary: `cProfile` charges all the time to the extension call,
and `py-spy` shows the Python frame that made it. To see inside, sample the native stack with
`perf record -g` (or `samply`, or an eBPF profiler). Native unwinding needs frame pointers, and
PEP 831 makes CPython 3.15 build with `-fno-omit-frame-pointer` and
`-mno-omit-leaf-frame-pointer` by default, exported through `sysconfig` so extensions built
against it inherit them. Add `-X perf` or `PYTHONPERFSUPPORT=1` (3.12+) so Python function names
appear in the same stack instead of anonymous interpreter frames. Two gaps remain: a separately
built native library without frame pointers breaks the chain at that library, and on such code
`-X perf_jit` falls back to slower DWARF unwinding.

**Q: A `perf` flame graph of a Python service shows one huge `_PyEval_EvalFrameDefault` tower and no function names. What is missing?**
**Short:** The perf trampoline: run with -X perf or PYTHONPERFSUPPORT=1 (3.12+) so CPython writes /tmp/perf-PID.map entries that perf uses to name each Python frame.

`perf` sees machine code only, and every Python function runs through the same C evaluator, so
every Python frame symbolizes as `_PyEval_EvalFrameDefault`. With `-X perf`, CPython gives each
code object its own small trampoline at a unique address and writes `address size py::name:file`
for it into `/tmp/perf-<PID>.map`; `perf report` looks up addresses it cannot find in an ELF file
in that map. Three checks when names still do not appear: `python -m sysconfig | grep
HAVE_PERF_TRAMPOLINE` (the build must support it), frame pointers in the interpreter (otherwise
use `-X perf_jit` plus `perf inject --jit`, which needs `perf` 6.8+), and that the map file is
readable from where `perf report` runs, since it lives in the profiled process's `/tmp`.

**Q20: When is dropping down to a native extension (Rust, Cython, a hand-written C extension) the wrong answer to a performance problem?**
**Short:** It is wrong before profiling confirms the bottleneck is genuine per-object Python overhead rather than an algorithmic or I/O cost a native rewrite cannot fix.
Crossing the native-extension boundary is the wrong move whenever the actual bottleneck is algorithmic complexity, unnecessary I/O, or a data-structure choice — a native rewrite of an O(n^2) algorithm is still O(n^2), just with a smaller constant, and profiling nearly always finds one of these first (Section 8's Amdahl's Law walkthrough is why "profile first" pays off disproportionately here). It is also the wrong move when a large fraction of a reported "native rewrite" win was actually a simultaneous algorithmic fix credited to the language change, which is common enough in "we rewrote it in Rust" reports that the honest response is to ask what else changed in the same commit. Reach for PyO3/Cython/mypyc only after `cProfile` or `py-spy` confirms real CPU time in per-object Python bytecode overhead that a pure-Python restructuring cannot remove, and weigh that gain against the ongoing cost of a compiled-artifact build chain, cross-platform wheels, and (on a free-threaded build) auditing the extension for `Py_mod_gil` support.

---

## 13. Best Practices

**Profile before touching code.** Run `py-spy` or `cProfile` first. Annotate the flamegraph with the commit that introduced the regression if possible.

**Use `timeit.repeat(repeat=7)` and report the minimum.** Never use a single timing run. Seven trials with minimum gives a stable, reproducible number.

**Prefer standard-library profilers in development, `py-spy` in production.** `cProfile` is exact but invasive; `py-spy` is approximate but safe.

**Hoist attribute lookups and built-ins from tight loops.** `len`, `append`, `math.sqrt`, and any frequently-called method should be aliased to locals before the loop.

**Validate optimizations with `dis`.** Confirm that your optimization produces cheaper bytecode before measuring — prevents placebo optimization.

**Use `orjson` as a drop-in for `json` in high-throughput services.** `orjson` is 3-10x faster than stdlib `json` for both serialization and deserialization, with a nearly identical API.

**Instrument with `tracemalloc` snapshots in long-running services.** Take `tracemalloc.take_snapshot()` every N minutes and compare — catch memory leaks before they become incidents.

**Compile only after profiling confirms the hot path.** Cython and mypyc compilation add significant build complexity. Restrict to the 1-3 functions identified by profiling as genuine bottlenecks.

**Upgrade to Python 3.11+ before reaching for C extensions.** The specializing adaptive interpreter gives ~25% throughput for free with a version bump, no code changes required. [3.11]

**Benchmark on the target hardware.** Developer laptops have different cache sizes, CPU turbo behavior, and memory bandwidth than production servers. Always confirm benchmarks on hardware matching the deployment environment.

---

## 14. Case Study

### Optimizing a FastAPI JSON Processing Endpoint

**Scenario**: A FastAPI service exposes `POST /process-records` which receives a JSON body with 100,000 records, validates each one with Pydantic, and returns an aggregated result. The handler needs 70 ms of CPU, and the event loop can serve no other request in that time. The team sets a limit of 50 ms for one handler.

**Step 1: Profile**

```python
# Initial implementation — BROKEN pattern
import json
from fastapi import FastAPI, Request
from pydantic import BaseModel

app = FastAPI()

class Record(BaseModel):
    id: int
    value: float
    label: str

# BROKEN: json.loads called once on full body (acceptable),
# but Pydantic model construction called 100_000 times in a loop,
# and each call goes from Python into Rust and back
@app.post("/process-records")
async def process_records(request: Request) -> dict:
    raw_body = await request.body()
    # BROKEN: stdlib json.loads — slower than orjson
    data = json.loads(raw_body)
    records = []
    for item in data["records"]:
        # BROKEN: one __init__ and one validator call per item
        record = Record(**item)
        records.append(record)
    total = sum(r.value for r in records)
    return {"count": len(records), "total": total}
```

cProfile output (key rows, Pydantic 2 on CPython 3.15, times in seconds):

```
   ncalls  tottime  cumtime  function
        1    0.073    0.150  handler.py:process_records
        1    0.034    0.034  json/decoder.py:raw_decode
   100000    0.020    0.020  SchemaValidator.validate_python (pydantic_core, Rust)
   100000    0.009    0.029  pydantic/main.py:__init__
   100001    0.004    0.004  handler.py:<genexpr>
```

The profiler doubles the time here, from 70 ms to 150 ms, because it records 400,000 calls. So read
the order of the rows, and take the times from `timeit`.

Findings:
- The loop and the 100,000 separate `Record(**item)` calls take most of the time.
- `json.loads` is the largest single call.
- The sum over `.value` is small.

**Step 2: Apply Fixes**

```python
# FIX: orjson + batch validation
import orjson                              # pip install orjson
from fastapi import FastAPI, Request
from pydantic import BaseModel, TypeAdapter
from typing import Any

app = FastAPI()

class Record(BaseModel):
    id: int
    value: float
    label: str

# Pre-compile TypeAdapter outside request handler — done once at startup
# One validate_python() call for the list is about 1.6x faster than
# constructing the models one at a time in a loop
_record_adapter: TypeAdapter[list[Record]] = TypeAdapter(list[Record])

@app.post("/process-records")
async def process_records(request: Request) -> dict:
    raw_body = await request.body()

    # FIX 1: orjson.loads is about 2.6x faster than json.loads on this body
    data: dict[str, Any] = orjson.loads(raw_body)

    # FIX 2: batch validation via TypeAdapter — single validation pass
    # instead of 100_000 individual BaseModel.__init__ calls
    records: list[Record] = _record_adapter.validate_python(data["records"])

    total = sum(r.value for r in records)

    return {"count": len(records), "total": total}
```

**Step 3: Verify with timeit**

```python
import timeit
import orjson
import json

# Generate test payload
import random
payload = {
    "records": [
        {"id": i, "value": random.uniform(0, 100), "label": f"item_{i}"}
        for i in range(100_000)
    ]
}
raw = json.dumps(payload).encode()

# Benchmark json.loads vs orjson.loads
json_time = min(timeit.repeat(lambda: json.loads(raw), number=1, repeat=15))
orjson_time = min(timeit.repeat(lambda: orjson.loads(raw), number=1, repeat=15))
print(f"json.loads: {json_time*1000:.1f}ms  orjson.loads: {orjson_time*1000:.1f}ms")
# CPython 3.15: json.loads: 29.7ms  orjson.loads: 11.4ms  (2.6x speedup)
```

**Results after both fixes** (Apple silicon, CPython 3.15, body of 6.6 MB, best of 15 runs):

| Metric                    | Before | After  | Change       |
|---------------------------|--------|--------|--------------|
| Parse the JSON            | 30 ms  | 11 ms  | 2.6x faster  |
| Pydantic validation       | 37 ms  | 23 ms  | 1.6x faster  |
| Sum of the values         | 3 ms   | 3 ms   | none         |
| Whole handler             | 70 ms  | 38 ms  | 1.8x faster  |
| Peak Python memory        | 80 MB  | 109 MB | 36% more     |

The handler is now below the 50 ms limit. The higher peak comes from the parsed dicts and the models,
which exist at the same time. `TypeAdapter(Body).validate_json(raw_body)`, with a `Body` model that
holds `records: list[Record]`, skips the dicts. It took 36 ms with a peak of 61 MB, so it is the
better choice when nothing else needs the dicts.

**Key lessons:**
1. `cProfile` showed which calls matter, and `timeit` gave the real times. A profiler with 400,000 calls to record is too slow to measure with.
2. `orjson` replaces stdlib `json` with few changes: `dumps` returns `bytes`, not `str`.
3. One `TypeAdapter` call for the whole list crosses from Python to Rust once. The loop crosses 100,000 times.
4. The parts must add up to the whole. 11 + 23 + 3 ms is close to the measured 38 ms, so no large cost is hidden.
