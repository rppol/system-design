# The Modern CPython Runtime

---

## 1. Concept Overview

"Python got faster" is not one fact — it is four independent, separately-baselined engineering
changes to the interpreter, each shipped in a different release, each measured against a
different comparison point, and each governed by a different build-time switch. Conflating
them into a single number is the most common factual error in any conversation about modern
CPython performance.

The four changes, in the order they shipped:

1. **The specializing adaptive interpreter [3.11]** — always on, no build flag, no opt-in.
   CPython watches which type-specific path a bytecode instruction actually takes and rewrites
   that instruction to a faster, type-specialized variant after it has seen the same pattern
   repeatedly. This is the only one of the four with an official cumulative pyperformance
   figure: **~25% faster than Python 3.10** (range 10-60%, hot integer loops 2-3x).
2. **The copy-and-patch JIT [PEP 744, Status Draft]** — experimental since 3.13, with Windows
   and macOS binary releases carrying it starting in 3.14. It is opt-in and, as of the PEP text
   itself, was "about as fast as the existing specializing interpreter on most platforms" —
   i.e. not yet a clear win. There is no official CPython-published percentage for the 3.14 JIT.
3. **The tail-call interpreter [3.14]** — an alternate bytecode dispatch loop enabled by
   `--with-tail-call-interp` at build time, requiring Clang 19 or newer on x86-64 or AArch64.
   CPython's own published number is a geometric mean of **3-5% faster**, measured against a
   same-compiler build of 3.14 *without* the flag — not against 3.10, not against 3.13. In 3.15,
   64-bit Windows builds with MSVC 18 (Visual Studio 2026) can use it too, and the official
   python.org Windows x64 binaries do: 15-20% geomean over the switch-case interpreter.
4. **The free-threaded build [PEP 779, Final in 3.14]** — `python3.14t`, the GIL genuinely
   removable. This one is not a speedup at all for single-threaded code; the documented cost is
   a **5-10% single-thread performance penalty**, the price paid for making the reference-count
   machinery thread-safe without a global lock. Its payoff is parallel throughput on
   multi-core workloads, not raw interpreter speed.

This file is the deep-dive on how those four layers actually work inside the interpreter loop —
the specialization mechanism, the JIT's compilation technique, the tail-call dispatch change,
and the modern low-overhead instrumentation API (`sys.monitoring`) that replaces `sys.settrace`
for anyone building a tool on top of this runtime. It assumes you have read
[Performance & Profiling](performance_and_profiling.md) — this file does not re-teach
`cProfile`, `py-spy`, `timeit`, or the slow-Python-pattern catalogue; it goes one layer deeper,
into what the interpreter itself is doing while your code runs.

---

## 2. Intuition

> Picture a machine operator who does not just run the machine — they stand beside it, watch
> which lever gets pulled the same way over and over, and quietly re-machine that one lever
> into a shape that does exactly that motion faster. The moment someone pulls it a different
> way, they swap the old generic lever back in. Nobody told them to do this; they inferred it
> from watching.

**Mental model.** The specializing adaptive interpreter is CPython *observing itself run* and
*rewriting its own bytecode* to match what it observed — mid-execution, without recompiling
your source, without you asking. That is a fundamentally different kind of optimization than
"the compiler emitted better code": no compiler pass ever saw your program as a whole; the
rewrite happens one instruction site at a time, live, based on runtime evidence.

**Key insight — everything in this file is a *warm* optimization.** A specialized opcode does
not exist until the instruction has run at least twice (8 times in 3.11).
A JIT trace does not exist until a loop has run enough to justify compiling it. A cold
measurement — run the function once, time it, throw away the process — sees none of this
machinery at its full effect. It is one sample that includes the warm-up and cold CPU caches, so it
does not show the speed that a long-running process has.

---

## 3. Core Principles

**Specialize, then warm up, then measure warm.** Every number in this file describes steady-
state behavior after the interpreter has had a chance to observe and adapt. A benchmark that
does not warm up the code path under test is not measuring the thing this file describes.

**Every speedup number is meaningless without its baseline.** "25% faster" answers nothing
until you also know: faster than *what version*, on *what platform*, with *what compiler*, and
whether the comparison build differed from the baseline in exactly one variable. Section 6 and
Section 12 both return to this because it is the single most common way this material gets
misquoted.

**A build flag is a property of the interpreter binary, not of your code.** `--with-tail-call-
interp`, `--enable-experimental-jit`, and `--disable-gil` are all compile-time decisions made
once when CPython itself was built. Your source code runs identically regardless of which
combination is active; what changes is how fast the *same* bytecode executes. This is why
"pin and report the exact interpreter build" (Section 13) is not bureaucratic caution — two
processes running the identical `.py` file can differ by double-digit percentages purely
because they were built differently.

**Specialization is per call site, not per function.** The interpreter does not decide "this
function is hot" and specialize the whole thing; it decides "this specific bytecode instruction,
at this specific location, is running with these operand types" and specializes just
that instruction. A single function can be half-specialized and half-generic depending on which
of its instructions saw consistent types and which did not.

---

## 4. Types / Architectures / Strategies

Four layers, kept strictly distinct — a build can combine any subset of them, because each is
controlled by an independent switch (a language-level behavior that is always on, versus three
separate build-time configure flags), but no official CPython benchmark exists for any
*combination* of them, so do not imply their gains stack arithmetically.

### 4.a Specializing Adaptive Interpreter `[3.11]`

Not a build flag — this is the default `ceval.c` dispatch loop in every CPython 3.11+ binary,
including the one you already have installed. Bytecode instructions carry an adaptive counter;
when the counter runs out, after 2 executions since 3.12 and 8 in 3.11, CPython rewrites that instruction in place to a
specialized opcode with an inline type guard. There is nothing to enable and nothing to check —
if you are on 3.11 or later, this is running right now.

### 4.b Copy-and-Patch JIT `[PEP 744, Status: Draft]`

Experimental since 3.13; Windows and macOS binary releases began shipping the JIT starting in
3.14 (per the 3.14 "what's new" build-changes section), but it remains opt-in and is not the
default configuration on any platform. The compilation technique — **copy-and-patch** — is
detailed in Section 6.4; the short version is that it runs a few small optimization passes and then
stitches pre-built machine-code templates together, without a compiler backend. So it compiles
cheaply and does not (yet) deliver a large win. The PEP text itself, describing
the state at the time it was written, says the JIT was "about as fast as the existing
specializing interpreter on most platforms" — and sets the bar for graduating out of
experimental status at roughly a 5% win on a popular platform, a bar not yet met when that text
was written. **There is no official CPython-published speedup percentage for the 3.14 JIT.**

### 4.c Tail-Call Interpreter `[3.14]`

