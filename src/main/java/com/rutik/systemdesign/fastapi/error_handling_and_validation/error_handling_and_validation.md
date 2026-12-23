# Error Handling and Validation

---

## 1. Concept Overview

FastAPI's error handling layer sits at the intersection of Pydantic validation, Starlette's
exception machinery, and your own domain logic. When something goes wrong — a missing field,
a non-existent resource, a business rule violation, or an unexpected server fault — the
framework must convert that failure into a well-formed HTTP response with the right status code,
a machine-readable error body, and enough context for the client to diagnose or retry.

Key capabilities this module covers:

- `HTTPException` — when to raise it, what `status_code`, `detail`, and `headers` mean
- Custom domain exceptions and `@app.exception_handler` registration
- `RequestValidationError` — Pydantic v2's 422 response, its `loc`/`msg`/`type`/`input`/`ctx`
  structure, and how to reshape it into your own envelope
- RFC 9457 Problem Details (`application/problem+json`): `type`, `title`, `status`, `detail`,
  `instance` fields and why they matter for API consumers
- Consistent error envelopes: `{"error": {"code": "...", "message": "...", "details": [...]}}`
- Exception handler execution order in Starlette and how middleware interacts with it
- Field-level vs model-level validation with `@field_validator` and `@model_validator`
- The anti-pattern of raising `HTTPException` inside a service layer
- Union discriminated return types for typed error responses
- `status` library vs hardcoded integers

Python version: 3.13/3.14. FastAPI 0.140+. Pydantic v2.

Cross-references:
- Pydantic v2 validators and model internals: `../pydantic_v2_deep_dive/pydantic_v2_deep_dive.md`
- Route parameter extraction and response models: `../routing_and_request_handling/routing_and_request_handling.md`
- Middleware ordering and ASGI lifecycle: `../middleware_and_lifecycle/middleware_and_lifecycle.md`

---

## 2. Intuition

> Error handling in a web API is like an air-traffic control system for failures: every problem
> has a designated flight path — validation errors go to the 422 runway, missing resources go to
> the 404 runway, business rule violations go to the 409 runway, and unexpected faults go to the
> 500 emergency strip. The control tower (exception handler registry) decides which runway each
> failure lands on; the ground crew (response shaping) ensures passengers (clients) receive clear
> instructions about what went wrong.

**Mental model:** Think of error handling as three concentric rings.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Inner(["Inner ring<br/>Route / service<br/>raises exceptions"]) --> Middle("Middle ring<br/>Exception handlers<br/>typed dispatch")
    Middle -.->|"unhandled"| Outer("Outer ring<br/>Middleware, then<br/>the 500 catcher")

    class Inner req
    class Middle mathOp
    class Outer mathOp
```

Most errors resolve at the middle ring's typed dispatch. An exception type without a handler moves on
to the outer ring. So does an error that your middleware raises itself: it starts outside the
handlers, never passes them, and ends as a 500 (6.3).

**Why it matters:** Poorly structured error responses are one of the top API usability complaints.
Clients either parse status codes and guess at the body, or they treat every non-200 as fatal.
RFC 9457 gives a standard contract. Consistent envelopes let frontend teams and API consumers
write a single error-handling path.

**Key insight:** The place where an error is *detected* (service layer, repository, validator)
should be decoupled from the place where it is *translated into HTTP* (exception handler at the
application boundary). Mixing these concerns is the root cause of most error-handling bugs in
FastAPI codebases.

---

## 3. Core Principles

1. **Raise at the domain boundary, translate at the HTTP boundary.** Services raise typed Python
   exceptions. Exception handlers registered on the `FastAPI` app convert them to HTTP responses.

2. **Never let `HTTPException` cross a layer boundary.** Once `HTTPException` appears in your
   service or repository, that layer is coupled to HTTP and cannot be tested or reused without a
   running ASGI app.

3. **One error shape for the whole API.** Pick an envelope format and apply it everywhere,
   including validation errors. Clients should parse one schema.

4. **Validation errors are not server errors.** A 422 Unprocessable Entity means the client sent
   malformed input — it is a 4xx, not a 5xx. Log it at DEBUG, not ERROR.

5. **Machine-readable codes, human-readable messages.** The `code` field in your envelope should
   be a stable string constant (`USER_NOT_FOUND`, `QUOTA_EXCEEDED`). The `message` field can be
   localised. Clients key on `code`; humans read `message`.

6. **RFC 9457 compliance is optional but recommended.** The `application/problem+json` content
   type and its five members (`type`, `title`, `status`, `detail`, `instance`) are understood by
   standard HTTP tooling, API gateways, and monitoring systems.

7. **Handler dispatch follows the exception's MRO, not registration order.** Starlette keeps a
   `dict` keyed by exception class and walks `type(exc).__mro__` for the first class that has an
   entry. Registration order between *different* classes is irrelevant; only re-registering the
   *same* class overwrites.

---

## 4. Types / Architectures / Strategies

### 4.1 HTTPException — the built-in escape hatch

`fastapi.HTTPException` is a Starlette exception that FastAPI pre-registers a handler for.
Raising it anywhere in a route handler (including inside dependencies) immediately short-circuits
the call stack and produces a JSON response.

```python
from fastapi import HTTPException
from fastapi import status

raise HTTPException(
    status_code=status.HTTP_404_NOT_FOUND,
    detail="User not found",
    headers={"X-Error-Code": "USER_NOT_FOUND"},  # optional, added to response headers
)
```

Default response body: `{"detail": "User not found"}`.

Use `HTTPException` directly only in thin route handlers when the mapping from failure to HTTP
status is trivial and there is no service layer involved.

### 4.2 Custom exception classes + `@app.exception_handler`

```python
class AppError(Exception):
    """Base class for all domain errors."""
    status_code: int = 500
    error_code: str = "INTERNAL_ERROR"

class UserNotFoundError(AppError):
    status_code = 404
    error_code = "USER_NOT_FOUND"
    def __init__(self, user_id: int) -> None:
        self.user_id = user_id
        super().__init__(f"User {user_id} not found")

class QuotaExceededError(AppError):
    status_code = 429
    error_code = "QUOTA_EXCEEDED"
    def __init__(self, limit: int, used: int) -> None:
        self.limit = limit
        self.used = used
```

Register handlers at the app level:

```python
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI()

@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.error_code,
                "message": str(exc),
            }
        },
    )
