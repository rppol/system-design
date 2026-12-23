# The Type System & typing

## 1. Concept Overview

Python's type system is a **gradual, structural, and optional** annotation layer built on top of the
language's dynamic runtime. Introduced incrementally starting from PEP 3107 (function annotations,
Python 3.0) and PEP 484 (type hints, Python 3.5), the system reached maturity with `Protocol`
[3.8], `Annotated` [3.9], `ParamSpec` [3.10], `TypeGuard` [3.10], `Self` [3.11],
`LiteralString` [3.11], PEP 695 type parameter syntax and `@override` [3.12], `TypeIs` and
PEP 696 type-parameter defaults [3.13], and PEP 649/749 deferred annotation evaluation plus the
`annotationlib` introspection module [3.14].

Core machinery lives in the `typing` module (standard library), with `typing_extensions` backporting
newer constructs. Static type checkers (mypy, pyright, pyrefly, ty) consume annotations at analysis
time; the Python runtime itself does **not** enforce them unless explicitly instructed via libraries
such as Pydantic or beartype.

Key constructs covered in this module:

- `TypeVar`, `ParamSpec`, `TypeVarTuple` — generics
- `Protocol` — structural subtyping
- Variance: covariant, contravariant, invariant
- `Annotated`, `Literal`, `TypeGuard` / `TypeIs`, `Self`, `LiteralString`
- PEP 695 `type` statement and bracketed syntax [3.12]; PEP 696 defaults `[T = int]` [3.13]
- Runtime introspection: `get_type_hints()`, `__annotations__`, `annotationlib` [3.14]
- Toolchain: mypy, pyright, pyrefly, ty, ruff, beartype
- FastAPI integration: parameter introspection via `get_type_hints()` + `inspect.signature()`

---

## 2. Intuition

> A type annotation is a contract stamped on a variable — it does not cage the value at runtime,
> but it lets every reader of the code (human or machine) reason about intent without tracing
> execution.

**Mental model:** Think of Python's type system as the difference between a building blueprint and
the physical building. The blueprint (annotations) can be checked for structural soundness before
a single brick is laid (static analysis). The building itself (runtime) does not consult the
blueprint once construction begins — unless you install an inspector on-site (beartype, Pydantic).

**Why it matters:** FastAPI, Pydantic, SQLModel, and most modern Python frameworks extract
annotations at import time to generate validation schemas, OpenAPI docs, and serialization logic.
Without understanding how `get_type_hints()` resolves forward references, how `Annotated` carries
metadata, or how `Protocol` enables pluggable backends, framework internals remain opaque and
debugging mysterious `ValidationError` or `TypeError` messages becomes guesswork.

**Key insight:** The type system has two completely separate audiences — the static checker
(mypy/pyright) that runs before your code executes, and runtime consumers (Pydantic, FastAPI, attrs)
that read `__annotations__` dicts at import time. Code that satisfies the static checker can still
confuse runtime consumers (forward references stored as strings), and vice versa. Understanding both
audiences prevents the most common category of bugs.

---

## 3. Core Principles

1. **Gradual typing** — You can annotate some functions and leave others untyped; the checker
   treats unannotated code as `Any`. Full coverage is opt-in.

2. **Annotations are not enforcement** — `x: int = "hello"` is valid Python at runtime. Enforcement
   requires an explicit runtime validation layer.

3. **Structural vs nominal subtyping** — ABC inheritance is nominal (explicit `class Dog(Animal)`).
   `Protocol` is structural — any class implementing the required methods satisfies the protocol
   without declaring inheritance.

4. **Erasure at runtime** — Generic parameters are erased. `list[int]` at runtime is just `list`.
   `isinstance(x, list[int])` raises `TypeError`. [3.9+ allows `list[int]` as a hint; the
   subscript creates a `types.GenericAlias` but carries no runtime element type enforcement.]

5. **`__annotations__` is populated lazily, and its contents depend on the mode** — with
   `from __future__ import annotations` (PEP 563) it holds *strings*. In Python 3.14's default mode
   (PEP 649/749) the annotations are not evaluated at import at all; they are compiled into a hidden
   `__annotate__` function, and reading `__annotations__` runs it and returns *real type objects*.
   `get_type_hints()` normalises both, and `annotationlib.get_annotations(obj, format=Format.STRING)`
   is how you deliberately ask 3.14 for strings.

6. **`Any` is both top and bottom** — `Any` is compatible with every type in both directions,
   making it an escape hatch that silences all static errors at the cost of safety.

7. **TypeVars are scoped per function/class**: each generic function binds `T` anew, so many
   unrelated functions can use one `T = TypeVar('T')`. A method of a generic class that uses the
   `T` of the class shares its binding, so a method that needs another type needs a second TypeVar
   (Pitfall 2).

---

## 4. Types / Architectures / Strategies

### 4.1 Simple annotations

```python
name: str = "alice"
count: int
items: list[str] = []          # [3.9] lowercase generics
mapping: dict[str, int] = {}
optional: str | None = None    # [3.10] union syntax
```

### 4.2 TypeVar — making functions generic

```python
from typing import TypeVar

T = TypeVar("T")

def identity(x: T) -> T:
    return x
```

Variants:
- **Unconstrained**: `T = TypeVar("T")` — any type
- **Bounded**: `T = TypeVar("T", bound=SupportsFloat)` — T must be a subtype of the bound
- **Constrained**: `AnyStr = TypeVar("AnyStr", str, bytes)` — exactly one of the listed types

### 4.3 ParamSpec [3.10] — preserving decorator signatures

`ParamSpec` captures the parameters of a callable so that a decorator wrapper retains the wrapped
function's full signature for static checkers.

### 4.4 TypeVarTuple [3.11] — variadic generics

Used for `*args` generics; powers `numpy`-style shape typing:

```python
from typing import TypeVarTuple, Unpack
Ts = TypeVarTuple("Ts")
```

Since 3.15, `TypeVarTuple` accepts the same `bound`, `covariant`, `contravariant`, and
`infer_variance` keyword arguments as `TypeVar` and `ParamSpec`. The typing spec still leaves
`bound` semantics undefined for it, so checkers may ignore the bound.

### 4.5 Protocol [3.8] — structural subtyping

A `Protocol` class defines a structural interface. Any class that has the required attributes and
methods satisfies the protocol without declaring inheritance.

### 4.6 Variance

| TypeVar flag | Meaning | Rule |
|---|---|---|
| default (invariant) | `Container[Dog]` is NOT a `Container[Animal]` | Read and write |
| `covariant=True` | `Container[Dog]` IS a `Container[Animal]` | Read-only (producers) |
| `contravariant=True` | `Container[Animal]` IS a `Container[Dog]` | Write-only (consumers) |

### 4.7 Annotated [3.9]

```python
from typing import Annotated
UserId = Annotated[int, "must be positive"]
```

Metadata is ignored by static checkers but accessible to runtime consumers via
`get_type_hints(include_extras=True)`.

### 4.8 Literal [3.8]

```python
from typing import Literal
HttpMethod = Literal["GET", "POST", "PUT", "DELETE"]
```

Enables discriminated unions and exhaustiveness checking.

### 4.9 TypeGuard [3.10] and TypeIs [3.13]

Both narrow the type of a variable inside an `if` block when a user-defined predicate returns `True`,
and they differ in exactly one way that decides which to reach for. `TypeGuard[T]` narrows only the
positive branch and narrows it to `T` unconditionally, even when `T` is unrelated to the declared
type. `TypeIs[T]` (PEP 742) additionally narrows the **negative** branch by subtracting `T`, and in
the positive branch it *intersects* rather than replaces. Against `v: int | str`, a
`TypeIs[str]` predicate gives `str` in the `if` and `int` in the `else`; the `TypeGuard[str]` version
gives `str` in the `if` and leaves `int | str` in the `else`. `TypeIs` is what you almost always
want, because it matches how `isinstance()` already behaves; keep `TypeGuard` for the deliberately
lossy case — a parser that returns `TypeGuard[list[str]]` for a `list[Any]` argument, where the
negative branch genuinely tells you nothing.

### 4.10 Self [3.11]

```python
from typing import Self
class Builder:
    def set_name(self, name: str) -> Self:
        self.name = name
        return self
```

Avoids the need for a `TypeVar` just to type `self` in fluent interfaces.

### 4.11 LiteralString [3.11]

Marks strings that must be string literals (not dynamically constructed), preventing SQL injection
via type checking.

### 4.12 PEP 695 Type Parameter Syntax [3.12]

```python
type Vector[T] = list[T]                    # type alias
def first[T](lst: list[T]) -> T: ...        # generic function
class Stack[T]: ...                          # generic class
```

Replaces the verbose `TypeVar` + `Generic[T]` boilerplate.

---

## 5. Architecture Diagrams

### The two-audience model

Two independent audiences read the same annotation: the static checker consumes it before
execution, while runtime consumers resolve it through `get_type_hints()` after import.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    src(["Source code<br/>.py with annotations"])
    ann("__annotations__<br/>strings under PEP 563,<br/>lazy objects under PEP 649")
    gth("get_type_hints()")
    resolved("resolved type objects")
    consumers(["Runtime consumers<br/>Pydantic · FastAPI · attrs · dataclasses"])
    checker("mypy / pyright")
    errors(["Type errors<br/>reported BEFORE execution"])

    src -->|"import time"| ann --> gth --> resolved --> consumers
    src -->|"static analysis"| checker --> errors

    class src io
    class ann frozen
    class gth,checker mathOp
    class resolved train
    class consumers req
    class errors lossN
