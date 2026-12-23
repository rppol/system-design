# Yield Dependencies and Scopes in FastAPI
---

## 1. Concept Overview

`yield` dependencies are the lifecycle management layer of FastAPI's dependency injection system. Where a plain `Depends()` callable returns a value and exits, a `yield` dependency suspends execution at the `yield` point: code before `yield` runs during request setup, the yielded value is injected into the route handler, and code after `yield` runs during teardown — after the response has been sent to the client.

FastAPI implements this using `contextlib.contextmanager` / `contextlib.asynccontextmanager` semantics. It detects whether a dependency callable is a generator function (contains `yield`) at import time by inspecting the function with `inspect.isgeneratorfunction()` and `inspect.isasyncgenfunction()`. At request time it wraps the generator in a context manager and drives it through the setup → handler → teardown lifecycle.

Key capabilities covered in this sub-file:

- Generator execution model and teardown guarantee via `finally`
- Exception propagation into teardown (how FastAPI calls `generator.throw(exc)`)
- Request-scoped caching: one instance per request, keyed by dependency function object
- `use_cache=False` for intentional multiple instances
- Nested `yield` dependencies and DAG teardown order (LIFO)
- Request scope vs app scope: why connection pools belong in `lifespan`, not `Depends`
- `scope="function"` for teardown that must finish before the response is sent
- Class-based `yield` dependencies using `__call__` as an async generator
- Testing: `dependency_overrides` with generator replacements
- Performance characteristics: single-digit microseconds per async yield dependency

Python version: 3.13/3.14. FastAPI version: 0.140+. Pydantic version: v2.

Cross-reference: [Dependency Injection in FastAPI](dependency_injection_in_fastapi.md)

---

## 2. Intuition

> A `yield` dependency is a hotel concierge who checks you in (setup), hands you the room key (the yielded value), and is guaranteed to check you out (teardown) no matter how the stay ended — whether you left quietly or triggered a fire alarm.

**Mental model.** Think of every `yield` dependency as a `with` block that wraps the route handler. FastAPI converts your generator function into a context manager automatically. The region before `yield` is `__enter__`; the region after `yield` (especially `finally`) is `__exit__`. The handler runs inside the `with` block.

**Why it matters.** Resources like database sessions, file handles, HTTP clients, and Redis connections must be released regardless of whether the handler succeeded, raised a validation error, or caused an unhandled 500. Without `yield` dependencies you either leak resources or write brittle try/finally blocks in every handler. With `yield`, the teardown contract is encoded once in the dependency.

**Key insight.** Under the default `scope="request"`, teardown runs after the response is sent. This means client latency is unaffected by cleanup work. A slow `session.commit()` or `await client.aclose()` does not add to the observed response time — though it still consumes server resources. It also means that a commit that fails there cannot change the response any more, so commit in the handler (6.2). Keep teardown fast; if cleanup is expensive, offload to a background task.

---

## 3. Core Principles

**1. Generator contract.** A `yield` dependency must yield exactly once. Both violations surface as a `RuntimeError` from the `contextmanager` wrapper and become a 500: returning without yielding raises `RuntimeError: generator didn't yield`, and yielding a second time raises `RuntimeError: generator didn't stop`. In the second case the handler still ran to completion with the first yielded value; the failure only appears at teardown.

**2. Teardown guarantee.** FastAPI drives the generator inside a try/finally equivalent. Even if the route handler raises an unhandled exception, or an `HTTPException` is raised, the generator's teardown code executes. Use `finally:` not bare post-`yield` code to be explicit.

**3. Exception propagation.** If the route handler raises, FastAPI calls `generator.throw(exc)` rather than `next(generator)`. This means your `except` clause after `yield` can inspect the exception, perform compensating actions (e.g., rollback), and either handle it or let it propagate. Raising inside `except` replaces the original exception; swallowing it suppresses it.

**4. Request-scoped by default.** Every `yield` dependency is instantiated once per request, regardless of how many route handlers or sub-dependencies reference the same callable. The cache key is the dependency function object (identity, not name). Two distinct function objects that do the same thing are cached independently.

**5. LIFO teardown.** Nested `yield` dependencies tear down in the reverse of their setup order. If A depends on B, B is set up first, and A tears down before B. So A can still use B in its own teardown.

**6. Scope separation.** Request-scoped resources (DB session, per-request HTTP client, tenant context) belong in `Depends`. Application-scoped resources (connection pools, global HTTP clients, shared caches) belong in `lifespan`. Mixing them causes expensive re-initialization on every request. Within `Depends` there is a third choice, `scope="function"`, which keeps the resource request-local but closes it before the response is sent instead of after.

---

## 4. Types / Architectures / Strategies

### Dependency Execution Models

| Model | How declared | Teardown | Caching scope | Typical use |
|-------|-------------|----------|--------------|-------------|
| Plain `Depends` | Regular function/async function | None | Per request | Parsed parameters, auth tokens |
| `yield` sync dep | Generator function (`def … yield`) | Yes, after response | Per request | SQLite sessions, file handles |
| `yield` async dep | Async generator function (`async def … yield`) | Yes, after response | Per request | asyncpg connections, aiohttp sessions |
| `yield` dep, `scope="function"` | Same, plus `Depends(fn, scope="function")` | Yes, before response | Per request | Cleanup whose failure must still change the response |
| `lifespan` | `@asynccontextmanager` on FastAPI app | On app shutdown | App lifetime | Connection pools, global clients |
| Class `__call__` yield | Class instance whose `__call__` is an async gen | Yes, after response | Per request (one instance per request) | Configurable dep with injected config |

### Scope Decision Tree

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SG1["Cost to create?"]
        Q1{"Expensive to create?<br/>(over 1ms)"}
        Q1 -->|"Yes"| Q2{"Safe to share<br/>across requests?"}
        Q1 -->|"No"| A1(["yield dep or plain dep<br/>- either works"])
        Q2 -->|"Yes"| A2(["lifespan<br/>(app scope)"])
        Q2 -->|"No"| A3(["yield dep with<br/>its own creation"])
    end

    subgraph SG2["Per-request identity?"]
        Q3{"Has per-request identity?<br/>(e.g. user session)"}
        Q3 -->|"Yes"| A4(["yield dep<br/>(request scope, always)"])
        Q3 -->|"No"| A5(["consider lifespan"])
    end

    subgraph SG3["Needs cleanup?"]
        Q4{"Needs cleanup?<br/>(close / commit / rollback)"}
        Q4 -->|"Yes"| A6(["yield dep"])
        Q4 -->|"No"| A7(["plain dep"])
    end

    class Q1,Q2,Q3,Q4 mathOp
    class A2,A5 base
    class A1,A3,A4,A6 req
    class A7 io
