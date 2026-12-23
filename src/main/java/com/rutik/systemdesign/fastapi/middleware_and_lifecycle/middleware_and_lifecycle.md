# Middleware and Lifecycle

---

## 1. Concept Overview

FastAPI (built on Starlette) exposes two complementary extension points for cross-cutting concerns:
**middleware** and the **application lifecycle**.

Middleware intercepts every HTTP request and response that flows through the application. It runs
before routing, before dependency injection, and before any route handler executes. Each middleware
wraps the entire ASGI app as a callable layer — forming a chain of responsibility where each layer
has the chance to inspect, modify, short-circuit, or augment the request and response.

The application lifecycle controls what happens when the ASGI server starts and stops: database
connection pools must be created before any request arrives, Redis clients must be initialized,
machine learning models must be loaded into GPU memory, and all of these resources must be cleanly
released when the process exits.

Key capabilities covered in this module:

- ASGI middleware stack: wrap order, execution order, `scope`/`receive`/`send` call chain
- `app.middleware("http")` decorator for simple cases
- `BaseHTTPMiddleware` (Starlette) for structured middleware with `Request`/`Response` objects
- Pure ASGI middleware for zero-overhead use cases
- `add_middleware()` ordering — bottom-up execution (last-added = outermost = first on request)
- Built-in middleware: `CORSMiddleware`, `GZipMiddleware`, `TrustedHostMiddleware`, `HTTPSRedirectMiddleware`
- `lifespan` async context manager [FastAPI 0.93+] replacing `@app.on_event`
- `Request.state` for passing data from middleware to route handlers
- `BackgroundTasks` in routes vs middleware
- Session middleware and CORS deep dive: preflight, `allow_origins`, `allow_credentials`
- Exception handler ordering relative to middleware

Python version: 3.13/3.14. FastAPI version: 0.93+. Starlette version: 1.x.

Cross-references:
- ASGI fundamentals: `../fastapi_fundamentals_asgi/fastapi_fundamentals_asgi.md`
- Dependency injection and yield dependencies: `../dependency_injection_in_fastapi/dependency_injection_in_fastapi.md`
- REST API design principles: `../../../hld/case_studies/`

---

## 2. Intuition

> A FastAPI application is like a series of airport security checkpoints before you reach the gate.
> Every passenger (request) passes through each checkpoint in sequence — luggage scanning,
> passport control, boarding pass check — before reaching the plane (route handler). On the way out
> (response), the checkpoints run in reverse order. The gate is the destination; the checkpoints are
> middleware.

**Mental model.** Imagine each middleware as a Russian nesting doll (matryoshka). When you call
`add_middleware(A)` then `add_middleware(B)`, the app becomes `B(A(app))`. On an incoming request,
the outermost doll (B) opens first. When yielding to the inner layer, A opens. Finally the real app
runs. The response travels outward: A processes the response first, then B. The last middleware
added runs first on the request — a counter-intuitive but consistent rule.

**Why it matters.** Without middleware, cross-cutting concerns — request timing, correlation IDs,
authentication tokens, response compression, CORS headers — must be duplicated in every route
handler or dependency. Middleware centralizes these concerns in exactly one place, runs them for
every request unconditionally, and keeps route handlers focused on business logic.

**Key insight.** ASGI middleware operates at the transport layer, below FastAPI's routing,
validation, and dependency injection. This makes it the right place for concerns that must run
regardless of whether the route exists (404s still need CORS headers, timing, and correlation IDs).
It is the wrong place for concerns that need access to the parsed request body or dependency-resolved
objects — use dependencies for those.

---

## 3. Core Principles

**1. The ASGI contract.** Every ASGI middleware must accept `(scope, receive, send)` and call the
inner app with the same or modified versions of those arguments. Forgetting `await
app(scope, receive, send)` breaks the chain entirely — the client receives no response.

**2. Wrap order equals execution order inversion.** Middleware added last wraps the app outermost.
Outermost middleware executes first on request and last on response. The mnemonic: think of a stack
of pancakes — the last one placed is on top and is eaten first.

**3. Middleware runs before routing.** The router, path matching, and dependency injection are all
inside the innermost app. On the way in, middleware cannot access `request.path_params`, the matched
route, or resolved dependencies because none of that has happened yet. On the way out it can read
the matched route: the router writes it to the shared `scope` dict as `scope["route"]` (FastAPI's
`APIRoute` always has; Starlette 1.7.0+ does it for every route and for 405 partial matches),
so after `call_next` returns, `scope["route"].path_format` gives the template `/items/{item_id}`.
That template is relative to the innermost router: it omits a `Mount` prefix and, on FastAPI
0.137+, an `include_router(prefix=...)` prefix (Q3).

**4. `Request.state` is the message bus between layers.** Middleware that needs to pass data to a
route handler (e.g., a decoded user ID from a JWT) attaches it to `request.state.user_id`. The
route handler reads it via `request.state`. No global variables, no thread-locals.

**5. Lifecycle brackets all requests.** Startup runs once before the first request; shutdown runs
once after the last request completes. Any resource initialized in startup is available for the
entire lifetime of the process. Use `lifespan` over `@app.on_event` — the latter is deprecated as
of FastAPI 0.93+.

**6. Exception handlers are not middleware.** `@app.exception_handler` hooks into Starlette's
exception handler chain, which runs inside your middleware, around the router. Middleware wrapping
the whole app can catch exceptions that bubble past those handlers. Order matters: an exception
raised in middleware does not reach them. The one exception is a handler for `Exception` or `500`:
Starlette runs it in `ServerErrorMiddleware`, outside all your middleware.

---

## 4. Types / Architectures / Strategies

### 4.1 `@app.middleware("http")` decorator

The simplest form. FastAPI converts the decorated async function into a `BaseHTTPMiddleware` under
the hood. Suitable for logging, timing, and header injection. It streams responses chunk by chunk,
but `ContextVar` changes made downstream do not reach it (see §10, Pitfall 2).

```python
@app.middleware("http")
async def timing_middleware(request: Request, call_next: Callable) -> Response:
    start = time.perf_counter()
    response = await call_next(request)
    elapsed = (time.perf_counter() - start) * 1000
    response.headers["X-Process-Time-Ms"] = f"{elapsed:.2f}"
    return response
```

### 4.2 `BaseHTTPMiddleware` class

Subclasses `starlette.middleware.base.BaseHTTPMiddleware` and overrides `dispatch`. Provides full
access to `Request` and `Response` objects. Same `ContextVar` limitation as the decorator form.

```python
from starlette.middleware.base import BaseHTTPMiddleware

class CorrelationIDMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        correlation_id = request.headers.get("X-Correlation-ID", str(uuid.uuid4()))
        request.state.correlation_id = correlation_id
        response = await call_next(request)
        response.headers["X-Correlation-ID"] = correlation_id
        return response
```

### 4.3 Pure ASGI middleware

Operates directly on `scope`, `receive`, `send`. No `Request`/`Response` abstraction overhead.
Approximately 20-30 µs faster per request than `BaseHTTPMiddleware` on a fast path because it
avoids the double-wrapping of the receive and send callables. Required when the middleware must read
a `ContextVar` that the endpoint or a dependency sets.

```python
class RawTimingMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(
        self, scope: Scope, receive: Receive, send: Send
    ) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        start = time.perf_counter()

        async def send_with_timing(message: Message) -> None:
            if message["type"] == "http.response.start":
                elapsed = (time.perf_counter() - start) * 1000
                headers = MutableHeaders(scope=message)
                headers.append("X-Process-Time-Ms", f"{elapsed:.2f}")
            await send(message)

        await self.app(scope, receive, send_with_timing)
```

