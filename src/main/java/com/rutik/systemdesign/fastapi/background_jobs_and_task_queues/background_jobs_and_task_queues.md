# Background Jobs and Task Queues

> Cross-references: [`../../python/async_patterns_and_pitfalls/async_patterns_and_pitfalls.md`](../../python/async_patterns_and_pitfalls/async_patterns_and_pitfalls.md),
> [`../message_queues_and_event_driven/message_queues_and_event_driven.md`](../message_queues_and_event_driven/message_queues_and_event_driven.md),
> [`../../../hld/case_studies/`](../../hld/case_studies/case_studies.md)

---

## 1. Concept Overview

Every non-trivial web service has work that should not happen inside a request/response
cycle: sending emails, resizing images, generating reports, calling slow third-party APIs,
aggregating analytics. Doing this work inline adds latency to the user-facing response,
ties up server threads, and — worst of all — makes the operation non-durable: if the
process crashes mid-execution, the work is silently lost.

Background job systems decouple the trigger (HTTP request) from the execution (worker
process) via a durable intermediary (message broker or database queue). The HTTP handler
places a message and returns immediately; a separate worker process consumes and executes
the message. If the worker crashes, the message stays in the queue and is re-delivered.

This module covers:

- `BackgroundTasks` (FastAPI built-in): in-process, no durability, fire-and-forget only
- **ARQ**: async Redis-backed task queue, native `asyncio`, lightweight
- **Celery**: battle-tested, broker-agnostic (Redis/RabbitMQ), prefork workers, Canvas
- **Dramatiq**: middleware-based, simpler than Celery, broker-agnostic
- **TaskIQ**: async-native distributed task manager with typed signatures and `Depends`-style DI
- **Postgres-backed queues** (Procrastinate, PGQueuer, pgmq): the job row commits in the same
  transaction as the business row
- **Durable-execution engines** (Temporal, DBOS, Hatchet): multi-step jobs that resume from the
  last completed step after a crash
- Idempotency keys: deduplication under at-least-once delivery
- Retry semantics: at-least-once vs at-most-once vs exactly-once
- Dead-letter queues (DLQ): poison-message handling and monitoring
- Result backends, scheduling (beat/cron), worker concurrency models

Python version baseline: **3.11** (3.12 compatibility noted where relevant).

---

## 2. Intuition

> A restaurant has a kitchen (workers) and a pass-through window (queue). Waiters (HTTP
> handlers) drop tickets through the window and immediately return to serve the next table.
> The kitchen processes tickets in order, retries if a dish is dropped, and never forgets
> a ticket even if a cook goes home mid-shift — because the ticket is pinned to the board.

**Mental model**: The HTTP handler is a fast front-of-house operation. Background jobs are
the back-of-house kitchen. The queue is the physical ticket board: durable, ordered,
visible. Without the board, a crashed cook causes a lost order with no way to know it
happened. With the board, a new cook picks up the same ticket.

**Why it matters**: Silent task loss is one of the hardest production bugs to debug. A
`BackgroundTasks.add_task()` call that looks correct will silently drop work during a
deploy, OOM kill, or Gunicorn worker restart. Real production systems — Stripe, GitHub,
Shopify — use durable queues for every operation that touches money, email, or external
APIs. At Shopify, background jobs process over 3 million tasks per minute during peak sale
events; all of them flow through a durable queue (Resque/Sidekiq equivalent in Ruby, ARQ
or Celery equivalents in Python).

**Key insight**: Durability and idempotency are separate concerns. A durable queue
guarantees at-least-once delivery (the message survives crashes) but does NOT prevent
double execution on retry. Idempotency — making the task safe to run multiple times with
the same result — is your responsibility, implemented at the task level via an idempotency
key in Redis or the database.

---

## 3. Core Principles

1. **Enqueue fast, execute slow**: The HTTP handler must return in under 50ms. Anything
   slower (email delivery, PDF generation, ML inference) belongs in a background worker.

2. **Durability requires an external broker**: In-process solutions (`BackgroundTasks`,
   `asyncio.create_task`) do not survive process restarts. Use Redis, RabbitMQ, or a
   database-backed queue for any work that must complete.

3. **At-least-once is the default**: Most queue systems guarantee at-least-once delivery,
   meaning tasks can and do execute more than once on retry. Design all tasks to be
   idempotent.

4. **Fail loudly into a DLQ**: A task that exhausts retries must land in a dead-letter
   queue, not silently disappear. Silent drops are impossible to monitor and alert on.

5. **Keep tasks small and single-purpose**: A task that does one thing (send one email)
   is easier to retry, monitor, and test than a task that does five things. Compose
   complex workflows with Celery Canvas chains/chords or ARQ job dependencies.

6. **Separate I/O-bound from CPU-bound workers**: ARQ and Celery `eventlet`/`gevent`
   pools excel at I/O-bound tasks (HTTP calls, DB writes). CPU-bound tasks (image
   processing, ML inference) need Celery prefork (real OS processes) or dedicated workers.

---

## 4. Types / Architectures / Strategies

### 4.1 FastAPI `BackgroundTasks`

Built into Starlette/FastAPI. Runs tasks *after* the response is sent, still in the same
worker process and thread pool. Zero setup. Zero durability.

```python
from fastapi import BackgroundTasks

async def send_email(email: str) -> None:
    ...  # runs after response

@app.post("/register")
async def register(email: str, background_tasks: BackgroundTasks):
    background_tasks.add_task(send_email, email)
    return {"status": "ok"}
```

Execution model: Starlette collects tasks into a list and `await`s them sequentially after
`response.send()` completes, inside the same request's coroutine. If the Uvicorn worker
process is killed (SIGKILL from OOM killer, deploy restart), tasks in the list are lost.

Suitable for: audit logging, non-critical webhooks, cache warm-up where occasional drops
are acceptable.

### 4.2 ARQ (async Redis Queue)

ARQ is a Python 3.8+ async task queue backed by Redis. Workers are single async event
loops running many concurrent coroutines. Ideal for FastAPI because both the web layer and
workers speak native `asyncio`.

Key objects:
- `arq.create_pool(RedisSettings(...))` — returns an `ArqRedis` connection pool
- `pool.enqueue_job("function_name", *args, _defer_by=timedelta(seconds=30))` — enqueue
- `WorkerSettings` class — defines `functions`, `on_startup`, `on_shutdown`, `cron_jobs`
- `ctx["redis"]` — shared state passed to every task function

### 4.3 Celery

The most widely deployed Python task queue. Supports Redis, RabbitMQ, Amazon SQS as
brokers. Workers run as separate OS processes (prefork) or coroutines (eventlet/gevent).

Key APIs:
- `@app.task(bind=True, max_retries=3)` — define a task
- `task.apply_async(args=[...], countdown=60, queue="high")` — enqueue with delay
- `task.retry(exc=exc, countdown=2 ** self.request.retries)` — exponential backoff
- Celery Beat — periodic task scheduler (cron-like)
- Canvas: `chain(a.s(), b.s())`, `group(a.s(), b.s())`, `chord(group, callback)` —
  task composition primitives

### 4.4 Dramatiq

Dramatiq is a simpler alternative to Celery. Its killer feature is the middleware
architecture: retry, time limit, dead-letter, and rate-limit are all separate middleware
classes you stack together. It does not have a result backend by default (use
`dramatiq-result` or Redis manually).

```python
import dramatiq

@dramatiq.actor(max_retries=3, time_limit=30_000)
def send_invoice(order_id: int) -> None:
    ...
```

### 4.5 TaskIQ

TaskIQ is the async-native distributed task manager that sits closest to how a FastAPI
codebase is already written. Its own framing is "consider taskiq as an asyncio celery
implementation — almost the same patterns, but more modern and flexible", and it is explicit
that it is **not** a drop-in replacement for Celery: different ecosystem, different feature
set, and it targets asynchronous projects specifically. It runs both sync and async task
functions, and it is strongly typed, which is the practical difference from ARQ — task
arguments are checked rather than serialized into an untyped payload.

```python
from taskiq_redis import ListQueueBroker, RedisAsyncResultBackend

broker = ListQueueBroker("redis://localhost:6379").with_result_backend(
    RedisAsyncResultBackend("redis://localhost:6379")
)


@broker.task(retry_on_error=True, max_retries=3)
async def send_invoice(order_id: int) -> str:
    # A real async function, awaited on the worker's event loop -- the same
    # httpx / SQLAlchemy client code the request path uses, with no shim.
    async with httpx.AsyncClient() as client:
        await client.post(BILLING_URL, json={"order_id": order_id})
    return "sent"
```

The broker is driven from `lifespan` like any other resource, and enqueueing is
`await send_invoice.kiq(order_id)`, which returns a task handle you can `await` for a result
if you want one. Its dependency-injection system deliberately mirrors `Depends`, so a task
declares what it needs the way a route does — the reason it reads as native in a FastAPI
codebase where ARQ's `ctx` dict does not.

Pick it over ARQ when you want typing and DI and a result backend; over Celery when the
codebase is async throughout and you do not need Canvas workflows or Celery's much larger
operational ecosystem.

### 4.6 Postgres-Backed Queues: Procrastinate, PGQueuer, pgmq

A Redis or RabbitMQ broker is a second store next to the database, so "save the order, then
enqueue the email" is a dual write: a crash between the two loses the job, and a rollback after
the enqueue sends an email for an order that does not exist. The Outbox pattern (Q11) fixes
that with an outbox table and a relay. A Postgres-backed queue removes the relay: the job is a
row in the same database, so the insert can join the business transaction.

