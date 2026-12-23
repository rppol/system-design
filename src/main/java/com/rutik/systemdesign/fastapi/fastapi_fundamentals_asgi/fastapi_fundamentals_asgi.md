# FastAPI Fundamentals & ASGI

---

## 1. Concept Overview

FastAPI is a modern, high-performance Python web framework built on top of Starlette (the ASGI toolkit)
and Pydantic (the data validation library). It generates OpenAPI documentation automatically and
enforces request/response contracts through Python type annotations alone.

ASGI (Asynchronous Server Gateway Interface) is the spiritual successor to WSGI, designed to serve
asynchronous Python web applications. Where WSGI defines a synchronous callable interface between
a web server and a Python application, ASGI defines an asynchronous, bidirectional interface that
supports HTTP, WebSocket, and Server-Sent Events from a single protocol.

Key capabilities covered in this module:

- The ASGI 3 protocol: `scope`, `receive`, `send`
- How Starlette wraps raw ASGI into a routing framework
- How FastAPI layers automatic validation and serialization on top of Starlette
- Uvicorn as the production-grade ASGI server
- The `lifespan` context manager for startup and shutdown resource management
- Path parameter types and how FastAPI resolves them via reflection
- `response_model` and response class hierarchy
- Auto-generated OpenAPI/Swagger at `/docs` and `/openapi.json`

Cross-references:
- For dependency injection on top of ASGI, see `../dependency_injection_in_fastapi/dependency_injection_in_fastapi.md`
- For REST API design principles behind these endpoints, see `../../backend/rest_api_design/rest_api_design.md`

---

## 2. Intuition

> WSGI is a post office counter — one clerk handles one customer at a time, and the line grows.
> ASGI is a single barista managing ten espresso machines simultaneously — while one shot pulls,
> another order is taken, and a finished drink is handed off, all without hiring more staff.

**Mental model:** An ASGI application is a coroutine factory. Uvicorn accepts a TCP connection,
parses bytes into an HTTP scope dictionary, then calls `await app(scope, receive, send)`. The
`receive` coroutine yields incoming events (request body chunks). The `send` coroutine accepts
outgoing events (response start, response body). FastAPI sits entirely above this two-coroutine
handshake; it never sees raw sockets.

**Why it matters:** Python's GIL prevents true CPU parallelism per process, but I/O-bound work —
database queries, external HTTP calls, file reads — releases the GIL. ASGI lets a single-threaded
event loop handle thousands of concurrent I/O-bound requests that would stall a WSGI server blocked
waiting on each query to return.

**Key insight:** Uvicorn's event loop and ASGI's `receive`/`send` model mean that HTTP/1.1 keep-alive
connections, WebSocket upgrades, and long-lived Server-Sent Event streams all share the same transport
abstraction. FastAPI exposes this through `WebSocket`, `StreamingResponse`, and `EventSourceResponse`
without any protocol-level changes on the developer's part.

---

## 3. Core Principles

**Protocol-first design.** ASGI is a specification, not a library. Any server that implements the
spec (Uvicorn, Hypercorn, Daphne) can run any ASGI application (Starlette, Django Channels, Quart)
without glue code.

**Type annotations as the source of truth.** FastAPI reads the type hints on every route function
using `inspect.signature()` and `typing.get_type_hints()` at application startup, not at request
time. This single pass produces: the Pydantic validation schema, the OpenAPI parameter definitions,
and the response serialization rules.

**Composition over configuration.** Starlette composes middleware as a stack of nested ASGI
callables. FastAPI adds routers, dependency injection, and serialization on top without replacing
the middleware mechanism. You can always drop down to raw Starlette or even raw ASGI when needed.

**Fail fast, fail loudly.** A missing required path parameter or a wrong type raises a `422
Unprocessable Entity` with a structured JSON body listing every validation error. The server never
silently accepts malformed input.

**Zero-cost abstractions for synchronous handlers.** FastAPI runs `def` (synchronous) route handlers
in a thread pool executor so they do not block the event loop. `async def` handlers run directly on
the loop. You pay for thread overhead only when you opt in to synchronous code.

---

## 4. Types / Architectures / Strategies

### ASGI vs WSGI Comparison

| Dimension           | WSGI                                              | ASGI                                              |
|---------------------|---------------------------------------------------|---------------------------------------------------|
| Interface           | sync callable `app(environ, start_response)`      | async callable `app(scope, receive, send)`        |
| Concurrency model   | one thread/process per request                    | single event loop, many concurrent requests       |
| WebSocket support   | not supported natively                            | first-class (`scope["type"] == "websocket"`)      |
| Long-polling / SSE  | requires gevent/eventlet monkey-patching          | native streaming via `send` events                |
| Servers             | gunicorn, uWSGI, mod_wsgi                         | uvicorn, hypercorn, daphne                        |
| Python version      | 2.7+                                              | none in spec; 3.10+ via the servers               |
| Startup/shutdown    | no standard lifecycle hook                        | `lifespan` scope with startup/shutdown events     |
| Django support      | Django 1.0+ (primary interface)                   | Django 3.0+ (Channels or ASGI entry point)        |
| Flask support       | native                                            | Quart (async reimplementation)                    |

The ASGI specification itself names no Python floor — it only requires that applications be
`async`/`await` coroutines. The real floor comes from the implementations: Starlette 1.8.0
(2026-10-13) and later, SQLAlchemy 2.1 and pydantic-settings 2.16 all declare
`requires-python >= 3.11`, so 3.11 is the practical minimum for a FastAPI stack on current
releases. Python 3.10 reached end of life on 2026-10-01.

### Response Class Hierarchy

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    respBase("Response<br/>(base)")
    json("JSON<br/>JSONResponse")
    html("HTML<br/>HTMLResponse")
    plain("Plain text<br/>PlainTextResponse")
    redirect("Redirect<br/>RedirectResponse")
    file("File<br/>FileResponse")
    stream("Stream<br/>StreamingResponse")

    respBase -->|"default for<br/>dict / BaseModel"| json
    respBase -->|"text/html"| html
    respBase -->|"text/plain"| plain
    respBase -->|"307/301/302"| redirect
    respBase -->|"disk + Range<br/>header"| file
    respBase -->|"async gen;<br/>SSE / large"| stream

    class respBase base
    class json,html,plain,redirect,file,stream io
```

*All response types inherit from Starlette's base `Response`; FastAPI defaults to `JSONResponse` for dict/`BaseModel` returns unless `response_class` or a different return type selects another (§6.6).*

### Path Parameter Type Resolution

FastAPI maps Python built-in types and Pydantic types to OpenAPI schema types:

| Python annotation        | OpenAPI type  | Validation rule                          |
|--------------------------|---------------|------------------------------------------|
| `int`                    | integer       | must be a valid integer                  |
| `float`                  | number        | must be a valid float                    |
| `str`                    | string        | any string                               |
| `bool`                   | boolean       | `true`/`false`/`1`/`0`/`on`/`off`/`yes`/`no` |
| `UUID`                   | string/uuid   | any valid UUID (version not enforced)    |
| `Annotated[int, Path(ge=1)]` | integer  | integer >= 1                             |
| Pydantic `BaseModel`     | object        | full JSON schema from model              |

---

## 5. Architecture Diagrams

### Full ASGI Request Flow

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client<br/>browser / curl / httpx"])

    subgraph UV["Uvicorn"]
        loop("libuv / asyncio<br/>event loop")
        parser("HTTP parser<br/>httptools or h11:<br/>builds scope dict")
        loop --> parser
    end

    subgraph ST["Starlette"]
        mw("Middleware stack:<br/>CORS, GZip, etc.")
        router("Router:<br/>ordered regex match")
        mw --> router
    end

    subgraph FA["FastAPI"]
        dep("Dependency solver:<br/>DI graph per request")
        val("Pydantic validator:<br/>body / path / query")
        handler("async route<br/>handler runs")
        dep --> handler
        val --> handler
    end

    subgraph RS["Response Layer"]
        serialize("Pydantic v2<br/>serialization")
        respClass(["JSONResponse or<br/>StreamingResponse"])
        serialize --> respClass
    end

    clientDone(["Client receives<br/>response bytes"])

    client -->|"TCP bytes<br/>HTTP/1.1 or HTTP/2"| UV
    UV -->|"await app(scope, receive, send)"| ST
    ST --> FA
    FA -->|"return value or<br/>raise HTTPException"| RS
    RS -->|"send(response.start),<br/>send(response.body)"| clientDone

    class client,clientDone,respClass io
    class loop req
    class parser,mw,router,dep,val,serialize mathOp
    class handler train
```

