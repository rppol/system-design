# Testing with pytest

## 1. Concept Overview

pytest is a mature, full-featured testing framework for Python that replaces the standard `unittest` module in most production codebases. It discovers tests automatically, supports parameterization, provides a rich fixture system for dependency injection, and integrates with the entire testing ecosystem — async runtimes, property-based testing, coverage reporting, mocking, and CI pipelines.

Core capabilities:

- **Fixtures** — reusable setup/teardown objects injected by name into test functions
- **Parametrize** — run one test body over many inputs without code duplication
- **Plugins** — `pytest-asyncio`, `pytest-cov`, `pytest-xdist`, `hypothesis`, `respx`, `freezegun`
- **Marks** — metadata tags (`skip`, `xfail`, `asyncio`, custom marks) applied to tests
- **Test doubles** — integration with `unittest.mock` for isolating units under test
- **conftest.py** — module-scoped fixture sharing without explicit imports

---

## 2. Intuition

> pytest is a smart test runner that acts like a dependency injection container: you declare what a test needs by naming its parameters, and pytest resolves the entire dependency graph before calling your function.

**Mental model:** Think of a `conftest.py` as a recipe book. Each fixture is a recipe. When pytest runs a test, it reads the ingredient list (parameter names), finds recipes in the recipe book, prepares them in the right order (respecting scopes and dependencies), hands them to the test, and then cleans up — in reverse order — after the test finishes.

**Why it matters:** Without a structured test framework, tests become fragile scripts that share global state, repeat setup code, and break silently when dependencies change. pytest enforces clean separation of concerns: the test body expresses *what* is being verified; fixtures express *how* the environment is prepared.

**Key insight:** Fixture scope determines the unit of reuse. Session scope pays setup cost once for the entire test run — ideal for expensive resources like database connections or compiled models. Function scope pays setup cost per test — ideal for anything that carries mutable state between tests.

---

## 3. Core Principles

**1. Convention over configuration.** pytest discovers `test_*.py` files and functions named `test_*` without any registration. No base classes required.

**2. Fixtures are dependency injection.** A test declares what it needs by naming parameters that match registered fixtures. pytest resolves the graph transitively — fixtures can depend on other fixtures.

**3. Explicit teardown via yield.** A fixture that uses `yield` treats everything before the yield as setup and everything after as teardown. Teardown runs even if the test fails.

**4. Scope controls reuse granularity.** `function` (default), `class`, `module`, `package`, `session` — narrower scopes are safer; wider scopes are faster.

**5. Marks are metadata.** `@pytest.mark.skip`, `@pytest.mark.xfail`, `@pytest.mark.asyncio`, `@pytest.mark.slow` — marks can be filtered on the CLI (`-m "not slow"`).

**6. Isolation by default.** `monkeypatch` changes are automatically reverted after each test. `tmp_path` creates per-test temporary directories. The framework pushes you toward stateless tests.

**7. Plugins extend, not replace.** The pytest plugin system uses well-defined hooks. `pytest-asyncio`, `hypothesis`, `pytest-cov` all slot in without changing the test-writing model.

---

## 4. Types / Architectures / Strategies

### Test Double Taxonomy

| Double | Behavior | Use When |
|--------|----------|----------|
| **Stub** | Returns fixed canned values | You need controlled inputs from a dependency |
| **Mock** | Verifies interactions (calls, args) | You need to assert the unit *called* something correctly |
| **Fake** | Working simplified implementation | You need realistic behavior without the real resource (e.g., in-memory DB) |
| **Spy** | Passes calls through; records calls | You want to observe a real object without fully replacing it |

### Test Scope Hierarchy

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A("session<br/>once per run") --> B("module<br/>once per file")
    B --> C("class<br/>once per class")
    C --> D("function<br/>default · per test")

    class A frozen
    class B,C base
    class D train
```

Scope narrows top-to-bottom — `session` pays setup cost once for the whole run, while `function` (the default) recreates the fixture for every test; narrower scope buys isolation, wider scope buys speed.

### Testing Strategies

| Strategy | Tool | Goal |
|----------|------|------|
| Unit testing | pytest + `unittest.mock` | Verify a single class or function in isolation |
| Integration testing | pytest + real DB (Docker) | Verify component boundaries: service ↔ DB, service ↔ cache |
| Contract testing | pytest + `respx` | Verify HTTP client matches provider's API shape |
| Property-based | `hypothesis` | Find edge cases the developer did not anticipate |
| Async testing | `pytest-asyncio` | Test coroutines, FastAPI endpoints, background tasks |
| Mutation testing | `mutmut` | Confirm tests catch intentional code bugs |

---

## 5. Architecture Diagrams

### pytest Execution Pipeline

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pinvoke(["pytest invoked"])

    subgraph Collect["Collect Phase"]
        direction TB
        c1["Discover<br/>conftest.py"]
        c2["Discover<br/>test_*.py files"]
        c3["Build fixture<br/>graph"]
        c4["Apply marks<br/>-k / -m filters"]
        c1 --> c2 --> c3 --> c4
    end

    subgraph Setup["Setup Phase<br/>only what is not<br/>made yet"]
        direction TB
        s1["session-scoped<br/>fixtures"]
        s2["module-scoped<br/>fixtures"]
        s3["class-scoped<br/>fixtures"]
        s4["function-scoped<br/>fixtures"]
        s1 --> s2 --> s3 --> s4
    end

    subgraph Call["Call Phase"]
        direction TB
        r1["Run test<br/>function body"]
        r2["Capture stdout,<br/>stderr, logs"]
        r1 --> r2
    end

    subgraph Teardown["Teardown Phase<br/>reverse order,<br/>when a scope ends"]
        direction TB
        t1["function<br/>yield-cleanup"]
        t2["class<br/>yield-cleanup"]
        t3["module<br/>yield-cleanup"]
        t4["session<br/>yield-cleanup"]
        t1 --> t2 --> t3 --> t4
    end

    pinvoke --> Collect --> Setup --> Call --> Teardown

    class pinvoke io
    class c1,c2 req
    class c3,c4 mathOp
    class s1 frozen
    class s2,s3 base
    class s4 train
    class r1,r2 train
    class t1,t2,t3,t4 frozen
```

Collection runs once. Then every test goes through Setup, Call and Teardown. Setup creates fixtures from the widest scope to the narrowest, and it reuses a session, module or class fixture that exists already. Teardown runs in the reverse order and only for the scopes that end with this test: a function fixture after each test, a session fixture once, after the last test.

### conftest.py Scope Resolution

```
project_root/
├── conftest.py          ← session-level shared fixtures
├── tests/
│   ├── conftest.py      ← test-package shared fixtures
│   ├── unit/
│   │   ├── conftest.py  ← unit-specific fixtures
│   │   └── test_foo.py
│   └── integration/
│       ├── conftest.py  ← integration-specific fixtures
│       └── test_bar.py
```

pytest walks up the directory tree to resolve fixture names. Fixtures defined closer to the test file take precedence over same-named fixtures higher up.

### Fixture Dependency Graph

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    dbc(["db_connection<br/>session scope"]) --> db(["db<br/>function scope"])
    db --> seeded(["seeded_db<br/>function scope"])
    client(["client<br/>function scope"]) --> test(["test_get_item"])
    seeded --> test

    class dbc frozen
    class db,seeded,client base
    class test train
```

pytest resolves fixture parameters transitively: `test_get_item` names `client` and `seeded_db`; `seeded_db` names `db`, which names the session-scoped `db_connection` — one dependency graph is built per test, then torn down in reverse (see §6.1 and §7).

---

## 6. How It Works — Detailed Mechanics

### 6.1 Fixtures and Scopes

```python
# conftest.py
from collections.abc import Iterator

import pytest
import psycopg
from psycopg import Connection

# SESSION SCOPE: connect once for the entire test run.
# Use when the resource is expensive to create and tests do NOT mutate shared state.
@pytest.fixture(scope="session")
def db_connection() -> Iterator[Connection]:
    conn = psycopg.connect("postgresql://test:test@localhost:5432/testdb")
    yield conn
    conn.close()

# FUNCTION SCOPE: fresh transaction per test; always rolled back.
# Use when tests perform writes — guarantees isolation between tests.
@pytest.fixture(scope="function")
def db(db_connection: Connection) -> Iterator[Connection]:
    db_connection.autocommit = False
    yield db_connection
    db_connection.rollback()

# MODULE SCOPE: one instance per test module (file).
@pytest.fixture(scope="module")
def expensive_model():
    from transformers import AutoTokenizer
    return AutoTokenizer.from_pretrained("bert-base-uncased")
```

```python
# test_users.py
from psycopg import Connection

def test_insert_user(db: Connection) -> None:
    with db.cursor() as cur:
        cur.execute("INSERT INTO users (name) VALUES ('alice')")
        cur.execute("SELECT name FROM users WHERE name='alice'")
        row = cur.fetchone()
    assert row is not None
    assert row[0] == "alice"
    # db fixture rolls back after this test; the row disappears

