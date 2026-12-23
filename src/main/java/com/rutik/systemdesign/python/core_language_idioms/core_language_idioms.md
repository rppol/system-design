# Core Language Idioms

## 1. Concept Overview

Python's core language idioms are the idiomatic patterns that distinguish fluent Python from code that merely runs. They cover identity versus equality, how Python evaluates truthiness, two competing philosophies for handling preconditions (EAFP and LBYL), comprehension expressions and their scoping rules, extended unpacking, the walrus assignment operator [3.8], and structural pattern matching [3.10].

Mastering these idioms has three concrete payoffs. First, they produce shorter code with fewer intermediate variables. Second, they expose the CPython object model — understanding why `a is b` can be `False` when both names hold `5000` tells you far more about Python internals than any textbook summary. Third, interviewers at every level test these patterns directly: the mutable-default-argument trap alone has ended more senior Python interviews than any algorithmic problem.

---

## 2. Intuition

> Python idioms are the traffic laws of the language: you *can* drive on the wrong side of the road and sometimes arrive safely, but you will surprise every other driver and eventually crash.

**Mental model.** Think of the Python object model as a graph of boxes (objects in memory) connected by named arrows (references). `is` asks "do two arrows point to the same box?" while `==` asks "do the contents of the two boxes look the same?" Truthiness is a Boolean lens applied to any box: Python calls the box's `__bool__` method (or `__len__` as a fallback) to decide. Every idiom in this module is an application of that object-graph mental model.

**Why it matters.** Senior Python engineers are expected to write code that other senior engineers can read without stopping. Non-idiomatic code — `if len(mylist) > 0:`, `if mylist == []:`, `if x != None:` — signals unfamiliarity with the language even when it produces the correct result. In a FastAPI codebase, these patterns appear in request validators, dependency functions, middleware, and background tasks. Idiomatic code also tends to be faster: CPython optimises truthiness checks and EAFP paths in ways that explicit length comparisons bypass.

**Key insight.** The mutable-default-argument trap, the integer cache, string interning, and comprehension scoping are not bugs — they are direct consequences of how CPython manages objects. Understanding the object model explains all of them at once rather than requiring four separate memorised rules.

---

## 3. Core Principles

**Identity vs equality.** `is` tests that two references point to the same object in memory (compares `id()`). `==` calls `__eq__`, which may return `True` for distinct objects with equal contents. Use `is` only for singletons: `None`, `True`, `False`, and enum members. Never use `is` to compare strings, integers outside the cached range, or any user-defined value.

**Truthiness.** Python evaluates any object as Boolean by calling `__bool__` first; if absent, it calls `__len__` and treats 0 as `False`. The canonical falsy values are: `None`, `False`, `0`, `0.0`, `0j`, `""`, `b""`, `[]`, `()`, `{}`, `set()`, `frozenset()`, and any object whose `__bool__` returns `False` or whose `__len__` returns `0`. Everything else is truthy. `is not None` is preferred over `!= None` because `__eq__` can be overridden; `is not` cannot.

**EAFP (Easier to Ask Forgiveness than Permission).** Python's preferred style: attempt the operation and catch exceptions when it fails. EAFP is faster when success is the common case because it eliminates a redundant lookup. It also avoids TOCTOU (time-of-check/time-of-use) race conditions present in LBYL code.

**LBYL (Look Before You Leap).** Check a precondition before performing the action. LBYL is appropriate when failure is common (the check is cheaper than the failed operation) or when the operation has irreversible side effects.

**Comprehension scoping.** In Python 3, list, dict, set comprehensions and generator expressions each create their own scope. The iteration variable does not leak into the enclosing scope. This is different from Python 2 behaviour and from plain `for` loops.

**`is not None` idiom.** Always write `if value is not None:` not `if value != None:`. The latter can be silently overridden by a custom `__eq__`. The former is guaranteed to be a pure identity test.

---

## 4. Types / Architectures / Strategies

**Identity checks — singleton pattern.**
Use `is` / `is not` exclusively for: `None`, `True`, `False`, sentinel objects, and enum members. These are guaranteed singletons by the CPython runtime.

**Truthiness patterns — three tiers.**
- Built-in containers: empty means falsy, non-empty means truthy.
- Numeric types: zero is falsy.
- Custom classes: implement `__bool__` for semantic Boolean; fall back to `__len__` for sized containers.

**EAFP strategy.**
Wrap the operation in `try/except`. Catch the specific exception type, not `Exception` or bare `except`. Re-raise unexpected exceptions. EAFP is the dominant style in the standard library.

**LBYL strategy.**
Check membership, type, or attribute existence before accessing. Appropriate for UI input validation, CLI argument checking, and cases where the failure branch is more common than the success branch.

**Comprehension variants.**
- List comprehension: `[expr for x in it if cond]` — eagerly evaluates, returns `list`.
- Generator expression: `(expr for x in it if cond)` — lazy, returns `generator`; use when consuming once or piping to a function.
- Dict comprehension: `{k: v for k, v in pairs}`.
- Set comprehension: `{expr for x in it}`.

**Unpacking strategies.**
- Simple: `a, b = b, a`.
- Starred left: `first, *rest = items`.
- Starred right: `*init, last = items`.
- Interior discard: `a, *_, b = items`.

**Parameter-ordering grammar — `/` and `*`.**
The full signature grammar is `def f(pos_only, /, standard, *, kw_only):`, and it has three
regions. Everything before a bare `/` [3.8, PEP 570] is **positional-only** — the caller
cannot pass it by keyword, so a library author is free to rename that parameter in a later
release without breaking any caller, and `**kwargs` can safely accept a key that would
otherwise collide with the parameter's name. Between `/` and `*` is the **standard** region,
callable either way — the default for every parameter that has neither marker. Everything
after a bare `*` (Python 3.0, PEP 3102) is **keyword-only** — the caller must name it, which
kills the boolean-trap call site `f(data, True, False)` in favour of a self-documenting
`f(data, strict=True, cache=False)`. Many C-implemented builtins have always been
positional-only (`len(obj)` rejects `len(obj=x)`); `/` lets ordinary Python functions declare
the same contract. Both markers show up literally in `help()` output and in stdlib
signatures — `help(len)` prints `len(obj, /)`.

```python
def f(a, /, b, *, c):
    return a, b, c

f(1, 2, c=3)        # OK — a positional, b either way, c keyword
f(a=1, b=2, c=3)    # TypeError: f() got some positional-only arguments
                     #            passed as keyword arguments: 'a'
f(1, 2, 3)           # TypeError: f() takes 2 positional arguments but 3 were given
```

**Walrus `:=` [3.8].**
Assigns and returns a value in a single expression. Primary use cases: eliminating double computation in `while` loops, `if` conditions, and comprehension filters.

**`match`/`case` [3.10].**
Structural pattern matching. Four pattern kinds: literal, capture, class (with attribute matching), sequence. Supports OR patterns (`|`) and guard clauses (`if`). Not a dict dispatch replacement — it is a destructuring mechanism.

---

## 5. Architecture Diagrams