### 4.4 Built-in Starlette / FastAPI middleware

| Middleware | Import | Primary Use |
|---|---|---|
| `CORSMiddleware` | `starlette.middleware.cors` | Cross-origin resource sharing |
| `GZipMiddleware` | `starlette.middleware.gzip` | Response compression (saves 70-80% on JSON >1 KB) |
| `TrustedHostMiddleware` | `starlette.middleware.trustedhost` | Reject requests with bad Host headers |
| `HTTPSRedirectMiddleware` | `starlette.middleware.httpsredirect` | 307 redirect HTTP to HTTPS |
| `SessionMiddleware` | `starlette.middleware.sessions` | Cookie-backed signed sessions |
| `OpenTelemetryMiddleware` | `starlette.middleware.opentelemetry` | Experimental (Starlette 1.7.0+): one HTTP server span per request, named from the route template; needs `opentelemetry-api` |

Starlette 1.7.0+ requires AnyIO `>=4.0,<5`; pin AnyIO 4 before upgrading if another dependency
still holds AnyIO 3.

### 4.5 `lifespan` context manager [FastAPI 0.93+]

An `asynccontextmanager` function passed to `FastAPI(lifespan=...)`. Code before `yield` runs at
startup; code after `yield` runs at shutdown. Resources are stored on `app.state` and accessible
via `request.app.state` in route handlers.

---

## 5. Architecture Diagrams

### Request / Response flow through the middleware stack

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    httpReq(["HTTP Request<br/>via Uvicorn"]) --> cors["CORSMiddleware<br/>added last · outermost"]
    cors --> corr["CorrelationIDMiddleware<br/>added 2nd-to-last"]
    corr --> timing["TimingMiddleware<br/>added first · innermost"]
    timing --> router["Starlette Router<br/>path matching"]
    router --> exc["Exception Handler<br/>chain"]
    exc --> di["Dependency Injection<br/>DAG"]
    di --> handler["Route Handler<br/>business logic"]
    handler -.->|"response reverses<br/>through same stack"| httpResp(["HTTP Response"])

    class httpReq,httpResp io
    class cors,corr,timing,router,exc mathOp
    class di base
    class handler train
```

The last middleware registered sits outermost, so it runs first on the way in and last on
the way out — shown here as the dotted return arrow straight back to the client, reversing
through the exact same stack it entered through.

### Lifespan timeline

```mermaid
stateDiagram-v2
    [*] --> Startup: process start

    state "Startup Block" as Startup
    note right of Startup
        DB pool created
        Redis client connected
        ML model, 2.3 GB VRAM
    end note

    Startup --> Serving: yield

    state "Serving Requests" as Serving
    note right of Serving
        Requests read
        app.state.db and
        app.state.redis
    end note

    Serving --> Draining: SIGTERM received

    state "Draining Connections" as Draining

    Draining --> Shutdown: drain complete

    state "Shutdown Block" as Shutdown
    note right of Shutdown
        DB pool closed
        Redis connection closed
    end note

    Shutdown --> [*]: process exit

    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a
    class Startup,Shutdown io
```

Startup runs exactly once before the first request and shutdown runs exactly once after the
last; every resource created in the startup block — the DB pool, the Redis client, the 2.3 GB
ML model — lives for the entire serving window in between.

### CORS preflight sequence

```mermaid
sequenceDiagram
    participant B as Browser<br/>app.example.com
    participant S as Server<br/>api.example.com

    B->>S: OPTIONS /api/items<br/>Origin: app.example.com
    Note over B,S: preflight request<br/>Access-Control-Request-Method: POST
    S-->>B: 200 OK · ~1 ms overhead
    Note over B,S: preflight response<br/>Access-Control-Allow-Origin<br/>Access-Control-Allow-Methods: POST<br/>Access-Control-Max-Age: 600

    B->>S: POST /api/items<br/>Origin: app.example.com<br/>Authorization: Bearer token
    Note over B,S: actual request
    S-->>B: 201 Created
    Note over B,S: actual response<br/>Access-Control-Allow-Origin
```

The browser caches the preflight result for `max_age` seconds (600 by default), so only the
first cross-origin request to a given endpoint pays the roughly 1 ms `OPTIONS` round-trip —
every request after that within the cache window skips straight to the actual request.

---

## 6. How It Works — Detailed Mechanics

### 6.1 `add_middleware` ordering and the matryoshka wrap

```python
from fastapi import FastAPI, Request
from starlette.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware
import time
import uuid

app = FastAPI()

# Registration order — IMPORTANT: last registered = outermost = runs first on request
app.add_middleware(GZipMiddleware, minimum_size=1000)       # wraps app first (innermost)
app.add_middleware(CorrelationIDMiddleware)                 # wraps GZip(app)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://app.example.com"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)  # wraps Correlation(GZip(app)) — outermost, runs first

# Effective chain: CORSMiddleware -> CorrelationIDMiddleware -> GZipMiddleware -> Router
```

### 6.2 Request timing middleware with concrete numbers

```python
import time
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp


class TimingMiddleware(BaseHTTPMiddleware):
    """Adds X-Process-Time-Ms header. BaseHTTPMiddleware adds ~20-30 µs overhead."""

    def __init__(self, app: ASGIApp, precision: int = 2) -> None:
        super().__init__(app)
        self.precision = precision

    async def dispatch(self, request: Request, call_next) -> Response:
        t0 = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - t0) * 1_000
        response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.{self.precision}f}"
        return response
```

**Put simply.** "Per-middleware microseconds times how many middlewares times requests per second
gives you CPU-seconds burned per second — which is just a count of cores spent on plumbing." The
overhead per request is invisible; the same number multiplied by the stack depth and the traffic is
a line item on your compute bill.

| Symbol | What it is |
|--------|------------|
| `t_mw` | Overhead of one middleware layer, in µs. `~25` for `BaseHTTPMiddleware`, `~1.5` pure ASGI |
| `N` | Stack depth — how many middlewares every request passes through |
| `RPS` | Requests per second the process fleet handles |
| `t_mw x N x RPS` | Overhead in µs/s; divide by `10^6` for CPU-seconds per second |
| CPU-seconds/sec | Reads directly as **cores**. `2.0` means two cores do nothing but middleware |

**Walk one example.** The Section 14 deployment, 40 tenants at 500 req/s each, with the five
middlewares that case study registers. Two are `BaseHTTPMiddleware`. The other three, security
headers, GZip and CORS, are pure ASGI. The time that gzip needs to compress is left out:

```
  RPS = 40 tenants x 500 req/s = 20,000 req/s

  as registered: two BaseHTTPMiddleware at 25 us, three pure ASGI at 1.5 us
    per request   25 us x 2 + 1.5 us x 3  = 54.5 us
    per second   54.5 us x 20,000         = 1,090,000 us = 1.09 CPU-seconds/sec = 1.09 cores

  all five as pure ASGI layers, 1.5 us each
    per request  1.5 us x 5               =  7.5 us
    per second   7.5 us x 20,000          =   150,000 us = 0.15 CPU-seconds/sec = 0.15 cores

  difference : 0.94 cores, recovered by changing two base classes -- no logic changed