<!-- clip outbox-one-transaction -->

| Library | Version | Shape | Worker wake-up |
|---|---|---|---|
| Procrastinate | 3.10.0 | Python task library, jobs in Postgres tables, async and sync tasks, Django integration | `LISTEN/NOTIFY`, plus polling |
| PGQueuer | 1.6.0 | Python job queue on asyncpg or psycopg, Prometheus metrics, live dashboard | `LISTEN/NOTIFY`, polling fallback |
| pgmq | Python client 1.1.4 | Postgres extension with an SQS-style SQL API: `pgmq.send`, `pgmq.read(queue, vt, qty)`, `pgmq.archive`; sync, asyncpg and SQLAlchemy clients | Polling with visibility timeout `vt`, optional `LISTEN/NOTIFY` |

All three claim jobs with `SELECT ... FOR UPDATE SKIP LOCKED`, so many workers can pull from
one table without taking the same row. Transactional enqueue holds only when the enqueue runs
on the **same connection, inside the same transaction** as the business write. With pgmq that
is plain SQL on the request's `AsyncSession`:

```python
@router.post("/orders", status_code=201)
async def create_order(body: OrderIn, db: AsyncSession = Depends(get_db)) -> OrderOut:
    async with db.begin():
        order = Order(**body.model_dump())
        db.add(order)
        await db.flush()                                   # assigns order.id
        await db.execute(
            text("SELECT pgmq.send('emails', CAST(:msg AS jsonb))"),
            {"msg": json.dumps({"order_id": order.id})},
        )
    # one COMMIT: both rows exist, or neither does
    return OrderOut.model_validate(order)
```

A library that enqueues through its own connection pool (a separate connection) is back to a
dual write, even though both writes land in Postgres. The costs are on the database: every job
is an insert plus an update or delete, which produces dead tuples that autovacuum must clear,
and a burst of jobs competes with request traffic for the same primary's WAL, I/O and
connections. A queue table with a growing backlog of dead rows also makes each `SKIP LOCKED`
scan slower. Put the queue on its own Postgres (losing transactional enqueue) or move to a
broker once job volume is a visible share of the primary's write load.

### 4.7 Durable-Execution Engines: Temporal, DBOS, Hatchet

A task queue retries one function. A checkout that charges a card, reserves stock and sends a
receipt is three side effects; with Celery chains, a worker crash after the charge leaves the
retry logic to decide whether the charge already happened. A durable-execution engine records
each completed step's result, and after a crash it re-runs the workflow function while
returning the recorded results for steps that already finished, so the charge runs once. The
engine-level mechanics (event history, determinism, versioning) are in
[Durable Execution and Workflows](../../backend/durable_execution_and_workflows/durable_execution_and_workflows.md);
the FastAPI part is how a route starts a workflow and makes the start idempotent.

| Engine | Python package | Where state lives | What it adds to the stack |
|---|---|---|---|
| Temporal | `temporalio` 1.34.0 | Temporal Service event history | A separate cluster (or Temporal Cloud); history capped at 51,200 events or 50 MB per execution, warning at 10,240 events or 10 MB; 2 MB per payload |
| DBOS | `dbos` 3.3.0 | Rows in your own Postgres | A library imported into the FastAPI process; no new service |
| Hatchet | `hatchet-sdk` 1.42.1 | Hatchet's server, backed by Postgres | A separate service (self-hosted or Hatchet Cloud) |

DBOS wired into FastAPI, with the order id as the workflow id so a retried `POST` does not start
a second checkout (tested on `dbos` 3.3.0: two identical `POST`s ran `charge_card` once):

```python
DBOS(config={"name": "shop", "system_database_url": settings.database_url})

@DBOS.step()
async def charge_card(order_id: str) -> str: ...

@DBOS.step()
async def send_receipt(order_id: str, charge_id: str) -> None: ...

@DBOS.workflow()
async def checkout(order_id: str) -> str:
    charge_id = await charge_card(order_id)      # recorded; not re-run after a crash
    await send_receipt(order_id, charge_id)
    return charge_id

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    DBOS.launch()                                # also resumes workflows a crash interrupted
    yield
    DBOS.destroy()

@app.post("/orders/{order_id}/checkout", status_code=202)
async def start_checkout(order_id: str) -> dict:
    with SetWorkflowID(f"checkout-{order_id}"):
        handle = await DBOS.start_workflow_async(checkout, order_id)
    return {"workflow_id": handle.get_workflow_id()}
```

With Temporal the route shape is the same: a `Client` created in `lifespan`, then
`await client.start_workflow(Checkout.run, order_id, id=f"checkout-{order_id}", task_queue="checkout")`,
where a second start with the same running id raises `WorkflowAlreadyStartedError`. Workers run
as separate processes in both cases, or, for DBOS, inside the API process itself.

### 4.8 Decision Matrix

| Concern | BackgroundTasks | ARQ | TaskIQ | Celery | Dramatiq |
|---|---|---|---|---|---|
| Durability | None (in-process) | Redis | Redis/RabbitMQ/NATS/Kafka | Redis/RabbitMQ/SQS | Redis/RabbitMQ |
| Async-native workers | Yes (same loop) | Yes | Yes | No (eventlet shim) | Yes (`AsyncIO` middleware) |
| Result backend | No | Redis | Pluggable | Redis/DB/RPC | Plugin |
| Periodic scheduling | No | Built-in cron | `taskiq` scheduler | Celery Beat | APScheduler |
| Task Canvas (chain/chord) | No | No | Pipelines | Yes | group/pipeline |
| Dependency injection | `Depends` | `ctx` dict | `Depends`-style DI | No | Middleware |
| Typed task signatures | Yes | No | Yes | No | No |
| Worker concurrency | Coroutine | Coroutine | Coroutine | Prefork/eventlet | Thread/fork |
| Monitoring UI | No | arq-dashboard (3rd party) | 3rd party | Flower | Dramatiq-dashboard |
| Setup complexity | None | Low | Low | High | Medium |
| Best for | Fire-and-forget | Async I/O tasks | Async I/O with typing + DI | Enterprise/complex | Simpler Celery |

---

## 5. Architecture Diagrams

### 5.1 BackgroundTasks (no broker)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["HTTP Request"]) --> B("FastAPI Handler")
    B -->|"response sent<br/>fast"| C(["Client"])
    B -.->|"in-process<br/>after response"| D("Task List<br/>in memory")
    D --> E{"Worker process<br/>killed?"}
    E -->|"SIGKILL / OOM<br/>/ deploy"| F("Tasks Lost<br/>no recovery")

    class A,C io
    class B mathOp
    class D req
    class E,F lossN
```

The task list lives only in the handler's own process memory, so a worker crash between enqueue and execution drops the work with no trace. That is why `BackgroundTasks` is unsuitable for anything durable.

<!-- clip response-leaves-then-the-tasks-die -->

### 5.2 ARQ Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["POST /orders/<br/>save_order()"]) -->|"enqueue_job()"| B("arq:queue<br/>sorted set of job IDs")
    B -->|"poll<br/>ZRANGEBYSCORE"| C("ARQ Worker<br/>asyncio loop")
    C -->|"runs task"| D{"Outcome?"}
    D -.->|"raise Retry"| B
    D -->|"success"| E("Result<br/>kept 1 h")
    D -->|"max_tries<br/>exceeded"| F("Failed result<br/>kept 1 h")

    class A io
    class B base
    class C mathOp
    class D mathOp
    class E train
    class F lossN
```

FastAPI enqueues the job payload into Redis and returns immediately. The ARQ worker polls the sorted set `arq:queue` for due job IDs. A task that raises `Retry` stays in the queue with a later run time. After `max_tries`, ARQ stores a failed result in `arq:result:{job_id}`, by default for one hour.

### 5.3 Celery Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Producer<br/>task.apply_async()"]) --> B{"Broker<br/>Redis / RabbitMQ"}

    subgraph QS["Priority Queues"]
        direction LR
        Q1("Queue: high")
        Q2("Queue: default")
        Q3("Queue: low")
    end

    B --> Q1
    B --> Q2
    B --> Q3

    subgraph WS["Celery Workers (prefork)"]
        direction LR
        W1("Worker 1")
        W2("Worker 2")
        W3("Worker 3")
    end

    Q1 --> W1
    Q2 --> W2
    Q3 --> W3

    W1 --> M(("done"))
    W2 --> M
    W3 --> M
    M --> C{"Task<br/>succeeded?"}
    C -.->|"no: retry<br/>w/ backoff"| B
    C -->|"retries<br/>exhausted"| D("Dead-letter Queue<br/>Redis key")
    C -->|"yes"| E("Result Backend<br/>Redis / Postgres")

    class A io
    class B mathOp
    class Q1,Q2,Q3 req
    class W1,W2,W3 train
    class M mathOp
    class C mathOp
    class D lossN
    class E base
```

Requests fan out across three priority queues to dedicated prefork worker pools; a failed task retries with backoff back through the broker, and only exhausted retries reach the dead-letter queue, while successes land in the result backend.

### 5.4 Idempotency Key Pattern

```mermaid
sequenceDiagram
    participant C as Client
    participant F as FastAPI
    participant R as Redis
    participant W as Worker

    C->>F: POST /orders/ (X-Idempotency-Key: abc123)
    F->>R: SET NX EX 86400 idem:abc123
    R-->>F: OK (set)
    F->>R: enqueue job
    F-->>C: 202 Accepted
    R->>W: dequeue

    Note over C,F: Client retries with the same idempotency key
    C->>F: POST /orders/ (X-Idempotency-Key: abc123, retry)
    F->>R: SET NX EX 86400 idem:abc123
    R-->>F: nil (exists)
    F-->>C: 202 Accepted (deduplicated)
    Note over F,R: No duplicate job enqueued