### CPython Object Model — `is` vs `==`

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph sameBox["Same object: is and == both True"]
        direction LR
        refA(["Reference a"]) --> objSame((Object))
        refB(["Reference b"]) --> objSame
    end

    subgraph diffBox["Different objects: == True, is False"]
        direction LR
        refC(["Reference c"]) --> objC((Object 1))
        refD(["Reference d"]) --> objD((Object 2))
    end

    objSame --> outcome1(["is True<br/>== True"])
    objC --> outcome2(("is False<br/>== True"))
    objD --> outcome2

    class refA,refB,refC,refD io
    class objSame,objC,objD base
    class outcome1 train
    class outcome2 lossN
```
*Two references to the same object make both `is` and `==` true; two distinct objects with equal contents make `==` true but `is` false — that second case is the trap a naive `is` comparison falls into.*

### Truthiness Evaluation Chain

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["bool of x"]) --> hasBool{"__bool__ defined?"}
    hasBool -->|"yes"| boolResult(["True or False"])
    hasBool -->|"no"| hasLen{"__len__ defined?"}
    hasLen -->|"yes"| lenResult{"len is 0?"}
    lenResult -->|"yes"| falseResult(["False"])
    lenResult -->|"no"| trueResult1(["True"])
    hasLen -->|"no"| trueResult2(["True by default<br/>object exists"])

    class start io
    class hasBool,hasLen,lenResult mathOp
    class boolResult base
    class trueResult1,trueResult2 train
    class falseResult mathOp
```
*`bool(x)` tries `__bool__` first; if that protocol is absent it falls back to `__len__` (zero is falsy); if neither is defined the object is truthy by default.*

### EAFP vs LBYL Decision Tree

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    q{"Is success common?"} -->|"yes"| eafp(["EAFP<br/>try / except<br/>faster happy path"])
    q -->|"no"| lbyl(["LBYL<br/>check first, then act<br/>cheaper when it often fails"])

    class q mathOp
    class eafp train
    class lbyl frozen
```
*Choose EAFP when success is the common case — the exception-free happy path costs almost nothing in CPython; choose LBYL when failure is common or the operation is irreversible (Section 6.3 quantifies both).*

### Comprehension Scope Isolation (Python 3)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    outerBefore(["outer scope<br/>i = 10"]) --> barrier{"comprehension<br/>isolated names"}
    barrier --> innerI(["local i<br/>0, 1, 2"])
    innerI --> resultList(["result<br/>0, 2, 4"])
    barrier -.->|"i does not leak"| outerAfter(["outer scope<br/>i = 10 still"])

    class outerBefore,outerAfter io
    class barrier mathOp
    class innerI req
    class resultList train
```
*The comprehension's names are isolated: the `i` inside `[i*2 for i in range(3)]` never touches the outer `i`, so the outer scope's value survives unchanged — unlike a plain `for` loop, whose variable does leak into the enclosing scope. Since 3.12 (PEP 709) that isolation is enforced by the compiler inlining the comprehension rather than by a nested frame; generator expressions still get a real frame (Section 6.4).*

### `match`/`case` Routing by Shape [3.10]

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    value(["match value"]) --> router{"structural shape?"}
    router -->|"exact value"| literal(["literal<br/>case 404"])
    router -->|"any value"| capture(["capture<br/>case x"])
    router -->|"type + attrs"| classP(["class pattern<br/>type + attributes"])
    router -->|"tuple or list"| sequence(["sequence<br/>case x, y"])
    router -->|"alternatives"| orPat(["OR pattern<br/>200 or 201"])
    router -->|"extra check"| guard(["guard clause<br/>case n if positive"])

    class value io
    class router,guard mathOp
    class literal,capture,classP,sequence,orPat train
```
*`match`/`case` [3.10] routes one value to a branch by structural shape — literal, capture, class, or sequence pattern — with OR patterns and guard clauses layering extra logic on top; this is destructuring, not the O(1) key lookup of a dict dispatch (Section 6.7).*

---

## 6. How It Works — Detailed Mechanics

### 6.1 `is` vs `==` and the CPython integer cache

CPython caches small integers as singletons at startup: **-5 to 1024** on 3.15, and -5 to 256 up to 3.14. Any reference to these values within a single interpreter session will point to the same object.

```python
# Small integers — cached
a = 100
b = 100
print(a is b)   # True  — same cached object

# Large integers — NOT cached
a = 5000
b = 5000
print(a is b)   # False when each line is typed on its own in the REPL
                # (True inside one script: the compiler shares equal constants)
print(a == b)   # True  — values are equal

# Singletons — always use `is`
x: int | None = None
if x is None:          # correct
    pass
if x == None:          # wrong — __eq__ can be overridden
    pass
```

String interning: CPython interns string literals that look like identifiers (no spaces, no special chars) at compile time. Do not rely on this for equality checks.

```python
s1 = "hello"
s2 = "hello"
print(s1 is s2)   # True — interned at compile time (implementation detail)

s3 = "hello world"
s4 = "hello world"
print(s3 is s4)   # False in general — spaces prevent interning
print(s3 == s4)   # True — always use == for string equality
```

**Read it like this.** "CPython 3.15 builds 1,030 integers when it starts up and hands out the same ones
forever; ask for any other value and you can get a fresh object every time." `is` is not testing the
number — it is testing whether you happened to land inside that prebuilt table.

| Symbol | What it is |
|---|---|
| `-5` | Bottom of the cache. Negative because `-1` is a ubiquitous sentinel and `-2`..`-5` are cheap |
| `1024` | Top of the cache on 3.15. Up to 3.14 the top is `256` |
| `1024 - (-5) + 1` | Count of preallocated singletons: 1,030 objects, built once at interpreter startup |
| `28 bytes` | Size of one small CPython `int` object, so the whole table costs `1,030 x 28` = 28,840 bytes |
| `1025` | The first value above the top, so the smallest positive integer where `is` can give `False` |

**Walk one example.** Follow two identical assignments across the boundary:

```
  a = 1024 ; b = 1024                    a = 1025 ; b = 1025
  ------------------------              ------------------------
  1024 is inside [-5, 1024]              1025 is outside [-5, 1024]
  both names bind the SAME               each literal may allocate
  cached object                          its OWN 28-byte int
  a is b  ->  True                       a is b  ->  False
  a == b  ->  True                       a == b  ->  True

  the only thing that changed between the two columns is +1
```

The lesson is not "remember 1024". It is that **`is` on integers reports an allocation accident, not
a value**, and the accident is doubly slippery because the compiler also shares equal constants
inside one module, so `a is b` for `1025` can print `True` when both literals sit in one file
and `False` when they sit in two. The cache is a memory optimisation (28,840 bytes buys you every small
loop counter, list index, and small tally in the program); it was never an equality guarantee. Use
`==` for every numeric comparison and reserve `is` for `None`, `True`, `False`, and sentinels you
created yourself.

### 6.2 Truthiness deep dive

```python
from collections import Counter

# __bool__ delegation
class BankAccount:
    def __init__(self, balance: float) -> None:
        self.balance = balance

    def __bool__(self) -> bool:
        return self.balance > 0.0

acc = BankAccount(0.0)
print(bool(acc))   # False
if acc:
    print("account has funds")   # skipped

# Counter is falsy when empty
c: Counter[str] = Counter()
if not c:
    print("no counts yet")   # prints

c.update(["a", "b"])
if c:
    print("has counts")   # prints