```

### TypeVar inference flow

Given `def wrap[T](x: T) -> list[T]: ...`, a concrete call drives mypy's inference chain from
argument to return type, and flags a type error only if the caller later misuses the result.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    invoke(["Call: wrap(42)"])
    infer("mypy infers<br/>T = int")
    ret("return type inferred<br/>as list of int")
    err(["type error if caller<br/>assigns to list of str"])

    invoke --> infer --> ret
    ret -->|"if assigned to list of str"| err

    class invoke io
    class infer mathOp
    class ret train
    class err lossN
```

### Protocol structural check

```
class Drawable(Protocol):
    def draw(self) -> None: ...

class Circle:             # no inheritance!
    def draw(self) -> None:
        print("O")

class Triangle:
    def render(self) -> None:   # wrong method name
        print("^")

def render_all(shapes: list[Drawable]) -> None:
    for s in shapes:
        s.draw()

render_all([Circle()])    # OK — Circle satisfies Drawable structurally
render_all([Triangle()])  # mypy ERROR — Triangle missing draw()
```

### Variance with Animal/Dog hierarchy

Given `class Dog(Animal)`, the same three container shapes from the table above show why only
the invariant case is blocked — covariant and contravariant substitution are both safe.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    listDog(["list of Dog"])
    errInv(["NOT list of Animal<br/>mypy error"])
    seqDog(["Sequence of Dog"])
    seqAnimal(["IS Sequence of Animal<br/>read-only, safe"])
    callAnimalP(["Callable taking Animal"])
    callDogP(["IS Callable taking Dog<br/>broader input accepted"])

    listDog -->|"invariant"| errInv
    seqDog -->|"covariant"| seqAnimal
    callAnimalP -->|"contravariant in params"| callDogP

    class listDog,seqDog,callAnimalP io
    class errInv lossN
    class seqAnimal,callDogP train
```

### Annotated metadata pipeline (Pydantic v2)

`Annotated[int, Field(gt=0, lt=1000)]` decomposes into a base type and Field metadata; Pydantic v2
reads that metadata via `get_type_hints(include_extras=True)` to build the JSON Schema validator
that raises `ValidationError` at runtime once a value falls outside `0 < value < 1000`.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    annotated(["Annotated int<br/>+ Field constraints"])
    baseType("base type: int")
    fieldDesc("Pydantic Field descriptor<br/>metadata")
    readHints("get_type_hints<br/>include_extras=True")
    extract("extract Field objects")
    buildSchema("build JSON Schema<br/>validators")
    raiseErr(["raise ValidationError<br/>if constraints violated"])

    annotated --> baseType
    annotated --> fieldDesc --> readHints --> extract --> buildSchema --> raiseErr

    class annotated io
    class baseType frozen
    class fieldDesc base
    class readHints,extract mathOp
    class buildSchema train
    class raiseErr lossN
```

---

## 6. How It Works — Detailed Mechanics

### 6.1 TypeVar basics

```python
from typing import TypeVar

T = TypeVar("T")

def first(lst: list[T]) -> T:
    return lst[0]

result = first([1, 2, 3])   # mypy infers result: int
result = first(["a", "b"])  # mypy infers result: str
```

When `first([1, 2, 3])` is called, mypy binds `T = int` from the argument type `list[int]`, then
infers the return as `int`. This happens entirely at analysis time — at runtime `T` is just a
`TypeVar` object; there is no `int` enforcement.

### 6.2 Bounded TypeVar

```python
from typing import Any, TypeVar, Protocol

class Comparable(Protocol):
    # `other: Any` is load-bearing. Annotating it `Comparable` makes the protocol
    # UNSATISFIABLE by int and str: int.__lt__ accepts only int, which is narrower
    # than Comparable, and parameters are checked contravariantly.
    def __lt__(self, other: Any, /) -> bool: ...

CT = TypeVar("CT", bound=Comparable)

def minimum(a: CT, b: CT) -> CT:
    return a if a < b else b

class Opaque:          # no __lt__
    pass

minimum(1, 2)                    # OK — reveal_type: int
minimum("x", "y")                # OK — reveal_type: str
minimum(1, "x")                  # accepted; CT widens to the bound, reveal_type: Comparable
minimum(Opaque(), Opaque())      # mypy ERROR: Value of type variable "CT" cannot be "Opaque"
```

The `bound` restricts `CT` to subtypes of `Comparable`. Unlike constrained TypeVars, the bound
allows any subtype (open set), while constrained TypeVars restrict to an exact closed list. Note what
the bound does *not* do: it never forces both arguments to be the same type. When they differ, mypy
solves `CT` to their join — here `Comparable` itself — and the call type-checks. If you need the two
arguments locked to one type, use a constrained TypeVar (§6.3) or an `@overload`. pyright accepts
the call too and infers `int | str`.

### 6.3 Constrained TypeVar

```python
from typing import TypeVar

AnyStr = TypeVar("AnyStr", str, bytes)

def trim(data: AnyStr) -> AnyStr:
    return data.strip()    # checked twice: once with str, once with bytes

trim(b" hello ")   # AnyStr = bytes, returns bytes
trim(" hello ")    # AnyStr = str, returns str
trim(42)           # mypy ERROR: int is not str or bytes
```

A constrained TypeVar is always solved to one of the listed types. If you pass an instance of
`class Name(str)`, the result has the type `str`, not `Name`.

### 6.4 ParamSpec [3.10]

Without `ParamSpec`, decorators that wrap functions lose their parameter signatures:

```python
# WITHOUT ParamSpec: loses the parameters
import functools
from typing import Any, Callable, TypeVar
R = TypeVar("R")

def log(func: Callable[..., R]) -> Callable[..., R]:
    @functools.wraps(func)
    def wrapper(*args: Any, **kwargs: Any) -> R:
        print(f"calling {func.__name__}")
        return func(*args, **kwargs)
    return wrapper

# After @log, mypy sees greet as def (*Any, **Any) -> str: a wrong call passes the check
```

A TypeVar for the whole function, `def log(func: F) -> F` with `F` bound to `Callable[..., Any]`,
keeps the signature for callers. But the body needs `cast(F, wrapper)`, so the checker does not
compare the wrapper with the function, and the decorator cannot declare another return type.

With `ParamSpec` [3.10]:

```python
from typing import ParamSpec, TypeVar, Callable
import functools

P = ParamSpec("P")
R = TypeVar("R")

def log(func: Callable[P, R]) -> Callable[P, R]:
    @functools.wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        print(f"calling {func.__name__}")
        return func(*args, **kwargs)
    return wrapper

@log
def greet(name: str, loud: bool = False) -> str:
    return name.upper() if loud else name

# mypy knows: greet(name: str, loud: bool = False) -> str
reveal_type(greet)  # Callable[[str, bool], str]  -- signature preserved
```

`P.args` and `P.kwargs` are the positional and keyword components of `ParamSpec`. They must appear
together as `*args: P.args, **kwargs: P.kwargs`.

### 6.5 Protocol [3.8]

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Serializable(Protocol):
    def to_json(self) -> str: ...
    @classmethod
    def from_json(cls, data: str) -> "Serializable": ...

class User:
    def to_json(self) -> str:
        return '{"user": true}'

    @classmethod
    def from_json(cls, data: str) -> "User":
        return cls()

# No inheritance from Serializable required
def save(obj: Serializable) -> None:
    print(obj.to_json())

save(User())          # OK — structural match
isinstance(User(), Serializable)  # True — runtime_checkable enables this
```

**ABC (nominal) vs Protocol (structural):**

| Dimension | ABC | Protocol |
|---|---|---|
| Inheritance required | Yes | No |
| Runtime `isinstance` | Yes (always) | Only with `@runtime_checkable` |
| Static check | Nominal — must subclass | Structural — must implement methods |
| Use case | Framework base classes | Plugin interfaces, duck typing |

### 6.6 Covariance and Contravariance

```python
from typing import Any, TypeVar, Generic

T_co = TypeVar("T_co", covariant=True)    # producer
T_contra = TypeVar("T_contra", contravariant=True)  # consumer

class ReadOnlyBox(Generic[T_co]):
    def __init__(self, value: T_co) -> None:
        self._value = value
    def get(self) -> T_co:
        return self._value

class WriteOnlyBox(Generic[T_contra]):
    def __init__(self) -> None:
        self._values: list[Any] = []
    def put(self, value: T_contra) -> None:
        self._values.append(value)
```

Practical rule:
- **Covariant** (`T_co`): the class only *produces* / returns `T`. `ReadOnlyBox[Dog]` is safely
  substitutable for `ReadOnlyBox[Animal]` because every Dog is an Animal.
- **Contravariant** (`T_contra`): the class only *consumes* / accepts `T`. `WriteOnlyBox[Animal]`
  is safely substitutable for `WriteOnlyBox[Dog]` because if you can handle any Animal, you can
  handle a Dog.
- **Invariant** (default): both produce and consume — no safe substitution in either direction.

The same producer/consumer mnemonic as a decision tree — read-only roles get `covariant`,
write-only roles get `contravariant`, and read-write roles stay `invariant`:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    role{"What does the generic<br/>class do with T?"}
    produce("only produces<br/>returns T")
    consume("only consumes<br/>accepts T")
    both("both produces<br/>and consumes T")
    covar(["mark T_co covariant<br/>safe subtype swap"])
    contravar(["mark T_contra contravariant<br/>safe supertype swap"])
    invar(["leave T invariant<br/>no safe substitution"])

    role --> produce --> covar
    role --> consume --> contravar
    role --> both --> invar

    class role mathOp
    class produce,consume,both io
    class covar,contravar train
    class invar frozen
```