```

The atomic `SET NX EX` check makes the second request with the same `X-Idempotency-Key` a no-op — Redis returns `nil` instead of `OK`, so FastAPI skips the second enqueue and no duplicate job ever reaches a worker.

---

## 6. How It Works — Detailed Mechanics

### 6.1 ARQ Internals

ARQ serializes each job (pickle by default) into the Redis key `arq:job:{job_id}`. The job ID
goes into the sorted set `arq:queue`, and its score is the run time. The worker reads due IDs
with `ZRANGEBYSCORE` every `poll_delay` (0.5 s by default). To claim a job, it sets the key
`arq:in-progress:{job_id}`, which expires 10 s after the longest job timeout. The ID stays in
`arq:queue` until the job finishes. If a worker crashes, the claim key expires and another
worker runs the job again, so tasks must be idempotent.

```python
# arq worker definition
import asyncio
from arq import cron
from arq.connections import RedisSettings
from redis.asyncio import Redis as ArqRedis


async def send_confirmation_email(ctx: dict, order_id: int) -> str:
    redis: ArqRedis = ctx["redis"]
    # idempotency guard
    key = f"email_sent:{order_id}"
    if await redis.exists(key):
        return f"already sent for order {order_id}"
    # ... send email via SMTP/SES ...
    await redis.set(key, "1", ex=86_400)
    return f"sent for order {order_id}"


async def nightly_report(ctx: dict) -> None:
    # Scheduled via cron
    ...


async def startup(ctx: dict) -> None:
    ctx["http"] = ...  # shared httpx.AsyncClient


async def shutdown(ctx: dict) -> None:
    await ctx["http"].aclose()


class WorkerSettings:
    functions = [send_confirmation_email]
    cron_jobs = [cron(nightly_report, hour=2, minute=0)]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings(host="redis", port=6379)
    max_jobs = 50          # max concurrent coroutines per worker
    job_timeout = 300      # seconds before a job is considered hung
    keep_result = 3_600    # seconds to keep result in Redis
```

Enqueuing from FastAPI:

```python
from arq.connections import ArqRedis, create_pool, RedisSettings
from fastapi import FastAPI, Depends

app = FastAPI()
redis_pool: ArqRedis | None = None


@app.on_event("startup")
async def startup() -> None:
    global redis_pool
    redis_pool = await create_pool(RedisSettings(host="redis", port=6379))


@app.on_event("shutdown")
async def shutdown() -> None:
    if redis_pool:
        await redis_pool.close()


async def get_redis() -> ArqRedis:
    assert redis_pool is not None
    return redis_pool


@app.post("/orders/", status_code=202)
async def create_order(
    order: OrderCreate,
    redis: ArqRedis = Depends(get_redis),
) -> dict:
    db_order = await save_order(order)
    await redis.enqueue_job("send_confirmation_email", db_order.id)
    return {"order_id": db_order.id, "status": "queued"}
```

### 6.2 Celery Task with Exponential Backoff

```python
from celery import Celery
from celery.exceptions import MaxRetriesExceededError
import httpx
import random

celery_app = Celery(
    "tasks",
    broker="redis://redis:6379/0",
    backend="redis://redis:6379/1",
)
celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    task_track_started=True,
    task_acks_late=True,              # ack only after successful execution
    worker_prefetch_multiplier=1,     # fairness: fetch one task at a time
    task_reject_on_worker_lost=True,  # re-queue on SIGKILL
)


@celery_app.task(
    bind=True,
    max_retries=5,
    default_retry_delay=60,
    queue="notifications",
)
def send_invoice_email(self, order_id: int, recipient: str) -> None:
    try:
        with httpx.Client(timeout=10) as client:
            response = client.post(
                "https://api.sendgrid.com/v3/mail/send",
                headers={"Authorization": f"Bearer {SENDGRID_KEY}"},
                json={"to": recipient, "subject": f"Invoice #{order_id}", ...},
            )
            response.raise_for_status()   # without it a 429 or 503 counts as sent
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (429, 503):
            # exponential backoff with jitter: 2^n * 60s +/- 30s
            delay = (2 ** self.request.retries) * 60 + random.uniform(-30, 30)
            raise self.retry(exc=exc, countdown=int(delay))
        raise  # non-retryable status: the task fails (DLQ handler in 6.4)
    except httpx.RequestError as exc:
        raise self.retry(exc=exc, countdown=int((2 ** self.request.retries) * 30))
```

**Stated plainly.** "Each failed attempt waits twice as long as the one before it, so a task
configured for five retries is still being retried half an hour after it first failed — not half
a minute."

That gap between intuition and arithmetic is what makes retry budgets a production hazard: a
worker slot stays reserved for the whole chain, and the caller's SLA clock never stops.

| Symbol | What it is |
|--------|------------|
| `self.request.retries` | Attempts already made. `0` on the first retry, `4` on the fifth |
| `2 ** self.request.retries` | The doubling factor: 1, 2, 4, 8, 16 |
| base delay (`60` or `30`) | Seconds before the *first* retry; the entire schedule scales with it |
| `random.uniform(-30, 30)` | Jitter, +/- 30 s. Decorrelates a batch of tasks that all failed at once |
| `max_retries=5` | The attempt cap. Exhausting it ends the chain, and the task fails. Section 6.4 sends failed tasks to a DLQ |

**Walk one example.** Push the `2 ** n * 60` schedule out to the configured `max_retries=5`:

```
   retry n     2^n     delay = 2^n x 60 s     cumulative wall time
   -------    -----    -------------------    --------------------
      0         1              60 s                   60 s   =  1.0 min
      1         2             120 s                  180 s   =  3.0 min
      2         4             240 s                  420 s   =  7.0 min
      3         8             480 s                  900 s   = 15.0 min
      4        16             960 s                 1860 s   = 31.0 min

   The last retry alone waits 960 s -- longer than the first four combined (900 s).
   The httpx.RequestError branch uses base 30 s instead of 60 s, halving every row:
     30 + 60 + 120 + 240 + 480 = 930 s = 15.5 min total.
```

Halving the base halves the total, and adding one more retry roughly doubles it (`n=5` alone
would add 1920 s, taking the total to 63 minutes). Pick `max_retries` by asking how long the task
is allowed to remain unfinished, not by picking a number that "feels safe".

**Why the jitter term exists.** Without `random.uniform(-30, 30)`, every task that failed during
the same downstream outage retries at exactly `t+60`, `t+180`, `t+420` — 5,000 tasks arriving in
the same millisecond, five times in a row. The downstream that just came back up is knocked over
again by its own recovery traffic. Jitter smears each wave across a 60-second window, so the
recovering service sees a ramp instead of a wall.

<!-- clip retry-storm-with-jitter -->

### 6.3 Idempotency Key with Redis `SET NX EX`

```python
import hashlib
from collections.abc import AsyncIterator
from redis.asyncio import Redis
from fastapi import Depends, Header, HTTPException


async def check_idempotency(
    idempotency_key: str | None = Header(None, alias="X-Idempotency-Key"),
    redis: Redis = Depends(get_redis),
) -> AsyncIterator[str | None]:
    if idempotency_key is None:
        yield None
        return
    # normalize: hash to fixed length to prevent Redis key injection
    safe_key = "idem:" + hashlib.sha256(idempotency_key.encode()).hexdigest()
    # SET NX EX — atomic: set only if not exists, expire in 24h
    acquired = await redis.set(safe_key, "1", nx=True, ex=86_400)
    if not acquired:
        raise HTTPException(status_code=202, detail="duplicate request deduplicated")
    try:
        yield idempotency_key
    except Exception:
        await redis.delete(safe_key)   # the enqueue failed: let the client try again
        raise
```

Use it as `Depends(check_idempotency, scope="function")`, so that the code after `yield` sees only errors
of the handler, and not one of a background task that fails after the response.

The key is set before the enqueue, so a failed enqueue must take it away again. Otherwise each retry
of the client gets "deduplicated" for 24 hours, and no job exists. A process that dies between the two
steps still leaves the key behind. The outbox (Q11) closes that gap.

### 6.4 Dead-Letter Queue Monitoring with Celery

```python
# celeryconfig.py
task_routes = {
    "tasks.send_invoice_email": {"queue": "notifications"},
    "tasks.generate_report": {"queue": "reports"},
}
```

```python
# Celery has no built-in DLQ. on_failure runs once, after the last retry has failed.
from celery import Celery, Task


class DeadLetterTask(Task):
    def on_failure(self, exc, task_id, args, kwargs, einfo):
        self.app.send_task(
            "tasks.dead_letter",
            args=[self.name, task_id, args, kwargs, repr(exc)],
            queue="dlq",                      # no worker listens on this queue
        )


@celery_app.task(base=DeadLetterTask, bind=True, max_retries=5)
def send_invoice_email(self, order_id: int, recipient: str) -> None: ...


def dlq_depth(app: Celery) -> int:
    """Number of failed tasks that wait for a person."""
    with app.connection_or_acquire() as conn:
        try:
            return conn.default_channel.queue_declare("dlq", passive=True).message_count
        except conn.channel_errors:   # 404: on Redis the queue exists only while it holds a task
            return 0
```

`on_failure` needs a worker that is alive. A task that kills its worker process each time is requeued by
`task_reject_on_worker_lost` and never reaches this queue, so alert on restarts of the workers too.

On RabbitMQ a dead-letter exchange can do the same in the broker: set `x-dead-letter-exchange` on the
queue and raise `celery.exceptions.Reject(exc, requeue=False)`, which needs `task_acks_late=True`.

### 6.5 Celery Canvas — Chain and Chord

```python
from celery import chain, group, chord