```

Sanity-check the scale against the figure in Q9: one `BaseHTTPMiddleware` at 10,000 req/s is
`20-30 us x 10,000 = 200-300 ms` of CPU per second, which is the same arithmetic with `N = 1` and
half the traffic.

**Why this is usually the wrong thing to optimize.** 1.09 cores at 20,000 req/s is `54.5 µs` on a
request that will spend 1 to 50 ms in the database (Q9), so 5% of its latency at most. The number matters in exactly two situations: when the stack is deep and the handler is
trivial (internal services, health-check-heavy fleets), and when P99 budgets are tight enough that
a fixed 50 µs floor is a meaningful fraction. Measure before rewriting a `dispatch` into raw ASGI.

### 6.3 Correlation ID middleware with `Request.state`

```python
import uuid
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response


class CorrelationIDMiddleware(BaseHTTPMiddleware):
    HEADER = "X-Correlation-ID"

    async def dispatch(self, request: Request, call_next) -> Response:
        # Accept from client or generate a new one
        cid = request.headers.get(self.HEADER) or str(uuid.uuid4())
        # Attach to request state — readable by route handlers and dependencies
        request.state.correlation_id = cid
        response = await call_next(request)
        response.headers[self.HEADER] = cid
        return response


# In a route handler:
@app.get("/items")
async def list_items(request: Request) -> dict:
    cid = request.state.correlation_id  # available because middleware ran first
    return {"correlation_id": cid, "items": []}
```

### 6.4 `lifespan` context manager [FastAPI 0.93+]

```python
from contextlib import asynccontextmanager
from typing import AsyncGenerator
from fastapi import FastAPI
import asyncpg
import redis.asyncio as aioredis


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    # --- Startup ---
    app.state.db_pool = await asyncpg.create_pool(
        dsn="postgresql://user:pass@localhost/mydb",
        min_size=5,
        max_size=20,
    )
    app.state.redis = await aioredis.from_url("redis://localhost:6379", decode_responses=True)
    print("Resources initialized")

    yield  # Application serves requests here

    # --- Shutdown ---
    await app.state.db_pool.close()
    await app.state.redis.aclose()
    print("Resources released")


app = FastAPI(lifespan=lifespan)


@app.get("/users/{user_id}")
async def get_user(user_id: int, request: Request) -> dict:
    pool: asyncpg.Pool = request.app.state.db_pool
    row = await pool.fetchrow("SELECT id, email FROM users WHERE id = $1", user_id)
    if row is None:
        raise HTTPException(status_code=404, detail="User not found")
    return dict(row)
```

### 6.5 Pure ASGI middleware

```python
from starlette.types import ASGIApp, Scope, Receive, Send, Message
from starlette.datastructures import MutableHeaders


class SecurityHeadersMiddleware:
    """Pure ASGI: no BaseHTTPMiddleware task or memory-stream overhead."""

    HEADERS = {
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
        "Referrer-Policy": "strict-origin-when-cross-origin",
    }

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in self.HEADERS.items():
                    headers.append(name, value)
            await send(message)

        await self.app(scope, receive, send_with_headers)


app.add_middleware(SecurityHeadersMiddleware)
```

### 6.6 CORS configuration

```python
from starlette.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://app.example.com", "https://admin.example.com"],
    allow_origin_regex=r"https://.*\.example\.com",  # wildcard subdomain
    allow_credentials=True,          # sends Access-Control-Allow-Credentials: true
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Correlation-ID"],
    expose_headers=["X-Process-Time-Ms", "X-Correlation-ID"],
    max_age=600,                     # preflight cached for 10 minutes; default 600 s
)
# Preflight (OPTIONS) responses add ~1 ms RTT for cross-origin requests.
# max_age=600 means the browser reuses the preflight result for 10 minutes,
# cutting the per-request CORS overhead to near zero for repeat callers.
```

**The idea behind it.** "`max_age` is how long the browser is allowed to stop asking, so the number
of `OPTIONS` round-trips is just the day divided by that value — per endpoint, per browser." It is a
cache TTL wearing a CORS name, and it trades round-trips against how fast a policy change propagates.

| Symbol | What it is |
|--------|------------|
| `max_age` | Seconds the browser may reuse a preflight result. Sent as `Access-Control-Max-Age` |
| `86400 / max_age` | Preflights per day, for one browser against one endpoint+method pair |
| cache key | `(origin, path, method, headers)` — a *new* endpoint means a *new* preflight |
| staleness | Up to `max_age` seconds during which a browser still enforces the old policy |

**Walk one example.** Same traffic, two `max_age` settings:

```
  max_age =   600 s (10 min, the default)  ->  86,400 / 600   = 144 preflights/day/endpoint
  max_age = 86,400 s (24 h, the maximum
            Chrome honours -- Firefox caps at 86,400 too)  ->  86,400 / 86,400 = 1 preflight/day

  fleet view: 40 tenant origins x 10 endpoints at max_age = 600
    144 x 10 x 40 = 57,600 OPTIONS requests/day

  against the same day's real traffic (20,000 req/s x 86,400 s = 1.728e9 requests)
    57,600 / 1.728e9 = 0.003% of requests
```

The fleet total looks large and is negligible — which is the actual lesson. The `~1 ms` preflight
cost is a *first-request latency* problem for each browser, not a throughput problem for the server,
so raise `max_age` to smooth cold-start latency and lower it while the CORS policy is in flux: at
`86400`, a tightened `allow_origins` list takes up to a full day to take effect in a browser that
already cached the permissive answer.

### 6.7 Exception handler vs middleware exception handling

<!-- clip error-raised-in-middleware-misses-the-handlers -->

```python
from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse


# This runs INSIDE all middleware and catches HTTPException from route handlers
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, "correlation_id": getattr(request.state, "correlation_id", None)},
    )


# Middleware can catch exceptions that match no exception handler
class UnhandledExceptionMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        try:
            return await call_next(request)
        except Exception as exc:
            # Log the full traceback here before returning 500
            import logging
            logging.exception("Unhandled exception for %s %s", request.method, request.url)
            return JSONResponse(status_code=500, content={"detail": "Internal server error"})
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

    handler["Route Handler<br/>raises exception"] --> check{"Matching<br/>@app.exception_handler?"}
    check -->|"yes"| inside["Handled inside<br/>routing layer"]
    check -->|"no"| escape["Escapes past all<br/>exception handlers"]
    inside --> resp1(["JSON error response<br/>correct status code"])
    escape --> mw["Middleware try/except<br/>catches as last resort"]
    mw --> resp2(["Generic 500<br/>Internal Server Error"])

    class handler train
    class check mathOp
    class inside train
    class escape lossN
    class mw mathOp
    class resp1 io
    class resp2 lossN
