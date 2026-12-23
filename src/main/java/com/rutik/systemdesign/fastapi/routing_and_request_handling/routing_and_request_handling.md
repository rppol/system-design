# Routing and Request Handling

---

## 1. Concept Overview

FastAPI's routing layer sits on top of Starlette's `Router` class and transforms Python functions
decorated with HTTP method decorators into fully validated, documented, serialized endpoints. When
a request arrives, FastAPI: matches the path, extracts parameters (path, query, body, header,
cookie), validates them through Pydantic, calls the handler (sync or async), serializes the return
value through a `response_model`, and emits the HTTP response.

Key capabilities this module covers:

- Path operations: all HTTP methods, `response_model`, `status_code`, `tags`, `summary`
- Five parameter sources: path, query, body, header, cookie — with `Annotated` constraints
- `APIRouter` for modular route organisation: prefix, tags, router-level dependencies, and the
  route tree `include_router()` builds [FastAPI 0.137+]
- The `Request` and `Response` objects and when you need them directly
- Built-in response classes: `JSONResponse`, `HTMLResponse`, `FileResponse`,
  `StreamingResponse`, `RedirectResponse`
- `BackgroundTasks` for fire-and-forget work without blocking the response
- Route ordering gotchas, OpenAPI customisation, large body handling

Cross-references:
- Dependency injection on route handlers: `../dependency_injection_in_fastapi/dependency_injection_in_fastapi.md`
- ASGI protocol and Starlette internals: `../fastapi_fundamentals_asgi/fastapi_fundamentals_asgi.md`
- Pydantic v2 request/response model validation: `../pydantic_v2_deep_dive/pydantic_v2_deep_dive.md`

---

## 2. Intuition

> A FastAPI route is a contract: the decorator declares what the caller must send, Pydantic
> enforces it automatically, and the return annotation declares what the caller will receive —
> no glue code required.

**Mental model:** Think of each route as a typed function signature that doubles as an HTTP
interface. The URL path maps to the function name, path/query parameters map to function
arguments, the request body maps to a Pydantic model argument, and the return value maps to the
response body. FastAPI reads all of this at import time via Python's `inspect` and `typing`
modules, builds the OpenAPI schema once, and then at request time it only needs to
validate + call + serialize — roughly 0.3–0.5 ms per request on a single core.

**Why it matters:** In most Python frameworks (Flask, Django REST Framework), you hand-write
`request.args.get("page", 1)`, cast to `int`, catch `ValueError`, return a 422, update the
docs — every time. FastAPI collapses that entire loop into `page: int = 1` in the function
signature. For senior engineers this matters because it eliminates an entire class of
off-by-one and type mismatch bugs that routinely appear in production APIs.

**Key insight:** `APIRouter` is not just organisational sugar — it is the mechanism that lets
you attach shared dependencies (auth, rate limiting, tenant context) to an entire group of
routes in one line, rather than repeating `Depends(...)` on every handler. Understanding the
difference between router-level dependencies and handler-level dependencies is a common
interview differentiator.

---

## 3. Core Principles

**1. Declare, don't extract.**
Parameters are declared in the function signature. FastAPI introspects them at startup and wires
extraction, coercion, and validation automatically.

**2. Type annotations are the source of truth.**
`user_id: int` in a path parameter means FastAPI will reject non-integer path segments with a
422 before the handler is called. The type annotation also drives the OpenAPI schema — there
is no separate schema definition.

**3. Separation of concerns via `Annotated`.**
Python 3.9+ `Annotated[T, metadata]` separates the type (`T`) from FastAPI-specific constraints
(`Path(ge=1)`, `Query(alias="page_size")`). This keeps the type checker happy while giving
FastAPI rich validation metadata. [3.9]

**4. `response_model` is a filter, not just documentation.**
Setting `response_model=UserOut` tells FastAPI to serialise the return value through `UserOut`,
stripping any extra fields present in an ORM object (like `password_hash`). It is a security
boundary, not just a hint.

**5. `APIRouter` composes, `app` orchestrates.**
Business domains define their own `APIRouter` instances. The top-level `FastAPI` app assembles
them. This mirrors the principle of least knowledge: a `users` router should not know about
`orders` routes.

**6. Sync routes run in a thread pool.**
If you define `def get_user(...)` (sync), FastAPI runs it on the anyio thread pool via
`anyio.to_thread.run_sync` (40 tokens by default). If you define `async def get_user(...)` (async), it runs on the event loop
directly. Never do blocking I/O in an async handler — it stalls every other request.

---

## 4. Types / Architectures / Strategies

### 4.1 HTTP Method Decorators

```
@app.get      @app.post     @app.put
@app.patch    @app.delete   @app.options
@app.head     @app.trace    @app.on_event (deprecated → lifespan)
```

All accept the same keyword arguments:

| Argument | Type | Purpose |
|---|---|---|
| `response_model` | Pydantic model class | Serialise and filter response |
| `status_code` | `int` | Default HTTP status (200, 201, 204…) |
| `tags` | `list[str]` | OpenAPI grouping |
| `summary` | `str` | Short OpenAPI summary |
| `description` | `str` | Long OpenAPI description (Markdown) |
| `response_description` | `str` | OpenAPI description of the response |
| `deprecated` | `bool` | Mark endpoint deprecated in OpenAPI |
| `include_in_schema` | `bool` | Hide from OpenAPI (internal endpoints) |
| `operation_id` | `str` | Override auto-generated operationId |
| `response_class` | Response subclass | Change default response class |
| `responses` | `dict` | Additional OpenAPI response specs |

### 4.2 Parameter Sources

| Source | Declaration | Validation class | Default |
|---|---|---|---|
| Path | `user_id: int` in path string `{user_id}` | `Path(...)` | Required |
| Query | function arg not in path string | `Query(...)` | Optional with default |
| Body | Pydantic model or `Body(...)` | `Body(...)` | Required |
| Header | `Annotated[str, Header()]` | `Header(...)` | Optional |
| Cookie | `Annotated[str, Cookie()]` | `Cookie(...)` | Optional |
| Form | `Annotated[str, Form()]` | `Form(...)` | Required |
| File | `UploadFile` | `File(...)` | Required |

### 4.3 APIRouter Patterns

**Domain router** — one router per domain module:

```
app/
  routers/
    users.py      ← APIRouter(prefix="/users", tags=["users"])
    orders.py     ← APIRouter(prefix="/orders", tags=["orders"])
  main.py         ← app.include_router(users.router)
```

**Versioned router** — nest routers for API versioning:

```
v1_router = APIRouter(prefix="/v1")
v1_router.include_router(users_v1.router)

v2_router = APIRouter(prefix="/v2")
v2_router.include_router(users_v2.router)

app.include_router(v1_router)
app.include_router(v2_router)
```

**Router-scoped dependency** — attach auth to all routes in a router:

```python
router = APIRouter(
    prefix="/admin",
    dependencies=[Depends(require_admin)],
)
```

**Include order does not matter** [FastAPI 0.137+]. `include_router()` stores the router object
itself, so a route added to `users.router` after `app.include_router(users.router)` is served,
and a parent can include an empty sub-router and have it filled later. §6.10 covers the
mechanism and the code it breaks.

### 4.4 Response Class Hierarchy

