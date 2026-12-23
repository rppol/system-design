# Async Database with SQLAlchemy 2.0

> See `../dependency_injection_in_fastapi/dependency_injection_in_fastapi.md` for `yield`-based session dependencies and `use_cache=False` scoping.
> See `../pydantic_v2_deep_dive/pydantic_v2_deep_dive.md` for Pydantic model integration with SQLModel.

---

## 1. Concept Overview

SQLAlchemy 2.0 (released January 2023) unified the Core and ORM APIs under a single expression language and introduced first-class async support through `AsyncEngine` and `AsyncSession`. The 1.x `Query` object survives only as a legacy shim on the synchronous `Session`; it is not available on `AsyncSession`, so all async queries use the same `select()` / `insert()` / `update()` / `delete()` constructors that Core has always used.

Core capabilities covered in this module:

- `create_async_engine()` and `async_sessionmaker()` — async engine/session factory setup
- `AsyncSession` — all DML operations are `await`-ed; no implicit I/O
- Driver landscape: `asyncpg` (PostgreSQL), `aiopg`, `aiomysql`, `aiosqlite` — each with its own SQLAlchemy dialect
- Session-per-request pattern in FastAPI via `yield` dependency
- Connection pool sizing: `pool_size`, `max_overflow`, `pool_timeout`, `pool_recycle` with concrete defaults
- N+1 query detection and elimination: `selectinload`, `joinedload`, `subqueryload`
- Transaction scoping with `AsyncSession.begin()` context manager
- `expire_on_commit=False` — mandatory for async sessions
- Alembic async migrations: `run_sync` wrapper in `env.py`
- Lazy loading trap: `MissingGreenlet` error and its fix
- Bulk inserts via `session.execute(insert(Model), [...])`
- SQLModel: Pydantic+SQLAlchemy bridge — when it helps and when it hurts

Python version: 3.13/3.14. SQLAlchemy version: 2.1 (2.1.0 GA 2026-09-24; requires Python 3.11+). FastAPI version: 0.140+.

---

## 2. Intuition

> SQLAlchemy async is like a courier service that only dispatches trucks (database calls) when you explicitly say "go" — it will never silently sneak out to the warehouse in the background.

**Mental model.** In synchronous SQLAlchemy 1.x, the ORM could issue database queries at arbitrary points: accessing an unloaded relationship would transparently trigger a new `SELECT`. In async Python that is impossible — there is no implicit I/O. Every database round-trip must be an `await` expression. SQLAlchemy 2.0 enforces this contract: any code path that would issue implicit I/O raises a `MissingGreenlet` error immediately, forcing you to declare all data needs upfront via eager loading options.