*Each layer wraps the next: Uvicorn parses raw bytes into the ASGI `scope` dict, Starlette resolves middleware and routing, and FastAPI's dependency/validation pass hands off to the handler before the response is serialized and streamed back over the same connection.*

### Starlette Middleware Stack

Each middleware is an ASGI callable that receives the inner app as a constructor argument
and wraps it. The outermost middleware is called first on the way in and last on the way out.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    reqIn(["incoming<br/>request"])
    trusted("TrustedHostMiddleware")
    gzip("GZipMiddleware")
    cors("CORSMiddleware")
    router@{ icon: "logos:fastapi", form: "square", label: "FastAPI Router", pos: "b", h: 44 }
    respOut(["outgoing<br/>response"])

    reqIn --> trusted --> gzip --> cors --> router
    router -.->|"response"| cors
    cors -.->|"response"| gzip
    gzip -.->|"response"| trusted
    trusted -.->|"response"| respOut

    class reqIn,respOut io
    class trusted,gzip,cors mathOp
```

*Outgoing response flows back through the same chain in reverse order: the innermost middleware, closest to the router, is called first on the way out. `add_middleware` puts each new one outside the others, so the one added last (`TrustedHostMiddleware` here) is the outermost.*

### lifespan State Machine

```mermaid
stateDiagram-v2
    [*] --> Startup: process starts

    state "Lifespan Startup" as Startup
    Startup --> Running: yield db + model pool

    state "Running (serving HTTP)" as Running
    Running --> Shutdown: SIGTERM / SIGINT received

    state "Lifespan Shutdown" as Shutdown
    Shutdown --> [*]: process exits cleanly

    note right of Startup
        connect DB
        load ML model
        warm caches
    end note

    note right of Running
        request.state.db / .model<br/>available to every handler
    end note

    note right of Shutdown
        close DB pool
        flush buffers
        release GPU
    end note
```

*Starlette stores the `dict` yielded between startup and shutdown in the ASGI lifespan `state`, and the server shallow-copies it into each request's `request.state` for the entire `Running` period (`app.state` is not populated); the shutdown half only runs on graceful termination (SIGTERM/SIGINT), not `SIGKILL`.*

---

## 6. How It Works — Detailed Mechanics

### 6.1 The Raw ASGI 3 Interface

A minimal ASGI application that returns "Hello, ASGI" demonstrates the full protocol:

```python
# raw_asgi.py  — no FastAPI, no Starlette, pure ASGI 3
from collections.abc import Awaitable, Callable
from typing import Any

Scope = dict[str, Any]
Receive = Callable[[], Awaitable[dict[str, Any]]]
Send = Callable[[dict[str, Any]], Awaitable[None]]


async def app(scope: Scope, receive: Receive, send: Send) -> None:
    """Minimal ASGI 3 application."""
    assert scope["type"] == "http"

    # Drain the request body: it can come in several events
    more_body = True
    while more_body:
        event = await receive()
        more_body = event.get("more_body", False)

    body = b"Hello, ASGI"
    await send(
        {
            "type": "http.response.start",
            "status": 200,
            "headers": [
                (b"content-type", b"text/plain"),
                (b"content-length", str(len(body)).encode()),
            ],
        }
    )
    await send(
        {
            "type": "http.response.body",
            "body": body,
            "more_body": False,
        }
    )
```

Run with: `uvicorn raw_asgi:app --port 8000`

### 6.2 The HTTP Scope Dictionary

Uvicorn populates this dict before calling your application:

```python
scope = {
    "type": "http",                       # "http" | "websocket" | "lifespan"
    "asgi": {"version": "3.0"},
    "http_version": "1.1",               # "1.0" | "1.1" | "2"
    "method": "GET",
    "headers": [                         # list of (name, value) byte tuples
        (b"host", b"api.example.com"),
        (b"accept", b"application/json"),
    ],
    "path": "/items/42",
    "raw_path": b"/items/42",
    "query_string": b"limit=10&offset=0",
    "root_path": "",                     # set when deployed behind a prefix
    "scheme": "https",
    "server": ("127.0.0.1", 8000),
    "client": ("10.0.0.5", 54321),
    "extensions": {},
    "state": {},                         # populated by lifespan (see below)
}
```

### 6.3 The lifespan Context Manager (FastAPI 0.93+)

```python
# main.py
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import asyncpg
from fastapi import FastAPI, Request


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[dict]:
    """
    Runs at server startup (before first request) and on shutdown.
    Starlette stores the yielded dict in the ASGI lifespan state and the
    server shallow-copies it into every request's request.state.
    app.state is not populated.
    """
    # --- startup ---
    pool: asyncpg.Pool = await asyncpg.create_pool(
        dsn="postgresql://user:pass@localhost/mydb",
        min_size=5,
        max_size=20,
    )

    yield {"db": pool}         # copied into request.state on every request

    # --- shutdown (runs after yield when SIGTERM is received) ---
    await pool.close()


app = FastAPI(lifespan=lifespan)


@app.get("/users/{user_id}")
async def get_user(user_id: int, request: Request) -> dict:
    pool: asyncpg.Pool = request.state.db          # access pool from lifespan state
    row = await pool.fetchrow("SELECT * FROM users WHERE id = $1", user_id)
    if row is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="User not found")
    return dict(row)
```

### 6.3.1 Typed lifespan state [Starlette 0.52+]

The `dict` the lifespan yields is stored once; each request gets `request.state` built from a
**shallow copy** of it. Two rules follow, and both were measured on FastAPI 0.143.0 with
Starlette 1.7.0 (a lifespan yielding `{"counter": 0, "hits": []}`, two requests that each run
`request.state["counter"] += 1` and `request.state["hits"].append(1)`):

```
  lifespan dict (stored once)        request 1 copy            request 2 copy
  ---------------------------        --------------            --------------
  "counter" -> int 0                 "counter" -> 1  (rebound, local)    "counter" -> 1
  "hits"    -> list @0x7f..   <----  "hits" ------+             "hits" -----+
                                                  |                         |
                                   same list object, append on req 1 is seen on req 2
  observed: counter = 1, 1      hits = 1, 2
```

*Rebinding a key changes only that request's copy; mutating a shared object (a list, a pool, a
client) is visible to every later request and to every concurrent one.*

<!-- clip copy-keeps-the-number-and-shares-the-list -->

So the lifespan dict is the place for shared, long-lived objects (pools, clients, models) and
never for counters or per-request data. A mutable object stored there is shared across all
coroutines on the event loop, so it needs the same care as a module global.

Starlette 0.52.0 (2026-01-18) made `State` support dict-style access and made `Request`
generic over the state type, so in a plain Starlette app `request: Request[State]` with a
`TypedDict` gives `request.state["http_client"]` a real type. **In FastAPI, do not annotate a
route or dependency parameter as `Request[State]`.** FastAPI recognises the special `Request`
parameter with an `issubclass` check; `Request[State]` is a generic alias, not a class, so the
check fails, FastAPI tries to build a Pydantic field from it, and app import raises
`FastAPIError: Invalid args for response field!` (FastAPI 0.143.0). Keep the parameter as
`Request` and put the type on a dependency instead:

```python
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, TypedDict

import httpx
from fastapi import Depends, FastAPI, Request


class State(TypedDict):
    http_client: httpx.AsyncClient


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[State]:
    async with httpx.AsyncClient(timeout=5.0) as client:
        yield {"http_client": client}           # mypy checks the keys against State


def http_client(request: Request) -> httpx.AsyncClient:
    return request.state["http_client"]          # dict-style access, Starlette 0.52+


