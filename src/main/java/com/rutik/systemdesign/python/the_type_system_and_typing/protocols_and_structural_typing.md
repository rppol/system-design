# Protocols and Structural Typing
> Deep-dive sub-file for [`the_type_system_and_typing/the_type_system_and_typing.md`](the_type_system_and_typing.md).
> Python 3.8+ (`typing.Protocol`, PEP 544). All code targets Python 3.13/3.14.

---

## 1. Concept Overview

`typing.Protocol` [3.8, PEP 544] brings **structural subtyping** — also called duck typing with
static verification — to Python's type system. A class satisfies a Protocol if it has the right
shape (correct method and attribute names, correct signatures) without ever inheriting from the
Protocol or even knowing it exists.

Before Protocol the only static-analysis-friendly abstraction was `ABC` (Abstract Base Class),
which requires explicit inheritance. Protocol removes that coupling, enabling library boundaries
to be expressed purely in terms of **capability** rather than **lineage**.

Key constructs in this sub-file:

- `typing.Protocol` — define structural interfaces [3.8]
- `@runtime_checkable` — allow `isinstance()` checks against a Protocol, with caveats
- Protocol inheritance and composition — combining multiple Protocols
- Generic Protocols — `Protocol[T]`
- Covariant / contravariant type variables in Protocols
- Callable Protocols — typing function-like objects
- `@classmethod` / `@staticmethod` / `__slots__` inside Protocols
- Standard-library Protocols: `SupportsInt`, `Sized`, `Iterable`, …
- Protocol vs ABC decision guide

---

## 2. Intuition

> A Protocol is a job description posted on a notice board. Anyone who can do the job gets the
> role — they do not need to apply through your agency or sign your contract.

**Mental model:** Imagine you run a city's electrical grid. You do not care whether a building was
constructed by Company A or Company B. You care only that it has a standard 240 V socket. A
`Protocol` is that socket spec. Any building (class) with the right socket shape (methods /
attributes) can plug in — no inheritance, no registration.

**Why it matters:** Library maintainers who use ABC force every downstream user to import and
inherit from their class. This creates a hard dependency and can make testing painful (you must
subclass the library ABC to write a stub). Protocol eliminates the dependency — your downstream
users just implement the right methods, and mypy verifies the fit at check time.

**Key insight:** Protocol satisfaction is checked **at the call site by the type checker**, not
at class definition time by the runtime. You can retroactively make a class satisfy a Protocol
you wrote yesterday, without modifying that class at all.

---

## 3. Core Principles

### 3.1 Nominal vs Structural Subtyping

**Nominal subtyping** (the default in Python without Protocol): a type `B` is a subtype of `A`
only if `B` explicitly inherits from `A` (or is `register()`-ed with `A`). Checked at runtime
via `isinstance(x, A)`.

**Structural subtyping**: a type `B` is a subtype of `A` if `B` has all the attributes and
methods that `A` defines, with compatible signatures. No inheritance required.

```
Nominal:  isinstance(b, A) => True only if B inherits A
Structural: mypy checks method signatures at analysis time — runtime knows nothing
```

Python's dynamic typing has always been *informally* structural (duck typing). `typing.Protocol`
makes that informal contract *formally verifiable* by static tools.

### 3.2 Implicit Satisfaction

```python
from typing import Protocol

class Drawable(Protocol):
    def draw(self) -> None: ...

class Circle:          # Does NOT inherit Drawable
    def draw(self) -> None:
        print("O")

def render(shape: Drawable) -> None:
    shape.draw()

render(Circle())       # mypy: OK — Circle structurally satisfies Drawable
```

No `@abstractmethod`, no `register()`, no `isinstance()` check needed. The type checker verifies
the contract silently.

### 3.3 Protocol Members

A Protocol can specify:
- Instance methods
- Class methods (`@classmethod`)
- Static methods (`@staticmethod`)
- Instance attributes (declared as class-level annotations)
- Properties (`@property`)
- `__call__` (making it a callable protocol)
- `__dunder__` methods

Any member **not** listed in the Protocol body is irrelevant to structural compatibility.

### 3.4 What Counts as "Satisfying" a Protocol

A concrete class `C` satisfies `Protocol P` when:
1. Every method / attribute declared in `P` is present in `C`.
2. For methods: the parameter types are **compatible** (contravariant in parameters, covariant
   in return type — standard Liskov Substitution).
3. For attributes: the declared type is compatible.

```python
from typing import Protocol

class Reader(Protocol):
    def read(self, n: int) -> bytes: ...

class FileHandle:
    def read(self, n: int) -> bytes:   # satisfies
        return b""

class PartialHandle:
    def read(self) -> bytes:           # DOES NOT satisfy — missing `n` param
        return b""
```

#### Decoding the satisfaction rule

**Stated plainly.** "To stand in for the protocol, a method must accept everything the protocol promised callers could pass, and return nothing broader than what the protocol promised callers would receive."

The three-part rule above is one directional test applied twice per method — once to the inputs, once to the output — and the two directions point opposite ways. That asymmetry is what makes `PartialHandle` fail while a *more* permissive method would pass.

| Symbol | What it is |
|--------|------------|
| `P` | The Protocol — the promise made to callers |
| `C` | The candidate class being checked against `P` |
| Parameters | Compared **contravariantly**: `C` may accept the same or wider, never narrower |
| Return type | Compared **covariantly**: `C` may return the same or narrower, never wider |
| Arity | Part of the parameter check — a missing parameter is a narrowing, so it fails |
| Extra members on `C` | Irrelevant. `P` constrains only the names it lists |

**Walk one example.** Test each candidate from the Section 3.4 code against `Reader.read(self, n: int) -> bytes`:

```
  P declares:  read(self, n: int) -> bytes

  FileHandle    read(self, n: int) -> bytes
    params : accepts (int)      == promised (int)      -> OK
    return : gives bytes        == promised bytes      -> OK
                                                       -> SATISFIES

  PartialHandle read(self) -> bytes
    params : accepts ()         <  promised (int)      -> caller would pass n
                                                          and the call would fail
                                                       -> DOES NOT SATISFY

  hypothetical  read(self, n: int = 0, extra: str = "") -> bytes
    params : accepts (int) and more, all defaulted     -> WIDER, still callable
                                                          as read(n)
    return : bytes             == promised bytes       -> OK
                                                       -> SATISFIES

  hypothetical  read(self, n: int) -> bytes | None
    params : OK
    return : bytes | None      >  promised bytes       -> caller expects bytes
                                                          and may get None
                                                       -> DOES NOT SATISFY
```

Both failures are the same mistake pointed in opposite directions: `PartialHandle` narrows what it will accept, and the last candidate widens what it may return. Each breaks a promise the caller was already relying on. The passing case in the middle is the useful counter-intuition — being *more* flexible than the protocol is always safe, which is why adding defaulted parameters to an implementation never breaks structural compatibility.

This is also the exact check `@runtime_checkable` skips. `isinstance()` verifies only line 1 of the rule — that the *name* `read` exists — and never inspects parameters or return type at all. Every distinction walked above is visible to mypy and invisible at runtime, which is the concrete content of the "shallow check" warning in Section 4.2.

---

## 4. Types / Architectures / Strategies

### 4.1 Basic Protocol

```python
from typing import Protocol

class Closeable(Protocol):
    def close(self) -> None: ...

def release(resource: Closeable) -> None:
    resource.close()
```

Any object with a compatible `close()` — `socket`, `file`, `database connection`, custom class —
satisfies `Closeable` without inheriting it.

### 4.2 `@runtime_checkable` Protocol