# Chain: A -> B -> C (sequential, result of A passed to B)
workflow = chain(
    fetch_data.s(order_id=42),
    transform_data.s(),
    upload_to_s3.s(),
)
result = workflow.apply_async()

# Chord: group of parallel tasks -> single callback
report_chord = chord(
    group(
        generate_section.s("revenue"),
        generate_section.s("churn"),
        generate_section.s("acquisition"),
    ),
    assemble_report.s(),  # callback receives list of results
)
report_chord.delay()
```

### 6.6 Retry Semantics Comparison

| Semantic | Guarantee | Implementation | Risk |
|---|---|---|---|
| At-most-once | Task runs 0 or 1 times | Ack before processing | Silent loss on crash |
| At-least-once | Task runs 1+ times | Ack after processing | Duplicate execution |
| Exactly-once | Task runs exactly once | Idempotency key + at-least-once | Complexity cost |

True exactly-once is impossible without distributed transactions. Production systems
implement idempotent at-least-once as the practical equivalent.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph AE["Ack-Early (Celery default)"]
        direction LR
        A1("Broker<br/>delivers") --> A2("Ack sent<br/>message removed")
        A2 --> A3("Task executes")
        A3 --> A4{"Worker<br/>SIGKILL?"}
        A4 -->|"yes"| A5("Task lost<br/>forever")
        A4 -->|"no"| A6("Task<br/>completes")
    end

    subgraph AL["Ack-Late (task_acks_late=True, task_reject_on_worker_lost=True)"]
        direction LR
        B1("Broker<br/>delivers") --> B2("Task executes<br/>not yet acked")
        B2 --> B3{"Worker<br/>SIGKILL?"}
        B3 -->|"yes"| B4("Message<br/>requeued")
        B3 -->|"no"| B5("Task completes<br/>then acked")
    end

    class A1,B1 req
    class A2 frozen
    class A3,B2 mathOp
    class A4,B3 mathOp
    class A5 lossN
    class A6,B4,B5 train
```

Ack-early removes the message from the broker before the handler runs, so a mid-task `SIGKILL` loses it forever; ack-late defers the ack until the handler succeeds, so the same crash just requeues the message. For a killed prefork child this also needs `task_reject_on_worker_lost=True`: without it Celery acks the message of the lost task (Pitfall 3, Q3).

---

## 7. Real-World Examples

**Stripe**: Uses Sidekiq (Ruby) with Redis for payment retry logic. Equivalent Python
pattern is Celery with `task_acks_late=True` and exponential backoff. Stripe's idempotency
key system (documented in their API) is the canonical reference for the `SET NX EX` pattern.

**GitHub Actions**: Workflow job dispatch is a queue-based system. Each job is a message
in a durable queue. Runner pickup is at-least-once; jobs have idempotency at the
`run_id` level to prevent duplicate action invocations on re-runs.

**Shopify**: Processes over 3 million background jobs per minute during Black Friday using
Resque/Sidekiq. In Python terms: dedicated queues per priority level (`critical`, `high`,
`default`, `low`), separate worker pools per queue, dead-letter queue alerting via PagerDuty.

**Robinhood**: Uses Celery + RabbitMQ for trade confirmation emails and push notifications.
Trade events have a dedicated `trades` queue with higher worker count and lower prefetch
multiplier (1) to ensure fair processing. Notification workers use `eventlet` pool because
all work is I/O-bound (APNS/FCM HTTP calls).

**Discord**: Uses a Redis-backed async queue for notification fan-out. A single message
sent to a 500,000-member server spawns 500,000 individual notification jobs. ARQ-style
async workers handle ~50 concurrent HTTP calls per worker coroutine, running 20 worker
instances for 1,000 concurrent outbound calls total.

---

## 8. Tradeoffs

### 8.1 BackgroundTasks vs Durable Queue

| Dimension | BackgroundTasks | Durable Queue (ARQ/Celery) |
|---|---|---|
| Durability | None — lost on process restart | Persisted in broker |
| Setup | Zero | Redis/RabbitMQ + worker process |
| Latency to execute | ~0ms (same process) | ~1-5ms (Redis roundtrip) |
| Observability | None | Job IDs, result store, Flower |
| Retry | Manual (no built-in) | Built-in with backoff |
| Best for | Audit log, non-critical warmup | Emails, payments, heavy processing |

### 8.2 ARQ vs TaskIQ vs Celery

| Dimension | ARQ | TaskIQ | Celery |
|---|---|---|---|
| Worker model | Single async loop | Single async loop | Prefork / eventlet / gevent |
| Async-native | Yes | Yes | No (requires shim) |
| Task Canvas | No | Pipelines via `taskiq-pipelines` | chain, group, chord |
| Scheduling | Built-in cron | `taskiq-scheduler` | Celery Beat (separate process) |
| Broker support | Redis only | Redis, RabbitMQ, Kafka, NATS | Redis, RabbitMQ, SQS, more |
| Result backend | Redis | Redis, in-memory, custom | Redis, DB, RPC, cache |
| Monitoring | arq dashboard (minimal) | TaskIQ Admin (early) | Flower (mature) |
| Lines of config | ~20 | ~25 | ~100+ |
| Production maturity | Growing | Younger than ARQ | Extremely mature |

The ARQ and TaskIQ columns differ in one dimension that matters at design time: **broker
portability**. Both run the task coroutine on the worker's own event loop, so the execution model
is identical and moving between them is close to a decorator rename. TaskIQ buys the option to
leave Redis later without rewriting the task layer; ARQ buys a smaller dependency and a longer
track record. Celery is a different decision entirely — take it for the Canvas primitives or an
existing Flower/Beat deployment, not for throughput.

### 8.3 Result Backend Tradeoffs

| Backend | Durability | Speed | Storage cost | Best for |
|---|---|---|---|---|
| Redis | Low (TTL expires) | ~0.5ms | Low | Short-lived results, polling |
| PostgreSQL | High | ~5ms | Medium | Audit trail, long-lived results |
| RPC (RabbitMQ) | Medium | ~1ms | Low | Synchronous `.get()` callers |
| None (ignore result) | N/A | Zero overhead | Zero | Fire-and-forget tasks |

### 8.4 Broker Queue vs Postgres Queue vs Durable Execution

| Dimension | Redis/RabbitMQ queue (ARQ, Celery, TaskIQ) | Postgres queue (Procrastinate, PGQueuer, pgmq) | Durable execution (Temporal, DBOS, Hatchet) |
|---|---|---|---|
| Enqueue atomic with business write | No; needs an outbox | Yes, on the same connection and transaction | DBOS: start is a Postgres write; Temporal/Hatchet: no, start after commit or via an outbox |
| Unit of retry | One task | One job | One step inside a workflow |
| New infrastructure | Broker | None | Temporal/Hatchet: a service; DBOS: none |
| Throughput ceiling | Broker (Redis ~100k msg/s) | Primary's write and vacuum capacity, shared with requests | Engine and its store |
| Fits | High-volume independent tasks | Low-to-moderate volume where consistency with the DB matters | Multi-step flows with side effects, long waits, human approval |

### 8.5 Backpressure Arithmetic: What "No Durability" Costs Under Load

The row above says `BackgroundTasks` has no durability. The reason it *also* cannot carry
CPU-heavy tasks at the Section 14 order rate is a queueing identity, not an opinion:

```
  depth(t) = (lambda - mu) x t
```

**In plain terms.** "Work piles up at exactly the rate by which arrivals outrun completions, and
that pile only ever moves in one direction until the two rates cross."

There is no third option. A backlog does not stabilise on its own — if `lambda > mu`, the only
things that end the growth are a rate change or a process death.

| Symbol | What it is |
|--------|------------|
| `lambda` | Arrival rate — tasks enqueued per second by incoming traffic |
| `mu` | Service rate — tasks *completed* per second by whatever executes them |
| `lambda - mu` | The deficit. Positive means growing backlog; negative means draining |
| `t` | Seconds spent in that state. Depth is linear in it — no curve, no plateau |
| `depth(t)` | Tasks waiting. Multiply by bytes-per-task to get memory, by `1/mu` to get lag |

**Walk one example.** Take the Section 14 order rate, and let each task hold the CPU for 200 ms, for
example to render a PDF invoice. One process does one such task at a time. A task that only awaits a
200 ms email call does not build this backlog: such tasks wait side by side on the event loop, and
41.7 x 0.2 = 8.3 are in flight.

```
  arrivals
    50,000 orders/hour / 3600                  =  13.9 orders/s
    x 3 tasks per order                        =  41.7 jobs/s   <- lambda

  service (BackgroundTasks: 200 ms of CPU per task, on the web worker's own core)
    one Uvicorn worker: 1 / 0.2 s              =   5.0 jobs/s
    x 4 Uvicorn workers                        =  20.0 jobs/s   <- mu

  deficit  = 41.7 - 20.0                       =  21.7 jobs/s
  memory   = 21.7 jobs/s x ~50 KB per pending  =   1.06 MiB/s
  time to burn 1 GiB of headroom
           = 1 GiB / 1.06 MiB/s                =    968 s  =  16 minutes to OOM
```

Sixteen minutes into peak, the OOM killer sends `SIGKILL` and every one of the ~21,000 pending
tasks vanishes at once — Pitfall 1, arrived at by arithmetic rather than anecdote.