# Prefer truthiness over explicit length check
items = [1, 2, 3]
if items:                      # idiomatic — calls __bool__ → __len__
    pass
if len(items) > 0:             # works but verbose
    pass
```

### 6.3 EAFP vs LBYL

```python
import os

# LBYL — check then act (race condition: file could be deleted between check and open)
def read_config_lbyl(path: str) -> str:
    if os.path.exists(path):          # check
        with open(path) as f:         # act
            return f.read()
    return ""

# EAFP — attempt then handle (no race condition window)
def read_config_eafp(path: str) -> str:
    try:
        with open(path) as f:
            return f.read()
    except FileNotFoundError:
        return ""

# Illustrative cost model (an ordering that holds; absolute numbers are I/O- and
# machine-dependent, so measure your own before quoting these):
# EAFP when file exists:    ~1.2 µs  (no check overhead)
# LBYL when file exists:    ~2.1 µs  (stat() syscall + open)
# EAFP when file missing:   ~5.0 µs  (a failed open() syscall -- NOT the exception:
#                                     raise+catch itself is well under 1 µs)
# LBYL when file missing:   ~1.8 µs  (stat() cheap failure)
# → use EAFP when success is the common case; see the break-even solved below
```

```mermaid
xychart-beta
    title "EAFP vs LBYL: cost by outcome (rough CPython µs)"
    x-axis ["EAFP: exists", "LBYL: exists", "EAFP: missing", "LBYL: missing"]
    y-axis "Time (microseconds)" 0 --> 6
    bar [1.2, 2.1, 5.0, 1.8]
```
*When the file usually exists, EAFP's happy path (~1.2 µs) beats LBYL's stat-then-open (~2.1 µs); the crossover flips when the file is usually missing, where LBYL's cheap failed check (~1.8 µs) beats EAFP's ~5.0 µs failed `open()`. This is the numeric case for using EAFP only when success is common (Section 9).*

**What this actually says.** "Neither style is faster; each is faster at a different success rate, so
the only honest comparison is a weighted average." The four bars above are two pairs, and what you
actually pay is each pair blended by how often your calls succeed.

| Symbol | What it is |
|---|---|
| `p` | Probability a call succeeds — the file exists, the key is present, the attribute is there |
| `1 - p` | Probability it fails and the failure path is taken |
| `E_eafp` | `1.2p + 5.0(1-p)` = `5.0 - 3.8p`. Steep line: the failed `open()` is the expensive term |
| `E_lbyl` | `2.1p + 1.8(1-p)` = `1.8 + 0.3p`. Nearly flat: LBYL pays its check either way |
| break-even | The `p` where the two lines cross — solve `5.0 - 3.8p = 1.8 + 0.3p` |

**Walk one example.** Solve for the crossing, then sample the curve on both sides:

```
  5.0 - 3.8p = 1.8 + 0.3p
  5.0 - 1.8  = 0.3p + 3.8p
  3.2        = 4.1p
  p          = 3.2 / 4.1 = 0.7805        break-even at about 78% success

    p        E_eafp    E_lbyl    winner
  0.50        3.100     1.950    LBYL   (EAFP costs 59% more)
  0.70        2.340     2.010    LBYL   (still LBYL, at 70%)
  0.78        2.036     2.034    tied
  0.90        1.580     2.070    EAFP
  0.99        1.238     2.097    EAFP   (EAFP costs 41% less)
```

**What "common" means here.** Section 9 says to use EAFP when the operation succeeds "the majority of
the time". As a *performance* rule against these four numbers, 50% is too low: with a 5.0 µs failure
path against a 1.8 µs one, EAFP does not pull ahead until roughly `p = 0.78`, and at exactly 50% it
is 59% *slower*. Between 50% and 78% the two styles stay within 1.15 µs of each other, so the
difference rarely matters in practice: at that scale neither is your bottleneck.

That is also why the guidance should not be read as a stopwatch rule. The durable arguments for EAFP
are that it closes the TOCTOU race window LBYL leaves open between the check and the act, and that
it does not double the work of the lookup. Those hold at every value of `p`. Reach for LBYL when
failure is genuinely common, when the operation is irreversible, or when you need to report which
precondition failed — not because of a microsecond count.

### 6.4 Comprehensions and generator expressions

```python
# List comprehension — eager, returns list
squares: list[int] = [x**2 for x in range(10)]

# Generator expression — lazy, returns generator; no square brackets
squares_gen = (x**2 for x in range(10))
total = sum(x**2 for x in range(10))   # no extra parens needed inside function call

# Dict comprehension
word_lengths: dict[str, int] = {word: len(word) for word in ["apple", "fig", "mango"]}

# Set comprehension
unique_lengths: set[int] = {len(word) for word in ["apple", "fig", "mango"]}

# Comprehension scope — variable does NOT leak in Python 3
i = 99
result = [i * 2 for i in range(5)]
print(i)   # 99 — outer i unchanged; comprehension has its own scope

# Walrus in comprehension filter — compute once, use twice
import re
data = ["  hello  ", "  ", "world  ", ""]
cleaned = [c for s in data if (c := s.strip())]
print(cleaned)   # ['hello', 'world']

# Nested comprehension (matrix transpose)
matrix = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
transposed = [[row[i] for row in matrix] for i in range(3)]

# Unpacking in comprehensions [3.15] (PEP 798): the flatten idiom
lists = [[1, 2], [3, 4], [5]]
flat = [*L for L in lists]                  # [1, 2, 3, 4, 5]; same as [x for L in lists for x in L]
merged = {**d for d in [{"a": 1}, {"b": 2}, {"a": 3}]}   # {'a': 3, 'b': 2}; later keys win
lazy = (*L for L in lists)                  # generator form; async genexps accept it too
```

Before 3.15 the same results need the two-`for` nested comprehension, whose clause order reads
backwards to most people, or `itertools.chain.from_iterable(lists)`. Both still work and are the
spelling to use when the code must run on 3.14 or earlier.

**Scope isolation is not the same thing as a separate frame [3.12].** The usual explanation for
"the loop variable does not leak" is "the comprehension runs in its own function frame". That was
literally true through 3.11, and PEP 709 changed the implementation in 3.12: list, dict and set
comprehensions are now **inlined** into the enclosing function, with no nested code object and no
function call per comprehension. The *semantics* are unchanged — the iteration variable is still
isolated and still does not leak — but the mechanism is now compiler-managed name isolation rather
than a real frame. You can see the difference directly:

```python
def f(n):
    return [x * 2 for x in range(n)]

def g(n):
    return list(x * 2 for x in range(n))

print([c.co_name for c in f.__code__.co_consts if hasattr(c, "co_name")])
# []            <- 3.12+: inlined, no nested code object at all
print([c.co_name for c in g.__code__.co_consts if hasattr(c, "co_name")])
# ['<genexpr>'] <- generator expressions are NOT inlined; they still need a frame
```

Three consequences worth knowing. Comprehensions got roughly twice as fast for small iterables,
because the per-call frame is gone. A traceback raised inside a comprehension no longer shows a
`<listcomp>` line, so stack traces from 3.12 onward look one frame shallower than older ones.
And generator expressions are deliberately excluded from the optimisation — a genexp must be
suspendable, which is exactly what a frame provides — so a genexp still creates one and still pays
for it. That last point is the practical one: the "always prefer a genexp" reflex is a memory
argument, not a speed argument, and inlining has widened the speed gap in the comprehension's
favour for small inputs.

### 6.5 Unpacking and starred assignment

```python
# Swap without temp variable
a, b = 10, 20
a, b = b, a   # tuple packing on right, unpacking on left