**Why it matters.** FastAPI runs on an async event loop (uvicorn). If database calls block the event loop for even 5 ms per request, at 500 RPS you accumulate 2.5 seconds of stalled processing per second — enough to saturate the loop and cascade into latency spikes. Async database access (asyncpg's own benchmark suite reports it averaging 5x faster than psycopg3) keeps the event loop free for other coroutines while waiting on network I/O.

**Key insight.** The SQLAlchemy 2.0 unified API is the same in sync and async: `select(User).where(User.id == 1)` is identical — only the execution step differs (`session.execute(...)` vs `await session.execute(...)`). This means you can write query logic once in a framework-agnostic function and call it from either context.

---

## 3. Core Principles

**1. No implicit I/O.** Every database operation is an awaitable coroutine. There are no hidden round-trips. Relationship loading must be declared before query execution using `options(selectinload(...))` or `options(joinedload(...))`.

**2. Session-per-request.** An `AsyncSession` is not thread-safe and not coroutine-safe across concurrent tasks. One session is opened at the start of each request and closed when the request completes — whether by normal return or exception. FastAPI `yield` dependencies manage this lifecycle automatically.

**3. `expire_on_commit=False` is required.** By default, SQLAlchemy expires all loaded attributes after `commit()`. In sync code this triggers a lazy reload on next access. In async code that reload would require an `await` that Python cannot insert transparently, so the attribute raises `MissingGreenlet`. Disabling expiry means attributes stay valid post-commit, which is the correct behavior for request-response cycles where the session closes immediately after.

**4. Connection pool belongs to the engine, not the session.** The `AsyncEngine` holds the pool. A session borrows a connection at its first query and gives it back when the transaction ends. Sessions should be short-lived (one request); engines should be long-lived (application lifetime).

**5. Eager loading by default in async.** Assume any relationship you will touch in a handler must be listed in the query's `options(...)`. Lazy loading is not available; `lazy="raise"` can be set on relationships to surface accidental lazy access at test time rather than in production.

---

## 4. Types / Architectures / Strategies

### 4.1 Driver matrix

| Driver | Database | SQLAlchemy dialect | Notes |
|--------|----------|-------------------|-------|
| `asyncpg` | PostgreSQL | `postgresql+asyncpg` | Binary protocol, fastest PG driver; no `psycopg2` compatibility |
| `psycopg` (v3) | PostgreSQL | `postgresql+psycopg` | libpq-based; one dialect serves both sync and async; use when you need libpq features |
| `aiomysql` | MySQL / MariaDB | `mysql+aiomysql` | Pure-Python async MySQL |
| `asyncmy` | MySQL / MariaDB | `mysql+asyncmy` | Modern replacement for aiomysql, better maintained |
| `aiosqlite` | SQLite | `sqlite+aiosqlite` | Dev/test only; single-writer, not for production |

Always name the driver in the URL. In SQLAlchemy 2.1 a bare `postgresql://` URL selects `psycopg`
(v3), not `psycopg2`, and a bare URL never selects `asyncpg`.

### 4.2 Session lifecycle strategies

**Per-request session (recommended for FastAPI).**
A new `AsyncSession` is created at the start of each request via a `yield` dependency. The session is committed or rolled back before the dependency's `finally` block closes it. This provides transaction isolation per request with zero leakage.

**Per-operation session.**
A new session is created and closed around each individual query. Suitable for background jobs that issue isolated queries, not for request handlers (too many pool checkouts per request).

**Scoped session (sync only, not applicable in async).**
SQLAlchemy's `scoped_session` uses thread-locals, which have no equivalent in async. Do not use `scoped_session` with async code.

### 4.3 Eager loading strategies

| Strategy | SQL generated | Best for |
|----------|--------------|---------|
| `selectinload` | `SELECT ... WHERE id IN (...)` | One-to-many, avoids cartesian product |
| `joinedload` | `LEFT OUTER JOIN` | Many-to-one, single row result (parent + one child) |
| `subqueryload` | `SELECT ... WHERE parent_id IN (SELECT id ...)` | Legacy; usually worse than selectinload |
| `raiseload` | No SQL, raises on access | Defensive default to catch accidental lazy access |
| `noload` | No SQL, returns `None`/`[]` | When relationship data is never needed |

### 4.4 Transaction patterns

**Auto-begin (default in 2.0).** `AsyncSession` auto-begins a transaction on the first DML or `execute()`. You call `await session.commit()` to finalize.

**Explicit `begin()` block.** Use `async with session.begin():` to scope a transaction to a block. The transaction commits on exit, rolls back on exception. Preferred for clarity in service-layer code.

**Savepoints.** `async with session.begin_nested():` creates a `SAVEPOINT`. Useful for partial rollback within a larger transaction (e.g., attempt an insert, roll back only that insert if it fails, continue the outer transaction).

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Active : first execute() or DML<br/>auto-begins transaction
    state Active {
        [*] --> Direct
        Direct --> Nested : begin_nested()<br/>opens SAVEPOINT
        Nested --> Direct : nested block exits
    }
    Active --> Committed : await session.commit()
    Active --> RolledBack : await session.rollback()<br/>or exception
    Committed --> [*]
    RolledBack --> [*]
```

There is no explicit "start transaction" call: the first `execute()`/DML auto-begins it, `begin_nested()` opens a `SAVEPOINT` inside that same transaction for partial rollback, and the transaction as a whole always ends in either `Committed` or `RolledBack`.

---

## 5. Architecture Diagrams

### 5.1 Request lifecycle with async session

```mermaid
sequenceDiagram
    participant C as Client
    participant DI as DI Resolver
    participant Dep as get_async_session()
    participant Eng as AsyncEngine + Pool
    participant DB as PostgreSQL (asyncpg)
    participant H as Route Handler

    C->>DI: FastAPI Request
    DI->>Dep: resolve yield dependency
    Dep->>H: hand off AsyncSession, no connection yet
    H->>Dep: await session.execute(select(...))
    Dep->>Eng: borrow connection
    Eng-->>Dep: connection
    Dep->>DB: compiled SQL sent via asyncpg
    DB-->>Dep: rows returned
    Dep-->>H: result rows
    H-->>DI: return value, serialized (Pydantic)
    Note over Dep,Eng: code after yield, scope="function"
    Dep->>DB: COMMIT (or ROLLBACK on error)
    Dep->>Eng: connection returned to pool
    DI-->>C: response sent
```

The `get_async_session()` yield dependency hands an `AsyncSession` to the route handler. The session borrows a connection at the first query. When the handler is done, the dependency commits, or rolls back after an exception, and the connection goes back to the pool. With `scope="function"` all of this happens before the response is sent, so a failed commit becomes an error response (see §6.3).

### 5.2 N+1 query problem: before and after

```mermaid
xychart-beta
    title "N+1 elimination: 101 queries to 2 queries"
    x-axis ["Broken: N+1 loop", "Fixed: selectinload"]
    y-axis "Total queries (100 users)" 0 --> 110
    bar [101, 2]
```

The broken loop issues 1 query for the users plus 100 individual per-user `SELECT`s (101 total); `selectinload` replaces the 100 individual queries with a single batched `SELECT ... WHERE user_id IN (...)` (2 total).

<!-- clip n-plus-one-round-trips -->

**Put simply.** "The cost of N+1 is not the database's work, it is the network round-trips —
you pay one full latency hop per row returned by the first query." That reframing is the
whole reason N+1 is a latency bug rather than a throughput bug, and why it is invisible on a
local database and catastrophic across an availability zone.

| Symbol | What it is |
|--------|------------|
| `1` | The parent query — one round-trip, returns N rows |
| `N` | Child queries, one per parent row, each a separate round-trip |
| `RTT` | Round-trip time per query: network hop plus parse plus execute |
| `1 + N` | Total round-trips in the broken version — grows linearly with the result set |
| `2` | Round-trips with `selectinload`: parent query plus one batched `IN (...)` query |

**Walk one example.** 100 users, at the ~2 ms per round-trip implied by the case study's
"101 queries, ~200 ms" figure:

```
  total latency = round-trips x RTT

  Broken   (1 + N) x RTT = (1 + 100) x 2 ms = 101 x 2 ms = 202 ms
  Fixed          2 x RTT =        2 x 2 ms  =              4 ms

  Case-study measured  : 200 ms  ->  8 ms   (the fixed query returns more rows,
                                             so its two hops cost ~4 ms each)
  Saving               : 192 ms per request, a 25x reduction

  Scale the row count and only the broken side moves:
      N =   10  ->   11 hops =  22 ms   |  fixed still 2 hops
      N =  100  ->  101 hops = 202 ms   |  fixed still 2 hops
      N = 1000  -> 1001 hops = 2,002 ms |  fixed still 2 hops
```

Note the shape of each column: the fixed version is flat in N, the broken version is linear
in N. That is why an endpoint tested with 10 seed rows passes review and then times out in
production — nothing about the code changed, only the row count did.

### 5.3 Connection pool sizing

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PG@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL<br/>max_connections tuned to 200", pos: "b", h: 44 }
    LB("PgBouncer / LB<br/>optional")
    subgraph WS["Each worker: pool_size=5, max_overflow=10"]
        W1(Worker-1)
        W2(Worker-2)
        W3(Worker-3)
        W4(Worker-4)
    end

    W1 --> LB
    W2 --> LB
    W3 --> LB
    W4 --> LB
    LB -->|"4 × 15 = 60<br/>connections in total"| PG

    class LB mathOp
    class W1,W2,W3,W4 req
```

Four Uvicorn workers × (`pool_size=5` + `max_overflow=10`) = 60 connections total, leaving headroom under a server *tuned* to `max_connections=200` for admin sessions, migrations, and monitoring. Note that 200 is a raised value, not the shipped default — PostgreSQL's own default is 100, which is where the arithmetic below goes wrong.

**What the formula is telling you.** "Every worker gets its own private pool, so the number
the database actually sees is the per-worker pool multiplied by the worker count — never the
per-worker number you configured." Pool settings look local; their blast radius is global.

| Symbol | What it is |
|--------|------------|
| `pool_size` | Persistent connections one worker keeps open — SQLAlchemy default 5 |
| `max_overflow` | Extra connections one worker may open under burst, closed when idle — default 10 |
| `num_workers` | Uvicorn/Gunicorn processes; each forks its own engine, hence its own pool |
| `max_connections` | Server-side hard ceiling; exceeding it is a refused connection, not a queue |

**Walk one example.** Hold `pool_size=5, max_overflow=10` fixed and vary only the worker
count — the multiplication is where the classic outage lives:

```
  server-side demand = (pool_size + max_overflow) x num_workers
                     = (5 + 10) x num_workers
                     = 15 x num_workers

    4 workers  ->  15 x  4 =  60 connections   fits under 200, fits under 100
    9 workers  ->  15 x  9 = 135 connections   fits under 200, BREAKS under 100
   14 workers  ->  15 x 14 = 210 connections   BREAKS even under 200
   16 workers  ->  15 x 16 = 240 connections   40 over a 200-connection server

  Nothing in the app config changed between these rows. Only the worker count.
```

Now watch the two formulas collide. The standard Gunicorn heuristic
sizes workers as `(2 x cores) + 1`, so a 4-core VM asks for 9 workers. Against a
stock PostgreSQL — whose real default `max_connections` is **100**, not the 200 assumed by
the diagram above — that is `15 x 9 = 135` connections against a 100-connection server: 35
over, and the 7th worker is where it first breaks (`floor(100 / 15) + 1 = 7`). The failure
is not a slow query; it is `FATAL: sorry, too many clients already` at boot, and it appears
the moment you move from a 2-core dev box to a 4-core production one.

The fix is to size the pool *from* the worker count, not independently of it: with 90 usable
connections (100 minus superuser and monitoring reservations) and 9 workers, the budget is
`90 / 9 = 10` per worker, so `pool_size=5, max_overflow=5` is the largest safe setting. Above
that, put PgBouncer in transaction mode between the app and the server and let it multiplex —
but not before reading Pitfall 6, because asyncpg and transaction-mode pooling do not work
together out of the box.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Engine and session factory setup

```python
# database.py
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    AsyncEngine,
    create_async_engine,
    async_sessionmaker,
)
from sqlalchemy.orm import DeclarativeBase

DATABASE_URL = "postgresql+asyncpg://user:pass@localhost:5432/mydb"

engine: AsyncEngine = create_async_engine(
    DATABASE_URL,
    echo=False,           # set True during development to log all SQL
    pool_size=5,          # base persistent connections (default: 5)
    max_overflow=10,      # additional connections allowed above pool_size (default: 10)
    pool_timeout=30,      # seconds to wait for a connection before TimeoutError (default: 30)
    pool_recycle=1800,    # recycle connections older than 30 min (prevents stale TCP)
    pool_pre_ping=True,   # issue SELECT 1 before checkout to detect dead connections
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,  # REQUIRED: prevent MissingGreenlet after commit
    autoflush=False,         # manual control; flush before query if needed
    autocommit=False,        # always use explicit transactions
)


class Base(DeclarativeBase):
    pass
```

**What it means.** "One worker may hold `pool_size` connections permanently and borrow up to
`max_overflow` more during a burst; request number `pool_size + max_overflow + 1` does not
fail — it queues, and only raises after waiting `pool_timeout` seconds." The queue is the
part that gets missed, because it converts a capacity problem into a latency problem first.

<!-- clip pool-serves-in-waves -->

| Symbol | What it is |
|--------|------------|
| `pool_size=5` | Connections kept open permanently by this worker, reused across requests |
| `max_overflow=10` | Burst connections opened on demand above `pool_size`, then discarded |
| checkout ceiling | `pool_size + max_overflow` = 15 concurrent DB operations per worker |
| `pool_timeout=30` | Seconds a coroutine waits for a free connection before `TimeoutError` |
| `pool_recycle=1800` | Max connection age; older ones are closed and reopened at checkout |

**Walk one example.** A worker with 15 checkout slots and an 8 ms average query, taking a
rising number of simultaneous in-flight requests:

```
  drain rate = 15 slots / 0.008 s = 1,875 queries/s per worker

   in-flight   slots busy   waiting   acquisition wait
      10          10           0        0 ms      pool never saturates
      15          15           0        0 ms      exactly at the ceiling
      20          15           5        8 ms      one query's worth of queueing
      60          15          45       24 ms      (60/15 - 1) x 8 ms = three rounds

  To actually hit pool_timeout=30 s the backlog must exceed
  1,875 q/s x 30 s = 56,250 queued queries on ONE worker.
```

That last line is the practical lesson: a `TimeoutError` from the pool is almost never
"slightly too much traffic". Reaching a 30-second wait requires queries far slower than 8 ms
(a missing index, a lock wait) or connections leaked by a handler that never returned them.
Raising `pool_size` in response usually makes it worse, because it multiplies across workers
into the server-side limit computed in §5.3.

### 6.2 Models

```python
# models.py
from __future__ import annotations
from typing import TYPE_CHECKING
from sqlalchemy import String, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database import Base

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncSession


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)

    # lazy="raise" catches accidental lazy access at test time
    posts: Mapped[list[Post]] = relationship(
        "Post", back_populates="author", lazy="raise"
    )


class Post(Base):
    __tablename__ = "posts"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)

    author: Mapped[User] = relationship("User", back_populates="posts", lazy="raise")
```

### 6.3 FastAPI yield dependency

```python
# dependencies.py
from collections.abc import AsyncGenerator
from sqlalchemy.ext.asyncio import AsyncSession
from database import AsyncSessionLocal


async def get_async_session() -> AsyncGenerator[AsyncSession, None]:
    """
    Yield a database session for the duration of one HTTP request.
    Commits on success, rolls back on any exception, always closes.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        # AsyncSessionLocal context manager calls session.close() on exit
```

Usage in a route:

```python
# routes/users.py
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from dependencies import get_async_session
from models import User, Post

router = APIRouter(prefix="/users", tags=["users"])

# scope="function": the commit runs before the response is sent
SessionDep = Annotated[AsyncSession, Depends(get_async_session, scope="function")]


@router.get("/{user_id}/posts")
async def list_user_posts(
    user_id: int,
    session: SessionDep,
) -> list[dict]:
    result = await session.execute(
        select(User)
        .options(selectinload(User.posts))
        .where(User.id == user_id)
    )
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return [{"id": p.id, "title": p.title} for p in user.posts]
```

`scope="function"` matters because this dependency commits in its exit code. With the default `scope="request"` that code runs after the response is sent, so the client can hold a 200 for a commit that then fails. The alternative is to call `await session.commit()` in the handler. See [yield dependencies and scopes](../dependency_injection_in_fastapi/yield_dependencies_and_scopes.md).

### 6.4 CRUD operations with 2.0 API

```python
# repositories/user_repo.py
from sqlalchemy import select, update, delete
from sqlalchemy.ext.asyncio import AsyncSession
from models import User


async def get_user_by_id(session: AsyncSession, user_id: int) -> User | None:
    result = await session.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()


async def create_user(session: AsyncSession, email: str, name: str) -> User:
    user = User(email=email, name=name)
    session.add(user)
    await session.flush()  # assigns user.id without committing
    return user


async def update_user_name(
    session: AsyncSession, user_id: int, new_name: str
) -> int:
    """Returns number of rows updated."""
    result = await session.execute(
        update(User).where(User.id == user_id).values(name=new_name)
    )
    return result.rowcount


async def delete_user(session: AsyncSession, user_id: int) -> int:
    result = await session.execute(delete(User).where(User.id == user_id))
    return result.rowcount
```

### 6.5 Bulk insert

```python
from sqlalchemy.dialects.postgresql import insert as pg_insert

async def bulk_create_users(
    session: AsyncSession, users: list[dict]
) -> None:
    """
    Insert many rows in a single round-trip.
    `users` is a list of dicts: [{"email": "...", "name": "..."}, ...]
    """
    await session.execute(
        pg_insert(User).on_conflict_do_nothing(index_elements=["email"]),
        users,
    )
    # Equivalent for non-Postgres:
    # from sqlalchemy import insert
    # await session.execute(insert(User), users)
```

Bulk insert sends all rows in one protocol message rather than one per row. Order of magnitude on a local PostgreSQL (illustrative, not a published benchmark — measure on your own hardware): 10,000 rows in a single `execute` land in tens of milliseconds, while a Python loop of individual `session.add()` + `flush()` calls costs a few seconds, because each row pays its own round-trip.

### 6.6 Alembic async migrations

`alembic/env.py` patch for async engine:

```python
# alembic/env.py  (relevant sections only)
import asyncio
from logging.config import fileConfig
from sqlalchemy.ext.asyncio import async_engine_from_config
from sqlalchemy import pool
from alembic import context

config = context.config
fileConfig(config.config_file_name)

# Import all models so Base.metadata is populated
from models import Base  # noqa: F401 (import for side effects)
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(url=url, target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection):
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,  # migrations don't need pooling
    )
    async with connectable.connect() as connection:
        # run_sync bridges async connection to synchronous Alembic migration runner
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
```

---

## 7. Real-World Examples

**FastAPI official tutorial.** The FastAPI documentation uses `async_sessionmaker` + `yield` dependency as the canonical session pattern. Session commits are either in the dependency itself or delegated to service functions.

**Tiangolo's full-stack FastAPI template.** Uses `create_async_engine` with `postgresql+asyncpg`, a global `engine` and `async_sessionmaker` at module level, and a single `get_db` yield dependency injected into every route. `expire_on_commit=False` is explicitly set.

**SQLAlchemy's own async test suite.** Ships an `aiosqlite` provisioning backend (`sqlite+aiosqlite`) so the full async ORM suite runs against an in-memory database with no server, which is why `aiosqlite` is the standard choice for FastAPI test fixtures too.

**Encode's `databases` library.** A thin async wrapper that predates SQLAlchemy's own async support and was the common choice for Starlette apps before 2.0. Most production apps have since moved to SQLAlchemy 2.0 async, which gives the full ORM rather than Core-only query execution.

**Litestar (formerly Starlite).** Provides first-class SQLAlchemy 2.0 integration via `AdvancedAlchemy` plugin, which generates `AsyncSession` dependencies, health checks, and repository base classes automatically.

---

## 8. Tradeoffs

| Concern | Async SQLAlchemy 2.0 | Sync SQLAlchemy 2.0 | SQLModel | Tortoise ORM |
|---------|---------------------|---------------------|----------|-------------|
| **Throughput** | High (non-blocking I/O) | Moderate (blocks event loop) | Same as underlying SA | High |
| **Complexity** | High (eager loading required) | Low (lazy loading works) | Medium | Low |
| **ORM maturity** | Very high (20+ years) | Very high | Medium (built on SA) | Medium |
| **Pydantic integration** | Manual (separate schemas) | Manual | Native (model = schema) | Manual |
| **Alembic support** | Yes (with run_sync wrapper) | Yes (native) | Yes (via SA) | Limited (own migration tool) |
| **Driver ecosystem** | asyncpg, psycopg3, asyncmy | psycopg2, pymysql, cx_Oracle | Inherits SA | asyncpg, asyncmy |
| **Django-style ActiveRecord** | No | No | Partial | Yes |

```mermaid
quadrantChart
    title Throughput vs Complexity across ORM choices
    x-axis Low Complexity --> High Complexity
    y-axis Low Throughput --> High Throughput
    quadrant-1 Powerful but heavy
    quadrant-2 Best of both worlds
    quadrant-3 Simple, limited scale
    quadrant-4 "Avoid: cost without payoff"
    Async SQLAlchemy 2.0: [0.85, 0.85]
    Sync SQLAlchemy 2.0: [0.2, 0.4]
    SQLModel: [0.5, 0.8]
    Tortoise ORM: [0.2, 0.85]
```

Async SQLAlchemy 2.0 buys its high throughput with high complexity (eager loading required everywhere); Tortoise ORM and SQLModel land in the "best of both worlds" quadrant by keeping throughput high at lower complexity than raw async SQLAlchemy; Sync SQLAlchemy trades throughput for simplicity rather than losing on both axes.

**SQLModel tradeoffs in detail.**

Pros: One class serves as both Pydantic schema and SQLAlchemy table — eliminates the duplication of maintaining separate `UserCreate`, `UserRead`, `UserInDB` models. Reduces boilerplate for small to medium projects.

Cons: The Pydantic model and database model are the same object, which breaks down when validation rules and database constraints diverge (e.g., a `password` field that should never be serialized back). SQLModel also lags behind SQLAlchemy releases: declaring a column with SQLAlchemy 2.0's `Mapped[...] = mapped_column(...)` inside a `table=True` model still fails, because Pydantic cannot build a core schema for the `Mapped[...]` annotation, so you have to stay on SQLModel's own `Field()` (still true on 0.0.48, which handles `Mapped[...]` only on relationships). SQLModel 0.0.48 (2026-10-06) is the first release that supports SQLAlchemy 2.1, so pin `sqlmodel>=0.0.48` before moving to 2.1. SQLModel 0.0.45 (2026-09-21) also made a breaking datetime change: a plain `datetime` field now maps to `UTCDateTime` (`DateTime(timezone=True)`), reads return aware UTC values on PostgreSQL, SQLite and MySQL alike, and passing a naive `datetime` as a database parameter raises. Code built on `datetime.utcnow()` breaks on upgrade; produce `datetime.now(tz=timezone.utc)`, or keep naive storage per field with `NaiveDatetime` or `Field(sa_type=DateTime(timezone=False))`. Existing columns are not altered, so PostgreSQL needs a migration to `timestamptz` that states the timezone of stored values. For production systems with complex validation logic, separate Pydantic schemas plus plain SQLAlchemy models is the more maintainable pattern.

---

## 9. When to Use / When NOT to Use

**Use async SQLAlchemy 2.0 when:**

- Your FastAPI/Starlette application is I/O-bound and handles hundreds of concurrent requests
- You are using PostgreSQL and want maximum throughput via `asyncpg`
- You need SQLAlchemy's full ORM feature set: relationships, events, hybrid properties, polymorphism
- You need Alembic for schema migrations (the ecosystem is incomparably mature)
- Your team already knows SQLAlchemy 1.x and can accept the 2.0 migration cost

**Do NOT use async SQLAlchemy 2.0 when:**

- You are writing a synchronous script, CLI, or batch job — synchronous SQLAlchemy is simpler and lazy loading works
- Your schema is document-oriented or schema-less — MongoDB with Motor is a better fit
- You need an ActiveRecord pattern with migrations on a small project — Tortoise ORM or SQLModel may be simpler
- You are blocked on an `asyncpg` bug or need a libpq-specific feature — switch to the `postgresql+psycopg` dialect, which is a first-class SQLAlchemy 2.0 async dialect and a one-line URL change
- Your team is unfamiliar with async Python and the `MissingGreenlet` errors will slow development unacceptably — start with sync and migrate later

---

## 10. Common Pitfalls

### Pitfall 1: Lazy loading in async context (MissingGreenlet)

```python
# BROKEN: accessing lazy relationship in async context
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from models import User, Post


async def get_user_posts(session: AsyncSession, user_id: int) -> list[Post]:
    result = await session.execute(select(User).where(User.id == user_id))
    user = result.scalar_one()
    return user.posts  # MissingGreenlet: lazy load attempted in async context
    # SQLAlchemy tries to issue SELECT * FROM posts WHERE user_id=?
    # but cannot find a greenlet/event-loop to run it in


# FIX: use selectinload for eager loading
from sqlalchemy.orm import selectinload


async def get_user_posts(session: AsyncSession, user_id: int) -> list[Post]:
    result = await session.execute(
        select(User)
        .options(selectinload(User.posts))  # loads posts in a second SELECT ... IN (...)
        .where(User.id == user_id)
    )
    user = result.scalar_one()
    return user.posts  # eager-loaded, safe in async
```

**Root cause.** SQLAlchemy's lazy loader tries to issue a synchronous DB call. In async mode there is no greenlet context to run it in, so it raises `sqlalchemy.exc.MissingGreenlet`. The fix is always to declare the relationship load strategy in the query.

### Pitfall 2: Forgetting `expire_on_commit=False`

```python
# BROKEN: default expire_on_commit=True with async session
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession)

async def create_and_return_user(session: AsyncSession, email: str) -> dict:
    user = User(email=email, name="Alice")
    session.add(user)
    await session.commit()
    # After commit, SQLAlchemy expires all attributes by default, the primary key too.
    # The first read triggers a lazy reload => MissingGreenlet
    return {"id": user.id, "email": user.email}  # MissingGreenlet on user.id


# FIX: set expire_on_commit=False in the session factory
AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,  # attributes remain valid after commit
)

async def create_and_return_user(session: AsyncSession, email: str) -> dict:
    user = User(email=email, name="Alice")
    session.add(user)
    await session.commit()
    return {"id": user.id, "email": user.email}  # safe: no lazy reload attempted
```

<!-- clip commit-blanks-the-loaded-fields -->

### Pitfall 3: Creating `AsyncEngine` inside a request handler

```python
# BROKEN: engine created per-request — no connection pooling benefit
from fastapi import APIRouter
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker

router = APIRouter()

@router.get("/users/{user_id}")
async def get_user(user_id: int):
    engine = create_async_engine("postgresql+asyncpg://...")  # new engine every call
    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with SessionLocal() as session:
        ...


# FIX: engine and session factory are module-level singletons
# (in database.py, created once at startup)
engine = create_async_engine("postgresql+asyncpg://...", pool_size=5, max_overflow=10)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

@router.get("/users/{user_id}")
async def get_user(
    user_id: int,
    session: AsyncSession = Depends(get_async_session, scope="function"),
):
    ...
```

### Pitfall 4: N+1 queries from looping over results

```python
# BROKEN: N+1 — fetches each user's posts in a separate query inside a loop
async def get_all_users_with_post_count(session: AsyncSession) -> list[dict]:
    result = await session.execute(select(User))
    users = result.scalars().all()
    output = []
    for user in users:
        # BROKEN: each iteration sends a new SELECT
        posts_result = await session.execute(
            select(Post).where(Post.author_id == user.id)
        )
        posts = posts_result.scalars().all()
        output.append({"user": user.name, "post_count": len(posts)})
    return output


# FIX: use selectinload to load posts in bulk, then aggregate in Python
from sqlalchemy.orm import selectinload

async def get_all_users_with_post_count(session: AsyncSession) -> list[dict]:
    result = await session.execute(
        select(User).options(selectinload(User.posts))
    )
    users = result.scalars().all()
    return [{"user": u.name, "post_count": len(u.posts)} for u in users]
    # 2 queries total regardless of user count
```

### Pitfall 5: Sharing a session across concurrent tasks

```python
# BROKEN: same session used in two concurrent coroutines
import asyncio

async def broken_concurrent_reads(session: AsyncSession, ids: list[int]):
    tasks = [
        session.execute(select(User).where(User.id == uid))
        for uid in ids
    ]
    results = await asyncio.gather(*tasks)  # session is not concurrency-safe!
    # Raises: sqlalchemy.exc.InvalidRequestError: This session is provisioning a
    # new connection; concurrent operations are not permitted
    # (or an IllegalStateChangeError once the guard trips during close)


# FIX: use separate sessions per concurrent task, or use sequential execution
async def safe_concurrent_reads(ids: list[int]) -> list[User | None]:
    async def fetch_one(uid: int) -> User | None:
        async with AsyncSessionLocal() as session:
            result = await session.execute(select(User).where(User.id == uid))
            return result.scalar_one_or_none()

    return await asyncio.gather(*[fetch_one(uid) for uid in ids])
```

### Pitfall 6: asyncpg behind PgBouncer in transaction mode, unconfigured

Transaction-mode pooling is the standard answer to connection exhaustion, and it is the one
change that breaks asyncpg silently until it breaks loudly. SQLAlchemy's asyncpg dialect uses
`asyncpg.connection.prepare()` for **every** statement and caches the prepared statement
objects per DBAPI connection (default 100). Prepared statements live on a *server* connection.
In transaction mode PgBouncer hands you a different server connection per transaction, so the
statement your driver believes is prepared may not exist there — and asyncpg names its
prepared statements in numeric order in each process, so two worker processes will both ask for
`__asyncpg_stmt_1__` on the same server connection.

<!-- clip prepared-name-lands-on-another-server-connection -->

```python
# BROKEN: the default engine, pointed at PgBouncer in transaction mode
engine = create_async_engine(
    "postgresql+asyncpg://user:pass@pgbouncer:6432/app",
    pool_size=20, max_overflow=10,
)
# Fails intermittently and under load only:
#   asyncpg.exceptions.DuplicatePreparedStatementError:
#       prepared statement "__asyncpg_stmt_1__" already exists
#   asyncpg.exceptions.InvalidSQLStatementNameError:
#       prepared statement "__asyncpg_stmt_3__" does not exist
# Dev has one connection and never reproduces it. Staging with two workers
# is fine. Production trips it the first time two requests overlap on one
# PgBouncer server connection.
```

**Check PgBouncer's own version before writing any Python.** Since 1.21.0 PgBouncer tracks
protocol-level named prepared statements itself in transaction and statement pooling mode,
rewriting each client's statement onto an internal name held per server connection — and since
1.24.0 that is on by default:

```ini
; pgbouncer.ini -- the fix, on a supported PgBouncer
[pgbouncer]
pool_mode = transaction
max_prepared_statements = 200   ; default since 1.24.0; 0 disables tracking
```

On 1.24+ with the default intact, the engine above needs no `connect_args` at all — verify with
`SHOW CONFIG;` on the PgBouncer admin console rather than assuming, because a config inherited
from an older deployment may still carry an explicit `0`.

```python
# FIX for PgBouncer < 1.21, or one pinned to max_prepared_statements = 0:
# disable the driver's prepared statements instead.
from uuid import uuid4

from sqlalchemy import NullPool
from sqlalchemy.ext.asyncio import create_async_engine

engine = create_async_engine(
    "postgresql+asyncpg://user:pass@pgbouncer:6432/app",
    # PgBouncer IS the pool. A second pool in the app defeats it and is
    # what lets useless prepared statements accumulate.
    poolclass=NullPool,
    connect_args={
        # Unique name per prepare, so two clients never collide on one
        # server connection.
        "prepared_statement_name_func": lambda: f"__asyncpg_{uuid4()}__",
        # And stop the driver caching them, so they do not accumulate.
        "statement_cache_size": 0,
    },
)
```

Both `connect_args` entries are needed together on that path: unique names alone leave
statements accumulating on server connections until memory becomes the problem instead, and a
zeroed cache alone still collides on the numeric names asyncpg generates. It costs roughly the
10% the statement cache buys — a fair trade against an intermittent production error, and a
reason to upgrade PgBouncer rather than live on this branch.

The wider lesson: "add PgBouncer in transaction mode" is repeated as a self-contained fix for
connection exhaustion, and with asyncpg the answer depends on a version number in a file owned
by a different team.

---

## 11. Technologies & Tools

| Tool | Role | Key feature | Limitation |
|------|------|------------|-----------|
| **SQLAlchemy 2.0** | ORM + Core | Unified API, full async, Alembic | Higher learning curve vs Django ORM |
| **asyncpg** | PostgreSQL async driver | Binary protocol, fastest throughput | No `psycopg2` API compatibility |
| **aiosqlite** | SQLite async driver | Zero-config for tests | Single writer; not for production |
| **aiomysql / asyncmy** | MySQL/MariaDB async driver | asyncmy is actively maintained | Smaller ecosystem vs asyncpg |
| **Alembic** | Schema migration | Autogenerate, version control | Requires `run_sync` wrapper for async |
| **SQLModel** | Pydantic+SA bridge | One class = schema + table | SA 2.1 needs 0.0.48+; UTC-aware datetimes by default since 0.0.45 (naive parameters raise); no `Mapped[]` columns |
| **greenlet** | Enables sync-in-async | Powers SA's `run_sync` and the whole async layer | Hard dependency; its absence raises at first connect |
| **PgBouncer** | Connection pooling proxy | Transaction-mode pooling reduces PG connections; tracks prepared statements itself since 1.21, on by default since 1.24 | Below 1.21, or with `max_prepared_statements = 0`, asyncpg needs `NullPool` + `prepared_statement_name_func` + `statement_cache_size=0` (Pitfall 6) |

---

## 12. Interview Questions with Answers

**Q1: Why does accessing a lazy relationship in async SQLAlchemy raise `MissingGreenlet` instead of just blocking?**
**Short:** Lazy loading needs a greenlet context to run synchronous I/O, which pure asyncio code never provides.

SQLAlchemy's lazy loader is implemented using greenlets — lightweight coroutines provided by the `greenlet` library — to issue synchronous SQL from within async execution contexts. When there is no active greenlet context (which is the case in native async code that runs on Python's `asyncio` event loop), the lazy loader cannot execute and raises `MissingGreenlet`. The root cause is that implicit I/O requires a synchronous execution context, which does not exist in a pure asyncio coroutine. Fix: always declare relationship loading strategies (`selectinload`, `joinedload`) in the query before execution.