def test_no_user_leakage(db: Connection) -> None:
    with db.cursor() as cur:
        cur.execute("SELECT count(*) FROM users WHERE name='alice'")
        count = cur.fetchone()[0]
    assert count == 0  # rollback from previous test guarantees isolation
```

**Spinning up the database itself with `testcontainers`.** The `db_connection` fixture above
assumes a Postgres instance is already listening on `localhost:5432` — something outside
pytest (a hand-maintained `docker-compose` file, a CI service container) has to start it
first. `testcontainers` [4.15.0] removes that assumption: the fixture launches its own
throwaway Postgres container, waits for it to accept connections, and tears it down when
the session ends, so no external setup step is required at all.

```python
# conftest.py — same fixture, backed by a throwaway container instead of a fixed host
from collections.abc import Iterator

import pytest
import psycopg
from psycopg import Connection
from testcontainers.postgres import PostgresContainer

@pytest.fixture(scope="session")
def db_connection() -> Iterator[Connection]:
    with PostgresContainer("postgres:16") as pg:
        conn = psycopg.connect(
            host=pg.get_container_host_ip(),
            port=pg.get_exposed_port(5432),
            user=pg.username,
            password=pg.password,
            dbname=pg.dbname,
        )
        yield conn
        conn.close()
```

This is the "pytest + real DB (Docker)" integration-testing strategy from Section 4, and the
tradeoff is worth stating honestly: a real Postgres container catches constraint violations,
transaction semantics, and SQL-dialect behavior that a mock cannot fake, at the cost of
requiring Docker and running slower than an in-memory fake. Keep it in the integration tier —
a handful of tests exercising the database boundary — not the unit tier, where a container
per test run would make developers stop running the suite locally.

### 6.2 @pytest.mark.parametrize

```python
import pytest

# Basic parametrize
@pytest.mark.parametrize("x, expected", [
    (1, 1),
    (2, 4),
    (3, 9),
])
def test_square(x: int, expected: int) -> None:
    assert x ** 2 == expected

# The code under test raises. The test only calls it.
@pytest.mark.parametrize("value", [-1, -0.5])
def test_sqrt_rejects_negative(value: float) -> None:
    import math
    with pytest.raises(ValueError):
        math.sqrt(value)

# Cartesian product: two @parametrize decorators produce 2×3 = 6 test cases
@pytest.mark.parametrize("fmt", ["json", "csv"])
@pytest.mark.parametrize("rows", [0, 100, 10_000])
def test_export(fmt: str, rows: int) -> None:
    data = list(range(rows))
    # assert export(data, fmt) produces correct bytes ...
    pass

# Indirect parametrize — pass a key to a fixture, not a value
@pytest.fixture
def user(request: pytest.FixtureRequest):
    roles = {"admin": {"id": 1, "role": "admin"}, "viewer": {"id": 2, "role": "viewer"}}
    return roles[request.param]

@pytest.mark.parametrize("user", ["admin", "viewer"], indirect=True)
def test_role_display(user: dict) -> None:
    assert user["role"] in ("admin", "viewer")
```

#### Decoding stacked parametrize

**Put simply.** "Each `@parametrize` decorator multiplies the number of test runs — it does not add to it."

The `2 × 3 = 6` comment above is the whole rule, but the multiplication is what makes stacking dangerous. Two decorators feel like "a bit more coverage"; four decorators quietly become a different order of magnitude.

| Symbol | What it is |
|--------|------------|
| `@parametrize("fmt", [...])` | One axis of the matrix. Its length is one factor in the product |
| `n_i` | The number of values in the `i`-th decorator's list |
| `n_1 x n_2 x ... x n_k` | Total test runs generated — the Cartesian product over all `k` decorators |
| `indirect=True` | Routes each value through a fixture instead of straight into the test argument |
| Test ID | pytest's generated name per combination, e.g. `test_export[10000-json]` |

**Walk one example.** Grow the `test_export` matrix from the code above one decorator at a time:

```
  1 decorator     fmt in {json, csv}                       n = 2 runs

  2 decorators    fmt {json, csv} x rows {0, 100, 10000}
                  2 x 3                                    n = 6 runs

  3 decorators    add compression {none, gzip, zstd, lz4, brotli}
                  2 x 3 x 5                                n = 30 runs

  the boundary suite in Section 14 uses a single list of 4 cases
                  (1, 10, 11, 20) requests                 n = 4 runs
```

Going from two decorators to three took the suite from 6 runs to 30 — a `5x` increase from adding one axis. That is why Q14 recommends using stacked parametrize sparingly: the cost is multiplicative in runtime, and a failure report of 30 similar test IDs is far harder to read than 6. When a matrix genuinely needs three or more axes, prefer one explicit list of hand-chosen `(a, b, c)` tuples in a single decorator — you keep the interesting combinations and drop the ones that test nothing new.

### 6.3 monkeypatch

```python
# source module: app/config.py
import os

def get_api_key() -> str:
    return os.environ["API_KEY"]

def get_timeout() -> int:
    return int(os.environ.get("TIMEOUT", "30"))
```

```python
# test_config.py
import app.config as config

def test_get_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("API_KEY", "test-key-123")
    assert config.get_api_key() == "test-key-123"
    # after the test, API_KEY env var is restored to its original state

def test_missing_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("API_KEY", raising=False)  # safe even if not set
    with pytest.raises(KeyError):
        config.get_api_key()