# Starred — capture remainder as list
first, *rest = [1, 2, 3, 4]       # first=1, rest=[2,3,4]
*init, last  = [1, 2, 3, 4]       # init=[1,2,3], last=4
head, *_, tail = [1, 2, 3, 4, 5]  # head=1, _=[2,3,4], tail=5

# Discard with _
for _ in range(3):
    print("tick")

# Extended unpacking in function calls
def add(x: int, y: int, z: int) -> int:
    return x + y + z

args = [1, 2, 3]
print(add(*args))          # positional unpack

kwargs: dict[str, int] = {"x": 1, "y": 2, "z": 3}
print(add(**kwargs))       # keyword unpack

# Nested unpacking
pairs = [(1, "a"), (2, "b"), (3, "c")]
for num, letter in pairs:
    print(num, letter)
```

### 6.6 Walrus operator `:=` [3.8]

The walrus operator assigns a value to a variable as part of an expression. It returns the assigned value, so the assignment and the use occur in one step.

```python
import re

# Without walrus — double computation
line = "Error: disk full"
match = re.search(r"Error: (.+)", line)
if match:
    print(match.group(1))   # match computed once, used once — OK here

# With walrus — pattern: assign-and-test in one expression
lines = ["Info: ok", "Error: disk full", "Warning: low mem"]
errors = [m.group(1) for line in lines if (m := re.search(r"Error: (.+)", line))]
print(errors)   # ['disk full']

# Walrus in while loop — eliminates sentinel pattern
def process_chunks(path: str) -> int:
    total = 0
    with open(path, "rb") as f:
        while chunk := f.read(8192):   # assigns and tests in one expression
            total += len(chunk)
    return total

# Walrus in if — avoids computing value twice
def first_even(numbers: list[int]) -> int | None:
    if evens := [n for n in numbers if n % 2 == 0]:
        return evens[0]
    return None
```

### 6.7 Structural pattern matching `match`/`case` [3.10]

```python
from dataclasses import dataclass

# --- Literal pattern ---
def http_status_label(code: int) -> str:
    match code:
        case 200:
            return "OK"
        case 404:
            return "Not Found"
        case 500:
            return "Internal Server Error"
        case _:
            return "Unknown"

# --- Capture pattern ---
def describe_point(point: tuple[int, ...]) -> str:
    match point:
        case (0, 0):
            return "origin"
        case (x, 0):
            return f"on x-axis at {x}"
        case (0, y):
            return f"on y-axis at {y}"
        case (x, y):
            return f"at ({x}, {y})"
        case _:
            return "not a 2D point"

# --- Class pattern with dataclass ---
@dataclass
class Command:
    action: str
    target: str | None = None

def handle(cmd: Command) -> str:
    match cmd:
        case Command(action="quit"):
            return "exiting"
        case Command(action="open", target=str(t)):
            return f"opening {t}"
        case Command(action="delete", target=None):
            return "delete needs a target"
        case _:
            return "unknown command"

# --- OR patterns and guards ---
def classify(value: int) -> str:
    match value:
        case 0 | 1:
            return "binary digit"
        case n if n < 0:
            return "negative"
        case n if n > 100:
            return "large"
        case _:
            return "small positive"

# --- How match/case differs from dict dispatch ---
# Dict dispatch: O(1) lookup but only works for simple key→function mapping;
# cannot destructure, cannot guard, cannot match structure.
# match/case: structural destructuring + guards + capture in one construct.
```

### 6.8 Sentinel values: `None` vs `sentinel` [3.15]

`None` works as the "argument not passed" marker only when `None` is not itself a valid value.
When it is (a cache that may store `None`, a `PATCH` handler where `None` means "clear the field"),
you need a second singleton. Python 3.15 adds the built-in `sentinel` type (PEP 661) for that.

```python
MISSING = sentinel("MISSING")          # [3.15] built-in, no import

def update(record: dict[str, object], email: str | None | MISSING = MISSING) -> None:
    if email is MISSING:
        return                         # caller did not touch the field
    record["email"] = email            # None here means "clear it"

repr(MISSING)                          # 'MISSING', not '<object object at 0x7f...>'
```

Compared with the older `_MISSING = object()`, a `sentinel` has a readable `repr`, can appear in
a type expression with `|` (mypy 2.4 understands it), returns itself from `copy.copy()` and
`copy.deepcopy()`, and keeps its identity through `pickle` when it is bound at module or class
scope under its own name. Compare it with `is`; it is always truthy, so `if not email:` is wrong.
On 3.14 and earlier, `object()` or a one-member `Enum` is still the tool. `dataclasses.MISSING`
is the same idea inside the stdlib; see
[Dataclasses, Enums and Data Modeling](../dataclasses_enums_and_data_modeling/dataclasses_enums_and_data_modeling.md).

---

## 7. Real-World Examples

**FastAPI dependency with EAFP.**

```python
from fastapi import Depends, HTTPException, Header

async def require_api_key(x_api_key: str | None = Header(default=None)) -> str:
    try:
        if not x_api_key:          # truthiness check — None and "" both falsy
            raise ValueError
        return x_api_key
    except ValueError:
        raise HTTPException(status_code=401, detail="API key required")
```

**Configuration loader using walrus and match/case [3.10].**

```python
import os

def load_setting(key: str) -> int | str | bool | None:
    if value := os.environ.get(key):   # walrus: assign and test
        match value.lower():
            case "true" | "1" | "yes":
                return True
            case "false" | "0" | "no":
                return False
            case v if v.isdigit():
                return int(v)
            case v:
                return v
    return None
```

**Chunked file processing with walrus.**

```python
import hashlib

def sha256_of_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(65536):   # 64 KiB chunks
            h.update(chunk)
    return h.hexdigest()
```

**Unpacking API response rows.**

```python
def parse_db_rows(rows: list[tuple[int, str, str]]) -> list[dict[str, object]]:
    return [
        {"id": uid, "name": name, "role": role}
        for uid, name, role in rows
    ]