HttpClient = Annotated[httpx.AsyncClient, Depends(http_client)]
app = FastAPI(lifespan=lifespan)


@app.get("/upstream")
async def upstream(client: HttpClient) -> dict:
    return (await client.get("https://api.example.com/health")).json()
```

The route sees a typed `httpx.AsyncClient`, the state key is spelled once, and a test replaces
the client with `app.dependency_overrides[http_client]` instead of patching `request.state`.

### 6.4 Path Parameter Resolution via Reflection

FastAPI calls `inspect.signature()` and `typing.get_type_hints()` exactly once per route
at application startup (inside `__init__` of the router). The resolved signature drives both
the OpenAPI schema and the runtime validator:

```python
import inspect
import typing

from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()


class ItemResponse(BaseModel):
    item_id: int
    name: str
    price: float


@app.get("/items/{item_id}", response_model=ItemResponse)
async def read_item(item_id: int, name: str = "default") -> ItemResponse:
    # FastAPI internally does roughly:
    #   sig = inspect.signature(read_item)
    #   hints = typing.get_type_hints(read_item)
    #   for param_name, param in sig.parameters.items():
    #       annotation = hints[param_name]
    #       if param_name in path_params:  -> PathField validator
    #       elif param.default is inspect.Parameter.empty: -> required query param
    #       else: -> optional query param with default
    return ItemResponse(item_id=item_id, name=name, price=9.99)
```

The route `/items/abc` returns `422` because `abc` fails `int` validation before the
handler function is ever called.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    sig("route signature<br/>inspected once<br/>at startup")
    inPath{"name appears as<br/>a path placeholder?"}
    pathP("path parameter:<br/>PathField validator")
    hasDefault{"parameter has<br/>a default value?"}
    reqQ("required<br/>query parameter")
    optQ("optional query<br/>parameter + default")

    sig --> inPath
    inPath -->|"yes"| pathP
    inPath -->|"no"| hasDefault
    hasDefault -->|"no"| reqQ
    hasDefault -->|"yes"| optQ

    class sig base
    class inPath,hasDefault mathOp
    class pathP,reqQ,optQ req
```

*This per-parameter classification runs once at startup, in the same reflection pass shown below: it decides whether Pydantic validates a value as a path segment, a required query key, or an optional one (the three-way split Q16 asks about).*

### 6.5 response_model and Field Filtering

```python
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI()


class UserDB(BaseModel):
    id: int
    username: str
    hashed_password: str    # must NOT be sent to clients
    email: str


class UserPublic(BaseModel):
    id: int
    username: str
    email: str


# response_model=UserPublic causes FastAPI to serialize the return value
# through UserPublic, which excludes hashed_password automatically.
@app.get("/users/{user_id}", response_model=UserPublic)
async def get_user(user_id: int) -> UserDB:
    return UserDB(
        id=user_id,
        username="alice",
        hashed_password="$2b$12$...",
        email="alice@example.com",
    )
# The client receives: {"id": 1, "username": "alice", "email": "alice@example.com"}
# hashed_password is stripped by Pydantic during response_model serialization.
```

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    handler("handler returns<br/>UserDB instance")
    declared{"response_model<br/>declared?"}
    filter("model_validate +<br/>model_dump via UserPublic")
    safe(["client gets<br/>id, username, email"])
    leaked(["hashed_password<br/>would leak"])

    handler --> declared
    declared -->|"yes"| filter
    filter --> safe
    declared -.->|"no (see Pitfall 2)"| leaked

    class handler io
    class declared mathOp
    class filter mathOp
    class safe train
    class leaked lossN
```

*`response_model` runs every return value through `UserPublic.model_validate().model_dump()`, silently dropping any field the response model does not declare (Q8); skip the declaration entirely and the full internal model, `hashed_password` included, serializes as-is (Pitfall 2).*

### 6.6 Response Classes

```python
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import (
    FileResponse,
    HTMLResponse,
    JSONResponse,
    StreamingResponse,
)

app = FastAPI()


# JSONResponse — explicit; FastAPI uses this by default for dict/BaseModel returns
@app.get("/json")
async def json_endpoint() -> JSONResponse:
    return JSONResponse(content={"status": "ok"}, status_code=200)


# HTMLResponse — serve rendered templates or static HTML
@app.get("/health", response_class=HTMLResponse)
async def health() -> str:
    return "<html><body><p>OK</p></body></html>"


# FileResponse — streams a file with correct Content-Type and Range support
@app.get("/download/{filename}")
async def download(filename: str) -> FileResponse:
    return FileResponse(
        path=Path("/tmp") / filename,
        filename=filename,
        media_type="application/octet-stream",
    )


# StreamingResponse — async generator for Server-Sent Events or large bodies
async def event_generator():
    for i in range(5):
        yield f"data: tick {i}\n\n"


@app.get("/stream")
async def stream() -> StreamingResponse:
    return StreamingResponse(event_generator(), media_type="text/event-stream")
```

### 6.7 Auto-OpenAPI Customization

```python
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(
    title="Inventory API",
    version="1.0.0",
    description="Manages warehouse inventory",
    openapi_tags=[
        {"name": "items", "description": "CRUD operations for items"},
        {"name": "health", "description": "Liveness and readiness probes"},
    ],
)


class Item(BaseModel):
    item_id: int = Field(..., ge=1, description="Unique item identifier", examples=[42])
    name: str = Field(..., min_length=1, max_length=128, examples=["Widget Pro"])
    price: float = Field(..., gt=0, examples=[19.99])


@app.get(
    "/items/{item_id}",
    response_model=Item,
    summary="Fetch a single item",
    description="Returns item details by integer ID. Returns 404 if not found.",
    tags=["items"],
    responses={
        404: {"description": "Item not found"},
        422: {"description": "Validation error — item_id must be a positive integer"},
    },
)
async def read_item(item_id: int) -> Item:
    return Item(item_id=item_id, name="Widget Pro", price=19.99)
```

The full JSON schema is served at `GET /openapi.json`. Swagger UI at `/docs`.
ReDoc at `/redoc`.

### 6.8 Uvicorn Startup

```bash
# Development: single worker, hot reload
uvicorn main:app --host 0.0.0.0 --port 8000 --workers 1 --reload

# Production: Uvicorn's own process supervisor forks the workers
uvicorn main:app \
    --host 0.0.0.0 --port 8000 \
    --workers 4 \
    --timeout-graceful-shutdown 30
```

Uvicorn supervises its own worker processes; `--workers N` is the supported way to
run multiple processes. If your platform standardises on Gunicorn as the process
manager, install the separate `uvicorn-worker` package and pass
`--worker-class uvicorn_worker.UvicornWorker`.

`--workers 1` is the correct default for async apps; multiple workers multiply memory
usage without improving concurrency for I/O-bound workloads unless CPU is the bottleneck.

### 6.9 Decoding the Worker-Count and Concurrency Formulas

Two formulas govern these numbers: one for how many processes to run, one for how many
requests each can hold at once.

**Read it like this.** "Give the CPU roughly two workers per core so a worker waiting on
the database never leaves a core idle, plus one spare to absorb scheduling jitter." This is
Gunicorn's general starting point. Its reasoning fits *sync* workers, which handle one request each. An async worker does not
stand still during a database wait, so one worker per core is the upper end for it: that is the
`--workers 4` above on a 4-core machine. Use the larger formula when most handlers are blocking
`def` functions. Neither number says how many requests one process can serve — that is the second
formula's job.

| Symbol | What it is |
|--------|------------|
| `cores` | Physical or cgroup-visible CPU count the process may schedule on |
| `2 x cores` | Two sync workers per core: while one blocks on I/O the other keeps the core busy |
| `+ 1` | Spare worker covering scheduler jitter and worker restarts |
| `RSS per worker` | Resident memory of one forked process — app code, imports, pools, caches |

**Walk one example.** A 4-core VM, 80 MB resident per worker, under two container limits:

```
  Formula        workers = (2 x cores) + 1        (sync workers)
  4-core VM      (2 x 4) + 1 = 9 workers

  Memory         9 workers x 80 MB = 720 MB total RSS

  limit 1024Mi = 1073.7 MB   ->  720 MB fits, 353.7 MB headroom
  limit  512Mi =  536.9 MB   ->  720 MB is OOMKilled, over by 183.1 MB
                                 max workers = floor(536.9 / 80) = 6

  So on a 4-core box with a 512Mi limit the CPU formula and the memory limit
  disagree: the formula says 9, the container can only hold 6. Memory wins.