```

Three independent checks decide scope: cost-to-create routes to `lifespan` vs `yield`, per-request identity always forces request scope, and any cleanup requirement rules out a plain dependency.

### Nested Dependency Patterns

**Linear chain** — A depends on B depends on C. Setup order: C, B, A. Teardown order: A, B, C.

**Shared dependency** — Both A and B depend on C. FastAPI calls C once (cached) and tears it down once after both A and B are torn down.

**Diamond dependency** — A depends on B and C; both B and C depend on D. D is instantiated once (cached), torn down last.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SG_LIN["Linear chain"]
        direction LR
        A1["A"] --> B1["B"] --> C1["C"]
    end

    subgraph SG_SHARE["Shared dependency"]
        direction LR
        A2["A"] --> C2(("C<br/>cached once"))
        B2["B"] --> C2
    end

    subgraph SG_DIA["Diamond dependency"]
        direction LR
        A3["A"] --> B3["B"]
        A3 --> C3["C"]
        B3 --> D3(("D<br/>cached once,<br/>torn down last"))
        C3 --> D3
    end

    class A1,B1,C1,A2,B2,A3,B3,C3 req
    class C2,D3 base
```

All three shapes resolve through the same identity-keyed cache: `C` and `D` are each instantiated once no matter how many dependents reference them, and are torn down only after every dependent using them has finished.

---

## 5. Architecture Diagrams

### Single Yield Dependency Lifecycle

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    REQ(["HTTP request<br/>arrives"]) --> RESOLVE["FastAPI resolves<br/>dependency graph"]
    RESOLVE --> SETUP["yield dep: setup<br/>session = Session()"]
    SETUP -->|"yields session"| HANDLER["Route handler runs<br/>result = handler(session)"]
    HANDLER --> RESP(["Response sent to client<br/>(received HERE)"])
    RESP --> TEARDOWN["yield dep: teardown<br/>session.close()"]
    TEARDOWN --> DESTROY(["Request context<br/>destroyed"])

    class REQ,RESP io
    class RESOLVE mathOp
    class SETUP req
    class HANDLER train
    class TEARDOWN frozen
    class DESTROY lossN
```

Setup runs before the handler and teardown runs after the response is already on the wire — client latency is unaffected by cleanup work.

### Nested Yield Dependencies — Execution Order

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    REQ(["Request"]) --> A["get_tenant()<br/>dep A - outer<br/>setup"]
    A --> B["get_db()<br/>dep B - inner<br/>setup"]
    B --> C["get_user()<br/>dep C - innermost<br/>setup"]
    C --> H["Route Handler"]
    H -.->|"teardown begins"| TC["teardown C<br/>innermost, first"]
    TC -.-> TB["teardown B"]
    TB -.-> TA["teardown A<br/>outermost, last"]

    class REQ io
    class A,B,C req
    class H train
    class TC,TB,TA frozen
```

Setup nests outer to inner — A wraps B wraps C — and teardown unwinds LIFO: innermost (C) first, outermost (A) last.

### Exception Flow Through a Yield Dependency

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    RH["Route handler raises<br/>ValueError('bad input')"] --> CATCH["FastAPI catches<br/>the exception"]
    CATCH --> THROW["FastAPI calls<br/>generator.throw(exc)"]
    THROW --> EXC["except Exception:<br/>await session.rollback()"]
    EXC --> RAISE["raise<br/>(propagate, don't swallow)"]
    RAISE --> FIN["finally:<br/>await session.close()"]
    FIN --> DECISION{"Custom exception<br/>handler registered?"}
    DECISION -->|"Yes"| HANDLED(["Handler runs -<br/>custom response"])
    DECISION -->|"No"| DEFAULT500(["500 Internal<br/>Server Error"])

    class RH lossN
    class CATCH,THROW mathOp
    class EXC,RAISE lossN
    class FIN frozen
    class DECISION mathOp
    class HANDLED train
    class DEFAULT500 lossN
```

FastAPI drives the exception into the dependency via `generator.throw()`, guaranteeing rollback and the `finally` close run before the response resolves to either a registered exception handler or the default 500.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Detection and Wrapping

FastAPI inspects each dependency at app startup:

```python
import inspect
from contextlib import asynccontextmanager, contextmanager

def is_gen_callable(call: Any) -> bool:
    # FastAPI's internal check (simplified)
    if inspect.isgeneratorfunction(call):
        return True
    # Handle class-based deps: check __call__
    call = getattr(call, "__call__", None)
    return inspect.isgeneratorfunction(call)

def is_async_gen_callable(call: Any) -> bool:
    if inspect.isasyncgenfunction(call):
        return True
    call = getattr(call, "__call__", None)
    return inspect.isasyncgenfunction(call)
```

When FastAPI identifies a generator callable, it wraps it in the appropriate context manager at resolve time:

```python
# Conceptual equivalent of what FastAPI does internally
if is_async_gen_callable(dependency_func):
    cm = asynccontextmanager(dependency_func)(*args, **kwargs)
    value = await cm.__aenter__()
    # ... handler runs with value ...
    await cm.__aexit__(exc_type, exc_val, exc_tb)
```

### 6.2 Basic Yield Dependency

```python
from collections.abc import AsyncGenerator
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

async_session_factory: async_sessionmaker[AsyncSession] = ...  # configured at startup

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()       # Only commits on clean exit
        except Exception:
            await session.rollback()     # Rolls back on any exception
            raise                        # Re-raise: caller sees the original error
        # session.close() handled by async_session_factory context manager
```

Usage in a route:

```python
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter()

@router.post("/users/")
async def create_user(
    payload: UserCreate,
    session: AsyncSession = Depends(get_db),
) -> UserOut:
    user = User(**payload.model_dump())
    session.add(user)
    await session.commit()  # before the reply, so a failure can still change it; also fills user.id
    return UserOut.model_validate(user)
```

Without that line the only commit is the one in the teardown of `get_db`. It runs after the `200` has left. When the database then refuses the row, for example for an email that exists already, the client keeps its `200` and the user is not there. The commit in `get_db` stays as a net for routes that change data and forget the line. `Depends(get_db, scope="function")` is the other fix: the teardown then runs before the reply, and the same failure becomes a `500`.

<!-- clip client-has-200-before-the-commit-fails -->

### 6.3 BROKEN → FIX: App-Scoped Resource in a Request-Scoped Dependency

```python
# BROKEN: creates a new connection pool on every request — pool creation takes ~500ms
#         at 100 req/s, 50 pools are in the making at once: more than Postgres's 100 connections
import asyncpg
from fastapi import FastAPI, Request

DATABASE_URL = "postgresql://user:pass@host/db"

async def get_db_pool():
    # BROKEN: create_pool() does not return until min_size connections are open —
    #         TCP + TLS + auth handshakes every time (illustrative ~500ms; see note below)
    pool = await asyncpg.create_pool(DATABASE_URL, min_size=5, max_size=20)
    try:
        yield pool
    finally:
        await pool.close()  # Pool destroyed after EACH request — 100 req/s = 100 pools/s

app = FastAPI()