```

---

## 8. Tradeoffs

| Idiom | Pros | Cons | When to avoid |
|---|---|---|---|
| `is None` | Cannot be overridden; explicit | Only for singletons | Comparing values or strings |
| EAFP | Faster happy path; no TOCTOU | Hides programmer errors if too broad | When failure is the common case |
| LBYL | Clear intent; fast on failure | Race conditions; double work | When success is common |
| List comprehension | Readable for simple transforms | Hard to read when nested >2 levels | Complex multi-step transforms |
| Generator expression | Memory-efficient; lazy | Single-use; harder to debug | When length needed up front |
| Walrus `:=` [3.8] | Eliminates double computation | Unfamiliar to Python <3.8 teams | One-liners that obscure intent |
| `match`/`case` [3.10] | Structural destructuring; readable | Python 3.10+ only | Simple key-value dispatch (use dict) |
| Starred unpacking | Concise multi-assignment | Requires Python 3.x | Fixed-length tuples where indices are clearer |

---

## 9. When to Use / When NOT to Use

**Use `is`** when checking against `None`, `True`, `False`, or a sentinel singleton you defined explicitly. Never use `is` for strings, integers, or any value that could be reconstructed.

**Use truthiness** (`if items:`, `if not result:`) instead of explicit length or equality checks against empty literals. Exception: when you need to distinguish `None` from `[]` — both are falsy, so use `if items is not None:` then separately check `if items:`.

**Use EAFP** when the operation succeeds the majority of the time — file reads, dict key access, attribute access on known-good objects. Both halves of that trade are cheaper than the folklore suggests on a current CPython: entering a `try` block that does not raise costs **on the order of 10 ns** (3.11's zero-cost exceptions moved the setup out of the happy path entirely), and raising plus catching a `ValueError` measures **around 0.1-0.2 µs** depending on the machine, not the multi-microsecond figure often quoted. What makes a failing EAFP path expensive is almost never the exception machinery — it is the failed operation underneath it, such as a syscall that had to hit the filesystem before it could fail.

**Use LBYL** when the operation is irreversible (database write, file delete), when failure is the typical case (user input validation), or when you need to give detailed feedback about which precondition failed.

**Use comprehensions** for transformations that map one sequence to another in one logical step. Switch to a `for` loop when you need early `break`, when you have side effects, or when nesting exceeds two levels.

**Use generator expressions** when the result is consumed once and you do not need random access or length. Pass directly to `sum()`, `max()`, `any()`, `all()`, or `join()`.

**Use walrus `:=` [3.8]** when you would otherwise compute the same value twice — once in the condition and once in the body. Do not use it to pack multiple unrelated assignments into one expression for cleverness.

**Use `match`/`case` [3.10]** when dispatching on the *structure* of data — nested tuples, dataclasses, sequences with variable length. Do not use it as a replacement for a simple `if/elif` chain on scalar strings or integers; a dict is cleaner there.

**Do NOT use** starred unpacking when the sequence length is fixed and named indices would be clearer (`row[0]` vs `id_, *_`). Do not use extended unpacking inside a `match` pattern if a sequence pattern is cleaner.

---

## 10. Common Pitfalls

### Pitfall 1 — Using `is` to compare strings

```python
# BROKEN
name = input("Enter name: ")
if name is "Alice":          # relies on interning — unreliable outside REPL
    print("Hello, Alice")

# FIX
if name == "Alice":          # always use == for value comparison
    print("Hello, Alice")
```

Interning is a CPython implementation detail, not a language guarantee. `is` on a runtime-built
string fails silently at *runtime* — but the compiler does not let the literal form through
unremarked. Since 3.8 CPython emits a warning at compile time:

```
SyntaxWarning: "is" with 'str' literal. Did you mean "=="?
```

That distinction is worth carrying into an interview, because it decides how the bug is found.
`is` against a *literal* is caught for free by the compiler and by any linter — you should never
ship one. The version that genuinely fails silently is `is` against a *variable* that merely
happens to hold an interned value:

```python
expected = "Alice"          # no literal at the comparison site, so no SyntaxWarning
if name is expected:        # True while both are interned literals...
    ...                     # ...False the moment `name` arrives from json.loads() or input()
```

Nothing warns here — not the compiler, not `ruff`, not mypy — and it passes every test written with
literal fixtures. This is the same failure shape as the `5000` case in Section 6.1: the comparison is
reporting an allocation accident, and the accident stops happening once real data shows up.

### Pitfall 2 — Mutable default argument

```python
# BROKEN
def add_item(item: str, items: list = []) -> list:
    items.append(item)
    return items

print(add_item("a"))   # ['a']
print(add_item("b"))   # ['a', 'b']  — shared across calls!

# FIX
def add_item(item: str, items: list[str] | None = None) -> list[str]:
    if items is None:
        items = []
    items.append(item)
    return items

print(add_item("a"))   # ['a']
print(add_item("b"))   # ['b']  — fresh list each time
```

The default value `[]` is evaluated once when the `def` statement is executed, not once per call. Every call that omits `items` shares the same list object. The fix uses `None` as the sentinel (a safe singleton) and creates a fresh list inside the function body.

### Pitfall 3 — Un-Pythonic empty check

```python
# BROKEN
records: list[dict] = fetch_records()
if records == []:          # works but uses __eq__, slower, un-idiomatic
    return

# FIX
if not records:            # calls __bool__ → __len__; idiomatic and faster
    return
```

### Pitfall 4 — Expecting comprehension variable to leak (Python 2 habit)

```python
# BROKEN expectation (Python 2 style)
result = [x * 2 for x in range(5)]
print(x)   # NameError in Python 3 — x does not exist in outer scope

# FIX — if you need the final value, use a plain for loop or walrus
last_x = -1
for last_x in range(5):
    pass
print(last_x)   # 4 — for loop variable DOES leak into enclosing scope
```

### Pitfall 5 — Over-broad EAFP hiding real errors

```python
# BROKEN — silently swallows AttributeError, KeyError, anything
def get_user_name(data: dict) -> str:
    try:
        return data["user"]["name"].strip()
    except Exception:
        return "unknown"

# FIX — catch only what you intend to handle
def get_user_name(data: dict) -> str:
    try:
        return data["user"]["name"].strip()
    except (KeyError, AttributeError):
        return "unknown"