```

Starlette looks for a handler for the exception's type, then for each of its base classes, so a
handler for `LookupError` also catches a `KeyError`. An exception with no match escapes this layer
and reaches a middleware `try`/`except`. A handler for `Exception` itself is a last resort of its
own: Starlette runs it in `ServerErrorMiddleware`, outside all your middleware, so its 500 has no
CORS or correlation headers. A 500 that needs those headers belongs in a middleware `try`/`except`.

---

## 7. Real-World Examples

**Stripe webhooks.** Stripe signs each webhook that it sends, and your service checks the
`Stripe-Signature` HMAC header against the raw request body. Middleware can do this check and
answer 400 for a bad signature, before any route handler runs. The check needs the raw bytes, and
the handler needs them again. `BaseHTTPMiddleware` replays them after `await request.body()`, and
pure ASGI middleware has to replay them itself (§10, Pitfall 4).

**Notion.** Multi-tenant APIs use middleware to extract the `X-Workspace-ID` header and set
`request.state.workspace_id`. Every downstream database query then automatically scopes to that
workspace. The lifespan block initializes a per-process connection pool pointing at a read-replica
for GET requests and the primary for mutations — that decision is made once at startup, not per
request.

**OpenAI API gateway.** `GZipMiddleware` with `minimum_size=1000` compresses JSON responses. On a
10 KB JSON payload, gzip achieves 70-80% compression, reducing bandwidth from ~10 KB to ~2 KB.
Since Starlette 1.5.0 the middleware compresses and flushes each chunk of a streaming response,
and its default `exclude_content_types` list includes `text/event-stream`, so token-by-token SSE
passes through uncompressed with no per-route opt-out.

**What it means.** "Compression ratio times payload size times requests per second is bandwidth
saved per second — the only form in which a percentage becomes a number you can put on an invoice."
A `70-80%` reduction says nothing on its own; multiplied by traffic it is the whole justification.

| Symbol | What it is |
|--------|------------|
| ratio | Fraction of bytes gzip removes. `0.70-0.80` for JSON, which is highly repetitive |
| `minimum_size` | Floor below which GZip does not bother, `1000` bytes here (Starlette default 500) |
| payload | Uncompressed response body — the `~10 KB` JSON in this example |
| `ratio x payload x RPS` | Bytes/second saved on the wire |

**Walk one example.** The 10 KB payload above, then the same setting at case-study traffic:

```
  one response
    at 70% : 10 KB -> 3.0 KB   saved 7.0 KB
    at 80% : 10 KB -> 2.0 KB   saved 8.0 KB     <- the ~2 KB figure quoted above

  at 20,000 req/s (Section 14 traffic), 8 KB saved each
    8 KB x 1024 x 20,000  = 163,840,000 bytes/s = 0.164 GB/s = 1.31 Gbit/s
```

That is the number that pays for the CPU: 1.31 Gbit/s of egress removed for a few microseconds of
deflate per response. It also explains `minimum_size`: on a 200-byte response the same 80% saves
160 bytes, which does not cover one TCP segment's worth of overhead plus the compression call — so
the threshold exists to keep the ratio from being applied where the multiplication comes out small.

**Cloudflare Workers (Python ASGI target).** The `TrustedHostMiddleware` with
`allowed_hosts=["api.example.com", "*.example.com"]` ensures requests that bypass the CDN and
hit the origin directly are rejected with 400. This prevents host-header injection attacks where
an attacker forges the `Host:` header to manipulate URL generation or routing logic.

**Internal ML serving platform.** The lifespan block loads a 7B-parameter model into GPU memory
(takes ~8 seconds on an A10G GPU). When the GPU is missing, the load raises before `yield`, Uvicorn
logs "Application startup failed" and exits with code 3. Kubernetes restarts the pod, and the
`CrashLoopBackOff` alerts on-call.

---

## 8. Tradeoffs

### Middleware approach comparison

| Approach | Overhead | Sees downstream `ContextVar` changes | Complexity | Access to Request obj |
|---|---|---|---|---|
| `@app.middleware("http")` | ~20-30 µs | No (app runs in a separate task) | Low | Yes |
| `BaseHTTPMiddleware` subclass | ~20-30 µs | No (app runs in a separate task) | Medium | Yes |
| Pure ASGI middleware | ~1-2 µs | Yes | High | No (raw scope only) |

All three stream response chunks as they are produced.

```mermaid
quadrantChart
    title Choosing a middleware implementation
    x-axis Low Overhead --> High Overhead
    y-axis Drops ContextVar changes --> Keeps ContextVar changes
    quadrant-1 Rarely needed
    quadrant-2 Best for hot paths
    quadrant-3 Uncommon combination
    quadrant-4 Convenient but drops ContextVar changes
    "Pure ASGI middleware": [0.12, 0.88]
    "BaseHTTPMiddleware": [0.68, 0.15]
    "app.middleware decorator": [0.62, 0.10]
```

Pure ASGI middleware is the only option in the low-overhead quadrant that keeps `ContextVar`
changes; both `BaseHTTPMiddleware` and the `@app.middleware` decorator land in the same corner
because both run the downstream app in a separate anyio task with a copied context and relay its
messages through a memory stream.

### Lifecycle approach comparison

| Approach | Status | Startup exception handling | Type safety | Test-ability |
|---|---|---|---|---|
| `@app.on_event("startup")` | Deprecated (0.93+) | Stops the process, but no shutdown hook runs | Weak | Hard to mock |
| `lifespan` + `asynccontextmanager` | Recommended | Stops the process, and a `try`/`finally` can clean up | Strong | Easy via `app.state` injection |
| `dependency_overrides` in tests | Test-only | N/A | Strong | Designed for this |

### CORS tradeoffs

| Setting | Permissive value | Secure value | Risk of permissive |
|---|---|---|---|
| `allow_origins` | `["*"]` | explicit list | Credential theft if combined with `allow_credentials=True` |
| `allow_credentials` | `True` | `False` | With `allow_origins=["*"]`, Starlette echoes each caller's origin, so any site can read answers with cookies |
| `max_age` | `86400` (24 h) | `600` (10 min) | Stale CORS policy cached in browser after policy changes |
| `allow_methods` | `["*"]` | explicit list | Allows DELETE/PATCH from unexpected origins |

---

## 9. When to Use / When NOT to Use

### Use middleware when:

- The concern applies to **every** request, including 404s and 500s (timing, CORS, security headers,
  correlation IDs)
- You need to act **before routing** (host validation, IP allowlisting, rate limiting by IP)
- You need to act on **every response** regardless of which route handler generated it (response
  compression, adding standard headers)
- You need to catch exceptions that escape all route-level exception handlers

### Do NOT use middleware when:

- The concern only applies to **some routes** — use a dependency on those routes instead
- You need access to **parsed request body** or **Pydantic-validated models** — the body is a
  stream; middleware that reads it prevents the route handler from reading it again unless you
  re-wrap the receive callable (complex and error-prone)
- You need **route-level context** such as `path_params` or a dependency-resolved object before
  the handler runs: none of these exist yet. Only the matched route (`scope["route"]`) is readable,
  and only after `call_next` returns
- You are writing **per-user auth logic** — put it in a `Security()` dependency so it is visible
  in OpenAPI and testable in isolation

### Use `lifespan` when:

- Initializing database connection pools, cache clients, HTTP session pools
- Loading large artifacts (ML models, configuration files, compiled regex patterns)
- Starting background tasks that must run for the lifetime of the process
- Registering cleanup callbacks (closing pools, flushing log buffers)

### Do NOT use `lifespan` for:

- Per-request setup/teardown — use `yield` dependencies for that
- Configuration that should reload without a process restart — use `@RefreshScope`-style patterns
  with a background thread watching config files

---

## 10. Common Pitfalls

### Pitfall 1: Using deprecated `@app.on_event` instead of `lifespan`

```python
# BROKEN: deprecated since FastAPI 0.93, and nothing ties the two halves together
@app.on_event("startup")
async def startup() -> None:
    app.state.db = await asyncpg.create_pool(dsn=settings.database_url)

@app.on_event("shutdown")
async def shutdown() -> None:
    await app.state.db.close()

# Problems:
# 1. Deprecated. Starlette 1.0 removed on_event; FastAPI keeps its own copy.
# 2. Startup and shutdown are two functions. When startup raises midway, the
#    shutdown hook does not run, so what is already open stays open.
# 3. The two functions can share data only through app.state or globals.
# 4. When you pass lifespan= too, FastAPI skips the on_event hooks.
```

```python
# FIX: use lifespan [FastAPI 0.93+]
from contextlib import asynccontextmanager
from typing import AsyncGenerator
import asyncpg
from fastapi import FastAPI


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    # Startup — exception here aborts startup cleanly; process exits non-zero
    app.state.db = await asyncpg.create_pool(dsn=settings.database_url)
    try:
        yield  # app serves requests
    finally:
        # Shutdown runs even if an exception reaches the yield
        await app.state.db.close()