def test_custom_function(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(config, "get_timeout", lambda: 5)
    assert config.get_timeout() == 5

def test_chdir(monkeypatch: pytest.MonkeyPatch, tmp_path) -> None:
    monkeypatch.chdir(tmp_path)
    import os
    assert os.getcwd() == str(tmp_path)
```

### 6.4 unittest.mock

```python
from unittest.mock import Mock, MagicMock, patch, AsyncMock, call
import pytest

# --- Stub: return a fixed value ---
def process_payment(gateway, amount: float) -> bool:
    return gateway.charge(amount)

def test_payment_stub() -> None:
    gateway_stub = Mock()
    gateway_stub.charge.return_value = True
    result = process_payment(gateway_stub, 99.99)
    assert result is True

# --- Mock: verify interactions ---
def test_payment_called_with_correct_amount() -> None:
    gateway_mock = Mock()
    gateway_mock.charge.return_value = True
    process_payment(gateway_mock, 49.95)
    gateway_mock.charge.assert_called_once_with(49.95)

# --- side_effect: sequence of return values or exceptions ---
def test_retry_logic() -> None:
    service = Mock()
    service.call.side_effect = [
        ConnectionError("timeout"),
        ConnectionError("timeout"),
        {"status": "ok"},
    ]
    # first two calls raise; third succeeds
    with pytest.raises(ConnectionError):
        service.call()
    with pytest.raises(ConnectionError):
        service.call()
    result = service.call()
    assert result["status"] == "ok"

# --- MagicMock: supports dunder methods ---
def test_magic_mock_context_manager() -> None:
    fake_file = MagicMock()
    fake_file.__enter__.return_value = fake_file
    fake_file.__exit__.return_value = False
    fake_file.read.return_value = "hello"

    with fake_file as f:
        content = f.read()
    assert content == "hello"

# --- patch as decorator (replaces post on the shared requests module) ---
@patch("app.services.payment.requests.post")
def test_payment_http_call(mock_post: Mock) -> None:
    mock_post.return_value.status_code = 200
    mock_post.return_value.json.return_value = {"charged": True}
    # ... call service function ...
    assert mock_post.called

# --- patch.object: patch a method on a specific instance ---
class EmailService:
    def send(self, to: str, subject: str) -> None:
        ...  # real SMTP call

def notify_user(service: EmailService, address: str) -> None:
    service.send(address, "Welcome!")

def test_notify_user() -> None:
    svc = EmailService()
    with patch.object(svc, "send") as mock_send:
        notify_user(svc, "user@example.com")
    mock_send.assert_called_once_with("user@example.com", "Welcome!")

# --- AsyncMock for async functions ---
import asyncio

async def fetch_user(client, user_id: int) -> dict:
    return await client.get(f"/users/{user_id}")

@pytest.mark.asyncio
async def test_fetch_user_async() -> None:
    async_client = AsyncMock()
    async_client.get.return_value = {"id": 1, "name": "alice"}
    result = await fetch_user(async_client, 1)
    assert result["name"] == "alice"
    async_client.get.assert_awaited_once_with("/users/1")
```

### 6.5 pytest-asyncio

```python
# pyproject.toml
# [tool.pytest]
# asyncio_mode = "auto"    ← auto-detects async test functions; no @mark needed

from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from app.main import app  # FastAPI application

# Async fixture. In strict mode this MUST be @pytest_asyncio.fixture;
# with asyncio_mode = "auto" a plain @pytest.fixture is rewritten for you.
@pytest_asyncio.fixture
async def client() -> AsyncIterator[AsyncClient]:
    transport = ASGITransport(app=app)     # drive the ASGI app in-process, no socket
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

# Async test
@pytest.mark.asyncio
async def test_health_endpoint(client: AsyncClient) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

# Testing a FastAPI dependency override
from app.dependencies import get_current_user

@pytest_asyncio.fixture
async def auth_client(client: AsyncClient) -> AsyncIterator[AsyncClient]:
    app.dependency_overrides[get_current_user] = lambda: {"id": 42, "role": "admin"}
    yield client
    app.dependency_overrides.clear()

@pytest.mark.asyncio
async def test_protected_route(auth_client: AsyncClient) -> None:
    response = await auth_client.get("/admin/dashboard")
    assert response.status_code == 200
```

**Event loop scope.** pytest-asyncio gives each collector level (session, package, module,
class, function) its own event loop, and a test runs in the function-level loop unless its
mark says otherwise. An async fixture runs in the loop named by its `loop_scope`; when that is
unset, `asyncio_default_fixture_loop_scope` decides, and when that is unset too, the fixture's
own `scope` does. So a `scope="session"` connection pool is created in the session loop while
the tests that use it run in fresh per-test loops:

```python
# BROKEN: pool lives in the session loop, the test awaits it from a per-test loop
@pytest_asyncio.fixture(scope="session", loop_scope="session")
async def pool() -> AsyncIterator[asyncpg.Pool]:
    async with asyncpg.create_pool(DSN) as p:
        yield p

async def test_count(pool: asyncpg.Pool) -> None:   # runs in the function loop
    assert await pool.fetchval("select 1") == 1
# RuntimeError: Task <...test_count...> got Future <Future pending> attached to a different loop
```

```python
# FIX: run every test in the session loop (pyproject.toml)
# [tool.pytest]
# asyncio_default_fixture_loop_scope = "session"
# asyncio_default_test_loop_scope = "session"
#
# or per test / per module:
pytestmark = pytest.mark.asyncio(loop_scope="session")
```

Sharing one loop trades isolation for setup cost: a task leaked by one test keeps running into
the next. pytest-asyncio 1.0 (2025-05-26) removed the `event_loop` fixture, so a `conftest.py`
that overrides `event_loop` with `scope="session"` to share a loop now has no effect on the
loop; `loop_scope` and the two config options above are the only way to choose it.

### 6.6 hypothesis for Property-Based Testing

```python
from hypothesis import given, settings, example
from hypothesis import strategies as st

# Property: sorting is idempotent
@given(st.lists(st.integers()))
def test_sort_idempotent(xs: list[int]) -> None:
    assert sorted(sorted(xs)) == sorted(xs)

# Property: reverse of reverse is identity
@given(st.lists(st.text()))
def test_double_reverse(xs: list[str]) -> None:
    assert list(reversed(list(reversed(xs)))) == xs

# Always test a known edge case with @example
@given(st.integers(min_value=1, max_value=10_000))
@example(1)           # min boundary
@example(10_000)      # max boundary
@settings(max_examples=500)
def test_factorial_positive(n: int) -> None:
    import math
    result = math.factorial(n)
    assert result >= 1

# Property for a stateful system: deposit then withdraw returns original balance
@given(
    balance=st.floats(min_value=0.01, max_value=1_000_000, allow_nan=False),
    amount=st.floats(min_value=0.01, max_value=1_000_000, allow_nan=False),
)
def test_balance_roundtrip(balance: float, amount: float) -> None:
    from app.wallet import Wallet
    w = Wallet(balance=balance)
    if amount <= balance:
        w.deposit(amount)
        w.withdraw(amount)
        assert abs(w.balance - balance) < 1e-9
```

### 6.7 capsys and caplog

```python
import logging
import pytest

def greet(name: str) -> None:
    print(f"Hello, {name}")

def compute(x: int) -> int:
    logging.getLogger("app").info("computing for %d", x)
    return x * 2

def test_stdout_capture(capsys: pytest.CaptureFixture) -> None:
    greet("world")
    captured = capsys.readouterr()
    assert captured.out == "Hello, world\n"
    assert captured.err == ""

def test_log_capture(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.INFO, logger="app"):
        compute(5)
    assert "computing for 5" in caplog.text
    assert caplog.records[0].levelname == "INFO"
```

### 6.8 Deterministic time with `time-machine`

A test that asserts on `datetime.now()` or `time.time()` directly is flaky by construction —
it depends on the wall clock at the instant the test happens to run, so it can fail near a
day or month boundary, on a slow CI runner, or under a different timezone, for reasons that
have nothing to do with the code under test. `time-machine` [3.4.0] fixes this by travelling
the process's notion of the current time to a fixed point for the duration of the test:

```python
import datetime as dt
import time

import time_machine

@time_machine.travel("2026-01-01 12:00:00", tick=False)
def test_subscription_expiry() -> None:
    assert dt.datetime.now().year == 2026     # frozen, not the real wall clock
    assert time.time() == dt.datetime(2026, 1, 1, 12, 0, 0, tzinfo=dt.UTC).timestamp()
```

`time-machine` patches at the C level — it swaps CPython's notion of the current time
directly rather than monkeypatching `datetime`/`time` attributes module by module — which is
why it measures faster than `freezegun` on the same test suite. `tick=False` freezes the
clock completely; the default `tick=True` still lets time advance normally from the
travelled point, which matters when a test needs elapsed-time behavior (a timeout, a TTL) to
keep working relative to a known, fixed start.

### 6.9 Mutation testing with `mutmut`

Coverage answers "did this line run?"; it says nothing about whether the test that ran it
would actually notice if the line were wrong. `mutmut` answers that question directly: it
mutates the source — flips a comparison operator, changes a constant, deletes a line — one
mutation at a time, reruns the test suite against each mutant, and records whether any test
failed. A mutant the suite catches is **killed**; a mutant the suite lets through is a
**survivor**, and a surviving mutant is a test gap that 100% line coverage cannot see,
because the original line still executed — it was just never checked closely enough for the
change to matter.

```
$ mutmut run
- mutant: price *= 0.9   ->  price *= 1.1       SURVIVED   (no test asserts the exact value)
- mutant: if is_member   ->  if not is_member    KILLED     (test_apply_discount caught it)

Mutation score: 1/2 killed = 50%
```

<!-- clip planted-bug-survives-a-weak-test -->

This is the direct answer to "100% coverage that asserts nothing" — a suite that executes
every line but never asserts anything precise about the result reaches 100% line coverage
while killing zero mutants. The cost is real: `mutmut` reruns the entire test suite once per
mutation, so a suite that runs in 2 minutes and produces 500 mutants takes on the order of
hours to finish a full run. Schedule it as a nightly or weekly CI job judged on mutation
score, not as a gate on every commit — running it like a fast unit-test check makes the
pipeline too slow to use.

### 6.10 pytest 9 configuration: native TOML, `strict`, and subtests `[pytest 9.0]`

pytest 9.0 (2025-11-05) reads a native TOML table, `[tool.pytest]`, where options take real
TOML types. The older `[tool.pytest.ini_options]` table still works with INI-style strings,
but a `pyproject.toml` may contain only one of the two; with both, pytest exits with "Cannot
use both [tool.pytest] ... and [tool.pytest.ini_options]". pytest 9 also reads `pytest.toml`
and `.pytest.toml`, which use a `[pytest]` table and take precedence over every other config
file, even when empty.

```toml
# pyproject.toml
[tool.pytest]
minversion = "9.0"
strict = true
addopts = ["-ra", "--tb=short"]     # a list; a string here raises TypeError at startup
testpaths = ["tests"]
markers = ["slow: takes more than 1 s"]
filterwarnings = ["error"]
asyncio_mode = "auto"               # plugin options are read from the same table
```

Renaming `ini_options` to `pytest` without converting values is the common migration bug:
`addopts = "-q --tb=short"` fails with `TypeError: ... config option 'addopts' expects a list
for type 'args', got str`.

`strict = true` turns on four checks, and any strictness option pytest adds later:

| Option | Fails on |
|--------|----------|
| `strict_config` | Unknown or malformed keys in the pytest config section |
| `strict_markers` | A marker not registered under `markers` (a typo like `@pytest.mark.slwo`) |
| `strict_parametrization_ids` | Duplicate parameter IDs, which pytest otherwise renames to `a0`, `a1` |
| `strict_xfail` | An `xfail` test that passes (renamed from `xfail_strict` in 9.0, old name still accepted) |

An option set explicitly overrides `strict`. `strict_parametrization_ids` fails at collection,
so one duplicate ID in a module stops every test in that module from running.

**Subtests.** pytest 9.0 builds in the `subtests` fixture (formerly the `pytest-subtests`
plugin):

```python
def test_every_route_needs_auth(client: TestClient, subtests: pytest.Subtests) -> None:
    for route in app.routes:
        with subtests.test(msg="auth", path=route.path):
            assert client.get(route.path).status_code == 401
```

Each failing block is reported on its own (`SUBFAILED[auth] (path='/admin') ...`) and the loop
keeps going, then the parent test fails once with "contains 1 failed subtest". The difference from
`parametrize` is when cases exist: parametrized cases are separate test items created at
collection, so `-k`, `--lf`, and `pytest-xdist` can select and distribute them, while subtests
are created at run time inside one item, which suits cases you only know after setup (routes
of a built app, rows of a fetched fixture file). The pytest docs mark subtests experimental.

---

## 7. Real-World Examples

### FastAPI endpoint integration test

```python
# tests/integration/test_items_api.py
import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

@pytest_asyncio.fixture
async def seeded_db(db: AsyncSession) -> None:
    from app.models import Item
    # The db fixture opens its session with join_transaction_mode="create_savepoint",
    # so this commit stays inside the outer transaction that the fixture rolls back.
    db.add(Item(id=1, name="widget", price=9.99))
    await db.commit()

@pytest.mark.asyncio
async def test_get_item(client: AsyncClient, seeded_db: None) -> None:
    response = await client.get("/items/1")
    assert response.status_code == 200
    payload = response.json()
    assert payload["name"] == "widget"
    assert payload["price"] == pytest.approx(9.99, rel=1e-3)
```

### Background task testing

```python
from unittest.mock import patch, AsyncMock

@pytest.mark.asyncio
async def test_background_email_sent(client: AsyncClient) -> None:
    with patch("app.tasks.send_welcome_email", new_callable=AsyncMock) as mock_email:
        response = await client.post("/register", json={"email": "new@example.com"})
    assert response.status_code == 201
    mock_email.assert_awaited_once_with("new@example.com")
```

### Rate limiter under test with parametrize

```python
@pytest.mark.parametrize("requests_count, expected_status", [
    (5,  200),   # under limit
    (10, 200),   # at limit
    (11, 429),   # over limit
])
@pytest.mark.asyncio
async def test_rate_limit(
    client: AsyncClient,
    requests_count: int,
    expected_status: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr("app.limiter.LIMIT", 10)
    for i in range(requests_count - 1):
        await client.get("/resource")
    response = await client.get("/resource")
    assert response.status_code == expected_status
```

---

## 8. Tradeoffs

| Concern | pytest | unittest | Recommendation |
|---------|--------|----------|----------------|
| Boilerplate | Minimal — plain functions | High — classes mandatory | pytest for new code |
| Fixture DI | First-class, composable | Manual setUp/tearDown | pytest fixtures scale better |
| Parametrize | Built-in, expressive | `subTest` — verbose | pytest parametrize wins |
| Async support | `pytest-asyncio` plugin | `IsolatedAsyncioTestCase` | pytest-asyncio for FastAPI |
| IDE integration | PyCharm, VS Code: excellent | Excellent | Tie |
| Discovery | Automatic | Automatic | Tie |
| Migration cost | Low (can run unittest tests) | N/A | pytest is backward-compatible |

| Scope | Setup Cost | Isolation | Use For |
|-------|-----------|-----------|---------|
| `function` | Per-test | Perfect | Mutable state, DB writes |
| `class` | Per-class | Good | Grouped related tests |
| `module` | Per-file | Moderate | Read-only resources |
| `session` | Once | Low | Expensive read-only: model load, DB schema |

---

## 9. When to Use / When NOT to Use

**Use pytest when:**

- Starting a new Python project — it is the de-facto standard
- Testing FastAPI or async code — `pytest-asyncio` integrates cleanly
- You need parametrize over many boundary conditions
- You want property-based testing via `hypothesis`
- You require coverage gating in CI (`pytest-cov --cov-fail-under=80`)
- You want parallel test execution (`pytest-xdist -n auto`)

**Do NOT use session-scoped fixtures when:**

- Tests write data to a shared resource. Writes from test A leak into test B.
- The fixture carries connection state that becomes stale between tests.

**Do NOT mock what you do not own.** Avoid mocking third-party library internals (e.g., SQLAlchemy's `Session`). Use fakes (in-memory SQLite, `fakeredis`) instead. Mocking internals couples tests to implementation details.

**Do NOT use `unittest.mock.patch` as a default reflex.** If a function is hard to patch in a test, the real problem is a design issue — the dependency should be injected, not monkey-patched at the module level.

**Do NOT assume `pytest-xdist -n auto` is free.** `-n auto` starts N new Python processes, and a `scope="session"` fixture is created **once per worker**, not once per run — so a session fixture that creates a schema, seeds reference data, binds a port, or writes to a fixed temp path now runs N times concurrently against the same resource, and the failures look like flakiness rather than a config error. Give each worker its own namespace, keyed off the `PYTEST_XDIST_WORKER` environment variable (`gw0`, `gw1`, …): a per-worker database name, a per-worker Redis DB index, a port of `0` so the OS assigns one. Where a step genuinely must happen once for the whole run — a migration, a downloaded fixture corpus — guard it with a file lock on a path derived from `tmp_path_factory.getbasetemp().parent`, which is shared across workers while `tmp_path` is not. Ordering assumptions break too: xdist distributes tests across workers, so any test that depends on an earlier test having run is now a coin flip. Run the suite once with `-p no:randomly -n 0` and once with `-n auto` before trusting either result.

---

## 10. Common Pitfalls

### Pitfall 1: Session-Scoped Fixture with Mutable State (BROKEN → FIX)

```python
# BROKEN: session-scoped fixture that modifies shared DB state.
# test_a inserts a row; test_b sees that row unexpectedly.
@pytest.fixture(scope="session")
def db(engine):
    with engine.connect() as conn:
        yield conn
        # no rollback — writes persist across ALL tests in the session
```

```python
# FIX: use function scope with transactional rollback.
@pytest.fixture(scope="session")
def db_engine():
    engine = create_engine("postgresql://test:test@localhost/testdb")
    yield engine
    engine.dispose()

@pytest.fixture(scope="function")
def db(db_engine):
    with db_engine.begin() as conn:   # begin() starts a transaction
        yield conn
        conn.rollback()               # all writes are undone after the test
        # if the test raised an exception, rollback still fires (yield fixture guarantee)
```

**Why it matters:** With session scope, insert in `test_a` is visible to `test_b`. Debugging this class of failure takes hours because the tests pass when run individually but fail in suite order.

<!-- clip row-left-behind-fails-the-next-test -->

---

### Pitfall 2: assert_called_with Checks Only the Last Call (BROKEN → FIX)

```python
# BROKEN: the assertion does NOT raise, even though the first argument was wrong.
def test_email_sent_broken() -> None:
    mock_sender = Mock()
    mock_sender("first@example.com")
    mock_sender("second@example.com")

    # assert_called_with checks the MOST RECENT call only.
    # This passes silently even if first@example.com was wrong.
    mock_sender.assert_called_with("second@example.com")  # True, but misleading
```

```python
# FIX: check call_args_list when multiple calls matter.
def test_email_sent_all_calls() -> None:
    mock_sender = Mock()
    mock_sender("first@example.com")
    mock_sender("second@example.com")

    assert mock_sender.call_count == 2
    assert mock_sender.call_args_list == [
        call("first@example.com"),
        call("second@example.com"),
    ]

# ALTERNATIVE FIX: assert_called_once_with catches duplicate unexpected calls.
def test_email_sent_once() -> None:
    mock_sender = Mock()
    mock_sender("only@example.com")
    mock_sender.assert_called_once_with("only@example.com")
    # Raises AssertionError if called zero times OR more than once.
```

**Why it matters:** `assert_called_with` is the most common mock assertion pitfall. It silently passes when a mock is called multiple times with wrong early arguments. `assert_called_once_with` is safer for single-call contracts; `call_args_list` is authoritative for multi-call contracts.

---

### Pitfall 3: Forgetting asyncio_mode or Mixing Sync and Async Fixtures

`pytest-asyncio` defaults to `asyncio_mode = strict`, where an async fixture declared with a plain `@pytest.fixture` is never awaited — pytest fails setup with `'test_x' requested an async fixture 'y', with no plugin or hook that handled it`, and an unmarked async test fails with `async def functions are not natively supported`. Either set `asyncio_mode = "auto"` globally in `pyproject.toml`, or stay in strict mode and decorate every async test with `@pytest.mark.asyncio` and every async fixture with `@pytest_asyncio.fixture`. Also set `asyncio_default_fixture_loop_scope` explicitly so the fixture event-loop scope does not shift under you on a future upgrade.

### Pitfall 4: Patching the Wrong Namespace

```python
# BROKEN: patches the original location, not where the test subject imported it
@patch("email_lib.send")     # wrong — test subject already imported send
def test_send(mock_send): ...

# FIX: patch where the name is looked up
@patch("app.notifications.send")  # correct — patch in the module that uses it
def test_send(mock_send): ...
```

<!-- clip patch-swaps-the-name-nobody-reads -->

### Pitfall 5: hypothesis and Database Side Effects

`hypothesis` runs each `@given` test up to `max_examples` times. If a test writes to a database inside a `@given` block without rollback, it accumulates rows across iterations. A function-scoped fixture does not help: pytest creates it once for the whole test, not once per example, and `hypothesis` fails such a test with the `function_scoped_fixture` health check. Open and roll back a transaction inside the test body, or build a new in-memory fake there.

---

## 11. Technologies & Tools

| Tool | Purpose | Install |
|------|---------|---------|
| `pytest` | Core test runner and fixture engine | `pip install pytest` |
| `pytest-asyncio` | Async test and fixture support | `pip install pytest-asyncio` |
| `pytest-cov` | Coverage reporting (integrates with `coverage.py`) | `pip install pytest-cov` |
| `pytest-xdist` | Parallel test execution (`-n auto`) | `pip install pytest-xdist` |
| `hypothesis` | Property-based / fuzz testing | `pip install hypothesis` |
| `respx` | Mock `httpx` clients at the transport level | `pip install respx` |
| `fakeredis` | In-memory Redis fake for tests | `pip install fakeredis` |
| `freezegun` | Freeze / travel time in tests | `pip install freezegun` |
| `factory_boy` | Test object factories (replaces hand-rolled fixtures) | `pip install factory-boy` |
| `pytest-mock` | Thin wrapper around `unittest.mock` — adds `mocker` fixture | `pip install pytest-mock` |
| `--cov-branch` | Enables branch coverage in `pytest-cov`, so an untested `if`/`else` arm is caught, not just an untested line | Flag on `pytest-cov`, or `branch = true` under `[tool.coverage.run]` |
| `testcontainers` | Spins up throwaway Docker containers (Postgres, Redis, Kafka) for real-dependency integration tests | `pip install testcontainers` |
| `time-machine` | Deterministic time mocking; faster than `freezegun` because it patches at the C level | `pip install time-machine` |
| `mutmut` | Mutation testing — mutates an operator or constant and asserts the suite fails | `pip install mutmut` |

### pyproject.toml Configuration

```toml
# pyproject.toml
[tool.pytest]
strict         = true
asyncio_mode   = "auto"
asyncio_default_fixture_loop_scope = "function"
addopts        = ["-ra", "-q", "--tb=short", "--cov=app", "--cov-report=term-missing"]
testpaths      = ["tests"]
filterwarnings = ["error"]           # treat warnings as errors in CI

[tool.coverage.run]
source  = ["app"]
omit    = ["app/migrations/*", "app/tests/*"]

[tool.coverage.report]
fail_under = 80
```

#### Decoding the coverage gate

**What it means.** "The gate is a ratio, not a count — and a ratio with a big denominator barely moves, which is exactly how untested code slips past a floor that is technically still being met."

`fail_under = 80` looks like a guarantee that no more than 20 % of the code is untested. It is really a guarantee about an *average*, and averages dilute.

| Symbol | What it is |
|--------|------------|
| `covered` | Statements executed at least once during the run |
| `total` | Statements measured, after `omit` filters have removed migrations and test files |
| `covered / total` | The reported percentage — the number compared against `fail_under` |
| `fail_under = 80` | The floor. Below it, pytest exits non-zero and CI fails |
| `omit` | Shrinks `total`, which *raises* the reported percentage without testing anything new |
| Coverage delta | The per-PR figure: `new_covered / new_lines`, which is what Best Practice 10 asks you to gate on |

**Walk one example.** Take a 5,000-statement codebase sitting at 85 %, then merge the PR described in Best Practice 10 — 200 new lines with zero tests:

```
  before
    covered = 4,250     total = 5,000
    ratio   = 4,250 / 5,000 = 0.8500  =  85.00 %      PASS (floor 80)

  after merging 200 untested lines
    covered = 4,250     total = 5,200      (covered is unchanged -- no new tests)
    ratio   = 4,250 / 5,200 = 0.8173  =  81.73 %      PASS (floor 80)

  the PR's own coverage
    0 covered / 200 new = 0.00 %                      completely untested

  how much untested code the floor actually tolerates here
    4,250 / (5,000 + n) >= 0.80   ->   n <= 312.5
    313 new untested lines is the first that fails    (79.99 %)
```

An entirely untested 200-line feature lands with the build green, and there is room for 112 more such lines before anyone notices. The absolute floor is doing almost nothing at this codebase size, and the larger the repo grows the less it does — that is the arithmetic behind gating on **coverage delta** rather than absolute coverage. A `diff-cover` rule requiring 80 % on *changed lines only* would have rejected this PR at `0 %`, because its denominator is 200 rather than 5,200.

**One more caution on `omit`.** Every path added to `omit` removes statements from `total`, so the reported percentage rises with no test written. Adding a large untested module to `omit` is the fastest way to "fix" a failing coverage gate and the fastest way to make the gate meaningless. Treat edits to `omit` as changes to the gate itself, and review them accordingly.

#### Branch coverage: what `--cov-branch` catches that line coverage does not

`fail_under = 80` above measures **line** coverage: whether the interpreter executed a statement at least once, never whether every branch out of it was tested. Add `--cov-branch` to `addopts` (or `branch = true` under `[tool.coverage.run]`) and `pytest-cov` starts counting **branches** too — for an `if`, that means the True arm and the False arm each need at least one test before it reports 100%, not just one of them.

```python
def apply_discount(price: float, is_member: bool) -> float:
    if is_member:
        price *= 0.9
    return price
```

A single test — `apply_discount(100.0, True)` — executes every *line* in this function, so line coverage reports **100%**. It never executes the `False` path, so a bug where `is_member=False` should also apply a smaller discount, or should raise on a negative price, would ship with the coverage report showing the function fully covered. Branch coverage catches this directly: the `coverage.py` report marks that `if` a **partial** branch — shown as one of two arms taken — instead of the fully-covered green a line-only run gives it. Turning `--cov-branch` on is one flag; the value is that an untested `if`/`else` arm becomes visible in the same report you were already reading, instead of requiring a second tool.

---

## 12. Interview Questions with Answers

**Q: Why does a test fail with "got Future attached to a different loop" when it uses a session-scoped async fixture?**
**Short:** The fixture was created in pytest-asyncio's session loop but the test runs in a fresh per-test loop; give the test loop_scope="session" or set the default test loop scope.

pytest-asyncio runs one event loop per collector level. A fixture declared `scope="session"`
runs in the session loop (its `loop_scope`, or the fixture scope when no loop scope is
configured), while a test runs in the function-level loop by default. Objects bound to the
fixture's loop, such as an `asyncpg` pool, an `httpx.AsyncClient`'s connections, or a pending
`Future`, cannot be awaited from the test's loop, so asyncio raises `RuntimeError: Task ... got
Future ... attached to a different loop`. Fix it with `@pytest.mark.asyncio(loop_scope="session")`
(or `pytestmark` for a module), or set `asyncio_default_test_loop_scope = "session"` next to
`asyncio_default_fixture_loop_scope`. Overriding the `event_loop` fixture was the old way to do
this and stopped working when pytest-asyncio 1.0 (2025-05-26) removed that fixture.

**Q: You renamed `[tool.pytest.ini_options]` to `[tool.pytest]` and pytest now crashes at startup. Why?**
**Short:** The native [tool.pytest] table in pytest 9 expects real TOML types, so a string addopts must become a list; the two tables also cannot coexist in one file.

pytest 9.0 (2025-11-05) added `[tool.pytest]`, where each option has a TOML type: `addopts`,
`testpaths`, `markers`, and `filterwarnings` are arrays of strings. The legacy
`[tool.pytest.ini_options]` table keeps the INI convention where `addopts = "-ra -q"` is one
space-separated string. Moving that string into the native table raises `TypeError: config
option 'addopts' expects a list for type 'args', got str`. Keeping both tables in one
`pyproject.toml` is also an error. Convert the values (`addopts = ["-ra", "-q"]`), delete the
old table, and pin `pytest>=9.0` in the test dependency group, because pytest 8 does not read
`[tool.pytest]` at all and would run with no configuration.

**Q: What does `strict = true` enable in pytest 9, and what is the trap with `strict_parametrization_ids`?**
**Short:** It enables strict_config, strict_markers, strict_parametrization_ids, and strict_xfail; duplicate parametrize IDs then fail at collection and block the whole module.

`strict = true` (pytest 9.0) turns on `strict_config` (unknown config keys error),
`strict_markers` (unregistered markers error), `strict_parametrization_ids` (duplicate
parameter-set IDs error instead of being renamed `a0`, `a1`), and `strict_xfail` (an `xfail`
test that passes fails the run; the option was `xfail_strict` before 9.0 and the old name is an
alias). It also opts into any strictness option a later pytest adds, and an individually set
option overrides it. The trap: `@pytest.mark.parametrize("v", ["a", "a"])` now raises at
collection, which reports one error and runs none of the tests in that module. Give such cases
explicit `ids=` or `pytest.param(..., id=...)`.

**Q: When do you use pytest 9's built-in `subtests` instead of `@pytest.mark.parametrize`?**
**Short:** Use subtests when the cases are only known at run time inside one test; use parametrize when cases are known at collection and must be selectable or parallelized.

`parametrize` creates one test item per case at collection, so each case has an ID you can run
with `-k`, rerun with `--lf`, and spread across workers with `pytest-xdist`. The `subtests`
fixture, built into pytest 9.0, creates cases while the test runs: `with subtests.test(path=p):`
catches a failing assertion, reports it as `SUBFAILED[msg] (path=...)`, and continues the loop, and
the parent test then fails once. That fits cases discovered after setup, such as every route of
a constructed app or every row of a file a fixture downloads. Individual subtests cannot be
selected from the command line, and the pytest docs mark the feature experimental, so keep
parametrize as the default.

**Q1: What is the difference between `scope="function"` and `scope="session"` for a fixture, and when would you choose each?**
**Short:** Function scope creates a fresh fixture per test, while session scope creates it once for the whole run.

`scope="function"` creates a new fixture instance before each test and tears it down after; `scope="session"` creates the instance once for the entire test run and tears it down after the last test. Choose `function` scope for any fixture that holds mutable state — database connections that receive writes, mock objects, temporary files with content. Choose `session` scope for expensive read-only resources: loading a large ML model, establishing a DB schema, compiling a regex corpus. A practical rule: start with function scope; only widen to session when profiling shows setup cost dominates test runtime.

**Q2: How does `conftest.py` work, and why do you not need to import fixtures from it?**
**Short:** conftest.py fixtures are auto-discovered by pytest up the directory tree, so no import is ever needed.

pytest automatically discovers all `conftest.py` files in the directory tree from the rootdir down to the test file. When a test function declares a parameter name, pytest searches for a matching fixture starting from the closest `conftest.py` and walking upward to the rootdir `conftest.py`. Because discovery is automatic, fixtures in `conftest.py` are available to all tests at or below that directory level without any import. This mechanism enables shared fixtures (e.g., a DB connection, an HTTP client) to be defined once and used everywhere without coupling test modules to each other.

**Q3: What is the difference between `Mock`, `MagicMock`, and `AsyncMock`?**
**Short:** MagicMock pre-configures dunder methods that plain Mock lacks, and AsyncMock makes the mock awaitable.

`Mock` is the base object that records attribute access and method calls. `MagicMock` extends `Mock` by pre-configuring magic (dunder) methods — `__enter__`, `__exit__`, `__len__`, `__iter__`, etc. — making it usable as a context manager or iterable without additional setup. `AsyncMock` makes the object awaitable; calling it returns a coroutine, and `assert_awaited_once_with` checks awaited calls. Use `MagicMock` as the default for synchronous code; use `AsyncMock` for async code. Use `Mock` only when you explicitly do not want dunder support (to catch accidental iteration or context-manager usage).

**Q4: Explain `monkeypatch` and how it differs from `unittest.mock.patch`.**
**Short:** monkeypatch is a pytest fixture that auto-reverts attribute, env, and dict changes after each test.

`monkeypatch` is a pytest fixture that provides methods to temporarily modify attributes, environment variables, dictionary entries, and the working directory. Changes are automatically reverted after the test without a context manager or decorator. `unittest.mock.patch` is a context manager or decorator that replaces a named attribute with a `Mock` for the duration of a `with` block or function call. The key difference: `monkeypatch` is more Pythonic for simple attribute replacements and environment variables; `patch` integrates with the `Mock` ecosystem and is better for full mock objects where you need to verify call counts and arguments.

**Q5: How does `@pytest.mark.parametrize` with `indirect=True` work?**
**Short:** With indirect=True, the parametrize value becomes request.param inside the fixture instead of a plain test argument.

When `indirect=True` is passed, pytest treats the parametrize value not as a direct argument to the test but as the `param` attribute of a `FixtureRequest` object passed to the named fixture. The fixture can use `request.param` to return different objects based on the parameter. This enables parametrizing fixture behavior — for example, a `user` fixture that returns admin, editor, or viewer user objects based on the parameter string — keeping the test body clean and the parametrize list readable.

**Q6: What is the difference between a stub and a spy?**
**Short:** A stub returns a fixed canned value, while a spy wraps the real implementation and records calls to it.

A stub replaces a dependency and returns a fixed canned value without executing any real logic. It answers "what should this dependency return?" A spy wraps the real implementation, lets it execute, but also records calls so you can assert on them afterward. Use a stub when you do not trust the real dependency in a test (network, DB, time). Use a spy when you want to verify interaction without changing behavior — for example, checking that a cache is read before the DB without replacing the cache implementation.

**Q7: How would you test a FastAPI endpoint that has a dependency injection override?**
**Short:** app.dependency_overrides swaps a real FastAPI dependency for a test double for the duration of the test.

Use `app.dependency_overrides` — a dictionary on the FastAPI application instance. Map the real dependency callable to a lambda or function that returns a test double. Drive the patched `app` with `AsyncClient(transport=ASGITransport(app=app), base_url="http://test")`, which calls the ASGI app in-process without opening a socket. After the test (or in the fixture teardown), call `app.dependency_overrides.clear()` to restore the original wiring. This approach tests the full request/response cycle including serialization and middleware without hitting real databases or external services.

**Q8: How does `hypothesis` shrinking work, and why does it matter?**
**Short:** Hypothesis shrinking repeatedly reduces a failing input to the smallest example that still reproduces the failure.

When `hypothesis` finds a falsifying input, it does not report that raw input immediately. It runs a shrinking phase that systematically reduces the counterexample — removing list elements, decreasing integers, shortening strings — until it finds the minimal input that still fails the property. The result is a small, readable counterexample rather than a 10,000-element list. Shrinking matters because developers cannot debug a 10,000-integer list; they can debug a 2-integer list.

**Q9: What does `pytest-cov --cov-fail-under=80` do in CI, and what does 80% coverage miss?**
**Short:** --cov-fail-under=80 fails the CI build when measured line coverage drops below 80 percent.

`--cov-fail-under=80` causes pytest to exit with a non-zero status code if the measured line coverage falls below 80%, which fails the CI build. This enforces a coverage floor. What 80% coverage misses: branch coverage (whether both sides of every `if` are exercised), integration paths (a line can be executed without testing its correctness), and concurrency bugs. Coverage is a necessary but not sufficient signal; use it as a floor, not a target.

**Q10: How do you test a function that calls `time.time()` or `datetime.now()`?**
**Short:** Patching the time or datetime reference in the module under test, or freezing it with freezegun, makes it deterministic.

Three approaches in order of preference: (1) `monkeypatch.setattr("app.module.time", lambda: 1_700_000_000.0)` — patch the function reference in the module under test. (2) `freezegun` — `@freeze_time("2024-01-01 12:00:00")` decorator freezes `datetime.now()`, `time.time()`, and `date.today()` globally for the test. (3) Inject a clock callable as a dependency — the production code calls `clock()` instead of `time.time()`, and tests pass a lambda. Approach 3 is most design-correct; approach 2 is most convenient for legacy code.

**Q11: What is `capsys` and when would you use it over `caplog`?**
**Short:** capsys captures stdout and stderr text, while caplog captures structured Python logging records instead.

`capsys` captures text written to `sys.stdout` and `sys.stderr`. `caplog` captures Python `logging` records. Use `capsys` when testing a function that uses `print()` or writes directly to stderr — for example, a CLI entry point. Use `caplog` when testing a function that uses the `logging` module — FastAPI, Celery workers, database adapters all log via `logging`. `caplog` is preferable because it gives access to structured record attributes (`levelname`, `name`, `message`) not available in raw text.

**Q12: How do you avoid test pollution when using `@pytest.fixture(scope="module")`?**
**Short:** Module-scoped fixtures get polluted when one test mutates shared state, so keep them read-only or copy per test.

Module-scoped fixtures are shared across all tests in a file. Pollution occurs when one test mutates the fixture's state. Mitigation strategies: (1) design module-scoped fixtures to return read-only objects or frozen dataclasses; (2) if the resource must be mutable, use `copy.deepcopy` inside the test to get a private copy; (3) document the fixture's contract — "this fixture is read-only" — and enforce it with a `@property`-based wrapper that raises `AttributeError` on assignment. The safest long-term choice is to prefer function scope and widen to module scope only after measuring a real performance cost.

**Q13: What is a "Fake" test double, and why does the case study use `fakeredis.FakeRedis()` instead of a `Mock`?**
**Short:** A Fake, like fakeredis.FakeRedis, actually executes real dependency logic instead of returning canned Mock values.

A Fake is a working, simplified implementation of a real dependency that actually executes the logic rather than returning pre-programmed canned values like a Stub or recording calls like a Mock. It earns that behavior by doing real work — incrementing a counter, applying a TTL — instead of returning canned data. `fakeredis.FakeRedis()` implements Redis's real command semantics in memory, so `incr()` and `expire()` behave identically to production Redis, which lets the rate-limiter test suite catch real off-by-one bugs in the fixed-window logic that a `Mock` would simply never notice because a `Mock` has no actual counting behavior. The trade-off is that a Fake must be maintained to track the real dependency's behavior as it evolves, while a `Mock` requires no such upkeep. Prefer a Fake over a Mock for any dependency with meaningful internal logic — persistence layers, caches, message queues — and reserve `Mock`/`MagicMock` for verifying that a call happened with the right arguments.

**Q14: What happens when you stack two `@pytest.mark.parametrize` decorators on the same test function?**
**Short:** Stacking two parametrize decorators runs the test once for every combination in their Cartesian product.

Stacking two `@parametrize` decorators produces the Cartesian product of both parameter sets, running the test body once for every combination drawn from the two lists. For example, `@parametrize("fmt", ["json", "csv"])` combined with `@parametrize("rows", [0, 100, 10_000])` runs the test body 2 × 3 = 6 times, once for every `(fmt, rows)` combination. This is a fast way to cover a full matrix of boundary conditions — output formats crossed with input sizes — without writing the combinations out by hand or nesting loops inside the test. The order the decorators are applied controls the order test IDs are generated in pytest's output, which matters when reading a failure report but not for correctness. Use stacked parametrize sparingly: a matrix of 3+ decorators can produce dozens of cases that are slow to run and hard to debug individually.

**Q15: What does `filterwarnings = ["error"]` do in a pytest CI configuration, and why is it valuable?**
**Short:** Setting filterwarnings to error turns every Python warning raised during a test run into an immediate failure.

Setting `filterwarnings = ["error"]` in `pyproject.toml` converts every Python warning raised during a test run into a test failure instead of a silently-printed message. Deprecation notices from dependencies then stop the build immediately rather than scrolling past in CI logs. This catches deprecated API usage — a library function slated for removal, an implicit type coercion — while it is still a warning, giving the team time to fix it before the next dependency upgrade turns it into a hard breaking change. Without this setting, warnings accumulate silently for months and then surface all at once as a wall of failures during a routine dependency upgrade. Combine it with narrower `filterwarnings` entries (ignoring one known third-party warning by module) when a specific dependency cannot be fixed immediately.

**Q16: In the rate-limiter case study, why does `test_limit_five_broken` pollute later tests, and how does `monkeypatch.setattr` fix it?**
**Short:** The broken test leaves LIMIT at 5 on the shared module object; monkeypatch.setattr puts the original value back when the test ends.

`test_limit_five_broken` sets `limiter.LIMIT = 5` directly on the module object, and because Python modules are singletons shared across the test session, that change persists for every later test. This silently corrupts every test that runs later and counts on the limit of 10. `test_rate_limit_boundary` stands above it in the file, so it passes in file order and fails when a plugin such as `pytest-randomly` or a second test file runs it later. `monkeypatch.setattr("app.limiter.LIMIT", 5)` makes the same change but records the original value first, and pytest automatically restores it when the test function returns, regardless of whether the test passed or failed. This is the same automatic-teardown guarantee that makes `monkeypatch.setenv` and `monkeypatch.setattr` on object methods safe to use freely. Never mutate a module-level constant or global directly in a test; always route the change through `monkeypatch` so cleanup is guaranteed.

**Q: What is the difference between line coverage and branch coverage, and what does branch coverage catch that line coverage misses?**
**Short:** Line coverage checks a statement ran once; branch coverage checks every branch, like both arms of an if, ran.

Line coverage — the `pytest-cov` default — checks whether each statement executed at least once during the run. Branch coverage, enabled with `--cov-branch` (or `branch = true` under `[tool.coverage.run]`), additionally checks whether every branch out of a decision point was taken: for an `if` without an `else`, that means both the True arm and the implicit "skip the block" False arm need a test before it counts as fully covered. A function like `if is_member: price *= 0.9` can reach 100% line coverage from a single test that only ever passes `is_member=True` — the False path never runs, and line coverage has no way to flag that, because every line it can see did execute. Branch coverage reports that same `if` as a partial branch until a second test exercises the False arm, which is exactly the gap a line-only coverage gate lets through silently.

**Q: When does testing against a real containerized dependency beat mocking it?**
**Short:** A real containerized dependency beats a mock whenever the bug lives in the dependency's own behavior, not in how your code calls it.

Use a real dependency, via `testcontainers`, when the behavior under test lives in the dependency itself rather than in how your code calls it — a unique-constraint violation, a foreign-key cascade, a transaction isolation level, or a database-specific SQL dialect quirk. A mock can only return what you told it to return, so it cannot catch a case where your code's SQL is syntactically valid against a mock or an in-memory fake but violates a constraint, or behaves differently, against the real Postgres running in production. The tradeoff is real: Docker must be available, and a container per test session runs slower than an in-memory mock. That cost is why this belongs in the integration tier — a handful of tests exercising the database boundary — rather than the unit tier, where hundreds of fast, mock-based tests should still dominate.

---

## 13. Best Practices

**1. One assertion per test concept, not one assertion per test file.** A test can contain multiple `assert` statements as long as they all verify the same logical invariant. Do not split a single concept across three test functions; it generates noise in the test report.

**2. Name tests as sentences.** `test_rate_limiter_returns_429_when_limit_exceeded` is readable in a CI failure report. `test_limit` is not.

**3. Keep fixture graphs shallow.** Fixtures that depend on five other fixtures are hard to reason about. If a test needs more than three fixtures, consider whether the production code has a design problem (too many dependencies) rather than adding more fixtures.

**4. Use `pytest.approx` for floating-point comparisons.** `assert result == pytest.approx(3.14159, rel=1e-4)` avoids float comparison bugs.

**5. Mark slow tests and skip them in fast feedback loops.** `@pytest.mark.slow` combined with `-m "not slow"` in local pre-commit hooks keeps the inner development loop fast. Run `slow` tests only in CI.

**6. Use `tmp_path` instead of `tempfile`.** `tmp_path` is a pytest fixture that creates a per-test temporary directory and cleans it up automatically. No context managers needed.

**7. Prefer fakes over mocks for persistence layers.** `fakeredis.FakeRedis()` behaves like real Redis; a `Mock()` for Redis requires you to correctly predict every method call in advance. Fakes catch more bugs with less maintenance.

**8. Set `filterwarnings = ["error"]` in CI.** This catches deprecated API usage early, before it becomes a breaking change at the next library upgrade.

**9. Run `pytest --tb=short` locally and `--tb=long` in CI.** Short tracebacks are faster to read during development; long tracebacks in CI give enough context to debug without re-running.

**10. Gate merges on coverage delta, not only absolute coverage.** A PR that adds 200 lines of code with 0 tests should fail even if overall coverage stays above the floor. Use tools like `diff-cover` to enforce per-PR coverage.

**11. Set `strict = true` in `[tool.pytest]`.** It catches misspelled config keys and markers, duplicate parametrize IDs, and `xfail` tests that started passing, and it picks up strictness checks added in later pytest releases.

**12. Pin the event loop scope.** Set `asyncio_default_fixture_loop_scope` (and `asyncio_default_test_loop_scope` when fixtures share a loop) so a session-scoped async fixture and the tests that use it run in the same loop.

---

## 14. Case Study

### Full Test Suite for a FastAPI Rate-Limited Endpoint

#### Problem

A FastAPI service exposes `GET /resource` protected by a Redis-backed fixed-window rate limiter: 10 requests per user per minute. The test suite must cover the happy path, the 429 boundary, error handling when Redis is unavailable, and correct time-window rollover — all without hitting a real Redis instance and with full test isolation.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as FastAPI /resource
    participant R as Redis Cache

    C->>A: GET /resource (requests 1-10)
    A->>R: INCR rl:user-2:window1
    R-->>A: count under 10
    A-->>C: 200 OK

    C->>A: GET /resource (request 11)
    A->>R: INCR rl:user-2:window1
    R-->>A: count = 11
    A-->>C: 429 Rate limit exceeded

    Note over C,R: +61s — window rolls over<br/>new bucket key

    C->>A: GET /resource (window2)
    A->>R: INCR rl:user-2:window2
    R-->>A: count = 1
    A-->>C: 200 OK
```

This dramatizes `test_rate_limit_boundary` and `test_time_window_rollover_allows_new_requests` from the suite below: the 11th request in the 60-second window gets `429`, and advancing the frozen clock by 61 seconds — past the window boundary — rolls the counter into a fresh Redis key so the next request succeeds again.

#### Production Code

```python
# app/limiter.py
import time
from typing import Protocol

LIMIT: int = 10          # module-level constant — important for the BROKEN/FIX below
WINDOW_SECONDS: int = 60

class CacheClient(Protocol):
    def incr(self, key: str) -> int: ...
    def expire(self, key: str, seconds: int) -> None: ...

def check_rate_limit(client: CacheClient, user_id: str) -> bool:
    """Return True if the request is allowed; False if over limit."""
    key = f"rl:{user_id}:{int(time.time()) // WINDOW_SECONDS}"
    count = client.incr(key)
    if count == 1:
        client.expire(key, WINDOW_SECONDS)
    return count <= LIMIT
```

**Decoding the window key.**

**In plain terms.** "Chop the epoch clock into fixed 60-second slabs and name the counter after the slab number — when the clock crosses into the next slab, the name changes and the old count is simply left behind."

The single expression `int(time.time()) // WINDOW_SECONDS` is the entire window implementation. No timer, no cleanup job, no explicit reset: the counter resets because the *key* changes.

| Symbol | What it is |
|--------|------------|
| `int(time.time())` | Whole seconds since the Unix epoch — the raw clock |
| `WINDOW_SECONDS` | `60`. The slab width, and the divisor that does all the work |
| `//` | Floor division — throws away the position *within* the slab, keeping only the slab number |
| `rl:{user_id}:{bucket}` | The Redis key. Two different buckets are two unrelated counters |
| `expire(key, 60)` | Set only when `count == 1`, so each bucket key self-deletes one window after its first hit |

**Walk one example.** Push the exact frozen timestamps from `test_time_window_rollover_allows_new_requests` through the formula:

```
  frozen_time = 1,700,000,000.0

    int(t)      = 1700000000
    t // 60     = 28333333          <- bucket number
    key         = "rl:user-2:28333333"

    this bucket spans  [28333333 x 60, ... + 59]
                     = [1699999980, 1700000039]
    t is 1700000000, i.e. 1700000000 - 1699999980 = 20 s into the slab
    so only 1700000040 - 1700000000 = 40 s remain in this window

  frozen_time += 61   ->  1,700,000,061.0

    int(t)      = 1700000061
    t // 60     = 28333334          <- bucket number incremented by exactly 1
    key         = "rl:user-2:28333334"

    different key -> INCR starts from 0 -> returns 1 -> 1 <= LIMIT -> 200 OK
```

**Why the test advances by 61 and not by 60.** The frozen timestamp sits 20 seconds into its slab, so a `+41` jump would already have crossed the boundary — but the test author cannot know that offset without doing this arithmetic, and picking a value below `WINDOW_SECONDS` would make the test depend on where in the slab the frozen timestamp happens to land. Advancing by `WINDOW_SECONDS + 1 = 61` guarantees a bucket change from *any* starting offset, because any 61-second span must contain a multiple of 60. That is what makes the test deterministic rather than accidentally passing.

This is also the honest limitation of the design worth raising in an interview: these are **fixed** windows, not truly sliding ones. A user can send 10 requests at `1700000039` and 10 more at `1700000040` — 20 requests in two seconds, both allowed, because the bucket number changed between them. Real sliding-window limiters keep a sorted set of timestamps or two adjacent counters with weighted interpolation; this bucket trick is chosen for being one line and O(1), not for being exact.

<!-- clip minute-edge-lets-double-through -->

```python
# app/main.py
from fastapi import FastAPI, Depends, HTTPException, Request
from app.limiter import check_rate_limit, CacheClient
import fakeredis

app = FastAPI()
_redis = fakeredis.FakeRedis()   # replaced in production by real Redis

def get_cache() -> CacheClient:
    return _redis

@app.get("/resource")
def get_resource(request: Request, cache: CacheClient = Depends(get_cache)) -> dict:
    user_id = request.headers.get("X-User-Id", "anonymous")
    if not check_rate_limit(cache, user_id):
        raise HTTPException(status_code=429, detail="Rate limit exceeded")
    return {"data": "ok"}
```

#### Test Suite

```python
# tests/test_rate_limiter.py
import pytest
import pytest_asyncio
import time
from collections.abc import AsyncIterator
from unittest.mock import AsyncMock, MagicMock, patch, call
from httpx import ASGITransport, AsyncClient
from app.main import app, get_cache
from app.limiter import check_rate_limit
import fakeredis

# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture
def fake_cache() -> fakeredis.FakeRedis:
    """Fresh in-memory Redis per test — zero state leakage."""
    return fakeredis.FakeRedis()

@pytest_asyncio.fixture
async def client(fake_cache: fakeredis.FakeRedis) -> AsyncIterator[AsyncClient]:
    """Async HTTP client with the cache dependency overridden to a fake."""
    app.dependency_overrides[get_cache] = lambda: fake_cache
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()

# ---------------------------------------------------------------------------
# Parametrize: rate limit boundary conditions
# ---------------------------------------------------------------------------

@pytest.mark.parametrize("requests_count, expected_status", [
    (1,  200),   # first request always allowed
    (10, 200),   # exactly at limit — still allowed
    (11, 429),   # one over limit — rejected
    (20, 429),   # well over limit — still rejected (not double-counted)
])
@pytest.mark.asyncio
async def test_rate_limit_boundary(
    client: AsyncClient,
    requests_count: int,
    expected_status: int,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Freeze the time window so all requests fall in the same bucket.
    monkeypatch.setattr("app.limiter.time.time", lambda: 1_700_000_000.0)

    for _ in range(requests_count - 1):
        await client.get("/resource", headers={"X-User-Id": "user-1"})

    response = await client.get("/resource", headers={"X-User-Id": "user-1"})
    assert response.status_code == expected_status

# ---------------------------------------------------------------------------
# monkeypatch: time window rollover resets the counter
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_time_window_rollover_allows_new_requests(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    frozen_time = 1_700_000_000.0
    monkeypatch.setattr("app.limiter.time.time", lambda: frozen_time)

    # Exhaust the limit in window 1.
    for _ in range(10):
        await client.get("/resource", headers={"X-User-Id": "user-2"})

    eleventh = await client.get("/resource", headers={"X-User-Id": "user-2"})
    assert eleventh.status_code == 429

    # Advance time past the window boundary.
    frozen_time += 61
    monkeypatch.setattr("app.limiter.time.time", lambda: frozen_time)

    first_in_new_window = await client.get("/resource", headers={"X-User-Id": "user-2"})
    assert first_in_new_window.status_code == 200

# ---------------------------------------------------------------------------
# Cache unavailable surfaces as 500, not 429
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_cache_unavailable_returns_500(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    broken_cache = MagicMock()
    broken_cache.incr.side_effect = ConnectionError("Redis unreachable")

    app.dependency_overrides[get_cache] = lambda: broken_cache
    try:
        # raise_app_exceptions=False is REQUIRED: by default ASGITransport
        # re-raises whatever the app raised, so the ConnectionError would
        # escape the client call and the assert below would never run.
        transport = ASGITransport(app=app, raise_app_exceptions=False)
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            response = await ac.get("/resource", headers={"X-User-Id": "user-3"})
        assert response.status_code == 500
    finally:
        app.dependency_overrides.clear()

# ---------------------------------------------------------------------------
# BROKEN → FIX: module-level LIMIT mutation without cleanup
# ---------------------------------------------------------------------------

# BROKEN: modifying the module-level LIMIT constant directly.
# This test passes, but LIMIT stays 5 for every test that runs after it.
# test_rate_limit_boundary would now fail if it ran later.
def test_limit_five_broken() -> None:
    import app.limiter as limiter
    limiter.LIMIT = 5                    # BROKEN: no cleanup

    cache = fakeredis.FakeRedis()
    for _ in range(5):
        assert check_rate_limit(cache, "u") is True
    assert check_rate_limit(cache, "u") is False

    # LIMIT is now 5 for ALL subsequent tests — silent pollution.

# FIX: use monkeypatch to set and automatically restore the constant.
def test_limit_five_fixed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.limiter.LIMIT", 5)

    cache = fakeredis.FakeRedis()
    for _ in range(5):
        assert check_rate_limit(cache, "u") is True
    assert check_rate_limit(cache, "u") is False
    # After this test, LIMIT is automatically restored to its original value (10).
    # All subsequent tests see the correct constant.

# ---------------------------------------------------------------------------
# Transactional DB rollback pattern (mirrors the §6.1 explanation)
# ---------------------------------------------------------------------------
# If this service also persists request logs to Postgres, the db fixture from
# conftest.py uses begin()/rollback() so every test starts with a clean table.
# See conftest.py fixture `db` defined with scope="function".
```

#### Key design decisions in this test suite

- `fakeredis.FakeRedis()` is a **fake** (not a mock): it implements the real Redis protocol in memory. This means `incr` and `expire` behave identically to production, catching off-by-one bugs in the fixed-window logic that a `Mock` would miss.
- `monkeypatch.setattr("app.limiter.time.time", ...)` resolves `app.limiter.time` to the `time` module object itself — `import time` binds the one shared module — so this replaces `time.time` process-wide for the duration of the test, and `monkeypatch` restores it afterwards. If you want a patch that is genuinely confined to one module, the module must import the function by name (`from time import time`) and the test must target `app.limiter.time`.
- `app.dependency_overrides.clear()` in the `client` fixture teardown (after `yield`) ensures the override does not leak to tests that run after the fixture is torn down.
- The BROKEN→FIX block demonstrates the single most common source of test-suite flakiness in FastAPI projects: direct mutation of module-level configuration without cleanup.
