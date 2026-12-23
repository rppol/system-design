# Testing FastAPI Applications

## 1. Concept Overview

Testing a FastAPI application involves verifying HTTP behaviour, dependency injection wiring, database interactions, background tasks, WebSocket endpoints, and authentication flows — all within a controlled, reproducible environment. FastAPI's test story is built on three complementary layers:

- **`TestClient`** — Starlette's synchronous client; an `httpx.Client` that calls the ASGI app in the same process on an event loop of its own; no real server; the simplest option for most route tests
- **`httpx.AsyncClient`** — for tests that must `await` the response or that call async fixtures; required when the test body itself is `async def`
- **`pytest` + `pytest-asyncio`** — the test runner and async bridge; `asyncio_mode = "auto"` (or `anyio_mode`) eliminates per-test `@pytest.mark.asyncio` boilerplate
- **`app.dependency_overrides`** — FastAPI's built-in mechanism for swapping any `Depends()` target with a test double at runtime, without patching module globals
- **Transaction rollback strategy** — each test wraps database work inside an uncommitted `AsyncSession`; the session is rolled back after the test; no migration teardown needed

Python version: 3.13/3.14. FastAPI version: 0.140+. Pydantic version: v2. SQLAlchemy version: 2.0+.

---

## 2. Intuition

> Testing a FastAPI app is like running a rehearsal behind a one-way mirror: the app behaves exactly as it would in production, but you control which actors show up — you can swap the real database for an in-memory one, the real auth token for a fixed test identity, and the real external HTTP call for a canned response.

**Mental model.** A FastAPI request goes through a pipeline: middleware → route match → dependency graph resolution → handler → response encoding. Testing that pipeline end-to-end with `TestClient` or `AsyncClient` gives you confidence that every layer cooperates. Dependency overrides let you freeze individual nodes in the dependency graph — injecting predictable values — while leaving the rest of the pipeline real.

**Why it matters.** Mocking at the wrong level (patching module-level globals, monkeypatching `db.execute`) produces brittle tests that break on refactors and miss integration bugs. Overriding via `dependency_overrides` is structural: you replace the contract, not the implementation detail. Tests written this way survive aggressive refactoring.

**Key insight.** The `AsyncSession` rollback strategy makes test isolation virtually free. Each test gets a fresh logical view of the database — no `TRUNCATE`, no re-migration — because the transaction is never committed. The cost is a single `BEGIN` and `ROLLBACK` per test, which is typically under 1 ms.

---

## 3. Core Principles

**1. Test through the HTTP interface.** Route tests should send real HTTP requests (via `TestClient` or `AsyncClient`) and assert on status codes, response bodies, and headers. This tests serialization, validation, and error-handling in one pass.

**2. Override dependencies, do not patch internals.** Use `app.dependency_overrides` to replace `get_db`, `get_current_user`, or `get_settings`. Never reach inside the module to patch `app.db` or `router.db`.

**3. Isolate state with transaction rollback.** Wrap each database test in an uncommitted `AsyncSession` nested inside a `SAVEPOINT`. Roll back after the test. Keep the database schema stable across the entire test run.

**4. Separate unit tests from integration tests.** Unit tests override all I/O dependencies and run without a database process. Integration tests start a real (often in-memory or test-schema) database and exercise the full ORM stack.

**5. Keep fixtures composable.** Small, single-responsibility fixtures — `db_session`, `auth_headers`, `test_user` — compose into larger scenarios without copying setup code.

**6. Background tasks have run when a test client returns.** Starlette runs `BackgroundTasks` inside the call of the app, after the response is sent. `TestClient.get()` and `AsyncClient` over `ASGITransport` both wait for the app to finish, so assertions about side-effects work right after the request. A real client gets its response earlier. Work that a handler starts with `asyncio.create_task` is different: neither client waits for it.

---

## 4. Types / Architectures / Strategies

### 4.1 TestClient (sync)

- Backed by `httpx.Client`; the ASGI app runs on a separate event loop in another thread, through an AnyIO blocking portal
- An `asyncpg` connection opened by an async fixture belongs to the loop of the fixture, so a route that uses it under `TestClient` fails with "attached to a different loop"; use `AsyncClient` there (`aiosqlite` has no such tie)
- Cannot be used in `async def` test functions without special handling
- Handles lifespan correctly **only when used as a context manager** (see Section 10 for the classic trap)
- `BackgroundTasks` have finished when `client.post(...)` returns

### 4.2 AsyncClient (async)

- Use when: the test itself is async, or when fixtures are async generators. Not for checking that a response streams (see Section 6.4.3)
- Requires `pytest-asyncio` (or `anyio`) and `asyncio_mode = "auto"` in `pytest.ini` / `pyproject.toml`
- `BackgroundTasks` have finished when `await client.post(...)` returns, because `ASGITransport` waits for the app to complete
- Constructed as `AsyncClient(transport=ASGITransport(app=app), base_url="http://test")` — `ASGITransport` is the only way in; there is no `app=` shortcut on the client
- **Does NOT run `lifespan`.** `ASGITransport` speaks only the `http` scope, so startup/shutdown never fire and anything the app stashes in `lifespan` is missing. Wrap the app in `LifespanManager` from `asgi-lifespan` when a test needs it (see Section 6.4)

### 4.3 Transaction Rollback Strategy

Wraps each test in a database transaction that is rolled back, not committed:

```mermaid
sequenceDiagram
    participant T as Test
    participant DB as Database

    T->>DB: BEGIN outer transaction
    T->>DB: BEGIN SAVEPOINT sp1
    Note over T,DB: test body runs here<br/>real SQLAlchemy, real SQL, no commit
    T->>DB: ROLLBACK TO SAVEPOINT sp1
    T->>DB: ROLLBACK outer transaction
    Note over T,DB: test ends — database state unchanged
```

This is faster than truncating tables and avoids needing a test-specific migration at teardown.

### 4.4 Separate Test DB Strategy

Alternatively: run tests against a separate PostgreSQL database (or SQLite `test.db`) that is created fresh per CI run. Slower but simpler for teams unfamiliar with savepoint mechanics. Suitable when the code under test opens its own connections, so the rows have to be committed to be seen.

### 4.5 Dependency Override Strategy

```python
app.dependency_overrides[get_db] = lambda: test_db_session
app.dependency_overrides[get_current_user] = lambda: fake_admin_user
```

Overrides are a plain dict on the `FastAPI` instance. They are applied per-test via a fixture that sets and then deletes the override.

### 4.6 respx / httpx.MockTransport

For routes that call external HTTP services via `httpx`, use `respx` to intercept outbound requests at the transport layer — no monkey-patching needed.

---

## 5. Architecture Diagrams

### Full Test Pyramid

```
                        /\
                       /  \
                      / E2E\       <- Playwright / real server
                     /------\
                    / Integ  \     <- AsyncClient + real DB (test schema)
                   /----------\
                  /   Route    \   <- TestClient + dependency_overrides + rollback session
                 /--------------\
                /  Unit / Service \  <- No HTTP, pure Python, all I/O overridden
               /------------------\
```