**Q2: What is the difference between `selectinload` and `joinedload`, and when do you choose each?**
**Short:** Use joinedload for to-one relationships and selectinload for to-many relationships, to avoid cartesian-product row inflation.

`selectinload` issues a second `SELECT ... WHERE id IN (...)` query after loading the parent objects. `joinedload` issues a single `LEFT OUTER JOIN` query. Use `joinedload` for many-to-one (or one-to-one) relationships where there is at most one related object per parent row — a join does not multiply rows. Use `selectinload` for one-to-many and many-to-many relationships where a join would produce a cartesian product, inflating result set size and wasting bandwidth. Practical rule: for 100 users with 50 posts each, a join returns 5,000 rows, and each row repeats all columns of its user. `selectinload` returns 100 user rows and 5,000 post rows in two queries, so each user is sent once.

**Q3: Why must `expire_on_commit=False` be set for async sessions?**
**Short:** expire_on_commit=False stops post-commit attribute expiry, since async code cannot implicitly re-fetch a value without an await.

After `session.commit()`, SQLAlchemy by default marks all loaded ORM attributes as "expired". In synchronous code, accessing an expired attribute transparently issues a new `SELECT` to refresh the value. In async code, this implicit reload has no `await` and raises `MissingGreenlet`. With `expire_on_commit=False`, attributes retain their in-memory values post-commit and no implicit reload is attempted. The tradeoff is that if another process modifies the same row after your commit, you will read stale data — acceptable for request-response cycles where the session closes immediately after the commit.