```

The memory limit is the binding constraint far more often than the core count, which is
why `--workers` should always be recomputed after a base-image or dependency change that
moves per-worker RSS.

**What this actually says.** For concurrency the governing rule is Little's Law:
"the number of requests in flight equals arrival rate multiplied by how long each one
takes." It is an identity, not an estimate — it holds for any stable queue.

| Symbol | What it is |
|--------|------------|
| `concurrency` | Requests simultaneously in flight — suspended coroutines or busy threads |
| `RPS` | Arrival rate, requests per second |
| `latency` | Wall-clock seconds one request occupies a slot, including I/O wait |
| anyio pool | The fixed thread pool FastAPI runs `def` handlers on — 40 tokens by default |

**Walk one example.** The same 500 req/s, first on the event loop, then through the
40-thread pool that every `def` handler is routed into:

```
  Little's Law:  concurrency = RPS x latency

  500 req/s x 0.040 s = 20 requests in flight
      -> one event loop holding 20 suspended coroutines. Trivial.

  Same 500 req/s served by `def` handlers on the 40-thread anyio pool:
      40 threads / 0.050 s per call = 800 req/s ceiling per worker   -> fits
      40 threads / 0.200 s per call = 200 req/s ceiling per worker   -> queue grows

  The pool is a hard token bucket. Request 41 waits for a thread; it does not
  get one. Only latency moves the ceiling, since the thread count is fixed.
```

This is the arithmetic behind the `def` vs `async def` choice in Section 3: an `async def`
handler's concurrency is bounded by memory and file descriptors, a `def` handler's is
bounded at 40 no matter how much hardware you add.

---

## 7. Real-World Examples

**Netflix Dispatch (incident management).** Netflix's open-source incident-management platform
pins FastAPI, SQLAlchemy 2.0 and Pydantic v2 in its `pyproject.toml` and serves its whole REST
surface through them; the auto-generated OpenAPI schema is what its Vue front end codes against,
so the API contract is never hand-maintained.

**vLLM's OpenAI-compatible server.** `vllm/entrypoints/openai/api_server.py` builds a
`FastAPI(lifespan=lifespan)` app: the lifespan context owns the engine and its GPU memory,
`StreamingResponse` carries token-by-token SSE output, and a custom `RequestValidationError`
handler reshapes 422s into OpenAI's error envelope. It is a compact demonstration of every
mechanism in this module.

**Open WebUI.** Its backend pins `fastapi`, `uvicorn[standard]` and `pydantic` v2, and fronts a
mix of REST endpoints, WebSocket channels and SSE streams from a single ASGI app — the
"one transport abstraction for three protocols" property from §2.

**MCP servers.** The Model Context Protocol — how an LLM client discovers and calls tools —
defines exactly two standard transports: **stdio** for a subprocess, and **Streamable HTTP**
for anything on a network. Streamable HTTP is an ASGI app's natural shape, which is why FastAPI
and Starlette sit under most remote MCP servers. The spec requires a **single endpoint path
serving both POST and GET** (`https://example.com/mcp`): the client POSTs a JSON-RPC message
with `Accept: application/json, text/event-stream`, and the server answers *either* with one
JSON object or by opening an SSE stream on that same response. A JSON-RPC notification or
response gets `202 Accepted` with no body.

The `2026-07-28` revision made the protocol stateless, which suits a horizontally scaled ASGI
app. The `initialize` handshake and the `Mcp-Session-Id` header are gone: every request carries
its protocol version and client capabilities in `_meta`, so any worker can serve any request.
The `GET` server stream was replaced by `subscriptions/listen`, a long-lived POST-response
stream the client opts into. SSE resumability via `Last-Event-ID` was removed, so a dropped
stream loses the request and the client re-issues it with a new request id. That is the
opposite of FastAPI's own SSE, covered in
[`../websockets_sse_and_streaming/websockets_sse_and_streaming.md`](../websockets_sse_and_streaming/websockets_sse_and_streaming.md).
[`../serving_llm_and_ai_workloads/mcp_servers_from_fastapi.md`](../serving_llm_and_ai_workloads/mcp_servers_from_fastapi.md)
covers the full revision.

The security requirements are not optional and are easy to miss on an ASGI app: the server
**must** validate the `Origin` header on every connection, because without it a web page can
reach a locally running MCP server by DNS rebinding; a local server should bind `127.0.0.1`
rather than `0.0.0.0`; and every connection should be authenticated.

Note that Streamable HTTP **replaced** the older HTTP+SSE transport (two endpoints, a long-lived
`GET` stream plus a separate POST endpoint) from protocol version `2024-11-05`. New servers
implement the single-endpoint transport; the two-endpoint form exists only for backwards
compatibility with old clients.

**The general pattern.** FastAPI's typical production niche is the I/O-bound service that must
also publish a machine-readable contract: model-inference gateways, MCP servers, internal
platform APIs, and BFF layers where an OpenAPI schema drives client SDK generation and contract
tests.

---

## 8. Tradeoffs

### FastAPI vs Alternatives

| Dimension               | FastAPI 0.140+        | Django REST Framework | Flask + marshmallow   | Litestar              |
|-------------------------|-----------------------|-----------------------|-----------------------|-----------------------|
| Async-native            | Yes (ASGI)            | Partial (ASGI mode)   | No (WSGI; Quart fork) | Yes (ASGI)            |
| Auto OpenAPI            | Yes, zero config      | drf-spectacular plugin| apispec plugin        | Yes, zero config      |
| Validation              | Pydantic v2 (Rust)    | DRF serializers       | marshmallow           | Pydantic/attrs        |
| Import-time weight      | Light                 | Heavy (Django apps)   | Lightest              | Light                 |
| Learning curve          | Low-medium            | Medium                | Low                   | Medium                |
| Ecosystem maturity      | High (2018+)          | Very high (2011+)     | Very high (2010+)     | Medium (2021+)        |
| WebSocket               | Native                | Via Channels addon    | Via Flask-SocketIO    | Native                |

### ASGI Concurrency Model Tradeoffs

| Scenario                     | Async (ASGI) wins | Sync (WSGI) wins   |
|------------------------------|-------------------|--------------------|
| Many concurrent DB queries   | Yes               |                    |
| CPU-bound image processing   |                   | Yes (no GIL relief)|
| WebSocket / SSE connections  | Yes               |                    |
| Simple CRUD, low traffic     | Tie               | Tie                |
| Legacy sync ORM (SQLAlchemy 1)| Needs executor   | Native             |
| Teams unfamiliar with async  |                   | Lower risk         |

---

## 9. When to Use / When NOT to Use

### Use FastAPI + ASGI when:

- Building I/O-bound microservices — database reads, external API calls, cache lookups.
- You need WebSocket or Server-Sent Events alongside REST on the same server.
- Auto-generated OpenAPI is required (client SDK generation, contract testing).
- The team knows Python 3.10+ typing well; they will benefit from inline validation.
- Request bodies are validation-heavy enough for Pydantic v2's Rust `pydantic-core` engine to
  pay: the speedup is model-shaped, measured ~2.7x on a flat 3-field model and ~13x on one
  carrying a 20-key dict plus a 20-element list (CPython 3.13.11, pydantic 1.10.26 vs 2.13.4).
  A single small DTO validates in microseconds either way — this only shows up at p99 when a
  request validates hundreds of objects.
- Service needs graceful startup/shutdown for resource pools (DB, ML models, Kafka consumers).

### Do NOT use FastAPI + ASGI when:

- The application is primarily CPU-bound (video encoding, numerical computation). A single-process
  async server will not parallelize CPU work; reach for multiprocessing or a task queue instead.