`list` is invariant because it both reads and writes. `Sequence` is covariant because it is
read-only. `Callable[[Dog], None]` is contravariant in its parameter type — a function that accepts
`Animal` can safely stand in for one that accepts `Dog` (Liskov substitution).

#### Decoding the variance rule

**Read it like this.** "If a generic only hands values out, you may narrow what is inside it. If it only takes values in, you may widen what is inside it. If it does both, you may do neither."

Variance is not a Python quirk — it is the type-level statement of the Liskov Substitution Principle. Every rule below falls out of asking one question: *could the substitution let someone put the wrong thing in, or get the wrong thing out?*

| Symbol | What it is |
|--------|------------|
| `Dog <: Animal` | "Dog is a subtype of Animal" — the direction every rule is stated relative to |
| `T_co` (`covariant=True`) | Substitution follows the same direction as `T`. Legal only for producers |
| `T_contra` (`contravariant=True`) | Substitution runs the opposite direction. Legal only for consumers |
| `T` (default, invariant) | No substitution in either direction. The safe default for read-write containers |
| Producer | The class only *returns* `T` — `get()`, `list_all()`, `__getitem__` |
| Consumer | The class only *accepts* `T` — `put()`, `append()`, a function parameter |

**Walk one example.** Take `Dog <: Animal` and test each container shape by asking what could go wrong:

```
  covariant       ReadOnlyBox[Dog]  ->  ReadOnlyBox[Animal]?      ALLOWED
    caller can only call .get(), which hands back a Dog
    a Dog IS an Animal, so the caller's expectation holds
    nothing can be put in, so nothing wrong can get in         -> safe

  contravariant   WriteOnlyBox[Animal] -> WriteOnlyBox[Dog]?      ALLOWED
    caller can only call .put(x) where x is a Dog
    the box accepts any Animal, and a Dog IS an Animal
    note the direction FLIPPED: the Animal box stands in for the Dog box

  invariant       list[Dog] -> list[Animal]?                      REJECTED
    caller sees list[Animal], so append(Cat()) is legal for them
    but the underlying object is really a list[Dog]
    result: a Cat now sits in a list[Dog]; dogs[1].bark() -> AttributeError

  invariant       list[Animal] -> list[Dog]?                      REJECTED
    caller sees list[Dog], so dogs[0].bark() is legal for them
    but the underlying list may hold a Cat
    result: the same AttributeError from the other direction
```

<!-- clip cat-lands-in-the-list-of-dogs -->

`list` fails in **both** directions, and that is precisely what "invariant" means — it is not a stricter version of covariant, it is the absence of any permitted substitution. The `list[Dog]` case above is the Pitfall 1 bug in Section 10, and reading it as "the caller was handed a wider write interface than the object can honour" explains it in one sentence.

**Why `Callable` is contravariant in parameters but covariant in returns.** A function type is a consumer of its arguments and a producer of its result, so it inherits both rules at once:

```
  Callable[[Animal], Dog]    can stand in for    Callable[[Dog], Animal]

    parameters:  needs to accept Dog; it accepts every Animal  -> accepts more, fine
    return:      must produce Animal; it produces Dog          -> produces less, fine

  the general shape: safe to accept MORE than required and return LESS than promised
```

That last line is the sentence to say in an interview. It is also why the `ReadRepository` fix in Section 14 works: `list_all()` only produces, so marking `T_co` covariant lets `Repository[User]` satisfy `ReadRepository[BaseModel]` — while the full read-write `Repository` must stay invariant because `create()` consumes.

### 6.7 Annotated [3.9]

```python
from typing import Annotated, get_type_hints

class Positive:
    """Marker for Pydantic/beartype validation."""

UserId = Annotated[int, Positive()]
Age    = Annotated[int, "between 0 and 150"]

def process(uid: UserId, age: Age) -> None:
    pass

# Static checker sees: uid: int, age: int
# Runtime consumer sees:
hints = get_type_hints(process, include_extras=True)
# {'uid': Annotated[int, <Positive>], 'age': Annotated[int, 'between 0 and 150'], ...}
```

**Pydantic v2 pattern:**

```python
from pydantic import BaseModel, Field
from typing import Annotated

PositiveInt = Annotated[int, Field(gt=0)]
NonEmptyStr = Annotated[str, Field(min_length=1)]

class Product(BaseModel):
    id: PositiveInt
    name: NonEmptyStr
    price: Annotated[float, Field(gt=0.0, description="USD price")]
```

Pydantic v2 reads `Annotated` metadata via `get_type_hints(include_extras=True)` to build its
validation schema — this means type aliases created with `Annotated` compose reusable validators
without class inheritance.

### 6.8 Literal [3.8]

```python
from typing import Literal, Union

HttpMethod = Literal["GET", "POST", "PUT", "DELETE", "PATCH"]
StatusCode = Literal[200, 201, 204, 400, 401, 403, 404, 422, 500]

def request(method: HttpMethod, url: str) -> None:
    ...

request("GET", "/api")    # OK
request("FETCH", "/api")  # mypy ERROR — "FETCH" not in Literal

# Discriminated union
class SuccessResponse:
    status: Literal["success"]

class ErrorResponse:
    status: Literal["error"]
    message: str

Response = Union[SuccessResponse, ErrorResponse]

def handle(resp: Response) -> None:
    if resp.status == "success":
        reveal_type(resp)  # SuccessResponse — narrowed by discriminant
```

### 6.9 TypeGuard [3.10]

```python
from typing import TypeGuard, Any

def is_str_list(lst: list[Any]) -> TypeGuard[list[str]]:
    return all(isinstance(x, str) for x in lst)

def process(items: list[Any]) -> None:
    if is_str_list(items):
        # mypy narrows items to list[str] here
        print(items[0].upper())  # OK — .upper() is valid on str
```

Without `TypeGuard`, mypy would still treat `items` as `list[Any]` inside the `if` block and
`.upper()` would not be type-checked.

### 6.10 PEP 695 Type Parameter Syntax [3.12]

Before PEP 695 (verbose):

```python
from typing import TypeVar, Generic
T = TypeVar("T")

class Stack(Generic[T]):
    def __init__(self) -> None:
        self._items: list[T] = []
    def push(self, item: T) -> None:
        self._items.append(item)
    def pop(self) -> T:
        return self._items.pop()

type Alias = list[tuple[int, str]]  # not valid pre-3.12 as a `type` statement
```

After PEP 695 [3.12]:

```python
class Stack[T]:                        # T is automatically a TypeVar
    def __init__(self) -> None:
        self._items: list[T] = []
    def push(self, item: T) -> None:
        self._items.append(item)
    def pop(self) -> T:
        return self._items.pop()

def first[T](lst: list[T]) -> T:      # generic function
    return lst[0]

type Vector[T] = list[T]              # generic type alias
type Matrix = list[list[float]]       # simple type alias

# Bounded syntax [3.12]
def clamp[T: (int, float)](value: T, lo: T, hi: T) -> T:
    return max(lo, min(value, hi))
```

PEP 695 syntax is not pure sugar — the type parameters are lazily evaluated in their own scope, which
is why a `type` alias can reference a name defined later in the file — but the runtime does still
build `TypeVar` objects, reachable via `Stack.__type_params__`. Every actively maintained checker
(mypy, pyright, pyrefly, ty) handles it out of the box; mypy turned it on by default in 1.12 (it was
behind `--enable-incomplete-feature=NewGenericSyntax` in 1.11).

### 6.11 PEP 705 `ReadOnly` [3.13] — TypedDict field-level immutability

```python
from typing import TypedDict, ReadOnly  # [3.13]; typing_extensions>=4.9 backports it

class CachedUser(TypedDict):
    id: ReadOnly[int]          # must not change after the entry is cached
    name: str                  # still freely mutable

def refresh_name(entry: CachedUser, new_name: str) -> None:
    entry["name"] = new_name       # OK — name is not read-only
    entry["id"] = entry["id"] + 1  # mypy ERROR: "id" is read-only
```

A plain `TypedDict` field is mutable by anyone holding the dict — a real correctness hole whenever a
field is meant to stay fixed after construction, such as a cache key or a parsed response's primary
key. `ReadOnly[...]` documents and statically defends that invariant the same way `Final` does for a
plain variable, but it is checker-enforced only: nothing stops `entry["id"] = 999` at runtime, so it
catches the mistake in CI, not in production.

### 6.12 PEP 702 `@deprecated` [3.13] — checker-visible deprecation

```python
from warnings import deprecated

@deprecated("Use fetch_v2() instead; removed in v3.0")
def fetch(id: int) -> dict: ...

def fetch_v2(id: int) -> dict: ...

fetch(42)
# mypy/pyright/pyrefly: warning — "fetch" is deprecated: Use fetch_v2() instead; removed in v3.0
# runtime: also emits DeprecationWarning, unless @deprecated(msg, category=None) was used
```

`warnings.deprecated()` [PEP 702] stores the deprecation message on the decorated function, method,
or class so both the static checker and the runtime can surface it — every caller sees a warning at
the call site, not a comment nobody's tooling reads. Use it to version your own library API: mark the
old entry point deprecated the moment the replacement ships, and a checker turns every remaining
caller into a visible line item instead of a silent liability.