**Q4: How do you configure connection pool size for an async SQLAlchemy engine in a multi-worker FastAPI deployment?**
**Short:** Total connections equal (pool_size + max_overflow) times num_workers, and that product must stay under the database's max_connections.

The formula is: total connections = `(pool_size + max_overflow) × num_workers`. With `pool_size=5`, `max_overflow=10`, and 4 workers, the maximum is 60 connections. PostgreSQL's default `max_connections` is 100; subtract 10 for admin and monitoring, leaving 90 usable connections for the application. For 4 workers: `(pool_size + max_overflow) × 4 ≤ 90` → `pool_size + max_overflow ≤ 22` → `pool_size=5, max_overflow=10` is safe with two workers of headroom. For high-concurrency deployments, add PgBouncer in transaction mode to multiplex more application connections onto fewer server connections.

**Q5: What does `pool_pre_ping=True` do and when should you enable it?**
**Short:** pool_pre_ping issues a lightweight SELECT 1 at checkout to discard stale connections before they raise OperationalError.

`pool_pre_ping=True` causes SQLAlchemy to issue a lightweight `SELECT 1` query each time a connection is checked out from the pool. If the query fails (because the server restarted, the TCP connection was silently dropped, or a firewall timeout closed the connection), the driver discards that connection and checks out a fresh one. It prevents `OperationalError: server closed the connection unexpectedly` errors that occur when stale connections are used. Enable it for any production deployment where the database or network may close idle connections. The cost is one extra round-trip per checkout, typically under 1 ms on a local network.