- The team is not comfortable with `async`/`await` semantics; mixing sync and async incorrectly
  blocks the event loop silently and is hard to debug.
- You are integrating a legacy ORM that has no async driver. Running every query through
  `run_in_executor` works but negates most async benefits.
- You need Django's batteries (admin panel, ORM migrations, auth framework) — Django's ASGI mode
  is available but Django REST Framework is better supported in the sync path.
- The endpoint must be called from a synchronous context that cannot `await`, such as a CLI
  script or a pytest fixture without `anyio` — use a WSGI framework or expose a sync wrapper.

---

## 10. Common Pitfalls

> **`lifespan` vs the deprecated `on_startup`/`on_shutdown` events** is the other classic
> pitfall here. It belongs to the module that owns the lifecycle, and the full BROKEN/FIX
> treatment — including why a startup exception gets swallowed — lives in
> [middleware_and_lifecycle](../middleware_and_lifecycle/middleware_and_lifecycle.md) §10.
> Section 6 above introduces `lifespan`; that module is where it is worked through.

---

### Pitfall 1 — BROKEN: Synchronous blocking call in an `async def` route

A `def` route handler is run in a thread pool by FastAPI. But an `async def` handler runs
directly on the event loop. Calling a blocking function inside `async def` freezes the
entire server until the call returns.

```python
# BROKEN — blocks the event loop; all concurrent requests stall
import psycopg2
from fastapi import FastAPI

app = FastAPI()


@app.get("/products/{product_id}")
async def get_product(product_id: int) -> dict:
    # psycopg2 is a synchronous driver; this blocks the event loop
    conn = psycopg2.connect("dbname=mydb user=postgres")
    cursor = conn.cursor()
    cursor.execute("SELECT id, name FROM products WHERE id = %s", (product_id,))
    row = cursor.fetchone()
    conn.close()
    return {"id": row[0], "name": row[1]}
```

**Put simply.** "A blocking call inside `async def` converts your entire worker into a
single-threaded, one-request-at-a-time server for the duration of the call." The throughput
ceiling that produces is exact and easy to compute, which is why this pitfall is a favourite
interview question.

| Symbol | What it is |
|--------|------------|
| `t_block` | Seconds the synchronous call holds the event-loop thread and yields nothing |
| `1 / t_block` | Requests per second one worker can finish — the hard ceiling |
| `workers` | Number of pre-forked processes, each with its own independent loop |
| `1000 / t_await` | Same call as an `await`: capacity scales with concurrent coroutines |

**Walk one example.** One `psycopg2` query taking 50 ms, first blocking, then awaited:

```
  Blocking psycopg2 inside `async def`:

    loop frozen per request       : 0.050 s
    requests one worker finishes  : 1 / 0.050    =     20 req/s   <- the ceiling
    with a 9-worker pre-fork pool : 9 x 20       =    180 req/s

  Swap in asyncpg; the same 50 ms is now an await, not a freeze:

    1,000 awaits at once, 50 ms each : 1000 / 0.050 = 20,000 req/s of loop capacity
    the pool in 6.3, 20 connections  :   20 / 0.050 =    400 req/s   <- the new ceiling

  One worker, same query, same 50 ms: 20 req/s blocking, 400 req/s awaiting.
  The loop is no longer the limit. The number of database connections is.
```

<!-- clip event-loop-freeze -->

A driver call such as `cursor.execute()` cannot pause like the job in the clip, so it needs an async
driver or a thread.

Note what does *not* change: the query still takes 50 ms, and a single user still waits
50 ms. Blocking costs you nothing at concurrency 1 — which is exactly why it survives
local testing and only surfaces as collapsing throughput under production load.

```python
# FIX — use asyncpg (native async PostgreSQL driver)
import asyncpg
from fastapi import FastAPI, Request, HTTPException

app = FastAPI()      # lifespan sets up the pool as shown in Section 6.3


@app.get("/products/{product_id}")
async def get_product(product_id: int, request: Request) -> dict:
    row = await request.state.db.fetchrow(
        "SELECT id, name FROM products WHERE id = $1", product_id
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"id": row["id"], "name": row["name"]}
```

If you truly must use a synchronous library, wrap it in `asyncio.get_event_loop().run_in_executor(None, blocking_fn, arg)` or switch the handler to `def` (not `async def`) so FastAPI puts it on the thread pool automatically.

---

### Pitfall 2 — BROKEN: Returning a Pydantic model without `response_model` — extra fields leak

```python
# BROKEN — internal fields exposed to clients
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()


class UserInternal(BaseModel):
    id: int
    username: str
    hashed_password: str
    stripe_customer_id: str


@app.get("/users/{user_id}")       # no response_model declared
async def get_user(user_id: int) -> UserInternal:
    return UserInternal(
        id=user_id,
        username="alice",
        hashed_password="$2b$12$secret",
        stripe_customer_id="cus_abc123",
    )
# Response body includes hashed_password and stripe_customer_id — data breach.
```

```python
# FIX — always declare response_model to enforce field filtering
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()


class UserInternal(BaseModel):
    id: int
    username: str
    hashed_password: str
    stripe_customer_id: str


class UserPublic(BaseModel):
    id: int
    username: str


@app.get("/users/{user_id}", response_model=UserPublic)
async def get_user(user_id: int) -> UserInternal:
    return UserInternal(
        id=user_id,
        username="alice",
        hashed_password="$2b$12$secret",
        stripe_customer_id="cus_abc123",
    )
# Response body: {"id": 1, "username": "alice"}  — safe.
```

---

### Pitfall 3 — Using `--reload` in production

`uvicorn main:app --reload` starts a watchdog thread that polls the filesystem. This increases
CPU usage, delays startup on large codebases, and is not safe in containerised deployments
where the source directory is read-only. Always omit `--reload` in production images.

---

### Pitfall 4 — Mutating global state during request handling

ASGI servers run in a single process with a single event loop. A class-level or module-level
list mutated in a route handler is shared across all concurrent requests. Use a proper cache
(Redis) or request-scoped state via `request.state` for per-request data.

---

## 11. Technologies & Tools

### ASGI Server Comparison

| Dimension              | Uvicorn 0.51+              | Hypercorn 0.18+            | Daphne 4.2+             | Gunicorn + uvicorn-worker  |
|------------------------|----------------------------|----------------------------|-------------------------|----------------------------|
| ASGI compliance        | Full ASGI 3                | Full ASGI 3                | Full ASGI 3             | Full ASGI 3                |
| HTTP/2                 | Experimental, opt-in (0.53+, `--http zttp --http2`; no WebSockets over H2) | Yes | No | No                         |
| WebSocket              | Yes                        | Yes                        | Yes (Django Channels)   | Yes                        |
| Graceful reload        | Yes (`--reload` dev only)  | Yes                        | No                      | Yes (SIGHUP)               |
| Worker model           | Multi-process (--workers)  | Single process + asyncio   | Twisted reactor         | Multi-process              |
| Production readiness   | High                       | Medium                     | Medium (Django-centric) | High                       |
| Process management     | Built-in supervisor        | Manual / systemd           | Manual                  | Built-in (gunicorn)        |
| Typical use case       | Dev + K8s pods             | HTTP/2 required            | Django Channels         | Traditional VM deployments |
| gRPC support           | No                         | No                         | No                      | No                         |

### Related Libraries

| Library         | Role                                         | Version |
|-----------------|----------------------------------------------|---------|
| Starlette       | ASGI toolkit FastAPI is built on             | 1.3+    |
| Pydantic        | Data validation / serialization              | 2.13+   |
| asyncpg         | Async PostgreSQL driver (no thread pool)     | 0.31+   |
| SQLAlchemy      | ORM with async support via `async_engine`    | 2.0+    |
| httpx           | Async HTTP client for external calls         | 0.28+   |
| anyio           | Backend-agnostic async primitives; its       | 4.14+   |
|                 | pytest plugin gives `@pytest.mark.anyio`     |         |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between WSGI and ASGI?**
**Short:** ASGI's coroutine interface lets one thread handle thousands of concurrent connections, unlike WSGI's thread-per-request model.
WSGI is a synchronous interface: `app(environ, start_response)` is a regular Python callable
that blocks the server thread until the response is ready. ASGI is an asynchronous interface:
`await app(scope, receive, send)` is a coroutine that yields control back to the event loop
while waiting for I/O. WSGI requires one thread per concurrent request; ASGI can handle
thousands of concurrent connections on a single thread. ASGI also supports WebSockets and
Server-Sent Events natively; WSGI does not.