```

---

## 11. Technologies & Tools

| Tool / Feature | Purpose | Version | Notes |
|---|---|---|---|
| `dis` module | Disassemble bytecode to see `is` vs `==` at opcode level | stdlib | `dis.dis(lambda: a is b)` |
| `id()` built-in | Inspect object identity (memory address in CPython) | stdlib | `id(x) == id(y)` is equivalent to `x is y` |
| `sys.intern()` | Explicitly intern a string for identity-based dict keys | stdlib | Micro-optimisation for large symbol tables |
| `__future__` annotations | Postponed evaluation of annotations (PEP 563) | 3.7+ | Affects `__annotations__` dict; walrus still evaluates eagerly |
| `walrus operator :=` | Assign-and-return in expressions | 3.8 | PEP 572; legal in a lambda body only when parenthesized — `lambda: (x := 5)` compiles, `lambda: x := 5` is a SyntaxError (Q15) |
| `match`/`case` | Structural pattern matching | 3.10 | PEP 634; soft keywords, not reserved in older code |
| `mypy` / `pyright` | Static type checking catches `is` misuse on non-singletons | — | Warns on `x is "string"` |
| `ruff` linter | Rule `E711` flags `== None`; `E712` flags `== True/False` | — | Drop-in replacement for flake8 |

---

## 12. Interview Questions with Answers

**Q1:** What is the difference between `is` and `==` in Python, and when should you use each?
**Short:** `is` tests identity (same object); `==` tests value equality via `__eq__`.

`is` tests object identity; `==` tests value equality. Concretely, `is` asks whether two references point to the same object in memory (`id(a) == id(b)`), while `==` calls `__eq__`. Use `is` only for singletons: `None`, `True`, `False`, and explicitly defined sentinel objects. For all other comparisons — strings, numbers, containers, custom objects — use `==`. Using `is` to compare strings works by accident due to interning and will silently fail with runtime-constructed strings.

**Q2:** Why can `a = 5000; b = 5000; a is b` return `False`?
**Short:** CPython caches only small ints as singletons (-5 to 1024 on 3.15, -5 to 256 before), so each 5000 can be a new object.

CPython caches only small integers as singletons: -5 to 1024 on 3.15, and -5 to 256 up to 3.14. A value outside this range can be a new object each time code is compiled or the number is computed. In a script, `5000` on line 1 and `5000` on line 2 are usually one compile-time constant, because the compiler shares equal constants inside one module. Two lines typed in the REPL, or two modules, give two objects. Always use `==` for numeric equality.

**Q3:** List all falsy values in Python.
**Short:** Python has eleven built-in falsy values, plus any object with a false `__bool__` or `__len__`.

There are eleven built-in falsy values, plus any object that declares itself falsy. The built-ins: `None`, `False`, `0`, `0.0`, `0j`, `""`, `b""`, `[]`, `()`, `{}`, and `set()` — with `frozenset()` and `range(0)` behaving the same way. Any object whose `__bool__` returns `False`, or whose `__len__` returns `0`, joins them. Everything else — including `"0"`, `[None]`, `0.00001` — is truthy.

**Q4:** What is the mutable-default-argument trap, and how do you fix it?
**Short:** Mutable default arguments are evaluated once at `def` time and shared across all calls.

Default argument values are evaluated once when the `def` statement executes, not once per call. A mutable default (like `[]` or `{}`) is therefore shared across all calls that use the default. The fix is to use `None` as the default and create a fresh mutable object inside the function body: `def f(items: list | None = None): if items is None: items = []`. This pattern is so common that forgetting it in a code review is considered a significant oversight.

**Q5:** When is EAFP preferred over LBYL, and when is LBYL preferred?
**Short:** EAFP suits the common-success case; LBYL suits the common-failure case.

EAFP wins when success is the common case; LBYL wins when failure is. The reason is that entering a `try` that does not raise costs on the order of 10 ns since 3.11's zero-cost exceptions, while a precondition check always costs at least one attribute lookup or syscall, on every single call including the successful ones. LBYL is preferred when failure is the common case (each miss pays for the failed operation), when the operation has irreversible side effects, or when you need granular feedback about which precondition failed (common in form validators).

**Q6:** Does a list comprehension variable leak into the enclosing scope in Python 3?
**Short:** Python 3 comprehension variables stay scoped to the comprehension and never leak.

No. In Python 3, list, dict, and set comprehensions and generator expressions each execute in their own implicit scope. The iteration variable is local to the comprehension. This is the opposite of Python 2 behaviour. Plain `for` loops still leak their variable into the enclosing scope in both Python 2 and 3.

**Q7:** What problem does the walrus operator `:=` [3.8] solve?
**Short:** The walrus operator `:=` assigns and returns a value in one expression, avoiding double computation.

It eliminates double computation when you need to both assign a value and test it in one expression. The canonical example is `while chunk := file.read(8192):` — without walrus you either assign before the loop (making it less readable) or call `read()` twice. It also enables comprehension filters that use the computed value: `[c for s in data if (c := s.strip())]`.

**Q8:** What are the four main pattern kinds in `match`/`case` [3.10]?
**Short:** `match`/`case` supports literal, capture, class, and sequence patterns, plus OR patterns and guards.

Literal patterns match exact values (`case 404:`). Capture patterns bind a name to the matched value (`case x:`). Class patterns match the type and optionally destructure attributes (`case Command(action="quit"):`). Sequence patterns match tuple or list structure (`case (x, y):`). Additionally, OR patterns combine alternatives (`case 200 | 201:`), and any pattern can have a guard clause (`case n if n > 0:`).

**Q9:** When should you use a generator expression instead of a list comprehension?
**Short:** Generator expressions avoid materializing an intermediate list when a result is consumed once.

Use a generator expression when the result is consumed exactly once and you do not need its length or random access. Passing `(x**2 for x in data)` to `sum()`, `max()`, or `any()` avoids materialising an intermediate list in memory — for 10 million elements this saves roughly 80 MB for the references (8 bytes each), plus about 30 bytes for each `int` object that the list would keep alive. Use a list comprehension when you need to iterate the result multiple times, check `len()`, index into it, or pass it to a function that requires a sequence.

**Q10:** How does Python determine the truthiness of a custom class instance?
**Short:** Python checks `__bool__` first, then `__len__` (zero is falsy), else the instance is always truthy.

Python calls `__bool__` first; if that is not defined, it calls `__len__` and treats a return value of `0` as `False`. If neither is defined, the instance is always truthy (the object exists). To make a class semantically Boolean (a `BankAccount` with zero balance should be falsy), implement `__bool__`. To make a container class behave like built-in containers, implement `__len__`.

**Q11:** Why is `if x is not None` preferred over `if x != None`?
**Short:** `is not None` is an unspoofable identity test, while `!= None` can be overridden by `__ne__`.

`is not None` is a guaranteed identity test against the singleton `None` object — it cannot be overridden. `!= None` calls `x.__ne__(None)`, which can return any value from a custom `__eq__` or `__ne__`. Third-party library objects (NumPy arrays, SQLAlchemy column expressions) override `__eq__` in ways that return non-Boolean objects, making `x != None` raise an exception or produce unexpected results in a Boolean context. `is not None` is always safe.

**Q12:** What is the difference between starred unpacking in assignment and in function calls?
**Short:** Starred unpacking in assignment collects extra items into a list; in calls it unpacks an iterable.

In assignment (`first, *rest = items`), the starred variable collects zero or more elements from the iterable as a `list`. It can appear in any position but only once per assignment target. In function calls (`func(*args)`), the star unpacks an iterable into positional arguments. `**kwargs` in a call unpacks a mapping into keyword arguments. Both use the same `*` syntax but operate in different contexts — the assignment form is a language feature; the call form is an operator on the argument list.

**Q13:** What makes a string literal eligible for compile-time interning in CPython, and why is relying on it dangerous?
**Short:** Only identifier-like literals are interned at compile time, so relying on `is` for strings is unsafe.

Only literals that look like identifiers — no spaces, no punctuation, nothing that could not be a variable name. So `"hello"` is commonly interned at compile time while `"hello world"` is not. This is a CPython implementation detail, not a language guarantee: other implementations may intern differently or not at all, and even CPython's exact interning rules have changed across versions. Code that writes `if name is "Alice":` works by accident in a REPL where short literals get folded, then fails silently in production once `name` is built at runtime by concatenation or `.format()`. Always compare strings with `==`; reserve `is` for singletons and objects you explicitly interned yourself with `sys.intern()`.

**Q14:** When should you prefer a `dict` dispatch table over `match`/`case` [3.10], even though both can route on a value?
**Short:** A `dict` dispatch table beats `match`/`case` for O(1) routing on a single scalar key.

Prefer a `dict` of callables whenever you are routing on a single scalar key and do not need to destructure. A `dict` lookup is O(1) and reads as plain function-call syntax, while `match`/`case` compiles to a sequence of pattern tests with no O(1) guarantee. `match`/`case` earns its keep when the routing decision depends on *structure* — nested tuples, dataclass attributes, sequence length — because a `dict` key cannot express "any 2-tuple whose second element is zero" the way a sequence pattern can. Guard clauses (`case n if n > 0:`) and OR patterns (`case 200 | 201:`) let a single `match` block layer extra conditions that a plain dict dispatch cannot express without wrapping each value in a function. Reach for `match`/`case` when you need destructuring, and a `dict` when you only need name-to-function routing.

**Q15:** Why can't you use the walrus operator `:=` directly inside a `lambda` body?
**Short:** The walrus operator needs parentheses inside a `lambda` body or it raises `SyntaxError`.

The walrus operator `:=` [3.8] can appear inside a `lambda` body, but only when parenthesized: `lambda: (x := 5)` is legal, while the unparenthesized `lambda: x := 5` is a `SyntaxError`. Python's grammar accepts an assignment expression as a lambda's body only when parentheses turn it into a single atom; without them, `:=` is not a valid top-level lambda-body expression. In practice this rarely matters because a `lambda` that needs to assign-and-reuse a value is a sign the logic should be a named function instead, where a walrus can be used freely with or without parentheses. If you hit the unparenthesized form's `SyntaxError`, the quick fix is to add parentheses around the assignment; the more maintainable fix is to extract the lambda's body into a small named function. This is a narrow, low-frequency gotcha, but it explains why some walrus refactors that work at module level fail when moved into a `sorted(key=lambda x: ...)` call without the extra parens.

**Q:** Does a list comprehension still create its own stack frame in Python 3.12+?
**Short:** PEP 709 inlined comprehensions in Python 3.12, so they no longer create a nested stack frame.

No — PEP 709 inlined list, dict and set comprehensions into the enclosing function in 3.12, so there is no nested code object and no per-comprehension function call. The scoping guarantee is unchanged: the iteration variable is still isolated and still does not leak, but it is now enforced by compiler-managed name isolation rather than by a real frame. You can prove it by inspecting `f.__code__.co_consts` for a nested code object — a comprehension has none, while a generator expression still shows `<genexpr>`. Generator expressions are deliberately excluded because a genexp must be suspendable, and suspension is exactly what a frame provides. The two practical effects: comprehensions got roughly twice as fast on small iterables, and tracebacks raised inside one no longer show a `<listcomp>` line.

**Q:** Does Python warn you when you write `is` against a string literal?
**Short:** CPython emits a `SyntaxWarning` when `is` compares against a string literal since Python 3.8.

Yes — CPython emits `SyntaxWarning: "is" with 'str' literal. Did you mean "=="?` at compile time, and has since 3.8. That makes the textbook form of the bug (`if name is "Alice":`) one you should never ship, because the compiler and every linter catch it for free. The dangerous variant is the one that produces no warning at all: `is` against a *variable* that merely happens to hold an interned value, such as `expected = "Alice"` followed by `if name is expected:`. That passes every test written with literal fixtures and starts returning `False` the moment `name` arrives from `json.loads()` or user input. Reserve `is` for `None`, `True`, `False`, enum members, and sentinels you created yourself.

**Q16:** What is `sys.intern()` and when would you use it explicitly?
**Short:** `sys.intern()` forces a string into CPython's intern table so future equal strings share one object.

`sys.intern(string)` forces a string into CPython's intern table and returns the canonical interned copy, guaranteeing that all future calls with an equal string return the identical object. The main use case is a micro-optimization for large symbol tables or parsers that compare the same strings millions of times — once interned, comparisons can safely use `is` instead of `==`, and duplicate strings share one object in memory instead of many. This differs from the automatic compile-time interning of identifier-like literals (see Q13): `sys.intern()` works on any string, including ones built at runtime, and the guarantee is explicit rather than an implementation accident. Only reach for it after profiling shows string comparison or memory duplication is an actual bottleneck — for typical application code, `==` on regular strings is already fast enough.

**Q: How do you tell "argument not passed" apart from an explicit `None`?**
**Short:** Use a sentinel default and test it with is: on 3.15 the built-in sentinel("MISSING"), before that a module-level object() or one-member Enum.

`None` as the default cannot distinguish "caller passed `None`" from "caller passed nothing", which
matters for `PATCH` semantics, caches that store `None`, and `dict.get`-style APIs. The fix is a
second singleton as the default, checked with `is`. On 3.15 that is `MISSING = sentinel("MISSING")`
(PEP 661): its `repr` is `MISSING`, it is usable in annotations as `str | None | MISSING`, copying
returns the same object, and it survives `pickle` with its identity when bound at module scope
under its own name. Before 3.15, `MISSING = object()` works at runtime but has an opaque repr and
cannot appear in a type hint, so typed code used a one-member `Enum` and `Literal[Missing.TOKEN]`.
Sentinels are truthy, so never test them with `if not x`.

**Q: What is the most idiomatic way to flatten a list of lists?**
**Short:** On 3.15, [*L for L in lists] (PEP 798); on older versions, itertools.chain.from_iterable(lists) or the two-for comprehension.

PEP 798 [3.15] allows `*` and `**` unpacking inside comprehensions, so `[*L for L in lists]`
flattens one level, `{*s for s in sets}` unions sets, and `{**d for d in dicts}` merges dicts with
later keys winning. It is equivalent to `[x for L in lists for x in L]`, whose `for` clauses run
left to right in the order they would nest as loops, which many readers get backwards. Before
3.15, `list(itertools.chain.from_iterable(lists))` is the clearest choice and avoids building
intermediate lists. `sum(lists, [])` also flattens but copies the accumulator on every step, which
is O(n^2) in total elements; never use it on large input. All of these flatten one level only.

**Q: What do `/` and `*` do in a function signature, and why does a library author want both?**
**Short:** `/` marks parameters positional-only and `*` marks parameters keyword-only, both for a stable API.

`/` marks every parameter before it as positional-only — the caller cannot pass it by name — and a bare `*` marks every parameter after it as keyword-only — the caller must pass it by name. A library author wants `/` because a positional-only parameter has no externally visible name, so it can be renamed in a later release (`def f(x, /)` → `def f(value, /)`) without breaking any caller that wrote `f(x=1)`, and because it frees `**kwargs` to accept a key that would otherwise collide with the parameter's own name (`def f(name, /, **kwargs)` lets `kwargs` contain `"name"`). A library author wants `*` because keyword-only parameters make every call site self-documenting and immune to argument-order mistakes, which matters most for optional flags. `len(obj)` already rejects `len(obj=x)` because CPython's C-implemented builtins have always been positional-only; `/` [3.8, PEP 570] lets ordinary Python functions declare that same contract explicitly.

**Q: What is the boolean-trap and how do keyword-only parameters fix it?**
**Short:** Keyword-only parameters turn an unreadable `f(data, True, False)` into a self-documenting call.

The boolean-trap is a call site like `f(data, True, False)`, where two positional Boolean arguments read as opaque literals — nothing at the call site says what `True` or `False` mean without checking the function's definition, and swapping the order silently compiles. Keyword-only parameters (Python 3.0, PEP 3102) fix it by putting the flags after a bare `*` in the signature — `def f(data, *, strict=True, cache=False)` — which forces every caller to write `f(data, strict=True, cache=False)`. The call is now self-documenting and the two flags can no longer be swapped by accident, because a keyword argument's meaning does not depend on its position.

---

## 13. Best Practices

- Always use `is` / `is not` for `None`, `True`, and `False`; never `==` or `!=` for these singletons.
- Prefer truthiness checks (`if items:`) over explicit comparisons to empty literals or length comparisons.
- Use EAFP as the default style; switch to LBYL only when failure is common or the operation is irreversible.
- Never use a mutable object as a default argument; use `None` and initialise inside the function body.
- Catch specific exception types in `except` clauses; never use bare `except:` or `except Exception:` unless you re-raise.
- Use generator expressions (`(...)`) instead of list comprehensions (`[...]`) when consuming the result once in a function call.
- Use walrus `:=` [3.8] to eliminate double computation; avoid it when it reduces readability by cramming unrelated logic into one line.
- Use `match`/`case` [3.10] for structural dispatch; use a `dict` of callables for simple string-to-function dispatch.
- Use `ruff` with rules `E711` and `E712` enabled to catch `== None`, `== True`, and `== False` patterns automatically in CI.
- Annotate all function signatures with type hints using the `X | Y` union syntax (Python 3.10+) rather than `Optional[X]`.
- In comprehensions, keep the logic to a single transformation step; move multi-step logic to a named function for readability.
- Prefer `_` for unused variables in unpacking (`a, _, b = triple`) and in loops (`for _ in range(n):`).

---

## 14. Case Study

### Refactoring a Legacy Configuration Parser to Idiomatic Python

**Context.** A FastAPI application reads a YAML-parsed configuration dictionary and dispatches setup logic based on the `type` key. The original code was written by a developer coming from Java and uses explicit length checks, `== None`, string comparison with `is`, and LBYL precondition chains. The goal is to refactor it to idiomatic Python 3.11 that gives the same result for a config with normal values. Falsy values act differently in the new version: a missing `ssl` becomes `False`, and a `port` of 0, an empty `host` or a `max_connections` of 0 is left out.

**BROKEN — legacy version (34 lines of non-idiomatic code, excluding comments).**

```python
# BROKEN: legacy_config_parser.py
# Problems: LBYL, == None, is for strings, len() checks, no type hints