**Q6: How does `pool_recycle` differ from `pool_pre_ping`?**
**Short:** pool_recycle closes connections older than N seconds, while pool_pre_ping validates connections at checkout regardless of age.

`pool_recycle=N` closes and recreates connections that have been open for more than N seconds, preventing issues with MySQL's `wait_timeout` (default 8 hours) or PostgreSQL idle connection limits. `pool_pre_ping=True` validates connections at checkout time regardless of age. They solve different problems: `pool_recycle` handles maximum connection lifetime; `pool_pre_ping` handles connections that died unexpectedly between uses. Use both together in production: `pool_recycle=1800` (30 minutes) with `pool_pre_ping=True`.

**Q7: How do you perform Alembic migrations with an async engine?**
**Short:** Bridge Alembic's synchronous migration runner through connection.run_sync inside an async database connection.

Alembic's migration runner is synchronous. The bridge is `connection.run_sync(do_run_migrations)`, which executes the migration function synchronously within an async database connection. In `alembic/env.py`, replace `engine_from_config` with `async_engine_from_config`, open an async connection with `async with connectable.connect() as connection`, and call `await connection.run_sync(do_run_migrations)`. Use `asyncio.run(run_migrations_online())` at the bottom of `env.py` to drive the async function from Alembic's synchronous context.