All specific response classes extend the base `Response`; `JSONResponse` is the implicit default
whenever a route returns a `dict` or Pydantic model without setting `response_class`.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Base("Response<br/>(base class)") --> JSON(["JSONResponse<br/>default · application/json"])
    Base --> HTML(["HTMLResponse<br/>text/html"])
    Base --> Plain(["PlainTextResponse<br/>text/plain"])
    Base --> Redirect(["RedirectResponse<br/>307 / 302 / 301 + Location"])
    Base --> File(["FileResponse<br/>streams file + headers"])
    Base --> Streaming(["StreamingResponse<br/>async generator body"])

    class Base base
    class JSON train
    class HTML,Plain,Redirect,File,Streaming io
```

---

## 5. Architecture Diagrams

### 5.1 Request Lifecycle

Every request passes through the same nine stages regardless of route: the ASGI server, the
router, FastAPI's dependency resolver, parameter validation, the handler, and serialisation back
into an HTTP response.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["HTTP Request"]) --> B("Uvicorn /<br/>ASGI server")
    B -->|"ASGI scope:<br/>type, method, path,<br/>headers, query_string"| C("Starlette<br/>Router")
    C -->|"matches path<br/>selects route"| D("FastAPI dependant<br/>resolver")
    D -->|"resolves Depends()<br/>tree"| E("Parameter extraction<br/>& validation")
    E -->|"path · query · body<br/>header · cookie"| F("Handler function<br/>async or thread pool")
    F -->|"dict, model, or<br/>Response subclass"| G("Response<br/>serialisation")
    G -->|"response_model filter<br/>to JSON"| H(["JSONResponse /<br/>custom Response"])
    H --> I(["Uvicorn sends<br/>HTTP response"])

    class A,H,I io
    class B base
    class C,D,G mathOp
    class E req
    class F train
```

### 5.2 APIRouter Assembly

The app assembles three independently defined routers, each with its own prefix, tag, and
dependency list. Within `users.router`, `/users/me` must be registered before `/users/{id}` or
the parameterised route shadows it (see Pitfall 1).

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    App@{ icon: "logos:fastapi", form: "square", label: "FastAPI app", pos: "b", h: 44 } --> Users("users.router<br/>prefix=/users · tag=users<br/>deps=get_user_db")
    App --> Orders("orders.router<br/>prefix=/orders · tag=orders<br/>deps=get_db")
    App --> Health("health.router<br/>no prefix · tag=ops")

    Users --> Me(["GET /users/me<br/>registered before /id"])
    Users --> ById(["GET /users/{id}"])
    Users --> Create(["POST /users/"])

    class Users,Orders,Health mathOp
    class Me train
    class ById,Create req
```

### 5.3 BackgroundTasks Flow

The response is sent to the client as soon as the handler returns; the queued task only runs
afterwards, so it never blocks or delays the 202 Accepted reply. An `async def` task runs on the
event loop, and a `def` task runs in a thread of the pool.

```mermaid
sequenceDiagram
    participant C as Client
    participant H as Handler
    participant BG as Background<br/>task queue

    C->>H: POST /send-email
    H->>BG: add_task(send_email)
    H-->>C: 202 Accepted
    Note over BG: Runs after response is sent
    BG->>BG: send_email()
```

### 5.4 Sync vs Async Route Dispatch

Whether a handler is declared `def` or `async def` decides its execution path: sync handlers are
safely offloaded to a thread pool (~40 threads), while async handlers run directly on the event
loop — where a blocking call stalls every other in-flight request (see Pitfall 2).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Route(["Route handler<br/>declared"]) --> Check{"async def<br/>or def?"}
    Check -->|"async def"| Loop("Runs directly<br/>on event loop")
    Check -->|"def (sync)"| Pool("Dispatched to<br/>thread pool")
    Loop --> Fast(["Non-blocking:<br/>other requests proceed"])
    Pool --> Safe(["Blocking I/O safe<br/>up to ~40 threads"])
    Loop -.->|"blocking call<br/>inside async"| Stall(["Stalls entire<br/>event loop"])

    class Route io
    class Check mathOp
    class Loop,Fast train
    class Pool req
    class Safe base
    class Stall lossN
```

#### Decoding the "~40 threads" ceiling

That `~40` is not a soft guideline — it is a hard concurrency ceiling, and it converts into a
throughput number by Little's Law:

```
max_concurrent_sync_requests = thread_pool_size = 40

sync_throughput = thread_pool_size / handler_seconds

queue_wait = (arrival_rate - sync_throughput) -> unbounded once arrival exceeds it
```

**What this actually says.** "A sync route can only be running in 40 places at once, so your
sync request rate is 40 divided by how long one handler takes." Async handlers have no such
divisor — one event loop interleaves thousands of awaits — which is the entire reason the
`async def` branch of the diagram scales and the `def` branch does not.

| Symbol | What it is |
|--------|------------|
| `thread_pool_size` | `40` — Starlette/AnyIO's default worker threads for `def` handlers |
| `handler_seconds` | Wall-clock time of one sync handler, dominated by blocking I/O |
| `sync_throughput` | Requests per second the pool can retire. Threads / seconds-per-thread |
| `arrival_rate` | Requests per second actually arriving at this worker |
| `queue_wait` | Time a request spends waiting for a free thread. Zero until saturation |

**Walk one example.** Same 40 threads, three different handler durations:

```
  handler time        sync_throughput = 40 / handler_seconds
     5 ms  (0.005 s)     40 / 0.005  =  8,000 req/s   pool is a non-issue
    50 ms  (0.050 s)     40 / 0.050  =    800 req/s   comfortable for most services
   200 ms  (0.200 s)     40 / 0.200  =    200 req/s   a slow SQL query caps you here
     2 s   (2.000 s)     40 / 2.000  =     20 req/s   the pool is now the bottleneck

  At 200 ms per handler the ceiling is 200 req/s. Send 300 req/s and 100 of them
  per second have nowhere to go -- the pool is full, so they queue, and queue
  depth grows by 100 every second until clients time out.
```

The lesson the diagram encodes: making a handler `def` is safe for *blocking* code but buys a
fixed budget of 40. Making it `async def` removes the divisor entirely — provided nothing inside
it blocks, which is exactly the failure in Pitfall 2.

### 5.5 Route Matching Order — First Match Wins

FastAPI/Starlette is a static router: it tests routes strictly in registration order and
dispatches on the first match, with no specificity scoring — a broader pattern registered
earlier always wins, which is why the route-ordering pitfalls in Section 10 exist at all.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Req(["Incoming<br/>request path"]) --> C1{"Matches route 1?<br/>(registration order)"}
    C1 -->|"yes"| H1(["Dispatch to<br/>route 1 handler"])
    C1 -->|"no"| C2{"Matches<br/>route 2?"}
    C2 -->|"yes"| H2(["Dispatch to<br/>route 2 handler"])
    C2 -->|"no"| C3{"Matches<br/>route N?"}
    C3 -->|"yes"| H3(["Dispatch to<br/>route N handler"])
    C3 -->|"no"| NotFound(["404 Not Found"])

    class Req io
    class C1,C2,C3 mathOp
    class H1,H2,H3 train
    class NotFound lossN
```

#### Decoding the cost of a linear route scan

"Tests routes in registration order" is an `O(routes)` linear scan, and it has a cost formula:

```
comparisons(route at position k, 1-based) = k
comparisons(404, no match)                = R          (every route tested)
average over uniform traffic              = (R + 1) / 2