app = FastAPI(lifespan=lifespan)
# Benefits:
# 1. Single cohesive block — startup and shutdown logic together.
# 2. `finally` runs the cleanup for everything opened before the `try`.
# 3. A startup exception stops Uvicorn with exit code 3; Kubernetes restarts the pod.
# 4. Works correctly with httpx.AsyncClient / TestClient in pytest.
```

---

### Pitfall 2: `BaseHTTPMiddleware` never sees `ContextVar` changes made downstream

<!-- clip value-set-in-the-handler-never-comes-back -->

```python
# BROKEN: a dependency sets a ContextVar; BaseHTTPMiddleware reads the old value.
# call_next() runs the app in a separate anyio task with a copied context, so a
# .set() in the endpoint or a dependency never propagates back to dispatch().

import contextvars
from starlette.middleware.base import BaseHTTPMiddleware

user_id: contextvars.ContextVar[str | None] = contextvars.ContextVar("user_id", default=None)


class BrokenAuditMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        logger.info("request done", extra={"user_id": user_id.get()})  # always None
        return response

# Symptom: every audit line logs user_id=None although the auth dependency set it.
# A BaseHTTPMiddleware placed outside a pure ASGI middleware breaks it the same way.
```

```python
# FIX: pure ASGI middleware awaits the app in the same task, so async code's
# ContextVar changes are visible after it returns.

from starlette.types import ASGIApp, Scope, Receive, Send


class AuditMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        await self.app(scope, receive, send)
        logger.info("request done", extra={"user_id": user_id.get()})

# A sync def dependency runs in a worker thread with a copied context, so its
# .set() is lost either way; write such values to request.state instead.
```

---

### Pitfall 3: `add_middleware` order confusion

```python
# BROKEN: developer wants TimingMiddleware to time only the business logic,
# but added it last (making it outermost, so it runs first)

app.add_middleware(CORSMiddleware, allow_origins=["*"])
app.add_middleware(TimingMiddleware)  # LAST added = OUTERMOST = runs before CORS

# Effective chain: TimingMiddleware -> CORSMiddleware -> Router
# The timer starts BEFORE CORS runs, so the CORS work is in the number.
# When CORS answers a preflight itself, TimingMiddleware records that time too.
```

```python
# FIX: add outermost-intended middleware LAST

app.add_middleware(TimingMiddleware)    # add FIRST -> innermost -> closest to route handler
app.add_middleware(CORSMiddleware, allow_origins=["*"])  # add LAST -> outermost -> runs first

# Effective chain: CORSMiddleware -> TimingMiddleware -> Router
# CORSMiddleware answers a preflight itself, so the timer never sees one.
# Timing now measures only the work behind CORS.
```

---

### Pitfall 4: Reading the request body in pure ASGI middleware drains `receive`

<!-- clip middleware-reads-the-body-and-the-handler-waits -->

```python
# BROKEN: pure ASGI middleware reads the body from receive() and then passes the
# original receive on. The ASGI receive channel is one-shot: the handler gets no
# body messages, and on uvicorn its receive() waits until the client disconnects.

class BrokenBodyLoggingMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        chunks, more = [], True
        while more:
            message = await receive()
            chunks.append(message.get("body", b""))
            more = message.get("more_body", False)
        logger.info("body bytes=%d", len(b"".join(chunks)))
        await self.app(scope, receive, send)       # handler's body is gone
```

```python
# FIX: replay the cached body once, then hand later calls to the real receive

from starlette.types import ASGIApp, Message, Receive, Scope, Send


class BodyLoggingMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        chunks, more = [], True
        while more:
            message = await receive()
            chunks.append(message.get("body", b""))
            more = message.get("more_body", False)
        body = b"".join(chunks)
        replayed = False

        async def replay() -> Message:
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": body, "more_body": False}
            return await receive()

        logger.info("body bytes=%d", len(body))
        await self.app(scope, replay, send)
# BaseHTTPMiddleware has done this replay itself since Starlette 0.28.0, so
# await request.body() in dispatch() leaves the handler's body intact.
# Logging bodies in production leaks credentials; log metadata instead.
```

---

## 11. Technologies & Tools

| Tool / Library | Role | Key Feature | Limitation |
|---|---|---|---|
| Starlette `BaseHTTPMiddleware` | Structured middleware base class | `Request`/`Response` objects; simple `dispatch` override; replays the request body to the handler | Downstream `ContextVar` changes do not reach it; ~20-30 µs per request |
| Starlette pure ASGI | Low-level middleware | Same task as the app; direct `scope/receive/send` access | Verbose; no `Request` abstraction; must replay `receive` itself after reading the body |
| `CORSMiddleware` (Starlette) | CORS header injection | Handles preflight automatically; `allow_origin_regex` | Must be outermost to work correctly |
| `GZipMiddleware` (Starlette) | Response compression | 70-80% size reduction on JSON >1 KB; `minimum_size` threshold; per-chunk flush on streams (1.5.0+) | Adds latency for small payloads (<1 KB); `exclude_content_types` skips `text/event-stream` by default |
| `slowapi` | Rate limiting middleware | Redis-backed; `@limiter.limit("100/minute")` per route | Not built-in; adds Redis dependency |
| `starlette-csrf` | CSRF protection | Cookie + header double-submit pattern | Must coordinate with SPA frameworks |
| Starlette `OpenTelemetryMiddleware` | HTTP server spans | Span name and `http.route` from the matched route template; `excluded_urls` regexes; one span even if added twice | Experimental: API and emitted telemetry can change in a minor release; FastAPI 0.142+ records request spans natively, see [observability](../observability_and_monitoring/observability_and_monitoring.md) |
| `asgi-correlation-id` | Correlation ID propagation | Structlog integration; UUID v4 auto-generation | Third-party library; audit before production use |

---

## 12. Interview Questions with Answers

**Q1: What is the execution order of middleware in FastAPI when you call `add_middleware` three times?**
**Short:** The last middleware added wraps outermost and runs first on the request, last on the response.

The last middleware added is the outermost layer and executes first on the request. If you call
`add_middleware(A)`, `add_middleware(B)`, `add_middleware(C)`, the effective wrap is `C(B(A(app)))`.
On a request: C runs first, then B, then A, then the router. On a response: A processes first,
then B, then C. The mnemonic is a stack — last in, first out on the request side. Always trace
the `add_middleware` call order carefully when debugging middleware interactions.

**Q2: Does `BaseHTTPMiddleware` buffer streaming responses, and what is its real limitation?**
**Short:** No. call_next relays chunks through a memory stream as they arrive; the documented limit is that ContextVar changes made downstream never reach dispatch().

`call_next(request)` runs the downstream app in a separate anyio task and returns a response
whose body iterator reads from a memory stream, so `StreamingResponse` and SSE chunks reach the
client as they are produced. The body is only buffered if your own `dispatch()` drains
`response.body_iterator`, for example to hash it. Starlette's docs list one known limitation:
because the app runs in a separate task with a copied context, a `ContextVar` set in the
endpoint or a dependency is not visible in `dispatch()`, and a `BaseHTTPMiddleware` placed
outside a pure ASGI middleware breaks propagation for that one too. The fix is pure ASGI
middleware, which awaits the app in the same task.

**Q3: Your metrics middleware labels requests by `request.url.path` and Prometheus memory keeps growing. How do you get a route label if middleware runs before routing?**
**Short:** Read scope["route"].path_format after call_next returns, then add the prefixes it omits: the Mount root_path and, on FastAPI 0.137+, the include_router prefix.

Every distinct path value (`/items/1`, `/items/2`, ...) creates a new time series, so a label taken
from the raw URL grows without bound. The route template is bounded by the number of routes. The
router writes the matched route into the same `scope` dict the middleware holds, so it is readable
once the inner app has returned:

```python
async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
    await self.app(scope, receive, send)
    route = scope.get("route")
    label = getattr(route, "path_format", None) or "unmatched"   # 404s have no route
    REQUESTS.labels(method=scope["method"], route=label).inc()