**Q8: What is the difference between `session.flush()` and `session.commit()`?**
**Short:** flush() sends pending SQL within the current transaction so later queries see it, while commit() finalizes it for other connections.

`flush()` sends pending SQL statements (INSERTs, UPDATEs, DELETEs) to the database within the current transaction, making changes visible to subsequent queries in the same session. The transaction is not committed; changes are invisible to other connections. `commit()` finalizes the transaction, making changes visible to all connections. Use `flush()` to obtain a database-assigned primary key (e.g., `user.id`) before committing, or to enforce constraints before a larger operation. In async code, both are awaited: `await session.flush()`, `await session.commit()`.

**Q9: How do you implement an upsert (insert-or-update) with async SQLAlchemy on PostgreSQL?**
**Short:** Use insert().on_conflict_do_update() and reference stmt.excluded to read the values proposed for insertion.

Use the PostgreSQL dialect's `insert().on_conflict_do_update()`, binding the statement to a name first so you can reference its `.excluded` pseudo-table. `excluded` is an attribute of the *statement object*, not of the `insert` function, so the two-step form below is required.

```python
from sqlalchemy.dialects.postgresql import insert

stmt = insert(User).values(email="alice@example.com", name="Alice")
stmt = stmt.on_conflict_do_update(
    index_elements=["email"],
    set_={"name": stmt.excluded.name},
)
await session.execute(stmt)
```

`stmt.excluded` refers to the row that was proposed for insertion. This compiles to `INSERT ... ON CONFLICT (email) DO UPDATE SET name = excluded.name`.

**Q10: How do you detect N+1 queries in a SQLAlchemy application?**
**Short:** Detect N+1 queries by counting SQL statements per request, via echo=True in development or a before_cursor_execute listener in tests.

Set `echo=True` on the engine during development so every SQL statement is logged to stdout. Count how many `SELECT` statements are emitted per request — if a request that loads 50 users emits 51 queries, you have N+1. To assert this in tests rather than eyeball it, attach a counting listener to the engine's `before_cursor_execute` event and assert the count:

```python
from sqlalchemy import event

stmts: list[str] = []

@event.listens_for(engine.sync_engine, "before_cursor_execute")
def _count(conn, cursor, statement, params, context, executemany):
    stmts.append(statement)

# ... exercise the endpoint ...
assert len(stmts) == 2      # parent query + one selectinload batch
```

The same listener, incrementing a Prometheus counter instead of a list, gives continuous per-request query-count monitoring in production.

**Q11: Can you use `AsyncSession` inside a Celery task?**
**Short:** AsyncSession only works in a Celery task via asyncio.run() per call, which is less efficient than sync SQLAlchemy or an async-native queue.

Celery tasks are synchronous functions, and the default prefork pool runs them in worker processes, not in an asyncio event loop. Running async code in a Celery task requires `asyncio.run(my_async_function())` inside the task, which creates a new event loop per task call. This works but is inefficient. Better alternatives: (1) use sync SQLAlchemy in Celery tasks, or (2) migrate background tasks to `ARQ` or `Dramatiq` which have native async support.

**Q12: What is the transaction isolation level for `AsyncSession` by default, and how do you change it?**
**Short:** AsyncSession defaults to the driver's isolation level, READ COMMITTED for PostgreSQL over asyncpg, overridable per connection or engine.

The default isolation level is determined by the database driver and server configuration. For PostgreSQL via asyncpg, the default is `READ COMMITTED`. To change isolation for a specific transaction:

```python
async with engine.connect() as conn:
    await conn.execution_options(isolation_level="REPEATABLE READ")
    # or "SERIALIZABLE", "READ UNCOMMITTED"
    async with AsyncSession(bind=conn) as session:
        ...
```

For the entire engine: `create_async_engine(url, isolation_level="REPEATABLE READ")`.

**Q13: How do you test FastAPI routes that use async SQLAlchemy sessions?**
**Short:** Override the session dependency with a rollback-per-test fixture and drive requests through ASGITransport.

Use `dependency_overrides` to inject a test session that is rolled back after each test. Drive the app with `httpx.AsyncClient` over an `ASGITransport` — the old `AsyncClient(app=...)` shortcut was removed in httpx 0.28 and now raises `TypeError`.