### 6.13 PEP 696 TypeVar Defaults [3.13] — explicit and inline forms

Explicit `TypeVar` form:

```python
from typing import Generic, TypeVar

T = TypeVar("T", default=int)

class Box(Generic[T]):
    def __init__(self, value: T | None = None) -> None:
        self.value = value

reveal_type(Box())       # Box[int]      -- no argument given, default kicks in
reveal_type(Box[str]())  # Box[str]      -- explicit argument overrides the default
```

PEP 695 inline form:

```python
class Box[T = int]:
    def __init__(self, value: T | None = None) -> None:
        self.value = value

def wrap[T = str](x: T | None = None) -> list[T]:
    return [] if x is None else [x]
```

**Ordering rule:** once a type parameter has a default, every type parameter declared after it must
also have one — the same left-to-right rule Python already enforces for function parameters with
defaults.

```python
class Bad[T1 = int, T2]: ...     # checker ERROR — T2 has no default but follows one
class Good[T1, T2 = int]: ...    # OK — defaults are trailing
```

### 6.14 PEP 728 closed TypedDict and `extra_items` [3.15]

A plain `TypedDict` is open: a structural subtype may carry any extra keys, so a checker treats it
as having unknown extra items of type `ReadOnly[object]`. Two class arguments change that.

```python
from collections.abc import Mapping
from typing import TypedDict   # [3.15]; typing_extensions backports closed and extra_items

class Labels(TypedDict, extra_items=str):   # known keys plus any extra str-valued keys
    team: str

class Point(TypedDict, closed=True):        # no keys beyond x and y, ever
    x: int
    y: int

labels: Labels = {"team": "infra", "env": "prod"}   # OK: extra key, str value
bad: Labels = {"team": "infra", "replicas": 3}      # ERROR: int is not str
as_map: Mapping[str, str] = labels                  # OK only because extra items are str
Point(x=1, y=2, z=3)                                # ERROR: closed, extra key not allowed
```

`closed=True` is the same as `extra_items=Never` and is the preferred spelling. Passing both
arguments raises `TypeError` at runtime; nothing else is enforced at runtime. Checker support
differs: mypy has supported `closed=True` since 2.2, but mypy 2.5 (2026-12-16) does not
support `extra_items`.

### 6.15 PEP 747 `TypeForm` and PEP 800 `@disjoint_base` [3.15]

`TypeForm[T]` annotates a value that is itself a type expression, such as `int`, `str | None`, or
`list[int]`. `type[T]` only accepts classes, so a function like `cast` or a validator factory that
takes `str | None` had no precise signature before.

```python
from typing import Any, TypeForm

def parse[T](form: TypeForm[T], raw: Any) -> T: ...

port = parse(int, "8080")            # T = int
name = parse(str | None, None)       # T = str | None; type[T] would reject this argument
```

At runtime `TypeForm(x)` returns `x` unchanged. `@typing.disjoint_base` marks a class whose
instances cannot share a layout with another disjoint base, which is how built-ins like `int` and
`str` behave. Library and stub authors use it so a checker can report `class C(int, str)` as
impossible and narrow `isinstance(x, int) and isinstance(x, str)` to `Never`; application code
rarely needs it.

### 6.16 `get_type_hints()` vs `__annotations__`

```python
from __future__ import annotations  # PEP 563 — stringified annotations
from typing import get_type_hints

class Node:
    value: int
    next: Node | None  # forward reference, legal because of the future-import

print(Node.__annotations__)
# {'value': 'int', 'next': 'Node | None'}  -- raw strings (PEP 563)

print(get_type_hints(Node))
# {'value': <class 'int'>, 'next': __main__.Node | None}  -- resolved type objects
```

Under PEP 563 `__annotations__` holds raw strings, and `get_type_hints()` evaluates them in the
defining module's namespace, resolving forward references. Under Python 3.14's PEP 649/749 default
the picture is different and often misremembered: annotations are compiled into a hidden
`__annotate__` function and evaluated only on first access, so `__annotations__` yields **real type
objects**, not strings — while still tolerating a forward reference that has not been defined yet at
class-creation time. To get strings back on 3.14, ask for them explicitly with
`annotationlib.get_annotations(Node, format=annotationlib.Format.STRING)`; to get objects that
degrade gracefully when a name is genuinely missing, use `Format.FORWARDREF`. Library code should
still call `get_type_hints()`, which normalises every mode to resolved objects.

All three storage modes funnel through the same resolver — the diagram makes that convergence
explicit, which is why "always call `get_type_hints()`" is safe advice regardless of mode.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["class Node:<br/>value: int"])
    mode{"Which annotation<br/>mode is in effect?"}
    rawStr("PEP 563 future-import<br/>__annotations__ holds strings")
    lazyObj("3.14 default, PEP 649<br/>__annotate__ runs on first read,<br/>yields type objects")
    liveObj("pre-3.14, no future-import<br/>evaluated eagerly at import")
    resolve("get_type_hints()<br/>resolves in module namespace")
    resolved(["resolved types<br/>e.g. int, Node or None"])

    start --> mode
    mode -->|"stringified"| rawStr --> resolve
    mode -->|"deferred"| lazyObj --> resolve
    mode -->|"eager"| liveObj --> resolve
    resolve --> resolved

    class start io
    class mode mathOp
    class rawStr frozen
    class lazyObj base
    class liveObj train
    class resolve mathOp
    class resolved train
```

### 6.17 FastAPI introspection pattern

FastAPI combines `inspect.signature()` with `get_type_hints()` to extract route parameter types
for automatic request parsing and OpenAPI schema generation:

```python
import inspect
from typing import get_type_hints, Annotated
from fastapi import FastAPI, Query

app = FastAPI()

@app.get("/items")
async def list_items(
    page: int = 1,
    size: Annotated[int, Query(ge=1, le=100)] = 20,
    q: str | None = None,
) -> list[str]:
    return []

# Internally, FastAPI does approximately:
sig = inspect.signature(list_items)
hints = get_type_hints(list_items, include_extras=True)
for name, param in sig.parameters.items():
    annotation = hints.get(name)
    default = param.default
    # Build Pydantic field from annotation + default
    # Generate OpenAPI parameter schema
```

`include_extras=True` is critical — without it, `get_type_hints()` strips the `Annotated` wrapper
and the `Query(ge=1, le=100)` metadata is lost, breaking validation constraints.

---

## 7. Real-World Examples

### FastAPI dependency with typed Protocol backend

```python
from typing import Protocol, TypeVar, runtime_checkable
from fastapi import FastAPI, Depends

T = TypeVar("T")

@runtime_checkable
class CacheBackend(Protocol):
    def get(self, key: str) -> str | None: ...
    def set(self, key: str, value: str, ttl: int = 300) -> None: ...

class RedisCache:
    def get(self, key: str) -> str | None: ...
    def set(self, key: str, value: str, ttl: int = 300) -> None: ...

class MemoryCache:
    _store: dict[str, str] = {}
    def get(self, key: str) -> str | None:
        return self._store.get(key)
    def set(self, key: str, value: str, ttl: int = 300) -> None:
        self._store[key] = value

def get_cache() -> CacheBackend:
    return RedisCache()

app = FastAPI()

@app.get("/cached/{key}")
async def read_cached(key: str, cache: CacheBackend = Depends(get_cache)) -> dict[str, str | None]:
    return {"value": cache.get(key)}
```

### Pydantic v2 with Annotated reusable validators

```python
from typing import Annotated
from pydantic import BaseModel, Field

PositiveInt  = Annotated[int, Field(gt=0)]
BoundedStr   = Annotated[str, Field(min_length=1, max_length=255)]
PercentFloat = Annotated[float, Field(ge=0.0, le=1.0)]

class Campaign(BaseModel):
    id: PositiveInt
    name: BoundedStr
    budget_usd: PositiveInt
    conversion_rate: PercentFloat
```

### LiteralString for SQL safety [3.11]

```python
from typing import LiteralString
import sqlite3

def safe_query(conn: sqlite3.Connection, table: LiteralString) -> list:
    return conn.execute(f"SELECT * FROM {table}").fetchall()