```

FastAPI's `APIRoute` has always set `scope["route"]`; Starlette 1.7.0 sets it for every route type
and for 405 partial matches. The innermost router writes last, so the template is relative to it.
Under a `Mount`, prepend `scope["root_path"]`. On FastAPI 0.137+, `scope["route"]` is the
`APIRoute` as declared, so `GET /v1/items/42` on a router included with `prefix="/v1"` gives
`/items/{item_id}` (measured on FastAPI 0.143.0) and `/v1` and `/v2` traffic merge into one
series. Build a map at startup from `fastapi.routing.iter_route_contexts(app.routes)`, keyed by
`id(ctx.original_route)`, whose `ctx.path_format` carries every prefix (see
[routing](../routing_and_request_handling/routing_and_request_handling.md), 6.10). Map 404s to one
fixed label, otherwise scanners probing random paths are the next cardinality leak.

**Q4: How do you pass data from middleware to a route handler?**
**Short:** Attach data to request.state in middleware, then read it in the handler via request.state.

Attach data to `request.state` in middleware (e.g., `request.state.user_id = decoded_jwt["sub"]`).
The route handler reads it via `request: Request` parameter as `request.state.user_id`. Starlette's
`State` is a simple attribute bag scoped to the request lifetime. Avoid thread-locals or module-level
globals — they break under async concurrency and multiple worker processes.

**Q5: What is the difference between `@app.exception_handler` and a try/except in middleware?**
**Short:** Exception handlers run inside your middleware, so a middleware try/except also sees errors with no matching handler and errors from other middleware below it.

`@app.exception_handler` hooks into Starlette's exception handling chain, which runs inside all your
middleware. It catches exceptions from route handlers and dependencies, by type or base class.
Middleware wraps that layer, so a try/except in middleware can catch exceptions that match no
handler, and ones raised by other middleware below it. A handler for `Exception` or `500` is a
special case: Starlette runs it in `ServerErrorMiddleware`, outside all your middleware, so it also
sees middleware errors, but its answer gets no CORS or correlation headers. For a last-resort 500
with those headers use middleware; for HTTP meaning of a known error use `@app.exception_handler`.

**Q6: Why was `@app.on_event("startup")` deprecated in favor of `lifespan`?**
**Short:** lifespan keeps startup and shutdown in one function, so a try/finally can close what was opened; with on_event a failed startup runs no shutdown hook.

Two reasons: (1) `on_event` splits startup and shutdown into separate functions, which can share
data only through `app.state` or globals; (2) when `on_event("startup")` raises partway through, no
shutdown hook runs, so whatever is already open stays open. `lifespan` is one
`asynccontextmanager` function, so a `try`/`finally` around the `yield` closes what was opened
before the `try`. Open the first resource, start the `try`, then open the next one. Both forms stop
the process when startup raises: Uvicorn exits with code 3. Starlette 1.0 removed `on_event`, and
FastAPI keeps its own copy for old code.

**Q7: How do you initialize a database connection pool at startup and make it available to all route handlers?**
**Short:** Create the pool before yield in lifespan and store it on app.state for handlers to reuse.

Use the `lifespan` context manager: create the pool before `yield` and assign it to `app.state.db`.
Route handlers access it via `request.app.state.db`. Alternatively, define a dependency
`async def get_db(request: Request)` that returns `request.app.state.db` — this makes the pool
injectable through the standard `Depends()` mechanism, which is easier to mock in tests via
`dependency_overrides`.

**Q8: What does `allow_credentials=True` in CORSMiddleware do, and why can it not be combined with `allow_origins=["*"]`?**
**Short:** Browsers refuse `*` with credentials, so Starlette echoes each caller's origin instead, and then every site can read answers made with the user's cookies.

`allow_credentials=True` causes CORSMiddleware to add `Access-Control-Allow-Credentials: true`
to responses, which instructs browsers to include cookies and Authorization headers in
cross-origin requests. The CORS specification forbids the wildcard `"*"` value for
`Access-Control-Allow-Origin` when credentials are enabled. Starlette gets around that: with
`allow_origins=["*"]` and `allow_credentials=True` it sends back the origin of the caller, so the
browser accepts it. The combination does not fail. It lets every website read answers that were
made with the user's cookies. Always specify an explicit origin list when using
`allow_credentials=True`.

**Q9: What is the overhead of `BaseHTTPMiddleware` compared to pure ASGI middleware?**
**Short:** BaseHTTPMiddleware adds roughly 20-30 microseconds per request versus 1-2 for pure ASGI middleware.

`BaseHTTPMiddleware` runs the downstream app in a separate anyio task and relays every response
message through a memory stream to present a `Response` object to `dispatch()`. This adds approximately
20-30 µs of overhead per request on fast paths. For a service handling 10,000 req/s, that is
200-300 ms of cumulative CPU overhead per second. Pure ASGI middleware adds roughly 1-2 µs.
The difference is rarely the bottleneck (database queries dominate at 1-50 ms), but matters for
high-frequency internal services where P99 latency targets are tight.

**Q10: How do you write middleware that correctly handles both HTTP and WebSocket connections?**
**Short:** Check scope["type"] at the top of middleware to branch HTTP, WebSocket, and lifespan handling.

Check `scope["type"]` at the start of `__call__`. For `"http"` connections, apply HTTP-specific
logic. For `"websocket"` connections, either pass through unchanged (`await self.app(scope, receive, send)`)
or apply WebSocket-specific logic. Always handle the `"lifespan"` type as a pass-through —
failing to do so prevents the lifespan startup/shutdown protocol from running.
`BaseHTTPMiddleware` handles this automatically; pure ASGI middleware requires explicit type checking.

**Q11: How do you test a FastAPI application that uses `lifespan` for startup?**
**Short:** Use TestClient as a context manager, or wrap the app in LifespanManager for async tests — ASGITransport alone never runs lifespan.

Use Starlette's `TestClient` as a context manager — `with TestClient(app) as client:` — which
runs `lifespan.startup` on enter and `lifespan.shutdown` on exit. The trap is the async path:
`httpx.AsyncClient` reaches the app through `ASGITransport`, which implements only the `http`
scope and **never sends a lifespan event**, so every resource your `lifespan` created is still
`None` inside the test. For an async test, drive the protocol yourself:

```python
from asgi_lifespan import LifespanManager
from httpx import ASGITransport, AsyncClient

async with LifespanManager(app) as manager:
    async with AsyncClient(
        transport=ASGITransport(app=manager.app), base_url="http://test"
    ) as client:
        ...