An alternate implementation of the bytecode dispatch loop itself — not a JIT, not
specialization, just a different way of writing the C `switch`-based interpreter core so that
each opcode handler tail-calls directly into the next one instead of looping back through a
central dispatch point. Enabled with `--with-tail-call-interp` at build time; in 3.14 it requires
Clang 19 or newer on x86-64 or AArch64. CPython's own published number:
**"a geometric mean of 3-5% faster on the standard pyperformance benchmark suite... The
baseline is Python 3.14 built with Clang 19, without this new interpreter"** — a same-compiler,
same-version comparison, which is exactly what makes it trustworthy where the earlier
unofficial 9-15% figure was not (Section 6.6, Q3).

In 3.15 the requirement widens to 64-bit Windows builds with MSVC 18 (Visual Studio 2026). The
official python.org Windows x64 binaries ship with it, and the 3.15 whatsnew reports a 15-20%
geomean over the switch-case interpreter on Visual Studio 18.1.1, AMD Ryzen 7 5800X. That
baseline is the plain switch loop, not the 3.14 Clang flag-off build, so the two numbers do not
compare.

### 4.d Free-Threaded Build `[PEP 779, Status: Final]`

`python3.14t` — officially supported since 3.14, no longer the `python3.13t` experimental
label from PEP 703. This layer is orthogonal to the other three in a specific sense: it does
not touch bytecode dispatch or compilation at all. It changes what backs `Py_INCREF` /
`Py_DECREF` — the reference-counting machinery covered in
[CPython Memory Model](../cpython_memory_model/cpython_memory_model.md) — so that it is safe
without a global lock. The documented cost on single-threaded code is
**"roughly 5-10%, depending on the platform and C compiler used"** (3.14 what's new, verbatim).
Whether that cost is worth paying is a question about your workload's actual parallelism and
your dependency tree's free-threading readiness — see
[The GIL and Free Threading](../the_gil_and_free_threading/the_gil_and_free_threading.md) for
the concurrency side of this story; this file only covers its cost to raw interpreter speed.

**Why "orthogonal" and not "combinable" as a benchmarked claim.** All three build flags —
tail-call interpreter, experimental JIT, free-threading — can in principle be selected together
in one `configure` invocation, because they touch different subsystems (dispatch loop shape,
optional trace compilation, reference-count representation). But CPython does not publish a
benchmark for that combined configuration, so do not claim their percentages add or multiply.
Report what you measured, on the exact build you measured it on — not an inferred composite.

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

    Src(["Python Source"]) --> Compile("compile call<br/>bytecode generation")
    Compile --> Bytecode("Code Object<br/>bytecode array")
    Bytecode --> Adaptive("Specializing Adaptive<br/>Interpreter<br/>3.11, always on")
    Adaptive --> TailChoice{"Build flag:<br/>tail-call loop?"}
    TailChoice -->|"--with-tail-call-interp"| TailCall("Tail-Call Interpreter<br/>3.14 with Clang 19+,<br/>3.15 with MSVC 18")
    TailChoice -->|"default build"| StdLoop("Standard ceval<br/>dispatch loop")
    TailCall --> JITCheck{"Build flag:<br/>JIT enabled?"}
    StdLoop --> JITCheck
    JITCheck -->|"experimental,<br/>opt-in"| JIT("Copy-and-Patch JIT<br/>PEP 744, Draft")
    JITCheck -->|"default, off"| Exec(["Bytecode Execution"])
    JIT --> Exec

    class Src io
    class Compile,Adaptive mathOp
    class Bytecode base
    class TailChoice,JITCheck req
    class TailCall,StdLoop train
    class JIT frozen
    class Exec io
```

*Every CPython 3.11+ process runs the specializing adaptive interpreter unconditionally; the
tail-call loop and the JIT are each a separate build-time fork in the road, chosen once when
the binary was compiled, and either can be present, absent, or (in principle) combined. The
free-threaded build is not on this diagram at all — it changes reference counting, not bytecode
dispatch, so it sits beside this pipeline rather than inside it.*

```mermaid
stateDiagram-v2
    [*] --> Generic
    state "Generic opcode<br/>e.g. BINARY_OP" as Generic
    state "Counting<br/>adaptive counter running down" as Counting
    state "Specialized<br/>e.g. BINARY_OP_ADD_INT<br/>inline cache holds the guard" as Specialized
    state "Guard check<br/>runs every execution" as Guard

    Generic --> Counting: instruction runs,<br/>counter starts decrementing
    Counting --> Counting: still warming up,<br/>counter above zero
    Counting --> Specialized: counter hits zero,<br/>pick a form for the types
    Specialized --> Guard: next execution of<br/>this instruction
    Guard --> Specialized: guard passes, or fails<br/>fewer than 52 times
    Guard --> Generic: 52 misses,<br/>look at the types again
```

*One bytecode instruction's lifecycle at one call site: two executions (eight in 3.11) turn a generic
opcode into a specialized one with an inline type guard. A value of another type runs the generic
code once and the form stays. After 52 such misses, CPython looks at the types again and picks a new
form (Section 6.3).*

```mermaid
xychart-beta
    title "Four measurements with four different baselines — not a trend line"
    x-axis ["3.11 vs 3.10", "3.14 tail-call vs base", "3.15 JIT vs std x86-64", "3.15 JIT vs tail-call macOS"]
    y-axis "Geomean speedup, percent" 0 --> 30
    bar [25, 4, 7.5, 11.5]
```

*Read the x-axis labels, not just the bar heights: each bar was measured against a different
comparison interpreter (3.10 for the first; a same-compiler, flag-off 3.14 for the second; the
standard 3.15 interpreter for the third; the 3.15 *tail-calling* interpreter — already ahead by
the previous bar's margin — for the fourth). A single connected trend line across these four
bars would silently claim they share one baseline, which is exactly the error this whole file
exists to prevent; drawn as an unconnected bar comparison, the differing baselines stay visible
in the labels instead of being erased by the geometry.*

---

## 6. How It Works — Detailed Mechanics

### 6.1 Reading Specialization With `dis`

`dis.dis(fn, adaptive=True)` shows the specialized opcodes a function's bytecode has actually
been rewritten to, not just the generic opcodes the compiler originally emitted. The two views
diverge only after the instructions have warmed up:

```python
import dis

class Point:
    def __init__(self, x: int, y: int) -> None:
        self.x = x
        self.y = y

def manhattan(p: Point, q: Point) -> int:
    return abs(p.x - q.x) + abs(p.y - q.y)

p, q = Point(1, 2), Point(4, 6)

# Cold — before warm-up, adaptive=True shows the generic family only
dis.dis(manhattan, adaptive=True)
#   LOAD_GLOBAL             abs
#   LOAD_FAST_BORROW        p
#   LOAD_ATTR               x  (generic, not yet specialized)
#   LOAD_FAST_BORROW        q
#   LOAD_ATTR               x
#   BINARY_OP               -
#   CALL                    1
#   ...

for _ in range(30):
    manhattan(p, q)

# Warm — the same call, adaptive=True now shows the rewritten instructions
dis.dis(manhattan, adaptive=True)
#   LOAD_GLOBAL_BUILTIN       abs <- specialized: the place in builtins is known
#   LOAD_FAST_BORROW          p
#   LOAD_ATTR_INSTANCE_VALUE  x   <- specialized: x lives at a known offset
#   LOAD_FAST_BORROW          q
#   LOAD_ATTR_INSTANCE_VALUE  x
#   BINARY_OP_SUBTRACT_INT    -   <- specialized: both operands are int
#   CALL_BUILTIN_O            1   <- specialized: a C function with one argument
#   ...
```

The specialized names carry the win in their own naming: `LOAD_ATTR_INSTANCE_VALUE` means "skip
the general attribute-resolution machinery — for objects of this class, the value is at a
fixed offset inside the object, so go straight there." `BINARY_OP_ADD_INT` and
`BINARY_OP_SUBTRACT_INT` mean "skip the generic `PyNumber_Add`/`PyNumber_Subtract` dispatch —
both operands are `int`, so do the C-level integer arithmetic directly."
`CALL_BUILTIN_O` calls a C function that takes one argument, such as `abs`, without the general
call setup. A call of a function written in Python gets `CALL_PY_EXACT_ARGS` when the number of
positional arguments is exactly right.

### 6.2 The Inline Cache and the Guard

Every specialized instruction carries an **inline cache** — extra bytes embedded directly in
the instruction stream, sitting immediately after the opcode, that hold what the interpreter
last observed (a cached type, a cached attribute offset, a cached function pointer). On every
single execution of a specialized instruction, before taking the fast path, the interpreter
runs a **guard check**: does the operand actually appearing right now still match what the
inline cache assumed?

A guard check costs a handful of cheap comparisons — typically a type-pointer comparison and,
for attributes, a version number of the class. Every execution of a specialized instruction pays it.
A generic instruction has no guard: it looks up the types and finds the right code each time.
The win is not "no check ever happens again"; the win is "the check is cheap and, when it
passes, the rest of the operation skips the generic dispatch machinery entirely." A guard
failure costs strictly more than the generic path would have: the interpreter discovers the
mismatch, runs the generic implementation for that one call, and counts the miss. Section 6.3 shows
what happens after many misses.

### 6.3 What Happens When the Type Changes

Take one `+` instruction that has seen only integers. Its form is `BINARY_OP_ADD_INT`. Now it gets
two strings. The guard fails, and the general code adds the strings. The result is correct, and the
instruction keeps its form: one odd value does not undo the work.

```python
def add(a, b):
    return a + b                  # one BINARY_OP instruction

for i in range(1_000):
    add(i, i)                     # BINARY_OP_ADD_INT after 2 calls
for s in ["a"] * 1_000:
    add(s, s)                     # 52 misses, then BINARY_OP_ADD_UNICODE
```

CPython counts the misses. After 52 of them, the next execution looks at the types again and picks a
new form. In the example, the 53rd string changes the instruction to `BINARY_OP_ADD_UNICODE`. When
there is no form for the types, the instruction becomes the general `BINARY_OP` again. Then CPython
tries again later, and it waits longer after each failed try. (In 3.11 the warm-up is 8 executions.
The 52 misses are the same in 3.11 to 3.15.)

<!-- clip instruction-rewrites-itself-for-the-type-it-sees -->

A **polymorphic site** is one instruction that keeps seeing more than one type. It gains the least.
If integers and strings alternate, about half of the executions miss, and the instruction changes its
form about every 105 calls. One million additions in a loop took this long on CPython 3.15:

| Values | Time |
|---|---|
| only `int` | 4.6 ms |
| only `float` | 7.8 ms |
| `int` and `float` in turns | 8.8 ms |

So the mixed site still gives correct results at an acceptable speed, but it loses the fast integer
path. A longer warm-up does not help. If such a site is hot, split the values by type first and run
one loop for each type, because then each loop has its own instruction.

### 6.4 Copy-and-Patch, Explained Properly

The experimental JIT (PEP 744) works in three steps:

1. When a loop or a path is hot, CPython translates its specialized bytecode into **micro-operations**.
   This is a small internal language with simpler steps, also called Tier 2 IR.
2. A few **optimization passes** run over the micro-operations. For example, they remove a guard that
   an earlier guard already proved.
3. For each micro-operation there is a small machine-code **template**, which was compiled when CPython
   itself was built. The JIT **copies** the templates one after the other and **patches** the real
   operands into them: a constant, a jump target, a cached attribute offset. Hence "copy-and-patch."

This compiles fast, because no compiler backend such as LLVM runs while your program runs. The price
is that each template was compiled alone. In 3.14 the values between two templates go through memory,
because there is no register allocation for the whole path. A tracing JIT such as PyPy's optimizes
and allocates registers for the whole trace, so its gains can be larger. This is why PEP 744's own text
describes the JIT as "about as fast as the existing specializing interpreter on most platforms".

CPython 3.15 narrows the gap. It records the path that the code really took, does a basic form of
register allocation, and removes more reference-count updates. Its published gain is 7-8% on x86-64
Linux over the standard interpreter.

### 6.5 Telling Whether the JIT (or the Tail-Call Loop) Is Actually Enabled

**For the JIT, `sys._jit` `[3.14]` answers it at runtime.** `sys._jit.is_available()` returns
`True` if the executable was built with JIT support (`--enable-experimental-jit`, or
`--experimental-jit` on Windows); `sys._jit.is_enabled()` returns `True` if it is also switched on
for this process, which the `PYTHON_JIT=0`/`1` environment variable controls at startup; and
`sys._jit.is_active()` reports whether the topmost frame is running JIT code, which the docs
reserve for debugging the JIT itself. The leading underscore matters: `sys._jit` is a CPython
implementation detail, not guaranteed across implementations or versions.

**The tail-call interpreter has no such check.** It is a build-time decision
(`--with-tail-call-interp`, plus the compiler requirement above), and the reliable way to know is
to know how the binary in front of you was built: read the release notes for the specific
distribution (the 3.14 "what's new" build-changes section states Windows and macOS
official binary releases carry JIT support; a Linux distro package, a Docker base image, or a
`uv python install`-managed build may or may not, and that has to be checked against that
build's own notes rather than assumed from the version number alone). CPython 3.14's own docs
add one more detail worth knowing before turning the tail-call interpreter on: *"Enabling
profile-guided optimization is highly recommended when using the new interpreter, as it is the
only configuration that has been tested and validated for improved performance"* — i.e. the
3-5% figure was itself measured on a PGO build, and skipping PGO is an untested configuration.

Free-threading has its own runtime check.
`sys._is_gil_enabled()` — added in 3.13 — returns `True` if the GIL is active and `False` if it
is disabled, which is the one reliable way to confirm from inside a running process whether you
are actually on a `t`-suffixed free-threaded build with the GIL off, versus a normal build that
merely has the free-threading *code paths* compiled in but the GIL still active by default.

### 6.6 `sys.monitoring` `[3.12]` — the Tool-ID Event Model in Depth

[Performance & Profiling §6.8](performance_and_profiling.md) already covers why
`sys.monitoring` (PEP 669) exists and its rough overhead numbers; this section goes into the
API shape itself, because it is what you actually write against when building a tracer.

`sys.monitoring` is organized around **tool IDs** — small integers, 0 through 5, that let
multiple instrumentation tools coexist without colliding. A handful of IDs carry reserved,
conventional meanings so well-behaved tools do not fight over the same slot:

| Constant | Value | Conventional owner |
|---|---|---|
| `sys.monitoring.DEBUGGER_ID` | 0 | Debuggers |
| `sys.monitoring.COVERAGE_ID` | 1 | Coverage tools |
| `sys.monitoring.PROFILER_ID` | 2 | Profilers |
| `sys.monitoring.OPTIMIZER_ID` | 5 | Optimizers |

A tool claims an ID with `use_tool_id(tool_id, name)`, subscribes to specific events with
`set_events(tool_id, event_set)` (a bitwise-OR of constants from `sys.monitoring.events` —
`PY_START`, `PY_RESUME`, `PY_RETURN`, `PY_YIELD`, `CALL`, `LINE`, `INSTRUCTION`, `JUMP`,
`BRANCH_LEFT`/`BRANCH_RIGHT`, `STOP_ITERATION`, `C_RAISE`, `C_RETURN`, `PY_THROW`, `PY_UNWIND`, `RAISE`,
`EXCEPTION_HANDLED`), attaches a Python function to any of them with `register_callback`, and
releases the ID with `free_tool_id` when done:

```python
import sys

TOOL_ID = sys.monitoring.PROFILER_ID
LINE = sys.monitoring.events.LINE

hot_lines: dict[tuple[str, int], int] = {}

def on_line(code: object, line_number: int) -> object:
    key = (code.co_filename, line_number)  # type: ignore[attr-defined]
    hot_lines[key] = hot_lines.get(key, 0) + 1
    # Returning DISABLE turns off future callbacks for THIS specific
    # (code, line) location only — every other monitored location is untouched.
    if hot_lines[key] > 10_000:
        return sys.monitoring.DISABLE
    return sys.monitoring.MISSING

sys.monitoring.use_tool_id(TOOL_ID, "hot-line-sampler")
sys.monitoring.register_callback(TOOL_ID, LINE, on_line)
sys.monitoring.set_events(TOOL_ID, LINE)

# ... run the code under observation ...

sys.monitoring.set_events(TOOL_ID, sys.monitoring.events.NO_EVENTS)
sys.monitoring.free_tool_id(TOOL_ID)
```

The `DISABLE` return value is the mechanism that actually makes this cheap where
`sys.settrace` is not. `sys.settrace` is one global function invoked on essentially every line
of every frame, for as long as tracing is on, with no way to say "stop calling me about this
one line, I've learned everything I need from it." `sys.monitoring` callbacks can retire
themselves **per location** — a specific `(code object, line number)` pair, or a specific call
site — the instant they stop being interesting, while every other monitored location keeps
firing normally. A coverage tool, for instance, only needs to see each line execute *once* to
mark it covered; with `DISABLE` it can turn itself off for every line the moment that line has
fired once, converging toward zero overhead as the run proceeds, which a single global trace
function structurally cannot do.

### 6.7 PEP 799 `[3.15]` — the `profiling` Package and the `profile` Module's Exact Timeline

Python 3.15 introduces a new stdlib package, `profiling`, that reorganizes the profiling
toolchain into two purpose-named submodules:

- **`profiling.tracing`** — the deterministic, call-count-and-cumulative-time profiler; this is
  where `cProfile`'s implementation itself now lives. **`cProfile` is not removed** — it remains
  importable as a backwards-compatible alias to `profiling.tracing`, so existing
  `import cProfile` code keeps working unmodified.
- **`profiling.sampling`** — a statistical sampling profiler, code-named "tachyon," that can
  attach to an already-running process by PID (the same production-safe workflow `py-spy`
  popularized) and explicitly supports free-threaded builds, sampling across threads without
  the GIL serializing what gets observed.

Separately, and this is the detail worth getting exactly right because the wording inverts the
advice: the older, **pure-Python** `profile` module (the one `cProfile` itself was originally
written to replace, predating it in the stdlib) has a **published, staged removal**, not an
immediate one:

| Python version | What happens to `profile` |
|---|---|
| 3.15 | Importing it raises `DeprecationWarning` |
| 3.16 | Every *use* of it raises `DeprecationWarning`, not just the import |
| 3.17 | Removed from the stdlib entirely |

`cProfile` is untouched by this timeline — the schedule above applies only to the older,
slower, pure-Python `profile` module. Confusing the two — treating `cProfile`'s relocation to
`profiling.tracing` as if it were the same event as `profile`'s deprecation — is the exact kind
of one-word (`profile` vs `cProfile`) mistake this section exists to prevent (see Section 10,
Pitfall 5, and Q8 in Section 12).

---

## 7. Real-World Examples

**Free upgrade, no code change.** The most common way teams actually capture the 3.11
specializing-interpreter win is the least glamorous: bump the base image's Python version, run
the existing test and load-test suite, ship. No source line changes, because the specialization
mechanism requires none — it is entirely a property of the interpreter, not the program.

**Most teams do not turn the JIT on.** Because there is no official percentage attached to it,
and because — as Section 6.4 explains — the technique's own structure caps its ceiling below a
tracing JIT's, most production deployments stay on JIT-off builds and treat it as something to
benchmark on their own workload before adopting, not something to enable on the strength of a
version bump.

**A free-threaded build is a dependency audit before it is a performance decision.** As
[the C-extension boundary discussion](performance_and_profiling.md#610-the-cnative-extension-boundary)
already covers, one native dependency that has not declared `Py_mod_gil = Py_MOD_GIL_NOT_USED`
re-enables the GIL for the entire process on import, with a `RuntimeWarning`. A team considering `python3.14t`
in production has to inventory every compiled dependency — ORM drivers, crypto libraries, ML
runtimes — and confirm free-threading support for each before the 5-10% single-thread cost buys
anything at all; skipping that audit is how a team pays the tax and gets none of the payoff.

**A performance-sensitive numeric library benchmarks each toggle independently.** Rather than
turning on the tail-call interpreter, the JIT, and free-threading together and reporting one
combined number, a careful benchmark suite runs the same workload across each build
configuration in isolation, against its own correct baseline, precisely because — as Section
4's closing note says — CPython does not publish (and a team should not assume) that the gains
compose.

---

## 8. Tradeoffs

| Layer | Measured gain (with baseline) | Build cost | Dependency risk | Who it is for |
|---|---|---|---|---|
| Specializing adaptive interpreter [3.11] | ~25% vs 3.10 (official, cumulative) | None — default in every 3.11+ build | None | Everyone; automatic |
| Copy-and-patch JIT [PEP 744, Draft] | No official percentage; PEP text says "about as fast as" the specializing interpreter | Opt-in build flag; Windows/macOS official binaries carry it in 3.14 | Low functional risk, uncertain payoff | Teams benchmarking their own hot loops before adopting |
| Tail-call interpreter [3.14] | 3-5% geomean vs same-compiler, flag-off 3.14 | `--with-tail-call-interp`, Clang 19+ on x86-64/AArch64, or MSVC 18 on Windows x64 [3.15], PGO recommended | Portability: unavailable outside those compiler/arch combinations | Teams building their own CPython who can pin the toolchain |
| Free-threaded build [PEP 779, Final] | -5 to -10% single-thread (a cost, not a gain) | `python3.14t`; every native dependency must opt in | High — one non-opted-in C extension re-enables the GIL globally | CPU-bound, genuinely parallel multi-core workloads after a full dependency audit |

*Reading this table honestly means noticing that only one row is a fact you can bank on for
free — the rest are decisions to make deliberately, each with a cost that has to be paid before
any benefit shows up.*

---

## 9. When to Use / When NOT to Use

**A runtime/build-flag change is the right lever when:**
- You are on Python 3.10 or older and have not yet captured the free, automatic 3.11
  specializing-interpreter win — this one has no downside worth naming.
- Your workload is a genuinely parallel, CPU-bound, multi-core problem, your dependency tree
  has been audited for free-threading support, and you have measured the single-thread penalty
  against the actual concurrency win on your hardware.
- You control your own build toolchain (able to pin Clang 19+ or MSVC 18, run PGO) and pyperformance-style
  benchmarks on your actual workload show the tail-call interpreter or JIT genuinely helps it.

**A build flag is the wrong lever entirely when:**
- The workload is **I/O-bound** — waiting on a network call, a database round trip, a disk
  read. None of the four layers in this file touch wait time; a request spending 95% of its
  latency in a socket read will not be meaningfully faster on any interpreter build, because
  there is almost no interpreter work happening during that wait in the first place.
- **One `O(n^2)` (or worse) algorithm dominates the runtime.** Section 8 of the parent module's
  Amdahl's Law walkthrough applies directly here: a 25% interpreter-wide speedup applied to a
  function whose complexity class is wrong is still the wrong complexity class, just marginally
  cheaper per operation. Fix the algorithm first; an interpreter upgrade is a multiplier on
  whatever complexity class you already have, not a substitute for choosing a better one.
- You cannot control or pin the exact build your production fleet runs. A tail-call or
  JIT-specific gain measured on a developer's Homebrew build tells you nothing reliable about a
  fleet running a different distro's package, built with a different compiler.

---

## 10. Common Pitfalls

### Pitfall 1: Timing a single first call

```python
# BROKEN: one sample, and it is the first call. It contains the warm-up,
# cold CPU caches and any noise of the machine in that moment
import timeit

def dot(a: list[int], b: list[int]) -> int:
    return sum(x * y for x, y in zip(a, b))

a, b = list(range(1000)), list(range(1000))
elapsed = timeit.timeit(lambda: dot(a, b), number=1)
```

```python
# FIX: warm up, repeat, and take the minimum. This is the speed that a
# long-running process has
for _ in range(50):
    dot(a, b)

times = timeit.repeat(lambda: dot(a, b), number=1_000, repeat=5)
print(f"warm: {min(times) / 1_000 * 1e6:.1f}us per call")
# CPython 3.15: first call 29.1us, warm 22.2us
```

The gap here is small because `dot` loops 1,000 times inside one call. Its instructions reach the
specialized form in the second turn of the loop, so most of the first call is already warm. A short
function without a loop is different: its first call runs only the general forms.

First-call time is a real number too. It matters for command-line tools, and it is the wrong number
for a claim about steady speed.

### Pitfall 2: Comparing a 3.13 number to a 3.14 number as though the baseline were shared

```python
# BROKEN: two numbers from two different reports, subtracted as if they
# came from the same experiment
# report A (3.13 release): "JIT is about as fast as the interpreter" (PEP 744 text)
# report B (3.14 release): "tail-call interpreter is 3-5% faster than flag-off 3.14"
# WRONG conclusion: "so 3.14 with both flags is 3-5% faster than the 3.13 JIT baseline"
```

```python
# FIX: state each number against its own named baseline, and stop the
# moment a comparison would require a baseline nobody published
# - 3.11 specializing interpreter: ~25% faster than 3.10 (official, cumulative)
# - 3.14 tail-call interpreter: 3-5% faster than a same-compiler, flag-off 3.14
# - 3.14 JIT: no official percentage
# - 3.15 JIT: 7-8% (x86-64 Linux) or 11-12% (AArch64 macOS) faster, against
#   DIFFERENT baselines from each other
# There is no arithmetic that combines these into "3.14 vs 3.11" or "3.15 vs 3.10."
```

### Pitfall 3: Leaving `cProfile` (or `profiling.tracing`) enabled in production

The general version of this mistake — and the fix — belongs to
[Performance & Profiling §10, Pitfall 3](performance_and_profiling.md), which already covers
the 1.5-3x latency cost of `cProfile`. The interpreter-internals angle this
file adds: a deterministic profiler like `cProfile` instruments *every function call and
return*, which means every profiled call pays both the profiler's own overhead *and* whatever
specialization state existed for that call site before profiling started — you are not
comparing "profiled" against "unprofiled but otherwise identical" dispatch, you are adding a
fixed per-call tax on top of a runtime that was designed to make per-call overhead as close to
zero as possible. `cProfile` uses `sys.monitoring` since 3.12 and still has this cost, because it
subscribes to every call and every return. A tool that needs fewer events pays less (Section 6.6).

### Pitfall 4: Assuming the JIT (or tail-call interpreter) is on because the version supports it

```python
# BROKEN: "we're on Python 3.14, so the JIT is helping our hot path"
# — stated with no build inspection at all
```

```python
# FIX: ask the process. There is a check for the JIT [3.14] and for the GIL
# [3.13], and none for the tail-call interpreter (Section 6.5)
import sys

jit = getattr(sys, "_jit", None)
if jit is None:
    print("JIT: no check before 3.14")
else:
    print(f"JIT: built in {jit.is_available()}, on {jit.is_enabled()}")

gil_status = "unknown (pre-3.13 build)"
if hasattr(sys, "_is_gil_enabled"):
    gil_status = "disabled (free-threaded)" if not sys._is_gil_enabled() else "enabled"
print(f"GIL: {gil_status}")
# For the tail-call interpreter, read the release notes of the distribution
# or the configure log of your own build.
```

### Pitfall 5: Reading a third-party "Python 3.N is X% faster" index as an official CPython figure

Benchmark aggregator sites and blog posts routinely publish a single cumulative percentage per
release — "3.14 is 12% faster than 3.13," or similar. **CPython itself publishes exactly one
such cumulative, version-over-version pyperformance geomean: 3.11 vs 3.10, ~25%.** Every other
"N% faster" headline number in circulation, for 3.12 through 3.15, is a third party's own
aggregation methodology, benchmark selection, and hardware — not a number CPython stands behind
as its official release-to-release comparison. Treat any such figure as "worth investigating on
your own workload," never as citable fact about what CPython shipped, and always ask what
benchmark suite, hardware, and baseline produced it before repeating it.

---

## 11. Technologies & Tools

| Tool | What it is for |
|---|---|
| `dis` | Reads specialized bytecode directly — `dis.dis(fn, adaptive=True)` before and after warm-up is the ground truth for whether specialization actually engaged (Section 6.1) |
| `sys.monitoring` | The modern, per-location-disableable event API (PEP 669) for building a tracer, coverage tool, or debugger — replaces `sys.settrace`/`sys.setprofile` for new instrumentation (Section 6.6) |
| `profiling.sampling` `[3.15]` | Stdlib sampling profiler, code-named "tachyon"; attaches to a running process by PID and supports free-threaded builds (Section 6.7) |
| `pyperf` | The benchmarking library `pyperformance` itself is built on — statistically rigorous timing with warm-up control, the right tool for producing any number in this file's tables |
| `py-spy` | External-process sampling profiler; unaffected by which interpreter-runtime layer is active, since it samples the call stack rather than instrumenting bytecode (covered in depth in the parent module) |
| `memray` | Allocation tracer; relevant here only in that a free-threaded build's memory geometry differs (see [CPython Memory Model](../cpython_memory_model/cpython_memory_model.md)) — not a runtime-dispatch tool |
| `scalene` | CPU/GPU/memory line profiler that distinguishes Python-level from native time — useful for confirming whether a hot line is inside interpreter dispatch or already inside compiled code before reaching for a JIT-or-not question at all |

---

## 12. Interview Questions with Answers

**Q: Why is the time of a single first call a bad measure of CPython 3.11+'s speed?**
**Short:** It is one noisy sample that includes the warm-up and cold caches; a warm, repeated run with the minimum shows the steady speed.

An instruction gets its specialized form after 2 executions (8 in 3.11). A short function without a loop runs only general forms in its first call. A function with a long loop warms up inside that call, so its first call is closer to the steady speed: in Pitfall 1 of Section 10 it is 29.1 us against 22.2 us. In both cases one call is one sample, with cold CPU caches and the noise of the machine. Warm the function up, use `timeit.repeat`, and take the minimum.

**Q: Why does an instruction that sees `int` and `str` in turns gain so little from the specializing interpreter?**
**Short:** Each form fits one type, so about half of the executions fail the type guard and run the general code after the check.

A specialized instruction fits one combination of types, for example `BINARY_OP_ADD_INT`. When types alternate, every second execution fails the guard and runs the general code. After 52 misses CPython picks the form again, so the instruction switches between the `int` form and the `str` form about every 105 calls. More executions do not help. With `int` and `float` in turns, one million additions took 8.8 ms on CPython 3.15, against 4.6 ms for `int` only. If the site is hot, split the values by type and run one loop for each type (Section 6.3).

**Q: What went wrong with the widely-quoted 9-15% figure for CPython 3.14's tail-call interpreter, mechanically — not just "it was wrong"?**
**Short:** The comparison build hit an LLVM 19 tail-duplication code-generation regression that the tail-call build happened to route around, inflating the gap.

The baseline build (flag off) triggered a regression in LLVM 19's tail-duplication limits during code generation, and the tail-call interpreter build — which restructures the dispatch loop into a chain of tail calls — happened to avoid the code shape that triggers that regression, so most of the measured 9-15% gap was actually the *baseline* running slower than it should have, not the treatment running faster. Once a baseline that controls for the regression was used, the honest gain dropped to 1-5%, matching CPython's own eventually-published 3-5% geomean; the parent module's Pitfall 6 covers the same episode as a benchmarking-methodology lesson, and the mechanism here is what made that methodology lesson concrete rather than abstract.

**Q: How do you honestly answer "is Python 3.14 faster than 3.11" in an interview?**
**Short:** There is no official cumulative figure comparing them directly, so the honest answer decomposes it by named, separately-baselined change instead.

CPython publishes exactly one official cumulative pyperformance geomean, 3.11 vs 3.10 at roughly 25%, and no official 3.12-through-3.15 cumulative figure exists that a 3.14-vs-3.11 comparison could even be built from without inventing an unpublished number. The honest answer names each independently-measured change and its own baseline — the 3.11 specializing interpreter's 25% vs 3.10, the 3.14 tail-call interpreter's 3-5% vs a same-compiler flag-off 3.14, and the fact that the 3.14 JIT carries no official percentage at all — and states plainly that CPython has not published the arithmetic to combine them into one 3.14-vs-3.11 number. Reciting a third-party aggregator's headline percentage instead is the wrong move (Section 10, Pitfall 5).

**Q: Why is it a mistake to assume the JIT is active just because you're running Python 3.14?**
**Short:** The JIT is a build-time option that is also toggled per process, so the version says nothing; check `sys._jit.is_available()` and `sys._jit.is_enabled()`.

The experimental JIT (PEP 744) is compiled in with a build-time configure flag; official Windows and macOS binary releases carry it starting in 3.14, but a Linux distribution package, a container base image, or a self-built interpreter may not, and the version number alone cannot tell you which. Even a JIT-capable build can run with it off, because `PYTHON_JIT=0`/`1` decides at startup. Ask the process instead: `sys._jit.is_available()` says whether the build supports the JIT and `sys._jit.is_enabled()` says whether this process turned it on (both `[3.14]`, a CPython implementation detail, Section 6.5). The tail-call interpreter has no runtime check; for it, the build's release notes or configure log are the only source.

**Q: What actually is "specialization" at the bytecode level, as a mechanism rather than a name?**
**Short:** CPython rewrites one bytecode instruction in place to a variant for the operand types that it sees there, with a cheap check in front.

Each bytecode instruction carries an adaptive counter and, once specialized, an inline cache holding what was last observed at that exact call site — a type, an attribute offset, a callee pointer. After 2 executions (8 in 3.11), the interpreter replaces the generic opcode with a specialized variant (`LOAD_ATTR` to `LOAD_ATTR_INSTANCE_VALUE`, `BINARY_OP` to `BINARY_OP_ADD_INT`, `CALL` to `CALL_PY_EXACT_ARGS`, `COMPARE_OP` to `COMPARE_OP_INT`) that checks a cheap guard and then takes a fast, type-specific C code path instead of the fully generic dispatch. This is per instruction site, not per function — a single function can have some instructions specialized and others still generic depending on which ones saw stable types.

**Q: What does the inline cache and guard actually check on every execution of a specialized instruction, and what does a guard failure cost?**
**Short:** The guard is a cheap type or version check on every execution; when it fails, the general code runs for that one call and the miss is counted.

A specialized instruction carries an inline cache — extra bytes in the instruction stream holding what was last observed there, such as a cached type or a cached attribute offset — and on every execution, before taking the fast path, the interpreter runs a guard: a cheap comparison confirming the current operand still matches what the cache assumed. Every execution of the specialized form pays this check; when it passes, the rest of the operation skips generic dispatch entirely, and that is the entire win. When it fails, the interpreter runs the generic implementation for that call, so this call costs a little more than the generic form alone. The form stays. After 52 misses, the next execution looks at the types again and picks a new form, or the generic one.

**Q: What is copy-and-patch, and what does it give up compared to a full tracing JIT?**
**Short:** Copy-and-patch joins pre-built machine-code templates and patches in the operands; it gives up a compiler backend that optimizes the whole trace.

CPython's JIT translates a hot path into micro-operations and runs a few small optimization passes over them, for example to remove a guard that is already proved. Then it copies one pre-compiled machine-code template for each micro-operation and patches in the actual operands. No compiler backend runs in your process, so compilation is fast. The price is that each template was compiled alone. In 3.14, values pass between templates through memory, because there is no register allocation for the whole path; 3.15 adds a basic form. A tracing JIT such as PyPy's optimizes the whole trace as one unit, so it can win more (Section 6.4).

**Q: Why does the 3.14 JIT sometimes measure slower than the plain interpreter, and why did CPython still ship it?**
**Short:** Its light optimization puts it close to the specializing interpreter, so the workload and the C compiler of the build decide which one is faster.

Because the 3.14 JIT joins templates that were compiled one by one and optimizes little across them, its speed is close to the specializing adaptive interpreter's own — PEP 744's text describes it as "about as fast as the existing specializing interpreter on most platforms" at the time it was written — and small differences in which C compiler built a given binary can land the JIT build on either side of that line, occasionally slower. CPython shipped it as opt-in and experimental specifically because of this: it lets the technique mature and be benchmarked in the wild without making it the default configuration before it clears the bar (roughly a 5% win on a popular platform) the PEP itself sets for graduating out of experimental status.

**Q: What is the CPython 3.14 tail-call interpreter's official speedup number, and what exactly is its baseline?**
**Short:** A geometric mean of 3-5%, measured against a Clang-19 build of 3.14 with the same flags except the tail-call interpreter itself.

CPython's own "what's new" text states it verbatim: "a geometric mean of 3-5% faster on the standard pyperformance benchmark suite... The baseline is Python 3.14 built with Clang 19, without this new interpreter." The comparison is deliberately same-version, same-compiler, single-variable — the one thing that differs is the `--with-tail-call-interp` flag itself — which is exactly what makes this number trustworthy where the earlier, informally-circulated 9-15% figure was not, because that one compared builds that differed by more than the flag under test.

**Q: What does the documented 5-10% free-threading single-thread penalty actually cost, mechanically?**
**Short:** It is the price of making reference counting thread-safe without a global lock, paid by every single-threaded call regardless of concurrency.

CPython's "what's new" text for 3.14 states it directly: "the performance penalty on single-threaded code in free-threaded mode is now roughly 5-10%, depending on the platform and C compiler used." The free-threaded build replaces the GIL-protected, simple reference-count increment/decrement with a scheme that must remain correct when multiple threads touch the same object concurrently — biased, thread-local/shared reference counting, covered in [CPython Memory Model](../cpython_memory_model/cpython_memory_model.md) — and that extra bookkeeping is paid on every object touch, whether or not any other thread is actually running at the time. It is a tax on the mechanism being safe, not a tax on actual contention.

**Q: When should a tool builder reach for `sys.monitoring` instead of `sys.settrace`, and what makes `sys.monitoring` structurally cheaper rather than just "less overhead in practice"?**
**Short:** sys.monitoring lets a callback disable itself per code location, while sys.settrace is one global function with no way to narrow its own scope.

`sys.settrace` installs a single global trace function that CPython must consult on essentially every line of every frame for as long as tracing stays on, forcing every traced frame out of its specialized fast paths — there is no way for the trace function to say "stop calling me about this particular line, I already know what I need." `sys.monitoring` (PEP 669) is organized around tool IDs and per-event subscriptions, and a registered callback can return the `DISABLE` sentinel to retire itself for one specific `(code, location)` pair while every other monitored location keeps firing — a coverage tool, for instance, can disable itself for a line the instant that line has executed once, converging toward zero overhead as a run proceeds, which is a scoping capability `sys.settrace` structurally does not have (Section 6.6).

**Q: PEP 799 reorganizes profiling in Python 3.15 — what happens to `cProfile`, and what happens to the separate `profile` module, and why does confusing the two matter?**
**Short:** cProfile relocates to profiling.tracing and stays as a working alias, while the older pure-Python profile module is deprecated on a staged three-release timeline to removal.

`cProfile`'s implementation moves to the new `profiling.tracing` submodule, but `cProfile` itself remains importable as a backwards-compatible alias — existing code is unaffected. The separate, older, pure-Python `profile` module follows a different and much harsher path: importing it raises `DeprecationWarning` starting in 3.15, every use of it (not just the import) raises `DeprecationWarning` starting in 3.16, and it is removed from the stdlib entirely in 3.17. Conflating the two — treating `cProfile`'s relocation as though it carried `profile`'s removal timeline — inverts the advice: it wrongly tells a team to migrate off a tool (`cProfile`) that was not removed, while potentially missing the real deadline on the tool (`profile`) that actually was.

**Q: Are the specializing interpreter, the JIT, the tail-call interpreter, and free-threading combinable in one build, and what can you claim about a build that combines them?**
**Short:** They can be combined as build flags since each touches a different subsystem, but no official CPython benchmark covers any combined configuration.

The specializing interpreter is always on and cannot be disabled independently; the tail-call interpreter, the JIT, and free-threading are each a separate configure-time choice, and nothing structurally prevents selecting more than one at once, since they modify different subsystems — dispatch-loop shape, optional trace compilation, and reference-count representation, respectively. What you cannot claim is that their individually-published percentages add or multiply in a combined build: CPython has not published a benchmark for any such combination, so a report describing a build with several of these flags together should state only what was actually measured on that exact build, not an inferred composite of the separate official figures.

**Q: Why does "pin and report the exact interpreter build" matter more here than it would for an ordinary application-level benchmark?**
**Short:** Every number in this file depends on a build-time flag or compiler version, so an unpinned build makes the comparison meaningless before any code runs.

An ordinary application benchmark mainly needs to hold the code under test constant; the four layers in this file each depend on a decision made when the interpreter binary itself was compiled — which compiler and version built it, whether `--with-tail-call-interp` or `--enable-experimental-jit` were passed, whether it is a `t`-suffixed free-threaded build — none of which is visible in the source code being run and, as Section 6.5 covers, some of which is not even visible at runtime through any documented API. Two developers running what looks like "the same benchmark on the same Python version" can get meaningfully different numbers purely from a different distribution's build choices, which is why a credible benchmark report names the exact build (version, compiler, configure flags) alongside the numbers, not just the Python version string.

---

## 13. Best Practices

**Always measure warm, never cold, when the claim is about interpreter behavior.** Warm the
call site up past the specialization threshold before timing it — a cold measurement answers a
different question (startup cost) that this file's numbers do not address.

**State the baseline every time you state a percentage.** "25% faster" is not a complete
sentence in this domain; "25% faster than 3.10, per CPython's official pyperformance figure" is.
Section 12's Q&As model this pattern deliberately — copy it.

**Pin and report the exact interpreter build in every benchmark report** — version, C compiler
and version, and which of the three build-time flags (tail-call interpreter, JIT, free-
threading) were active. Given how much of this file's material lives at the build-flag layer,
"Python 3.14" alone is not enough information to reproduce a result.

**Never quote a cumulative speedup that CPython did not publish.** If a specific release's
overall speedup versus a specific other release is not one of the numbers named in this file's
Section 1 and Section 6.7 — verified against `docs.python.org`'s own "what's new" pages and
`blog.python.org` — do not state it as CPython's own figure, however common the number is in
circulation elsewhere.

**Treat a free-threaded build as a dependency decision before a performance decision.** Audit
every compiled dependency for `Py_mod_gil` support before adopting `python3.14t`, and budget for
the documented 5-10% single-thread cost regardless of how the audit turns out — it is paid
whether or not the workload ends up genuinely parallel.

**Reach for `sys.monitoring`, not `sys.settrace`, for any new instrumentation.** `cProfile` (since
3.12) and `line_profiler` (since 5.0) use it already. The per-location `DISABLE` capability is a structural advantage, not just a smaller constant
factor.

---

## 14. Case Study

### The Regression That Was a Benchmark Bug

**Scenario.** A platform team upgrades a latency-sensitive batch-scoring service from Python
3.13 to 3.14, expecting the free interpreter improvements this file describes. Their nightly
performance-regression job — which runs a fixed benchmark script against a fixed input file and
compares the result to a stored baseline — reports the new build **11% slower**. The team
opens an incident, because the immediate assumption is that Python 3.14 itself regressed.

**Step 1 — check the measurement.** The on-call engineer reads the commands of the CI job. The script
imports the module, times **one call** of the scoring function on the real input, and exits. The
function loops over the batch, so most of its instructions do warm up inside that call. But one call
is one sample. It contains the first-call work and every disturbance on the shared CI machine. When
the engineer runs the same image ten times, the numbers spread by several percent. So part of the 11%
can be noise, but not all of it.

**Step 2 — check the build, not just the version.** The engineer compares the Dockerfiles of the two
CI images. The 3.13 image uses the standard `python:3.13-slim` base, which is built with
profile-guided optimization (PGO). For the 3.14 image, a different engineer compiled CPython from
source with Clang 19 and `--with-tail-call-interp`, to get the new interpreter. The command did not
have `--enable-optimizations`, so this build has no PGO. The CPython docs call PGO "the only
configuration that has been tested and validated for improved performance" for this interpreter
(Section 6.5). So the two images differ in more than the Python version. The compiler (the official
image uses GCC), the interpreter loop, PGO and link-time optimization (LTO) differ too. This is the
"benchmark that measured the compiler, not the change" failure of the parent module's Pitfall 6.

**Step 3 — isolate the variables and re-measure correctly.**

```python
# BROKEN: one sample, and two builds that differ in more than the Python version
import time

start = time.time()
result = score_batch(real_input)          # one call, no warm-up
elapsed = time.time() - start              # wall-clock, not timeit
print(f"{elapsed:.3f}s")
```

```python
# FIX: warm up, repeat, take the minimum, and change one variable per run
import timeit

# Run 1: 3.13, Clang 19, PGO, tail-call interpreter OFF
# Run 2: 3.14, Clang 19, PGO, tail-call interpreter OFF  (only the version changed)
# Run 3: 3.14, Clang 19, PGO, tail-call interpreter ON   (only the flag changed)
for _ in range(50):
    score_batch(real_input)

times = timeit.repeat(lambda: score_batch(real_input), repeat=7, number=20)
print(f"steady-state min: {min(times)/20*1000:.2f}ms")
```

**Corrected result.** Run 2 against run 1 shows no regression from the version. Run 3 against run 2 is
in CPython's published 3-5% band. The "11% slower" came from
the build (another compiler, no PGO, no LTO) and from a single sample.

**Root cause and fix.** The regression was in the benchmark and in the image, not in Python 3.14. The
team changes three things. The benchmark warms up and repeats. Each stored baseline carries the
compiler, its version and the build flags. A new Python version and a new build flag are two separate
changes with two separate measurements.

**Key lessons.**
1. A performance regression report is a claim about a measurement before it is a claim about the
   interpreter — check the benchmark's own methodology (one sample or many, one variable or more)
   before opening an incident against a CPython release.
2. "We upgraded Python" is not automatically a single-variable change — a base-image switch can
   bring in another compiler and another build flag, and lose PGO and LTO at the same time.
3. Every claim in this file's tables came from a benchmark that pinned its toolchain and
   controlled for warm-up; a production regression job that does neither will eventually produce
   a false alarm shaped exactly like this one.