table_name = input("Enter table: ")
safe_query(conn, table_name)      # mypy ERROR — dynamic string, not LiteralString
safe_query(conn, "users")         # OK — string literal
```

---

## 8. Tradeoffs

| Dimension | Heavy typing (full coverage) | Light typing (minimal annotations) |
|---|---|---|
| Catch errors | Pre-runtime, at analysis time | Only at runtime |
| Refactoring safety | High — mypy/pyright surface all breakage | Low — silent failures |
| Onboarding speed | Slower — more to write | Faster initially |
| Maintenance cost | Lower long-term | Higher as codebase grows |
| Runtime overhead | Zero (static only) | Zero |
| Framework integration | Full (FastAPI, Pydantic exploit annotations) | Partial |
| Generic complexity | High — TypeVar, variance, ParamSpec are non-trivial | Not needed |

| Feature | Use case | Overhead |
|---|---|---|
| `TypeVar` | Generic functions and classes | None at runtime |
| `Protocol` | Pluggable backends, duck typing | None unless `@runtime_checkable` |
| `Annotated` | Metadata for validators (Pydantic) | Tiny — extra `_AnnotatedAlias` object |
| `Literal` | Discriminated unions, narrowing | None |
| `TypeGuard` | User-defined narrowing predicates | None |
| `ParamSpec` | Decorator signature preservation | None |
| `beartype` | Runtime type enforcement | ~0.1–1 µs per call |

---

## 9. When to Use / When NOT to Use

### Use type hints when:

- Writing library or framework code that others will import
- The function has non-obvious return types or complex generic behavior
- Using Pydantic, FastAPI, attrs, or dataclasses — these frameworks require annotations
- Working in a team where code review catches logic errors via `mypy --strict`
- Implementing plugin or backend systems where `Protocol` replaces ABC inheritance

### Use `Protocol` when:

- You want structural duck typing without coupling consumers to a specific ABC
- Defining interfaces for third-party classes you do not control (cannot inherit from)
- Testing — `Protocol` makes mock objects type-safe without inheriting a base class

### Use `TypeVar` / generics when:

- A function should work on multiple types while preserving type relationships
- Building generic data structures (queue, repository, cache wrapper)

### Do NOT over-annotate when:

- Simple one-off scripts where static analysis provides no team benefit
- Performance-critical inner loops — even though annotations have near-zero overhead, constant
  `get_type_hints()` calls in hot paths add latency
- Annotating `self` in every method with `TypeVar` pre-3.11 — use `Self` instead

### Avoid the class `TypeVar` in a method that needs its own:

- In a class `Generic[T]`, a method parameter of type `T` accepts only the type of that instance.
  Give a method that takes another type a second TypeVar, or use PEP 695 inline syntax, which
  declares it on the method (Pitfall 2).

---

## 10. Common Pitfalls

### Pitfall 1: Mutable covariant container (BROKEN → FIX)

```python
# BROKEN — list is invariant, not covariant
class Animal:
    pass

class Dog(Animal):
    def bark(self) -> None:
        print("woof")

class Cat(Animal):
    def meow(self) -> None:
        print("meow")

def add_cat(animals: list[Animal]) -> None:
    animals.append(Cat())      # legal — Cat is an Animal

dogs: list[Dog] = [Dog()]
add_cat(dogs)                  # mypy ERROR: Argument 1 has incompatible type "list[Dog]";
                               # expected "list[Animal]"
# At runtime if you bypassed the check: dogs[1].bark() -> AttributeError: Cat has no bark
```

The fix depends on intent:

```python
# FIX A — use Sequence (covariant, read-only) for read-only access
from collections.abc import Sequence

def count_animals(animals: Sequence[Animal]) -> int:
    return len(animals)

count_animals(dogs)    # OK — Sequence[Dog] is a Sequence[Animal]

# FIX B — keep list[Animal] consistently; do not pass list[Dog]
all_animals: list[Animal] = [Dog()]
add_cat(all_animals)   # OK — same list type throughout
```

### Pitfall 2: A method reuses the TypeVar of its class (BROKEN → FIX)

```python
# BROKEN: T in the method is the T of the class, not a new one
from typing import Generic, TypeVar
T = TypeVar("T")

class Box(Generic[T]):
    def __init__(self, value: T) -> None:
        self.value = value

    def replace(self, value: T) -> "Box[T]":
        return Box(value)

Box(1).replace("a")
# mypy ERROR: Argument 1 to "replace" of "Box" has incompatible type "str"; expected "int"
```

```python
# FIX: give the method its own type parameter
U = TypeVar("U")

class Box(Generic[T]):
    def __init__(self, value: T) -> None:
        self.value = value

    def replace(self, value: U) -> "Box[U]":
        return Box(value)

# Or with PEP 695 [3.12], where the scope is visible
class Box[T]:
    def __init__(self, value: T) -> None:
        self.value = value

    def replace[U](self, value: U) -> "Box[U]":
        return Box(value)

Box(1).replace("a")        # OK: Box[str]
```

Two separate functions can share one module-level `T`, because each function binds it anew.

### Pitfall 3: Missing `@runtime_checkable` then using `isinstance` (BROKEN → FIX)

```python
# BROKEN
from typing import Protocol

class Drawable(Protocol):
    def draw(self) -> None: ...

class Circle:
    def draw(self) -> None:
        print("O")

obj = Circle()
isinstance(obj, Drawable)
# TypeError: Instance and class checks can only be used with @runtime_checkable protocols
#
# A DIFFERENT TypeError exists and is often confused with this one:
#   TypeError: Protocols with non-method members don't support issubclass().
#              Non-method members: 'name'.
# That one comes from issubclass() -- never isinstance() -- on a Protocol that
# declares a plain data attribute, and it fires even WITH @runtime_checkable.
```

```python
# FIX
from typing import Protocol, runtime_checkable

@runtime_checkable
class Drawable(Protocol):
    def draw(self) -> None: ...

isinstance(Circle(), Drawable)  # True

# CAVEAT: @runtime_checkable only checks method presence, not signatures
class Broken:
    draw = 42   # not callable

isinstance(Broken(), Drawable)  # True at runtime — runtime_checkable is shallow
# mypy still catches this statically, but isinstance cannot
```

### Pitfall 4: `from __future__ import annotations` breaks `isinstance` with `str | None`

```python
# BROKEN — PEP 563 stringifies all annotations
from __future__ import annotations

def process(x: int | None) -> None:
    pass

import typing, inspect
# At runtime: process.__annotations__ == {'x': 'int | None', 'return': 'None'}
# isinstance(v, process.__annotations__['x']) fails: the value is the str
# 'int | None', not a type. get_type_hints(process) resolves it correctly IF the
# names are importable from the defining module -- a class defined in the CALLER's
# module, or inside a function body, is not, and raises NameError.
```

The fix is to always use `get_type_hints()` in library code that reads annotations at runtime, and
to not mix `from __future__ import annotations` with runtime `isinstance` on annotation objects. On
Python 3.14 the same failure mode reappears in a different disguise: the annotations are objects
again, but they are evaluated on *first access* rather than at import, so a `NameError` that used to
fire at import time now fires at whatever unrelated line first touches `__annotations__`. Use
`annotationlib.Format.FORWARDREF` when you need to introspect annotations that may not resolve.

### Pitfall 5: Forgetting `include_extras=True` in `get_type_hints()`

```python
# BROKEN — Annotated metadata silently stripped
from typing import Annotated, get_type_hints
from pydantic import Field

def handler(age: Annotated[int, Field(ge=0, le=150)]) -> None:
    pass

hints = get_type_hints(handler)          # strips Annotated!
# {'age': <class 'int'>}  -- Field(ge=0) is lost

# FIX
hints = get_type_hints(handler, include_extras=True)
# {'age': Annotated[int, FieldInfo(ge=0, le=150)]}
```

### Pitfall 6: Upgrading to mypy 2.x breaks `bytes` parameters (BROKEN → FIX)

mypy 2.0 (2026-05-06) turned on `--strict-bytes` by default. Per PEP 688, `bytearray` and
`memoryview` are no longer assignable to `bytes`, so code that type-checked clean on 1.x fails
after a version bump with no source change.

```python
# BROKEN on mypy 2.0+: passes on 1.x because bytearray was promoted to bytes
def checksum(data: bytes) -> int:
    return sum(data) & 0xFFFF

buf = bytearray(4096)
checksum(buf)               # error: Argument 1 has incompatible type "bytearray"; expected "bytes"
checksum(memoryview(buf))   # same error

# FIX: annotate what the function accepts, not the narrowest name
def checksum(data: bytes | bytearray | memoryview) -> int:
    return sum(data) & 0xFFFF
# Use collections.abc.Buffer [3.12] when the body only wraps the input in memoryview().
```

The same release also enabled `--local-partial-types` and changed `--allow-redefinition` to the
flexible semantics of 1.x's `--allow-redefinition-new`, so a project that sets
`--allow-redefinition` now gets an error for two annotations of one variable in a function
(`--allow-redefinition-old` restores the old rule). Pin mypy in the lock file and upgrade it in
its own commit.

---

## 11. Technologies & Tools

| Tool | Role | Strictness | Speed | IDE integration | Runtime overhead |
|---|---|---|---|---|---|
| **mypy** | Static type checker (reference implementation of the typing PEPs); 2.5.0 released 2026-12-16 | High (`--strict` mode); gradual by default; 2.0 enabled `--strict-bytes` and `--local-partial-types` by default | Moderate; 2.4 makes the Ruff-based native parser the default and parallel checking (`-n N`, `-n auto`, capped at 8 workers) stable but still opt-in | VS Code via the Mypy Type Checker extension; PyCharm built-in | None |
| **pyright** | Static type checker (Microsoft) | Very high; stricter than mypy on generics and narrowing | Fast, incremental; written in TypeScript and run on Node, so it needs no Python environment of its own | VS Code Pylance (Pylance is the pyright-backed extension); Neovim via LSP | None |
| **pyrefly** | Static type checker (Meta), written in Rust; reached v1.0.0 on 2026-05-12, v1.4.0 on 2026-10-15 | High; default checker for Instagram's ~20M-line codebase, also adopted by PyTorch, JAX, and the NumPy/Pandas stubs | Very fast — on pyrefly's own benchmarks, checking pandas takes 1.9s versus pyright's 144s | VS Code extension | None |
| **ty** | Static type checker (Astral), written in Rust; still beta, 0.0.x versioning with breaking changes possible between releases | Improving, but not yet a safe team default given the beta status | Very fast — Astral claims 10x-100x mypy/pyright on cold checks | VS Code extension | None |
| **ruff** | Linter + formatter; `ruff check --select=ANN` for annotation enforcement | Linting rules, not full type inference | Extremely fast (Rust) | VS Code ruff extension; pre-commit | None |
| **beartype** | Runtime type checker | Enforces annotations at function call time | ~0.1–1 µs per decorated call, measured on CPython 3.13; O(1) strategy avoids full traversal | Minimal — decorators | Sub-microsecond per call |

**Choosing among them in 2026:** mypy is the reference implementation and the conservative default —
slower, but the most predictable and the one every other checker is measured against. pyright leads
on conformance breadth and is the engine behind Pylance, so VS Code users get it for free. pyrefly is
the production-proven fast option — Rust-based, hit 1.0 this year, and already the default at Meta
for Instagram. ty is comparably fast but still beta with breaking changes possible between any two
releases, so it is one to watch rather than one to standardise a team on yet. The official
`python/typing` conformance suite reports only per-category results (e.g. a checker's score on "Type
annotations" vs. "Generics") with no blended overall percentage — treat any single conformance number
you see quoted elsewhere as someone else's aggregation, not an official figure.

**mypy configuration (`pyproject.toml`):**

```toml
[tool.mypy]
python_version = "3.14"
strict = true
warn_return_any = true
warn_unused_ignores = true
disallow_untyped_defs = true
num_workers = "auto"   # mypy 2.4+: parallel checking; needs the native parser (the 2.4 default)
```

**pyright configuration (`pyrightconfig.json`):**

```json
{
  "pythonVersion": "3.14",
  "typeCheckingMode": "strict",
  "reportMissingTypeStubs": false
}
```

**beartype integration:**

```python
from beartype import beartype