### Fixture Dependency Graph (per test)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    CT(["conftest.py"]) --> ENG("engine<br/>session-scoped<br/>AsyncEngine")
    CT --> TU("test_user<br/>function-scoped<br/>row via db_session")
    ENG --> CONN("connection<br/>function-scoped<br/>BEGIN outer txn")
    CONN --> SESS("db_session<br/>function-scoped<br/>AsyncSession")
    SESS --> CLIENT("client<br/>function-scoped<br/>TestClient with override")
    SESS --> AUTH(["auth_headers<br/>function-scoped<br/>Bearer token"])
    CLIENT --> OVR("override get_db<br/>to db_session")

    class CT io
    class ENG base
    class CONN mathOp
    class SESS train
    class CLIENT req
    class AUTH io
    class OVR mathOp
    class TU train
```

The `engine` is built once per test session; every fixture beneath it — `connection`, `db_session`, `client`, `auth_headers`, `test_user` — is rebuilt and rolled back per test, which is what keeps tests independent of each other.

### Request Flow in a Route Test

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    TB(["test body"]) --> POST(["TestClient.post<br/>POST /items/"])
    POST --> ASGI("ASGI app<br/>FastAPI")
    ASGI --> MW("Middleware stack<br/>CORS, auth, etc.")
    MW --> RM("Route matching<br/>POST /items/")
    RM --> DEP("Dependency resolution<br/>get_db, get_current_user<br/>both overridden")
    DEP --> HANDLER("Route handler<br/>items.create<br/>inner commit only")
    HANDLER --> ENC("Response encoding<br/>Pydantic v2")
    ENC --> RESP(["Response 201<br/>Created"])
    RESP --> ASSERT(["assert status_code == 201"])

    class TB io
    class POST req
    class ASGI base
    class MW mathOp
    class RM mathOp
    class DEP mathOp
    class HANDLER train
    class ENC mathOp
    class RESP io
    class ASSERT train
```

Middleware, routing, and dependency resolution all run for real; only the two overridden dependencies (`get_db`, `get_current_user`) are swapped, and the handler's `db.commit()` only closes the inner SAVEPOINT — the outer transaction (and the real database) is never touched.

---

## 6. How It Works — Detailed Mechanics

### 6.1 pytest configuration

```ini
# pyproject.toml
[tool.pytest.ini_options]
asyncio_mode = "auto"                         # all async def tests run under asyncio automatically
asyncio_default_fixture_loop_scope = "session"
asyncio_default_test_loop_scope = "session"   # tests share the loop the engine was built on
testpaths = ["tests"]
addopts = "--strict-markers --tb=short"
```

With `asyncio_mode = "auto"`, every `async def test_*` function runs under the `asyncio` event loop without needing `@pytest.mark.asyncio`. This is the recommended configuration for FastAPI projects.

The two `loop_scope` keys decide **which event loop** a fixture or test runs on, which is a
separate question from how long a fixture lives (`scope`). pytest-asyncio 0.24 added
`loop_scope` and `asyncio_default_fixture_loop_scope`, 0.26 added
`asyncio_default_test_loop_scope`, and 1.0.0 (2025-05-26) removed the old `event_loop` fixture
that people used to override for this. The defaults in 1.4.0 are: an async fixture runs on the
loop of its own `scope` (and pytest-asyncio warns when the fixture key is unset, because that
default is planned to become `function`), and a test runs on a fresh function-scoped loop. So a
`scope="session"` engine is built on the session loop while each test runs on its own loop:

```
  defaults (fixture key unset, test loop = function)
    session loop  L0 : engine fixture runs create_all -> the pool keeps that connection, bound to L0
    test_a        L1 : await session.execute(...)  -> the pool hands out the L0 connection
                       RuntimeError: ... got Future <Future pending> attached to a different loop

  both keys = "session"
    session loop  L0 : engine fixture, db_session fixture, test_a, test_b, ...   -> one loop, works
```

When the fixture opens no connection, the first test passes and the second one fails (Pitfall 6).

*Measured with pytest 9.1.1 and pytest-asyncio 1.4.0: a session fixture that records
`asyncio.get_running_loop()` sees a different loop object from the test under the defaults, and
the same object once both keys are `"session"`.*

### 6.2 Engine and session fixtures

```python
# tests/conftest.py
import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    create_async_engine,
    async_sessionmaker,
)
from sqlalchemy.pool import StaticPool
from app.database import Base
from app.main import app
from app.dependencies import get_db

DATABASE_URL = "sqlite+aiosqlite:///:memory:"

@pytest_asyncio.fixture(scope="session", loop_scope="session")
async def engine():
    eng = create_async_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,  # share single connection across async tasks
    )
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield eng
    await eng.dispose()

@pytest_asyncio.fixture
async def db_session(engine):
    """
    Each test gets a fresh AsyncSession wrapping a savepoint.
    The outer transaction is rolled back after the test — database
    state is never durably changed.
    """
    async with engine.connect() as conn:
        await conn.begin()                         # outer transaction
        session = AsyncSession(
            bind=conn,
            expire_on_commit=False,               # prevent MissingGreenlet after a commit
        )
        await conn.begin_nested()                  # SAVEPOINT sp1

        yield session

        await session.close()
        await conn.rollback()                      # roll back outer transaction
```

### 6.3 TestClient fixture with dependency override

```python
# tests/conftest.py  (continued)
from starlette.testclient import TestClient

@pytest.fixture
def client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    # FIX: use TestClient as context manager to trigger lifespan
    with TestClient(app) as c:           # __enter__ runs lifespan startup
        yield c                           # __exit__ runs lifespan shutdown

    app.dependency_overrides.clear()      # never leak overrides between tests
```

### 6.4 AsyncClient fixture

```python
# tests/conftest.py  (continued)
import httpx
from httpx import ASGITransport

@pytest_asyncio.fixture
async def async_client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    async with httpx.AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
        headers={"Content-Type": "application/json"},
    ) as ac:
        yield ac

    app.dependency_overrides.clear()
```