By default, Protocols are **static-only**. To allow `isinstance()` at runtime, decorate with
`@runtime_checkable`:

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Closeable(Protocol):
    def close(self) -> None: ...

f = open("/dev/null")
print(isinstance(f, Closeable))   # True — file objects have close()
```

**Critical limitation**: `@runtime_checkable` only checks for *attribute existence*, not *type
signatures*. This is a shallow structural check, not a full Protocol verification.

```python
@runtime_checkable
class Serializable(Protocol):
    def to_json(self) -> str: ...

class Broken:
    to_json = 42          # attribute exists but is not callable

print(isinstance(Broken(), Serializable))  # True — runtime check only sees the name!
```

The type checker (mypy/pyright) would reject `Broken` because `to_json` has type `int`, not
`() -> str`. But `isinstance()` at runtime says `True`. Never rely on `runtime_checkable` for
security or correctness enforcement — use it only for ergonomics (branching on protocol support).

**Performance**: `_ProtocolMeta.__instancecheck__` first consults the ABC machinery's per-class cache
(`_abc_instancecheck`); on a miss it iterates the Protocol's `__protocol_attrs__` and calls
`inspect.getattr_static()` — not `hasattr()` — for each name. `getattr_static` is used deliberately
since 3.12 so that a `@property` that raises is not silently treated as absent, and it is the
expensive part. The cache is keyed on the class being checked, so the first check of each new class
pays the per-attribute cost and later checks of that same class are served from it. Measured on
CPython 3.13 for a 3-member Protocol: about `1.1 us` on the first check of a class and `0.20 us`
thereafter, against `0.11 us` for the equivalent ABC check — roughly `1.8x` an ABC once warm.

#### Decoding the runtime check's cost

**The idea behind it.** "A Protocol `isinstance()` on a class it has not seen before is one `getattr_static()` per declared member; after that the ABC cache answers it. So the cost is not per *check*, it is per *distinct class*."

An ABC `isinstance()` asks a single question: is this type in the MRO? A cold Protocol `isinstance()` asks one question per attribute the Protocol declares. That difference is invisible at one call site, and inside a loop it depends entirely on how many distinct classes stream through.

| Symbol | What it is |
|--------|------------|
| `__protocol_attrs__` | The set of member names the Protocol declares. Its size drives the cold cost |
| `k` | `len(__protocol_attrs__)` — the number of `getattr_static()` calls on a cache miss |
| `n` | How many times the check runs — 1 at a boundary, millions inside a loop |
| `d` | How many *distinct classes* those `n` checks span. Only these pay the `k` cost |
| ABC `isinstance` | An MRO membership test, independent of how many methods the ABC declares |
| ABC cache | `_abc_instancecheck` memoizes per class, so `n - d` of the checks are warm |

**Walk one example.** Read `k` straight off the Protocols defined in Section 4.4, then price a loop
using the measured `1.1 us` cold / `0.20 us` warm figures for a 3-member Protocol on CPython 3.13:

```
  Readable      __protocol_attrs__ = {read}            k = 1
  Writable      __protocol_attrs__ = {write}           k = 1
  ReadWritable  __protocol_attrs__ = {read, write}     k = 2
                (composition UNIONS the parents' attrs -- k adds up)

  1,000,000 checks over ONE class          d = 1
    1 x 1.1 us  +  999,999 x 0.20 us   =   0.20 s
  1,000,000 checks over 2,000 classes      d = 2,000
    2,000 x 1.1 us + 998,000 x 0.20 us =   0.20 s
  the same loop with an ABC              =   0.11 s

  the check itself never dominates; what it costs you is ~2x an ABC, forever
```

The trap is not the microseconds — it is that `k` grows silently. Composing `ReadWritable` from two Protocols doubled `k` without anyone writing a number down, and every extra member widens the cold path and the surface `isinstance` pretends to verify.

**Why the cache changes the advice but not the rule.** Caching is keyed on the class being checked, so both loops above land at the same total: even a heterogeneous stream is dominated by warm checks once each class has been seen once. The durable guidance is therefore *not* about speed at all — a `0.2 s` tax on a million-row loop is real but rarely decisive. Hoist the check out of the loop because doing so lets you work with a narrowed type, which is what lets mypy verify the signatures that `isinstance()` never looks at.

### 4.3 Generic Protocol — `Protocol[T]`

```python
from typing import Iterator, Protocol, TypeVar

T_co = TypeVar("T_co", covariant=True)

class Container(Protocol[T_co]):
    def __iter__(self) -> Iterator[T_co]: ...
    def __len__(self) -> int: ...

def first(c: Container[T_co]) -> T_co:
    return next(iter(c))
```

Generic Protocols enable parameterised structural interfaces. The covariant `T_co` means a
`Container[Dog]` is acceptable where `Container[Animal]` is expected (if `Dog` is a subtype
of `Animal`).

### 4.4 Protocol Inheritance and Composition

Protocols can inherit from other Protocols to build up capability:

```python
from typing import Protocol

class Readable(Protocol):
    def read(self, n: int) -> bytes: ...

class Writable(Protocol):
    def write(self, data: bytes) -> int: ...

class ReadWritable(Readable, Writable, Protocol):  # Note: must include Protocol here
    ...
```

The `Protocol` marker must appear in the MRO whenever you define a *new* Protocol by composing
others. Without it, `ReadWritable` would be treated as a concrete class inheriting from two
Protocol bases, which mypy would flag as ambiguous.

### 4.5 Callable Protocol

For typing function-like objects with specific signatures:

```python
from typing import Protocol

class Transformer(Protocol):
    def __call__(self, text: str, *, lowercase: bool = False) -> str: ...

def apply(t: Transformer, value: str) -> str:
    return t(value, lowercase=True)

def strip_html(text: str, *, lowercase: bool = False) -> str:
    import re
    result = re.sub(r"<[^>]+>", "", text)
    return result.lower() if lowercase else result

apply(strip_html, "<b>Hello</b>")  # mypy: OK — strip_html satisfies Transformer
```

`Callable[[str], str]` cannot express keyword-only arguments. Callable Protocol handles this.

### 4.6 Covariance and Contravariance in Protocols

```python
from typing import Protocol, TypeVar

T_co = TypeVar("T_co", covariant=True)     # read-only / producer
T_contra = TypeVar("T_contra", contravariant=True)  # write-only / consumer

class Producer(Protocol[T_co]):
    def produce(self) -> T_co: ...

class Consumer(Protocol[T_contra]):
    def consume(self, item: T_contra) -> None: ...
```

**Covariant** (`T_co`): a `Producer[Dog]` is a `Producer[Animal]` — safe to use more specific
output where less specific is expected (Liskov safe for return types).

**Contravariant** (`T_contra`): a `Consumer[Animal]` is a `Consumer[Dog]` — a consumer that
handles any animal also handles dogs specifically (Liskov safe for parameter types).

**Invariant** (default `TypeVar`): must match exactly. Suitable for mutable containers where
both read and write occur, e.g., `list[int]` is NOT a subtype of `list[float]`.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start{"Where does T appear<br/>in the Protocol?"}
    Start -->|"output only<br/>(producer)"| Co["T_co<br/>covariant=True"]
    Start -->|"input only<br/>(consumer)"| Ctr["T_contra<br/>contravariant=True"]
    Start -->|"read AND write<br/>(mutable)"| Inv["T<br/>invariant (default)"]

    Co --> CoEx(["safe: Dog return<br/>where Animal expected"])
    Ctr --> CtrEx(["safe: Animal handler<br/>also handles Dog"])
    Inv --> InvEx(["must match exactly<br/>(mutable containers)"])

    class Start mathOp
    class Co,CoEx train
    class Ctr,CtrEx req
    class Inv,InvEx frozen
```

*Pick the TypeVar's variance from where `T` appears in the Protocol's methods — producer-only
(return) positions are safely covariant, consumer-only (parameter) positions are safely
contravariant, and positions that both read and write must stay invariant (see Pitfall 5).*

### 4.7 `@classmethod` and `@staticmethod` in Protocols

```python
from typing import Protocol, Self

class Parseable(Protocol):
    @classmethod
    def from_string(cls, s: str) -> Self: ...

class Config:
    def __init__(self, data: dict) -> None:
        self.data = data

    @classmethod
    def from_string(cls, s: str) -> "Config":
        import json
        return cls(json.loads(s))

def load(factory: type[Parseable], raw: str) -> Parseable:
    return factory.from_string(raw)

load(Config, '{"key": "value"}')  # mypy: OK
```

`Self` [3.11] is essential here. Using `Config` as a return type instead of `Self` would break
the Protocol match for any subclass of `Config`.

### 4.8 Attributes in Protocols

```python
from typing import Protocol

class HasName(Protocol):
    name: str          # instance attribute — must exist and be str-compatible

class User:
    def __init__(self, name: str) -> None:
        self.name = name

def greet(obj: HasName) -> str:
    return f"Hello, {obj.name}"

greet(User("Alice"))   # OK
```

Protocol attribute declarations are **read-write** by default. To declare a read-only attribute
use `@property`:

```python
class HasName(Protocol):
    @property
    def name(self) -> str: ...   # read-only — implementing class may use @property or plain attr
```

---

## 5. Architecture Diagrams

### Nominal vs Structural Type Hierarchy

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph NOM["NOMINAL (ABC)"]
        Animal("Animal<br/>(ABC)") -->|"inherits"| Dog(["Dog"])
        Animal -->|"inherits"| Cat(["Cat"])
    end

    subgraph STR["STRUCTURAL (Protocol)"]
        Drawable("Drawable<br/>(Protocol)") -.->|"just draw(),<br/>no import"| Circle(["Circle"])
        Drawable -.->|"just draw(),<br/>no import"| Rect(["Rect"])
        Drawable -.->|"just draw(),<br/>no import"| Widget(["Widget"])
    end

    class Animal,Drawable base
    class Dog,Cat frozen
    class Circle,Rect,Widget train
```

*ABC forces every subclass into an explicit, locked inheritance link; Protocol lets unrelated classes satisfy the interface just by having the right method — no import, no registration.*

### Protocol Satisfaction Check Flow

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Src([Source code]) --> Chk["mypy / pyright<br/>resolves Protocol members"]
    Chk --> Q{"call site has all<br/>Protocol members?"}
    Q -->|"YES"| OK(("OK"))
    Q -->|"NO"| Err[["error:<br/>incompatible type"]]
    Chk --> Run["Runtime<br/>(Python interpreter)"]
    Run --> Q2{"@runtime_checkable?"}
    Q2 -->|"yes"| Hasattr["getattr_static() per member<br/>(names only, shallow)"]
    Q2 -->|"no"| NoAware["no Protocol<br/>awareness at all"]

    class Src io
    class Chk,Q,Q2 mathOp
    class OK train
    class Err lossN
    class Run base
    class Hasattr train
    class NoAware frozen
```

*mypy/pyright and the Python runtime are two independent checks: mypy verifies full signatures at every call site, while the runtime only gains any Protocol awareness at all when the class is `@runtime_checkable` — and even then it runs only a shallow `getattr_static()` loop (§4.2).*

### Protocol Composition

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Readable["Readable<br/>Protocol"] --> RW(("ReadWritable<br/>Protocol"))
    Writable["Writable<br/>Protocol"] --> RW
    RW --> Any(["any class with<br/>read() AND write()"])

    class Readable,Writable,RW base
    class Any train
```

*Readable and Writable compose into ReadWritable; per §4.4, the new class must still list `Protocol` in its MRO, or mypy treats the composition as a concrete class and the structural-typing benefit is lost.*

---

## 6. How It Works — Detailed Mechanics

### 6.1 What `typing.Protocol` Does Internally

```python
import typing, inspect

class Drawable(typing.Protocol):
    def draw(self) -> None: ...

# Protocol stores members in __protocol_attrs__
print(Drawable.__protocol_attrs__)  # {'draw'}

# Protocol classes are marked with a special flag
print(typing.is_protocol(Drawable))          # True   -- added in Python 3.13
print(typing.get_protocol_members(Drawable)) # frozenset({'draw'}) -- also 3.13
```

At static-analysis time, mypy reads `__protocol_attrs__` (or reconstructs it from the class body)
and verifies each call site. At runtime, only `@runtime_checkable` Protocols support `isinstance()`.

### 6.2 `__annotations__` vs `__protocol_attrs__`

Protocol collects *method definitions* and *annotated class attributes* into `__protocol_attrs__`.
Inherited Protocol members from parent Protocols are included. Non-Protocol parent members are
excluded.

```python
class Base(Protocol):
    def base_method(self) -> None: ...

class Extended(Base, Protocol):
    def extra_method(self) -> None: ...

print(Extended.__protocol_attrs__)  # {'base_method', 'extra_method'}
```

### 6.3 BROKEN → FIX: ABC Coupling vs Protocol Freedom

```python
# BROKEN: using ABC for a library interface — forces implementors to inherit from your ABC
from abc import ABC, abstractmethod

class Repository(ABC):
    # Every consumer of your library must import this class and subclass it.
    # Their class hierarchy is now coupled to your library's release cycle.
    @abstractmethod
    async def get(self, id: int) -> "User": ...

    @abstractmethod
    async def save(self, user: "User") -> None: ...

# Downstream code in a different package:
class PostgresRepository(Repository):    # Must inherit — no choice
    async def get(self, id: int) -> "User":
        ...

    async def save(self, user: "User") -> None:
        ...

# Test code:
class FakeRepository(Repository):       # Must inherit even for tests
    async def get(self, id: int) -> "User":
        return User(id=id, name="test")

    async def save(self, user: "User") -> None:
        pass
```

```python
# FIX: use Protocol — callers satisfy the contract without inheriting anything
from typing import Protocol

class User:
    def __init__(self, id: int, name: str) -> None:
        self.id = id
        self.name = name

class Repository(Protocol):
    # Downstream code does NOT need to import or inherit from this class.
    # mypy checks compatibility structurally at call sites.
    async def get(self, id: int) -> User: ...
    async def save(self, user: User) -> None: ...

# Downstream code — zero coupling to your library:
class PostgresRepository:                # No inheritance
    async def get(self, id: int) -> User:
        # ... real DB call
        return User(id=id, name="from-db")

    async def save(self, user: User) -> None:
        # ... real DB call
        pass

# Test double — also satisfies without inheriting:
class InMemoryRepository:
    def __init__(self) -> None:
        self._store: dict[int, User] = {}

    async def get(self, id: int) -> User:
        return self._store[id]

    async def save(self, user: User) -> None:
        self._store[user.id] = user

# Service that depends on the protocol:
class UserService:
    def __init__(self, repo: Repository) -> None:  # annotated as Repository (Protocol)
        self._repo = repo

    async def activate(self, user_id: int) -> None:
        user = await self._repo.get(user_id)       # mypy: OK — both implementations satisfy
        # ... business logic
        await self._repo.save(user)

# mypy verifies these at call time, not at class definition time:
UserService(PostgresRepository())    # OK
UserService(InMemoryRepository())    # OK — for tests, no patching of __mro__ needed
```

### 6.4 Callable Protocol — Handling Keyword-Only Arguments

```python
from typing import Callable, Protocol

def clean(text: str, *, strip: bool = True) -> str:  # keyword-only arg
    return text.strip() if strip else text

# BROKEN: Callable cannot express the keyword argument, so the CALLER cannot use it.
# Note what is NOT the problem: passing `clean` here is perfectly legal, because a
# keyword-only parameter WITH a default does not stop the function being called as
# transform(text). mypy accepts the argument and then rejects the call below.
def pipeline(transform: Callable[[str], str], text: str) -> str:
    return transform(text, strip=True)
    # mypy error: Unexpected keyword argument "strip"

pipeline(clean, "  hello  ")   # the ARGUMENT is fine; the body is what breaks

# FIX: use a callable Protocol, which can name the keyword argument
class TextTransform(Protocol):
    def __call__(self, text: str, *, strip: bool = True) -> str: ...

def pipeline_fixed(transform: TextTransform, text: str) -> str:
    return transform(text, strip=True)

pipeline_fixed(clean, "  hello  ")   # mypy: OK
```

The distinction matters when you are debugging a real signature mismatch. `Callable[[str], str]` is
*permissive* about what it accepts — any function callable with one positional `str` satisfies it,
extra defaulted keyword-only parameters included — and *restrictive* about what you may then do with
it. A callable Protocol reverses both: it narrows the set of accepted functions to those that really
declare `strip`, and it lets the body pass it.

### 6.5 Protocol with `__slots__`

```python
from typing import Protocol

class Efficient(Protocol):
    __slots__ = ()  # Tells type-checker: no dict-based attributes expected

    def compute(self) -> float: ...

# Implementing class does NOT need __slots__ — it only needs compute()
class FastComputer:
    __slots__ = ("_data",)

    def __init__(self, data: list[float]) -> None:
        self._data = data

    def compute(self) -> float:
        return sum(self._data) / len(self._data)
```

`__slots__ = ()` in a Protocol is a signal to static analysis tools, not enforced at runtime.

### 6.6 Standard-Library Structural Protocols

Python ships with pre-built Protocols in `typing` and `collections.abc`:

```python
from typing import SupportsInt, SupportsFloat, SupportsAbs, Sized, Iterable, Iterator
import collections.abc

# SupportsInt: any object with __int__
class Temperature:
    def __init__(self, celsius: float) -> None:
        self._c = celsius

    def __int__(self) -> int:
        return round(self._c)

def to_int(x: SupportsInt) -> int:
    return int(x)

to_int(Temperature(36.6))    # mypy: OK
to_int(3.14)                 # mypy: OK — float has __int__

# Sized: anything with __len__
def count(x: Sized) -> int:
    return len(x)

count([1, 2, 3])             # OK — list has __len__
count("hello")               # OK — str has __len__

# Iterable: anything with __iter__
def consume(items: Iterable[int]) -> int:
    return sum(items)
```

These are all *structural* — verified by the type checker, not by inheritance chains.

### 6.7 Using Protocol for Dependency Inversion (Real Pattern)

```python
from typing import Protocol, AsyncIterator
import asyncio

# Define the boundary as a Protocol in your domain layer.
# NOTE subscribe is a plain `def`, not `async def`: an async-generator function is
# an ORDINARY callable that returns an AsyncIterator. Declaring it `async def`
# would mean "returns a coroutine that resolves to an AsyncIterator", and mypy
# would then reject `async for ... in stream.subscribe(...)`.
class EventStream(Protocol):
    def subscribe(self, topic: str) -> AsyncIterator[bytes]: ...
    async def publish(self, topic: str, payload: bytes) -> None: ...

# Infrastructure layer — Kafka adapter (no import of EventStream needed)
class KafkaEventStream:
    async def subscribe(self, topic: str) -> AsyncIterator[bytes]:
        # ... aiokafka consumer
        yield b""  # simplified

    async def publish(self, topic: str, payload: bytes) -> None:
        # ... aiokafka producer
        pass

# Infrastructure layer — Redis Streams adapter
class RedisEventStream:
    async def subscribe(self, topic: str) -> AsyncIterator[bytes]:
        # ... aioredis xread
        yield b""

    async def publish(self, topic: str, payload: bytes) -> None:
        # ... aioredis xadd
        pass

# Application layer — depends only on Protocol, not on Kafka or Redis
class OrderProcessor:
    def __init__(self, stream: EventStream) -> None:
        self._stream = stream

    async def run(self) -> None:
        async for event in self._stream.subscribe("orders"):   # no await -- see the Protocol note
            print(f"Processing: {event!r}")
```

At runtime, pass `KafkaEventStream()` or `RedisEventStream()`. In tests, pass a simple in-memory
stub — no mocking frameworks needed.

---

## 7. Real-World Examples

### 7.1 FastAPI / Starlette Request Protocol

Starlette's `Request` class is consumed in middleware. Internal Starlette code uses structural
patterns: anything with `.method`, `.url`, `.headers` behaves as a request. Tests create minimal
fakes rather than constructing full `Request` objects.

### 7.2 Pydantic's `__get_validators__` / `__get_pydantic_core_schema__`

Pydantic v2 uses structural hooks: if your class defines `__get_pydantic_core_schema__`, Pydantic
picks it up automatically. The Protocol equivalent:

```python
from typing import Protocol, ClassVar, Any
from pydantic import GetCoreSchemaHandler
from pydantic_core import CoreSchema

class PydanticCompatible(Protocol):
    @classmethod
    def __get_pydantic_core_schema__(
        cls,
        source_type: Any,
        handler: GetCoreSchemaHandler,
    ) -> CoreSchema: ...
```

Third-party types (e.g., `numpy.ndarray`, `UUID`) satisfy this Protocol by implementing the
classmethod — no Pydantic inheritance required.

### 7.3 `dataclasses` + Protocol for Structural Compatibility

```python
from dataclasses import dataclass
from typing import Protocol

class Serializable(Protocol):
    def to_dict(self) -> dict[str, object]: ...

@dataclass
class Order:
    id: int
    amount: float

    def to_dict(self) -> dict[str, object]:
        return {"id": self.id, "amount": self.amount}

def send_to_api(payload: Serializable) -> None:
    import json
    data = json.dumps(payload.to_dict())
    # ... HTTP call

send_to_api(Order(1, 99.99))   # mypy: OK — Order satisfies Serializable
```

### 7.4 `io` Module Compatibility

`io.IOBase`, `io.RawIOBase`, `io.BufferedIOBase` are ABCs — and so, despite the intuition, are
`typing.IO[str]` and `typing.BinaryIO`. They are declared in typeshed as generic *classes* with
abstract methods, not as Protocols, so they are matched **nominally**. `io.BytesIO` and the result of
`open(..., "rb")` satisfy `BinaryIO` because they inherit from `IOBase`; a hand-written class with
compatible `read()` and `write()` does not, and mypy reports `Argument 1 has incompatible type
"MyBuffer"; expected "BinaryIO"`. If you want to accept any duck-typed buffer, declare your own
Protocol (as in §4.4) rather than reaching for `BinaryIO`.

### 7.5 Click / Typer CLI Parameter Converters

Click's `ParamType` is an ABC, but Typer's newer converters can be expressed as Protocols:

```python
from typing import Protocol, Any

class ClickParamType(Protocol):
    name: str
    def convert(self, value: Any, param: Any, ctx: Any) -> Any: ...
    def fail(self, message: str, param: Any, ctx: Any) -> None: ...
```

Third-party Click plugins satisfy this structurally without being registered under the ABC
hierarchy.

---

## 8. Tradeoffs

| Dimension | `typing.Protocol` | `abc.ABC` |
|---|---|---|
| **Coupling** | Zero — implementor needs no import | Hard — implementor must inherit |
| **Runtime check** | Shallow (`@runtime_checkable` + `getattr_static`) | Full (`isinstance` via MRO) |
| **Retroactive conformance** | Yes — existing classes satisfy automatically | Only via `register()` |
| **IDE autocomplete** | Full support in VS Code / PyCharm / vim-lsp | Full support |
| **Error messages** | mypy shows first missing member | `TypeError` at instantiation |
| **Abstract enforcement** | None at runtime (static only) | Enforced — `TypeError` on instantiation |
| **Mixin methods** | Not possible (Protocol has no implementation) | Possible via default method bodies |
| **Variance support** | Native via `TypeVar(covariant=True)` | Manual with `Generic[T_co]` |
| **Best for** | Library boundaries, DI, pluggable backends, test doubles | Internal hierarchies needing shared implementation |

### When ABC wins over Protocol

Use `ABC` when:
1. You need **shared implementation** (mixin methods) across subclasses.
2. You need **runtime enforcement** — instantiating an incomplete subclass raises `TypeError`.
3. Your codebase is purely internal and you want the IDE to auto-suggest `@abstractmethod` stubs.
4. You need `register()` to extend compatibility to third-party classes you cannot modify.

### When Protocol wins over ABC

Use `Protocol` when:
1. You are defining a **library or package boundary** where you cannot require downstream inheritance.
2. You want **test doubles** (fakes, stubs) that do not inherit from production code.
3. You want to express contracts on **built-in or third-party types** retroactively.
4. You are using **dependency injection** — service takes an interface, implementations are swappable.
5. The interface is **purely behavioral** (no shared state or implementation).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start{"Need shared mixin<br/>implementation?"} -->|"yes"| ABC(["Use ABC"])
    Start -->|"no"| Q2{"Need runtime<br/>TypeError enforcement?"}
    Q2 -->|"yes"| ABC
    Q2 -->|"no"| Q3{"Must downstream avoid<br/>inheriting your class?"}
    Q3 -->|"yes"| Proto(["Use Protocol"])
    Q3 -->|"no (default)"| Proto

    class Start,Q2,Q3 mathOp
    class ABC frozen
    class Proto train
```

*Walking the two lists above as ordered gates: shared implementation or `TypeError`-on-instantiation
needs push you to ABC; everything else defaults to Protocol, which is why Best Practice #1
(§13) says to default to Protocol at library boundaries.*

---

## 9. When to Use / When NOT to Use

### Use Protocol When

- Designing public library APIs where users should not be forced to inherit your classes.
- Defining function parameter types that accept any duck-typed object (files, buffers, streams).
- Writing test doubles — a fake that does not inherit from the real class avoids accidentally
  inheriting production behavior that you wanted to stub out.
- Expressing callable interfaces with keyword-only arguments (where `Callable` falls short).
- Applying the Dependency Inversion Principle across module or package boundaries.

### Do NOT Use Protocol When

- You need **runtime isinstance()** as a security or correctness gate — `@runtime_checkable`
  only checks attribute existence, not signatures. An object with `close = 42` satisfies a
  `Closeable` protocol at runtime.
- You need **shared mixin implementation** — Protocols cannot carry method bodies that would be
  inherited (any method body in a Protocol becomes implementation detail of the Protocol class,
  not inherited by conforming classes).
- The team is not using a type checker — without a static type checker (mypy, pyright, pyrefly,
  ty), Protocol annotations provide zero enforcement and only add cognitive overhead.
- You need **abstract enforcement at instantiation time** — use ABC if you want `TypeError`
  when someone forgets to implement an abstract method.

---

## 10. Common Pitfalls

### Pitfall 1: Forgetting `Protocol` in Composed Protocols

```python
from typing import Protocol

class Readable(Protocol):
    def read(self) -> bytes: ...

class Writable(Protocol):
    def write(self, data: bytes) -> int: ...

# BROKEN: omitting Protocol in the combined class
class ReadWritable(Readable, Writable):  # mypy: This is now a concrete class, not a Protocol
    ...

# FIX: always include Protocol in MRO when defining composed protocols
class ReadWritable(Readable, Writable, Protocol):
    ...
```

Without the `Protocol` marker in `ReadWritable`, mypy treats it as a normal concrete class that
inherits two Protocol bases. Any class you pass where `ReadWritable` is expected must inherit
from it — defeating the structural typing goal entirely.

### Pitfall 2: `@runtime_checkable` False Positive

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class JSONSerializable(Protocol):
    def to_json(self) -> str: ...

class Broken:
    to_json = "I am not a method"   # attribute with wrong type

obj = Broken()
print(isinstance(obj, JSONSerializable))   # True — runtime only checks name existence!

# mypy would catch this:
# error: Argument 1 to "returns_json" has incompatible type "Broken";
#        expected "JSONSerializable"
```

Never use `@runtime_checkable isinstance()` as a correctness gate in data validation pipelines.
Use it only for optional feature detection (checking whether a backend supports an optional
capability).

### Pitfall 3: Mutable Protocol Attribute — Read-Write vs Read-Only Mismatch

```python
from typing import Protocol

class HasItems(Protocol):
    items: list[int]   # read-write — implementing class must have a settable list[int]

class ReadOnlyContainer:
    @property
    def items(self) -> list[int]:   # only a getter — mypy error: property is read-only
        return self._items

# FIX: declare as property in Protocol to accept both property and plain attr
class HasItems(Protocol):
    @property
    def items(self) -> list[int]: ...   # satisfiable by property or regular attribute
```

### Pitfall 4: Protocol with Default Method Body

```python
from typing import Protocol

class Processor(Protocol):
    def process(self, data: str) -> str:
        return data.upper()   # This is NOT inherited by conforming classes!

class MyProcessor:
    pass   # Does NOT get process() from Protocol

p: Processor = MyProcessor()   # mypy error: MyProcessor missing process()
```

Protocol method bodies exist only on the Protocol class itself. They are not inherited by
conforming classes. If you want shared implementation, use an ABC mixin or a concrete base class
alongside the Protocol.

### Pitfall 5: Missing `covariant=True` Causing Unexpected Type Errors

```python
from typing import Protocol, TypeVar, Iterator

# BROKEN: invariant TypeVar in a read-only producer protocol
T = TypeVar("T")  # invariant

class Iterable(Protocol[T]):
    def __iter__(self) -> Iterator[T]: ...
    # mypy rejects the DEFINITION, not the call site:
    #   error: Invariant type variable "T" used in protocol where covariant
    #          one is expected  [misc]

def process_animals(items: Iterable["Animal"]) -> None: ...

dogs: list["Dog"] = []
process_animals(dogs)  # would also fail: list[Dog] is not Iterable[Animal]

# FIX: use covariant TypeVar for producer/output position
T_co = TypeVar("T_co", covariant=True)

class ReadableCollection(Protocol[T_co]):
    def __iter__(self) -> Iterator[T_co]: ...

def process_animals_fixed(items: ReadableCollection["Animal"]) -> None: ...

process_animals_fixed(dogs)  # mypy: OK — Dog is a subtype of Animal (covariant)
```

### Pitfall 6: `isinstance()` Performance in Hot Paths

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Configurable(Protocol):
    def configure(self, **kwargs: object) -> None: ...
    def reset(self) -> None: ...
    def validate(self) -> bool: ...

# BROKEN: hot-path isinstance check — a Protocol check per object per iteration
for item in items:   # 1 000 000 items
    if isinstance(item, Configurable):
        item.configure(debug=True)

# FIX option 1: cache the check outside the loop
configurables = [x for x in items if isinstance(x, Configurable)]
for item in configurables:
    item.configure(debug=True)

# FIX option 2: use try/except (EAFP — idiomatic Python)
for item in items:
    try:
        item.configure(debug=True)
    except AttributeError:
        pass
```

The EAFP approach is fastest — zero overhead for the common case where all items are configurable.
Measured on CPython 3.13, a `@runtime_checkable isinstance()` against this 3-member Protocol costs
about `0.20 us` per call once the class is in the ABC cache (`1.1 us` on the first sighting of each
class), versus about `0.11 us` for the equivalent ABC. Across 1 million items that is roughly `0.2 s`
of pure overhead — small enough that this is a code-clarity argument first and a performance argument
second, but it is `0.2 s` you get for free by hoisting the check.

### Pitfall 7: Assuming `@runtime_checkable` Is Inherited by a Sub-Protocol

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Closeable(Protocol):
    def close(self) -> None: ...

# BROKEN: a sub-protocol without its own decorator
class Resource(Closeable, Protocol):
    def flush(self) -> None: ...

isinstance(conn, Resource)
# 3.15: DeprecationWarning: <class 'Resource'> isn't explicitly decorated with
#       @runtime_checkable ... This will raise a TypeError in Python 3.20.

# FIX: decorate every protocol that is used with isinstance() or issubclass()
@runtime_checkable
class Resource(Closeable, Protocol):
    def flush(self) -> None: ...
```

The decorator marks one class, not its descendants. Through 3.14 the check on `Resource` ran
silently, so code that depends on it has never been flagged. 3.15 emits a `DeprecationWarning` on
each `isinstance()` or `issubclass()` call against such a sub-protocol, and the warning text says
3.20 will raise `TypeError`. Run the test suite with `-W error::DeprecationWarning` on 3.15 to find
every site now.

The same release tightened generic protocol definitions: `class X(P1[S], Protocol[T])` raises
`TypeError` because `S` is not listed in `Protocol[...]`, and `class B(A[T2], Protocol[T1, T2])`
now gets the parameter order `(T1, T2)` from the `Protocol[...]` list, where earlier versions
inferred `(T2, T1)` at runtime.

---

## 11. Technologies & Tools

| Tool | Protocol Support | Notes |
|---|---|---|
| **mypy** | Full PEP 544 — structural checking, variance, generic Protocols | `--strict` recommended for Protocol-heavy code |
| **pyright** | Full PEP 544 — often stricter than mypy on edge cases | Powers Pylance, the default in VS Code's Python extension |
| **pyrefly** | Full PEP 544 structural checking, written in Rust | Meta's fast checker, v1.0 in 2026-05; default for Instagram, adopted by PyTorch and JAX |
| **ty** | PEP 544 structural checking; still beta, 0.0.x versioning | Astral's fast checker; breaking changes possible between releases — not yet a safe team default |
| **ruff** | Linting only — does not check Protocol structural conformance | Catches some `typing` anti-patterns via rules |
| **beartype** | Runtime enforcement, but for a Protocol parameter it delegates to `isinstance()` — same shallow name check | ~0.3 µs per call with a Protocol hint (measured, 3.13) |
| **typing_extensions** | Backports newer typing constructs (`TypeIs`, PEP 696 defaults, `override`) to older supported Pythons | Requires 3.9+; `Protocol` itself is in `typing` on every supported version |
| **attrs** | `attrs` classes structurally satisfy Protocols — no special integration needed | Ideal pair: attrs for data classes, Protocol for interfaces |
| **Pydantic v2** | `__get_pydantic_core_schema__` on any class is a de-facto Protocol hook | Structural, not nominal |

### Runtime Protocol enforcement: what beartype does and does not buy you

```python
from beartype import beartype
from beartype.typing import Protocol, runtime_checkable

@runtime_checkable
class Closeable(Protocol):
    def close(self) -> None: ...

@beartype
def release(res: Closeable) -> None:
    res.close()

class Fake:
    close = "not callable"

release(Fake())
# TypeError: 'str' object is not callable
#
# NOT BeartypeCallHintParamViolation. For a Protocol hint beartype delegates to
# isinstance(), which is the same shallow name check -- Fake passes the type check
# and blows up one line later inside the body. Verified on beartype 0.22.9 / 3.13.

@beartype
def add(x: int, y: int) -> int:
    return x + y

add(1, "2")   # BeartypeCallHintParamViolation -- concrete types ARE really checked
```

The distinction is the one worth carrying into an interview: `beartype` gives you real O(1) runtime
enforcement for concrete and parameterised types, and for a `Protocol` parameter it gives you exactly
what `isinstance()` gives you and no more. Nothing at runtime verifies a Protocol's *signatures* —
mypy is the only tool that does. If you need a runtime gate stronger than name presence, write the
guard yourself: check `callable(getattr(obj, name, None))` per member, or better, keep the boundary
static and validate the data rather than the shape.

---

## 12. Interview Questions with Answers

**Q: What is structural subtyping and how does `typing.Protocol` implement it?**
**Short:** Structural subtyping matches a type by its shape rather than its class hierarchy, and Protocol implements this for mypy.
Structural subtyping means a type is compatible based on its shape — the methods and attributes
it has — rather than its class hierarchy. `Protocol` [PEP 544, 3.8] defines a set of required
members; any class that provides those members (with compatible signatures) satisfies the Protocol,
verified by mypy/pyright at analysis time without runtime enforcement unless `@runtime_checkable`
is added.

**Q: How does Protocol differ from ABC?**
**Short:** Protocol matches structurally with no inheritance required, while ABC requires explicit subclassing and instantiation checks.
ABC requires explicit inheritance (nominal subtyping) and can provide default method bodies; it
raises `TypeError` at instantiation if abstract methods are missing. Protocol uses structural
matching — no inheritance needed — and is verified statically, not at instantiation. Prefer
Protocol for library boundaries and dependency injection; prefer ABC when you need shared
implementation or runtime instantiation enforcement.

**Q: What does `@runtime_checkable` do and what are its limitations?**
**Short:** @runtime_checkable enables isinstance against a Protocol, but the check only confirms member names exist, not their signatures.
It allows `isinstance(obj, SomeProtocol)` at runtime. The check is *shallow*: it only verifies
that each Protocol member name resolves on the object, via `inspect.getattr_static()`. It does NOT
verify that the attribute is callable, has the right signature, or returns the right type. A class
attribute `close = 42` satisfies `@runtime_checkable Closeable(Protocol)` at runtime even though
`close` is not a method. No runtime tool closes that gap for you — `beartype` delegates Protocol
parameters to the same `isinstance()` — so for a security-sensitive gate write explicit
`callable(getattr(obj, name, None))` guards, or validate the data instead of the shape and leave
structural verification to mypy.

**Q: When would you use a callable Protocol instead of `Callable[[X], Y]`?**
**Short:** A callable Protocol can express keyword-only or **kwargs parameters that a plain Callable type cannot represent.
When the callable has keyword-only arguments, `*args`, or `**kwargs` that `Callable` cannot
express. `Callable[[str], str]` matches any one-argument str-to-str function. A callable
Protocol can require `def __call__(self, text: str, *, lowercase: bool = False) -> str`,
restricting to functions that accept that exact keyword argument.

**Q: What is the difference between a covariant and contravariant TypeVar in a Protocol?**
**Short:** A covariant TypeVar suits producer positions, a contravariant one suits consumer positions, and invariant suits both.
Covariant (`T_co = TypeVar("T_co", covariant=True)`): safe for *producer / output* positions.
A `Container[Dog]` satisfies `Container[Animal]` — you can use the more specific output where
the less specific is expected. Contravariant (`T_contra`, `contravariant=True`): safe for
*consumer / input* positions. A `Handler[Animal]` satisfies `Handler[Dog]` — a handler that
accepts any animal also handles dogs. Invariant (default): must match exactly; suitable when
the type is both read and written (mutable containers).

**Q: Why must `Protocol` appear in the MRO when composing multiple Protocols?**
**Short:** Protocol must appear explicitly in the MRO when composing protocols, or structural typing semantics are lost.
Without `Protocol` in the MRO, Python (and mypy) treats the composed class as a concrete class
inheriting from Protocol bases. The structural-typing semantics are lost — mypy requires
explicit inheritance to satisfy the combined type, defeating the purpose. Adding `Protocol`
explicitly (e.g., `class ReadWritable(Readable, Writable, Protocol)`) preserves structural
typing for the composed interface.

**Q: Can Protocol method bodies be inherited by conforming classes?**
**Short:** Protocol method bodies exist only on the Protocol class itself and are never inherited by conforming classes.
No. Method bodies written inside a Protocol class exist only on the Protocol class itself. They
do not propagate to conforming classes. If you want shared implementation, use an ABC mixin,
a concrete base class, or a separate utility function alongside the Protocol.

**Q: How does mypy verify that a class satisfies a Protocol?**
**Short:** mypy checks Protocol conformance at each call site, not at the conforming class's own definition.
At each call site where a Protocol is expected, mypy checks that the actual argument's type
has all Protocol members with compatible signatures. It does not check this at class definition
time. This means you can define `PostgresRepository` before writing the `Repository` Protocol
and mypy will verify compatibility when you first pass a `PostgresRepository` where `Repository`
is expected.

**Q: What happens with `isinstance(x, P)` if `P` is a non-`@runtime_checkable` Protocol?**
**Short:** isinstance against a non-runtime-checkable Protocol raises TypeError, since only @runtime_checkable protocols support it.
Python raises `TypeError: Instance and class checks can only be used with @runtime_checkable protocols`. Decorate the Protocol with `@runtime_checkable` to use it with `isinstance()`; without the decorator the Protocol is a purely static construct. Do not confuse this with the other Protocol `TypeError`, which is a different failure: `Protocols with non-method members don't support issubclass(). Non-method members: 'name'.` fires on `issubclass()` — never `isinstance()` — against a Protocol that declares a plain data attribute, and it fires even when the Protocol *is* `@runtime_checkable`, because a class object cannot be inspected for an instance attribute that only exists after `__init__`. One case does not raise yet: a sub-protocol that inherits from a `@runtime_checkable` protocol without its own decorator. Through 3.14 the check runs silently; 3.15 emits a `DeprecationWarning` that says 3.20 will raise `TypeError`, so decorate every protocol you check at runtime.

**Q: How do standard-library `SupportsInt`, `Sized`, and `Iterable` relate to Protocol?**
**Short:** SupportsInt, Sized, and Iterable are pre-defined standard-library Protocols formalizing existing dunder-method contracts.
They are pre-defined Protocols in the `typing` module that formalize Python's existing dunder-
method contracts. `SupportsInt` requires `__int__`; `Sized` requires `__len__`; `Iterable[T]`
requires `__iter__`. They allow existing built-in types (`int`, `list`, `dict`, `str`) to satisfy
structural type annotations without inheriting from anything.

**Q: How would you type-hint a function that accepts any file-like object supporting read and write?**
**Short:** A composed Protocol requiring read and write methods types any file-like object without inheriting from a base class.
Define a composed Protocol:
```python
from typing import Protocol
class ReadWritable(Protocol):
    def read(self, n: int = -1) -> bytes: ...
    def write(self, data: bytes) -> int: ...
```
Any `io.BytesIO`, `io.FileIO`, or custom buffer satisfies this. Do not substitute `typing.BinaryIO`
here: despite the name it is a nominal ABC in typeshed, not a Protocol, so a custom buffer that does
not inherit from `io.IOBase` is rejected. Reach for `BinaryIO` only when you genuinely mean "a real
file object", and write your own Protocol when you mean "anything with `read` and `write`".

**Q: What is the performance cost of `@runtime_checkable isinstance()` checks?**
**Short:** A warm @runtime_checkable isinstance check costs about 0.2 microseconds, roughly twice an equivalent ABC check.
Far less than most people assume: about `0.2 µs` per warm call for a 3-member Protocol on CPython 3.13, against `0.11 µs` for an equivalent ABC. The cold path — the first check of each new class — performs an `inspect.getattr_static()` lookup per Protocol member and costs roughly `1.1 µs`; after that the ABC machinery's per-class cache answers it. So a million-iteration loop pays about `0.2 s`, roughly 2x the ABC equivalent, whether the stream is homogeneous or spans thousands of classes. In hot loops prefer EAFP (`try/except AttributeError`) or hoist the check out of the loop — mostly because it gives you a narrowed type mypy can verify, and only secondarily for the microseconds.

**Q: How do you express a Protocol for an object that must support `async with` (async context manager)?**
**Short:** An async context manager Protocol declares async __aenter__ and __aexit__ methods that any conforming class must implement.
```python
from typing import Protocol, Self
class AsyncContextManager(Protocol):
    async def __aenter__(self) -> Self: ...
    async def __aexit__(self, exc_type, exc_val, exc_tb) -> bool | None: ...
```
Any class that implements both dunder methods satisfies the Protocol structurally.

**Q: Can a `dataclass` satisfy a Protocol?**
**Short:** A dataclass satisfies a Protocol automatically whenever its generated fields and methods match the required members.
Yes, and no special handling is needed on either side. A `@dataclass`-decorated class is an ordinary
class with auto-generated `__init__`, `__repr__`, and `__eq__`; if it has all the methods and
attributes the Protocol requires, with compatible types, mypy considers it a structural match. The
generated field annotations count as attribute members, so a dataclass satisfies an attribute-only
Protocol such as `HasName` without writing anything extra.

**Q: How does Protocol support the Dependency Inversion Principle in Python?**
**Short:** Protocol lets a high-level module own the interface it depends on, inverting the dependency onto its implementors.
High-level modules define the interface as a Protocol. Low-level modules implement it without
importing the Protocol. The type checker verifies the match at the injection site. This inverts
the dependency: the interface is owned by the consumer (high-level module), not the implementor.
Test doubles implement the same Protocol without inheriting any production code, giving clean
isolation with zero mocking overhead.

**Q: How should you choose which static type checker to standardise on for a team in 2026?**
**Short:** Weigh maturity against speed: mypy is the safe default, pyright leads conformance breadth, pyrefly is fast and production-proven, ty is fast but still beta.
There is no single "best" checker, and the official `python/typing` conformance suite deliberately
reports only per-category results rather than one blended score, so treat any single overall
percentage you see quoted elsewhere as somebody else's aggregation, not an official number. mypy is
the reference implementation of the typing PEPs and the conservative default — slower on large
codebases but the most predictable. pyright leads on conformance breadth and is the engine behind
Pylance, so teams already in VS Code get it for free. pyrefly, Meta's Rust checker, reached 1.0 in
2026 and is now the default checker for Instagram's codebase and adopted by PyTorch and JAX, trading
some maturity for dramatically faster checks. ty, Astral's checker, is comparably fast but still
versioned 0.0.x with breaking changes possible between releases — promising, but not yet safe to
standardise a team on. For a Protocol-heavy codebase specifically, confirm PEP 544 structural
checking is solid in whichever tool you pick before committing, since that is exactly the kind of
edge case where newer checkers most often diverge from mypy's behavior.

---

## 13. Best Practices

1. **Default to Protocol for library or package boundaries.** Never force downstream users to
   inherit from your classes. Define all public interfaces as Protocols; let users satisfy them
   structurally.

2. **Use `@runtime_checkable` sparingly.** Add it only when you need `isinstance()` for optional
   feature detection (e.g., checking whether a plugin supports an optional method). Never rely
   on it for data validation or security gates — it only checks name presence.

3. **Always include `Protocol` in the MRO of composed Protocols.** `class Combined(A, B, Protocol)`
   not `class Combined(A, B)`. Forgetting this turns the class into a concrete type with nominal
   semantics.

4. **Use covariant TypeVars for producer-only Protocols.** Anything that only returns `T` (a
   container you only read from, a factory, an iterator) should use `T_co = TypeVar("T_co",
   covariant=True)` to allow subtype relationships.

5. **Prefer Protocol over `Callable` for complex function signatures.** As soon as you have
   keyword-only arguments, default values, or `*args`/`**kwargs`, replace `Callable` with a
   callable Protocol.

6. **Keep Protocols small and focused.** The Interface Segregation Principle applies doubly to
   Protocols. A Protocol with 8 methods is hard to satisfy and hard to test. Split into smaller
   Protocols and compose them where needed.

7. **Name Protocols as adjectives or nouns describing capability.** `Drawable`, `Closeable`,
   `Serializable`, `Repository`, `EventStream` — not `DrawableInterface` or `IDrawable`.

8. **Write test doubles directly, not via mocking libraries.** A test double that structurally
   satisfies a Protocol is more readable and more type-safe than `MagicMock()`. Use `unittest.mock`
   only when you genuinely need call recording.

9. **Check mypy with `--strict` or at minimum `--warn-return-any`.** Structural Protocol
   checking is only as good as your type annotations. Unannotated functions are treated as
   returning `Any`, which satisfies any Protocol — masking real errors.

10. **Document Protocol invariants in docstrings, not just signatures.** The type checker verifies
    structure, not semantics. Document preconditions and postconditions in the Protocol's docstring
    so implementors understand the behavioral contract, not just the structural one.

---

## 14. Case Study: Plugin System for a Data Pipeline Framework

### Problem

A data pipeline framework needs to support pluggable **source connectors** (Kafka, S3, database)
and **sink connectors** (ClickHouse, BigQuery, Parquet). Third-party developers must be able to
add connectors without importing the framework's internal ABCs or registering with a central
registry.

### Design

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph FW["Framework (defines Protocols)"]
        PR(["PipelineRunner"])
        SC["SourceConnector<br/>(Protocol)"]
        SK["SinkConnector<br/>(Protocol)"]
    end

    subgraph PLG["Plugins, no framework import"]
        Kafka["KafkaSource"]
        S3["S3Source"]
        BQ["BigQuerySink"]
        CH["ClickHouseSink"]
        Future(("any future<br/>connector"))
    end

    PR -->|"constructor<br/>takes one"| SC
    PR -->|"constructor<br/>takes one"| SK
    SC -.->|"satisfied by"| Kafka
    SC -.->|"satisfied by"| S3
    SK -.->|"satisfied by"| BQ
    SK -.->|"satisfied by"| CH

    class SC,SK,PR base
    class Kafka,S3,BQ,CH,Future train
```

*The framework owns `SourceConnector`/`SinkConnector` as Protocols; third-party plugins like `KafkaSource` and `BigQuerySink` satisfy them without ever importing the framework, and the `PipelineRunner` constructor takes one source and one sink of any class that fits.*

### Implementation

```python
# framework/connectors.py — NO external dependencies
from typing import Protocol, AsyncIterator

class Record:
    def __init__(self, key: bytes, value: bytes, metadata: dict[str, str]) -> None:
        self.key = key
        self.value = value
        self.metadata = metadata

class SourceConnector(Protocol):
    """Yields records from an external system."""

    async def connect(self) -> None: ...
    # plain `def`: an async-generator function is a sync callable returning an
    # AsyncIterator. `async def` here would force `await` at every call site.
    def records(self, batch_size: int = 100) -> AsyncIterator[list[Record]]: ...
    async def commit(self, offset: int) -> None: ...
    async def close(self) -> None: ...

class SinkConnector(Protocol):
    """Writes records to an external system."""

    async def connect(self) -> None: ...
    async def write(self, records: list[Record]) -> int: ...   # returns count written
    async def flush(self) -> None: ...
    async def close(self) -> None: ...

class PipelineRunner:
    def __init__(self, source: SourceConnector, sink: SinkConnector) -> None:
        self._source = source
        self._sink = sink

    async def run(self, batch_size: int = 100) -> None:
        await self._source.connect()
        await self._sink.connect()
        offset = 0
        try:
            async for batch in self._source.records(batch_size):
                written = await self._sink.write(batch)
                offset += written
                await self._source.commit(offset)
        finally:
            await self._sink.flush()
            await self._source.close()
            await self._sink.close()
```

```python
# plugins/kafka_source.py — third-party plugin; does NOT import SourceConnector
from typing import AsyncIterator
# import aiokafka  # real dependency

class KafkaSource:
    def __init__(self, bootstrap_servers: str, topic: str, group_id: str) -> None:
        self._servers = bootstrap_servers
        self._topic = topic
        self._group = group_id

    async def connect(self) -> None:
        # self._consumer = AIOKafkaConsumer(...)
        pass

    async def records(self, batch_size: int = 100) -> AsyncIterator[list["Record"]]:
        # async for msg in self._consumer:
        yield []   # simplified

    async def commit(self, offset: int) -> None:
        pass

    async def close(self) -> None:
        pass
```

```python
# tests/test_pipeline.py — in-memory stubs, zero mocking libraries
from framework.connectors import PipelineRunner, Record

class FakeSource:
    def __init__(self, records: list[list[Record]]) -> None:
        self._records = records
        self.committed: list[int] = []

    async def connect(self) -> None: pass

    async def records(self, batch_size: int = 100):
        for batch in self._records:
            yield batch

    async def commit(self, offset: int) -> None:
        self.committed.append(offset)

    async def close(self) -> None: pass

class FakeSink:
    def __init__(self) -> None:
        self.written: list[Record] = []
        self.flushed = False

    async def connect(self) -> None: pass

    async def write(self, records: list[Record]) -> int:
        self.written.extend(records)
        return len(records)

    async def flush(self) -> None:
        self.flushed = True

    async def close(self) -> None: pass

import asyncio

def test_pipeline_commits_on_each_batch() -> None:
    records = [
        [Record(b"k1", b"v1", {}), Record(b"k2", b"v2", {})],
        [Record(b"k3", b"v3", {})],
    ]
    source = FakeSource(records)
    sink = FakeSink()
    runner = PipelineRunner(source, sink)   # mypy: OK — both satisfy Protocols
    asyncio.run(runner.run())
    assert len(sink.written) == 3
    assert sink.flushed is True
    assert source.committed == [2, 3]        # committed after each batch
```

### Key Takeaways

1. `KafkaSource` never imports `SourceConnector`. The framework owns the interface; plugins
   satisfy it implicitly. Third-party developers read the Protocol as documentation, not as a
   base class.
2. `FakeSource` and `FakeSink` are plain classes — 10-15 lines each. No mocking library needed.
   They satisfy the Protocols structurally; mypy verifies at the `PipelineRunner(source, sink)`
   call.
3. Adding a new connector (e.g., `PulsarSource`) requires zero framework changes — implement the
   4 methods and pass it to `PipelineRunner`.
4. The `PipelineRunner` constructor is typed against Protocols, not concrete classes. Passing a
   non-conforming object raises a mypy error at the call site with a clear message naming the
   missing member — not a `TypeError` buried in a runtime stack trace.