```

Starlette resolves handlers by walking the raised exception's MRO and taking the first class
that has an entry in its handler dict. A handler registered for `UserNotFoundError` (subclass)
therefore always wins over one registered for `AppError` (base class), regardless of which was
registered first — registration order between different classes has no effect at all.

### 4.3 RequestValidationError — Pydantic v2 422 responses

When Pydantic fails to parse the request body, query parameters, or path parameters, FastAPI
raises `fastapi.exceptions.RequestValidationError`. The default handler returns:

```json
{
  "detail": [
    {
      "type": "missing",
      "loc": ["body", "email"],
      "msg": "Field required",
      "input": {"items": [{"price": -1}]}
    }
  ]
}
```

Fields in each error item:
- `type` — machine-readable error type (e.g., `"missing"`, `"string_type"`, `"value_error"`)
- `loc` — tuple path from root to the failing field; first element is `"body"`, `"query"`, `"path"`
- `msg` — human-readable English message
- `input` — the value that was rejected, echoed back verbatim
- `ctx` — present only for constrained types, carrying the bound that was violated

Pydantic itself also attaches a `url` pointing at its docs, but FastAPI calls
`exc.errors(include_url=False)` when building `RequestValidationError`, so `url` never reaches
the response — there is nothing to strip.

**In plain terms.** "`loc` is not a field name — it is a full route from the request root down to
the exact value that failed, with array indices included. Read it left to right and it tells you
*where to look* in the payload the client sent."

Treating `loc` as a name is the reason so many reshaped 422 handlers emit `"field": "price"` when
there are forty prices in the body. The tuple is a path, and the path is the whole value.

| Symbol | What it is |
|--------|------------|
| `loc[0]` | The source — `"body"`, `"query"`, `"path"`, `"header"`, `"cookie"` |
| `loc[1:]` | The route through the payload: field names as `str`, list positions as `int` |
| `int` element | An index into a list — the tell that the failure is inside a collection |
| `".".join(...)` | The usual flattening into a client-friendly `"items.0.price"` |
| `ctx` | Machine-readable bounds behind `msg`, e.g. `{"min_length": 3}` |

**Walk one example.** Four `loc` tuples from one request, decoded:

```
  loc tuple                            source   flattened field    means
  ("body", "email")                    body     email              top-level field missing
  ("body", "items", 0, "price")        body     items.0.price      1st item's price
  ("body", "items", 12, "price")       body     items.12.price     13th item's price
  ("query", "limit")                   query    limit              ?limit= is wrong
```

Two details decide whether your reshaped envelope is usable. First, `loc[1:]` must keep the
integer indices — dropping them collapses `items.0.price` and `items.12.price` into the same
string `"items.price"`, and the client cannot tell which of its 40 line items to fix. Second,
`loc[0]` belongs in its own `source` field rather than being joined into the path: a client
fixing `"body.limit"` will search its request body for a parameter that is actually in the query
string. The Pitfall 2 fix below splits them for exactly these two reasons.

Note the index arithmetic in the last column: `loc` indices are 0-based, so `items.12` is the
13th item a human would count. If your error messages are surfaced to end users rather than to
client code, that off-by-one is worth translating at the presentation layer.

To reshape into your own envelope, override the handler:

```python
from fastapi.exceptions import RequestValidationError

@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    details = [
        {
            "source": err["loc"][0],
            "field": ".".join(str(loc) for loc in err["loc"][1:]),
            "message": err["msg"],
            "type": err["type"],
        }
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request validation failed",
                "details": details,
            }
        },
    )
```

### 4.4 RFC 9457 Problem Details

RFC 9457 defines a standard JSON body for HTTP error responses with
Content-Type `application/problem+json`. All five standard members are optional:

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `type` | URI reference | no | Identifies the problem type; defaults to `about:blank` |
| `title` | string | no | Short, human-readable summary of the problem type |
| `status` | integer | no | Advisory copy of the HTTP status code; must match the response |
| `detail` | string | no | Human-readable explanation specific to this occurrence |
| `instance` | URI reference | no | Identifies the specific occurrence; may be relative |

```python
from fastapi.responses import JSONResponse

def problem_response(
    status: int,
    type_: str,
    title: str,
    detail: str,
    instance: str | None = None,
    **extra: object,
) -> JSONResponse:
    body: dict[str, object] = {
        "type": f"https://api.example.com/problems/{type_}",
        "title": title,
        "status": status,
        "detail": detail,
    }
    if instance:
        body["instance"] = instance
    body.update(extra)
    return JSONResponse(
        status_code=status,
        content=body,
        media_type="application/problem+json",
    )
```

### 4.5 Validation: `@field_validator` vs `@model_validator`

Use `@field_validator` for single-field constraints that depend only on that field's value:

```python
from pydantic import BaseModel, field_validator

class CreateUserRequest(BaseModel):
    email: str
    age: int

    @field_validator("email")
    @classmethod
    def email_must_contain_at(cls, v: str) -> str:
        if "@" not in v:
            raise ValueError("Invalid email address")
        return v.lower()
```

Use `@model_validator` for cross-field constraints:

```python
from pydantic import model_validator
from typing import Self

class DateRangeRequest(BaseModel):
    start_date: str
    end_date: str

    @model_validator(mode="after")
    def end_after_start(self) -> Self:
        if self.end_date < self.start_date:
            raise ValueError("end_date must be after start_date")
        return self
```

Field validators run before model validators. A `@field_validator` error on one field does not
prevent other fields from being validated — Pydantic v2 collects all errors and returns them
together.

---

## 5. Architecture Diagrams

### 5.1 Exception handling pipeline

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Req([HTTP Request]) --> MW("ASGI middleware stack<br/>logging, request id")
    MW --> Route("FastAPI routing<br/>path match, param extract")
    Route --> Deps{"Dependency<br/>resolution"}
    Deps -->|"fails"| DErr("Dependency error<br/>HTTPException or<br/>domain exception")
    Deps -->|"passes"| Validate{"Pydantic<br/>validation"}
    Validate -->|"fails"| VErr("Validation error<br/>RequestValidationError<br/>to 422")
    Validate -->|"passes"| Handler("Route handler")
    Handler -->|"returns"| Out([HTTP Response])
    Handler -->|"raises"| DomainErr("Domain exception<br/>propagates up stack")

    subgraph Registry["Exception handler registry (lookup by exception MRO)"]
        direction TB
        R1("UserNotFoundError<br/>to 404")
        R2("QuotaExceededError<br/>to 429")
        R3("AppError<br/>to 500")
        R4("HTTPException<br/>own status code")
        R5("Exception<br/>to 500, outermost layer")
    end

    VErr --> Registry
    DErr --> Registry
    DomainErr --> Registry
    Registry --> Resp("JSONResponse /<br/>ProblemDetail")
    Resp --> Out

    class Req,Out,Resp io
    class MW base
    class Route,Validate,Deps,R1,R2,R3,R4,R5 mathOp
    class Handler frozen
    class VErr,DErr,DomainErr lossN
```

Three independent failure sources (dependency resolution, validation, and the route handler itself)
all funnel into the same exception handler registry, which is why one envelope shape can cover every
error path shown here. Dependencies run first, so a request without a login and with a bad body gets
the 401 and not the 422.

### 5.2 Layered error translation

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph NF["Missing row"]
        direction LR
        R1(["Repository layer<br/>find() returns None"]) --> S1("Service layer<br/>UserNotFoundError") --> A1(["API layer<br/>404 JSON"])
    end
    subgraph DU["Duplicate email"]
        direction LR
        R2(["Repository layer<br/>DB constraint error"]) --> S2("Service layer<br/>DuplicateEmailError") --> A2(["API layer<br/>409 JSON"])
    end
    subgraph EX["External service down"]
        direction LR
        R3(["Repository layer<br/>network timeout"]) --> S3("Service layer<br/>ExternalServiceError") --> A3(["API layer<br/>502 JSON"])
    end

    class R1,R2,R3 lossN
    class S1,S2,S3 mathOp
    class A1,A2,A3 io