@app.get("/data")
async def read_data(pool: asyncpg.Pool = Depends(get_db_pool)):
    async with pool.acquire() as conn:
        return await conn.fetchval("SELECT count(*) FROM records")
```

```python
# FIX: pool lives in lifespan (app scope); yield dep acquires a single connection from it
import asyncpg
from contextlib import asynccontextmanager
from collections.abc import AsyncGenerator
from fastapi import FastAPI, Request, Depends

DATABASE_URL = "postgresql://user:pass@host/db"

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Created ONCE at startup — ~500ms paid once, not per request
    app.state.pool = await asyncpg.create_pool(
        DATABASE_URL,
        min_size=5,
        max_size=20,
        command_timeout=30,
    )
    yield  # Application runs here
    await app.state.pool.close()  # Closed once on shutdown

app = FastAPI(lifespan=lifespan)

async def get_conn(request: Request) -> AsyncGenerator[asyncpg.Connection, None]:
    # Checkout takes ~0.1ms from an existing pool; no pool creation
    async with request.app.state.pool.acquire() as conn:
        yield conn  # Connection returned to pool after request (teardown is pool.release())

@app.get("/data")
async def read_data(conn: asyncpg.Connection = Depends(get_conn)):
    return await conn.fetchval("SELECT count(*) FROM records")
```

**Why it matters**: At 100 req/s the broken version creates and destroys 100 pools per second. Each pool opens 5–20 TCP connections to Postgres. That is 500–2000 TCP handshakes per second instead of 5–20 persistent connections. The fix reduces Postgres connection load by 99%.

The `~500 ms` used throughout this section is an illustrative round number, not a published
figure — no vendor benchmarks pool construction, because the cost is dominated by network round
trips and TLS. What it stands for is concrete and checkable: `create_pool()` does not return
until `min_size` connections are open, and each one pays a TCP handshake, a TLS handshake and
Postgres authentication. asyncpg connects the first holder on its own and then `gather`s the
remaining `min_size - 1` concurrently (`Pool._initialize` in `asyncpg/pool.py`), so the wall
clock is about two handshakes deep rather than `min_size` of them — which is why the figure
barely moves with `min_size` but moves an order of magnitude with distance to the database.
The arithmetic below is what matters; the conclusion holds for any value large enough to notice.

#### Decoding the scope mistake

Every number in that paragraph comes from one substitution — swapping *per process* for *per
request* in the denominator:

```
request-scoped :  handshakes_per_second = RPS x connections_per_pool
app-scoped     :  handshakes_total      = connections_per_pool      (once, at startup)