**Q2: What are the three arguments in the ASGI 3 callable signature, and what does each carry?**
**Short:** ASGI 3 carries a connection-describing scope dict, an async receive callable for input, and an async send callable for output.
`scope` is a plain `dict` describing the connection — type (`http`, `websocket`, `lifespan`),
method, path, headers, and query string. `receive` is an async callable that returns the next
incoming event (request body chunk or WebSocket message) as a `dict`. `send` is an async
callable that accepts an outgoing event dict (`http.response.start` with status and headers,
then `http.response.body` with the body bytes). The application awaits `receive` to read input
and awaits `send` for each piece of output.

**Q3: What is Starlette and how does FastAPI relate to it?**
**Short:** FastAPI subclasses Starlette's application and router, adding Pydantic validation, dependency injection, and OpenAPI generation.
Starlette is a lightweight ASGI framework providing routing, middleware, request/response
abstractions, sessions, background tasks, and test client. `FastAPI` is a subclass of
Starlette's `Starlette` application and `fastapi.APIRouter` subclasses Starlette's `Router`,
adding automatic Pydantic validation, dependency injection, and OpenAPI generation;
`fastapi.Request` and `fastapi.responses.*` are Starlette's own classes re-exported, not
subclasses. You can add Starlette middleware directly to a FastAPI app, and a FastAPI route
can return any Starlette `Response` subclass.

**Q4: Why use `lifespan` instead of `on_startup` / `on_shutdown`?**
**Short:** lifespan replaces on_startup/on_shutdown with a yield-based structure that guarantees cleanup and shares state via request.state.
The `lifespan` context manager landed in FastAPI 0.93 and `FastAPI.on_event` now carries an
explicit `@deprecated` marker. It solves two problems the old API could not: (1) it provides a `yield`-based
structure so resources created in startup are automatically closed in shutdown even if an
exception occurs; (2) the `dict` yielded from the context manager goes into the ASGI lifespan `state`, which
the server shallow-copies into `request.state` for every request (`app.state` is untouched), removing the need
for module-level globals. Since Starlette 0.52, `Request` is generic over the state type and
supports dict-style access, so the state can be typed; in FastAPI the parameter stays plain
`Request` and a typed dependency returns each resource (Section 6.3.1). The old handlers could not share state with routes without globals.

**Q5: A handler runs `request.state["counter"] += 1` against a value the lifespan yielded. Why does every request still see 0 before the increment?**
**Short:** Each request's state is a shallow copy of the lifespan dict, so rebinding a key is local to that request, while mutating a shared object leaks to all.

Starlette stores the yielded `dict` once in the ASGI lifespan `state`, and the server (Uvicorn,
Hypercorn) builds each request's `request.state` from a shallow copy of it. `+= 1` on an `int` rebinds the key to a new object in the copy, so the next
request starts from the original 0 again. A shallow copy still shares the values themselves:
`request.state["hits"].append(1)` mutates the one list every request references, so the change
is visible to all later and concurrent requests (measured: counters 1 and 1, list lengths 1 and
2 over two requests). Use the lifespan dict only for shared long-lived objects such as pools,
clients and models; keep per-request data in local variables or dependencies, and keep shared
counters in Redis or behind an `asyncio.Lock`.

**Q6: Why does `async def route(request: Request[State])` crash a FastAPI app at import time when the same annotation works in Starlette?**
**Short:** FastAPI detects Request with issubclass, which fails on the generic alias Request[State], so it tries to build a Pydantic field and raises FastAPIError.

Starlette 0.52 made `Request` generic over the lifespan state type so that
`request.state["key"]` can be type-checked against a `TypedDict`. FastAPI decides which
parameters are special by checking `issubclass(annotation, Request)`; `Request[State]` is a
`typing` generic alias rather than a class, so the check returns False and FastAPI treats the
parameter as data. Creating a Pydantic field for it fails, and FastAPI 0.143.0 raises
`FastAPIError: Invalid args for response field!` when the route is registered. Keep the
parameter as plain `Request` and give the type to a dependency, for example
`def http_client(request: Request) -> httpx.AsyncClient: return request.state["http_client"]`,
used as `Annotated[httpx.AsyncClient, Depends(http_client)]`. That also makes the resource
overridable in tests.

**Q7: What happens when FastAPI receives a request for `/items/abc` with a route defined as `@app.get("/items/{item_id}")` where `item_id: int`?**
**Short:** A path parameter that fails int coercion raises RequestValidationError, returning 422 without the route handler ever running.
FastAPI resolves the path parameter at startup, noting that `item_id` maps to `int`. At
request time, Pydantic v2 attempts to coerce the string `"abc"` to `int`. Coercion fails;
FastAPI raises `RequestValidationError`, which is caught by the built-in exception handler
and serialized as a `422 Unprocessable Entity` JSON body with a `detail` array listing the
exact field, location (`path`), and message (`Input should be a valid integer`). The route
handler function is never called.

**Q8: How does FastAPI filter extra fields when `response_model` is set?**
**Short:** response_model filters output by re-validating it into the declared model, silently dropping any field not declared there.
FastAPI passes the route handler's return value to `response_model.model_validate(return_value)`,
producing a Pydantic instance containing only the fields declared in `response_model`. It then
calls `.model_dump()` and serializes the resulting dict to JSON. Any field present in the
handler's return value but absent from `response_model` is silently dropped. This is Pydantic v2
behaviour; in v1 the method was `.dict()`.

**Q9: When should you use `def` versus `async def` for a route handler in FastAPI?**
**Short:** Use async def for handlers awaiting async I/O, and plain def for blocking calls, which FastAPI offloads to a thread pool.
Use `async def` when the handler calls other `async` functions — awaiting an async DB driver,
making async HTTP calls with `httpx`, or reading from a Redis async client. FastAPI runs `async
def` handlers directly on the event loop. Use `def` when calling a synchronous library that
cannot be made async — synchronous ORM calls, CPU-intensive work, legacy SDKs. FastAPI runs
`def` handlers in a thread pool executor (`anyio.to_thread.run_sync`), preventing event loop
blockage. Never call a blocking function directly inside `async def`.

**Q10: What does `response_class=HTMLResponse` do on a route decorator?**
**Short:** response_class=HTMLResponse wraps the handler's return value in an HTML response instead of the default JSON one.
It tells FastAPI to wrap the handler's return value in an `HTMLResponse` instead of the
default `JSONResponse`. This sets `Content-Type: text/html; charset=utf-8`. It also updates
the OpenAPI schema to show `text/html` as the response media type. The handler can return
a plain `str` and FastAPI will wrap it; or it can return an `HTMLResponse` instance directly
for full control over status code and headers.

**Q11: How does Uvicorn handle concurrent requests without multiple threads?**
**Short:** Uvicorn handles concurrency on one thread by suspending a coroutine at each await and resuming the next ready one.
Uvicorn runs Python's `asyncio` event loop in a single thread. When an `await` expression
suspends a coroutine (waiting for a socket read, a DB query, or an external HTTP response),
the event loop picks up the next ready coroutine from its queue and resumes it. This
cooperative multitasking means thousands of coroutines can be "in flight" simultaneously
with one thread, as long as none of them block synchronously. The OS handles the underlying
non-blocking I/O via `select`/`epoll`/`kqueue`; asyncio wraps these in awaitable
`Future` objects.