```python
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from app.main import app
from app.models import Base
from app.dependencies import get_async_session

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

@pytest_asyncio.fixture
async def async_session():
    engine = create_async_engine(TEST_DATABASE_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    async with session_factory() as session:
        yield session
        await session.rollback()
    await engine.dispose()

@pytest_asyncio.fixture
async def client(async_session: AsyncSession):
    app.dependency_overrides[get_async_session] = lambda: async_session
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
```

**Q14: What happens when you call `session.execute()` without an active transaction in SQLAlchemy 2.0?**
**Short:** AsyncSession auto-begins a transaction on the first query, but still requires an explicit commit or rollback afterward.

In SQLAlchemy 2.0, `AsyncSession` uses "autobegin" behavior: the first DML or `execute()` call automatically begins a transaction. There is no need to explicitly call `session.begin()` before the first query. However, you must explicitly call `await session.commit()` or `await session.rollback()` when done — there is no autocommit. If you discard the session without committing, the transaction is rolled back when the session is closed.

**Q15: How do you handle database connection errors and retry logic with async SQLAlchemy?**
**Short:** Retry OperationalError with tenacity, and open a new session for each attempt so that no failed transaction is reused.

SQLAlchemy raises `sqlalchemy.exc.OperationalError` (subclass of `DBAPIError`) for connection-level failures. Implement retry at the service layer using `tenacity`:

```python
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from sqlalchemy.exc import OperationalError


@retry(
    retry=retry_if_exception_type(OperationalError),
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=0.1, min=0.1, max=2),
)
async def resilient_query(user_id: int) -> User | None:
    async with AsyncSessionLocal() as session:  # a new session for each attempt
        result = await session.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()
```

Do not retry inside a failed transaction. Here each attempt opens its own session, and leaving the `async with` block rolls the failed one back. The `yield` dependency cannot do this for you: its rollback runs only after the last retry has failed. If the retry must use the request's session, call `await session.rollback()` before each new attempt, and repeat the whole transaction, not only the last query.

**Q16: What is the `lazy="raise"` relationship strategy and when should you use it?**
**Short:** lazy="raise" fails immediately on an un-eager-loaded relationship, forcing explicit query options instead of silent N+1 queries.

`lazy="raise"` configures a relationship so that accessing it without eager loading raises `InvalidRequestError` immediately, with the message `'User.posts' is not available due to lazy='raise'`. This is used as a defensive default in large teams: setting `lazy="raise"` on all relationships forces developers to explicitly list every relationship they need in query options, preventing accidental N+1 queries from being silently introduced. Use it in production code where strict access patterns are required; revert to `lazy="select"` in data exploration or admin tools where flexibility is more important.

**Q17: You put PgBouncer in transaction mode in front of asyncpg and now see `DuplicatePreparedStatementError` under load. Why, and what fixes it?**
**Short:** Prepared statements are server-connection state PgBouncer keeps swapping; on 1.24+ set `max_prepared_statements`, below that disable them in the driver.

SQLAlchemy's asyncpg dialect calls `asyncpg.connection.prepare()` for every statement and
caches the objects per DBAPI connection. Prepared statements are server-connection state, and
in transaction mode PgBouncer gives you a different server connection per transaction — so a
statement the driver believes exists may not be there, and because asyncpg names them in
numeric order in each process, two worker processes both ask for `__asyncpg_stmt_1__` on the same server connection. It
never reproduces on a single-connection dev box; it appears the first time two requests
overlap in production. Fix it on PgBouncer's side first: since 1.21.0 it tracks protocol-level
prepared statements itself and rewrites them onto per-server-connection names, and since 1.24.0
`max_prepared_statements` defaults to 200, so on a current PgBouncer the correct answer is to
confirm that value is not pinned to 0. Only below that do you disable prepared statements
client-side — `poolclass=NullPool` because PgBouncer is already the pool, plus
`prepared_statement_name_func` and `statement_cache_size=0` in `connect_args` — which costs
roughly 10% statement throughput. Naming the version dependency is the answer's real content.

**Q18: Your SQLAlchemy upgrade succeeded but `AsyncSession` now fails to import. What changed?**
**Short:** SQLAlchemy 2.1 moved greenlet into the [asyncio] extra, so a plain `pip install -U sqlalchemy` no longer pulls in async support.

SQLAlchemy's async layer is built on greenlet, and 2.1 (GA 2026-09-24) keeps greenlet entirely
inside the `[asyncio]` extra rather than installing it by default. A plain `pip install -U sqlalchemy`
therefore upgrades the package and silently drops the dependency the async engine needs. Install
`sqlalchemy[asyncio]` instead; the extra is also valid on 2.0, so a pin written before the upgrade
keeps working. Two other 2.1 changes land in the same upgrade: Python 3.11 is the minimum, and
autoflush now runs before every execution, including Core `text()` statements, not only ORM
queries. The same dependency has a second consequence worth knowing: greenlet
enabled free-threaded support in 3.3.0 and expanded it in 3.4.0, so async SQLAlchemy does run on
`3.14t` — but greenlet calls that support "limited testing", with known memory leaks and forking
hazards, so it is not a production data layer yet — see
[`../production_deployment_and_scaling/production_deployment_and_scaling.md`](../production_deployment_and_scaling/production_deployment_and_scaling.md).

---

## 13. Best Practices

1. **Set `expire_on_commit=False` unconditionally in async session factories.** There is no scenario in async FastAPI code where the default expiry behavior is desirable. Make it the default in your `async_sessionmaker` definition.

2. **Set `pool_pre_ping=True` in production.** The cost (~0.5 ms per checkout) is negligible compared to the operational pain of debugging stale-connection errors at 2 AM.

3. **Use `lazy="raise"` on all relationships in production models.** It surfaces accidental lazy loads during development and testing rather than in production under load.

4. **Always use the 2.0-style `select()` API.** `session.query(User)` is the legacy API: it stays on the synchronous `Session`, and `AsyncSession` does not have it. Write `select(User)` from day one.

5. **Keep `AsyncEngine` and `async_sessionmaker` at module level.** Create them once at application startup, not inside request handlers or dependency functions. This is the only way the connection pool provides value.

6. **Separate your repository layer from your route layer.** Routes call repository functions; repository functions accept a session parameter. This makes testing trivial: inject a test session into the repository function without HTTP overhead.

7. **Scope transactions to the service layer, not the repository layer.** Individual repository methods should not commit; the service function that orchestrates multiple repository calls should own the transaction boundary. The FastAPI yield dependency commits only if no exception was raised by the route handler. Declare it with `scope="function"` so that the commit runs before the response.

8. **Use `await session.flush()` to get auto-generated IDs before committing.** If you need to reference a just-inserted row's primary key within the same request (e.g., to insert a related row), flush first to trigger the `RETURNING id` round-trip.

9. **Configure `pool_recycle` for long-running processes.** Set it shorter than the tightest idle timeout on the path — PostgreSQL's `idle_session_timeout`, MySQL's `wait_timeout`, and any firewall or load-balancer idle timeout. `pool_recycle=1800` (30 min) suits a database-only path; behind a cloud load balancer that drops idle connections at 60–350 seconds, drop it below that number instead, or rely on `pool_pre_ping=True` to catch the drop at checkout.

10. **Use `session.execute(insert(Model), list_of_dicts)` for bulk inserts.** For inserting 100+ rows, a single execute call with a list is orders of magnitude faster than looping `session.add()`, because the whole batch costs one round-trip instead of one per row (see §6.5). Measure the crossover on your own hardware rather than trusting a quoted figure.

11. **Run Alembic autogenerate in CI.** After every model change, run `alembic revision --autogenerate -m "..."` and commit the resulting migration file. Add `alembic check` to CI: it fails when autogenerate finds a change in the models that has no migration.

12. **Do not share sessions across concurrent tasks.** `AsyncSession` is not safe for concurrent use. Each task that issues queries concurrently must have its own session.

---

## 14. Case Study