```

Each layer has exactly one job: the repository detects the failure, the service translates it
into a typed exception, and the API layer's exception handler shapes the final status code and
body.

### 5.3 Consistent error envelope

```
{
  "error": {
    "code":    "USER_NOT_FOUND",      <- stable machine-readable constant
    "message": "User 42 not found",   <- human-readable, may be localised
    "details": [                      <- optional list of sub-errors
      {
        "field":   "user_id",
        "message": "No user with this ID exists"
      }
    ],
    "instance": "/requests/req-abc123"  <- optional request trace ID
  }
}
```

---

## 6. How It Works — Detailed Mechanics

### 6.1 HTTPException internals

`fastapi.HTTPException` subclasses `starlette.exceptions.HTTPException` — it is a distinct
class, adding the `headers` argument, so a handler registered for the Starlette class also
catches the FastAPI one via the MRO, but not the reverse. FastAPI pre-registers:

```python
# FastAPI registers these two handlers at startup:
app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, request_validation_exception_handler)
```

The default `http_exception_handler` returns `{"detail": exc.detail}` with the correct
status code and optionally the `headers` you pass. If you register your own handler for
`HTTPException`, it completely replaces the default — you must handle all status codes.

### 6.2 Handler registration order

Starlette stores handlers in a `dict[type[Exception], Callable]`. When an exception is raised,
it walks the MRO of the exception class looking for a registered handler. It does not walk
registration order — it uses the MRO. This means: if you register a handler for `AppError`
and raise `UserNotFoundError(AppError)`, the `AppError` handler fires even if there is no
specific `UserNotFoundError` handler.

Practical consequence: you get subclass dispatch for free via Python's MRO.

**What it means.** "Starlette does not search your handler list — it walks the raised exception's
own ancestry, in order, and takes the first ancestor that has a handler registered. The lookup
length is the class hierarchy's depth, not the number of handlers you registered."

That distinction is why registering eight handlers costs nothing at request time, and why a
single misplaced base-class handler can silently capture everything below it.

| Symbol | What it is |
|--------|------------|
| `type(exc).__mro__` | The ancestry tuple Python already computed at class-definition time |
| `d` | Position in that tuple where the first registered handler is found |
| `d` lookups | Total dict probes to dispatch — independent of how many handlers exist |
| `len(__mro__)` | Worst case, when only a bare `Exception` handler is registered |

**Walk one example.** Dispatching the case study's `QuotaExceededError`, whose MRO is
`QuotaExceededError -> AppError -> Exception -> BaseException -> object`:

```
  scenario A -- dedicated handler registered for QuotaExceededError
    probe 1  QuotaExceededError   -> HIT     dispatch at depth 1, adds Retry-After

  scenario B -- only the AppError handler registered
    probe 1  QuotaExceededError   -> miss
    probe 2  AppError             -> HIT     dispatch at depth 2, status 429 is
                                             still correct (read off exc.status_code)
                                             but Retry-After is silently absent

  scenario C -- only the Exception backstop registered
    probe 1  QuotaExceededError   -> miss
    probe 2  AppError             -> miss
    probe 3  Exception            -> HIT     depth 3, generic 500 -- the 429 is lost
```

Scenario B is the dangerous one precisely because it *looks* fine: right status code, right
envelope, correct-looking response. Only the missing `Retry-After` header distinguishes it, and
no test that asserts on status code alone will catch it. That is the concrete answer to
Discussion Question 1 in the case study, and it generalizes: a base-class handler makes every
future subclass silently *work*, which is exactly what makes it easy to forget that a particular
subclass needed more.

The cost side is reassuring. Depth is bounded by the hierarchy you wrote — two or three levels in
any sane design — so dispatch is 1–3 dict probes regardless of whether you registered 2 handlers
or 20. There is no performance argument for registering fewer.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Raise(["UserNotFoundError<br/>raised"]) --> Own{"Own handler<br/>registered?"}
    Own -->|"yes"| RunOwn("Run its own<br/>handler")
    Own -->|"no, walk MRO up"| Parent{"Handler registered<br/>for AppError?"}
    Parent -->|"yes"| RunParent("Run AppError<br/>handler")
    Parent -->|"no, walk MRO up"| Backstop("Run Exception<br/>backstop handler")

    class Raise io
    class Own,Parent mathOp
    class RunOwn,RunParent train
    class Backstop mathOp
```

Starlette walks the MRO, not registration order — `UserNotFoundError(AppError)` checks for its
own handler first and only falls back to the `AppError` handler, and ultimately the bare
`Exception` backstop, if no more specific handler is registered.

```python
# This setup handles all AppError subclasses with one handler:
@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse: ...

# And you can override for specific subclasses by also registering them:
@app.exception_handler(UserNotFoundError)
async def user_not_found_handler(request: Request, exc: UserNotFoundError) -> JSONResponse: ...
```

Order of registration does not matter here: the handlers live in a `dict` keyed by exception
class, and the subclass entry wins purely because `UserNotFoundError` precedes `AppError` in
the MRO. The only thing registration order changes is which handler survives when you register
two for the *same* class — there the later call overwrites the earlier one.

### 6.3 Middleware vs exception handlers

Middleware wraps the entire ASGI app. An exception that escapes all exception handlers will
be caught by `ServerErrorMiddleware` (always the outermost layer in Starlette) which returns
a plain 500. If you want to log or reshape 500s, add a middleware:

```python
import traceback
import logging

logger = logging.getLogger(__name__)

@app.middleware("http")
async def unhandled_exception_middleware(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logger.error("Unhandled exception", exc_info=True)
        return JSONResponse(
            status_code=500,
            content={"error": {"code": "INTERNAL_ERROR", "message": "An unexpected error occurred"}},
        )
```

The layers stand in this order, from the outside in: `ServerErrorMiddleware`, your middleware,
`ExceptionMiddleware` with your handlers, the router. Three things follow:

- A typed handler, such as the one for `UserNotFoundError`, answers before your middleware sees the
  exception. The middleware gets a normal 404 response.
- A handler for `Exception` (or for the status code 500) runs in `ServerErrorMiddleware`, the outermost layer. Your
  middleware sees the exception first, and it does not see the 500 response, so a header that it adds
  to each response is missing there.
- An exception that your middleware raises itself never passes the typed handlers. An
  `HTTPException(401)` raised in middleware ends as a 500. Return a `JSONResponse` from the middleware,
  or do the check in a dependency, where the handlers apply.

<!-- clip error-raised-in-middleware-misses-the-handlers -->

### 6.4 Pydantic v2 validation error structure

Each item in `RequestValidationError.errors()` is a `dict` with:
- `type`: str — Pydantic error type identifier (e.g. `"string_too_short"`, `"int_parsing"`)
- `loc`: tuple[str | int, ...] — path from request root; first segment is source (`"body"`,
  `"query"`, `"path"`, `"header"`, `"cookie"`)
- `msg`: str — English message
- `input`: any — the value that was rejected, echoed back verbatim
- `ctx`: dict — present only for constrained types (e.g. `{"min_length": 3}` for
  `string_too_short`)