def parse_database_config(config):                 # no type hints
    if config == None:                             # should be `is None`
        return {}

    if len(config) == 0:                          # should be `not config`
        return {}

    db_type = config.get("type")
    if db_type == None:                            # should be `is None`
        raise ValueError("db type missing")

    result = {}

    if db_type is "postgres":                      # is on string — unreliable
        if config.get("host") != None:
            result["host"] = config["host"]
        if config.get("port") != None:
            result["port"] = int(config["port"])
        if config.get("ssl") != None:
            if config["ssl"] == True:              # should be truthiness check
                result["ssl"] = True
            else:
                result["ssl"] = False
    elif db_type is "sqlite":                      # is on string — unreliable
        if config.get("path") != None:
            result["path"] = config["path"]
        else:
            result["path"] = ":memory:"
    elif db_type is "redis":                       # is on string — unreliable
        if config.get("url") != None:
            result["url"] = config["url"]
        if config.get("max_connections") != None:
            max_conn = config.get("max_connections")
            if len(str(max_conn)) > 0:             # absurd check for truthy int
                result["max_connections"] = int(max_conn)
    else:
        raise ValueError("unknown db type: " + db_type)

    return result
```

**FIX — idiomatic version (27 lines).**

```python
# FIX: idiomatic_config_parser.py  (Python 3.11)
# Improvements: EAFP, is None, truthiness, walrus, match/case, type hints