### Scenario: Multi-tenant SaaS API with async SQLAlchemy

A B2B SaaS platform serves 200 enterprise tenants. Each tenant has users who create documents. The API must:
- List a tenant's users with their document counts (N+1 trap)
- Create documents with attachment metadata in a single transaction (multi-table insert)
- Soft-delete users and cascade to documents (transaction with multiple operations)

Scale: 500 RPS peak, PostgreSQL RDS `db.r6g.2xlarge` (8 vCPU, 64 GB), 4 Uvicorn workers.

### Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    CLIENT([Client Request]) --> UVI(["Uvicorn Worker<br/>4 workers"]) --> APP(FastAPI App)
    APP --> AUTH{"Auth check<br/>JWT validation"}
    APP --> SESS("DB session<br/>get_async_session")
    SESS --> ENGINE(AsyncEngine)
    ENGINE -->|"pool_size=5, max_overflow=10<br/>pool_recycle=1800, pool_pre_ping=true"| PG
    PG@{ icon: "logos:aws-rds", form: "square", label: "PostgreSQL RDS", pos: "b", h: 44 }
    AUTH --> ROUTE(Route Handler)
    PG --> ROUTE
    ROUTE --> SVC("Service Layer<br/>document_service.py")
    SVC --> REPO("Repository Layer<br/>user_repo.py + document_repo.py")
    REPO --> ORM(["SQLAlchemy 2.0<br/>async ORM"])

    class CLIENT io
    class UVI,APP req
    class AUTH,SESS mathOp
    class ENGINE base
    class ROUTE,SVC,REPO,ORM train
```

Every request passes through JWT auth and the `get_async_session` dependency — which owns the pooled `AsyncEngine` — before reaching the route handler, service layer, repository layer, and finally the async ORM; this deployment reuses the same pool settings sized in §5.3.

### Models

```python
# models.py
from __future__ import annotations
from datetime import datetime
from sqlalchemy import String, ForeignKey, BigInteger, Boolean, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database import Base


class Tenant(Base):
    __tablename__ = "tenants"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    users: Mapped[list[User]] = relationship("User", back_populates="tenant", lazy="raise")


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    tenant_id: Mapped[int] = mapped_column(ForeignKey("tenants.id"), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    tenant: Mapped[Tenant] = relationship("Tenant", back_populates="users", lazy="raise")
    documents: Mapped[list[Document]] = relationship(
        "Document", back_populates="owner", lazy="raise"
    )


class Document(Base):
    __tablename__ = "documents"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    owner: Mapped[User] = relationship("User", back_populates="documents", lazy="raise")
```

### Service: list users with document counts

```python
# BROKEN: N+1 pattern — one query per user
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from models import User, Document


async def list_users_broken(session: AsyncSession, tenant_id: int) -> list[dict]:
    result = await session.execute(
        select(User).where(User.tenant_id == tenant_id, User.is_active == True)
    )
    users = result.scalars().all()
    output = []
    for user in users:
        # BROKEN: each loop iteration issues a SELECT for documents
        doc_result = await session.execute(
            select(Document).where(Document.owner_id == user.id)
        )
        docs = doc_result.scalars().all()
        output.append({"user_id": user.id, "doc_count": len(docs)})
    return output
    # For 100 users: 101 queries, ~200 ms


# FIX: selectinload + aggregate in Python
from sqlalchemy.orm import selectinload


async def list_users_with_doc_count(
    session: AsyncSession, tenant_id: int
) -> list[dict]:
    result = await session.execute(
        select(User)
        .options(selectinload(User.documents))
        .where(User.tenant_id == tenant_id, User.is_active == True)
    )
    users = result.scalars().all()
    return [
        {"user_id": u.id, "email": u.email, "doc_count": len(u.documents)}
        for u in users
    ]
    # For 100 users: 2 queries, ~8 ms
```

### Service: create document with attachment in one transaction

```python
# services/document_service.py
from sqlalchemy import insert
from sqlalchemy.ext.asyncio import AsyncSession
from models import Document


async def create_document(
    session: AsyncSession,
    owner_id: int,
    title: str,
) -> Document:
    """
    Create a document. The caller (route handler via yield dep) owns the
    commit boundary — this service function only flushes to get the ID.
    """
    doc = Document(owner_id=owner_id, title=title)
    session.add(doc)
    await session.flush()  # assigns doc.id via RETURNING
    return doc
```

### Service: soft-delete user and cascade documents

```python
# services/user_service.py
from datetime import datetime, timezone
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession
from models import User, Document


async def soft_delete_user(
    session: AsyncSession, tenant_id: int, user_id: int
) -> bool:
    """
    Soft-delete a user of this tenant and all their documents in one transaction.
    Returns False when the tenant has no such active user.
    The yield dependency commits on success, rolls back on error.
    """
    now = datetime.now(tz=timezone.utc)

    # Mark user deleted, only inside the caller's tenant
    result = await session.execute(
        update(User)
        .where(User.id == user_id, User.tenant_id == tenant_id, User.is_active)
        .values(is_active=False, deleted_at=now)
    )
    if result.rowcount == 0:
        return False

    # Cascade soft-delete to documents
    await session.execute(
        update(Document)
        .where(Document.owner_id == user_id)
        .values(is_deleted=True)
    )
    # No commit here: the yield dependency commits after the route handler returns
    return True
```

### Route handler

```python
# routes/users.py
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from auth import get_current_user
from dependencies import get_async_session
from models import User
from services import user_service, document_service

router = APIRouter(prefix="/users", tags=["users"])
SessionDep = Annotated[AsyncSession, Depends(get_async_session, scope="function")]
# The tenant comes from the verified token. A tenant ID in the URL could name any tenant.
Caller = Annotated[User, Depends(get_current_user)]


@router.get("")
async def list_tenant_users(caller: Caller, session: SessionDep):
    from services.user_service import list_users_with_doc_count
    return await list_users_with_doc_count(session, caller.tenant_id)


@router.delete("/{user_id}")
async def delete_user(user_id: int, caller: Caller, session: SessionDep):
    if not await user_service.soft_delete_user(session, caller.tenant_id, user_id):
        raise HTTPException(status_code=404, detail="User not found")
    return {"status": "deleted"}
    # the yield dependency commits after this return and before the response is sent
```

### Connection pool sizing for this deployment

- 4 Uvicorn workers × (5 pool_size + 10 max_overflow) = 60 max connections
- RDS for PostgreSQL sets `max_connections` from the instance class: `LEAST({DBInstanceClassMemory/9531392}, 5000)`. A 64 GiB `db.r6g.2xlarge` therefore hits the 5,000 ceiling, so 60 connections is a rounding error — the binding constraint here is per-connection backend memory on the server, not the connection count. (A self-hosted PostgreSQL with the stock `max_connections=100` is the tight case — see §5.3.)
- `pool_timeout=30` s — requests wait up to 30 s for a connection. At 500 RPS with ~8 ms query time, average in-flight connections are 500 × 0.008 = 4 across the deployment, i.e. 4 / 60 ≈ 7% of the total pool (1 of the 15 slots on each worker) — well within capacity

### Discussion Questions

1. Why do the service functions not call `await session.commit()`? What would break if they did and the route handler threw an exception after the service returned?

2. The `list_users_with_doc_count` function loads all documents into memory to count them. For users with 100,000 documents each, this is wasteful. How would you rewrite the query to return document counts from the database without loading document objects? (Hint: `func.count()` + `group_by`.)

3. The soft-delete uses two `UPDATE` statements. Under what isolation level could another transaction read a user as active but their documents as deleted, creating an inconsistency? How would you prevent this?

4. If the `asyncpg` connection pool is exhausted under peak load and `pool_timeout=30` is reached, FastAPI raises a `TimeoutError`. How would you detect this in monitoring, and what are two operational responses to prevent cascading failure?

---