The web workers are also busy all the time, so every request waits too. Now the same tasks go to a
durable queue, where `mu` is set by the worker fleet:

```
  mu = 12 Celery prefork processes / 0.2 s per job  = 60 jobs/s

  lambda - mu = 41.7 - 60 = -18.3 jobs/s   ->   negative: depth drains to 0 and stays there

  A 30-minute stop of all workers parks 41.7 x 1800 = 75,000 jobs in the broker,
  and the 12 processes drain that backlog in 75,000 / 18.3 = 4,098 s = 68 minutes.
```

The durable queue does not merely survive the crash — it changes the sign of `lambda - mu`,
because `mu` is now a number you can scale independently of the web tier.

---

## 9. When to Use / When NOT to Use

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A{"Must the result<br/>return synchronously?"} -->|"yes"| B("await directly<br/>no queue")
    A -->|"no"| C{"Is an occasional<br/>drop acceptable?"}
    C -->|"yes, task under 10ms<br/>and non-critical"| D("BackgroundTasks<br/>fire-and-forget")
    C -->|"no, must survive<br/>crash and retry"| E{"Is the work<br/>CPU-bound?"}
    E -->|"yes"| F("Celery prefork<br/>or ProcessPoolExecutor")
    E -->|"no, I/O-bound"| G("Durable queue<br/>ARQ or Celery")

    class A,C,E mathOp
    class B io
    class D req
    class F,G train
```

Three questions in sequence — synchronous need, acceptable drop risk, and CPU-vs-I/O-bound — route straight to the right tool from the detailed bullet lists below.

### Use background jobs when:

- Work takes more than ~100ms (email send, PDF generation, image resize, ML inference)
- Work calls external APIs that may be slow or flaky
- Work must be retried on failure (payment confirmation, webhook delivery)
- Work volume exceeds the capacity of a single web worker (fan-out notification, batch export)
- You need scheduling (nightly report, hourly data sync)

### Use `BackgroundTasks` (not a full queue) when:

- The task is truly fire-and-forget AND occasional drops are explicitly acceptable
- Setup overhead of Redis + worker process is not justified (local dev, scripts)
- The task is extremely fast (< 10ms) and non-critical (increment a counter, emit a metric)

### Do NOT use background jobs when:

- The result must be returned synchronously to the client — use `await` directly
- The task is CPU-bound and you are using ARQ (async loops block on CPU work; use
  Celery prefork or ProcessPoolExecutor instead)
- You need sub-millisecond trigger latency — queue overhead adds 1-5ms minimum
- The operation must be transactional with the HTTP request (use DB transactions,
  not a queue; the Outbox pattern or a Postgres-backed queue bridges both concerns)

### Use a Postgres-backed queue or a durable-execution engine when:

- The job must exist if and only if the business row committed, and job volume is small next
  to the primary's write load: Procrastinate, PGQueuer, or pgmq on the same database
- One job is several side effects in sequence (charge, reserve, notify) that must not repeat
  after a crash: DBOS if you want no new service, Temporal or Hatchet if you already run one or
  need its UI, visibility and multi-language workers

---

## 10. Common Pitfalls

### Pitfall 1: Using BackgroundTasks for durable work (most common production mistake)

```python
# BROKEN: task is lost if the Uvicorn worker is killed during a deploy or OOM event.
# The response has already been sent — the task runs after the response,
# still inside the worker process. SIGKILL from the OOM killer drops it silently.
@app.post("/orders/")
async def create_order(order: OrderCreate, background_tasks: BackgroundTasks):
    db_order = await save_order(order)
    background_tasks.add_task(send_confirmation_email, db_order.id)  # LOST on crash
    return db_order
```

```python
# FIX: enqueue to a durable queue. Job persists in Redis even if the web process dies.
# ARQ worker in a separate process picks it up independently.
@app.post("/orders/", status_code=202)
async def create_order(
    order: OrderCreate,
    redis: ArqRedis = Depends(get_redis),
) -> dict:
    db_order = await save_order(order)
    await redis.enqueue_job("send_confirmation_email", db_order.id)  # Persisted in Redis
    return {"order_id": db_order.id, "status": "queued"}


# ARQ worker (separate process, started with: python -m arq tasks.WorkerSettings)
async def send_confirmation_email(ctx: dict, order_id: int) -> None:
    ...  # runs in worker, survives web process restarts
```

### Pitfall 2: Non-idempotent task causes duplicate charges on retry

```python
# BROKEN: Celery retries on network timeout. If the payment API processed the first
# request but the response was lost, the retry creates a duplicate charge.
@celery_app.task(bind=True, max_retries=3)
def charge_customer(self, order_id: int, amount_cents: int) -> None:
    stripe.PaymentIntent.create(amount=amount_cents, currency="usd")  # DUPLICATE CHARGE
```

```python
# FIX: pass idempotency_key to the payment API. Stripe (and most payment processors)
# guarantee that the same idempotency_key returns the same result without re-charging.
@celery_app.task(bind=True, max_retries=3)
def charge_customer(self, order_id: int, amount_cents: int) -> None:
    stripe.PaymentIntent.create(
        amount=amount_cents,
        currency="usd",
        idempotency_key=f"order-{order_id}",  # stable key derived from order ID
    )
```

### Pitfall 3: Celery worker silently drops tasks on SIGKILL without `task_acks_late`

By default Celery acknowledges (removes from broker) the task message *before* executing
the task handler. If the worker is SIGKILL'd mid-execution, the message is already gone.

```python
# BROKEN: default ack_early=True — message acked before task runs
@celery_app.task
def process_payment(order_id: int) -> None:
    ...  # if killed here, message already acked, task silently lost
```

```python
# FIX: configure ack_late globally or per-task
celery_app.conf.task_acks_late = True
celery_app.conf.task_reject_on_worker_lost = True  # re-queue on SIGKILL

@celery_app.task(bind=True, acks_late=True)
def process_payment(self, order_id: int) -> None:
    ...  # message acked only after this returns without exception
```

### Pitfall 4: Blocking CPU work in ARQ async workers

```python
# BROKEN: PIL image processing is CPU-bound. It blocks the asyncio event loop,
# preventing all other concurrent jobs in the worker from running.
async def generate_thumbnail(ctx: dict, image_path: str) -> None:
    from PIL import Image  # CPU-bound
    img = Image.open(image_path)
    img.thumbnail((200, 200))   # blocks event loop for 50-200ms
    img.save(image_path + "_thumb.jpg")
```

```python
# FIX: offload to a process pool so the event loop is not blocked
import asyncio
from concurrent.futures import ProcessPoolExecutor
from PIL import Image


def _resize_sync(image_path: str) -> None:
    img = Image.open(image_path)
    img.thumbnail((200, 200))
    img.save(image_path + "_thumb.jpg")


async def generate_thumbnail(ctx: dict, image_path: str) -> None:
    loop = asyncio.get_running_loop()
    with ProcessPoolExecutor(max_workers=2) as pool:
        await loop.run_in_executor(pool, _resize_sync, image_path)
    # for truly CPU-bound work use ProcessPoolExecutor, not ThreadPoolExecutor,
    # to bypass the GIL