def parse_database_config(config: dict | None) -> dict[str, object]:
    if config is None or not config:       # is None + truthiness; two falsy cases
        return {}

    try:
        db_type: str = config["type"]      # EAFP — KeyError if missing
    except KeyError:
        raise ValueError("db type missing")

    match db_type:                         # match/case [3.10] for structural dispatch
        case "postgres":
            result: dict[str, object] = {}
            if host := config.get("host"):                  # walrus [3.8]
                result["host"] = host
            if port := config.get("port"):
                result["port"] = int(port)
            result["ssl"] = bool(config.get("ssl"))         # truthiness
            return result

        case "sqlite":
            return {"path": config.get("path") or ":memory:"}   # or-default idiom

        case "redis":
            result = {}
            if url := config.get("url"):
                result["url"] = url
            if max_conn := config.get("max_connections"):   # walrus eliminates len(str(...))
                result["max_connections"] = int(max_conn)
            return result

        case unknown:
            raise ValueError(f"unknown db type: {unknown}")
```

**Metrics.**

| Metric | Legacy | Idiomatic |
|---|---|---|
| Lines of code (non-comment, non-blank) | 34 | 27 |
| `== None` occurrences | 2 | 0 |
| `!= None` occurrences | 6 | 0 |
| `is` on string literal (a real bug) | 3 | 0 |
| `len()` checks | 2 | 0 |
| Type hints on signature | 0 | 2 |
| `match`/`case` used | No | Yes |
| Walrus `:=` used | 0 | 4 times |

**Stated plainly.** "Every row in that table is a count of one construct the language already had a
shorter, safer spelling for." Read it as a defect inventory rather than a style score — the line
count is a side effect of removing the defects, not the goal.

| Symbol | What it is |
|---|---|
| legacy lines | Non-comment, non-blank lines in the BROKEN block above: **34** |
| idiomatic lines | Non-comment, non-blank lines in the FIX block above: **27** |
| `== None` / `!= None` | Identity checks written as equality: **8** occurrences (2 `==`, 6 `!=`) |
| `is` on a string literal | The genuinely dangerous one: **3** occurrences, one per branch |
| walrus `:=` | Get-then-check-then-get triples collapsed into one expression: **4** in the rewrite |

**Walk one example.** Attribute each removed construct to the idiom that absorbed it:

```
  construct removed                        count   idiom that replaced it
  == None  (config, db_type)                   2   is None
  != None  (host, port, ssl, path,             6   truthiness, or walrus :=
            url, max_connections)
  is on string ("postgres"/"sqlite"/           3   match/case on the value
                "redis")
  len(config) == 0, len(str(max_conn)) > 0     2   plain truthiness
  if/else pair setting a bool                  1   bool(config.get("ssl"))
                                             ---
  latent or non-idiomatic constructs          14

  line reduction as counted here:  (34 - 27) / 34  =  7 / 34  =  0.206  ->  20.6%
```

Only 3 of those 14 were true *bugs* — the `is`-on-a-string comparisons. Each one passes every test
where the value is a short literal and fails the first time the config value arrives from a YAML
parser rather than a source literal, which is exactly the `5000` failure mode Section 6.1 walks
through, one type up. The other 11 were merely slower or noisier. Shorter code is the side effect;
**making the 3 bugs unrepresentable is the result.**

**Count what is on the page, not what sounds impressive.** Every figure in the table above is
recoverable by reading the two code blocks: 34 non-comment lines down to 27 is a **20.6%** reduction,
not the "nearly half" a line-count metric is usually stretched to claim. That modest number is the
honest one, and it is also the point — the rewrite is not primarily a shortening exercise. It makes
all equality checks correct by construction (no interning dependency), and uses `match`/`case` to
make the dispatch structure visible at a glance. The walrus removes the redundant `config.get()`
calls that previously appeared once in the condition and once in the body. If you present this
refactor in an interview, lead with the three eliminated bugs and let the line count be a footnote.