regex_ops_per_second = comparisons_per_request x RPS
```

**Read it like this.** "Every request pays one pattern match per route it walks past before
finding its own, and a 404 pays for all of them." Two consequences fall straight out: route
*order* is a performance knob, not just the correctness knob Pitfall 1 makes it, and unmatched
traffic is the most expensive traffic your router handles.

| Symbol | What it is |
|--------|------------|
| `R` | Total routes registered on the app, across every mounted `APIRouter` |
| `k` | 1-based registration position of the route that finally matches |
| `comparisons` | Compiled-regex tests performed. The unit of routing work |
| `(R + 1) / 2` | Expected comparisons if every route is equally likely to be the target |
| `RPS` | Requests per second arriving at this worker |
| `regex_ops_per_second` | Total router work per second — what the scan actually costs you |

**Walk one example.** A service with `R = 200` routes, serving `20,000` req/s (the
single-worker figure from Section 11), for three different placements of one hot endpoint:

```
  placement of the hot route      comparisons     regex ops/sec at 20,000 RPS
  position   1  (registered 1st)        1          1 x 20,000 =     20,000
  position 100  (middle)              100        100 x 20,000 =  2,000,000
  position 200  (registered last)     200        200 x 20,000 =  4,000,000
  no match at all (404)               200        200 x 20,000 =  4,000,000

  Average over uniform traffic:  (200 + 1) / 2 = 100.5 comparisons per request
                                 100.5 x 20,000 = 2,010,000 regex ops/sec

  Moving one hot route from last to first:  4,000,000 -> 20,000 ops/sec,
  a 200x reduction in router work for that endpoint's share of traffic.
```

**Why the 404 case is the one to watch.** A matched request stops early; an unmatched one is
guaranteed to test all `R` patterns before Starlette gives up. So a scanner spraying random
paths, or a client hammering a URL you just deleted, drives your router to its worst case on
every request — the reason a `404` flood costs measurably more CPU than the same volume of
legitimate traffic. Registration order is the only lever: put high-traffic and static routes
first, deep parameterised catch-alls last.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Path and Query Parameters with Annotated

```python
from typing import Annotated
from fastapi import FastAPI, Path, Query, HTTPException
from pydantic import BaseModel

app = FastAPI()


class UserOut(BaseModel):
    id: int
    username: str
    email: str


# Path(ge=1) rejects user_id=0 or negative values with 422 before handler runs.
# Query(alias="page_size") lets callers pass ?page_size=20 while the arg is named per_page.
@app.get("/users/{user_id}", response_model=UserOut, status_code=200)
async def get_user(
    user_id: Annotated[int, Path(ge=1, title="User ID", description="Must be >= 1")],
    per_page: Annotated[int, Query(alias="page_size", ge=1, le=100)] = 20,
) -> UserOut:
    user = await fetch_user(user_id)
    if user is None:
        raise HTTPException(status_code=404, detail=f"User {user_id} not found")
    return user
```

### 6.2 Request Body with Pydantic Model

```python
from pydantic import BaseModel, EmailStr, field_validator
from fastapi import FastAPI

app = FastAPI()


class CreateUserRequest(BaseModel):
    username: str
    email: EmailStr
    age: int | None = None

    @field_validator("username")
    @classmethod
    def username_no_spaces(cls, v: str) -> str:
        if " " in v:
            raise ValueError("username must not contain spaces")
        return v.lower()


class UserOut(BaseModel):
    id: int
    username: str
    email: str


@app.post("/users", response_model=UserOut, status_code=201)
async def create_user(payload: CreateUserRequest) -> UserOut:
    # payload is already validated; payload.username has no spaces and is lowercased
    new_user = await insert_user(payload.username, payload.email, payload.age)
    return new_user
```

### 6.3 Header and Cookie Parameters

```python
from typing import Annotated
from fastapi import FastAPI, Header, Cookie

app = FastAPI()


@app.get("/profile")
async def get_profile(
    # Header() auto-converts X-Request-Id header to x_request_id argument name
    x_request_id: Annotated[str | None, Header()] = None,
    # Cookie() reads from HTTP Cookie header
    session_token: Annotated[str | None, Cookie()] = None,
) -> dict[str, str | None]:
    return {"request_id": x_request_id, "session": session_token}
```

### 6.4 Query List Parameters

```python
from typing import Annotated
from fastapi import FastAPI, Query

app = FastAPI()


@app.get("/items/filter")
async def filter_items(
    # ?tags=a&tags=b&tags=c → tags=["a", "b", "c"]
    tags: Annotated[list[str], Query(min_length=1)] = [],
) -> dict[str, list[str]]:
    return {"tags": tags}
```

### 6.5 APIRouter with Router-Level Dependencies

```python
from fastapi import APIRouter, Depends, HTTPException
from typing import Annotated

# Assume get_current_admin is a dependency that raises 403 if not admin
def get_current_admin() -> dict[str, str]:
    # In practice: validate JWT, check role claim
    ...


router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(get_current_admin)],  # applied to EVERY route in this router
    responses={403: {"description": "Forbidden"}},
)


@router.get("/stats")
async def admin_stats() -> dict[str, int]:
    return {"total_users": 10_000, "active_today": 1_200}


@router.delete("/users/{user_id}", status_code=204)
async def delete_user(user_id: int) -> None:
    await hard_delete_user(user_id)
```

### 6.6 Direct Request Access

```python
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI()


@app.post("/webhook")
async def webhook(request: Request) -> JSONResponse:
    # Read raw bytes — useful for HMAC signature verification
    raw_body: bytes = await request.body()
    signature = request.headers.get("X-Signature-256", "")
    if not verify_signature(raw_body, signature):
        return JSONResponse(status_code=401, content={"detail": "invalid signature"})

    payload = await request.json()
    # request.state holds per-request data set by middleware
    tenant_id: str = request.state.tenant_id  # set by TenantMiddleware
    await process_webhook(payload, tenant_id)
    return JSONResponse(status_code=202, content={"status": "accepted"})
```

### 6.7 BackgroundTasks

```python
from fastapi import FastAPI, BackgroundTasks

app = FastAPI()


def send_welcome_email(email: str, username: str) -> None:
    # Blocking SMTP call: safe here because Starlette runs a plain def task in
    # the thread pool, after the response is sent. An async def task would run on
    # the event loop, and a blocking call in it would stall every request.
    # For true CPU-bound or long-running tasks, use Celery/ARQ instead.
    smtp_client.send(to=email, subject=f"Welcome {username}", body="...")


@app.post("/users", status_code=201)
async def create_user(
    payload: CreateUserRequest,
    background_tasks: BackgroundTasks,
) -> dict[str, str]:
    user = await insert_user(payload)
    # Queues the task — does NOT start it yet
    background_tasks.add_task(send_welcome_email, user.email, user.username)
    # Response is sent first; then send_welcome_email runs
    return {"id": str(user.id), "status": "created"}
```

### 6.8 Custom Response Classes

```python
import io
from fastapi import FastAPI
from fastapi.responses import (
    StreamingResponse,
    FileResponse,
    RedirectResponse,
    HTMLResponse,
)

app = FastAPI()