The field worth removing is `input`, not `url`. FastAPI already suppresses `url`, but `input`
reflects the client's own payload back into the response body — for a `missing` error on a
top-level field, `input` is the *entire* submitted object, so a rejected registration request
returns the plaintext password the client just sent, and it lands in every access log and error
tracker that captures response bodies:

```python
@app.exception_handler(RequestValidationError)
async def clean_validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    clean_errors = [
        {k: v for k, v in err.items() if k != "input"}
        for err in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": clean_errors})
```

### 6.5 Status code breakdown

- **422 Unprocessable Entity** — Pydantic validation failed on the request input. Always a
  client error. Raised by FastAPI before the route handler runs.
- **400 Bad Request** — You explicitly raise `HTTPException(status_code=400, ...)`. Use for
  semantic errors not caught by Pydantic (e.g. business rule violations with user-fixable input).
- **500 Internal Server Error** — An exception escaped all handlers and was caught by
  `ServerErrorMiddleware`. Always a server bug — never intentional.
- **503 Service Unavailable** — You raise it when a downstream dependency is unhealthy.
- **504 Gateway Timeout** — You raise it when an upstream call times out.

---

## 7. Real-World Examples

### 7.1 Stripe API error envelope

Stripe uses a consistent error object:

```json
{
  "error": {
    "code": "card_declined",
    "decline_code": "insufficient_funds",
    "message": "Your card has insufficient funds.",
    "type": "card_error"
  }
}
```

Key lessons: machine-readable `code`, optional sub-code (`decline_code`), and a `type` that
separates the error *category* from the specific cause — `type` is one of exactly four
documented values (`api_error`, `card_error`, `idempotency_error`, `invalid_request_error`).
A parameter-specific failure additionally carries `param` naming the offending field; a decline
like this one omits it, because no single request parameter is at fault. This pattern maps
directly onto the FastAPI envelope approach.

### 7.2 GitHub API — its own error envelope

GitHub's REST API returns (this is a live `GET /search/issues?q=` response, unedited):

```json
{
  "message": "Validation Failed",
  "errors": [
    {
      "resource": "Search",
      "field": "q",
      "code": "missing"
    }
  ],
  "documentation_url": "https://docs.github.com/v3/search",
  "status": "422"
}
```

This is not Problem Details — GitHub predates it and uses `message` + `errors[]` — but
`documentation_url` serves the same purpose as RFC 9457's `type`: a stable reference for the
error category. Two details are easy to miss: the per-item `code` comes from a small closed set
(`missing`, `missing_field`, `invalid`, `already_exists`, `unprocessable`, `custom`), and the
top-level `status` is a *string*, not an integer, even though it mirrors the HTTP status.
FastAPI apps often add a `docs_url` field pointing to internal API docs.

### 7.3 Google Cloud APIs

Google uses `google.rpc.Status` with `code`, `message`, and `details` (list of `Any` proto
messages). This is Google's own AIP error model (AIP-193), not Problem Details. The trap is that
`code` changes meaning between transports: in the proto it is a `google.rpc.Code` enum value
(`NOT_FOUND` is 5), while the JSON/REST body carries the *HTTP* code it maps to (404) and moves
the enum name into a separate string field, `status`. For REST, the body is:

```json
{
  "error": {
    "code": 404,
    "message": "Resource 'projects/my-project' not found",
    "status": "NOT_FOUND"
  }
}
```

The distinction between numeric `code` (HTTP) and string `status` (semantic) mirrors the
FastAPI pattern of having both `status_code` on the response and `error_code` in the body.

---

## 8. Tradeoffs

| Approach | Pros | Cons | Best For |
|----------|------|------|---------|
| `HTTPException` everywhere | Simple, minimal code | Couples service to HTTP, hard to test | Tiny scripts, single-file apps |
| Domain exceptions + handlers | Clean separation, testable services | More files, more ceremony | Any app with a service layer |
| RFC 9457 | Standard, tooling support | Slightly more verbose | Public APIs, B2B integrations |
| Custom envelope (`{"error": {...}}`) | Full control, consistent | Non-standard, clients must know schema | Internal APIs, mobile backends |
| Typed union return (`Result[T, E]`) | No exceptions in signature | Verbose, unusual in Python | High-reliability services |
| Middleware catch-all | Catches everything | Hides error types, hard to customise per exception | Final backstop only |

### Status code selection tradeoffs

| Situation | Code | Rationale |
|-----------|------|-----------|
| Missing required field | 422 | Pydantic handles automatically |
| Field value semantically wrong | 400 | Client must change input |
| Resource not found | 404 | Standard |
| Already exists | 409 | Conflict |
| Insufficient permissions | 403 | Authorization |
| Not authenticated | 401 | Authentication |
| Rate limited | 429 | Must include `Retry-After` header |
| Downstream service down | 502 or 503 | 502 = bad gateway, 503 = overloaded |

---

## 9. When to Use / When NOT to Use

### Use `HTTPException` directly when:

- The route handler is a single function with no injected service layer
- The mapping from failure to HTTP status is obvious and stable
- Writing a quick prototype or internal tool

### Use domain exceptions + exception handlers when:

- Your app has a service layer that is also tested without HTTP (unit tests)
- Multiple routes can produce the same business error
- You want a single place to change how a given error maps to HTTP status
- You are building a public API and need consistent error shapes

### Use RFC 9457 Problem Details when:

- Building a public or partner-facing API
- Clients are consuming your API programmatically (not just browsers)
- You want standard tooling (API gateways, monitoring systems) to parse errors automatically

### Do NOT:

- Raise `HTTPException` inside repository or service classes
- Return error responses from route handlers instead of raising exceptions (breaks `response_model`)
- Swallow exceptions silently in middleware
- Use different error shapes for different endpoints in the same API
- Return 200 OK with `{"success": false}` in the body — use proper 4xx/5xx status codes
- Log 4xx errors at ERROR level — they are client mistakes, not server faults

---

## 10. Common Pitfalls

### Pitfall 1: HTTPException in the service layer

```python
# BROKEN: raising HTTPException in service layer — couples domain to HTTP
from fastapi import HTTPException
from myapp.models import User

class UserService:
    async def get_user(self, user_id: int) -> User:
        user = await self.repo.find(user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")  # HTTP concern in domain layer
        return user
```

Problems: `UserService` cannot be unit-tested without a running FastAPI app. The service cannot
be reused in CLI scripts or background workers. The error shape is not consistent with other
domain errors.

```python
# FIX: raise domain exceptions in service, translate at API boundary

class UserNotFoundError(Exception):
    def __init__(self, user_id: int) -> None:
        self.user_id = user_id
        super().__init__(f"User {user_id} not found")

class UserService:
    async def get_user(self, user_id: int) -> User:
        user = await self.repo.find(user_id)
        if not user:
            raise UserNotFoundError(user_id)  # Domain exception — no HTTP knowledge
        return user

# Translation happens at the application boundary:
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI()

@app.exception_handler(UserNotFoundError)
async def user_not_found_handler(request: Request, exc: UserNotFoundError) -> JSONResponse:
    return JSONResponse(
        status_code=404,
        content={
            "error": {
                "code": "USER_NOT_FOUND",
                "message": str(exc),
                "user_id": exc.user_id,
            }
        },
    )
```