**Q12: Where does FastAPI generate the OpenAPI schema and how is it customised?**
**Short:** FastAPI builds the OpenAPI schema in memory at startup by inspecting every registered route, serving it at /openapi.json.
FastAPI builds the OpenAPI 3.1.0 schema object in memory at startup by inspecting every
registered route. Each route contributes its path, method, path/query parameters, request
body (inferred from the first Pydantic parameter), `response_model`, status codes, and tags.
The schema is
serialised to JSON and served at `GET /openapi.json`. Swagger UI is served at `GET /docs`
and ReDoc at `GET /redoc`. Customisation points include: `title`, `version`, `description`,
`openapi_tags` on the `FastAPI` constructor; `summary`, `description`, `tags`, `responses`,
`include_in_schema=False` on individual route decorators; and `Field(description=...,
examples=[...])` on Pydantic model fields.

**Q13: What is `StreamingResponse` used for and how does it work under ASGI?**
**Short:** StreamingResponse sends response body chunks incrementally by iterating a generator and calling ASGI send for each piece.
`StreamingResponse` wraps an async generator (or sync generator run in a thread) that
yields `bytes` or `str` chunks. When FastAPI serializes a `StreamingResponse`, it calls
`send({"type": "http.response.start", ...})` once, then iterates the generator, calling
`send({"type": "http.response.body", "body": chunk, "more_body": True})` for each chunk,
and finally `send({"type": "http.response.body", "body": b"", "more_body": False})`. The
client receives chunks incrementally. This is the mechanism behind Server-Sent Events,
large file downloads, and real-time LLM token streaming.

**Q14: How does Starlette middleware interact with FastAPI routes?**
**Short:** Starlette middleware wraps the app in reverse order of addition, each layer able to inspect or short-circuit the scope/receive/send triple.
Each middleware is an ASGI callable added via `app.add_middleware(SomeMiddleware, **kwargs)`.
FastAPI wraps the middleware around the application in reverse order of addition — last added
is outermost. The middleware receives the same `(scope, receive, send)` triple. It can read
and modify scope, wrap `receive` to inspect the request body, wrap `send` to inspect or
modify response headers, or short-circuit the chain by sending a response directly without
calling the inner app. This mechanism is identical to how Django middleware works conceptually,
but purely async.

**Q15: What is `root_path` in the ASGI scope and when does it matter?**
**Short:** root_path tells FastAPI the URL prefix a reverse proxy strips, keeping generated OpenAPI paths matched to the public URL.
`root_path` is the URL prefix that the reverse proxy strips before forwarding to Uvicorn.
If Nginx is configured to proxy `https://api.example.com/v1/` to `http://localhost:8000/`,
the `root_path` is `/v1`. Without it, FastAPI generates OpenAPI paths starting at `/`, and
the Swagger UI's "Try it out" buttons send requests to `/items/1` instead of `/v1/items/1`,
failing. Set it on the server: `fastapi run --root-path /v1` or Uvicorn's `--root-path /v1`.
Neither Uvicorn's `--proxy-headers` (which reads only `X-Forwarded-For` and `X-Forwarded-Proto`)
nor Starlette reads `X-Forwarded-Prefix`, so a proxy that sends that header still needs the
same prefix passed as `--root-path`.

**Q16: How are path parameters differentiated from query parameters in a FastAPI route signature?**
**Short:** FastAPI classifies a parameter as a path parameter only if its name appears as a placeholder in the route's path string.
FastAPI determines the source of each parameter at startup. A parameter is a path parameter
if its name appears as a `{placeholder}` in the path string of the route decorator. Every
other parameter becomes a query parameter (if it has no default or a non-`Body` default) or
a request body field (if its type is a Pydantic `BaseModel` with no default). This resolution
is purely positional: changing `@app.get("/items/{item_id}")` to `@app.get("/items")` turns
`item_id` from a path parameter into a required query parameter with no code change to the
function body.

**Q17: What is the difference between `FileResponse` and `StreamingResponse` for serving large files?**
**Short:** FileResponse streams a file from disk more memory-efficiently than StreamingResponse, which suits dynamically generated content instead.
`FileResponse` takes a path on disk; `StreamingResponse` takes a generator you write.
`FileResponse` streams the file with `anyio.open_file`, so the disk reads happen on a worker
thread instead of the event loop, and it emits the ASGI `http.response.pathsend` event
instead when the server advertises that extension — in which case the server sends the file
itself and the bytes never enter the Python heap at all. It
also handles `Range` requests for partial content (required
for video seek). `StreamingResponse` wraps a Python generator and allocates chunks in the
Python heap. For files already on disk, `FileResponse` is more memory-efficient. For
dynamically generated content (S3 proxy streaming, LLM token output, live sensor data),
use `StreamingResponse`.

**Q18: Why is `--workers 1` the recommended default for Uvicorn, and when should you increase it?**
**Short:** A single Uvicorn worker handles I/O-bound load efficiently on one event loop; extra workers help only when the bottleneck is CPU.
A single Uvicorn worker runs one asyncio event loop and handles thousands of concurrent
I/O-bound requests efficiently. Adding workers spawns new OS processes, each with its own
event loop and memory copy of the application — including ML models, DB connection pools,
and in-memory caches. For I/O-bound services, scaling is better achieved horizontally (more
pods/containers) via the orchestrator. Increase `--workers` (Uvicorn supervises the forked
processes itself) when the bottleneck is CPU — Python parsing, Pydantic validation of very large payloads, or
synchronous business logic — since each extra worker can utilise an additional CPU core
independently of the GIL.

**Q19: Why is an ASGI framework like FastAPI the natural fit for a remote MCP server?**
**Short:** MCP's Streamable HTTP transport answers a POST on one path with either a JSON body or an SSE stream, which is exactly what an ASGI app does.
MCP defines two standard transports: stdio for a subprocess, and Streamable HTTP for anything
remote. Streamable HTTP uses a **single endpoint path**, where the same POST may be answered
with either `application/json` or `text/event-stream` depending on the request. Switching a
single route between a unary response and a long-lived stream, on one connection abstraction,
is precisely what ASGI gives you and what WSGI cannot do at all. Since the `2026-07-28`
revision the protocol is stateless: no `initialize` handshake, no `Mcp-Session-Id`, the
protocol version rides in `_meta` on every request, and SSE resumability via `Last-Event-ID`
is gone, so any worker behind a load balancer can serve any request. The requirement most often missed is
security: the spec says a server **must** validate the `Origin` header, because otherwise a
malicious web page can reach a developer's locally running MCP server through DNS rebinding.

---

## 13. Best Practices

**Always declare `response_model` on every public endpoint.** Even if the handler currently
returns only safe fields, explicit declaration prevents future model changes from accidentally
leaking new fields.

**Use `lifespan` for all application-scoped resources.** DB connection pools, ML model weights,
Redis clients, and Kafka producers must be created once and reused. Module-level globals work
but cannot be easily overridden in tests; `lifespan` state is injectable.

**Prefer `async def` over `def` for route handlers, and use async libraries throughout.** A single
synchronous DB call inside `async def` can stall hundreds of concurrent requests. Audit every
I/O call for a corresponding async driver.

**Validate at the boundary with `Annotated` constraints.** Use `Annotated[int, Path(ge=1, le=10000)]`
instead of validating inside the function body. Constraints appear in the OpenAPI schema and
are enforced before the handler runs.

**Set `openapi_tags` and per-route `tags` from day one.** Swagger UI groups routes by tag;
teams without tags end up with one unnavigable flat list of 200 endpoints.

**Declare a return type or `response_model` on every JSON endpoint and let FastAPI serialize.**
When the route's output type is known, FastAPI serializes straight to JSON bytes through
Pydantic v2's Rust core — faster than routing the value through a custom response class, and
it is why `ORJSONResponse` and `UJSONResponse` now carry deprecation markers. Reach for a
custom `response_class` only for non-JSON media types.

**Add `include_in_schema=False` to internal endpoints.** Health checks, internal metrics
scrapers, and readiness probes (`/healthz`, `/readyz`) should not appear in the public API
spec. Set `include_in_schema=False` on those routes.

**Set `--root-path` on the server when running behind a reverse proxy.** Failing to set it produces broken
Swagger UI "Try it out" links and incorrect `servers` entries in the OpenAPI spec.