```

### Pitfall 5: Missing DLQ monitoring causes silent job graveyard

ARQ has no built-in DLQ. It keeps a failed result for one hour by default, then the failure is
gone. On the last try, push the job to your own Redis list, for example `arq:dlq`. In Celery,
route the task to a dedicated DLQ queue.
Without alerting, a DLQ accumulates thousands of failed jobs over weeks. The first signal
is a customer complaint, not a dashboard alert.

Set up DLQ size alerting: `LLEN arq:dlq > 0` → PagerDuty page, not just a
Slack notification.

---

## 11. Technologies & Tools

| Tool | Broker | Worker Model | Async-native | Canvas | Scheduling | Monitoring |
|---|---|---|---|---|---|---|
| `BackgroundTasks` | None (in-process) | Same coroutine | Yes | No | No | None |
| ARQ | Redis only | asyncio event loop | Yes | No | cron built-in | arq-dashboard |
| TaskIQ | Redis/RabbitMQ/NATS/Kafka | asyncio event loop | Yes | Pipelines | taskiq scheduler | 3rd party |
| Celery | Redis/RabbitMQ/SQS | prefork/eventlet/gevent | No (shim) | chain/group/chord | Celery Beat | Flower |
| Dramatiq | Redis/RabbitMQ | Thread/prefork | Yes (`async def` actors via `AsyncIO` middleware, 1.15.0+) | pipeline/group | APScheduler | dramatiq-dashboard |
| RQ (Redis Queue) | Redis only | Sync prefork | No | No | rq-scheduler | rq-dashboard |
| Huey | Redis/SQLite/file | Sync/async | Partial | pipeline | Built-in | None |
| Procrastinate (3.10) | Postgres | asyncio worker | Yes | No | Periodic tasks | CLI, Django admin integration |
| PGQueuer (1.6) | Postgres | asyncio worker | Yes | No | Cron-style schedules | Prometheus metrics, live dashboard |
| pgmq (Python client 1.1.4) | Postgres extension | Your own consumer loop | Yes (async client) | No | `delay` on send | SQL (`pgmq.metrics`) |
| Temporal (`temporalio` 1.34) | Temporal Service | Worker processes | Yes | Workflows as code | Schedules | Temporal Web UI |
| DBOS (`dbos` 3.3) | Your Postgres | In-process | Yes | Workflows as code | Scheduled workflows | DBOS Conductor (optional) |
| Hatchet (`hatchet-sdk` 1.42) | Hatchet server on Postgres | Worker processes | Yes | DAG workflows | Cron | Hatchet dashboard |

**Broker comparison**:

| Broker | Throughput | Durability | Pub/Sub | Delay queues | Operational cost |
|---|---|---|---|---|---|
| Redis | ~100k msg/s | AOF/RDB (configurable) | Yes | Yes (ZADD) | Low |
| RabbitMQ | ~30k msg/s per quorum queue at 1 KB, RF=3 | Disk-persistent queues | Yes (exchanges) | Via TTL+DLX, or the delayed-message-exchange plugin | Medium |
| Amazon SQS | Standard: nearly unlimited TPS; FIFO: 300 msg/s per API action (3,000 with batching; higher in high-throughput mode) | Managed, very high | No | DelaySeconds | Zero ops |

**Note on typing.** ARQ, Celery, Dramatiq and RQ all enqueue by function *name* plus a
serialized argument payload, so a renamed function or a changed signature is a runtime
failure on the worker, discovered after the job is already in the queue. `BackgroundTasks`
and TaskIQ both take the callable itself, so the type checker sees the call site. That is a
small difference in a small codebase and a large one in a codebase where jobs outlive the
deploy that enqueued them.

---

## 12. Interview Questions with Answers

**Q1: What is the difference between `BackgroundTasks` and a durable task queue like Celery or ARQ?**
**Short:** BackgroundTasks runs in-process with no persistence, so a worker restart silently drops queued work a durable broker would keep.
`BackgroundTasks` runs after the response in the same process with no persistence — a worker
restart silently drops any queued tasks. Durable queues (Celery, ARQ) persist the task
message in an external broker (Redis, RabbitMQ); workers in separate processes consume
independently, so crashes do not lose work. Use `BackgroundTasks` only for truly
non-critical fire-and-forget work where occasional drops are explicitly acceptable.

**Q2: What is at-least-once delivery and why does it require idempotent tasks?**
**Short:** At-least-once delivery can redeliver a task more than once, so tasks must be idempotent to avoid duplicate side effects.
At-least-once delivery means the broker guarantees a task message will be delivered to a
worker *at least* once, but may deliver it multiple times on retry after a crash or timeout.
If a task is not idempotent — meaning running it twice produces a different outcome than
running it once — duplicate execution causes bugs like double charges or duplicate emails.
Idempotency (using a stable key such as `order-{order_id}` to detect and skip duplicate
execution) is the application-level complement to at-least-once delivery.

**Q3: How does `task_acks_late=True` improve Celery durability?**
**Short:** task_acks_late=True delays the broker ack until the handler succeeds, so a crash mid-task re-queues the work instead of losing it.
By default Celery acknowledges (removes) the task message from the broker before executing
the task handler. If the worker is killed mid-execution (SIGKILL from OOM killer, deploy),
the message is already gone. With `task_acks_late=True`, Celery acks only after the handler
returns successfully. Combined with `task_reject_on_worker_lost=True`, any task interrupted
by a crash is re-queued. The trade-off is that tasks may run twice if the handler completes
but the ack message is lost, reinforcing the need for idempotency.

**Q4: What is a dead-letter queue and when should you use one?**
**Short:** A dead-letter queue holds messages that exhausted retries, keeping poison messages from blocking the main queue indefinitely.
A dead-letter queue (DLQ) is a special queue that receives messages that have been
rejected or have exhausted all retries. It prevents poison messages from blocking the main
queue indefinitely and provides a recoverable holding area for investigation. Celery has
no built-in DLQ: send the task to a `dlq` queue in `on_failure`, which runs after the last retry
(Section 6.4), or use a RabbitMQ dead-letter exchange. Alert on its depth, with a Redis broker `LLEN dlq > 0`. Without a DLQ, failed tasks either
retry forever (starving other work) or disappear silently.

**Q5: How do you implement exponential backoff with jitter in Celery?**
**Short:** Exponential backoff with jitter spaces out retries and randomizes the delay to prevent a thundering herd on the downstream service.
Inside the task handler, catch the retryable exception and call `self.retry(exc=exc,
countdown=...)` where `countdown = (2 ** self.request.retries) * base_delay +
random.uniform(-jitter, jitter)`. The `self.request.retries` counter is 0 on the first
retry, 1 on the second, etc. Jitter (random offset) prevents thundering-herd: without it,
a batch of tasks that all fail simultaneously all retry at the same instant, overwhelming
the downstream service again.

**Q6: Why is ARQ a better fit for FastAPI than Celery for I/O-bound tasks?**
**Short:** ARQ's async event loop handles many concurrent I/O-bound tasks per worker far more cheaply than Celery's one-process-per-slot model.
ARQ workers are native `asyncio` event loops. Each worker can run up to `max_jobs=50`
concurrent coroutines without threads, matching FastAPI's async model exactly. A single
ARQ worker handles 50 concurrent HTTP-call tasks with the overhead of one OS thread.
Celery's prefork workers spawn one OS process per concurrency slot; 50 concurrent I/O-bound
tasks would require 50 processes (~50MB each = 2.5GB RAM). For CPU-bound tasks the
calculus reverses: Celery prefork gives true parallelism; ARQ's event loop is single-core.

**Q7: What is the Redis `SET NX EX` pattern and how does it provide idempotency?**
**Short:** SET NX EX atomically checks and marks an idempotency key in one step, preventing a TOCTOU race between concurrent requests.
`SET key value NX EX seconds` is an atomic Redis command: set the key only if it does
not exist (`NX`), with a TTL of `seconds` (`EX`). Used as an idempotency check before
enqueuing a job: if `SET NX` returns `nil`, the key already exists, meaning a job with
this idempotency key was already enqueued, so skip re-enqueuing. The TTL ensures the key
expires after the idempotency window (typically 24 hours), preventing the Redis keyspace
from growing unbounded. The atomicity of the command prevents TOCTOU races where two
concurrent requests both check-and-set simultaneously.

**Q8: Explain Celery Canvas — what are chain, group, and chord used for?**
**Short:** Canvas chains run tasks sequentially, groups run them in parallel, and chords run a callback once a parallel group completes.
Canvas is Celery's workflow composition API. A `chain(a.s(), b.s())` runs tasks
sequentially, passing the result of `a` as the first argument to `b`. A `group(a.s(),
b.s(), c.s())` runs tasks in parallel and returns a list of results. A `chord(group,
callback)` runs a group in parallel then calls `callback` with the list of results once
all group tasks complete — the standard pattern for fan-out/fan-in. Use chains for
dependent multi-step pipelines, groups for independent parallel work, and chords for
map-reduce patterns (e.g., generate 10 report sections in parallel, then assemble them).

**Q9: What is the worker prefetch multiplier and why should it be set to 1 for long tasks?**
**Short:** Setting worker_prefetch_multiplier to 1 stops a worker hoarding several tasks behind one long-running task, enabling fair distribution.
The prefetch multiplier controls how many unacknowledged tasks each worker process fetches
from the broker at once. The default is 4 (fetch 4 tasks per concurrent slot). If one
task takes 10 minutes and another takes 1 second, a worker might hold 3 fast tasks idle
while executing the long task — those 3 tasks are invisible to other free workers. Setting
`worker_prefetch_multiplier=1` ensures each worker fetches only one task at a time,
enabling fair distribution across workers. For homogeneous short tasks, a higher prefetch
improves throughput by reducing broker round-trips.

**Q10: How do you monitor a Celery task queue in production?**
**Short:** Production Celery monitoring combines Flower for live worker state, Prometheus metrics for alerting, and a DLQ depth alert.
Three layers: (1) **Flower** — the official Celery web monitor, shows active workers,
task rates, success/failure counts, and lets you revoke tasks. Run as a separate process
`celery -A tasks flower --port=5555`. (2) **Prometheus metrics** via `celery-prometheus-
exporter` — exposes queue lengths, task duration histograms, and worker state as metrics
for alerting. (3) **DLQ depth alert** — monitor the DLQ Redis key length; alert if `LLEN
dlq > 0` for more than 5 minutes, indicating tasks are failing persistently.

**Q11: What is the Outbox Pattern and when is it needed with task queues?**
**Short:** The Outbox Pattern writes the event in the same database transaction as the business row, guaranteeing delivery even after a crash.
The Outbox Pattern solves the dual-write problem: you cannot atomically write to a database
and enqueue a message to Redis in a single transaction. If you write the DB row and then
crash before enqueueing, the event is lost. The outbox approach: write both the DB row
and an `outbox_events` row in the *same database transaction*. A separate poller reads
`outbox_events`, enqueues the message to Redis/RabbitMQ, and marks the event as processed.
This guarantees at-least-once delivery even if the application crashes between the DB commit
and the enqueue call. Use it for payment events, user lifecycle events, or anything where
the database state and the queue must stay consistent.

**Q12: How does a Postgres-backed queue such as pgmq or Procrastinate remove the dual-write problem, and where does it stop working?**
**Short:** The job is a row in the same database, so it commits atomically with the business row, but only if the enqueue uses the same connection and transaction.

With Redis or RabbitMQ, saving an order and enqueueing its email are writes to two systems, and a
crash between them loses the job, which is why the Outbox pattern needs a relay process. With a queue
that lives in Postgres, the enqueue is an insert into a queue table (pgmq's `SELECT
pgmq.send(...)`, Procrastinate's jobs table), so running it inside the request's transaction
makes the job and the order commit or roll back together, with no relay. It stops working in
two cases. If the library enqueues through its own connection pool, the job is a separate
transaction and the dual write is back. And the queue shares the primary: each job is an insert
plus an update or delete, so heavy job traffic adds WAL, vacuum and connection load to the
database that serves requests. Use it when job volume is small relative to the primary's write
load and consistency with the business row matters more than throughput.

**Q13: A checkout charges a card, reserves stock and emails a receipt. Why would you use a durable-execution engine instead of chaining Celery tasks, and how should the FastAPI route start it?**
**Short:** The engine records each finished step so a crash resumes after the charge instead of repeating it; the route starts the workflow with the order id as workflow id.

A Celery chain retries tasks, but after a worker dies between charging and reserving, nothing
records that the charge succeeded, so either the retry charges twice or every task needs its
own idempotency bookkeeping. A durable-execution engine (Temporal, DBOS, Hatchet) stores each
completed step's result; on recovery it re-runs the workflow function and returns the stored
results for finished steps, so execution continues at the reservation. The route should start
the workflow and return `202` with the workflow id, using a deterministic id such as
`checkout-{order_id}`: DBOS treats a second start with that id as the same workflow (tested on
`dbos` 3.3.0, two `POST`s ran the charge once), and Temporal rejects a duplicate running id with
`WorkflowAlreadyStartedError`. DBOS runs as a library over the existing Postgres; Temporal adds
a cluster and caps one execution's history at 51,200 events or 50 MB.

**Q14: How do you gracefully shut down a Celery or ARQ worker during a deployment?**
**Short:** Send SIGTERM, never SIGKILL, and give a grace period longer than the longest task; ARQ also needs `job_completion_wait`, or it cancels its running jobs.
Send `SIGTERM` (not `SIGKILL`). Celery workers catch `SIGTERM`, stop fetching new tasks,
and wait for current tasks to complete (up to `--time-limit` seconds) before exiting.
ARQ cancels its running jobs on `SIGTERM` by default. Set `job_completion_wait` in
`WorkerSettings` to the longest expected job duration in seconds, and the worker stops
picking jobs and lets the running ones finish within that time.
For Kubernetes, set `terminationGracePeriodSeconds` to at least your longest expected task
duration (e.g., 120 seconds). The kubelet sends `SIGTERM` itself and sends `SIGKILL` only
when that period ends, so no `preStop` hook is needed for the signal. Never send `SIGKILL` to workers directly — it bypasses graceful shutdown
and can leave tasks in an inconsistent state (partially processed, already acked).

**Q15: What is the difference between at-most-once, at-least-once, and exactly-once task delivery?**
**Short:** True exactly-once delivery is impossible without distributed transactions, so production systems approximate it as idempotent at-least-once.
At-most-once runs a task zero or one times by acking before processing, so a crash silently
drops it; at-least-once runs it one or more times by acking after processing, so a crash
causes a retry that may duplicate work. True exactly-once delivery is impossible without
distributed transactions across the broker and every side effect the task touches. Production
systems approximate it as idempotent at-least-once — accept the possibility of redelivery and
make replays a no-op with an idempotency key.

**Q16: Why does blocking CPU work inside an ARQ task handler stall unrelated jobs on the same worker?**
**Short:** A synchronous CPU-bound call inside an ARQ handler blocks the single event loop, freezing every other coroutine on that worker.
An ARQ worker runs one `asyncio` event loop, so a synchronous CPU-bound call like PIL image
resizing blocks that loop for its entire duration, freezing every other concurrent coroutine
on the same worker process. A 50-200ms thumbnail resize means every other job assigned to that
worker's 50-coroutine capacity stalls for the same 50-200ms window. Offload CPU-bound work to
a `ProcessPoolExecutor` via `loop.run_in_executor` so the event loop stays free to service I/O.

**Q17: Why does ARQ ship built-in cron scheduling while Celery requires a separate Beat process?**
**Short:** ARQ's cron runs as just another coroutine in the worker process, while Celery needs a separate Beat process as a single point of failure.
ARQ's worker already runs a single async event loop, so its cron scheduler is just another
coroutine registered inside the same process with no extra moving parts. Celery's prefork
worker model has no natural place for a scheduler loop, so Celery Beat runs as an independent
process that periodically pushes scheduled tasks onto the same broker queue the workers consume.
The tradeoff is operational: Celery Beat is a single point of failure that must itself be kept
running and deduplicated across replicas, while ARQ cron scales with the worker fleet automatically.

**Q18: How do you choose a task result backend: Redis, PostgreSQL, RPC, or none?**
**Short:** Choosing a result backend trades speed for durability: Redis writes fast but expires on TTL, PostgreSQL persists but costs more per write.
Pick the backend based on how long the result must survive and who needs to read it. Redis
gives sub-millisecond result writes but expires results on a TTL, so it suits short-lived
polling from the same request cycle. PostgreSQL costs roughly 5ms per write but persists
indefinitely, making it the right choice for audit trails or results a support team must query
days later. RPC (RabbitMQ) suits callers blocking synchronously on `.get()`, and disabling the
result backend entirely removes all storage overhead for true fire-and-forget tasks.

**Q19: Where does TaskIQ fit against ARQ and Celery for a FastAPI service?**
**Short:** TaskIQ is the async-native queue with typed task signatures and Depends-style DI — ARQ's async model with Celery-shaped ergonomics.
TaskIQ describes itself as an asyncio Celery implementation: the same patterns, a different
and explicitly non-drop-in ecosystem, and a requirement that the project be asynchronous. Its
worker is an event loop, so tasks await the same `httpx` and SQLAlchemy clients the request
path uses, with no eventlet or gevent shim. Against ARQ, which is also async-native, the
differences are ergonomic and they matter: TaskIQ has typed task signatures and enqueues the
callable rather than a function name plus an untyped payload, so a changed signature is a
type error rather than a worker crash after the job is queued; and it has a dependency
injection system that mirrors `Depends`, where ARQ passes a `ctx` dict. Against Celery, you
give up Canvas workflows and much the larger operational ecosystem — Flower, the
battle-tested prefork model, a decade of deployment lore — and get a codebase that reads the
same on both sides of the queue. Reach for Celery when you need workflows or already run it;
TaskIQ when the service is async throughout and you want the queue to look like the rest of
the app.

---

## 13. Best Practices

1. **Never use `BackgroundTasks` for operations that touch money, email, or external APIs
   with financial or compliance implications.** The risk of silent loss is not theoretical;
   it happens on every rolling deploy.

2. **Make all tasks idempotent by default.** Use `order-{order_id}` style keys at the
   idempotency layer. The cost of implementing idempotency upfront is far lower than
   debugging duplicate-execution incidents in production.

3. **Set `task_acks_late=True` and `task_reject_on_worker_lost=True` in all Celery
   deployments.** The default ack-early behavior is the most common source of silent
   task loss in production Celery clusters.

4. **Size your queues by priority, not by task type.** Use `critical`, `high`, `default`,
   and `low` queues with dedicated worker pools. High-priority work (password reset email)
   should never queue behind low-priority bulk exports.

5. **Alert on DLQ depth, not just task failure rate.** A high failure rate with retries
   may be expected during a transient outage; a growing DLQ means retries are exhausted
   and tasks are silently dying.

6. **Use `worker_prefetch_multiplier=1` for task queues with mixed task durations.** The
   default of 4 causes unfair starvation where one long task blocks 3 short tasks on the
   same worker.

7. **Set explicit `job_timeout` / `time_limit` on all tasks.** A task with no timeout can
   run indefinitely, consuming a worker slot forever. Default timeout: 5 minutes for
   standard tasks, 30 minutes for batch jobs.

8. **Test task logic independently of the queue framework.** Extract business logic into
   pure functions and unit test them. The Celery/ARQ decorator is infrastructure; the logic
   inside is the code you care about. Use `task.apply()` (sync) in tests to avoid spinning
   up a broker.

9. **Use a separate Redis instance for the task broker and the application cache.** A cache
   that reaches `maxmemory` evicts keys, and those can be queued task messages. A separate
   database number does not help: all databases of one instance share `maxmemory` and its policy.
   Give the broker instance `maxmemory-policy noeviction`.

10. **Log task start, success, and failure with structured fields including `job_id`,
    `task_name`, `queue_name`, `duration_ms`, and `retry_count`.** This makes debugging
    slow or failing tasks in production tractable without Flower access.

---

## 14. Case Study

### Email Notification System with ARQ and Idempotency

**Scenario**: An e-commerce platform processes 50,000 orders per hour. Each order must
trigger a confirmation email, a warehouse notification webhook, and a loyalty points credit.
Requirements: emails must be delivered at-least-once, no duplicate emails on retry, SLA
of < 30 seconds from order placement to email send, failures must not affect the HTTP
response latency.

#### Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A@{ icon: "logos:fastapi", form: "square", label: "FastAPI<br/>202 in 8ms", pos: "b", h: 44 }
    D3@{ icon: "logos:postgresql", form: "square", label: "Postgres<br/>Points DB", pos: "b", h: 44 }
    K@{ icon: "logos:redis", form: "square", label: "Redis<br/>TTL 24h", pos: "b", h: 44 }

    A -->|"~2ms"| B("ARQ Job Queue<br/>arq:queue")
    B --> C("ARQ Workers<br/>4 processes<br/>50 jobs each")
    C --> D1("Email SMTP<br/>SES")
    C --> D2("Webhook<br/>httpx")
    C --> D3
    C -.->|"idempotency<br/>guard"| K

    class B base
    class C train
    class D1,D2 frozen
```