setup_concurrency = RPS x setup_seconds        (Little's Law on the setup itself)
```

**Stated plainly.** "Putting an app-lifetime resource behind a request-scoped `yield` multiplies
its startup cost by your traffic." Nothing about the pool changed; only how often the line
runs. Scope is a multiplier, and the multiplier is your request rate.

| Symbol | What it is |
|--------|------------|
| `RPS` | Requests per second — `100` in the comment above |
| `connections_per_pool` | `min_size=5` to `max_size=20` from `asyncpg.create_pool` |
| `setup_seconds` | `~0.5` s — what `create_pool()` costs before it can yield |
| `handshakes_per_second` | New TCP connections to Postgres per second. What the DB feels |
| `setup_concurrency` | Pool creations in flight at once, by Little's Law |

**Walk one example.** The comment's `100 req/s` against `~500 ms` pool creation:

```
  BROKEN (request-scoped)
    pools created per second        = 100
    handshakes/s at min_size=5      = 100 x  5 =   500
    handshakes/s at max_size=20     = 100 x 20 = 2,000
    setup_concurrency               = 100 x 0.5 s = 50 pools being built simultaneously
    added latency per request       = ~500 ms, paid before the handler even starts

  FIXED (app-scoped, lifespan)
    pools created total             = 1
    handshakes total                = 20, once at startup
    added latency per request       = ~0 ms

  Over a 60-second window, at the conservative min_size=5 end:
    broken : 500 handshakes/s x 60 s = 30,000 TCP handshakes
    fixed  :                              20 TCP handshakes
    reduction = 1 - 20 / 30,000 = 99.93%
```

The stated "99%" is the floor, not the estimate — the true figure is `99.93%` at `min_size`, and
higher still at `max_size`. Note also the `~500 ms` is not just throughput cost: it lands on
p99 latency of every single request, because the dependency must finish setup before `yield`
hands control to the handler.

### 6.4 Request-Scoped Caching

```python
call_count = 0

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    global call_count
    call_count += 1
    print(f"get_db called: {call_count}")  # Prints ONCE per request even with 3 deps below
    async with async_session_factory() as session:
        yield session

async def get_user(session: AsyncSession = Depends(get_db)) -> User:
    return await session.get(User, 1)

async def get_tenant(session: AsyncSession = Depends(get_db)) -> Tenant:
    return await session.get(Tenant, 1)

async def get_permissions(session: AsyncSession = Depends(get_db)) -> list[str]:
    result = await session.execute(select(Permission))
    return [p.name for p in result.scalars()]

@router.get("/profile")
async def profile(
    user: User = Depends(get_user),
    tenant: Tenant = Depends(get_tenant),
    permissions: list[str] = Depends(get_permissions),
):
    # get_db() was called exactly ONCE; all three deps share the same session instance
    return {"user": user.name, "tenant": tenant.name, "permissions": permissions}
```

To force separate instances (e.g., two separate transactions):

```python
@router.post("/transfer")
async def transfer(
    debit_session: AsyncSession = Depends(get_db),                       # instance 1
    credit_session: AsyncSession = Depends(get_db, use_cache=False),     # instance 2
):
    # Two independent sessions; can commit independently
    ...
```

### 6.5 Class-Based Yield Dependency

```python
from typing import Any
from fastapi import Depends

class TenantDBSession:
    """Yield dependency that opens a session against the correct tenant shard."""

    def __init__(self, tenant_id: str) -> None:
        # The engine holds the pool, so it lives as long as this object, not one request.
        engine = create_async_engine(shard_router.get_url(tenant_id))
        self.sessions = async_sessionmaker(engine, expire_on_commit=False)

    async def __call__(self) -> AsyncGenerator[AsyncSession, None]:
        async with self.sessions() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

# Usage: instance is callable, FastAPI detects __call__ as async generator
tenant_session = TenantDBSession(tenant_id="acme")

@router.get("/tenant-data")
async def get_tenant_data(session: AsyncSession = Depends(tenant_session)):
    ...
```

For configurable class-based deps injected via `Depends`:

```python
class PaginationParams:
    def __init__(self, max_limit: int = 100) -> None:
        self.max_limit = max_limit

    def __call__(self, page: int = 1, limit: int = 20) -> dict[str, int]:
        # Plain dep (no yield) — no resource to clean up
        limit = min(limit, self.max_limit)
        return {"skip": (page - 1) * limit, "limit": limit}

strict_pagination = PaginationParams(max_limit=50)
loose_pagination = PaginationParams(max_limit=500)

@router.get("/items")
async def list_items(
    pagination: dict[str, int] = Depends(strict_pagination),
):
    ...
```

### 6.6 Exception Handling Patterns

```python
from sqlalchemy.exc import IntegrityError

async def get_db_with_error_translation() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except IntegrityError as exc:
            await session.rollback()
            # Translate DB-specific error to HTTP-meaningful error.
            # A failed commit gets here before the reply only with scope="function":
            #   Depends(get_db_with_error_translation, scope="function")
            raise HTTPException(
                status_code=409,
                detail=f"Constraint violation: {exc.orig}",
            ) from exc
        except Exception:
            await session.rollback()
            raise  # Re-raise unknown exceptions unchanged
```

Inspecting the exception without re-raising (suppression — use carefully):

```python
async def auditing_dep() -> AsyncGenerator[None, None]:
    start = time.monotonic()
    error: Exception | None = None
    try:
        yield
    except Exception as exc:
        error = exc
        raise  # Must re-raise; swallowing hides the real error (Pitfall 4)
    finally:
        elapsed = time.monotonic() - start
        await audit_log.record(elapsed=elapsed, error=str(error) if error else None)
```

### 6.7 Redis Client Yield Dependency

```python
import redis.asyncio as aioredis
from fastapi import Depends, Request

async def get_redis(request: Request) -> AsyncGenerator[aioredis.Redis, None]:
    # Pool is app-scoped (created in lifespan); this dep checks out a connection
    client: aioredis.Redis = request.app.state.redis
    try:
        yield client
        # No close needed — aioredis connection pools manage their own connections
    except aioredis.RedisError as exc:
        # Log but don't suppress; caller decides how to handle
        logger.error("Redis error during request", exc_info=exc)
        raise

# In lifespan:
@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.redis = aioredis.from_url(
        "redis://localhost:6379",
        encoding="utf-8",
        decode_responses=True,
        max_connections=20,
    )
    yield
    await app.state.redis.aclose()
```

### 6.8 HTTP Client Yield Dependency

```python
import httpx

async def get_http_client() -> AsyncGenerator[httpx.AsyncClient, None]:
    # One client per request: each request pays a new TCP and TLS handshake.
    # Fine for a rare call. A route with traffic shares one client, as below.
    async with httpx.AsyncClient(
        timeout=httpx.Timeout(connect=2.0, read=10.0, write=5.0, pool=2.0),
        limits=httpx.Limits(max_connections=10, max_keepalive_connections=5),
    ) as client:
        yield client
        # AsyncClient.__aexit__ calls aclose() automatically
```

For a truly shared HTTP client (connection reuse across requests):

```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.http = httpx.AsyncClient(
        base_url="https://api.example.com",
        timeout=10.0,
    )
    yield
    await app.state.http.aclose()

async def get_http(request: Request) -> httpx.AsyncClient:
    # Plain dep, no yield needed — no cleanup, just pass the shared client
    return request.app.state.http
```

---

## 7. Real-World Examples

### SQLAlchemy Async Session (Standard Pattern)

Every FastAPI + SQLAlchemy project uses a variant of this pattern. The session factory is created once (via `lifespan` or module-level), and `get_db` is a yield dep that wraps one `AsyncSession`:

```python
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

engine = create_async_engine("postgresql+asyncpg://user:pass@host/db", pool_size=20)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
        # The context manager only closes the session. Work without a commit is rolled back,
        # so each handler that writes calls `await session.commit()`.
```

FastAPI's own documentation uses this exact structure. `expire_on_commit=False` prevents lazy-loading errors after `commit()` when attributes are accessed in response serialization.

### Multi-Tenant DB Router

SaaS platforms with per-tenant databases use yield deps to route to the correct shard:

```python
async def get_tenant_session(
    tenant_id: str = Depends(extract_tenant_id),  # plain dep from JWT/header
    pool_registry: PoolRegistry = Depends(get_pool_registry),
) -> AsyncGenerator[AsyncSession, None]:
    pool = await pool_registry.get_or_create(tenant_id)
    async with AsyncSession(pool) as session:
        yield session
```

### Background Task + Yield Dep Interaction

Yield dependencies are scoped to the request, not to background tasks:

```python
@router.post("/send-email")
async def send_email(
    payload: EmailPayload,
    background_tasks: BackgroundTasks,          # no default: must precede defaulted params
    session: AsyncSession = Depends(get_db),
):
    record = EmailRecord(**payload.model_dump())
    session.add(record)
    await session.commit()                      # commit HERE, not in teardown
    # Ordering: response sent -> background task -> yield-dep teardown. The session is
    # therefore still open while the task runs, but relying on that would hold a pooled
    # connection for the whole task and breaks the moment anyone adds scope="function".
    background_tasks.add_task(deliver_email, record.id)  # Pass ID, not session object
    return {"status": "queued"}
```

Note the parameter order: `BackgroundTasks` has no default, so it must be declared before any
parameter that does (including every `Depends(...)`), or Python raises
`SyntaxError: parameter without a default follows parameter with a default` at import.

---

## 8. Tradeoffs

### Yield Dep vs lifespan for Resource Management

| Dimension | yield dep (request scope) | lifespan (app scope) |
|-----------|--------------------------|---------------------|
| Creation cost paid | Every request | Once at startup |
| Isolation | Per-request (independent) | Shared across all requests |
| Cleanup | After each request | On app shutdown |
| Appropriate for | DB sessions, per-request state | Connection pools, global clients |
| Thread/async safety needed | No (single request path) | Yes (concurrent requests share) |
| Testability | `dependency_overrides` | Replace in test fixtures |

### Sync vs Async Yield Dependencies

| Dimension | `def get_db(): yield` | `async def get_db(): yield` |
|-----------|----------------------|----------------------------|
| Blocking I/O in setup/teardown | Runs on a worker thread | Non-blocking |
| CPU-bound setup | Off the loop, but costs a thread | Blocks the loop |
| Use with async libraries | Cannot call `await` | Natural |
| Overhead | ~0.16 ms (two thread hops) | ~0.006 ms |
| Use case | Sync ORMs (psycopg2/SQLite) | asyncpg, redis.asyncio, httpx |

#### Decoding the per-dependency overhead figure

A per-dependency cost only becomes interesting once you multiply it by the two things that
scale — tree size and traffic:

```
resolution_ms_per_request = distinct_dependencies x overhead_ms

cpu_ms_per_second = resolution_ms_per_request x RPS

core_fraction     = cpu_ms_per_second / 1000
```

**Read it like this.** "Each distinct dependency in the tree costs a fixed slice of CPU, so the
tax is the size of your dependency graph times how often you resolve it." *Distinct* is the
load-bearing word — the request cache means a dependency referenced five times is resolved once,
so the multiplier is the node count of the DAG, not the edge count.

The two overhead figures come from timing a FastAPI app over an in-process ASGI transport with
4 and with 20 trivial yield dependencies and taking the slope, so they exclude fixed per-request
cost. They are the shape of the cost, not a portable benchmark — re-measure on your own hardware
before designing around them.

| Symbol | What it is |
|--------|------------|
| `overhead_ms` | `~0.006` for async yield deps, `~0.16` for sync — the row above |
| `distinct_dependencies` | Unique callables resolved this request. Cached repeats are free |
| `resolution_ms_per_request` | DI's slice of one request's latency budget |
| `RPS` | Requests per second on this worker |
| `cpu_ms_per_second` | Milliseconds of CPU per wall-clock second spent purely resolving deps |
| `core_fraction` | `cpu_ms_per_second / 1000` — the share of one core DI consumes |

**Walk one example.** Worker serving `1,000` req/s, async yield deps at `0.006 ms`:

```
  distinct deps   per-request DI cost        CPU per second        share of one core
      1           1 x 0.006 = 0.006 ms       0.006 x 1000 =   6 ms       0.6%
      3           3 x 0.006 = 0.018 ms       0.018 x 1000 =  18 ms       1.8%
      6           6 x 0.006 = 0.036 ms       0.036 x 1000 =  36 ms       3.6%
     10          10 x 0.006 = 0.060 ms       0.060 x 1000 =  60 ms       6.0%

  Same six deps written as SYNC generators (0.16 ms each):
      6 x 0.16 = 0.96 ms  ->  960 ms/s  ->  96% of a core
      27x the async cost, and none of it is your code: each sync generator's
      setup and its teardown are separate hops onto the 40-token anyio
      thread pool, so one dependency costs two dispatches.
```

The direction here is the opposite of the usual intuition: a *sync* `yield` dependency is far
more expensive than an async one, because FastAPI must bounce both halves of the generator
through a worker thread. Six sync deps at 1,000 req/s is most of a core spent on nothing but
thread handoffs. Async yield deps are cheap enough that DI overhead is essentially never the
bottleneck — but that is an argument for writing them `async def`, not for adding them freely.

### use_cache=True vs use_cache=False

| Scenario | use_cache | Result |
|----------|-----------|--------|
| Single DB session per request | `True` (default) | One session, consistent transaction |
| Two independent transactions | `False` | Two separate sessions, separate commits |
| Read-write separation | `False` | Route to primary / replica independently |
| Idempotent lookup (e.g., config) | `True` | Function called once, result reused |

---

## 9. When to Use / When NOT to Use

### Use yield dependencies when:

- A resource requires both setup and teardown (database session, file handle, lock)
- The resource is request-scoped: different requests must get different instances
- You want teardown to run regardless of whether the handler succeeded or failed
- You want exception compensation (rollback on error) co-located with the resource
- You need to inject the resource into multiple route handlers without duplicating cleanup logic

### Do NOT use yield dependencies when:

- The resource is expensive to create and safe to share — use `lifespan` instead
- Teardown is irrelevant — plain `Depends` with a regular function is simpler
- The resource's lifetime needs to span multiple requests (e.g., a stateful WebSocket session manager) — use app state
- You need to run cleanup in a background task after the response — with the default scope the task runs before the teardown and holds the resource for its whole duration; let the task open its own
- You are creating framework-global singletons — module-level variables or `lifespan` are clearer

---

## 10. Common Pitfalls

### Pitfall 1: Background tasks that borrow the request's session

**Symptom**: A background task uses a session that is closed: `InvalidRequestError: Instance ... is not persistent within this Session` from `refresh()`, or `DetachedInstanceError` from a relationship that was not loaded.

**Cause**: Ordering. With the default `scope="request"` the sequence is response sent -> background tasks -> yield-dep teardown, so a task that captures the session *appears* to work: the session is still open. It is still wrong. The task now pins a pooled connection for its entire duration, outside the request's error handling, and the moment anyone adds `Depends(..., scope="function")` — which closes the dependency before the response is sent — the task finds a closed session, and `session.refresh(record)` fails. `session.get()` is worse: the closed session takes a new connection from the pool without an error, and nobody gives it back.

**Fix**: Pass only serializable IDs to background tasks, never live ORM objects or session references. The background task opens its own session via `async with AsyncSessionLocal() as session:`. Then the ordering stops mattering.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    H["Route handler<br/>returns"] -.->|"scope=function:<br/>teardown HERE"| TD
    H --> R(["Response sent<br/>to client"])
    R --> BG["Background task<br/>runs after response"]
    BG -->|"scope=request default:<br/>teardown HERE"| TD["yield dep teardown<br/>session.close()"]
    BG --> DEC{"Task uses the<br/>request's session?"}
    DEC -->|"Yes"| FAIL(["Fails after scope=function:<br/>InvalidRequestError"])
    DEC -->|"No - passes ID only"| OK(["Succeeds<br/>opens its own session"])

    class H train
    class R io
    class TD frozen
    class BG req
    class DEC mathOp
    class FAIL lossN
    class OK train
```

By default teardown trails the background task, so a captured session works by accident while pinning a pooled connection; switch the dependency to `scope="function"` and teardown jumps ahead of the task, turning that accident into an `InvalidRequestError`. Passing the ID makes the task correct under both orderings.

<!-- clip one-word-moves-the-close-before-the-task -->

```python
# BROKEN: background task captures the request's session
@router.post("/process")
async def process(tasks: BackgroundTasks, session: AsyncSession = Depends(get_db)):
    record = await session.get(Record, 1)
    tasks.add_task(do_work, session, record)  # BROKEN: pins the session; closed under scope="function"

# FIX: pass the ID; background task opens its own session
@router.post("/process")
async def process(tasks: BackgroundTasks, session: AsyncSession = Depends(get_db)):
    record = await session.get(Record, 1)
    tasks.add_task(do_work, record.id)  # FIX: ID is just an int; session-independent

async def do_work(record_id: int) -> None:
    async with AsyncSessionLocal() as session:  # Own session, own lifecycle
        record = await session.get(Record, record_id)
        ...
```

### Pitfall 2: Yielding inside a try without finally

**Symptom**: Resource leaks on exceptions; session never closed when handler raises.

**Cause**: Code after `yield` only executes on clean generator advancement. FastAPI *does* throw the exception into the generator, but with no `try`/`finally` around the `yield` the throw propagates straight out of the generator frame, so the cleanup line below `yield` is simply never reached — nothing is swallowed and nothing is garbage-collected silently.

```python
# BROKEN: no finally; session.close() skipped on exception
async def get_db():
    session = AsyncSession(engine)
    yield session
    await session.close()  # BROKEN: never reached if handler raises

# FIX: finally guarantees close regardless
async def get_db():
    session = AsyncSession(engine)
    try:
        yield session
    finally:
        await session.close()  # FIX: always runs
```

FastAPI's `asynccontextmanager`-based wrapping does call `throw()` into the generator, so the `finally` block always fires. Without `finally`, the cleanup line is unreachable on the exception path.

### Pitfall 3: App-scoped resource in request-scoped dependency

See Section 6.3 for the complete BROKEN → FIX example. Creating a connection pool inside `get_db()` creates and destroys a pool on every request. At 100 req/s this is 100 pool creations per second, each paying a fresh round of TCP/TLS/auth handshakes (illustrative ~500ms against a remote database) and opening 5–20 TCP sockets. With 50 pools in the making at once, that is 250 or more connections, and Postgres refuses new ones at its default `max_connections` of 100.

### Pitfall 4: Swallowing exceptions in teardown

**Symptom**: Route handler raises `ValueError`; client receives a 500 with no trace of the real error, and the log shows `FastAPIError: Response not awaited.` instead.

**Cause**: A bare `except:` or `except Exception: pass` after `yield` swallows the exception. The handler never produced a response, and now no exception is propagating either, so FastAPI detects the impossible state and raises `FastAPIError` — you lose the original `ValueError` entirely, which is worse than the 500 you would otherwise have got.

```python
# BROKEN: swallows the exception
async def get_db():
    async with async_session_factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            # BROKEN: missing `raise` — exception is silently swallowed

# FIX: always re-raise after compensation
async def get_db():
    async with async_session_factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise  # FIX: propagate the exception after cleanup
```

### Pitfall 5: Declaring dependency_overrides with wrong type

**Symptom**: Test override does not clean up; resource leak in tests; teardown assertions not triggered.

**Cause**: The original dependency is a generator function but the override is a plain function. FastAPI treats them differently — only generator overrides get teardown.

```python
# BROKEN: override is a plain function; teardown never runs
def override_db():
    return FakeSession()  # BROKEN: no teardown; FakeSession.close() never called

app.dependency_overrides[get_db] = override_db

# FIX: override must also be a generator if teardown matters
def override_db():
    session = FakeSession()
    try:
        yield session  # FIX: generator — teardown runs
    finally:
        session.close()

app.dependency_overrides[get_db] = override_db
```

### Pitfall 6: Blocking call in async yield dependency setup

**Symptom**: Event loop blocked for 50–500ms on every request; P99 latency spikes.

**Cause**: A synchronous blocking call (e.g., `psycopg2.connect()`, `open()`, `time.sleep()`) inside an `async def` generator setup blocks the entire event loop.

**Fix**: Use async equivalents (`asyncpg`, `aiofiles`) or offload to `asyncio.get_event_loop().run_in_executor()` for truly blocking operations. Better: move the blocking creation to `lifespan` and do it once.

---

## 11. Technologies & Tools

| Tool / Library | Role | yield dep integration |
|----------------|------|----------------------|
| SQLAlchemy 2.0 `async_sessionmaker` | Async ORM session factory | Wrap `AsyncSession` in yield dep; `async_sessionmaker` provides context manager |
| asyncpg | PostgreSQL async driver | Pool in lifespan; `pool.acquire()` context in yield dep |
| redis-py 6+ (`redis.asyncio`) | Redis async client | Pool in lifespan; client reference yielded directly; close with `aclose()` |
| httpx `AsyncClient` | Async HTTP client | Shared client in lifespan or short-lived client per request in yield dep |
| `contextlib.asynccontextmanager` | FastAPI's underlying mechanism | FastAPI uses this internally; you can also wrap existing CMs manually |
| pytest + `httpx.AsyncClient` | Test client for async FastAPI | Use `dependency_overrides` to replace yield deps in tests |
| anyio | Async test backend + thread pool | Its bundled pytest plugin enables `@pytest.mark.anyio`; its 40-token limiter is what sync yield deps queue on |

---

## 12. Interview Questions with Answers

**Q: What is a `yield` dependency in FastAPI and how does it differ from a plain `Depends`?**
**Short:** A yield dependency runs teardown code after the response is sent; a plain Depends callable has no teardown phase at all.
A `yield` dependency is a generator function used with `Depends`; code before `yield` runs during setup and code after `yield` runs during teardown after the response is sent. A plain `Depends` callable just returns a value with no teardown phase. Use `yield` whenever the resource requires cleanup — DB sessions, file handles, HTTP clients.

**Q: How does FastAPI guarantee teardown even when the route handler raises an exception?**
**Short:** FastAPI drives teardown via generator.throw() into a finally block, guaranteeing cleanup runs even after a handler exception.
FastAPI wraps the generator in an `asynccontextmanager` equivalent and drives teardown in a `finally` block. If the handler raises, FastAPI calls `generator.throw(exc)` which resumes execution inside the generator's `except`/`finally` block. The teardown code always runs as long as it is inside `finally:`.

**Q: What happens if you raise an exception inside the teardown of a yield dependency?**
**Short:** Raising in teardown reshapes the response only on the error path; on the success path the response is already sent and it just errors.
It depends on whether the response has already gone out. On the error path — teardown reached because the handler raised — raising a new exception (typically an `HTTPException`) replaces the original and shapes the response, which is the documented way to translate a driver error into a 409. On the success path, however, the response was already sent before request-scoped teardown ran, so there is nothing left to change. For an `HTTPException` Starlette raises `RuntimeError: Caught handled exception, but response already started.` and the client keeps the 200 it already received. So commit in the handler, or declare the dependency with `scope="function"`.

**Q: Explain the caching behavior of yield dependencies. When is a dependency called more than once?**
**Short:** FastAPI caches a dependency's result per request keyed by the callable, so multiple references share one instance.
FastAPI caches the result of each dependency callable keyed by the function object within a single request. If three route parameters all declare `Depends(get_db)`, `get_db()` is called once; all three receive the same session. To force a new instance, pass `use_cache=False` to the second `Depends` call.

**Q: What is the teardown order for nested yield dependencies?**
**Short:** The reverse of the setup order: if A depends on B and B on C, setup runs C, B, A and teardown runs A, B, C.
LIFO, the reverse of the setup order. If A depends on B which depends on C, FastAPI sets up C, then B, then A, and tears down A, then B, then C. That order lets each dependency use the ones it depends on in its own teardown. A dependency that several others share is set up once and torn down after all of them.

**Q: Why should connection pools live in `lifespan` rather than in a yield dependency?**
**Short:** A pool created inside a yield dependency rebuilds itself on every request, adding hundreds of milliseconds of setup cost.
Yield dependencies are request-scoped. Placing a pool in a yield dep recreates it on every request — `create_pool()` opens 5–20 TCP connections and does not return until the first `min_size` of them have completed TCP, TLS and authentication (illustrative ~500ms against a remote database; the real figure tracks network distance, not `min_size`). Under load this uses up the connections of the database (`max_connections` is 100 by default) and adds hundreds of milliseconds to request latency. `lifespan` creates the pool once at startup and shares it across all requests.

**Q: How do you test a route that uses a yield dependency?**
**Short:** Override the yield dependency in app.dependency_overrides with a matching generator, then clear the override afterward.
Use `app.dependency_overrides` to replace the original callable with a test generator. The override must also be a generator function if teardown assertions matter. Clean up with `app.dependency_overrides.clear()` in a pytest fixture teardown.

```python
import pytest
from fastapi.testclient import TestClient

@pytest.fixture
def client(app: FastAPI, db_session: AsyncSession):
    def override_get_db():
        yield db_session  # Use the test session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
```

**Q: Can a yield dependency be synchronous? What are the implications?**
**Short:** Yes. FastAPI runs setup and teardown in worker threads, so the loop stays free, but setup takes one of the 40 anyio thread tokens shared with sync routes.
Yes. A sync generator function (`def get_db(): yield session`) works with FastAPI. FastAPI wraps it in `contextmanager` and enters it through `contextmanager_in_threadpool` (`fastapi/concurrency.py`, called from `fastapi/dependencies/utils.py`), so the code before and after `yield` runs in a worker thread, not on the event loop. Blocking I/O there (e.g., opening a psycopg2 connection) does not stall the loop. The cost is the anyio limiter: setup runs through `run_in_threadpool`, which takes one of the 40 default tokens shared with sync routes and other sync dependencies. Teardown runs under its own one-slot `CapacityLimiter`, so a slow commit after `yield` cannot deadlock waiting for a shared token, but it still occupies a thread. Under load the shared pool, not the loop, is what saturates. For async apps with async drivers, prefer async generator functions, which skip the thread hop.

**Q: What is `use_cache=False` and when would you use it?**
**Short:** use_cache=False bypasses the per-request cache so a route can obtain two genuinely independent instances of a dependency.
`use_cache=False` passed to `Depends` tells FastAPI to bypass the per-request cache and call the dependency function again, creating a fresh instance. Use it when a route genuinely needs two independent instances — e.g., a transfer endpoint that requires two separate DB sessions for debit and credit operations so each can commit or roll back independently.

**Q: How does exception propagation differ between a handler raise and a dependency raise?**
**Short:** A handler exception resumes the generator via throw() and runs teardown, while a pre-yield dependency exception skips teardown entirely.
If the route handler raises, FastAPI calls `throw(exc)` on the generator — the exception enters the generator's `except` block and `finally` block. If the dependency itself raises before `yield` (during setup), the exception propagates immediately without yielding — no teardown phase runs because the generator never reached the `yield` point.

**Q: How does FastAPI detect whether a dependency function is a generator?**
**Short:** FastAPI detects generator dependencies once at startup via inspect.isgeneratorfunction, never re-checking per request.
At app startup, FastAPI inspects each dependency using `inspect.isgeneratorfunction()` and `inspect.isasyncgenfunction()`. For class-based dependencies, it checks the `__call__` method. This inspection happens once at import/startup; at request time FastAPI follows a pre-computed execution plan.

**Q: What are the performance characteristics of yield dependencies?**
**Short:** An async yield dependency adds only single-digit microseconds of framework overhead, while a sync one costs roughly 25 times more.
An async yield dependency costs single-digit microseconds of framework overhead — around 0.006 ms per distinct dependency, measured as the slope between 4- and 20-dependency trees. A sync one costs roughly 0.16 ms, about 25x more, because both halves of the generator are dispatched onto the anyio thread pool. Caching makes repeated references to the same dep essentially free (a dict lookup). For async deps the dominant cost is always the I/O inside them (acquiring a pooled DB connection: ~0.1–1 ms), not FastAPI's wrapping.

**Q: Can you use a yield dependency to manage a distributed lock?**
**Short:** A yield dependency can safely manage a distributed lock by acquiring before yield and releasing in finally, so it never outlives the request.
Yes, and it is a clean pattern: acquire before `yield`, release in `finally`, so the lock cannot outlive the request even when the handler raises.

```python
import asyncio

async def acquire_lock(
    key: str,
    redis: aioredis.Redis = Depends(get_redis),
) -> AsyncGenerator[bool, None]:
    lock = redis.lock(key, timeout=30)
    acquired = await lock.acquire(blocking=True, blocking_timeout=5)
    try:
        yield acquired
    finally:
        if acquired:
            await lock.release()
```

Teardown is guaranteed even if the handler raises, which prevents lock leaks.

**Q: Why can't you share a yield dependency instance between requests?**
**Short:** A yield dependency instance is bound to one request's resolution context, so sharing it across requests would corrupt concurrent state.
The instance is bound to the request's dependency resolution context. FastAPI creates a fresh dependency graph per request. Sharing instances across requests would introduce concurrency hazards — two concurrent requests modifying the same SQLAlchemy session would corrupt internal state. App-scoped shared state must be thread/async-safe and belongs in `lifespan` or module-level singletons.

**Q: What happens if a yield dependency yields more than once?**
**Short:** A dependency that yields twice fails the request with a 500 at teardown, not at setup, when FastAPI's wrapper resumes it a second time.
The request fails with a 500 at teardown, not at setup. FastAPI advances the generator once to get the injected value and runs the handler with it; at teardown the `contextmanager` wrapper advances it again expecting `StopIteration`, gets a second value instead, and raises `RuntimeError: generator didn't stop`. The mirror case, returning without ever yielding, raises `RuntimeError: generator didn't yield` before the handler runs. Always `yield` exactly once.

---

## 13. Best Practices

**Always use `finally:` in yield dependencies.** The teardown region after a bare `yield` is only reached on clean advancement. An exception thrown into the generator by FastAPI skips post-`yield` code that is not inside `finally:`. Make cleanup unconditional.

**Put the `yield` inside a context manager when possible.** `async with async_session_factory() as session: yield session` delegates cleanup to the context manager. This is safer than manual `session.close()` in `finally:` because the context manager handles nested exceptions correctly.

**Separate resource creation from resource acquisition.** Create pools in `lifespan`. Acquire connections in yield deps. This two-level pattern gives you fast per-request checkout (~0.1ms) instead of a fresh round of connection handshakes per request (illustrative ~500ms remote).

**Keep teardown fast.** The client has its response, but the request still holds its pooled connection until teardown ends. An awaited 50ms commit or audit write does not block the event loop, and it keeps that connection from other requests for 50ms more. A blocking call there does stop the loop. Use background tasks for expensive post-response work.

**Name yield dep functions descriptively.** `get_db` is conventional and unambiguous. Avoid `dependency` or `session_dep` — the function name appears in error tracebacks and OpenAPI schema names.

**Override must mirror original in tests.** If the production dep is a generator, the test override must also be a generator. If the production dep is a plain function, a plain override suffices. Mismatching causes teardown skips that produce false-passing tests with resource leaks.

**Avoid circular yield dependencies.** There is no cycle detector: FastAPI walks the dependency graph when the route is registered, so a cycle recurses until Python raises `RecursionError` at import time, pointing at FastAPI internals rather than at your cycle. Design dependency graphs as DAGs. If two resources truly need each other, extract a third dependency that creates both.

**Use `contextlib.suppress` judiciously in finally blocks.** Suppressing all exceptions in teardown can hide serious errors. At minimum, log suppressed exceptions. A session rollback failure that is silently swallowed means dirty data; you want to know about it.

**Document scope explicitly.** Add a comment above each yield dep indicating its scope: `# Request-scoped: one session per HTTP request`. This prevents future engineers from accidentally moving request-scoped logic to app scope or vice versa.

---

## 14. Case Study

**Scenario**: A multi-tenant SaaS API gateway with 12 microservices needs a consistent DB session management strategy. The platform serves 800 req/s across 3 FastAPI workers. Each request may touch: one PostgreSQL tenant shard, one Redis cluster, and one downstream HTTP API.

**Requirements**:
- DB session must roll back on any unhandled exception
- Redis connection must always be returned to pool
- HTTP client must use keep-alive connections (shared across requests)
- All three resources must be cleanly closed on shutdown

**Architecture**:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph LIFESPAN["app.state, set in lifespan (app scope)"]
        POOL["pool<br/>asyncpg.Pool<br/>min=5, max=20"]
        REDIS@{ icon: "logos:redis", form: "square", label: "redis<br/>at most 20 connections", pos: "b", h: 44 }
        HTTPC["http_client<br/>httpx.AsyncClient<br/>persistent, keep-alive"]
    end

    subgraph REQSCOPE["yield deps (request scope)"]
        CONN(["get_conn()<br/>asyncpg.Connection"])
        GRED(["get_redis()<br/>aioredis.Redis"])
        GHTTP(["get_http()<br/>httpx.AsyncClient"])
    end

    POOL -->|"acquire, release<br/>after request"| CONN
    REDIS -->|"shared reference<br/>no cleanup"| GRED
    HTTPC -->|"shared reference<br/>plain dep"| GHTTP

    class POOL,HTTPC base
    class CONN req
    class GRED,GHTTP io
```

Shared, expensive resources live once in `lifespan` (app scope); each yield dep is a thin per-request accessor — `get_conn()` truly acquires/releases per request, while `get_redis()`/`get_http()` are plain deps that just hand back the shared reference.

**Implementation**:

```python
from contextlib import asynccontextmanager
from collections.abc import AsyncGenerator
import asyncpg
import httpx
import redis.asyncio as aioredis
from fastapi import Depends, FastAPI, HTTPException, Request
import logging

logger = logging.getLogger(__name__)

DATABASE_URL = "postgresql://svc:secret@pg-primary:5432/saasdb"
REDIS_URL = "redis://redis-cluster:6379"
DOWNSTREAM_BASE = "https://internal-api.example.com"

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up — creating shared resources")
    app.state.pool = await asyncpg.create_pool(
        DATABASE_URL,
        min_size=5,
        max_size=20,
        command_timeout=30,
        server_settings={"application_name": "gateway"},
    )
    app.state.redis = aioredis.from_url(
        REDIS_URL,
        encoding="utf-8",
        decode_responses=True,
        max_connections=20,
    )
    app.state.http_client = httpx.AsyncClient(
        base_url=DOWNSTREAM_BASE,
        timeout=httpx.Timeout(connect=2.0, read=10.0, write=5.0, pool=2.0),
        limits=httpx.Limits(max_connections=50, max_keepalive_connections=20),
    )
    yield
    logger.info("Shutting down — closing shared resources")
    await app.state.pool.close()
    await app.state.redis.aclose()
    await app.state.http_client.aclose()

app = FastAPI(lifespan=lifespan)

async def get_conn(request: Request) -> AsyncGenerator[asyncpg.Connection, None]:
    async with request.app.state.pool.acquire() as conn:
        async with conn.transaction():  # Auto-rollback on exception
            yield conn
        # transaction commits here on clean exit; rolls back on exception

async def get_redis(request: Request) -> aioredis.Redis:
    # Plain dep — no teardown needed; pool manages connection lifecycle
    return request.app.state.redis

async def get_http(request: Request) -> httpx.AsyncClient:
    # Plain dep — shared client; no teardown needed per request
    return request.app.state.http_client

# Route using all three resources
@app.get("/order/{order_id}")
async def get_order(
    order_id: int,
    conn: asyncpg.Connection = Depends(get_conn),
    redis: aioredis.Redis = Depends(get_redis),
    http: httpx.AsyncClient = Depends(get_http),
):
    # 1. Check cache
    cached = await redis.get(f"order:{order_id}")
    if cached:
        return {"source": "cache", "data": cached}

    # 2. Load from DB
    row = await conn.fetchrow("SELECT * FROM orders WHERE id = $1", order_id)
    if not row:
        raise HTTPException(status_code=404, detail="Order not found")

    # 3. Enrich from downstream service
    resp = await http.get(f"/enrichment/{order_id}")
    resp.raise_for_status()
    enriched = resp.json()

    # 4. Cache result
    await redis.setex(f"order:{order_id}", 300, str(dict(row)))

    return {"source": "db", "data": dict(row), "enrichment": enriched}
```

`get_conn` takes a connection before the handler starts. This route would hold it on a cache hit too, and
through the call to the downstream service. A route like this one is better with the pool itself:
`async with request.app.state.pool.acquire() as conn:` around the query of step 2 only.

**Outcome**:
- Pools created once at startup, one in each of the 3 workers: 3 x 5 = 15 persistent connections to Postgres
- Under 800 req/s: at most 3 x 20 = 60 DB connections, average checkout ~0.3ms
- Redis: at most 20 connections in each worker, 60 in all
- HTTP client: 20 keep-alive connections to downstream in each worker; no TCP handshake overhead per request
- Teardown cost per request: ~0.1ms (connection return to pool) vs a full round of connection handshakes (illustrative ~500ms) if the pool were built per request
- On handler exception: asyncpg transaction auto-rolls back; connection returns to pool cleanly
- On shutdown: all three resources close gracefully with zero leaked connections

**Testing**:

```python
import pytest
from httpx import AsyncClient, ASGITransport

@pytest.fixture
def fake_conn():
    """In-memory asyncpg-compatible fake connection."""
    ...  # Use asyncpg mock or testcontainers

@pytest.fixture
async def test_client(fake_conn):
    def override_get_conn():
        yield fake_conn  # Generator: teardown runs

    app.dependency_overrides[get_conn] = override_get_conn
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()

@pytest.mark.anyio
async def test_get_order_not_found(test_client):
    resp = await test_client.get("/order/99999")
    assert resp.status_code == 404
```

This two-level split — expensive shared resources built once in `lifespan`, thin per-request
accessors in `Depends` — is the shape FastAPI's own documentation recommends, and it is what you
will find in open-source FastAPI services that manage real connection pools, such as vLLM's
OpenAI-compatible server, whose lifespan owns the inference engine while its routes take only
per-request handles.