```

Pass `manager.app`, not `app` — the manager hands back a wrapped application, and using the
bare one skips the startup you added the manager for. Scope the fixture at module or session
level so a single initialized app is shared across tests, since paying startup and shutdown
per test is the usual reason an async suite crawls. Note that `AsyncClient` has no `app=`
parameter at all; passing one raises `TypeError`.

**Q12: What is `Request.state` and what is its scope?**
**Short:** A per-request attribute bag: keys set on it die with the request, but it starts as a shallow copy of the lifespan state, so objects yielded by lifespan are shared.

`Request.state` is a `starlette.datastructures.State` instance, a simple object that accepts
arbitrary attribute assignments (`request.state.foo = "bar"`). Each request gets its own, built
from a shallow copy of the ASGI lifespan state, and it is discarded when the request completes.
A key set or rebound on it is never seen by another request, but a mutable object the lifespan
yielded (a pool, a client, a list) is the same object in every request. It is not
accessible outside the request lifecycle. Use it to pass middleware-set values (correlation IDs, authenticated user objects) to
route handlers without function-signature coupling.

**Q13: When should you use `BackgroundTasks` in a route handler vs a dedicated task queue?**
**Short:** BackgroundTasks runs in-process after the response; use a real task queue for slow or critical work.

`BackgroundTasks` runs the task in the same Uvicorn worker process after the response is sent: an
`async def` task on the event loop, a `def` task in a thread of the pool. It is appropriate for fast, non-critical
tasks: sending a confirmation email (50-200 ms), writing an audit log entry, or invalidating a
cache key. Use a dedicated task queue (Celery, ARQ, Dramatiq) when: the task takes longer than
1-2 seconds, failure must be retried with exponential backoff, tasks must survive process restarts,
or task volume exceeds what a single worker can handle. `BackgroundTasks` in middleware is an
anti-pattern: middleware's `call_next` must complete before the response is sent, so tasks
registered there block the response. A route's own `BackgroundTasks` behind a `BaseHTTPMiddleware`
start only after the last body chunk reaches the client on Starlette 1.7.0+; older versions started
them while the middleware was still streaming the tail of the response.

**Q14: Does reading `request.body()` inside `BaseHTTPMiddleware.dispatch()` leave the route handler an empty body?**
**Short:** No. Since Starlette 0.28.0 BaseHTTPMiddleware caches the body and replays it to the handler; pure ASGI middleware that reads receive() must replay it itself.

The ASGI `receive` channel is one-shot: once a message is read it cannot be read again.
`BaseHTTPMiddleware` wraps the request in a caching `Request` subclass, and since Starlette
0.28.0 (2023-06-07) `call_next` feeds the cached bytes to the handler, so `await request.body()`
in `dispatch()` is safe. Pure ASGI middleware has no such wrapper. If it drains `receive()` and
passes the original callable on, the handler gets no body messages, and on uvicorn its next
`receive()` waits until the client disconnects. The fix is to pass a replacement `receive` that
returns the cached body once and then delegates to the real one (§10, Pitfall 4).

**Q15: What does `GZipMiddleware`'s `minimum_size` threshold control, and how does the middleware treat SSE and WebSocket traffic?**
**Short:** minimum_size skips compressing small bodies; text/event-stream is excluded by default, so SSE passes uncompressed, and WebSocket scopes bypass it.

`minimum_size` sets the smallest response body, in bytes, that `GZipMiddleware` will compress.
Bodies below the threshold (default 500 bytes) pass through uncompressed because the compression
overhead outweighs the savings on small payloads, while a JSON response over 1 KB typically saves
70-80% of its wire size. The middleware acts only on `http` scopes, so WebSocket traffic passes
through untouched. Since Starlette 1.5.0 it compresses and flushes each chunk of a streaming
response, skips `206` responses, and excludes the types in `exclude_content_types`, whose default
`DEFAULT_EXCLUDED_CONTENT_TYPES` includes `text/event-stream` (1.8.0 added gRPC types). SSE
therefore needs no per-route opt-out; extend that list to exclude further types.

**Q16: What does `TrustedHostMiddleware` protect against, and what happens on a `Host` header mismatch?**
**Short:** TrustedHostMiddleware rejects requests with an unrecognized Host header, blocking header injection.

`TrustedHostMiddleware` validates the incoming `Host` header against an explicit allowlist and
rejects any request whose header does not match. This prevents HTTP Host header injection attacks
that exploit apps generating absolute URLs — password reset links, redirect targets — from the
unvalidated `Host` value, and a spoofed header receives a `400 Bad Request` before it reaches any
route handler or middleware below it in the stack. Always configure an explicit `allowed_hosts`
list in production rather than the permissive `["*"]` default.

**Q17: What should happen if the code before `yield` in a `lifespan` context manager raises an exception?**
**Short:** An exception before yield in lifespan aborts startup entirely, so the server never accepts traffic.

The exception propagates out of the `lifespan` context manager and Uvicorn aborts startup
entirely — the ASGI server never begins accepting connections and the process exits with a
non-zero code. This is the intended fail-fast behavior: a service that cannot reach its
database or Redis at startup should crash immediately rather than accept traffic it cannot
serve, which is exactly why connection-pool creation belongs before the `yield` rather than
being deferred to first use inside a route handler.

---

## 13. Best Practices

**Keep middleware lean.** Middleware runs on every single request. Even 1 µs of unnecessary
work at 10,000 req/s is 10 ms of wasted CPU per second. Avoid database calls, cache lookups,
or JSON parsing in middleware — those belong in dependencies.

**Use pure ASGI middleware when it reads a `ContextVar` set downstream.** `BaseHTTPMiddleware`
streams responses correctly but runs the app in a separate task, so those changes never reach
`dispatch()`. Never drain `response.body_iterator` in `dispatch()` on a streaming route. Consider
pure ASGI middleware uniformly for performance-sensitive services.

**Register CORSMiddleware last (outermost).** CORS headers must be present on every response,
including 400s and 500s. If CORSMiddleware is not the outermost layer, an error response from
an inner middleware may be returned without CORS headers, causing the browser to report a CORS
error instead of the actual error, making debugging much harder. Starlette writes the 500 for an
unhandled exception outside all your middleware, so that one never has CORS headers. Catch the
exception in an inner middleware and return a 500 from there.

**Always use `lifespan` over `@app.on_event`.** New code should never use `@app.on_event`. The
deprecation was intentional and the replacement is more correct. In existing codebases, migrate
proactively — the refactor is mechanical and takes under 10 minutes.

**Store shared resources on `app.state`, not module globals.** Module-level globals make testing
difficult (they persist between test runs), complicate multi-process deployments, and can cause
subtle race conditions during startup. `app.state` is attached to the specific `FastAPI` instance,
making it possible to create isolated instances in tests with `dependency_overrides`.

**Inject `request.state` values via a thin dependency.** Rather than having every route handler
import and read `request.state.correlation_id` directly, wrap it:
```python
def get_correlation_id(request: Request) -> str:
    return request.state.correlation_id