@app.get("/export/csv")
async def export_csv() -> StreamingResponse:
    async def generate():
        yield "id,name\n"
        async for row in fetch_all_users_cursor():
            yield f"{row.id},{row.name}\n"

    return StreamingResponse(
        generate(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=users.csv"},
    )


@app.get("/download/{filename}")
async def download_file(filename: str) -> FileResponse:
    path = f"/data/files/{filename}"
    return FileResponse(path, filename=filename)


@app.get("/old-path")
async def legacy_redirect() -> RedirectResponse:
    return RedirectResponse(url="/new-path", status_code=301)


@app.get("/health-ui", response_class=HTMLResponse)
async def health_ui() -> str:
    return "<html><body><h1>OK</h1></body></html>"
```

### 6.9 Serving a built SPA with `app.frontend()` [FastAPI 0.138+]

`app.frontend()` (or `router.frontend()`) serves the output of `npm run build` and replaces a
`StaticFiles` mount plus a hand-written `index.html` catch-all route:

```python
from fastapi import FastAPI

app = FastAPI()
app.include_router(api_router, prefix="/api")
app.frontend("/", directory="dist")    # /assets/app.js -> dist/assets/app.js
```

- **Fallback.** The default `fallback="auto"` serves `404.html` with status 404 if the directory
  has one; otherwise it serves `index.html` for unknown paths so client-side routing (React Router,
  Vue, Angular) works on a hard refresh. The fallback answers only `GET`/`HEAD` requests whose
  `Accept` includes `text/html`, so a missing `.js` or `.css` file still returns 404.
- **Dependencies.** App, router, and `include_router()` dependencies run for frontend responses
  too, so a cookie-auth dependency on the router protects the frontend; HTTP middleware applies.
- **`check_dir="auto"`** (0.141.0+, the default). When `FASTAPI_ENV=development` (which
  `fastapi dev` sets) a missing `dist/` only logs a warning, so the backend starts before the first
  frontend build; in any other environment app creation raises, so a deploy without the build
  fails at startup instead of on the first page load.
- It serves static build output only; it does not run server-side rendering.

### 6.10 How `include_router()` stores a router [FastAPI 0.137+]

FastAPI 0.137.0 (2026-06-14, PR #15745) changed `include_router()` from copying routes to
keeping the router. Before it, `app.include_router(users)` rebuilt every `APIRoute` in `users`
with the prefix, tags and dependencies applied, and appended the copies to the app's flat route
list. A route registered on `users` after that call existed only on `users` and returned 404.
Since 0.137, the include adds one `_IncludedRouter` node that holds a reference to the original
router plus the include-time options (prefix, tags, dependencies, `strict_content_type`):

```
  FastAPI <= 0.136: app.routes is a flat list of copies
    /openapi.json  /docs  /docs/oauth2-redirect  /redoc
    APIRoute /v1/users/me                 copied at include time
    (GET /v1/users/{uid} added later -> never copied -> 404)

  FastAPI >= 0.137: app.routes is a tree of references
    /openapi.json  /docs  /docs/oauth2-redirect  /redoc
    _IncludedRouter(prefix="/v1") ------> v1 (APIRouter)
                                           +-- _IncludedRouter(prefix="/users") --> users
                                                                                     +-- /me
                                                                                     +-- /{uid}
```

*The same app before and after 0.137: the copy is a snapshot taken at include time, while the
reference sees every route the sub-router gets later.*

<!-- clip late-route-reaches-the-reference-not-the-copy -->

Each `APIRouter` keeps a version counter that goes up when a route is added. An
`_IncludedRouter` caches the effective routes (prefix and options applied) and rebuilds the
cache when the counter has changed, so the per-request cost stays a lookup and a late route
shows up on the next request.

Effects to plan for on upgrade:

- **Late registration works.** Plugins that add routes after the app is assembled no longer
  need to run before `include_router()`.
- **`router.routes` is a tree.** Code that walks `app.routes` and expects only `APIRoute`
  objects sees `_IncludedRouter` nodes instead, and filtering on `isinstance(r, APIRoute)`
  returns an empty list for a fully modular app (Pitfall 5). The release notes call
  `router.routes` an internal detail. `fastapi.routing.iter_route_contexts(app.routes)`
  [0.137.2+] walks the tree and yields one `RouteContext` per route, whose `path_format` and
  `dependencies` include every prefix and include-level dependency (0.143.1 fixed the
  included-route metadata, so pin at least that).
- **The original route keeps its own path.** `request.scope["route"]` is the `APIRoute` object
  as declared, so for `GET /v1/users/3` its `.path` is `/users/{uid}`, without the `/v1`
  include prefix. Metrics or logs that label requests with that attribute merge `/v1` and `/v2`
  traffic into one series; check the labels in a test after upgrading.
- **OpenAPI is unchanged.** `app.openapi()["paths"]` still lists every route in the schema
  with its full path.
- **Router subclasses.** Because instances survive, `APIRouter` subclasses can override the new
  `matches()` and `handle()` methods (for header-based versioning, for example). The release
  notes mark this as alpha and undocumented.

---

## 7. Real-World Examples

### 7.1 GitHub Copilot API Gateway Pattern

GitHub's Copilot backend exposes language-completion endpoints through routers scoped to model
versions. Each router has authentication and rate-limiting dependencies attached at the router
level, not per-handler. This means adding a new model version router inherits the full auth stack
automatically. The `response_model` includes `usage` fields (prompt_tokens, completion_tokens)
which are serialised from the raw model output object — FastAPI's field filtering prevents
internal cost-tracking fields from leaking to clients.

### 7.2 Stripe-style Webhook Endpoint

Stripe-style APIs require raw body access to verify HMAC-SHA256 signatures before parsing JSON.
FastAPI's `Request.body()` returns the raw bytes, but there is a caveat: Starlette caches the
body on the `Request` object after the first read, and FastAPI reads a JSON body through that
same object, so a Pydantic body argument and a raw `await request.body()` call in the same handler
do not conflict. But validation then runs before the signature check. In practice,
webhook handlers use `Request` directly and skip the Pydantic body declaration.

### 7.3 Cursor-Paginated List Endpoints (Notion, Linear)

Tools like Notion and Linear use cursor-based pagination. In FastAPI, this maps naturally to a
query parameter `cursor: str | None = None` plus a `limit: int = Query(default=20, le=100)`.
The response model includes a `next_cursor: str | None` field. The cursor is typically a
base64-encoded compound key — FastAPI validates it as a plain `str`, and the service layer
decodes and verifies it.

### 7.4 Multi-Part Form Upload (Hugging Face Hub)

Hugging Face Hub's model upload API accepts multipart form data with both a JSON metadata field
and binary file chunks. FastAPI handles this with `Form(...)` for metadata fields and
`UploadFile` for the binary parts. File objects are streamed via `SpooledTemporaryFile` —
FastAPI does not load the entire file into memory, which matters for 4 GB model weights.

---

## 8. Tradeoffs

| Approach | Pros | Cons | Best for |
|---|---|---|---|
| Handler-level `Depends` | Explicit per-endpoint | Repetitive for large routers | 1-2 routes needing a dep |
| Router-level `dependencies=[]` | DRY; centrally enforceable | Harder to see deps per route | Auth/rate-limit on groups |
| `response_model=` | Auto-serialise + filter | Extra Pydantic pass (~0.05 ms) | Public APIs with sensitive fields |
| Return `dict` (no model) | Zero overhead | No filtering; no schema | Internal/debug endpoints |
| `StreamingResponse` | Low memory for large payloads | No `response_model` support | CSV export, large files |
| `BackgroundTasks` | Simple; no extra infrastructure | Shares the event loop and the thread pool; not durable | Lightweight fire-and-forget |
| Celery/ARQ for background | Durable; retryable | Requires broker (Redis/RabbitMQ) | Long-running jobs |
| `Request` body access | Full control; HMAC verify | Bypasses Pydantic validation | Webhook signature check |
| `Annotated` constraints | Clean type signatures | Slightly more verbose | All production endpoints |

---

## 9. When to Use / When NOT to Use

### When to use

- Use `response_model` on any endpoint that returns user data — it is a security filter, not
  just documentation.
- Use `APIRouter` whenever you have more than 3 routes sharing a prefix or a common dependency.
- Use `StreamingResponse` for any response larger than 10 MB (CSV exports, video streams).
- Use `BackgroundTasks` for lightweight post-response work: sending a welcome email, writing
  an audit log, invalidating a cache key. Runs in under 100 ms typically.
- Use `Annotated` with `Path`/`Query`/`Header` constraints for all public-facing parameters —
  it prevents a whole class of validation bugs from ever reaching service logic.
- Use `include_in_schema=False` for internal health-check and debug endpoints that should not
  appear in the OpenAPI UI.

### When NOT to use

- Do not use `BackgroundTasks` for tasks that must survive a process restart, take longer than
  a few seconds, or require retries. Use Celery, ARQ, or a task queue instead.
- Do not return raw ORM objects without a `response_model` — SQLAlchemy models may expose
  lazy-loaded relationships and internal fields.
- Do not put business logic directly in route handlers — keep handlers thin. The handler's job
  is to extract, validate, delegate to a service, and format the response.
- Do not declare a Pydantic body parameter on a handler that verifies a signature. Both reads work
  (§7.2), but the unverified body is parsed first. Verify the raw bytes, then parse them yourself.
- Do not define parameterised routes before specific routes sharing the same prefix — FastAPI
  matches in declaration order and the parameterised route will shadow the specific one.

---

## 10. Common Pitfalls

### Pitfall 1: Route Ordering — Specific Route Shadowed by Parameterised Route

```python
# BROKEN: /users/me is shadowed — FastAPI matches /users/{user_id} first
# because it is declared first. "me" matches user_id as a str.
# get_me() is never called.

@app.get("/users/{user_id}")
async def get_user(user_id: str) -> dict:
    return {"user_id": user_id}

@app.get("/users/me")   # Dead code — unreachable
async def get_me() -> dict:
    return {"user": "current"}
```

```python
# FIX: Declare the specific route BEFORE the parameterised route.
# FastAPI evaluates routes in registration order.

@app.get("/users/me")           # Registered first — matched first
async def get_me() -> dict:
    return {"user": "current"}

@app.get("/users/{user_id}")    # Only matches if /users/me did not match
async def get_user(user_id: int) -> dict:  # Also changed to int for type safety
    return {"user_id": user_id}
```

The same shadowing hits a `StaticFiles` mount at `/` or an SPA catch-all `/{path:path}` registered
before the API routers. `app.frontend()` (§6.9) is exempt: FastAPI checks every path operation
first and consults frontend routes only when none matched, whatever the registration order.

### Pitfall 2: Blocking I/O in an Async Handler

```python
import time
import httpx

# BROKEN: time.sleep() blocks the entire event loop for 2 seconds.
# During those 2 seconds, NO other request can be processed by this worker.
# Under 100 concurrent requests at 50 req/s, uvicorn's single event loop
# can handle ~20k req/s, but a 2-second block reduces effective throughput
# to ~0.5 req/s for the duration.

@app.get("/slow")
async def slow_endpoint() -> dict:
    time.sleep(2)                        # WRONG: blocks event loop
    result = httpx.get("http://api/data")  # WRONG: sync HTTP in async handler
    return {"result": result.json()}
```

```python
import asyncio
import httpx

# FIX: Use async equivalents. asyncio.sleep() yields to the event loop.
# httpx.AsyncClient makes non-blocking HTTP requests.

@app.get("/slow")
async def slow_endpoint() -> dict:
    await asyncio.sleep(2)               # Yields — other requests proceed
    async with httpx.AsyncClient() as client:
        response = await client.get("http://api/data")
    return {"result": response.json()}
```

#### Decoding the "~20k req/s to ~0.5 req/s" collapse

The comment's numbers are not hyperbole; they are division. A blocked event loop is a loop of
size one:

```
blocked worker throughput = 1 request / block_seconds

collapse_factor = normal_throughput / blocked_throughput

backlog after t seconds = arrival_rate x t     (nothing drains while blocked)
```

**The idea behind it.** "While one handler sits in `time.sleep(2)`, the worker is a single-file
queue that retires exactly one request every two seconds — everything else just piles up."
The event loop is cooperative: it can only switch tasks at an `await`, and `time.sleep` never
offers one, so concurrency drops from thousands to literally one.

<!-- clip event-loop-freeze -->

| Symbol | What it is |
|--------|------------|
| `block_seconds` | How long the blocking call holds the loop — `2` for `time.sleep(2)` |
| `normal_throughput` | `~20,000` req/s, the healthy single-worker figure from Section 11 |
| `blocked_throughput` | `1 / block_seconds`. Requests retired per second while blocked |
| `collapse_factor` | How many times worse the blocked path is. The headline number |
| `arrival_rate` | Requests per second still arriving — the block does not slow the clients |
| `backlog` | Requests queued and unserved. Grows linearly for the whole block |

**Walk one example.** `time.sleep(2)` on a worker that normally does `~20,000` req/s:

```
  blocked throughput   =  1 / 2         =    0.5 req/s     (matches the comment)
  collapse factor      =  20,000 / 0.5  =   40,000x

  Requests that WOULD have been served during those 2 seconds:
      20,000 req/s x 2 s = 40,000 requests
  Requests actually served during those 2 seconds:
      1
  Requests stranded:  40,000 - 1 = 39,999

  With the 50 req/s arrival rate in the comment instead:
      backlog after 2 s = 50 x 2 = 100 requests queued behind ONE sleeping handler
      the 100 concurrent clients in the comment are, all of them, waiting

  After the FIX (await asyncio.sleep(2)):
      the loop yields at the await, all 100 requests progress concurrently,
      total wall time ~2 s for the whole batch instead of 2 s each.
```

**Why one blocking line is worse than a slow endpoint.** A genuinely slow *async* endpoint costs
only its own latency; other routes keep flowing. A blocking call costs the worker's entire
throughput for the duration — `/health` stops answering too, so Kubernetes readiness probes
fail and the pod gets cycled. That is why the sync-vs-async choice in Section 5.4 is a
blast-radius decision, not a style preference: `def` confines the block to one of 40 threads,
`async def` with a blocking call inside takes down everything.

### Pitfall 3: Duplicate Path Parameter Names (Router + Handler)

```python
# BROKEN: Router has prefix="/orgs/{org_id}" and the handler also declares
# org_id. FastAPI raises a duplicate-parameter error at startup because
# the same name appears twice in the resolved path.

router = APIRouter(prefix="/orgs/{org_id}")

@router.get("/members/{org_id}")  # WRONG: org_id already in router prefix
async def get_member(org_id: int) -> dict:
    ...
```

```python
# FIX: Use distinct names at each level.

router = APIRouter(prefix="/orgs/{org_id}")

@router.get("/members/{member_id}")   # Different name
async def get_member(org_id: int, member_id: int) -> dict:
    # Both org_id and member_id are extracted from the resolved path
    # /orgs/{org_id}/members/{member_id}
    return {"org": org_id, "member": member_id}
```

### Pitfall 4: Missing `await` on `request.body()` Causing Empty Bytes

```python
# BROKEN: body() is a coroutine. Without await, raw_body is a coroutine object,
# not bytes. HMAC verification will always fail silently.

@app.post("/webhook")
async def webhook(request: Request) -> dict:
    raw_body = request.body()          # WRONG: coroutine, not bytes
    sig = request.headers.get("X-Sig")
    if not hmac_verify(raw_body, sig): # always False
        raise HTTPException(401)
    ...
```

```python
# FIX: Always await async methods on Request.

@app.post("/webhook")
async def webhook(request: Request) -> dict:
    raw_body: bytes = await request.body()  # correct
    sig = request.headers.get("X-Sig", "")
    if not hmac_verify(raw_body, sig):
        raise HTTPException(status_code=401, detail="invalid signature")
    payload = await request.json()
    return {"status": "ok"}
```

### Pitfall 5: Walking `app.routes` as a flat list [FastAPI 0.137+]

```python
# BROKEN on FastAPI 0.137+: every APIRoute sits inside an _IncludedRouter node,
# so a modular app yields [] and the startup check passes with nothing checked.
from fastapi.routing import APIRoute

def assert_all_routes_authenticated(app: FastAPI) -> None:
    for route in app.routes:
        if isinstance(route, APIRoute) and not route.dependencies:
            raise RuntimeError(f"{route.path} has no auth dependency")
```

```python
# FIX (FastAPI 0.143.1+): iter_route_contexts walks the tree and returns each
# route with its effective path and the dependencies inherited from includes.
from fastapi.routing import APIRoute, iter_route_contexts

def assert_all_routes_authenticated(app: FastAPI) -> None:
    for ctx in iter_route_contexts(app.routes):
        if isinstance(ctx.original_route, APIRoute) and not ctx.dependencies:
            raise RuntimeError(f"{ctx.path_format} has no auth dependency")
```

The broken check fails silently: an empty loop raises nothing. Reading `ctx.original_route`
alone is a second trap, because the declared route carries only its own dependencies; an auth
dependency set on `APIRouter(prefix="/v1", dependencies=[...])` appears in `ctx.dependencies`
and not in `ctx.original_route.dependencies`.

---

## 11. Technologies & Tools

| Tool / Framework | Routing Style | Validation | Auto Docs | Async Native | Notes |
|---|---|---|---|---|---|
| FastAPI | Decorator + type hints | Pydantic v2 | OpenAPI 3.1 (Swagger + ReDoc) | Yes | ~20k req/s single worker; 0.3–0.5 ms overhead |
| Flask | Decorator + `@app.route` | Manual / marshmallow | Requires flask-apispec | No (Quart for async) | Mature; larger ecosystem; no built-in validation |
| Django REST Framework | `ViewSet` + `Router` | Serializers | Browsable API; DRF-Spectacular | No (WSGI) | Best for teams already on Django |
| Litestar | Decorator + type hints | Attrs / Pydantic | OpenAPI 3.1 | Yes | msgspec-first serialization; its own benchmarks page declines a fastest-framework claim; smaller community |
| Starlette | Decorator (manual) | None built-in | None | Yes | FastAPI is built on this; use directly for ultra-low overhead |
| aiohttp | `@routes.get` | None built-in | None | Yes | Older async framework; no automatic docs |
| Falcon | `responder` class | None | None | Yes (ASGI since 3.0; also WSGI) | Extremely low overhead; used by PayPal at scale |

---

## 12. Interview Questions with Answers

**Q1: How does FastAPI determine which function argument gets its value from which HTTP parameter source?**
**Short:** FastAPI infers each parameter's source from the function signature once at startup, not per request.

FastAPI inspects the function signature at startup using Python's `inspect.signature`. Arguments
whose names appear in the path template (e.g., `{user_id}`) are path parameters. Arguments with
a Pydantic `BaseModel` type are treated as JSON body. All others are query parameters by default.
You override the default with `Annotated[T, Header()]`, `Annotated[T, Cookie()]`, etc.
The key practical point is that FastAPI resolves this once at startup, not on every request, so
the per-request cost is just extraction and validation — not reflection.

**Q2: What is the difference between setting a dependency in `APIRouter(dependencies=[...])` vs in each handler's signature?**
**Short:** Router-level dependencies run for side effects only, while handler-level ones inject their return value.

Router-level dependencies run for every route in that router but are not injected into the handler
as arguments — they are evaluated purely for side effects (auth check, rate limit, logging).
Handler-level dependencies are injected as arguments and their return value is available inside
the handler. Use router-level for cross-cutting concerns; handler-level when the dependency's
return value is needed. You can mix both: router-level auth + handler-level database session.

**Q3: Why does `response_model` matter for security?**
**Short:** response_model strips any field not declared on it, preventing accidental leakage of internal data.

`response_model` instructs FastAPI to serialise the return value through that Pydantic model,
which means only fields declared on the model are included in the response. If a handler returns
a SQLAlchemy `User` ORM object that has a `password_hash` field and the `response_model=UserOut`
does not include `password_hash`, it is stripped automatically. Without `response_model`, all
fields of the returned object are serialised, potentially leaking internal data.

**Q4: What happens when you define a sync `def` route in FastAPI?**
**Short:** It is dispatched to anyio's thread pool via run_in_threadpool, which has a process-wide default of 40 tokens.

FastAPI inspects the handler at startup and, if it is a plain `def`, dispatches it through
Starlette's `run_in_threadpool`, which calls `anyio.to_thread.run_sync`. The bound is anyio's
default `CapacityLimiter` of **40 tokens** — process-wide, shared by every sync route,
sync dependency and `run_in_threadpool` call in the app, and **independent of CPU count**. So
a sync route may block safely without stalling the event loop, but only 40 can be in flight at
once; the 41st waits for a token while the event loop stays free.

The number people usually reach for here, `min(32, os.cpu_count() + 4)`, is the default for
`concurrent.futures.ThreadPoolExecutor` and is **not** the path a `def` handler takes — quoting
it is the most common wrong answer to this question. Raise the real limit with
`anyio.to_thread.current_default_thread_limiter().total_tokens = N` at startup, and remember
that a sync route holding a token for 500 ms caps the endpoint at 40 / 0.5 = 80 requests/second
per worker process. Four workers have four pools, so together they reach 320.

**Q5: How does `BackgroundTasks` differ from `asyncio.create_task`?**
**Short:** BackgroundTasks runs after the response is sent, while create_task starts immediately on the event loop.

`BackgroundTasks` (Starlette) queues callables that Starlette runs after the HTTP response is
fully sent. It integrates with the ASGI lifecycle — cleanup dependencies (yield deps) are torn
down only after background tasks complete. `asyncio.create_task` schedules a coroutine
immediately on the event loop, before the response is sent, and is not aware of the request
lifecycle. For tasks that must not block the response and are lightweight, use `BackgroundTasks`.
For fire-and-forget coroutines that start immediately, use `create_task`. For durable tasks,
use Celery or ARQ.

**Q6: What is the route ordering rule in FastAPI and why does it exist?**
**Short:** FastAPI matches routes in registration order, so specific paths must be registered before parameterized ones.

FastAPI inherits Starlette's router which matches routes in registration order — first match wins.
If you register `GET /users/{user_id}` before `GET /users/me`, the string "me" matches
`{user_id}` as a path parameter and `get_me()` is never called. The fix is to always register
specific (non-parameterised) routes before parameterised ones with overlapping prefixes. This is
a static router — there is no specificity scoring unlike some other frameworks.

**Q7: On FastAPI 0.137+, what happens to a route added to a router after `include_router()` was already called?**
**Short:** It is served, because include_router() keeps a reference to the router instead of copying its routes at include time.

Up to FastAPI 0.136, `include_router()` copied each `APIRoute` from the sub-router into the
parent at call time, so a route registered afterwards stayed on the sub-router only and the app
answered 404 for it, with no error at startup. FastAPI 0.137.0 (2026-06-14) stores an
`_IncludedRouter` node that points at the original router; the node rebuilds its cached
effective routes when the sub-router's version counter changes, so the late route is served on
the next request. The same change means a parent can include an empty sub-router and fill it
later. The old advice "include routers last" still reads well, but it is no longer needed for
correctness on 0.137+.

**Q8: Why does a startup check that loops over `app.routes` looking for `APIRoute` objects find nothing on FastAPI 0.137+?**
**Short:** Since 0.137 app.routes is a tree whose included routers appear as _IncludedRouter nodes, so a flat isinstance(APIRoute) filter skips them all.

FastAPI 0.137.0 turned `router.routes` from a flat list of copied `APIRoute` objects into a tree:
each `include_router()` call adds one `_IncludedRouter` node wrapping the original router. A
loop such as `[r for r in app.routes if isinstance(r, APIRoute)]` now returns only the routes
declared directly on `app`, which in a modular app is none, so an audit that raises on a
missing auth dependency silently checks nothing. The release notes call `router.routes` an
internal detail. Walk the tree with `fastapi.routing.iter_route_contexts(app.routes)`
(0.137.2+, metadata fixed in 0.143.1): each `RouteContext` has the effective `path_format`
(`/v1/users/{uid}`) and the merged `dependencies`, while the wrapped `original_route` keeps only
what was declared on it.

**Q9: How do you return a 201 status code for a `POST` endpoint?**
**Short:** Set status_code=201 in the route decorator, or override it dynamically via the injected Response object.

Set `status_code=201` in the decorator: `@app.post("/users", status_code=201)`. This is the
default HTTP status for that endpoint. You can still override it dynamically by returning a
`Response` subclass with an explicit `status_code` argument. If you need to return a different
status on some code paths, inject `Response` as a parameter and set `response.status_code`.

**Q10: What is `include_in_schema=False` used for and when would you set it?**
**Short:** include_in_schema=False hides a working route from the OpenAPI docs without disabling it.

`include_in_schema=False` prevents the route from appearing in the OpenAPI JSON and the Swagger
UI. Use it for: internal health-check endpoints that should not be documented publicly, debug or
introspection endpoints, and endpoints that internal load balancers call but external clients
should not know about. The route still functions — it just does not appear in `/openapi.json`.

**Q11: How do you accept a list of query parameters (e.g., `?tags=a&tags=b`)?**
**Short:** Declare the parameter as list[str] with Query() so FastAPI collects every repeated query value.

Declare the parameter as `list[str]` with a `Query` annotation:
`tags: Annotated[list[str], Query()] = []`. FastAPI collects all values for the `tags` key
from the query string and coerces them into a list. Without `Query()`, FastAPI reads a `list`
parameter from the JSON body, so the query values are ignored and the handler gets the default.

**Q12: How do you handle file uploads in FastAPI?**
**Short:** UploadFile combined with File() spools large uploads to disk while keeping small ones in memory.

Use `UploadFile` as the parameter type, combined with `File()`:
`file: Annotated[UploadFile, File()]`. `UploadFile` wraps a `SpooledTemporaryFile` — small
files are kept in memory (default threshold 1 MB), larger files are spooled to disk. Read the
content with `await file.read()` or stream it with `file.file`. For multipart forms mixing
files and JSON fields, use `Form()` for text fields and `UploadFile` for files. You cannot
mix a Pydantic body model with `File()`/`Form()` in the same handler — use `Form()` for each
field individually.

**Q13: What is the purpose of `Annotated` in parameter declarations?**
**Short:** Annotated separates a parameter's base type from FastAPI's validation and source metadata.

`Annotated[T, metadata]` ([3.9]) separates the base type from validation metadata. FastAPI reads
the metadata argument (`Path(...)`, `Query(...)`, etc.) to determine: the parameter source,
validation constraints (`ge`, `le`, `min_length`, `regex`), aliases, deprecation flags, and
OpenAPI descriptions. The type checker only sees `T`, so `Annotated[int, Path(ge=1)]` is treated
as `int` by mypy/pyright. This keeps type annotations valid for static analysis while giving
FastAPI rich runtime metadata.

**Q14: How do you customise the `operationId` in the OpenAPI schema?**
**Short:** Pass operation_id to the route decorator to control the generated client SDK method name.

Pass `operation_id="my_custom_id"` to the decorator: `@app.get("/users", operation_id="listUsers")`.
By default FastAPI generates the operation ID from the function name and HTTP method, which
produces IDs like `get_user_users__user_id__get`. Custom operation IDs matter when generating
client SDKs — the operation ID becomes the generated method name. Many teams set
`generate_unique_id_function` on the `FastAPI` instance to control the naming strategy globally.

**Q15: When would you use `StreamingResponse` vs returning a Pydantic model?**
**Short:** Use StreamingResponse for incrementally generated or oversized bodies that can't fit in memory at once.

Use `StreamingResponse` when the response body is generated incrementally (database cursor,
file read, LLM token stream) or when the full content would be too large to hold in memory
simultaneously. A 1 GB CSV file exported row by row via an async generator uses constant
memory (~4 KB per yield). Pydantic model responses require the entire object to be in memory
to serialise. `StreamingResponse` cannot use `response_model` — serialisation is your
responsibility inside the generator.

**Q16: How does FastAPI handle the conversion of header names?**
**Short:** Header() automatically converts a parameter's underscores to hyphens when looking up the HTTP header.

HTTP headers use hyphen-separated names (`X-Request-Id`), but Python identifiers use underscores.
`Header()` automatically converts underscores in the parameter name to hyphens when looking up
the header. So `x_request_id: Annotated[str | None, Header()] = None` looks up `X-Request-Id`
in the request headers. You can disable this with `convert_underscores=False` in `Header()`.
This is a common source of `None` bugs when developers forget the conversion rule.

**Q17: What happens when an `APIRouter` prefix and a route path both declare a path parameter with the same name?**
**Short:** FastAPI raises a startup error when a router prefix and route path reuse the same path parameter name.

FastAPI raises a startup error because the resolved path would contain the same parameter name
twice, and it cannot determine which occurrence should populate the handler's argument. A router
mounted with `prefix="/orgs/{org_id}"` combined with a route decorated `@router.get("/members/{org_id}")`
resolves to `/orgs/{org_id}/members/{org_id}`, an ambiguous duplicate. Give the nested resource a
distinct parameter name, such as `{member_id}`, so both values are extractable independently.

**Q18: What is the difference between returning `RedirectResponse(url=..., status_code=301)` and the default `307`?**
**Short:** 307 preserves the original method and body on redirect, making it safer than 301 after POST or PUT.

`301 Moved Permanently` tells clients and caches the resource has moved for good, so browsers and
CDNs may cache the redirect and, historically, some clients silently rewrite a `POST` into a `GET`
on the follow-up request. `307 Temporary Redirect` (Starlette's default) explicitly preserves the
original HTTP method and body on the follow-up request and is never cached as permanent, making it
the safer default for redirects following a `POST` or `PUT`. Use `301` only for genuinely permanent
resource moves such as the legacy-to-new-path migration in this module's example.

---

## 13. Best Practices

**Declare response models on all public endpoints.**
Every endpoint accessible to external clients should have `response_model=SomeModel`. It acts
as both documentation and a security filter. Use separate `In` and `Out` models when the
create/update payload differs from the read payload.

**Use `Annotated` for all parameter metadata.**
Prefer `Annotated[int, Path(ge=1)]` over the older `user_id: int = Path(ge=1)` style. The
`Annotated` form is cleaner, works better with type checkers, and is the canonical style in
FastAPI 0.95+.

**Put specific routes before parameterised routes.**
Always verify route ordering when two routes share a prefix. A unit test that calls `GET /users/me`
and asserts the body of the current user will catch ordering bugs at development time. A check of the
status alone can miss one, because the parameterised route also answers 200 when its type is `str`.

**Keep handlers thin.**
A handler should: extract parameters, call a service function, return the result. Business logic,
database queries, and domain validations belong in a service or repository layer. This makes
handlers easy to test without standing up a full HTTP server.

**Use router-level dependencies for cross-cutting concerns.**
Authentication, tenant resolution, rate limiting — these should be on the router, not repeated
on every handler. This reduces the chance of accidentally omitting auth from a new endpoint.

**Mark deprecated endpoints, do not delete them.**
Set `deprecated=True` on the decorator. This appears in the OpenAPI UI and signals to client
teams without breaking existing callers. Remove only after confirming zero traffic.

**Set `operation_id` for SDK-generated clients.**
If you generate TypeScript or Python clients from your OpenAPI spec, set explicit `operation_id`
values. Auto-generated IDs like `read_user_users__user_id__get` are ugly function names in
generated SDKs.

**For large file uploads, stream to object storage.**
Do not buffer large uploads in memory with `await file.read()`. Pipe `file.file` (the raw file
object) directly to S3 via `boto3.upload_fileobj` or stream to disk. Above 10 MB,
`UploadFile.read()` can cause memory pressure on small instances.

**Use `include_in_schema=False` for ops endpoints.**
Internal endpoints (readiness probe, metrics scrape, debug info) should not clutter the developer
docs. Hide them with `include_in_schema=False` on the route or on the router.

---

## 14. Case Study

### Scenario: Multi-Tenant REST API with Versioned Routing

An e-commerce SaaS platform needs to expose a REST API that:
- Supports two API versions: v1 (legacy) and v2 (current)
- Requires JWT authentication on all `/api/` routes
- Allows tenant context to be injected from a subdomain header
- Exports order data as a CSV stream for large datasets
- Sends a confirmation email asynchronously after order creation

### Architecture

Both API versions share the same domain and mount under the same app, each behind its own
JWT-gated router; only `v2_router`'s `create_order` handler queues the confirmation email.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    App@{ icon: "logos:fastapi", form: "square", label: "FastAPI app", pos: "b", h: 44 } --> V1("v1_router<br/>prefix=/api/v1<br/>deps=jwt_auth")
    App --> V2("v2_router<br/>prefix=/api/v2<br/>deps=jwt_auth")
    App --> Health("health_router<br/>no prefix<br/>not in the API schema")

    V1 --> V1Routes(["Order endpoints<br/>/orders (GET, POST)<br/>/orders/{id} (GET)<br/>/orders/export"])
    V2 --> V2Routes(["Order endpoints<br/>/orders (GET, POST)<br/>/orders/{id} (GET)<br/>/orders/export (CSV stream)"])
    V2Routes -.->|"on order create"| BGTask(["BackgroundTask:<br/>send_confirmation_email"])

    class V1,V2 mathOp
    class Health base
    class V1Routes,V2Routes req
    class BGTask train
```

### Implementation

```python
# app/main.py
from fastapi import FastAPI
from app.routers import v1_orders, v2_orders, health

app = FastAPI(title="Commerce API", version="2.0.0")

app.include_router(health.router)
app.include_router(v1_orders.router)
app.include_router(v2_orders.router)
```

```python
# app/routers/v2_orders.py
from typing import Annotated
from fastapi import APIRouter, Depends, Path, Query, BackgroundTasks, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from app.auth import get_current_user
from app.services import order_service
from app.tasks import send_confirmation_email


class OrderIn(BaseModel):
    product_id: int
    quantity: Annotated[int, Field(ge=1)] = 1
    notes: str | None = None


class OrderOut(BaseModel):
    id: int
    product_id: int
    quantity: int
    status: str
    created_at: str


router = APIRouter(
    prefix="/api/v2/orders",
    tags=["orders-v2"],
    dependencies=[Depends(get_current_user)],  # JWT auth on ALL routes
    responses={401: {"description": "Unauthorized"}},
)


# IMPORTANT: /export must be declared BEFORE /{order_id} to avoid shadowing
@router.get("/export")
async def export_orders_csv(
    status_filter: Annotated[str | None, Query(alias="status")] = None,
) -> StreamingResponse:
    async def generate_csv():
        yield "id,product_id,quantity,status,created_at\n"
        async for order in order_service.stream_all(status=status_filter):
            yield f"{order.id},{order.product_id},{order.quantity},{order.status},{order.created_at}\n"

    return StreamingResponse(
        generate_csv(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=orders.csv"},
    )


@router.get("/{order_id}", response_model=OrderOut)
async def get_order(
    order_id: Annotated[int, Path(ge=1)],
) -> OrderOut:
    order = await order_service.get(order_id)
    if order is None:
        raise HTTPException(status_code=404, detail=f"Order {order_id} not found")
    return order


@router.post("", response_model=OrderOut, status_code=201)
async def create_order(
    payload: OrderIn,
    background_tasks: BackgroundTasks,
    current_user: Annotated[dict, Depends(get_current_user)],
) -> OrderOut:
    order = await order_service.create(
        product_id=payload.product_id,
        quantity=payload.quantity,
        user_id=current_user["sub"],
    )
    background_tasks.add_task(
        send_confirmation_email,
        to=current_user["email"],
        order_id=order.id,
    )
    return order
```

### BROKEN → FIX in Route Registration

```python
# BROKEN: /export is registered after /{order_id}.
# GET /api/v2/orders/export matches order_id="export" — FastAPI tries
# to call get_order(order_id="export"), Pydantic coercion of "export"
# to int fails, returns 422 Unprocessable Entity instead of CSV.

@router.get("/{order_id}", response_model=OrderOut)
async def get_order(order_id: Annotated[int, Path(ge=1)]) -> OrderOut: ...

@router.get("/export")  # Never reached — shadowed by /{order_id} above
async def export_orders_csv() -> StreamingResponse: ...
```

```python
# FIX: Register /export FIRST. Specific literal routes always before
# parameterised ones with the same prefix.

@router.get("/export")               # Registered first — matched for /export
async def export_orders_csv() -> StreamingResponse: ...

@router.get("/{order_id}", response_model=OrderOut)  # Matched only if /export didn't
async def get_order(order_id: Annotated[int, Path(ge=1)]) -> OrderOut: ...
```

### Discussion Questions

1. How would you add rate limiting to only the `POST /orders` route without adding it to `GET`
   routes? (Answer: use handler-level `Depends(rate_limiter)` on the POST handler, rather than
   router-level.)

2. The `export_orders_csv` endpoint declares no authentication of its own. Its router has
   `dependencies=[Depends(get_current_user)]`, and that protects it. What would happen if you moved
   `export_orders_csv` to a separate router without copying the dependency? (Answer: the endpoint
   would be publicly accessible — any caller could stream all orders. This is a real production
   security bug pattern.)

3. `send_confirmation_email` is a regular `def`, so `BackgroundTasks` runs it in a thread. If
   `send_confirmation_email` takes 500 ms due to SMTP latency, does it block the next request?
   (Answer: no. Starlette's `BackgroundTask` runs a sync callable through `run_in_threadpool`
   after the response is sent, so the event loop stays free. It does hold one of the 40 anyio
   thread tokens for 500 ms, and sync routes share that pool, so a burst of 40 slow sends stalls
   every sync route. For SMTP at that latency, offload to Celery/ARQ.)