Redis absorbs the write in about 2ms so the HTTP response returns in 8ms total; each of the three fan-out jobs — email, webhook, loyalty points — carries its own idempotency guard so a retried order never double-sends.

#### Implementation

```python
# app/tasks.py — ARQ task definitions
import asyncio
from typing import Any
import httpx
from arq import Retry
from redis.asyncio import Redis


async def send_order_confirmation(ctx: dict[str, Any], order_id: int) -> str:
    redis: Redis = ctx["redis"]

    # Idempotency guard. The key is set after the send: a key that is set first
    # would make the retry of a failed send look like a duplicate, and no email leaves.
    idem_key = f"email_sent:{order_id}"
    if await redis.exists(idem_key):
        return f"skipped duplicate: order {order_id}"

    order = await fetch_order(order_id)
    await post_or_retry(
        ctx,
        "https://api.ses.amazonaws.com/v2/email/outbound-emails",
        json={
            "From": "orders@shop.example.com",
            "To": [order["email"]],
            "Subject": f"Order #{order_id} confirmed",
            "Body": render_template("order_confirm.html", order=order),
        },
    )
    await redis.set(idem_key, "1", ex=86_400)
    return f"sent to {order['email']}"


async def post_or_retry(ctx: dict[str, Any], url: str, json: dict) -> None:
    try:
        response = await ctx["http"].post(url, json=json)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        status = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else 503
        if status != 429 and status < 500:
            raise                               # a 400 stays a 400: the job fails at once
        # ARQ runs a job again only after Retry (or a cancel), not after any other exception.
        raise Retry(defer=2 ** ctx["job_try"]) from exc


async def notify_warehouse(ctx: dict[str, Any], order_id: int) -> None:
    idem_key = f"warehouse_notified:{order_id}"
    redis: Redis = ctx["redis"]
    if await redis.exists(idem_key):
        return
    await post_or_retry(
        ctx, "https://warehouse.internal/api/orders", json={"order_id": order_id}
    )
    await redis.set(idem_key, "1", ex=86_400)


async def credit_loyalty_points(ctx: dict[str, Any], order_id: int) -> None:
    # Database-level idempotency: UNIQUE constraint on (order_id, event='points_credit')
    await db.execute(
        """
        INSERT INTO loyalty_events (order_id, event, points, created_at)
        VALUES (:order_id, 'points_credit', :points, now())
        ON CONFLICT (order_id, event) DO NOTHING
        """,
        {"order_id": order_id, "points": 100},
    )


# Startup/shutdown hooks for shared resources
async def startup(ctx: dict[str, Any]) -> None:
    ctx["http"] = httpx.AsyncClient(
        limits=httpx.Limits(max_connections=100, max_keepalive_connections=20),
        timeout=httpx.Timeout(10.0),
    )


async def shutdown(ctx: dict[str, Any]) -> None:
    await ctx["http"].aclose()


class WorkerSettings:
    functions = [send_order_confirmation, notify_warehouse, credit_loyalty_points]
    on_startup = startup
    on_shutdown = shutdown
    redis_settings = RedisSettings(host="redis", port=6379, database=1)
    max_jobs = 50           # 50 concurrent coroutines per worker process
    job_timeout = 60        # seconds
    keep_result = 3_600     # keep result in Redis for 1 hour
    retry_jobs = True       # run a job again after Retry or a cancel
    max_tries = 5           # then ARQ stores a failed result; a DLQ is your own code (Pitfall 5)
```