`ASGITransport` is mandatory: `AsyncClient` has no `app=` parameter, so passing one raises
`TypeError: AsyncClient.__init__() got an unexpected keyword argument 'app'`. It also takes
`raise_app_exceptions=False` (inspect a 500 body instead of re-raising the app's exception),
`root_path` (mount the app under a sub-path), and `client=("1.2.3.4", 123)` (fake the peer
address, which is how you test an IP-keyed rate limiter without a network).

### 6.4.1 Running `lifespan` under AsyncClient

`ASGITransport` implements the `http` scope and nothing else — it never sends
`lifespan.startup`, so a fixture built only from the block above starts the app with every
`lifespan`-populated resource still unset. `TestClient` used as a context manager does run
lifespan; `AsyncClient` does not. When an async test needs it, drive the protocol explicitly
with `LifespanManager`:

```python
# tests/conftest.py  (continued)
from asgi_lifespan import LifespanManager

@pytest_asyncio.fixture
async def lifespan_client():
    # LifespanManager sends lifespan.startup on enter and waits for
    # lifespan.startup.complete; on exit it sends lifespan.shutdown and waits.
    async with LifespanManager(app) as manager:
        async with httpx.AsyncClient(
            transport=ASGITransport(app=manager.app),
            base_url="http://test",
        ) as ac:
            yield ac
```

Note `manager.app`, not `app` — the manager returns a wrapped application, and passing the
bare `app` silently skips the very startup you added the manager for. Keep this fixture
separate from `async_client`: most tests do not need a real connection pool, and paying
startup and shutdown per test is the usual reason an async suite is slow.

### 6.4.2 Catching blocking calls with BlockBuster

The most expensive FastAPI bug is a blocking call inside an `async def` — `requests.get`,
`time.sleep`, a sync driver, `open().read()` on a large file. It never fails a test: the
result is correct, so every assertion passes, and the only symptom is that p99 collapses
under concurrency in production. `blockbuster` closes that gap by patching the blocking
primitives to raise when they are called from the event loop. It is a third-party test-time
dependency, not part of FastAPI — a proposal to run FastAPI's own suite under it was declined
as unnecessary for the framework itself, but the same run surfaced real blocking calls in
Starlette, which is the argument for pointing it at your application code.

```python
# tests/conftest.py  (continued)
from collections.abc import Iterator

from blockbuster import BlockBuster, blockbuster_ctx


@pytest.fixture(autouse=True)
def blockbuster() -> Iterator[BlockBuster]:
    # autouse: every test in the suite runs under detection, so a blocking
    # call introduced anywhere fails the test that covers it.
    with blockbuster_ctx() as bb:
        yield bb
```

```python
# tests/test_no_blocking.py
import time

import pytest
from blockbuster import BlockingError


async def test_report_route_does_not_block(async_client):
    # Before: this passed. The route called a sync PDF renderer and stalled
    # the loop for 400 ms per request -- correct output, dead throughput.
    resp = await async_client.get("/reports/42")
    assert resp.status_code == 200


async def test_blocking_is_actually_detected():
    # A guard on the guard: proves the fixture is active, so a broken
    # blockbuster install cannot silently turn the whole suite green.
    with pytest.raises(BlockingError, match="sleep"):
        time.sleep(1)
```

Two operational notes. `autouse=True` is the point — opt-in detection only covers the tests
someone remembered to mark. And expect real failures on the first run from libraries you do
not control; `bb.functions["os.read"].can_block_in("site-packages/somelib", "load")` lets you
allow-list a specific call site rather than disabling detection wholesale.

### 6.4.3 Testing a streaming endpoint

Asserting on `response.text` of a stream tests nothing about streaming: it buffers the whole
body first, so an endpoint that yields everything in one chunk at the end passes identically
to one that streams correctly. Test the **chunk boundaries**.

```python
# tests/test_streaming.py
import json

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_sse_events_arrive_separately():
    with client.stream("GET", "/sse/ticks") as resp:
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("text/event-stream")
        # Set by FastAPI's EventSourceResponse -- without it nginx buffers
        # the stream and the client sees nothing until the response ends.
        assert resp.headers["x-accel-buffering"] == "no"

        events = []
        for line in resp.iter_lines():
            if line.startswith("data:"):
                events.append(line.removeprefix("data:").strip())
            if len(events) == 3:
                break        # closing the response cancels the app (Starlette 1.9.0+)

    assert len(events) == 3
    assert events[0] != events[1]


def test_jsonl_stream_is_one_object_per_line():
    with client.stream("GET", "/logs/stream") as resp:
        assert resp.headers["content-type"].startswith("application/jsonl")
        rows = [json.loads(l) for l in resp.iter_lines() if l]
    assert all("ts" in r for r in rows)
```

Use `client.stream(...)` rather than `client.get(...)`: `get()` reads the body to completion
and hands you the whole thing. Since Starlette 1.9.0 (2026-10-18), `TestClient.stream()` returns
before the application finishes, and closing an unfinished response cancels the application.
Breaking out of the `iter_lines()` loop therefore exercises the client-disconnect path, which is
the code most likely to leak: the generator's `finally` should release whatever it acquired, and
a test that always drains the stream to the end will never catch a leak there.

Do not use `httpx.AsyncClient` over `ASGITransport` for this. httpx's `ASGITransport` (0.28 and 0.29) waits
for the app to complete and collects the whole body before returning, so an endless SSE endpoint
hangs the test and nothing is ever cancelled.

### 6.5 Auth override

```python
# tests/conftest.py  (continued)
from app.dependencies import get_current_user
from app.models import User

@pytest.fixture
def fake_admin(db_session):
    return User(id=1, email="admin@example.com", role="admin", is_active=True)

@pytest.fixture
def admin_client(db_session, fake_admin):
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_current_user] = lambda: fake_admin

    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()
```

### 6.6 Factory fixture

```python
# tests/factories.py
from app.models import Item

async def create_item(
    db: AsyncSession,
    *,
    name: str = "default",
    price: float = 9.99,
    owner_id: int = 1,
) -> Item:
    item = Item(name=name, price=price, owner_id=owner_id)
    db.add(item)
    await db.flush()        # assign PK without committing
    return item
```

```python
# tests/test_items.py
import pytest
from tests.factories import create_item

@pytest.mark.anyio
async def test_get_item_returns_200(async_client, db_session):
    item = await create_item(db_session, name="Widget", price=4.99)
    response = await async_client.get(f"/items/{item.id}")
    assert response.status_code == 200
    assert response.json()["name"] == "Widget"
```

### 6.7 Mocking external HTTP with respx

```python
import respx
import httpx

@respx.mock
def test_enrich_order_calls_pricing_api(client):
    respx.get("https://pricing.internal/v1/price/SKU-42").mock(
        return_value=httpx.Response(200, json={"price": 12.50})
    )
    response = client.post("/orders/", json={"sku": "SKU-42", "qty": 3})
    assert response.status_code == 201
    assert response.json()["total"] == 37.50
```

### 6.8 Testing WebSocket endpoints

```python
from starlette.testclient import TestClient

def test_websocket_echo(client):
    with client.websocket_connect("/ws/echo") as ws:
        ws.send_text("hello")
        data = ws.receive_text()
        assert data == "hello"
```

`TestClient` drives the WebSocket protocol synchronously. The `websocket_connect` context manager handles the upgrade handshake and closes the connection on exit.

### 6.9 Testing BackgroundTasks

```python
# app/routes/orders.py
from fastapi import BackgroundTasks

@router.post("/orders/")
async def create_order(payload: OrderIn, bg: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    order = Order(**payload.model_dump())
    db.add(order)
    await db.flush()
    bg.add_task(send_confirmation_email, order.id)   # async function
    return order
```

```python
# tests/test_orders.py
from unittest.mock import AsyncMock, patch

def test_create_order_enqueues_email(client):
    with patch("app.routes.orders.send_confirmation_email", new_callable=AsyncMock) as mock_email:
        response = client.post("/orders/", json={"item_id": 1})
        assert response.status_code == 201
        # The task has run when post() returns
        mock_email.assert_called_once_with(response.json()["id"])
```

---

## 7. Real-World Examples

### FastAPI official tutorial pattern

The FastAPI documentation recommends `TestClient` from `starlette.testclient` for simple synchronous tests and `httpx.AsyncClient` with `pytest-asyncio` for async database tests. The official example uses `SQLite` in-memory for CI speed and PostgreSQL for staging.

### Full-stack projects (Tiangolo's full-stack template)

The `full-stack-fastapi-template` (github.com/tiangolo/full-stack-fastapi-template) uses:
- `pytest-asyncio` with `asyncio_mode = "auto"`
- A `PostgreSQL` test database per CI job (separate schema, not rollback strategy)
- `httpx.AsyncClient` for all API tests
- `faker` for generating test data instead of `factory_boy`

### Pydantic v2 integration testing

When testing Pydantic v2 request/response models, assert on `response.json()` directly rather than reconstructing model objects — this verifies the serialized contract, not the Python object.

```python
def test_item_response_schema(client):
    response = client.get("/items/1")
    body = response.json()
    assert set(body.keys()) == {"id", "name", "price", "created_at"}
    assert isinstance(body["price"], float)
```

---

## 8. Tradeoffs

| Strategy | Isolation | Speed | Complexity | Best for |
|---|---|---|---|---|
| `TestClient` + `dependency_overrides` | Full (I/O mocked) | Very fast (< 1 ms/test) | Low | Unit-style route tests |
| `AsyncClient` + rollback session | DB-level | Fast (1–5 ms/test) | Medium | Integration tests with real ORM |
| Separate test DB (truncate) | Full DB | Moderate (10–50 ms/test) | Medium | Teams unfamiliar with savepoints |
| Full process (real server + real DB) | None | Slow (100 ms+/test) | High | E2E smoke tests |
| `respx` mock transport | HTTP boundary | Very fast | Low | Routes that call external APIs |

Plotting the same five strategies on speed against isolation shows why `TestClient` + `dependency_overrides` is the default: it sits in the corner every other strategy trades away.

```mermaid
quadrantChart
    title Testing Strategy: Speed vs Isolation
    x-axis Slow --> Fast
    y-axis Low Isolation --> Full Isolation
    quadrant-1 Prefer for most tests
    quadrant-2 Isolated but slower
    quadrant-3 Reserve for a few E2E tests
    quadrant-4 Fast but narrow isolation
    TestClient with overrides: [0.95, 0.95]
    AsyncClient with rollback: [0.72, 0.74]
    Separate test DB: [0.45, 0.85]
    Full process E2E: [0.1, 0.1]
    respx mock transport: [0.9, 0.45]
```

### Decoding the per-test costs into suite runtime

The `ms/test` column only matters multiplied by test count, and `pytest-xdist` only divides part
of the result:

```
suite_seconds = sum over strategies of ( tests_i x ms_per_test_i ) / 1000

with pytest-xdist -n N:
  wall_seconds = serial_seconds + suite_seconds / N

speedup = (serial_seconds + suite_seconds) / (serial_seconds + suite_seconds / N)
```

**The idea behind it.** "Your suite's runtime is a weighted sum, so the few slow tests dominate
it — and parallelism only shrinks the part that is actually test execution." The second line is
Amdahl's Law wearing a pytest hat: whatever `-n N` cannot divide sets a floor no worker count
gets under.

| Symbol | What it is |
|--------|------------|
| `tests_i` | How many tests use strategy `i` from the table above |
| `ms_per_test_i` | That strategy's cost — `<1`, `1-5`, `10-50`, `100+` ms per the table |
| `suite_seconds` | Pure execution time, summed across strategies. The divisible part |
| `serial_seconds` | Collection, imports, DB migrations — paid regardless of `N` |
| `N` | `pytest-xdist` worker count, the `-n` flag |
| `speedup` | Ratio against `N = 1`. Always below `N`, capped by `serial_seconds` |

**Walk one example.** A 2,000-test suite mixing all four strategies, using the midpoint of each
table range:

```
  strategy                       tests   ms/test        total
  TestClient + overrides         1,600      1        1,600 ms
  AsyncClient + rollback           300      3          900 ms
  Separate test DB                  80     30        2,400 ms
  Full-process E2E                  20    150        3,000 ms
                                 -----             ----------
                                 2,000              7,900 ms  = 7.9 s

  Note the inversion: the 20 E2E tests (1% of the suite) cost 3,000 ms, more
  than the 1,600 TestClient tests (80% of the suite) cost at 1,600 ms.

  Now suppose collection + imports + migrations cost serial_seconds = 4 s:

    -n 1    4 + 7.9 / 1  = 11.90 s     speedup 1.00x
    -n 2    4 + 7.9 / 2  =  7.95 s     speedup 1.50x
    -n 4    4 + 7.9 / 4  =  5.98 s     speedup 1.99x
    -n 8    4 + 7.9 / 8  =  4.99 s     speedup 2.39x
    -n 16   4 + 7.9 / 16 =  4.49 s     speedup 2.65x

  Doubling 8 -> 16 workers buys 0.5 s. The 4 s serial floor now dominates.
```

**Where the real win is.** Rewriting the 20 E2E tests as `TestClient` + `dependency_overrides`
would cut `3,000 ms` to `20 ms` — more than `-n 16` delivers, on one core, with better isolation.
Strategy choice beats worker count: an all-E2E 2,000-test suite runs `2,000 x 150 ms = 300 s`
against `2,000 x 1 ms = 2 s` for the all-`TestClient` version, a `150x` spread that no amount of
parallelism recovers. Reach for `-n N` only after the mix is already right.

| Client | Sync/Async test | Lifespan | BackgroundTasks | WebSocket |
|---|---|---|---|---|
| `TestClient` | Sync | Context manager only | Done when the call returns | Yes |
| `httpx.AsyncClient` | Async | Never; wrap the app in `LifespanManager` | Done when the call returns | No (use `TestClient.websocket_connect`) |

---

## 9. When to Use / When NOT to Use

### Use TestClient when:

- The test is `def` (not `async def`) and simplicity matters
- Testing WebSocket endpoints
- Testing that a response streams (`TestClient.stream()`, Starlette 1.9.0+, Section 6.4.3)
- All external I/O is overridden via `dependency_overrides`

### Use AsyncClient when:

- The test is `async def` and uses async fixtures (e.g., `db_session` as async generator)
- Using `pytest-asyncio` with async database sessions, above all with `asyncpg`

### Use the transaction rollback strategy when:

- Tests mutate database state and you want per-test isolation without migration teardown
- The CI database is shared across parallel test workers (`pytest-xdist` requires unique savepoints per worker)

### Do NOT use:

- `app.dependency_overrides` without clearing in teardown — stale overrides from one test corrupt the next
- `scope="session"` for `db_session` — session-scoped sessions accumulate dirty state across tests
- `TestClient` outside a context manager when the app uses `lifespan` — startup never runs (see Section 10)
- `AsyncClient` for WebSocket tests — use `TestClient.websocket_connect`

---

## 10. Common Pitfalls

### BROKEN / FIX 1: TestClient without lifespan context manager

```python
# BROKEN: creating TestClient without lifespan — startup never runs
@pytest.fixture
def client():
    return TestClient(app)      # lifespan __aenter__ is never called

def test_create_item(client):
    response = client.post("/items/", json={"name": "test"})
    # If the route reads app.state.db (set in lifespan), this crashes:
    # AttributeError: 'State' object has no attribute 'db'
```

```python
# FIX: use TestClient as context manager to trigger lifespan
@pytest.fixture
def client(app):
    with TestClient(app) as c:  # __enter__ runs lifespan startup, __exit__ runs shutdown
        yield c
```

The two fixtures put the client on entirely different paths: one never enters the lifespan states at all, the other walks through startup and shutdown exactly like production.

```mermaid
stateDiagram-v2
    state "Bare Client<br/>lifespan never runs" as Bare
    state "Route Handler Called" as BareRoute
    state "AttributeError<br/>no app.state.db" as Crash
    state "Lifespan Started<br/>__enter__ sets app.state.db" as Entered
    state "Test Body Runs<br/>full app state available" as Active
    state "Lifespan Stopped<br/>__exit__ cleanup runs" as Stopped

    [*] --> Bare: TestClient app<br/>no with-block
    [*] --> Entered: with TestClient app as c

    Bare --> BareRoute: client.post items
    BareRoute --> Crash: reads app.state.db

    Entered --> Active
    Active --> Stopped: test completes
    Stopped --> [*]
    Crash --> [*]
```

The lifespan context manager arrived in FastAPI 0.93 (2023-03-07), superseding the separate `startup`/`shutdown` events. Before that, startup/shutdown events were separate signals; `TestClient` did not guarantee they fired unless used as a context manager.

### BROKEN / FIX 2: Leaking dependency overrides between tests

```python
# BROKEN: override set but never cleared
@pytest.fixture
def client(db_session):
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    return TestClient(app)      # no cleanup

def test_a(client): ...  # override is active

def test_b():           # no client fixture, but override is still in app.dependency_overrides
    c = TestClient(app)
    response = c.get("/items/")   # hits test_a's db_session: ResourceClosedError, connection is closed
```

```python
# FIX: always clear overrides in fixture teardown
@pytest.fixture
def client(db_session):
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()   # runs even if test raises
```

### BROKEN / FIX 3: expire_on_commit=True causes MissingGreenlet

<!-- clip commit-blanks-the-loaded-fields -->

```python
# BROKEN: default expire_on_commit=True
session = AsyncSession(bind=conn)   # expire_on_commit defaults to True

async def test_read_item(db_session, async_client):
    item = await create_item(db_session)
    await db_session.commit()       # expires all attributes on `item`
    assert item.name == "Widget"    # MissingGreenlet: a plain attribute read cannot await a SELECT
```

```python
# FIX: set expire_on_commit=False on the test session
session = AsyncSession(
    bind=conn,
    expire_on_commit=False,   # attributes remain accessible after commit/flush
)
```

### Pitfall 4: Asserting on work that the handler started with `asyncio.create_task`

```python
# BROKEN: the client waits for the app call, and this task is not part of it
@router.post("/orders/")
async def create_order(payload: OrderIn):
    order = await save(payload)
    asyncio.create_task(send_email(order.id))   # nobody awaits it
    return order

async def test_order_email(async_client):
    with patch("app.routes.orders.send_email", new_callable=AsyncMock) as m:
        await async_client.post("/orders/", json={"item_id": 1})
        m.assert_awaited_once()   # FAILS: the task may not have run yet
```

```python
# FIX: BackgroundTasks run inside the app call, so both clients wait for them
@router.post("/orders/")
async def create_order(payload: OrderIn, bg: BackgroundTasks):
    order = await save(payload)
    bg.add_task(send_email, order.id)
    return order

async def test_order_email(async_client):
    with patch("app.routes.orders.send_email", new_callable=AsyncMock) as m:
        await async_client.post("/orders/", json={"item_id": 1})
        m.assert_awaited_once()   # passes, and it passes with TestClient too
```

### Pitfall 5: Using scope="session" for db_session

<!-- clip row-left-behind-fails-the-next-test -->

```python
# BROKEN: session-scoped db_session accumulates dirty state
@pytest_asyncio.fixture(scope="session")
async def db_session(engine):
    session = AsyncSession(engine)
    yield session
    await session.close()
    # test_a creates user(id=1); test_b tries to create user(id=1) again → IntegrityError
```

```python
# FIX: function scope for db_session, session scope only for engine
@pytest_asyncio.fixture(scope="session", loop_scope="session")
async def engine(): ...    # expensive setup, done once

@pytest_asyncio.fixture                # function scope (default)
async def db_session(engine): ...      # fresh session, rolled back per test
```

### Pitfall 6: Session-scoped async engine on a different event loop from the tests

<!-- clip pooled-connection-comes-from-another-loop -->

```python
# BROKEN (pytest-asyncio 1.x defaults): one engine for the whole run, but every test runs
# on its own function loop. The pool hands a connection of one loop to the next loop.
@pytest_asyncio.fixture(scope="session")
async def engine():
    eng = create_async_engine("postgresql+asyncpg://test:test@localhost/test")
    yield eng
    await eng.dispose()

async def test_a(engine):                         # passes: the pool is empty, so it opens a
    async with engine.connect() as conn:          # connection on the loop of test_a
        await conn.execute(text("SELECT 1"))

async def test_b(engine):                         # fails: the pool hands out that connection
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
# RuntimeError: Task <Task pending ...> got Future <Future pending> attached to a different loop
```

```toml
# FIX: run fixtures and tests on one session loop
[tool.pytest.ini_options]
asyncio_default_fixture_loop_scope = "session"
asyncio_default_test_loop_scope = "session"
```

The failure looks random: the first test that touches the pool may pass when it happens to
open a fresh connection on its own loop, and a later test fails when it gets a pooled
connection created on another loop. An `asyncpg` connection reads its socket through the loop
that opened it, and the loop of an earlier test is closed by then. The per-fixture form is
`@pytest_asyncio.fixture(scope="session", loop_scope="session")` plus
`@pytest.mark.asyncio(loop_scope="session")` on the tests; the config keys avoid marking every
test. The cost of one shared loop is that a task a test leaves running can leak into the next
test; pytest-asyncio 1.1.0 and later cancel the tasks left on a loop when its `loop_scope` ends,
not after each test, so a test that starts background tasks still needs to cancel them itself.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|---|---|---|
| `pytest` | Test runner, fixture system | Required; 9.x |
| `pytest-asyncio` | Async test support | 1.4.0 (2026-05-26); `asyncio_mode = "auto"` eliminates per-test decorator; set `asyncio_default_fixture_loop_scope` and `asyncio_default_test_loop_scope` to `"session"` when a session fixture owns a connection pool |
| `anyio` pytest plugin | Alternative async backend | Ships inside `anyio` (no separate package); mark tests `@pytest.mark.anyio`; use when targeting both `asyncio` and `trio` |
| `httpx` / `httpx2` | HTTP client for `AsyncClient` and `TestClient` | Optional extra, not a core dependency; `TestClient` accepts either (Starlette 1.2.0+), and `fastapi[standard]` pulls `httpx2` since 0.143.4 |
| `starlette.testclient.TestClient` | Sync HTTP client | Bundled with Starlette; needs `httpx` or `httpx2` installed; streams bodies since 1.9.0 |
| `respx` | httpx mock transport | Intercepts outbound httpx calls without monkey-patching |
| `factory_boy` | Model factory | Async-compatible via `factory.alchemy.AsyncSQLAlchemyModelFactory`; optional |
| `pytest-cov` | Coverage reporting | `--cov=app --cov-report=term-missing` |
| `sqlalchemy[asyncio]` + `aiosqlite` | Async ORM + in-memory SQLite driver | Fast CI without a PostgreSQL process |
| `faker` | Realistic test data | Useful in factory fixtures |
| `freezegun` | Freeze `datetime.now()` | For testing time-sensitive routes |
| `blockbuster` | Detects blocking calls inside the event loop | `pip install blockbuster`; use an `autouse` fixture wrapping `blockbuster_ctx()` |
| `asgi-lifespan` | Runs `lifespan` startup/shutdown under `AsyncClient` | `ASGITransport` never fires lifespan events on its own |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between `TestClient` and `httpx.AsyncClient` for FastAPI tests?**
**Short:** TestClient is for def tests and runs the app on its own event loop; AsyncClient is awaited, runs the app on the loop of the test, and never runs lifespan.

`TestClient` is synchronous: it runs the ASGI app on a separate event loop in another thread and allows `def` test functions. As a context manager it also runs `lifespan`. `httpx.AsyncClient` with `ASGITransport` is asynchronous: it must be `await`-ed inside an `async def` test, runs the app on the loop of that test, and never runs `lifespan`. Both return only after the app has finished, so `BackgroundTasks` have run in both cases. Use `TestClient` for simple route tests, WebSockets, and streaming checks. Use `AsyncClient` when the route shares an async resource with a fixture, such as an `asyncpg` session, because that resource works only on the loop that opened it.

**Q2: Why must TestClient be used as a context manager when the app uses lifespan?**
**Short:** Only entering TestClient as a context manager triggers the app's lifespan startup and shutdown hooks.

FastAPI's lifespan function runs startup logic inside `__aenter__` and shutdown logic inside `__aexit__`. Constructing `TestClient(app)` directly does not call `__aenter__`, so startup never runs — any state set in `lifespan` (e.g., `app.state.db`) is missing. Using `with TestClient(app) as c:` triggers the lifespan on entry and shuts it down on exit, matching production behaviour exactly.

**Q3: A session-scoped async engine fixture makes tests fail with "attached to a different loop" under pytest-asyncio 1.x. What is wrong and how do you fix it?**
**Short:** The pool outlives each test's loop and hands out connections of another loop; set the fixture and test loop scopes to "session" so all share one loop.

pytest-asyncio separates a fixture's lifetime (`scope`) from the event loop it runs on
(`loop_scope`). With `asyncio_default_fixture_loop_scope` unset, a `scope="session"` fixture runs
on the session loop, but tests default to a function-scoped loop
(`asyncio_default_test_loop_scope = "function"`). An asyncpg pool or SQLAlchemy async engine
outlives the loop of each test, and every connection in it belongs to the loop that opened it. So
a test that gets a connection from the fixture or from an earlier test raises `RuntimeError: ...
got Future ... attached to a different loop`. The 1.0.0 release removed the `event_loop` fixture that older code
overrode to share a loop. The fix is configuration: `asyncio_default_fixture_loop_scope =
"session"` and `asyncio_default_test_loop_scope = "session"` in `pyproject.toml`, or
`loop_scope="session"` on the fixture and `@pytest.mark.asyncio(loop_scope="session")` on the
tests. The alternative is a function-scoped engine, which avoids the shared loop at the cost of
creating a pool per test.

**Q4: How does `app.dependency_overrides` work and why is it better than `monkeypatch`?**
**Short:** dependency_overrides substitutes at the FastAPI dependency-resolution level, surviving refactors monkeypatch can't.

`dependency_overrides` is a dict on the `FastAPI` instance mapping a dependency callable to a replacement callable. Before each request, FastAPI resolves the dependency graph and substitutes any callable found in `dependency_overrides`. It is better than `monkeypatch` because it operates at the contract level (the function signature FastAPI resolves) rather than the module level (a name in a namespace). The override survives refactors that rename or move the implementation but keep the same dependency function.

**Q5: Explain the transaction rollback strategy for test database isolation.**
**Short:** Each test runs inside a savepoint that gets rolled back afterward, leaving no rows persisted to disk.

Each test acquires a database connection, begins an outer transaction, then begins a `SAVEPOINT` (`BEGIN NESTED`). The test body — including all ORM flushes and even explicit `commit()` calls on the test session — executes within this savepoint. After the test, the fixture rolls back the outer connection, discarding all changes. No rows persist to disk; the schema remains intact. This avoids table truncation or re-migration and keeps each test under 5 ms of overhead.

**Q6: Why set `expire_on_commit=False` on the test AsyncSession?**
**Short:** expire_on_commit=False keeps attributes readable after a commit; otherwise a plain read needs a new SELECT, and an AsyncSession raises MissingGreenlet.

By default, SQLAlchemy expires all ORM instance attributes after a `commit()`, forcing a new `SELECT` on next access. In async code a plain attribute read such as `item.name` cannot await that `SELECT`, so it raises `MissingGreenlet`. A read after the session is closed raises `DetachedInstanceError` in the same way. Setting `expire_on_commit=False` keeps attribute values in memory, safe to access after commit within the test. The alternative is `await session.refresh(item)` before the read.

**Q7: How do you test an endpoint that sends an email as a BackgroundTask?**
**Short:** Patch the email function and assert it was called right after the request, because the test client returns only after BackgroundTasks have run.

Patch the email function with `unittest.mock.AsyncMock` (for async functions) or `MagicMock` (for sync), then call the endpoint via `TestClient`. Because Starlette runs `BackgroundTasks` inside the app call and `TestClient` waits for that call to end, you can call `mock_email.assert_called_once_with(expected_args)` immediately after the response. The same holds for `AsyncClient` over `ASGITransport`.

**Q8: How would you test a WebSocket endpoint with TestClient?**
**Short:** Use client.websocket_connect() as a context manager to send and receive messages over the test WebSocket.

Use `client.websocket_connect("/ws/path")` as a context manager. Inside the block, call `ws.send_text()` / `ws.send_json()` to send messages and `ws.receive_text()` / `ws.receive_json()` to read responses. `TestClient` handles the HTTP upgrade handshake internally. Exit the context manager to close the connection and trigger any server-side disconnect handlers.

**Q9: What is `asyncio_mode = "auto"` and when is it needed?**
**Short:** asyncio_mode="auto" auto-marks every async test and fixture for asyncio execution without manual decorators.

`asyncio_mode = "auto"` is a `pytest-asyncio` configuration option (set in `pyproject.toml` or `pytest.ini`) that automatically marks every `async def test_*` function and every `async def` fixture for asyncio execution without requiring `@pytest.mark.asyncio` on each one. It is needed whenever tests or fixtures are `async def` — which is the common case in FastAPI applications using async database sessions.

**Q10: How do you mock outbound HTTP calls made by your FastAPI routes?**
**Short:** respx intercepts httpx at the transport level, letting tests mock outbound calls without patching globals.

Use the `respx` library, which intercepts `httpx` transport at the session level without patching globals. Decorate the test with `@respx.mock` and configure routes with `respx.get(url).mock(return_value=httpx.Response(200, json={...}))`. Any `httpx` call matching the pattern returns the mocked response; unmatched calls raise `respx.MockNotFoundError`, preventing accidental real network calls.

**Q11: What is the danger of using `scope="session"` for `db_session` fixtures?**
**Short:** A session-scoped db_session fixture lets state leak between tests, breaking isolation and test order independence.

A session-scoped database session persists across the entire test run. Tests that insert rows accumulate state — test B sees rows created by test A, and tests that create the same primary key twice get `IntegrityError`. Test order becomes significant, and tests are no longer independent. The engine can be session-scoped (expensive setup once), but the session itself must be function-scoped with the rollback strategy to ensure isolation.

**Q12: How do you override a setting (from pydantic-settings) in a FastAPI test?**
**Short:** Override the get_settings dependency in a test to substitute test values without touching environment variables.

Define a `get_settings` dependency in the app that returns the `Settings` object, then override it in tests:

```python
from app.config import Settings, get_settings

@pytest.fixture
def client_with_test_settings(db_session):
    test_settings = Settings(feature_flag_x=True, rate_limit=9999)
    app.dependency_overrides[get_settings] = lambda: test_settings
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
```

This avoids environment variable manipulation and keeps settings immutable within the test.

**Q13: How do you measure test coverage and what should you target?**
**Short:** Run pytest --cov and target 80-90% line coverage, prioritizing route handlers and error paths over generated code.

Run `pytest --cov=app --cov-report=term-missing --cov-fail-under=80`. Target 80–90 % line coverage for the `app/` package. Prioritise covering: route handlers (all status codes), dependency functions (`get_db`, `get_current_user`), error paths (`HTTPException` branches), and Pydantic validation rejections. Do not chase 100 % — generated code (Pydantic model fields, SQLAlchemy columns), migration scripts, and `__main__` blocks add noise without value.

**Q14: How do you handle `pytest-xdist` parallel execution with the rollback strategy?**
**Short:** Each pytest-xdist worker gets its own connection and savepoint, so parallel workers never interfere with each other.

Each worker process gets its own database connection and its own savepoint. Because the rollback strategy never commits to shared tables, workers do not interfere. The only risk is if two workers use a sequence that generates the same primary key — avoid hard-coded IDs in factories; use `db.flush()` to let the sequence assign PKs. For the SQLite in-memory engine use `StaticPool` with a single connection; for PostgreSQL use a per-worker schema prefix or a separate test database per worker (`--dist=loadscope` with schema isolation).

**Q15: What breaks when a `dependency_overrides` entry is set in a fixture but never cleared in teardown?**
**Short:** An uncleared dependency_overrides entry silently leaks into later tests sharing the same FastAPI app instance.

An uncleared override stays on the shared `FastAPI` app object after the test that set it finishes, so any later test that builds a fresh `TestClient` from the same `app` instance unknowingly inherits it. A second test with no `client` fixture at all can end up hitting the first test's already-closed `db_session`, producing a confusing `ResourceClosedError: This Connection is closed` that has nothing to do with the second test's own code. Always pair `app.dependency_overrides[dep] = ...` with `app.dependency_overrides.clear()` in a `yield`-based fixture's teardown so cleanup runs even when the test raises.

**Q16: Why does the SQLite in-memory engine fixture pass `poolclass=StaticPool` instead of using the default connection pool?**
**Short:** StaticPool forces every checkout to reuse one connection, keeping an in-memory SQLite schema visible across sessions.

`sqlite+aiosqlite:///:memory:` opens a brand-new, empty database on every new connection, so SQLAlchemy's default pool would hand different async tasks completely separate, unrelated databases. `StaticPool` forces every checkout to reuse the exact same underlying connection for the lifetime of the engine, so the tables created once at fixture setup remain visible to every session used across the test. Always pair an in-memory SQLite engine with `StaticPool` and `connect_args={"check_same_thread": False}` to keep the schema and data consistent across async test code.

**Q17: How would you use `freezegun` to test that an expired JWT is correctly rejected?**
**Short:** freezegun freezes the clock so a JWT's expiry boundary can be tested deterministically without sleeping.

Wrap the token-creation and the request-under-test in separate `freeze_time` contexts so the clock the application reads is deterministic rather than depending on real wall-clock timing. Create the token while frozen at a known issue time, then re-enter `with freeze_time(issue_time + timedelta(minutes=31)):` around the request call for a token whose `exp` claim was set to a 30-minute lifetime, forcing the expiry check to evaluate against a time strictly past the boundary. This avoids the flakiness of `time.sleep(1860)` and makes the boundary condition (`now == exp` vs `now > exp`) exactly reproducible on every CI run.

**Q18: Your test suite is green but p99 collapses under load. What test would have caught it?**
**Short:** A BlockBuster autouse fixture, which raises when a blocking call is made from inside the event loop.

A blocking call inside an `async def` — `requests.get`, `time.sleep`, a sync DB driver, a large
`open().read()` — returns the correct result, so every assertion passes and no test fails. The
damage only appears under concurrency, because that one coroutine holds the event loop and
every other request waits. Ordinary tests cannot see it: they exercise one request at a time,
where a stalled loop is indistinguishable from a fast one. `blockbuster` patches the blocking
primitives to raise `BlockingError` when called from the loop; wire it as an `autouse` fixture
around `blockbuster_ctx()` so the whole suite runs under detection rather than only the tests
someone remembered to mark. Add one test that asserts `pytest.raises(BlockingError)` on a
deliberate `time.sleep`, so a broken install cannot silently turn the suite green. Expect real
failures from third-party libraries on the first run, and allow-list specific call sites rather
than disabling detection.

**Q19: How do you test that an endpoint actually streams, rather than just returning the right body?**
**Short:** Use TestClient.stream() (Starlette 1.9.0+) and assert on chunk boundaries and headers; reading response.text buffers the body and proves nothing.

`client.get(...)` reads the response to completion, so an endpoint that builds the whole
payload and emits it in one chunk at the end passes exactly like one that streams properly.
Drive it with `with client.stream("GET", url) as resp` on Starlette's `TestClient` and iterate
`resp.iter_lines()` or `iter_bytes()`, asserting that you receive discrete events before the
response ends. Since Starlette 1.9.0 the stream returns before the app finishes; httpx's
`ASGITransport` still collects the whole body first, so an endless SSE endpoint hangs there. Check
the headers too — for SSE, `content-type: text/event-stream` and `x-accel-buffering: no`, since
a missing `X-Accel-Buffering` is what makes a correct stream arrive all at once behind nginx.
Break out of the loop partway rather than always draining it: that exercises the client-disconnect
path, where the generator's `finally` must release whatever it acquired, and a test that always
reads to the end will never catch a leak there.

---

## 13. Best Practices

1. **Always use `TestClient` as a context manager.** `with TestClient(app) as c: yield c` — never construct and return directly.
2. **Clear `dependency_overrides` in fixture teardown**, not in the test body — teardown runs even when the test raises.
3. **Set `expire_on_commit=False`** on every test `AsyncSession` to prevent `MissingGreenlet` on a read after a commit.
4. **Use `db.flush()` instead of `db.commit()`** in factory helpers to assign PKs without breaking the rollback boundary.
5. **Keep fixture scope minimal**: `engine` at `session`, everything else at `function`. Match the event loop to the widest async fixture: `loop_scope="session"` on the engine and `asyncio_default_test_loop_scope = "session"` for the tests.
6. **Use `respx` for outbound HTTP** rather than patching `httpx.Client` globals — it is transport-level and survives refactors.
7. **Prefer `BackgroundTasks` to a bare `asyncio.create_task` in handlers.** Both test clients wait for the first and neither waits for the second.
8. **Parametrize validation tests**: use `@pytest.mark.parametrize` to cover multiple invalid payloads in one test function.
9. **Assert on `response.json()` keys and types**, not just status codes — this verifies serialization contracts.
10. **Configure `asyncio_mode = "auto"`** in `pyproject.toml` to remove boilerplate; avoid mixing `@pytest.mark.asyncio` with auto mode.
11. **Use `scope="module"` for expensive non-DB fixtures** (e.g., compiled regex, large ML model stubs) to amortize setup cost.
12. **Gate on `--cov-fail-under=80`** in CI; allow `# pragma: no cover` only for genuinely unreachable branches.

---

## 14. Case Study

### Scenario: Testing a multi-tenant item API with async database and auth

The application has:
- `POST /items/` — creates an item, owned by the authenticated user
- `GET /items/{item_id}` — returns item if the caller owns it, else 404, the same as for an unknown ID
- A `lifespan` that opens a Redis connection for rate limiting

#### Architecture

```
tests/
  conftest.py          ← engine, db_session, client, auth_headers fixtures
  factories.py         ← create_user(), create_item() async helpers
  test_items.py        ← route-level tests using TestClient
  test_items_async.py  ← integration tests using AsyncClient

app/
  main.py              ← FastAPI app with lifespan (Redis)
  dependencies.py      ← get_db, get_current_user, get_settings
  models.py            ← User, Item (SQLAlchemy 2.0)
  routes/items.py      ← POST /items/, GET /items/{id}
```

#### conftest.py

```python
import pytest
import pytest_asyncio
import httpx
from sqlalchemy.ext.asyncio import (
    AsyncSession, create_async_engine, async_sessionmaker,
)
from sqlalchemy.pool import StaticPool
from unittest.mock import AsyncMock, MagicMock, patch

from app.main import app
from app.models import Base
from app.dependencies import get_db, get_current_user, get_settings
from app.config import Settings

DATABASE_URL = "sqlite+aiosqlite:///:memory:"

@pytest_asyncio.fixture(scope="session", loop_scope="session")
async def engine():
    eng = create_async_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield eng
    await eng.dispose()

@pytest_asyncio.fixture
async def db_session(engine):
    async with engine.connect() as conn:
        await conn.begin()
        session = AsyncSession(bind=conn, expire_on_commit=False)
        await conn.begin_nested()   # SAVEPOINT
        yield session
        await session.close()
        await conn.rollback()

@pytest.fixture
def fake_user():
    from app.models import User
    return User(id=42, email="alice@example.com", role="user", is_active=True)

@pytest.fixture
def client(db_session, fake_user):
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_current_user] = lambda: fake_user
    app.dependency_overrides[get_settings] = lambda: Settings(redis_url="redis://mock")

    # Mock lifespan Redis connection so no real Redis needed in CI
    with patch("app.main.redis.from_url", return_value=AsyncMock()):
        with TestClient(app) as c:   # triggers lifespan
            yield c

    app.dependency_overrides.clear()

@pytest_asyncio.fixture
async def async_client(db_session, fake_user):
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_current_user] = lambda: fake_user

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test"
    ) as ac:
        yield ac

    app.dependency_overrides.clear()
```

#### factories.py

```python
from sqlalchemy.ext.asyncio import AsyncSession
from app.models import User, Item

async def create_user(
    db: AsyncSession,
    *,
    email: str = "user@test.com",
    role: str = "user",
) -> User:
    user = User(email=email, role=role, is_active=True)
    db.add(user)
    await db.flush()   # assigns id without committing
    return user

async def create_item(
    db: AsyncSession,
    *,
    name: str = "Widget",
    price: float = 9.99,
    owner_id: int,
) -> Item:
    item = Item(name=name, price=price, owner_id=owner_id)
    db.add(item)
    await db.flush()
    return item
```

#### test_items.py (sync TestClient)

```python
from starlette.testclient import TestClient
from tests.factories import create_item
import pytest

def test_create_item_returns_201(client, fake_user, db_session):
    # arrange — db_session is the same session the route uses (via override)
    response = client.post("/items/", json={"name": "Gadget", "price": 19.99})
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Gadget"
    assert body["owner_id"] == fake_user.id
    assert "id" in body

def test_get_item_owned_by_user_returns_200(client, fake_user, db_session):
    import asyncio
    item = asyncio.get_event_loop().run_until_complete(
        create_item(db_session, name="Widget", owner_id=fake_user.id)
    )
    response = client.get(f"/items/{item.id}")
    assert response.status_code == 200
    assert response.json()["name"] == "Widget"

def test_get_item_owned_by_other_returns_404(client, db_session):
    import asyncio
    other = asyncio.get_event_loop().run_until_complete(
        create_item(db_session, name="Other", owner_id=999)
    )
    response = client.get(f"/items/{other.id}")
    assert response.status_code == 404

@pytest.mark.parametrize("payload,expected_detail", [
    ({"name": "", "price": 9.99}, "name"),
    ({"name": "ok", "price": -1.0}, "price"),
    ({}, "name"),
])
def test_create_item_validation(client, payload, expected_detail):
    response = client.post("/items/", json=payload)
    assert response.status_code == 422
    errors = response.json()["detail"]
    assert any(expected_detail in str(e["loc"]) for e in errors)
```

#### test_items_async.py (AsyncClient integration tests)

```python
import pytest
from tests.factories import create_item, create_user

@pytest.mark.anyio
async def test_create_and_read_item(async_client, db_session, fake_user):
    response = await async_client.post(
        "/items/",
        json={"name": "AsyncWidget", "price": 5.00},
    )
    assert response.status_code == 201
    item_id = response.json()["id"]

    response = await async_client.get(f"/items/{item_id}")
    assert response.status_code == 200
    assert response.json()["price"] == 5.00

@pytest.mark.anyio
async def test_item_not_found_returns_404(async_client):
    response = await async_client.get("/items/99999")
    assert response.status_code == 404
```

#### BROKEN / FIX: forgetting to mock the lifespan Redis in TestClient

```python
# BROKEN: TestClient context manager triggers lifespan; lifespan tries real Redis
@pytest.fixture
def client(db_session, fake_user):
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_current_user] = lambda: fake_user
    with TestClient(app) as c:   # lifespan runs `await redis.ping()`: ConnectionError in CI (from_url alone opens nothing)
        yield c
    app.dependency_overrides.clear()
```

```python
# FIX: mock the Redis client at the module where it is imported
from unittest.mock import AsyncMock, patch

@pytest.fixture
def client(db_session, fake_user):
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_current_user] = lambda: fake_user
    with patch("app.main.redis.from_url", return_value=AsyncMock()) as _:
        with TestClient(app) as c:   # lifespan now uses mock Redis
            yield c
    app.dependency_overrides.clear()
```

#### Discussion Questions

1. Why is the `db_session` fixture function-scoped rather than module-scoped, even though the engine is session-scoped?
2. The `create_item` factory calls `db.flush()` instead of `db.commit()`. What would break if it called `db.commit()` instead?
3. For `test_get_item_owned_by_other_returns_404`, the test inserts a row with `owner_id=999` that is not the authenticated user. How does this test remain isolated from other tests given the rollback strategy?
4. How would you extend the test suite to verify the rate-limiting middleware rejects requests after 100 calls per minute, using the mocked Redis?
5. If a new developer adds `expire_on_commit=True` to the `AsyncSession` in `conftest.py`, which test would fail first, and with what error?