### Pitfall 2: Swallowing RequestValidationError detail

```python
# BROKEN: overriding the validation handler but losing Pydantic's field details
@app.exception_handler(RequestValidationError)
async def broken_validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=400,
        content={"error": "Bad request"},  # All detail is lost — clients cannot fix their input
    )
```

Clients receive no information about which fields failed or why.

```python
# FIX: preserve field-level detail, reshape to your envelope
@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    details = []
    for err in exc.errors():
        # loc is a tuple like ("body", "items", 0, "price")
        # Join all segments except the source prefix for a friendly field path
        loc_parts = err["loc"]
        source = loc_parts[0] if loc_parts else "unknown"
        field = ".".join(str(p) for p in loc_parts[1:]) if len(loc_parts) > 1 else "unknown"
        details.append({
            "source": source,       # "body", "query", "path"
            "field": field,         # e.g. "items.0.price"
            "message": err["msg"],  # e.g. "Input should be greater than 0"
            "type": err["type"],    # e.g. "greater_than"
        })
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request validation failed",
                "details": details,
            }
        },
    )
```

### Pitfall 3: Registering a catch-all Exception handler that hides 500s

```python
# BROKEN: swallowing all exceptions without logging
@app.exception_handler(Exception)
async def catch_all(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=500, content={"error": "Internal error"})
    # No logging — bugs disappear without a trace
```

Production services will have repeated silent failures with no diagnostic information.

```python
# FIX: log before responding
import logging
import traceback

logger = logging.getLogger(__name__)

@app.exception_handler(Exception)
async def catch_all(request: Request, exc: Exception) -> JSONResponse:
    logger.error(
        "Unhandled exception on %s %s",
        request.method,
        request.url.path,
        exc_info=True,
    )
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "INTERNAL_ERROR", "message": "An unexpected error occurred"}},
    )
```

### Pitfall 4: Using magic numbers instead of `status` constants

```python
# BROKEN: magic numbers throughout the codebase
raise HTTPException(status_code=401, detail="Not authenticated")
raise HTTPException(status_code=422, detail="Invalid")

# FIX: use the status module (fastapi.status re-exports starlette.status)
from fastapi import status

raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Invalid")
```

The constants are self-documenting, searchable, and prevent typos like `401` vs `410`.

---

## 11. Technologies & Tools

| Tool / Library | Role | Key Feature | FastAPI Integration |
|---------------|------|-------------|---------------------|
| `fastapi.HTTPException` | Built-in HTTP error | `status_code`, `detail`, `headers` | Pre-registered handler |
| `fastapi.exceptions.RequestValidationError` | Pydantic request failure | `errors()` with loc/msg/type/input | Pre-registered 422 handler |
| `pydantic.ValidationError` | Your code builds a model from bad data | Same structure | No handler → 500 |
| `fastapi.exceptions.ResponseValidationError` | The return value does not fit the `response_model` | `errors()` of the response | No handler → 500 |
| `starlette.status` / `fastapi.status` | Status code constants | `HTTP_404_NOT_FOUND`, etc.; `fastapi.status` IS `starlette.status` | Import and use directly |
| `fastapi.responses.JSONResponse` | Shaped error responses | `status_code`, `content`, `media_type` | Used in exception handlers |
| `pydantic.BaseModel` | Error response schemas | Typed error envelopes | Used as `response_model` |
| `structlog` / `logging` | Error logging | Structured log context | Called inside handlers |
| `sentry-sdk` | Error tracking | Automatic 500 capture | `SentryAsgiMiddleware` |
| `opentelemetry-sdk` | Distributed tracing | Span attributes on errors | ASGI auto-instrumentation |

### `status` library constants cheat sheet

```python
from fastapi import status

status.HTTP_200_OK            # 200
status.HTTP_201_CREATED       # 201
status.HTTP_204_NO_CONTENT    # 204
status.HTTP_400_BAD_REQUEST   # 400
status.HTTP_401_UNAUTHORIZED  # 401
status.HTTP_403_FORBIDDEN     # 403
status.HTTP_404_NOT_FOUND     # 404
status.HTTP_409_CONFLICT      # 409
status.HTTP_422_UNPROCESSABLE_CONTENT # 422
status.HTTP_429_TOO_MANY_REQUESTS     # 429
status.HTTP_500_INTERNAL_SERVER_ERROR # 500
status.HTTP_502_BAD_GATEWAY   # 502
status.HTTP_503_SERVICE_UNAVAILABLE   # 503
```

---

## 12. Interview Questions with Answers

**Q1: What is the difference between `HTTPException` and a custom domain exception in FastAPI?**
**Short:** HTTPException converts directly to a response, while a custom domain exception needs a registered handler to translate it at the boundary.
`HTTPException` is a subclass of Starlette's `HTTPException` that FastAPI's built-in handler
converts directly to an HTTP response, carrying `status_code`, `detail`, and `headers`. A custom domain exception is
a plain Python `Exception` subclass with no HTTP knowledge; you register an `@app.exception_handler`
that translates it to HTTP at the application boundary. Use `HTTPException` for simple cases in
thin route handlers; use custom exceptions when you have a service layer that must remain testable
without HTTP.

**Q2: In what order does Starlette execute exception handlers?**
**Short:** Starlette dispatches exception handlers by walking the raised exception's MRO, not by the order handlers were registered.
Starlette resolves handlers by walking the MRO of the raised exception class, not by
registration order. If `UserNotFoundError` subclasses `AppError` and both have registered
handlers, the `UserNotFoundError` handler fires because it appears first in the MRO — whichever
one you registered first. Starlette stores handlers in a plain dict keyed by exception type, so
registration order matters only when you register two handlers for the *same* type: there the
last `add_exception_handler` call overwrites the previous one.

**Q3: What does a Pydantic v2 `RequestValidationError` look like and how do you reshape it?**
**Short:** Each RequestValidationError entry carries type, loc, msg, input, and ctx, with Pydantic's url field already stripped by FastAPI.
Each error in `exc.errors()` is a dict with `type`, `loc` (a path tuple starting with `"body"`,
`"query"`, etc.), `msg`, `input`, and — for constrained types — `ctx`; FastAPI strips Pydantic's
`url` by calling `errors(include_url=False)`. Override the handler with
`@app.exception_handler(RequestValidationError)`, iterate `exc.errors()`, extract the fields you
want, and return a `JSONResponse` with your own envelope. Always keep `loc` information so clients
know which field failed.

**Q4: What is RFC 9457 and when should you use it?**
**Short:** RFC 9457 Problem Details defines a standard JSON error shape with type, title, status, detail, and instance fields.
RFC 9457, Problem Details for HTTP APIs, is the current standard JSON shape for HTTP error
bodies. It defines five members, all optional: `type` (URI reference
identifying the problem type, defaulting to `about:blank`), `title` (short summary), `status`
(an advisory copy of the HTTP status that must match the response), `detail` (occurrence-specific
explanation), and `instance` (URI reference for this specific error, which may be relative). Use
it for public or partner-facing APIs where standard tooling — API gateways, monitoring dashboards,
client SDKs — can parse errors without custom documentation. Serve it with
`Content-Type: application/problem+json`.