```
This makes the contract explicit in function signatures and is trivially testable.

**Set `max_age` on CORS preflight responses.** The default `max_age=600` (10 minutes) means
browsers re-issue the `OPTIONS` preflight once per 10 minutes per endpoint. For stable APIs in
production, `max_age=86400` (24 hours) further reduces OPTIONS round-trips. Reducing it during
active API changes prevents stale preflight responses from blocking deployments.

**Log structured metadata, never raw bodies.** Request body logging in middleware is tempting for
debugging but dangerous in production (passwords, tokens, PII). Log only: method, URL path,
status code, response time, correlation ID, content-type, and content-length. For selective body
logging, use a dedicated route-level dependency that is opt-in per route.

---

## 14. Case Study

### Scenario: Multi-tenant SaaS API with request tracing, security headers, and fail-fast startup

A B2B SaaS company operates a FastAPI service that serves 40 enterprise tenants. Each tenant sends
up to 500 req/s. The requirements:

1. Every request must carry a correlation ID for distributed tracing.
2. Responses must include timing headers for SLA reporting.
3. CORS must allow tenant-specific frontend origins.
4. Security headers must be present on all responses.
5. Database connection pool and Redis client must be initialized once at startup and
   cleanly released on shutdown.
6. Startup failures must crash the process (not silently continue with no DB connection).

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

    incoming(["Incoming Request"]) --> cors["CORS middleware<br/>added last · outermost<br/>preflight returns here"]
    cors --> gzip["GZip middleware<br/>bodies from 1,000 bytes"]
    gzip --> security["Security headers middleware<br/>pure ASGI · CSP, HSTS"]
    security --> corr["Correlation ID middleware<br/>sets correlation_id"]
    corr --> timing["Timing middleware<br/>added first · innermost"]
    timing --> router["FastAPI Router<br/>route matching"]
    router --> depends["Depends graph<br/>DB session, tenant, auth"]
    depends --> handler["Route Handler<br/>business logic only"]

    class incoming io
    class cors,gzip,security,corr,timing,router mathOp
    class depends base
    class handler train
```

Five middlewares wrap the router in this tenant stack: `CORSMiddleware` is registered last
(outermost) so preflight requests never reach business logic, and `TimingMiddleware` is
registered first (innermost) so it measures only the work done after CORS and security checks
pass.

#### Implementation

```python
from __future__ import annotations

import time
import uuid
from contextlib import asynccontextmanager
from typing import Annotated, AsyncGenerator

import asyncpg
import redis.asyncio as aioredis
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.datastructures import MutableHeaders
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.gzip import GZipMiddleware
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from auth import User, get_current_user

# ---------------------------------------------------------------------------
# 1. Lifespan — startup / shutdown
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Initialize shared resources. Exception here aborts startup — process exits non-zero."""
    app.state.db = await asyncpg.create_pool(
        dsn="postgresql://user:pass@db:5432/saas",
        min_size=5,
        max_size=20,
        command_timeout=30,
    )
    try:
        app.state.redis = await aioredis.from_url(
            "redis://redis:6379", decode_responses=True, max_connections=50
        )
        try:
            yield
        finally:
            await app.state.redis.aclose()
    finally:
        await app.state.db.close()


# ---------------------------------------------------------------------------
# 2. Pure ASGI security headers middleware
# ---------------------------------------------------------------------------

class SecurityHeadersMiddleware:
    HEADERS = [
        ("X-Content-Type-Options", "nosniff"),
        ("X-Frame-Options", "DENY"),
        ("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload"),
        ("Referrer-Policy", "strict-origin-when-cross-origin"),
        ("Content-Security-Policy", "default-src 'self'"),
    ]

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def patched_send(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in self.HEADERS:
                    headers.append(name, value)
            await send(message)

        await self.app(scope, receive, patched_send)


# ---------------------------------------------------------------------------
# 3. Correlation ID middleware
# ---------------------------------------------------------------------------

class CorrelationIDMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> JSONResponse:
        cid = request.headers.get("X-Correlation-ID") or str(uuid.uuid4())
        request.state.correlation_id = cid
        response = await call_next(request)
        response.headers["X-Correlation-ID"] = cid
        return response


# ---------------------------------------------------------------------------
# 4. Timing middleware
# ---------------------------------------------------------------------------

class TimingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        t0 = time.perf_counter()
        response = await call_next(request)
        ms = (time.perf_counter() - t0) * 1_000
        response.headers["X-Process-Time-Ms"] = f"{ms:.2f}"
        return response


# ---------------------------------------------------------------------------
# 5. App assembly — middleware registration order matters
# ---------------------------------------------------------------------------

app = FastAPI(lifespan=lifespan)

# Innermost non-app layer — added first
app.add_middleware(TimingMiddleware)

# Middle layer
app.add_middleware(CorrelationIDMiddleware)
app.add_middleware(SecurityHeadersMiddleware)   # pure ASGI; use add_middleware too
app.add_middleware(GZipMiddleware, minimum_size=1000)

# Outermost — added last — handles preflight before anything else
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://tenant-a.example.com", "https://tenant-b.example.com"],
    allow_origin_regex=r"https://.*\.example\.com",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Correlation-ID"],
    expose_headers=["X-Process-Time-Ms", "X-Correlation-ID"],
    max_age=600,
)


# ---------------------------------------------------------------------------
# 6. Exception handler: runs inside all the middleware above
# ---------------------------------------------------------------------------

@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "detail": exc.detail,
            "correlation_id": getattr(request.state, "correlation_id", None),
        },
    )


# ---------------------------------------------------------------------------
# 7. Sample route — accesses app.state resources
# ---------------------------------------------------------------------------

@app.get("/users")
async def list_users(request: Request, user: Annotated[User, Depends(get_current_user)]) -> dict:
    # The tenant comes from the verified token. A tenant ID in the URL could name any tenant.
    pool: asyncpg.Pool = request.app.state.db
    rows = await pool.fetch(
        "SELECT id, email FROM users WHERE tenant_id = $1 ORDER BY id LIMIT 100",
        user.tenant_id,
    )
    return {
        "tenant_id": user.tenant_id,
        "users": [dict(r) for r in rows],
        "correlation_id": request.state.correlation_id,
    }
```

#### BROKEN→FIX in the case study

```python
# BROKEN: an ETag middleware drains body_iterator to hash every response.
# call_next itself streams, but this dispatch() reads every chunk before returning.

import hashlib


class BrokenETagMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        body = b"".join([chunk async for chunk in response.body_iterator])
        headers = dict(response.headers)
        headers["ETag"] = hashlib.sha256(body).hexdigest()
        return Response(body, status_code=response.status_code, headers=headers)

# Tenant CSV export endpoints (StreamingResponse, multi-MB files) now send no byte
# until the full CSV is generated, and memory grows to O(file size) per concurrent export.
```

```python
# FIX: hash only bounded bodies; pass streams (no Content-Length) through untouched

class ETagMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        length = response.headers.get("content-length")
        if length is None or int(length) > 1_000_000:
            return response
        body = b"".join([chunk async for chunk in response.body_iterator])
        headers = dict(response.headers)
        headers["ETag"] = hashlib.sha256(body).hexdigest()
        return Response(body, status_code=response.status_code, headers=headers)
```

#### Discussion Questions

1. A new tenant's frontend is deployed at `https://tenant-c.example.com`. The CORS policy uses
   `allow_origin_regex`. What happens to their browser requests? What is the security risk of
   an overly permissive regex (e.g., `r"https://.*example\.com"`)?

2. The `asyncpg` pool `create_pool` call in `lifespan` raises `asyncpg.exceptions.ConnectionDoesNotExistError`
   because the database is not yet ready when the pod starts. The Kubernetes pod goes into
   `CrashLoopBackOff`. Is this the desired behavior? What is the alternative?

3. A developer adds a `BodyLoggingMiddleware` as pure ASGI middleware that drains `receive()`
   to log the body and passes the original `receive` on. `POST /users` now hangs
   until the client times out. What is the cause, and why did the same logic written with
   `BaseHTTPMiddleware` and `await request.body()` work?

4. The on-call engineer needs to reduce cold-start latency from 8 seconds (dominated by
   loading a 2 GB tenant-specific ML model in lifespan) to under 500 ms. What architectural
   change moves the model loading out of the lifespan block without losing the single-load guarantee?