**Separate `APIRouter` instances by domain.** Define routers in `routers/items.py`,
`routers/users.py`, etc., and `include_router` in `main.py`. This keeps route files
small and allows per-router prefix and dependency overrides.

**Pin Pydantic to v2 explicitly.** Current FastAPI resolves to Pydantic v2, but a transitive
dependency can still pull v1 into the environment. Pin `pydantic>=2` in `pyproject.toml` and
assert it in CI with `python -c "import pydantic; assert pydantic.VERSION.startswith('2')"`.

---

## 14. Case Study

**Title: Building a FastAPI Service with Full lifespan, OpenAPI, and Async Resource Management**

### Context

A small inventory management service needs: an async PostgreSQL connection pool initialised
at startup, proper graceful shutdown, response models that prevent internal field leakage,
custom OpenAPI tags, and a health check endpoint.

### BROKEN version — using deprecated `on_startup`

```python
# BROKEN: inventory_broken.py — FastAPI 0.94 style (deprecated)
import asyncpg
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()
_pool: asyncpg.Pool | None = None   # module-level global — test unfriendly


@app.on_event("startup")            # deprecated; emits DeprecationWarning
async def startup() -> None:
    global _pool
    _pool = await asyncpg.create_pool(
        dsn="postgresql://app:secret@localhost/inventory",
        min_size=2,
        max_size=10,
    )


@app.on_event("shutdown")           # no guarantee this runs on SIGKILL
async def shutdown() -> None:
    if _pool:
        await _pool.close()


class ItemDB(BaseModel):
    id: int
    sku: str
    quantity: int
    cost_price: float               # internal — must not be exposed


@app.get("/items/{item_id}")        # MISSING response_model — cost_price leaks
async def get_item(item_id: int) -> ItemDB:
    row = await _pool.fetchrow(     # _pool could be None if startup failed silently
        "SELECT id, sku, quantity, cost_price FROM items WHERE id = $1", item_id
    )
    return ItemDB(**dict(row))
```

Problems:
- `_pool` is a global; tests that import the module share one pool instance.
- `on_startup`/`on_shutdown` are deprecated; `on_shutdown` may not fire on SIGKILL.
- No `response_model` — `cost_price` is sent to every client.
- No 404 handling — `fetchrow` returning `None` causes an unhandled `TypeError`.

### FIX — lifespan, response_model, error handling, and OpenAPI tags

```python
# FIX: inventory_service.py — FastAPI 0.140+, Python 3.13+
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

import asyncpg
from fastapi import FastAPI, HTTPException, Path, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

# ---------------------------------------------------------------------------
# Response models (public surface — no internal fields)
# ---------------------------------------------------------------------------

class ItemPublic(BaseModel):
    id: int
    sku: str
    quantity: int


class ItemCreate(BaseModel):
    sku: str = Field(..., min_length=1, max_length=64, examples=["WIDGET-001"])
    quantity: int = Field(..., ge=0, examples=[100])
    cost_price: float = Field(..., gt=0, examples=[4.99])   # accepted on write


class HealthResponse(BaseModel):
    status: str
    db_pool_size: int


# ---------------------------------------------------------------------------
# Lifespan — manages the async PostgreSQL pool
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[dict]:
    """
    Startup: create asyncpg pool.
    Yield: pool is available via request.state.db.
    Shutdown: drain and close the pool cleanly.
    """
    pool: asyncpg.Pool = await asyncpg.create_pool(
        dsn="postgresql://app:secret@localhost/inventory",
        min_size=5,
        max_size=20,
        command_timeout=10.0,
    )
    try:
        yield {"db": pool}
    finally:
        await pool.close()   # always runs, even if the app raises during startup


# ---------------------------------------------------------------------------
# Application
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Inventory Service",
    version="2.0.0",
    description="Manages warehouse inventory with async PostgreSQL backend.",
    openapi_tags=[
        {"name": "items", "description": "Read and write inventory records."},
        {"name": "ops", "description": "Health and readiness probes."},
    ],
    lifespan=lifespan,
)


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get(
    "/items/{item_id}",
    response_model=ItemPublic,
    summary="Fetch a single item",
    tags=["items"],
    responses={
        404: {"description": "Item not found"},
        422: {"description": "item_id must be a positive integer"},
    },
)
async def get_item(
    item_id: Annotated[int, Path(ge=1, description="Unique item ID")],
    request: Request,
) -> ItemPublic:
    pool: asyncpg.Pool = request.state.db
    row = await pool.fetchrow(
        "SELECT id, sku, quantity FROM items WHERE id = $1", item_id
    )
    if row is None:
        raise HTTPException(status_code=404, detail=f"Item {item_id} not found")
    return ItemPublic(**dict(row))


@app.post(
    "/items",
    response_model=ItemPublic,
    status_code=201,
    summary="Create a new item",
    tags=["items"],
)
async def create_item(body: ItemCreate, request: Request) -> ItemPublic:
    pool: asyncpg.Pool = request.state.db
    row = await pool.fetchrow(
        """
        INSERT INTO items (sku, quantity, cost_price)
        VALUES ($1, $2, $3)
        RETURNING id, sku, quantity
        """,
        body.sku,
        body.quantity,
        body.cost_price,
    )
    return ItemPublic(**dict(row))
    # cost_price is stored but not returned — response_model=ItemPublic filters it


@app.get(
    "/healthz",
    response_model=HealthResponse,
    include_in_schema=False,   # do not expose in public OpenAPI spec
    tags=["ops"],
)
async def health(request: Request) -> HealthResponse:
    pool: asyncpg.Pool = request.state.db
    await pool.fetchval("SELECT 1")   # lightweight connectivity check
    return HealthResponse(
        status="ok",
        db_pool_size=pool.get_size(),
    )
```

### Key points demonstrated

- `lifespan` replaces `on_startup`/`on_shutdown` entirely; the `finally` block guarantees
  pool closure even if the application panics during startup after pool creation.
- `request.state.db` is the pool injected by `lifespan`; no global variables.
- `response_model=ItemPublic` on `create_item` means `cost_price` is never included in
  the response even though the handler processes it internally.
- `include_in_schema=False` keeps `/healthz` out of the Swagger UI.
- `Annotated[int, Path(ge=1)]` validates path parameters with constraints visible in OpenAPI.

### Running the service

```bash
# Install dependencies
pip install "fastapi[standard]>=0.140" asyncpg "pydantic>=2.13"

# Start with Uvicorn (development)
uvicorn inventory_service:app --host 0.0.0.0 --port 8000 --reload

# Production — Uvicorn supervises its own worker processes
uvicorn inventory_service:app \
    --host 0.0.0.0 --port 8000 \
    --workers 2 \
    --timeout-graceful-shutdown 30
```

### Testing with `TestClient`

```python
# test_inventory.py
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from unittest import mock

import pytest
from fastapi.testclient import TestClient

from inventory_service import app


@asynccontextmanager
async def stub_lifespan(app) -> AsyncIterator[dict]:
    """Takes the place of the real lifespan: no database."""
    pool = mock.AsyncMock()
    pool.fetchrow.return_value = {"id": 1, "sku": "T-001", "quantity": 50}
    yield {"db": pool}


@pytest.fixture
def client(monkeypatch) -> TestClient:
    monkeypatch.setattr(app.router, "lifespan_context", stub_lifespan)
    with TestClient(app) as client:      # the `with` block runs the lifespan
        yield client


def test_get_item_returns_public_fields(client: TestClient) -> None:
    response = client.get("/items/1")
    assert response.status_code == 200
    data = response.json()
    assert "cost_price" not in data        # response_model filtering confirmed
    assert data["sku"] == "T-001"
```

`httpx.ASGITransport` sends no lifespan events. With it `request.state.db` does not exist, and the
route fails.

The `lifespan` override pattern shows one of the main advantages over the old `on_startup`
approach: tests can inject a stub resource pool without a real database.

---

*Cross-references:*
- *For dependency injection on top of ASGI, see `../dependency_injection_in_fastapi/dependency_injection_in_fastapi.md`*
- *For REST API design principles behind these endpoints, see `../../backend/rest_api_design/rest_api_design.md`*