**Q5: Why is it an anti-pattern to raise `HTTPException` inside a service class?**
**Short:** Raising HTTPException inside a service class couples it to HTTP, making it untestable and unreusable outside an ASGI app.
The service layer becomes coupled to HTTP semantics: it can no longer be instantiated and called
in a unit test without a running ASGI app. It cannot be reused in CLI commands, Celery tasks, or
WebSocket handlers that may have different error-mapping requirements. The fix is to raise typed
domain exceptions in the service and register exception handlers on the `FastAPI` app to translate
them to HTTP responses at the boundary.

**Q6: How do middleware and exception handlers interact in Starlette?**
**Short:** Handlers sit inside your middleware: they turn a route's exception into a response first, and they never see an exception that middleware raises.
Exception handlers run in `ExceptionMiddleware`, which stands around the router and inside your
middleware. If a handler converts an exception to a `JSONResponse`, the middleware sees a normal
response and does not see the exception. If no handler matches, the exception goes out through your
middleware to `ServerErrorMiddleware` (the outermost Starlette layer, always present), which returns a
500. An exception raised in the middleware itself takes the same way out: it starts outside the
handlers, so even an `HTTPException(401)` becomes a 500. A handler for `Exception` is a special case.
Starlette gives it to `ServerErrorMiddleware`, so it runs outside your middleware, and you must log
inside it.

**Q7: What is the difference between `@field_validator` and `@model_validator` in Pydantic v2?**
**Short:** field_validator checks one field in isolation, while model_validator(mode="after") runs on the full parsed model for cross-field rules.
`@field_validator` validates a single field in isolation; it receives only that field's value.
`@model_validator(mode="after")` validates after all fields are parsed, receiving the entire model
instance — use it for cross-field constraints (e.g. `end_date > start_date`). Field validators
run first; if multiple fields fail, all errors are collected before model validators run. A
`@model_validator(mode="before")` receives the raw input dict before any field parsing.

**Q8: When does FastAPI return 422 vs 400?**
**Short:** FastAPI returns 422 automatically for Pydantic validation failures, while 400 must be raised explicitly for semantic errors.
FastAPI returns 422 Unprocessable Entity automatically when Pydantic fails to parse or validate
the request (missing fields, wrong types, constraint violations). 400 Bad Request must be raised
explicitly with `HTTPException(status_code=400, ...)` or your own domain exception; it is
appropriate for semantic errors that Pydantic cannot catch — for example, a discount code that is
syntactically valid but has already been used.

**Q9: How do you add a custom header to all error responses?**
**Short:** Pass headers to JSONResponse in the handler; for every error, use a middleware and also the handler for Exception, whose 500 bypasses it.
In your exception handler, pass `headers` to `JSONResponse`:
`JSONResponse(status_code=404, content={...}, headers={"X-Request-ID": request.state.request_id})`.
For a header on every error, let a middleware add it, and also set it in the handler for `Exception`,
because that response does not pass through your middleware (Section 6.3).

**Q10: How do you document error responses in FastAPI's OpenAPI schema?**
**Short:** Document error responses by declaring them in the responses argument of the path operation decorator, each with a Pydantic model.
Declare them in the `responses` argument of the path operation decorator.
```python
@router.get(
    "/users/{user_id}",
    responses={
        404: {"description": "User not found", "model": ErrorResponse},
        429: {"description": "Rate limit exceeded"},
    },
)
```
FastAPI merges these with the auto-generated 200/422 entries. `model` must be a Pydantic `BaseModel`
so FastAPI can generate the JSON schema for the response body.

**Q11: How do you test exception handlers in FastAPI?**
**Short:** Test exception handlers by asserting both the TestClient response's status code and its error body shape.
Drive the app with `TestClient` and assert on both `response.status_code` and the error body.
```python
from fastapi.testclient import TestClient
client = TestClient(app)

def test_user_not_found():
    response = client.get("/users/99999")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "USER_NOT_FOUND"
```
To test service-layer errors independently, unit-test the service with `pytest.raises(UserNotFoundError)`.
This is only possible if the service does not raise `HTTPException`.

**Q12: What happens if you raise a `pydantic.ValidationError` (not `RequestValidationError`) inside a route handler?**
**Short:** A raw pydantic.ValidationError raised inside a handler isn't caught by FastAPI's 422 handler and becomes an unhandled 500.
`pydantic.ValidationError` is not the same class as `fastapi.exceptions.RequestValidationError`.
If raised inside a route handler (e.g., when manually constructing a Pydantic model for a
response), it will not be caught by FastAPI's default 422 handler and will propagate as an
unhandled exception, resulting in a 500 Internal Server Error. Either catch it inside the handler
and convert it to an `HTTPException`, or register a separate
`@app.exception_handler(pydantic.ValidationError)` handler.

**Q13: What is the difference between returning `502 Bad Gateway` and `503 Service Unavailable` for a downstream failure?**
**Short:** 502 means a downstream response was reached but unusable, while 503 means the service deliberately rejected the request due to capacity.
`502 Bad Gateway` means your service reached the downstream dependency but received an invalid or unusable response from it — a malformed body, a connection reset mid-response, or an unexpected protocol error. `503 Service Unavailable` means your service determined the downstream dependency (or your own service) is currently overloaded or intentionally not ready to handle the request, such as a circuit breaker that is open or a connection pool that is exhausted. Choosing correctly matters for client retry logic: `503` conventionally pairs with a `Retry-After` header telling the client when to try again, while `502` signals a protocol-level problem that a naive retry might repeat immediately. Raise `HTTPException(status_code=502, ...)` when a call to an upstream service fails or returns garbage, and `503` when you deliberately reject the request due to your own capacity limits.

**Q14: In the multi-tenant case study, why does `QuotaExceededError` get its own exception handler when the generic `AppError` handler would already catch it via MRO?**
**Short:** QuotaExceededError needs its own handler so it can attach a Retry-After header, something the generic AppError shape can't express.
Because a 429 needs a `Retry-After` header that the generic handler cannot produce. `QuotaExceededError` inherits from `AppError`, so without a dedicated handler Starlette's MRO-based dispatch routes it to the generic `AppError` handler, which yields a correct status code and envelope but no `Retry-After`. Registering a separate `@app.exception_handler(QuotaExceededError)` lets that specific handler read `exc.retry_after_seconds` and attach `headers={"Retry-After": ...}` to the response, something the generic handler's uniform shape cannot express without special-casing every subclass. This illustrates the general rule from Q2: register the base class handler for the common case, and add subclass-specific handlers only when a particular error type needs response shaping the generic handler cannot provide. The base `AppError` handler still exists as a safety net for any future subclass that does not need special treatment.