```python
# app/routes/orders.py — FastAPI route
from arq.connections import ArqRedis, create_pool, RedisSettings
from fastapi import FastAPI, Depends, BackgroundTasks

app = FastAPI()
_redis_pool: ArqRedis | None = None


@app.on_event("startup")
async def lifespan_startup() -> None:
    global _redis_pool
    _redis_pool = await create_pool(RedisSettings(host="redis", port=6379, database=1))


async def get_queue() -> ArqRedis:
    assert _redis_pool is not None, "ARQ pool not initialized"
    return _redis_pool


@app.post("/orders/", status_code=202)
async def create_order(
    order: OrderCreate,
    queue: ArqRedis = Depends(get_queue),
) -> dict:
    db_order = await save_order(order)

    # Enqueue all three tasks independently — each has its own idempotency key
    await asyncio.gather(
        queue.enqueue_job("send_order_confirmation", db_order.id),
        queue.enqueue_job("notify_warehouse", db_order.id),
        queue.enqueue_job("credit_loyalty_points", db_order.id),
    )

    # HTTP response in ~8ms total (save ~5ms + 3 parallel enqueues ~2ms each on Redis)
    return {"order_id": db_order.id, "status": "processing"}
```

#### BROKEN → FIX Recap

```python
# BROKEN: original implementation used BackgroundTasks
# During a rolling deploy, Gunicorn sends SIGTERM to old workers.
# Gunicorn waits up to 30s (graceful_timeout), then sends SIGKILL.
# Any background_tasks not yet executed are silently dropped.
@app.post("/orders/")
async def create_order_broken(order: OrderCreate, background_tasks: BackgroundTasks):
    db_order = await save_order(order)
    background_tasks.add_task(send_order_confirmation, db_order.id)  # DROPPED on deploy
    background_tasks.add_task(notify_warehouse, db_order.id)          # DROPPED on deploy
    return db_order
```

```python
# FIX: switch to ARQ — tasks persisted in Redis, survive all process lifecycle events
@app.post("/orders/", status_code=202)
async def create_order_fixed(
    order: OrderCreate,
    queue: ArqRedis = Depends(get_queue),
) -> dict:
    db_order = await save_order(order)
    await asyncio.gather(
        queue.enqueue_job("send_order_confirmation", db_order.id),
        queue.enqueue_job("notify_warehouse", db_order.id),
    )
    return {"order_id": db_order.id, "status": "processing"}
```

#### Capacity Numbers

- 50,000 orders/hour = ~14 orders/second
- 3 tasks per order = 42 jobs/second
- Each ARQ worker handles 50 concurrent coroutines, each task takes ~200ms (SES call)
- Throughput per worker: 50 / 0.2s = 250 jobs/second
- Required workers for 42 jobs/s: 1 worker with headroom (deploy 4 for CPU cores and fault isolation)
- Redis memory: each ARQ job blob (pickle) ~500 bytes; 42 jobs/s with 3600s TTL = ~75MB

Every line above is one identity applied twice. It is Little's Law:

```
  L = lambda x W
```

**The idea behind it.** "How many jobs are in flight right now is just how fast they arrive
multiplied by how long each one lingers — nothing about the workers enters into it."

This is why worker sizing is never a guess. `L` is fixed by traffic and task duration alone; the
fleet's only job is to have at least `L` execution slots available.

| Symbol | What it is |
|--------|------------|
| `lambda` | Arrival rate of jobs, per second |
| `W` | Time a single job spends in the system — here the ~200 ms SES round trip |
| `L` | Jobs in flight at any instant. The number of concurrent slots you must own |
| `max_jobs` | Slots one ARQ worker provides (50 coroutines). Workers = `L / max_jobs` |

**Walk one example.** Derive the "1 worker with headroom" line two independent ways:

```
  lambda = 50,000 orders/hr / 3600 s          =  13.9 orders/s
         x 3 tasks per order                  =  41.7 jobs/s
  W      = 200 ms per SES call                =   0.2 s

  by concurrency:  L = lambda x W = 41.7 x 0.2  =  8.3 jobs in flight
                   workers = 8.3 / 50 slots     =  0.17  ->  1 worker

  by throughput:   per-worker = 50 / 0.2 s      =  250 jobs/s
                   workers = 41.7 / 250         =  0.17  ->  1 worker
```

Both routes land on 0.17, because they are the same equation rearranged — `L / max_jobs` and
`lambda / (max_jobs / W)` are algebraically identical. Deploying 4 workers is not about
capacity (one worker already has 6x headroom). It buys CPU cores and fault isolation, which is the point Discussion
Question 3 makes.

**Where the estimate breaks.** `W` is the whole lever. If SES degrades from 200 ms to 2 s,
`L` jumps from 8.3 to 83 in-flight jobs — still inside one worker's 50 slots? No: 83 > 50, so a
10x latency regression on an unchanged request rate silently turns a 1-worker requirement into a
2-worker requirement. Alert on task *duration*, not just task rate.

#### Discussion Questions

1. Why does the implementation use a Redis key for idempotency instead of a database
   UNIQUE constraint for email sends?
   Database constraints work for idempotency but require a DB write on every task check.
   A Redis key costs ~0.3ms versus ~3ms for a DB roundtrip, 10x faster. The key is set after
   the send, so a crash between the two can send a second email: that is at-least-once.
   However, for the `credit_loyalty_points` task, a DB UNIQUE constraint is preferable
   because the idempotency guarantee must survive a Redis flush — the DB is the system
   of record for financial data.

2. What happens if the Redis broker goes down between the DB save and the enqueue call?
   The `asyncio.gather` for the three enqueue calls will raise a `ConnectionError`. The
   HTTP route should catch this and return 503 so the client retries. The retry must carry the
   same `X-Idempotency-Key`, stored on the order row with a UNIQUE constraint, or it saves a
   second order. Without the Outbox Pattern, there is a window where the order is saved in the DB but no tasks are enqueued.
   For a production system with strict guarantees, implement the Outbox Pattern: write an
   `outbox_events` row atomically with the order insert, and poll it separately.

3. Why run 4 worker processes instead of 1 worker with `max_jobs=200`?
   A single Python process is limited to one CPU core. With 4 processes, you get 4 cores
   of parallel execution for CPU-adjacent work (JSON serialization, template rendering)
   even though each worker's concurrency is event-loop based. Additionally, 4 processes
   provide fault isolation: if one worker crashes (memory leak, OOM), 3 continue serving.