@beartype
def add(x: int, y: int) -> int:
    return x + y

add(1, "2")  # BeartypeCallHintParamViolation raised at runtime
```

#### Decoding the runtime-enforcement budget

**What this actually says.** "Runtime type checking is free per call and expensive per loop — the only number that matters is how many decorated calls sit on the path you care about."

The `~0.1-1 us per call` figure in the tables above is meaningless in isolation. Multiplied by a call count it becomes a decision rule, and the decision flips entirely depending on whether the decorated function is called once per request or once per row.

| Symbol | What it is |
|--------|------------|
| `c` | Per-call overhead of a `@beartype`-decorated function: `0.1-1 us`, depending on hint complexity |
| `N` | Number of decorated calls on the path being measured |
| `c x N` | Total added latency — the only figure worth comparing against a budget |
| O(1) strategy | beartype's default: it spot-checks one element of a container, not all of them |
| Static checking | mypy / pyright. `c = 0` at runtime because the work happened before execution |

**Walk one example.** Price the same decorator at three very different call counts. The bracket comes
from measurement on CPython 3.13: two `int` parameters cost about `0.15 us`, nested container hints
about `0.54 us`, and beartype's own documentation quotes "around 1 us" as the upper end.

```
                                     at c = 0.1 us    at c = 1 us
  1 call    (one API boundary)         0.0001 ms        0.001 ms
  50 calls  (a request's service layer) 0.005 ms        0.05  ms
  1,000 calls                           0.1   ms        1.0   ms
  100,000 calls (per-row in a loop)    10     ms      100     ms

  against a 100 ms request budget:
    50 decorated calls at 1 us  =   0.05 ms =   0.05 % of budget  -> negligible
    100,000 calls      at 1 us  = 100    ms = 100    % of budget  -> the request
                                                                     is now 2x slower
```

The guidance in Best Practice 11 — "use `beartype` for runtime enforcement in critical paths" — is really this arithmetic. Decorate the **boundary** functions where untrusted data enters (one call per request, at most `0.001 %` of budget), and never decorate the per-row helper inside the loop it feeds (`100,000` calls at 1 us use up the whole request budget alone). The overhead is not a property of beartype; it is a property of where you put the decorator.

**Why the O(1) strategy matters here.** Checking `list[str]` exhaustively would cost `O(len(list))`, so a 100,000-element list would make a *single* call expensive and `c` would stop being a constant at all. beartype instead samples one element per call, keeping `c` flat regardless of container size. The trade is that a list whose 40,000th element is an `int` may pass — runtime enforcement is a probabilistic net across many calls, not a proof. That is exactly why it complements `mypy --strict` rather than replacing it: the static checker gives you the proof, beartype catches what crosses the boundary from code the checker never saw.

See `../fastapi/pydantic_v2_deep_dive/pydantic_v2_deep_dive.md` for how Pydantic v2 uses `Annotated` and `TypeVar` for
validation at a framework level.

Compare with Java erasure in `../../java/generics_and_type_system/generics_and_type_system.md` — both Python and
Java erase generic parameters at runtime, but Python retains the annotation strings in
`__annotations__` while Java loses them entirely at the bytecode level.

---

## 12. Interview Questions with Answers

**Q1: What is the difference between `TypeVar` with a bound and one with constraints?**
**Short:** A bounded TypeVar accepts any subtype of one type, while a constrained TypeVar accepts only an exact listed set.
A bounded TypeVar (`T = TypeVar("T", bound=Foo)`) accepts `Foo` and any subtype of `Foo` — an
open set. A constrained TypeVar (`T = TypeVar("T", str, bytes)`) accepts exactly those listed types
(closed set) and treats subtypes as their parent constraint. Use bounds when you need any subtype;
use constraints when you need an exact one-of selection.

**Q2: Why is `list` invariant while `Sequence` is covariant in Python's type system?**
**Short:** list is invariant because it supports writes that could corrupt it, while read-only Sequence is safely covariant.
`list` is invariant because it supports both reads (`__getitem__`) and writes (`__setitem__`,
`append`). If `list[Dog]` were covariant and accepted where `list[Animal]` is expected, you could
`append(Cat())` to a `list[Dog]`, corrupting it. `Sequence` is read-only (no mutation methods), so
accepting `Sequence[Dog]` where `Sequence[Animal]` is expected is safe — you only ever read
Animals, and every Dog is an Animal.

**Q3: How does `Protocol` differ from an ABC, and when do you choose one over the other?**
**Short:** Protocol matches structurally without inheritance, while an ABC requires explicit subclassing to satisfy it.
`Protocol` is structurally typed — any class with the required attributes/methods satisfies it
without inheritance. ABC is nominally typed — subclasses must explicitly inherit. Choose `Protocol`
when defining interfaces for third-party classes you do not control, for plugin architectures, and
for testing (mock objects satisfy protocols without inheriting base classes). Use ABC when you want
to enforce inheritance hierarchy and provide shared implementation via `@abstractmethod`.

**Q4: What is `ParamSpec` and what problem does it solve that `TypeVar` cannot?**
**Short:** ParamSpec captures a callable's parameter list on its own, so a checker can verify the wrapper and the decorator can still change the return type.
`ParamSpec` [3.10] captures the full parameter list (positional + keyword) of a callable, not just
a single type. A decorator typed `Callable[..., R] -> Callable[..., R]` loses the parameter names and
types, which breaks IDE autocomplete and mypy checks on arguments. One `TypeVar` for the whole
callable (`F -> F`) keeps the signature for callers, but the wrapper inside needs a `cast`, so nothing
checks it, and the decorator cannot declare another return type. `ParamSpec` separates the parameters
from the result: with `*args: P.args, **kwargs: P.kwargs` the checker verifies the wrapper, and
`Callable[P, R] -> Callable[P, Awaitable[R]]` is possible.

**Q5: What does `@runtime_checkable` do and what is its limitation?**
**Short:** @runtime_checkable enables isinstance checks on a Protocol, but the check only verifies names, not signatures.
It enables `isinstance()` checks against a `Protocol` at runtime. Without it, `isinstance(x,
MyProtocol)` raises `TypeError`. The limitation: the check is shallow — it only verifies that
attributes and methods with the required names exist, not that their signatures match. A method
with the wrong signature or even a non-callable attribute with the right name passes the check.
Static checkers (mypy) are stricter and check signatures.

**Q6: Explain how FastAPI uses type annotations to build its request validation logic.**
**Short:** FastAPI reads type hints with include_extras=True to turn each parameter annotation into a Pydantic validation field.
FastAPI calls `get_type_hints(endpoint, include_extras=True)` to retrieve the full annotated types
(including `Annotated` metadata) and `inspect.signature()` to retrieve defaults. It maps each
parameter annotation to a Pydantic field, then generates a validation model for query parameters,
path parameters, body, and headers. The `include_extras=True` flag is critical — without it,
`Annotated[int, Query(ge=1)]` reduces to `int` and the `Query` constraint is dropped silently.

**Q7: What is the difference between `__annotations__` and `get_type_hints()`?**
**Short:** __annotations__ holds raw, possibly unresolved values, while get_type_hints always returns resolved type objects.
`__annotations__` is a raw dict on the class or function whose contents depend on the annotation mode, while `get_type_hints()` always returns resolved type objects. Under PEP 563 (`from __future__ import annotations`) the dict holds strings. Under Python 3.14's PEP 649/749 default the annotations are compiled into a hidden `__annotate__` function and evaluated lazily on first access, so the dict holds real objects — the common misconception is that 3.14 stores strings, which it does not; `annotationlib.get_annotations(obj, format=Format.STRING)` is how you ask for strings there. `get_type_hints()` evaluates and resolves forward references like `"Node | None"` in the defining module's namespace, which is why library code that reads annotations at runtime should always go through it rather than touching `__annotations__` directly.

**Q8: How does `Annotated` enable Pydantic v2's field-level validation without subclassing?**
**Short:** Annotated[int, Field(gt=0)] lets Pydantic v2 attach reusable field validation metadata without subclassing a model.
`Annotated[int, Field(gt=0)]` stores `Field(gt=0)` as metadata alongside the base type `int`.
Pydantic v2 calls `get_type_hints(model, include_extras=True)`, extracts the `FieldInfo` object
from the `Annotated` metadata tuple, and builds a JSON Schema validator from it. This lets you
define reusable validated type aliases (`PositiveInt = Annotated[int, Field(gt=0)]`) that compose
across multiple models without inheritance, unlike Pydantic v1 validators which required
`@validator` classmethods.

**Q9: What is `TypeGuard` and how does it differ from a plain boolean check?**
**Short:** TypeGuard lets a user-defined predicate narrow a variable's type the same way isinstance narrows it for mypy.
A plain `if isinstance(x, str)` allows mypy to narrow `x` to `str` inside the block because mypy
has built-in knowledge of `isinstance`. `TypeGuard` [3.10] extends this to *user-defined*
predicates — if a function returns `TypeGuard[list[str]]`, mypy narrows the checked variable to
`list[str]` in the `if` branch. Without it, a predicate returning `bool` triggers no narrowing at all
and the original broad type persists. The follow-up question is `TypeIs` [3.13, PEP 742]: it narrows
the `else` branch too, by subtracting the guarded type, and intersects rather than overwrites in the
`if`. For `v: int | str`, a `TypeIs[str]` predicate yields `str` / `int` across the two branches
where `TypeGuard[str]` yields `str` / `int | str`. Default to `TypeIs`, since it matches `isinstance`
semantics; use `TypeGuard` only when the negative branch legitimately proves nothing.

**Q10: What are the rules for when a TypeVar should be covariant vs contravariant vs invariant?**
**Short:** Mark a TypeVar covariant if the class only produces values of that type, contravariant if it only consumes them.
Use the producer/consumer mnemonic: if a class only *produces* (returns) values of type T, mark T
covariant — it is safe to substitute a subtype. If a class only *consumes* (accepts) values of type
T, mark T contravariant — it is safe to substitute a supertype. If a class does both (e.g., a
read-write container), T must be invariant. A common heuristic: if you can describe the generic
container as "a source of T", use covariant; if "a sink for T", use contravariant; if both, leave
invariant.

**Q11: How does PEP 695 [3.12] improve generic syntax over the pre-3.12 approach?**
**Short:** PEP 695 adds inline generic syntax like def f[T], removing the need for separate module-level TypeVar declarations.
PEP 695 introduces inline type parameter syntax: `def f[T](x: T) -> T:` instead of
`T = TypeVar("T"); def f(x: T) -> T:`. This eliminates module-level TypeVar declarations, removes
the need for `Generic[T]` base class, avoids TypeVar name string duplication (`TypeVar("T")` where
`"T"` must match the variable name), and scopes the type parameter to its function or class. The
`type` statement (`type Vector[T] = list[T]`) also replaces the verbose `TypeAlias` annotation.

**Q12: What is `LiteralString` [3.11] and why does it matter for security?**
**Short:** LiteralString only accepts actual string literals, letting static checkers catch SQL-injection-prone code at analysis time.
`LiteralString` is a type that can only be satisfied by actual string literals or concatenations of
literals — not by dynamically constructed strings. This allows static checkers to reject code like
`safe_query(conn, f"SELECT * FROM {user_input}")` where the function signature requires
`LiteralString`, preventing SQL injection and similar injection attacks at analysis time rather than
relying solely on runtime sanitization.

**Q13: How do you type a function that accepts either `str` or `bytes` and returns the same type?**
**Short:** A constrained TypeVar like AnyStr forces a function's return type to match whichever of str or bytes it received.
Use a constrained TypeVar: `AnyStr = TypeVar("AnyStr", str, bytes)`. This is different from
`str | bytes` as a return type — with `str | bytes`, a function accepting `str` could be declared
as returning `bytes`. With `AnyStr`, mypy enforces that the return type matches the input type:
`def trim(x: AnyStr) -> AnyStr:` returns `str` when given `str` and `bytes` when given `bytes`.
A function that turns `bytes` into `str` does not fit this pattern: its return type is plain `str`.

**Q14: What is `Self` [3.11] and when does it replace a TypeVar?**
**Short:** Self refers to the current class including subclasses, replacing the manual bound TypeVar builder pattern needed before 3.11.
`Self` refers to the type of the current class in a method signature, including subclasses. Before
3.11, fluent builder patterns required `SelfT = TypeVar("SelfT", bound="Builder")` and using
`SelfT` as both the parameter type of `cls` and the return type. `Self` makes this implicit —
`def clone(self) -> Self:` automatically resolves to the concrete subclass type when called on a
subclass. This is important for inheritance: if `SubBuilder(Builder)` inherits `clone`, the return
type is `SubBuilder`, not `Builder`.

**Q15: How does variance interact with `Callable` types?**
**Short:** Callable types are contravariant in their parameters and covariant in their return type, matching Liskov substitution.
`Callable[[Param], Return]` is contravariant in its parameter types and covariant in its return
type, matching Liskov Substitution Principle. A `Callable[[Animal], str]` is a subtype of
`Callable[[Dog], str]` — a function that handles any Animal can certainly handle a Dog (more
general parameter = subtype of callable). A `Callable[[Dog], Dog]` is a subtype of
`Callable[[Dog], Animal]` — a function returning a Dog satisfies anywhere a function returning
Animal is expected (return types are covariant). This mirrors how function types work mathematically
and is enforced by mypy's callable variance rules.

**Q16: What problem does PEP 705's `ReadOnly[...]` solve for `TypedDict`?**
**Short:** ReadOnly marks a TypedDict field so a checker rejects any write to it, closing a mutability hole plain TypedDict leaves open.
A plain `TypedDict` field is mutable by any code holding a reference to the dict, even when the
producer relies on that field never changing after construction — a real correctness hole for a
cache key or a parsed response's primary key. `ReadOnly[int]` [PEP 705, 3.13] tells the type checker
to reject any assignment to that field after construction, the same discipline `Final` gives a plain
variable. It is enforced only by the type checker — nothing stops a plain `dict.__setitem__` write at
runtime — so it documents and statically defends an invariant it cannot police at runtime.

**Q: How does a closed `TypedDict` differ from an open one for assignability?**
**Short:** An open TypedDict may hold unknown extra keys typed as object, so it only fits Mapping[str, object]; closed=True (3.15) forbids extras, so its known value types decide what it fits.

A plain `TypedDict` is open: any structural subtype can add keys, so the checker models it as
having unknown extra items of type `ReadOnly[object]`. That is why `Movie` with only `str` fields is
still not assignable to `Mapping[str, str]`, and why `.items()` yields `object` values. PEP 728
[3.15] adds `closed=True`, which forbids extra keys (equal to `extra_items=Never`), and
`extra_items=T`, which allows extra keys whose values are `T`. A closed `TypedDict` whose fields
are all `str` is assignable to `Mapping[str, str]`, and one with `extra_items=str` is too. The
direction matters: a closed or `extra_items` TypedDict is assignable to an open one with the same
keys, but an open one is not assignable to a closed one, because its hidden extras could be
anything. Construction follows the same rule: `Point(x=1, y=2, z=3)` errors on a closed type.
None of it is checked at runtime, and mypy 2.5 supports `closed` but not `extra_items`.

**Q17: How does `@deprecated` from PEP 702 change the discipline of retiring an API?**
**Short:** warnings.deprecated() marks a callable so every static checker flags callers, turning a comment convention into an enforced signal.
`warnings.deprecated(msg)` [PEP 702, 3.13] decorates a function, method, or class and stores the
message where both the type checker and the runtime can see it. mypy, pyright, and pyrefly report
every call site as a warning naming the decorated symbol and your message; at runtime the decorator
also emits a `DeprecationWarning` through the normal `warnings` machinery, unless you pass
`category=None` to keep it static-only. This replaces the old convention of a `# deprecated, use X
instead` comment nobody's tooling reads — the discipline is versioning your own API so every caller
gets a build-time nudge, not a runtime surprise months later.

**Q18: What ordering rule governs TypeVar defaults under PEP 696, and why?**
**Short:** A TypeVar with a default cannot precede one without a default, the same left-to-right rule Python enforces for function parameters.
PEP 696 [3.13] lets a `TypeVar` carry a `default` (`T = TypeVar("T", default=int)`, or inline
`class Box[T = int]:`) so a generic can be used unparameterized and still resolve to a concrete type.
The ordering rule mirrors positional function parameters: once a type parameter has a default, every
type parameter after it must also have one — `class Bad[T1 = int, T2]:` is a checker error because
`T2` would have no way to receive a value when `T1` falls back to its default. Keep defaulted
parameters trailing, exactly like optional function arguments.

---

## 13. Best Practices

1. **Annotate all public API boundaries** — functions, methods, and class attributes in modules
   intended for import. Internal helper functions can be left unannotated or use `# type: ignore`.

2. **Use `Sequence` instead of `list` for read-only parameters** — signals intent, enables
   covariant usage, and prevents callers from worrying about mutation.

3. **Use `Mapping` instead of `dict` for read-only parameters** — same rationale as `Sequence`.

4. **Prefer `Protocol` over ABC for plugin interfaces** — structural typing decouples consumers
   from the inheritance hierarchy and makes testing easier (mock objects need not inherit).

5. **Always pass `include_extras=True`** to `get_type_hints()` in any code that consumes
   `Annotated` metadata — forgetting this silently drops all validation constraints.

6. **Use PEP 695 syntax [3.12] for new code** — `def f[T](x: T) -> T:` is cleaner and avoids
   the TypeVar name-string duplication trap.

7. **Give a method its own TypeVar when its type is not the type of the instance**: a method that
   uses the class's `T` accepts only that type. PEP 695 inline syntax makes the scope visible.

8. **Use `Self` [3.11] for fluent builders and `classmethod` return types** — avoids a TypeVar
   and correctly types subclass return types.

9. **Use `LiteralString` [3.11] at any SQL/HTML/shell interpolation boundary** — provides static
   injection-safety guarantee with zero runtime cost.

10. **Run `mypy --strict` in CI** — gradual typing provides false security; `--strict` disallows
    implicit `Any` and forces explicit annotations at all boundaries.

11. **Use `beartype` for runtime enforcement in critical paths** — particularly useful in libraries
    where you cannot trust callers to run a static checker. The O(1) checking strategy adds
    minimal overhead while catching type mismatches.

12. **Type aliases with `type` statement [3.12] or `TypeAlias` [3.10]** — document intent and
    avoid re-typing long `Annotated[...]` expressions across multiple models.

    ```python
    # [3.10] TypeAlias
    from typing import TypeAlias
    UserId: TypeAlias = Annotated[int, Field(gt=0)]

    # [3.12] type statement
    type UserId = Annotated[int, Field(gt=0)]
    ```

13. **Forward references in string form for cross-module types** — use `"ClassName"` strings or
    `from __future__ import annotations` consistently; never mix eager and deferred modes in the
    same file.

---

## 14. Case Study

### Typing a Generic Repository Pattern for FastAPI

This case study implements a typed generic `Repository[T]` class with a `Protocol`-based DB
backend, validated IDs via `Annotated`, and demonstrates a variance bug and its fix.

#### Setup

```python
from __future__ import annotations

from typing import Annotated, Protocol, TypeVar, Generic, Any, runtime_checkable
from pydantic import BaseModel, Field

# Validated ID type — positive integer only
EntityId = Annotated[int, Field(gt=0, description="Auto-incremented primary key")]
```

#### Define the DB backend Protocol

```python
@runtime_checkable
class DbBackend(Protocol):
    """Structural interface — any class with these methods qualifies."""

    def fetch_one(self, table: str, id_: int) -> dict[str, Any] | None: ...
    def fetch_all(self, table: str) -> list[dict[str, Any]]: ...
    def insert(self, table: str, data: dict[str, Any]) -> int: ...
    def delete(self, table: str, id_: int) -> bool: ...
```

#### Define entity models

```python
class User(BaseModel):
    id: EntityId | None = None
    name: Annotated[str, Field(min_length=1, max_length=255)]
    email: Annotated[str, Field(pattern=r"^[^@]+@[^@]+\.[^@]+$")]

class Product(BaseModel):
    id: EntityId | None = None
    name: Annotated[str, Field(min_length=1)]
    price_usd: Annotated[float, Field(gt=0.0)]
```

#### BROKEN version — variance mistake

```python
# BROKEN — T is invariant; Repository[User] is NOT a Repository[BaseModel]
T = TypeVar("T")

class Repository(Generic[T]):
    def __init__(self, db: DbBackend, table: str, model: type[T]) -> None:
        self._db = db
        self._table = table
        self._model = model

    def get(self, id_: EntityId) -> T | None:
        row = self._db.fetch_one(self._table, id_)
        if row is None:
            return None
        return self._model(**row)

    def list_all(self) -> list[T]:
        rows = self._db.fetch_all(self._table)
        return [self._model(**row) for row in rows]

    def create(self, obj: T) -> EntityId:
        data = obj.model_dump(exclude={"id"})  # type: ignore[union-attr]
        # BROKEN: T has no .model_dump() — TypeVar is unconstrained, mypy cannot verify this
        return self._db.insert(self._table, data)

def print_all(repo: Repository[BaseModel]) -> None:
    for item in repo.list_all():
        print(item.model_dump())

user_repo: Repository[User] = Repository(db, "users", User)
print_all(user_repo)
# mypy ERROR: Argument 1 to "print_all" has incompatible type
# "Repository[User]"; expected "Repository[BaseModel]"
# Repository is invariant — Repository[User] is NOT Repository[BaseModel]
```

#### FIX — bounded TypeVar + covariant read interface

The fix has two parts:
1. Bound `T` to `BaseModel` so `.model_dump()` is statically safe.
2. Split the interface: a covariant `ReadRepository` for read-only callers, and the full
   `Repository` (invariant) for read-write callers.

```python
from typing import TypeVar, Generic, Protocol, Annotated, runtime_checkable, Any
from collections.abc import Sequence
from pydantic import BaseModel, Field

EntityId = Annotated[int, Field(gt=0)]

# Bound TypeVar — T must be a BaseModel subtype
T = TypeVar("T", bound=BaseModel)

# Covariant read-only view — safe to use Repository[User] where ReadRepository[BaseModel] expected
T_co = TypeVar("T_co", bound=BaseModel, covariant=True)

class ReadRepository(Protocol[T_co]):
    """Covariant read-only interface — producers only."""
    def get(self, id_: int) -> T_co | None: ...
    def list_all(self) -> Sequence[T_co]: ...

class Repository(Generic[T]):
    """Full read-write repository — invariant."""

    def __init__(self, db: DbBackend, table: str, model: type[T]) -> None:
        self._db = db
        self._table = table
        self._model = model

    def get(self, id_: int) -> T | None:
        row = self._db.fetch_one(self._table, id_)
        return self._model(**row) if row is not None else None

    def list_all(self) -> list[T]:
        return [self._model(**row) for row in self._db.fetch_all(self._table)]

    def create(self, obj: T) -> int:
        data = obj.model_dump(exclude={"id"})
        # OK — T is bound to BaseModel, so .model_dump() is guaranteed by mypy
        return self._db.insert(self._table, data)

    def delete(self, id_: int) -> bool:
        return self._db.delete(self._table, id_)
```

#### In-memory backend (satisfies DbBackend Protocol without inheriting it)

```python
class InMemoryDb:
    """Satisfies DbBackend Protocol structurally."""

    def __init__(self) -> None:
        self._store: dict[str, dict[int, dict[str, Any]]] = {}
        self._seq: dict[str, int] = {}

    def fetch_one(self, table: str, id_: int) -> dict[str, Any] | None:
        return self._store.get(table, {}).get(id_)

    def fetch_all(self, table: str) -> list[dict[str, Any]]:
        return list(self._store.get(table, {}).values())

    def insert(self, table: str, data: dict[str, Any]) -> int:
        self._seq[table] = self._seq.get(table, 0) + 1
        new_id = self._seq[table]
        self._store.setdefault(table, {})[new_id] = {**data, "id": new_id}
        return new_id

    def delete(self, table: str, id_: int) -> bool:
        return self._store.get(table, {}).pop(id_, None) is not None
```

#### FastAPI routes

```python
from fastapi import FastAPI, HTTPException, Depends

app = FastAPI()
_db = InMemoryDb()

def get_user_repo() -> Repository[User]:
    return Repository(_db, "users", User)

def get_product_repo() -> Repository[Product]:
    return Repository(_db, "products", Product)

@app.post("/users", status_code=201)
async def create_user(
    user: User,
    repo: Repository[User] = Depends(get_user_repo),
) -> dict[str, int]:
    new_id = repo.create(user)
    return {"id": new_id}

@app.get("/users/{user_id}")
async def get_user(
    user_id: EntityId,                       # Annotated[int, Field(gt=0)] — FastAPI validates
    repo: Repository[User] = Depends(get_user_repo),
) -> User:
    result = repo.get(user_id)
    if result is None:
        raise HTTPException(status_code=404, detail="User not found")
    return result

@app.get("/products")
async def list_products(
    repo: Repository[Product] = Depends(get_product_repo),
) -> list[Product]:
    return repo.list_all()
```

#### Read-only caller — now works with covariant Protocol

```python
def audit_all(repo: ReadRepository[BaseModel]) -> None:
    """Accepts any read repository of any BaseModel subtype."""
    for item in repo.list_all():
        print(item.model_dump_json())

user_repo: Repository[User] = Repository(_db, "users", User)
audit_all(user_repo)    # OK — Repository[User] structurally satisfies ReadRepository[BaseModel]
                        # because ReadRepository is covariant in T_co
```

#### mypy verification

```
$ mypy --strict case_study.py
Success: no issues found in 1 source file
```

Key outcomes from this case study:

- Bounding `T` to `BaseModel` gives mypy the information it needs to type-check `.model_dump()`
  without casts or `# type: ignore`.
- Splitting invariant `Repository` (read-write) from covariant `ReadRepository` (read-only)
  solves the substitution problem: audit functions that only read can accept any entity type.
- The `InMemoryDb` class satisfies `DbBackend` without inheritance — structural typing makes it
  trivial to swap backends in tests.
- `Annotated[int, Field(gt=0)]` on `EntityId` is validated by FastAPI at the route boundary
  with zero extra code — the `Field` metadata flows through `get_type_hints(include_extras=True)`.
- See `../fastapi/pydantic_v2_deep_dive/pydantic_v2_deep_dive.md` for deeper coverage of `Annotated` field composition
  and `model_rebuild()` for forward-reference resolution.