**Q15: Which field of a Pydantic v2 validation error should you strip before returning it to API clients, and why?**
**Short:** Strip the input field, since a missing top-level field's error echoes the entire submitted request body back to the client.
Strip `input` — it echoes the client's own submitted value straight back into the response body. For a `missing` error on a top-level field there is no single failing value to point at, so `input` is set to the *entire* object that was submitted; a rejected signup therefore returns the plaintext password in a 422, and that body is then captured by every access log, error tracker and APM that records response payloads. Section 6.4 shows the fix: filter `{k: v for k, v in err.items() if k != "input"}` inside the `RequestValidationError` handler, keeping `type`, `loc`, `msg` and `ctx` — the fields a client actually needs to fix its request. Note that Pydantic's `url` field is *already* gone by this point: FastAPI builds `RequestValidationError` from `exc.errors(include_url=False)`, so there is nothing left to strip there.

**Q16: Why is `HTTPException(detail=str(db_exc))` dangerous, and what should replace it?**
**Short:** HTTPException(detail=str(db_exc)) leaks internal details like SQL or hostnames; return a generic message and log the full error server-side.
It leaks internal implementation detail to API clients: SQL fragments, stack trace text, internal hostnames, or file paths. `str(db_exc)` on a database driver exception often includes exactly that information by design, for the benefit of a developer reading server logs, not an external caller. The fix is to return a generic, stable message in the client-facing `detail` (or your error envelope's `message` field) while logging the full exception server-side with `exc_info=True`, where only your own team can see it. This split — generic message to the client, full detail to the logs — is the same principle behind the case study's `backstop_handler`, which always responds with "An unexpected error occurred" regardless of what actually broke. Treat every 5xx exception message as a potential information-disclosure vector before it ever reaches `JSONResponse`.

---

## 13. Best Practices

1. **Define a base `AppError` class** with `status_code` and `error_code` attributes. Register a
   single handler for it. Override only for subclasses that need different response shapes.

2. **One error envelope for the entire API.** Use
   `{"error": {"code": str, "message": str, "details": list}}` everywhere — including the
   reshaped `RequestValidationError` handler.

3. **Never pass raw exception messages to clients.** An `HTTPException(detail=str(db_exc))` may
   leak SQL, stack traces, or internal hostnames. Use generic messages in the response body; log
   the full exception server-side.

4. **Use `fastapi.status` constants.** `status.HTTP_404_NOT_FOUND` is readable and searchable;
   `404` is not.

5. **Log 4xx at DEBUG or INFO, 5xx at ERROR.** 4xx errors are client mistakes; 5xx errors are
   server bugs. Mixing levels pollutes alerting thresholds.

6. **Add a `request_id` to every error response.** Generate it in middleware, store it in
   `request.state.request_id`, and include it as `"instance"` in the error envelope. This enables
   correlation across client logs and server logs.

7. **Strip the `input` field from validation errors.** Each error item echoes the rejected value
   back, and for a `missing` error on a top-level field that value is the whole request body —
   so a failed signup returns the plaintext password the client just sent. Drop `input` in your
   `RequestValidationError` handler and keep `type`, `loc`, `msg` and `ctx`.

8. **Document all error responses in OpenAPI.** Add `responses={404: {"model": ErrorResponse}}`
   to path operations so clients can generate typed SDK clients.

9. **Test exception handlers explicitly.** Write one test per exception handler, asserting both
   the status code and the error body shape.

10. **Never return 200 with an error in the body.** This breaks HTTP semantics, confuses
    monitoring tools, and makes it impossible to use standard retry logic.

---

## 14. Case Study

### Building a Consistent Error Layer for a Multi-Tenant SaaS API

**Scenario:** A B2B SaaS API serves 50 enterprise tenants, each with different subscription
quotas. The API has three service layers (auth, billing, data) and must return machine-readable
errors that customer engineering teams can handle programmatically.

**Requirements:**
- All errors use a single envelope: `{"error": {"code", "message", "details", "instance"}}`
- 422 validation errors use the same envelope with field-level details
- 5xx errors never expose internal details
- Every error response includes a `request_id` for support correlation
- RFC 9457 `Content-Type` for partner integrations

#### Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Req([Request]) --> RIM("RequestIDMiddleware<br/>generates UUID,<br/>stores in request.state")
    RIM --> Auth("Routing + auth dependency<br/>raises AuthenticationError /<br/>AuthorizationError")
    Auth --> Routing("Pydantic validation<br/>raises RequestValidationError")
    Routing --> Handler("Route handler<br/>calls services;<br/>services raise domain exceptions")
    Handler --> Registry

    subgraph Registry["Exception handler registry"]
        direction TB
        H1("RequestValidationError<br/>to 422 + envelope")
        H2("AuthenticationError<br/>to 401 + envelope")
        H3("AuthorizationError<br/>to 403 + envelope")
        H4("QuotaExceededError<br/>to 429 + envelope + Retry-After")
        H5("ResourceNotFoundError<br/>to 404 + envelope")
        H6("ConflictError<br/>to 409 + envelope")
        H7("AppError catch-all<br/>to 500 + generic message + log")
        H8("Exception backstop<br/>to 500 + generic message + log")
    end

    class Req io
    class RIM base
    class Auth,Routing mathOp
    class Handler train
    class H1,H2,H3,H4,H5,H6,H7,H8 mathOp
```

Every one of the eight exception types resolves to the same envelope shape with a request-scoped
`instance` id, so the only thing that varies per error is the status code and (for quota errors) the
`Retry-After` header. The code registers four handlers. The other four types are subclasses of
`AppError` and reach its handler through the MRO. The auth check is a dependency and not a
middleware, because an exception raised in middleware never reaches these handlers (6.3).

#### Implementation

```python
# errors.py — domain exception hierarchy
from __future__ import annotations
from dataclasses import dataclass, field


class AppError(Exception):
    """Base class for all application errors."""
    status_code: int = 500
    error_code: str = "INTERNAL_ERROR"


class AuthenticationError(AppError):
    status_code = 401
    error_code = "AUTHENTICATION_REQUIRED"


class AuthorizationError(AppError):
    status_code = 403
    error_code = "INSUFFICIENT_PERMISSIONS"

    def __init__(self, action: str, resource: str) -> None:
        self.action = action
        self.resource = resource
        super().__init__(f"Cannot perform '{action}' on '{resource}'")


class ResourceNotFoundError(AppError):
    status_code = 404
    error_code = "RESOURCE_NOT_FOUND"

    def __init__(self, resource_type: str, resource_id: str | int) -> None:
        self.resource_type = resource_type
        self.resource_id = resource_id
        super().__init__(f"{resource_type} '{resource_id}' not found")


class ConflictError(AppError):
    status_code = 409
    error_code = "CONFLICT"


@dataclass
class QuotaExceededError(AppError):
    limit: int
    used: int
    retry_after_seconds: int = 3600
    status_code: int = field(default=429, init=False)
    error_code: str = field(default="QUOTA_EXCEEDED", init=False)

    def __post_init__(self) -> None:
        super().__init__(f"Quota exceeded: {self.used}/{self.limit} used")
```

```python
# middleware.py — request ID generation
import uuid
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response


class RequestIDMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response
```

```python
# exception_handlers.py — unified handler registry
import logging
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from .errors import (
    AppError, QuotaExceededError, ResourceNotFoundError,
    AuthenticationError, AuthorizationError,
)

logger = logging.getLogger(__name__)


def _instance_uri(request: Request) -> str:
    request_id = getattr(request.state, "request_id", "unknown")
    return f"/requests/{request_id}"


def _error_response(
    request: Request,
    status_code: int,
    code: str,
    message: str,
    details: list[dict] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body: dict = {
        "error": {
            "code": code,
            "message": message,
            "instance": _instance_uri(request),
        }
    }
    if details:
        body["error"]["details"] = details
    # All members of RFC 9457 are optional, and `error` is an extension member.
    return JSONResponse(
        status_code=status_code,
        content=body,
        headers=headers or {},
        media_type="application/problem+json",
    )


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
        details = [
            {
                "source": err["loc"][0] if err["loc"] else "unknown",
                "field": ".".join(str(p) for p in err["loc"][1:]) if len(err["loc"]) > 1 else "",
                "message": err["msg"],
                "type": err["type"],
            }
            for err in exc.errors()
        ]
        return _error_response(
            request,
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            code="VALIDATION_ERROR",
            message="Request validation failed",
            details=details,
        )

    @app.exception_handler(QuotaExceededError)
    async def quota_handler(request: Request, exc: QuotaExceededError) -> JSONResponse:
        return _error_response(
            request,
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            code=exc.error_code,
            message=str(exc),
            headers={"Retry-After": str(exc.retry_after_seconds)},
        )

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        # 5xx AppErrors are server bugs — log them
        if exc.status_code >= 500:
            logger.error("AppError on %s %s", request.method, request.url.path, exc_info=True)
        return _error_response(
            request,
            status_code=exc.status_code,
            code=exc.error_code,
            message=str(exc) if exc.status_code < 500 else "An unexpected error occurred",
        )

    @app.exception_handler(Exception)
    async def backstop_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.error(
            "Unhandled exception on %s %s",
            request.method,
            request.url.path,
            exc_info=True,
        )
        return _error_response(
            request,
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            code="INTERNAL_ERROR",
            message="An unexpected error occurred",
        )
```

```python
# main.py
from fastapi import FastAPI
from .middleware import RequestIDMiddleware
from .exception_handlers import register_exception_handlers

app = FastAPI()
app.add_middleware(RequestIDMiddleware)
register_exception_handlers(app)
```

#### BROKEN vs FIX — service layer exception

```python
# BROKEN: BillingService raises HTTPException — impossible to test as a unit
from fastapi import HTTPException

class BillingService:
    async def check_quota(self, tenant_id: int, requested_units: int) -> None:
        quota = await self.quota_repo.get(tenant_id)
        if quota.used + requested_units > quota.limit:
            raise HTTPException(  # HTTP knowledge inside the domain service
                status_code=429,
                detail=f"Quota exceeded: {quota.used}/{quota.limit}",
                headers={"Retry-After": "3600"},
            )
```

```python
# FIX: BillingService raises QuotaExceededError — pure Python, testable without ASGI
from .errors import QuotaExceededError

class BillingService:
    async def check_quota(self, tenant_id: int, requested_units: int) -> None:
        quota = await self.quota_repo.get(tenant_id)
        if quota.used + requested_units > quota.limit:
            raise QuotaExceededError(
                limit=quota.limit,
                used=quota.used + requested_units,
                retry_after_seconds=3600,
            )
        # The exception handler in exception_handlers.py adds the Retry-After header

# Unit test — no ASGI, no TestClient needed
import pytest
from unittest.mock import AsyncMock, MagicMock
from .billing_service import BillingService
from .errors import QuotaExceededError

async def test_check_quota_raises_when_exceeded():
    service = BillingService()
    quota = MagicMock(used=90, limit=100)
    service.quota_repo = AsyncMock()
    service.quota_repo.get.return_value = quota

    with pytest.raises(QuotaExceededError) as exc_info:
        await service.check_quota(tenant_id=1, requested_units=15)

    assert exc_info.value.limit == 100
    assert exc_info.value.used == 105
```

**Stated plainly.** "Check the quota against what the request *would* consume, not against what
has already been consumed. The comparison is `used + requested > limit`, and every term in it is
load-bearing."

The naive form — `used > limit` — is the classic quota bug: it only ever fires *after* the tenant
has already gone over, so the request that actually breaches the limit is the one you let through.

| Symbol | What it is |
|--------|------------|
| `used` | Units the tenant has already consumed this period |
| `requested_units` | Units this in-flight request will consume if allowed |
| `limit` | The tenant's subscription ceiling |
| `limit - used` | Remaining headroom — the largest request that can still pass |
| `used + requested - limit` | Overshoot, the amount by which this request would breach |

**Walk one example.** The exact numbers the unit test above asserts on:

```
  used = 90, limit = 100, requested_units = 15

  headroom  = 100 - 90            = 10 units   <- largest request that passes
  projected =  90 + 15            = 105 units
  breach?   = 105 > 100           = True       -> raise QuotaExceededError
  overshoot = 105 - 100           =   5 units
  utilisation = 105 / 100         = 105%       <- the exception's message shows
                                                  "90/100" or "105/100" depending
                                                  on which value you pass as `used`
```

Note what the service passes: `used=quota.used + requested_units`, i.e. `105`, not the stored
`90`. That is deliberate and worth being explicit about, because the two choices produce different
client-facing messages from the same failure:

```
  used=90   -> "Quota exceeded: 90/100 used"    confusing: 90 < 100, looks fine
  used=105  -> "Quota exceeded: 105/100 used"   clear: shows the projected breach
```

The `105/100` form is the right one — a client reading `90/100 used` alongside a 429 has been
told two contradictory things. The trade is that `exc.used` no longer means "currently consumed",
so anything that reads it for metrics must know it is the projected figure; the assertion
`exc_info.value.used == 105` in the test above is what pins that contract down.

Finally, `retry_after_seconds=3600` is the other half of the response and is not derived from
this arithmetic at all — it is a fixed hour, which is correct only if quotas reset hourly. If the
period is monthly, the honest value is seconds until the reset boundary; a flat `3600` invites a
well-behaved client to retry 720 times before the quota actually refills.

#### Discussion Questions

1. Why is the `QuotaExceededError` handler registered separately from the generic `AppError`
   handler, given that `QuotaExceededError` inherits from `AppError`? (Answer: to add the
   `Retry-After` header, which the generic handler does not know about.)

2. The `backstop_handler` for `Exception` will also catch `AppError` if it were not registered.
   In Starlette, which handler fires when both `AppError` and `Exception` are registered? (Answer:
   Starlette walks the MRO — `AppError` handler fires because `AppError` appears before
   `Exception` in the MRO of any `AppError` subclass.)

3. How would you extend this pattern to support i18n — returning error messages in the tenant's
   preferred language? (Answer: store `error_code` as the stable identifier; perform message
   lookup in the exception handler using the tenant's locale from `request.state`.)

4. The `_instance_uri` function returns `/requests/{request_id}`. RFC 9457 permits a relative
   URI reference here (resolved against the response's base URI), so this is already compliant —
   but what does an absolute one buy you? (Answer: `f"https://api.example.com/requests/{id}"`,
   read from settings, survives being copied into a ticket or a log aggregator where no base URI
   is available to resolve against.)
