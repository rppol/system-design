# Observability and Monitoring

---

## 1. Concept Overview

Observability is the ability to understand what a system is doing internally by examining its external
outputs. For a FastAPI service those outputs fall into three pillars: **logs** (discrete events),
**metrics** (aggregated numbers over time), and **traces** (causal chains of work across components).
Monitoring is the practice of collecting, storing, and alerting on those signals.

Together the three pillars answer different questions:

| Pillar | Question answered | Example tool |
|--------|------------------|--------------|
| Logs | What happened and why? | structlog, python-json-logger, Loki |
| Metrics | How often / how fast? | Prometheus, Grafana |
| Traces | Where did latency come from? | OpenTelemetry → Jaeger / Tempo |

A FastAPI application without observability is a black box. When production breaks at 3 AM you need
to answer three questions in under two minutes: is there an error spike, which endpoint or dependency
is slow, and which specific request triggered the failure. Logs, metrics, and traces each carry one
third of that answer.

Python version scope: all examples target Python 3.13 / 3.14 and use `X | None` union syntax.

---

## 2. Intuition

> Running a service without observability is like flying a commercial aircraft with all instruments
> disabled — you only discover the problem when you hit the ground.

**Mental model.** Imagine every HTTP request as a baton in a relay race. A trace follows the baton
from start to finish, recording each hand-off (span). Metrics are the race results posted on a
scoreboard — total laps, average time, failure count. Logs are the per-runner commentary: "dropped
the baton at metre 42 because of a wet grip."

**Why it matters.** Mean-time-to-resolution (MTTR) in production incidents is dominated by
*diagnosis* time, not fix time. Structured logs + metrics dashboards + distributed traces let you
locate a failing component by querying; `print()` debugging leaves you re-deploying instrumentation
mid-incident, which is what turns a minutes-long diagnosis into an hours-long one.

**Key insight.** The three pillars are only valuable when they share a common identifier — the
correlation / trace ID. Without it you have three isolated datasets. With it, a single string
instantly joins the error log, the latency histogram bucket, and the distributed trace into one
coherent picture of a failing request.

---

## 3. Core Principles

**Structured logging over plain text.** Every log line should be a JSON object. Fields like
`request_id`, `user_id`, `endpoint`, `status_code`, and `duration_ms` become queryable dimensions in
Loki, CloudWatch, or Elasticsearch. `logger.info("order %d failed", order_id)` is a string nobody
can aggregate. `logger.info("order.failed", order_id=order_id, reason="payment_timeout")` is a
metric-quality datum.

**Correlation ID as the spine.** Generate a `uuid4()` at the entry point of every request, inject it
into every log line via `contextvars.ContextVar`, propagate it in HTTP headers (`X-Request-ID`,
`traceparent`), and echo it back in the response. Every downstream service carries the same ID.

**High-cardinality labels belong in logs, not metrics.** Prometheus metrics cannot handle unlimited
label values — a label `user_id` with millions of values will exhaust memory. Put high-cardinality
identifiers in logs and traces; use only low-cardinality dimensions (method, route, status class) as
metric labels.

**Health probes are not metrics.** `/health` and `/ready` endpoints answer a binary question for the
orchestrator (restart me? send traffic to me?). They must respond in under 50 ms and must not touch
Prometheus counters or produce log lines — otherwise a K8s liveness loop creates unbounded log noise.

**Sampling is necessary at scale.** At 10 000 req/s a service emits 864 million traces per day;
retaining all of them is a storage and query-cost problem long before it is a usefulness problem.
Head-based sampling at 1–5% with tail-based sampling for errors and slow requests (p99 > 1 s) is the
production-proven approach.

---

## 4. Types / Architectures / Strategies

### 4.1 Logging architectures

| Approach | Library | Output | Use case |
|----------|---------|--------|----------|
| Standard library only | `logging` | Configurable | Simple services, lambda |
| Structured + standard | `python-json-logger` | JSON to stdout | Moderate complexity |
| Structured + async-safe | `structlog` | JSON / key=value | High-throughput FastAPI |
| Centralised shipping | Fluentd / Vector sidecar | Aggregated to Loki/ES | Multi-service / K8s |

### 4.2 Metrics collection models

**Pull model (Prometheus default).** Prometheus scrapes `/metrics` on its configured
`scrape_interval` — the shipped global default is `1m`, and 15 s is the value most production
deployments set. The app maintains in-memory counters; prometheus-fastapi-instrumentator registers
the endpoint automatically. Zero external dependency at runtime.

**Push model (StatsD, InfluxDB line protocol).** The app sends UDP datagrams per event. Lower
latency, no scrape endpoint needed. Harder to debug — if the UDP sink is down, data silently drops.

### 4.3 Tracing propagation models

**Native instrumentation [FastAPI 0.142+].** FastAPI records HTTP request spans, request metrics,
and logs by default, plus a span per WebSocket connection. `opentelemetry-api` is a hard dependency
of `fastapi`; the SDK and the OTLP HTTP exporter come with `fastapi[standard]`. Operation spans cover
dependency resolution, the path operation function, response serialization, and each
`BackgroundTasks` task (those spans stay in the request's trace but start after the response span
ends). Settings go in `FastAPI(telemetry={...})`.

**Contrib auto-instrumentation.** `opentelemetry-instrumentation-fastapi` (`FastAPIInstrumentor`)
wraps the ASGI middleware layer, creating a span per request with attributes populated from the
request. It is the path for FastAPI pins older than 0.142. When FastAPI finds contrib's
`OpenTelemetryMiddleware` in the built middleware stack, it turns its own tracing, metrics, and
logs off for that request, so the two do not double-record (`fastapi/telemetry/_asgi.py`).

**Manual spans.** `with tracer.start_as_current_span("llm.call") as span: span.set_attribute(...)`.
Necessary for business logic, LLM calls, external queue operations — anything the auto-instrumentor
cannot see.

**W3C TraceContext.** The `traceparent` HTTP header carries `{version}-{trace_id}-{parent_id}-{flags}`
across service boundaries. OTel handles propagation automatically when you configure a
`TraceContextPropagator`.

### 4.4 Health probe taxonomy

| Probe | K8s type | Purpose | Failure action |
|-------|----------|---------|----------------|
| `/health` | liveness | Is the process alive and not deadlocked? | Restart pod |
| `/ready` | readiness | Are DB/Redis/dependencies connected? | Remove from load-balancer |
| `/startup` | startupProbe | Has the app finished initialising? | Block liveness checks until true |

---

## 5. Architecture Diagrams

### 5.1 Three-pillar observability stack

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph FASTAPI["FastAPI Process"]
        CIM(Correlation ID<br/>middleware) --> OTM(OTel ASGI<br/>middleware) --> RH(Route handler)
    end

    RH --> LOG(structlog<br/>JSON logs)
    RH --> MET(prometheus_client<br/>metrics)
    RH --> TRC(tracer<br/>spans)

    LOG --> STD(["stdout / stderr"])
    MET --> MEP(["/metrics HTTP"])
    TRC --> OTL(["OTLP gRPC :4317"])

    STD --> VEC(Vector / Fluentd)
    MEP --> PSC
    OTL --> OCL(OTel Collector)

    VEC --> LOKI(Loki)
    PSC --> GRAF
    OCL --> JAEG

    PSC@{ icon: "logos:prometheus", form: "square", label: "Prometheus", pos: "b", h: 44 }
    GRAF@{ icon: "logos:grafana", form: "square", label: "Grafana", pos: "b", h: 44 }
    JAEG@{ icon: "simple-icons:jaeger", form: "square", label: "Jaeger/Tempo", pos: "b", h: 44 }

    class CIM,OTM,RH mathOp
    class LOG,MET,TRC io
    class STD,MEP,OTL req
    class VEC,OCL base
    class LOKI frozen
```

Every request fans out from the route handler into three independent signal pipelines — logs,
metrics, and traces — that reconverge only through the shared correlation ID carried in every log
line.

### 5.2 Span hierarchy for a single request

```mermaid
sequenceDiagram
    participant C as Client
    participant F as FastAPI (http.server)
    participant D as Orders DB
    participant P as Payment Service
    participant PD as Payment DB
    participant R as Redis

    C->>F: POST /orders (trace_id=abc123)
    Note over F: http.server span, 0ms to 120ms
    F->>D: db.query (INSERT orders)
    Note over D: 5ms to 18ms
    D-->>F: ok
    F->>P: http.client to payment-svc
    Note over P: payment-svc span, 20ms to 90ms
    P->>PD: db.query (payment-svc)
    Note over PD: 25ms to 45ms
    PD-->>P: ok
    P-->>F: charge result
    F->>R: redis.set (cache order)
    Note over R: 95ms to 98ms
    R-->>F: ok
    F-->>C: response sent
```

Each span nests inside its parent — the payment-service call spans 20ms to 90ms and itself contains
a 25ms-to-45ms DB span — while the outer http.server span bounds the full 0ms-to-120ms request.

### 5.3 Correlation ID propagation

```mermaid
sequenceDiagram
    participant C as Client
    participant F as FastAPI
    participant P as Payment Service

    C->>F: X-Request-ID: req-7f2e
    Note over F: Log: request_id=req-7f2e,<br/>event=order.created
    F->>P: X-Request-ID: req-7f2e
    Note over P: Log: request_id=req-7f2e,<br/>event=charge.ok
    P-->>F: charge ok
    F-->>C: X-Request-ID: req-7f2e (echoed)
```

The same X-Request-ID (req-7f2e) travels from the client into FastAPI, is echoed back in the
response, and is forwarded to the payment service — every log line along the path carries the
identical `request_id` field.

### 5.4 Tail-based sampling decision

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    T(["Trace completes<br/>all spans buffered"]) --> E{Has error?}
    E -->|"yes"| KEEP1(Keep 100%)
    E -->|"no"| P{duration over 1s?}
    P -->|"yes"| KEEP2(Keep 100%)
    P -->|"no"| S(Healthy + fast)
    S --> SAMPLE{Sample 1%?}
    SAMPLE -->|"yes"| KEEP3(Keep)
    SAMPLE -->|"no"| DROP(Drop 99%)

    class T io
    class E,P,SAMPLE mathOp
    class KEEP1,KEEP2,KEEP3 train
    class S req
    class DROP mathOp
```

Errors and slow (duration over 1s) traces are always kept at 100% — only the remaining healthy-and-fast
population is downsampled to 1%, which is why tail-based sampling preserves nearly all actionable
signal while cutting storage by an order of magnitude.

**Read it like this.** "Traces kept per day = requests per day times the keep-rate, summed over each
class of traffic at its own rate." Tail-based sampling is not one rate; it is a piecewise rate
function, and writing it out is what shows why 99% of the volume can go while ~100% of the value stays.

| Symbol | What it is |
|--------|------------|
| `RPS x 86400` | Traces produced per day, before any sampling decision |
| head rate | Keep-probability chosen at trace *start*, before the outcome is known |
| tail rate | Keep-probability chosen at trace *end*, so it can read status and duration |
| error fraction | Share of requests that fail — the class kept at 100% |
| kept/day | `sum over classes of (traces in class x that class's rate)` |

**Walk one example.** The Section 3 figure — 10,000 req/s — under three policies:

```
  total traces/day : 10,000 x 86,400 = 864,000,000

  A. keep everything            864,000,000 x 1.000  = 864,000,000 traces/day
  B. head-based 1%              864,000,000 x 0.010  =   8,640,000 traces/day
       -> keeps 1% of errors too: 99% of your incidents have no trace

  C. tail-based
       errors, 0.1% of traffic, kept 100%     864,000 x 1.00 =   864,000
       healthy + fast, the rest, kept 1%  863,136,000 x 0.01 = 8,631,360
                                                       total = 9,495,360 traces/day

  C vs A : 9,495,360 / 864,000,000 = 1.1% of the volume
  C vs B : 10% more storage than head-based -- and 100% of errors instead of 1%
```

That last comparison is the argument in one line: tail-based costs ~10% more than head-based at the
same nominal rate and returns every failed request. What you buy it with is collector memory — the
decision needs the completed trace, so every in-flight span sits buffered until its trace ends. Budget
the collector for `RPS x average trace duration x span size`, not for the sampled output volume.

### 5.5 Pod lifecycle across health probes

```mermaid
stateDiagram-v2
    [*] --> Starting

    Starting --> Alive: startup passes
    Alive --> Ready: readiness passes<br/>DB + Redis reachable
    Alive --> NotReady: readiness fails

    Ready --> Serving: added to load balancer
    Serving --> NotReady: readiness fails<br/>2 × 10s = 20s
    NotReady --> Ready: dependency recovers

    Alive --> Restarting: liveness fails<br/>3 × 15s = 45s
    Serving --> Restarting: liveness fails<br/>3 × 15s = 45s

    Restarting --> [*]: pod killed and recreated

    classDef lossN fill:#e06c75,stroke:#c0392b,color:#fff
    class NotReady lossN
```

A readiness failure only removes the pod from the load balancer (20s at the default 2 × 10s
threshold) and self-heals once the dependency recovers; a liveness failure is the only path to a
restart (45s at 3 × 15s) — so checking the database inside `/health` short-circuits straight into
the restart path, producing the thundering-herd loop described in Pitfall 3.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Python logging module hierarchy

The standard `logging` module organises loggers in a dot-separated hierarchy. A logger named
`app.orders` propagates records to `app`, then to the root logger unless `propagate=False` is set.
Handlers (StreamHandler, FileHandler) and formatters are attached at any level.

```python
import logging
import sys

def configure_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(
        logging.Formatter(
            fmt="%(asctime)s %(name)s %(levelname)s %(message)s",
            datefmt="%Y-%m-%dT%H:%M:%S",
        )
    )
    root = logging.getLogger()
    root.setLevel(level)
    root.addHandler(handler)

logger = logging.getLogger(__name__)   # "app.orders" if module is app/orders.py
```

`logging.getLogger(__name__)` is the canonical pattern: the logger name mirrors the module path,
making it easy to adjust verbosity per subsystem.

### 6.2 Structured logging with structlog

`structlog` wraps the standard library and transforms log calls into pipeline-processed JSON objects.
Processors run in order: timestamp, log level, context extraction from ContextVar, final JSON render.

```python
import structlog
import logging
import sys
from contextvars import ContextVar

request_id_var: ContextVar[str] = ContextVar("request_id", default="")

def add_request_id(
    logger: object, method: str, event_dict: dict[str, object]
) -> dict[str, object]:
    rid = request_id_var.get()
    if rid:
        event_dict["request_id"] = rid
    return event_dict

def configure_structlog() -> None:
    structlog.configure(
        processors=[
            structlog.stdlib.add_log_level,
            structlog.stdlib.add_logger_name,
            structlog.processors.TimeStamper(fmt="iso"),
            add_request_id,                        # custom processor reads ContextVar
            add_otel_context,                      # binds trace_id/span_id -- see below
            structlog.processors.JSONRenderer(),   # final output: one JSON line
        ],
        wrapper_class=structlog.stdlib.BoundLogger,
        logger_factory=structlog.stdlib.LoggerFactory(),
        cache_logger_on_first_use=True,
    )
    logging.basicConfig(stream=sys.stdout, level=logging.INFO)

log = structlog.get_logger()
```

Every `log.info("order.created", order_id=42, amount=99.95)` now emits:
```json
{"level":"info","logger":"app.orders","timestamp":"2024-01-15T10:22:31Z",
 "request_id":"req-7f2e","event":"order.created","order_id":42,"amount":99.95}
```

#### Binding logs to traces: the processor that makes both useful

A correlation id groups the log lines of one request. It does **not** connect them to the
trace, because OpenTelemetry's `trace_id` is generated by the OTel SDK and your `uuid4()` by
your middleware — two independent identifiers for the same request. Instrument with
`FastAPIInstrumentor` and log with `structlog` and you get two systems that never meet: a
log line has no clickable route to its span, and a slow span has no route to the log that
explains it. One processor closes the gap.

```python
from opentelemetry import trace


def add_otel_context(
    logger: object, method: str, event_dict: dict[str, object]
) -> dict[str, object]:
    span = trace.get_current_span()
    ctx = span.get_span_context()
    if ctx.is_valid:
        # Format as the 32/16 lowercase hex the OTLP wire format uses, which is
        # what every backend indexes. A bare int will not match anything.
        event_dict["trace_id"] = format(ctx.trace_id, "032x")
        event_dict["span_id"] = format(ctx.span_id, "016x")
    return event_dict
```

Two details decide whether this works. Format as zero-padded lowercase hex — Grafana, Tempo,
Jaeger and Datadog all index the hex form, and logging the raw integer produces a field that
looks right and joins to nothing. And check `ctx.is_valid`: outside a span (startup, a
background task, a log emitted before the middleware runs) the context is the all-zero
`INVALID_SPAN_CONTEXT`, and writing `trace_id: "000...0"` on those lines poisons the index
with a value that matches every non-traced record.

With the processor in place a log line carries `trace_id`, so "this error" pivots to "the
trace that produced it" in one click, and a span pivots back to every line it emitted.

#### `OTEL_SEMCONV_STABILITY_OPT_IN` — the flag that renames your dashboard's fields

HTTP semantic conventions were stabilized and every attribute name changed:

| Old | Stable |
|---|---|
| `http.method` | `http.request.method` |
| `http.status_code` | `http.response.status_code` |
| `http.url` | `url.full` |
| `http.scheme` | `url.scheme` |
| `http.target` | `url.path` + `url.query` |
| `net.peer.name` | `server.address` |

Which set your instrumentation emits is decided by an environment variable:

```bash
OTEL_SEMCONV_STABILITY_OPT_IN=http       # stable names only
OTEL_SEMCONV_STABILITY_OPT_IN=http/dup   # BOTH sets, for a phased migration
# unset                                  # old names only
```

Migrate with `http/dup`: every span carries both sets, so you rewrite dashboards and alert
rules against the stable names while the old ones keep firing, then flip to `http` and delete
the duplicates. The cost is real — every HTTP span carries roughly six extra attributes for
the duration — so treat `http/dup` as a migration window, not a resting state. Going straight
to `http` in one deploy is what silently empties a dashboard: nothing errors, the queries just
stop matching, and the first person to notice is whoever needed the alert.

**Put simply.** "Log volume is requests per second times lines per request times bytes per line
times seconds in a day — four multiplications, and structured JSON inflates the third and fourth of
them." Every field you add for queryability is paid for on every line, forever.

| Symbol | What it is |
|--------|------------|
| `RPS` | Requests per second reaching the service |
| lines/req | How many log records one request emits. Entry + exit is 2; add one per branch |
| bytes/line | Serialized JSON size. The record above is ~150 B; production ones run 400-600 B |
| `x 86400` | Seconds in a day, turning bytes/second into GB/day |

**Walk one example.** The Section 14 deployment, 5,000 req/min at peak:

```
  RPS = 5,000 / 60 = 83.3 req/s

  3 lines/req x 400 B  ->  83.3 x 3 x 400 x 86,400 =  8.64 GB/day  =  259 GB/month
  3 lines/req x 600 B  ->                             12.96 GB/day =  389 GB/month
  5 lines/req x 400 B  ->                             14.40 GB/day =  432 GB/month
  5 lines/req x 600 B  ->                             21.60 GB/day =  648 GB/month
```

Note what moves the total: going from 3 lines to 5 costs 67% more, and going from 400 B to 600 B
costs 50% more — the two together multiply it by 2.5, from 8.6 to 21.6 GB/day, without a single extra
request. That is the arithmetic behind Best Practice 2: a `log.info(...)` inside a 10,000-iteration
loop does not add "some noise", it takes `lines/req` from 3 to 10,003 — a 3,334x multiplier — and
turns an 8.6 GB/day service into a 28.8 TB/day one. Log at boundaries, aggregate inside loops, and
treat field count as a per-line tax rather than a free improvement.

### 6.3 Correlation ID middleware

```python
import uuid
from contextvars import ContextVar
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

request_id_var: ContextVar[str] = ContextVar("request_id", default="")

class CorrelationIdMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: object) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        token = request_id_var.set(request_id)
        try:
            response: Response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            return response
        finally:
            request_id_var.reset(token)   # always restore — prevents leak into next request
```

The `finally` block is mandatory. Without `reset()`, the ContextVar value from request A can leak
into request B on the same event-loop iteration — a subtle and hard-to-reproduce bug.

### 6.4 Prometheus metrics

```python
from prometheus_client import Counter, Histogram, Gauge
from prometheus_fastapi_instrumentator import Instrumentator

# Auto-instrumentation: registers http_requests_total and
# http_request_duration_seconds with method/handler/status labels
def setup_metrics(app: object) -> None:
    Instrumentator().instrument(app).expose(app, endpoint="/metrics")

# Custom business metrics
orders_created = Counter(
    "orders_created_total",
    "Total orders created",
    ["payment_method"],   # low-cardinality only: "card", "wallet", "crypto"
)
order_value = Histogram(
    "order_value_dollars",
    "Order value in USD",
    buckets=[1, 5, 10, 25, 50, 100, 250, 500, 1000],
)
active_connections = Gauge(
    "active_db_connections",
    "Number of live DB connections in pool",
)

# Usage in route handler
orders_created.labels(payment_method="card").inc()
order_value.observe(99.95)
active_connections.set(pool.size())
```

**Stated plainly.** "One metric does not cost one time series — it costs the *product* of its label
value counts, because Prometheus stores every distinct combination separately." Cardinality is
multiplication, and multiplication is why a single extra label can end a Prometheus server.

| Symbol | What it is |
|--------|------------|
| `\|L_i\|` | Number of distinct values label `i` ever takes |
| series | `\|L_1\| x \|L_2\| x ... x \|L_n\|` — one stored time series per combination |
| ~256 B | Rough in-memory cost of one active series (index + chunk head) |
| bounded | A label whose value count is fixed by the domain: methods, status classes, regions |
| unbounded | A label that grows with usage: user ID, order ID, request ID, IP address |

**Walk one example.** Build the product up one label at a time on `http_requests_total`:

```
  method       5  (GET POST PUT PATCH DELETE)
  route       40  (the app's registered paths)
  status_class 3  (2xx 4xx 5xx)
                                    5 x 40 x 3          =         600 series   ~154 KB

  + tenant_id, 200 values           600 x 200           =     120,000 series   ~ 31 MB
  + user_id, 1,000,000 values       600 x 1,000,000     = 600,000,000 series   ~154 GB
                                                          ^^^^^^^^^^^ the OOM
```

The jump is not gradual. Adding `tenant_id` multiplies by 200 and stays affordable; adding `user_id`
multiplies by a million and the metric alone wants more memory than the machine has. This is the
arithmetic behind the rule in Section 3 and the `tenant_id`-versus-`user_id` distinction the case
study relies on — the question is never "is this an identifier?" but "what does this multiply by,
and does that factor grow?"

**Why the growth direction matters more than today's number.** A bounded label has a ceiling you can
compute once. An unbounded one has no ceiling, and Prometheus keeps a series resident for hours
after its last sample, so churn (a fresh `request_id` on every request) accumulates faster than the
label's instantaneous count suggests. Before adding any label, write down its maximum realistic
value count; if you cannot, it belongs in a log field or a span attribute, both of which are stored
per-event and multiply by nothing.

### 6.5 OpenTelemetry setup

#### Native telemetry [FastAPI 0.142+]

FastAPI uses OpenTelemetry's global providers, so configure them before the app starts and add
no instrumentor. Since 0.143.0, FastAPI does not add exporters by itself: an app that set only
`OTEL_EXPORTER_OTLP_ENDPOINT` must also set `FASTAPI_OTEL_AUTO_CONFIGURE=true` (or
`telemetry={"auto_configure": True}`), or nothing leaves the process. An explicit
`auto_configure` in code overrides the environment variable.

```python
from fastapi import FastAPI
from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor

provider = TracerProvider(resource=Resource.create({"service.name": "order-service"}))
provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))  # reads OTEL_EXPORTER_OTLP_*
trace.set_tracer_provider(provider)

app = FastAPI(
    telemetry={
        "operation_spans": True,   # dependency, endpoint, serialization, BackgroundTasks spans
        "exclude": lambda scope: scope["path"] in ("/health", "/ready"),
    }
)
```

| `telemetry` key | Records | Default |
|---|---|---|
| `tracing` | HTTP request and WebSocket connection spans | `True` |
| `metrics` | HTTP request metrics (not WebSocket) | `True` |
| `logs` | Unhandled exceptions (ERROR) and request validation failures (WARNING, no input body) | `True` |
| `operation_spans` | Child spans for request operations | `True` |
| `exclude` | Skip a request when `fn(scope)` returns `True` | `None` |
| `auto_configure` | Add OTLP exporters from `OTEL_*` variables | `True` only if `FASTAPI_OTEL_AUTO_CONFIGURE=true` |

Unhandled-exception logs are linked to the request's trace and are recorded even when that trace
is not sampled. They carry the exception message and stack trace, so redact with a log processor
or set `logs` to `False` if messages can hold secrets. `tracer_provider`, `meter_provider` and
`logger_provider` keys pass a provider directly instead of using the global one.

#### Contrib instrumentor (FastAPI pins before 0.142)

```python
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.sqlalchemy import SQLAlchemyInstrumentor
from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
from opentelemetry.sdk.resources import Resource

def configure_tracing(service_name: str, otlp_endpoint: str) -> trace.Tracer:
    resource = Resource.create({"service.name": service_name, "service.version": "1.0.0"})
    provider = TracerProvider(resource=resource)
    exporter = OTLPSpanExporter(endpoint=otlp_endpoint, insecure=True)
    provider.add_span_processor(BatchSpanProcessor(exporter))
    trace.set_tracer_provider(provider)

    FastAPIInstrumentor().instrument()       # auto-spans for every HTTP request
    SQLAlchemyInstrumentor().instrument()    # auto-spans for every SQL query
    HTTPXClientInstrumentor().instrument()   # auto-spans for every outbound HTTP call

    return trace.get_tracer(service_name)

tracer = configure_tracing("order-service", "http://otel-collector:4317")

# Manual span for business logic
async def charge_payment(order_id: int, amount: float) -> str:
    with tracer.start_as_current_span("payment.charge") as span:
        span.set_attribute("order.id", order_id)
        span.set_attribute("payment.amount_usd", amount)
        result = await payment_client.charge(order_id, amount)
        span.set_attribute("payment.provider_tx_id", result.tx_id)
        return result.tx_id
```

### 6.6 Health and readiness probes

```python
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine

app = FastAPI()

def get_engine() -> AsyncEngine:
    # Returns the engine created in `lifespan`; see production_deployment_and_scaling.
    return app.state.engine

@app.get("/health", status_code=status.HTTP_200_OK, include_in_schema=False)
async def liveness() -> dict[str, str]:
    # Process is alive. No DB call — a crashed DB must not kill the pod.
    return {"status": "ok"}

@app.get("/ready", status_code=status.HTTP_200_OK, include_in_schema=False)
async def readiness(
    engine: Annotated[AsyncEngine, Depends(get_engine)],
) -> dict[str, str]:
    # Verify dependencies are reachable before accepting traffic.
    # AsyncEngine is not a Pydantic-representable type, so it MUST arrive via
    # Depends — a bare `engine: AsyncEngine` parameter raises FastAPIError
    # ("Invalid args for response field") at route-registration time.
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ready"}
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"DB unavailable: {exc}",
        )
```

K8s probe configuration (values tuned for a FastAPI + SQLAlchemy service):

```yaml
livenessProbe:
  httpGet:
    path: /health
    port: 8000
  initialDelaySeconds: 10
  periodSeconds: 15
  failureThreshold: 3      # restart after 3 × 15s = 45s of failure

readinessProbe:
  httpGet:
    path: /ready
    port: 8000
  initialDelaySeconds: 5
  periodSeconds: 10
  failureThreshold: 2      # remove from LB after 2 × 10s = 20s of failure
```

---

## 7. Real-World Examples

**Stripe.** Stripe's `Request-Id` header is part of the public API contract: every response carries
one, and Stripe's own docs tell you to quote it when contacting support — the clearest public
demonstration that a single correlation identifier is what joins a customer-visible failure to the
provider-side logs and traces behind it.

**Uber.** Uber's M3 platform aggregates **500 million metrics per second** and persists **20 million
metrics per second** to storage globally, across **more than 6.6 billion time series** (Uber
Engineering, "M3: Uber's Open Source, Large-scale Metrics Platform for Prometheus"). They run
Prometheus-compatible scraping at the edge and aggregate into M3DB for long-term storage. Jaeger,
which Uber wrote and donated to the CNCF, propagates request context in the `uber-trace-id` header.

**Cloudflare.** Cloudflare's network handles **over 81 million HTTP requests per second on average**
(peak over 129 million). At that volume full-fidelity tracing is not an option; tail-based sampling —
keep every error, keep the slow tail, downsample the healthy-and-fast majority — is the standard
shape of the answer, and it is the policy modelled in §5.4.

**Netflix.** Netflix's Atlas telemetry platform was reported sustaining **more than 1.2 billion time
series** (Netflix Tech Blog, "Introducing Atlas: Netflix's Primary Telemetry Platform"). Atlas is a
dimensional, in-memory time-series store, which is exactly why per-metric cardinality is governed
centrally rather than left to each service — the memory cost of a runaway label lands on the shared
platform, not on the team that added it.

**OpenTelemetry Collector.** The Collector's `tailsamplingprocessor` ships the policy types this
module describes as first-class config: `status_code` (keep errors), `latency` (keep slow traces),
`probabilistic` (downsample the rest), composable under `and`/`composite`. Reaching for tail-based
sampling is a configuration decision in a supported component, not a bespoke build.

---

## 8. Tradeoffs

### 8.1 Logging approaches

| Approach | Pros | Cons |
|----------|------|------|
| `print()` | No setup | No level filtering, no structured fields, lost in prod log aggregators |
| `logging` stdlib | Built-in, zero deps | Verbose config, not structured by default |
| `python-json-logger` | Lightweight JSON | Less powerful pipeline than structlog |
| `structlog` | Processor pipeline, async-safe, rich context | Extra dependency, slight learning curve |

### 8.2 Metrics: pull vs push

| Dimension | Pull (Prometheus) | Push (StatsD/InfluxDB) |
|-----------|-------------------|----------------------|
| Reliability | App survives collector outage | Data lost if collector down |
| Cardinality enforcement | Yes — scrape fails before OOM | No — sink may accept then drop |
| Setup complexity | Scrape config per service | Simpler per-service config |
| Latency | Scrape interval (1 m default, 15 s typical) | Near-real-time |
| K8s fit | Native (ServiceMonitor CRD) | Requires DaemonSet agent |

### 8.3 Sampling strategies

| Strategy | When to use | Risk |
|----------|-------------|------|
| Head-based 1% | High-volume healthy paths | Misses rare errors |
| Tail-based (keep errors) | Error-heavy workloads | Higher collector CPU |
| 100% sampling | Development / staging | Storage explosion in prod |
| Adaptive (Jaeger) | Variable traffic | Complex operator config |

---

## 9. When to Use / When NOT to Use

### Use structured logging when:
- Running in any environment where logs are shipped to an aggregator (ECS, K8s, Cloud Run).
- You need to query logs by field values (e.g., `request_id = "abc"` or `user_id = 123`).
- More than two developers work on the service — plain-text grep does not scale.

### Do NOT use structured logging when:
- Writing a one-off script or CLI tool where human-readable output matters more than queryability.
- The log aggregator cannot parse JSON (legacy syslog pipelines) — use python-json-logger's
  compatibility mode or a plain formatter.

### Use OpenTelemetry traces when:
- You have two or more services that call each other (microservices, async workers, LLM chains).
- You need to answer "where did latency come from?" faster than reading log timestamps.
- You use an LLM pipeline — cross-reference
  `../../llm/case_studies/cross_cutting/opentelemetry_for_llm_apps.md` for OTel span conventions
  specific to LLM calls.

### Do NOT add manual spans for:
- In-process computation that takes under 1 ms — a span costs a few microseconds to record, so the
  measurement is mostly measuring itself.
- Every function call — a trace with 10 000 spans is unreadable.

### Use Prometheus metrics when:
- You need aggregated percentiles (p50/p95/p99 latency) across thousands of requests.
- You need to set SLO-based alerts (error rate > 1% for 5 minutes).

### Do NOT use Prometheus for:
- Per-request debugging — use logs and traces instead.
- High-cardinality labels (user ID, order ID, IP address) — use Loki labels or trace attributes.

---

## 10. Common Pitfalls

### Pitfall 1: Logging without correlation ID

```python
# BROKEN: logging request context without correlation ID
# — can't trace a single request across logs
import logging
logger = logging.getLogger(__name__)

async def process_order(order_id: int) -> None:
    logger.info("Processing order")      # Which request? Which user? No context.
    logger.error("Payment failed")       # Impossible to correlate with the request log above.

# In production with 500 req/s, these two lines could be thousands of lines apart in the log file.
# There is no way to know they belong to the same request.
```

```python
# FIX: inject correlation ID via middleware + contextvars
from contextvars import ContextVar
import uuid
import structlog
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

request_id_var: ContextVar[str] = ContextVar("request_id", default="")

class CorrelationIdMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: object):
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        token = request_id_var.set(request_id)
        try:
            response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            return response
        finally:
            request_id_var.reset(token)   # critical: prevent context leak to next request

def add_request_id(logger: object, method: str, event_dict: dict) -> dict:
    rid = request_id_var.get()
    if rid:
        event_dict["request_id"] = rid
    return event_dict

# structlog processor reads from ContextVar automatically;
# every log.info/error call in the codebase now carries request_id
log = structlog.get_logger()

async def process_order(order_id: int) -> None:
    log.info("order.processing", order_id=order_id)
    log.error("order.payment_failed", order_id=order_id, reason="timeout")
    # Both lines emit: {"request_id":"req-7f2e","event":"order.processing","order_id":42}
```

### Pitfall 2: High-cardinality Prometheus labels causing OOM

```python
# BROKEN: using user_id as a Prometheus label
from prometheus_client import Counter

requests_counter = Counter(
    "http_requests_total",
    "HTTP requests",
    ["method", "path", "user_id"],   # user_id has millions of values
)

@app.get("/orders/{order_id}")
async def get_order(order_id: int, user_id: int):
    requests_counter.labels(method="GET", path="/orders", user_id=str(user_id)).inc()
    # Each unique user_id creates a new time series in Prometheus memory.
    # 1M users × ~256 bytes per series = 256 MB just for this counter.
    # Prometheus will OOM and crash.
```

```python
# FIX: keep only low-cardinality labels in metrics; put user_id in logs/traces
from prometheus_client import Counter

requests_counter = Counter(
    "http_requests_total",
    "HTTP requests",
    ["method", "status_class"],   # "2xx", "4xx", "5xx" — 3 possible values
)

@app.get("/orders/{order_id}")
async def get_order(order_id: int, user_id: int):
    # user_id goes into the structured log and the trace span, not the metric
    log.info("order.fetched", order_id=order_id, user_id=user_id)
    with tracer.start_as_current_span("get_order") as span:
        span.set_attribute("user.id", user_id)   # high-cardinality is fine in traces
    requests_counter.labels(method="GET", status_class="2xx").inc()
```

### Pitfall 3: Liveness probe that calls the database

```python
# BROKEN: /health checks the database
@app.get("/health")
async def health(engine: Annotated[AsyncEngine, Depends(get_engine)]):
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))  # If DB is down, pod restarts endlessly.
    return {"status": "ok"}                   # This defeats pod restart as a recovery mechanism.

# FIX: /health is process-only; /ready checks dependencies
@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}   # Always 200 if process is alive

@app.get("/ready")
async def readiness(
    engine: Annotated[AsyncEngine, Depends(get_engine)],
) -> dict[str, str]:
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    return {"status": "ready"}   # 503 removes pod from LB; DB recovers, pod rejoins
```

### Pitfall 4: Missing span context in background tasks

```python
# BROKEN: trace context not propagated to background task
from fastapi import BackgroundTasks

@app.post("/orders")
async def create_order(bg: BackgroundTasks):
    with tracer.start_as_current_span("create_order"):
        bg.add_task(send_confirmation_email)   # background task runs outside the span context

async def send_confirmation_email():
    with tracer.start_as_current_span("send_email"):
        pass   # This span has no parent — it appears as a separate root trace in Jaeger.

# FIX: capture context and restore it in the background task
from opentelemetry import context as otel_context

@app.post("/orders")
async def create_order(bg: BackgroundTasks):
    with tracer.start_as_current_span("create_order"):
        ctx = otel_context.get_current()   # capture active context
        bg.add_task(send_confirmation_email, ctx)

async def send_confirmation_email(ctx: object) -> None:
    token = otel_context.attach(ctx)   # restore parent context
    try:
        with tracer.start_as_current_span("send_email"):
            pass   # now correctly parented under create_order span
    finally:
        otel_context.detach(token)
```

---

## 11. Technologies & Tools

| Tool | Category | Strengths | Weaknesses |
|------|----------|-----------|------------|
| `structlog` | Logging | Processor pipeline, ContextVar integration, async-safe | Extra dependency |
| `python-json-logger` | Logging | Minimal, extends stdlib | No processor pipeline |
| `prometheus_client` | Metrics | Official Python client, pull model, histograms | In-memory only, no remote write built-in |
| `prometheus-fastapi-instrumentator` | Metrics | Auto-instruments FastAPI ASGI | Limited customisation without subclassing |
| `opentelemetry-sdk` | Tracing | Vendor-neutral, W3C TraceContext, rich ecosystem | Config verbosity |
| FastAPI [0.142+] | Native tracing, metrics, logs | On by default; spans for dependencies, serialization, `BackgroundTasks`; WebSocket spans | Exporter setup is opt-in since 0.143.0; global providers only, so mounted sub-apps cannot be configured apart |
| `opentelemetry-instrumentation-fastapi` | Tracing | Zero-code HTTP spans on any FastAPI version | Requires patching at import time; when present, FastAPI turns its native telemetry off |
| Jaeger | Trace backend | Open source, UI, adaptive sampling | Self-hosted ops burden |
| Grafana Tempo | Trace backend | Integrates with Grafana, cheap storage (object store) | Less mature UI than Jaeger |
| Loki | Log aggregation | Label-based like Prometheus, Grafana-native | Not full-text search; limited to label queries |
| Grafana | Visualisation | Unified dashboards (metrics + logs + traces), alerting | Alertmanager config complexity |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between logs, metrics, and traces? When does each answer a different question?**
**Short:** Logs explain what happened, metrics show how often and how fast, traces show where latency came from.

Logs answer "what happened and why", metrics answer "how often and how fast", and traces answer
"where did the latency come from". Logs are discrete timestamped events ("payment failed for order
42"). Metrics are aggregated numbers over time (request rate, p99 latency). Traces are causal chains
across components. In practice: you alert on metrics, investigate with traces, and root-cause with
logs — always linking all three via a shared correlation ID.

**Q2: Why is `print()` wrong in production and what should replace it?**
**Short:** print() bypasses the logging hierarchy and produces unstructured, unfilterable output.

`print()` bypasses the Python logging hierarchy, cannot be filtered by level, has no structured
fields, is not thread-safe by default, and its output cannot be dynamically silenced or redirected
without monkey-patching. Replace it with `logging.getLogger(__name__)` at minimum, or `structlog`
for structured JSON output. Structured logs are queryable in aggregators like Loki or Elasticsearch;
plain `print` output is a string that requires regex parsing.

**Q3: What is a ContextVar and why is it preferred over a global variable for request-scoped state?**
**Short:** ContextVar gives each asyncio Task its own copy, so concurrent requests never overwrite each other's state.

`contextvars.ContextVar` stores a value per-execution-context. In asyncio, each `asyncio.Task` has
its own context copy, so two concurrent requests cannot overwrite each other's `request_id` stored in
a ContextVar. A module-level global variable has one value shared across all concurrent requests —
request A's ID would overwrite request B's ID, producing incorrect correlation. ContextVar is the
correct primitive for request-scoped data in async Python.

**Q4: What is the difference between a liveness probe and a readiness probe? What happens if you
conflate them?**
**Short:** A liveness probe restarts a crashed process; a readiness probe removes an unready pod from the load balancer.

A liveness probe answers "is the process deadlocked or crashed?" — failure triggers a pod restart.
A readiness probe answers "are external dependencies ready?" — failure removes the pod from the
load-balancer without restarting it. Conflating them by putting a database check in `/health` causes
pod restart loops when the database is temporarily down: K8s restarts the pod, the pod tries to
reconnect to a still-down database, fails, gets restarted again — a thundering herd that exacerbates
the outage. The correct split: `/health` returns 200 if the process is alive (zero external calls);
`/ready` returns 503 until all dependencies respond.

**Q5: Why can you not use user_id or order_id as a Prometheus label?**
**Short:** A high-cardinality label like user_id creates one time-series per unique value, exhausting Prometheus memory.

Prometheus stores every unique label combination as a separate in-memory time-series. With 1 million
users, the label `user_id` creates 1 million time-series for a single counter. At ~256 bytes per
series, that is 256 MB for one metric. Prometheus is designed for low-cardinality labels (method,
status class, endpoint) with at most a few hundred unique values. High-cardinality identifiers belong
in logs (queryable by field) and traces (span attributes have no cardinality limit).

**Q6: Describe the W3C TraceContext header format and why it matters.**
**Short:** The traceparent header propagates trace context across services so spans join into one distributed trace.

The `traceparent` header format is `{version}-{trace_id}-{parent_span_id}-{trace_flags}`, for
example `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. It provides a vendor-neutral
standard for propagating trace context across HTTP service boundaries. When every service in your
stack reads and writes `traceparent`, all spans across all services join into a single distributed
trace regardless of which tracing backend each service uses. Without it, traces fragment at service
boundaries and you cannot see cross-service latency.

**Q7: What is tail-based sampling and when is it better than head-based sampling?**
**Short:** Tail-based sampling waits for a trace to finish so it can keep every error or slow trace, not a random sample.

Head-based sampling makes the keep/drop decision at trace ingestion (before the trace completes) — it
is fast but cannot preferentially keep slow or erroneous traces. Tail-based sampling buffers all
spans for a trace until the trace completes, then applies rules: keep all traces with errors, keep
all traces with p99 > 1 s, sample 1% of healthy fast traces. This preserves 100% of actionable
signals at a fraction of the storage cost. The downside: the tail-based collector must buffer
in-flight spans in memory, requiring more collector resources.

**Q8: How does `prometheus-fastapi-instrumentator` work and what does it instrument automatically?**
**Short:** prometheus-fastapi-instrumentator auto-tracks request count, duration, and payload size via middleware.

It wraps the FastAPI/Starlette ASGI application as a middleware and hooks into the request/response
lifecycle. On each request it records start time; on each response it computes duration and increments
`http_requests_total` (labels: method, handler, status) and observes `http_request_duration_seconds`
(per-handler histogram) plus `http_request_duration_highr_seconds` (many buckets, no handler label,
for accurate global percentiles), `http_request_size_bytes` and `http_response_size_bytes`. It also
exposes a `/metrics` endpoint that Prometheus scrapes. It does not instrument background tasks, outbound HTTP
calls, or database queries — those require OTel auto-instrumentation or manual instrumentation.

**Q9: What is the `BatchSpanProcessor` and when would you use `SimpleSpanProcessor` instead?**
**Short:** BatchSpanProcessor exports spans asynchronously in batches, keeping exporter latency off the request path.

`BatchSpanProcessor` queues spans in memory and flushes them to the exporter in batches on a
background thread — default batch size 512, flush interval 5 s. This minimises the latency impact of
exporting on the request path. `SimpleSpanProcessor` exports each span synchronously before returning
— it adds the exporter's network RTT to every request. Use `SimpleSpanProcessor` only in development
or testing where you want immediate span visibility. In production, always use `BatchSpanProcessor`.

**Q10: How do you propagate OpenTelemetry trace context into a Celery or asyncio background task?**
**Short:** Capture the OTel context before spawning a background task and reattach it inside the task itself.

The OTel context is stored per-`asyncio.Task` via ContextVar. When you spawn a background task (via
`asyncio.create_task`, `BackgroundTasks`, or Celery), the new execution context does not automatically
inherit the parent's OTel context. The fix is to capture the context with `otel_context.get_current()`
before spawning the task, pass it as an argument, and restore it with `otel_context.attach(ctx)` at
the start of the task — followed by `otel_context.detach(token)` in a `finally` block. For Celery,
OpenTelemetry provides a `CeleryInstrumentor` that handles propagation via task headers.

**Q11: What alerting thresholds are industry-standard for a web API?**
**Short:** A 5xx rate above 1% or p99 latency above 500ms over 5 minutes are typical SRE alert thresholds.

SRE teams commonly use: 5xx error rate > 1% over 5 minutes as a page-level alert; p99 latency >
500 ms over 5 minutes as a warn-level alert; p99 latency > 2 s over 2 minutes as a page-level alert.
Availability SLO of 99.9% (43 min downtime/month) is typical for non-critical APIs; 99.95% for
customer-facing paths. These are Prometheus recording rules evaluated by Alertmanager with a
`for: 5m` clause to prevent noise from transient spikes.

**Q12: How do you prevent the `/metrics` endpoint from being publicly accessible?**
**Short:** Serve /metrics on a separate, non-public port or restrict it to the Prometheus scraper's IP range.

Bind `/metrics` to a port the public ingress does not route to, so it is reachable only from inside
the cluster. Three common approaches: (1) serve `/metrics` on a separate port (e.g., 9090) that is
not exposed via the public load-balancer ingress; (2) add an IP allowlist middleware that only
permits requests from the Prometheus scraper IP range; (3) use mutual
TLS between Prometheus and the service. Option 1 is simplest in K8s — add a second `ContainerPort`
and a separate `Service` of type `ClusterIP`. FastAPI supports multiple ASGI apps or a secondary
`prometheus_client.start_http_server(port=9090)` call.

**Q13: What does a `startupProbe` do that `livenessProbe` and `readinessProbe` do not, and when do you need one?**
**Short:** startupProbe suspends liveness checks during a slow boot so the app isn't killed before it finishes starting.

A `startupProbe` gives a slow-starting app an extended boot budget during which Kubernetes suspends `livenessProbe` checks entirely. That protects a pod still loading a large model, warming a cache, or running migrations from being killed and restarted before it ever finishes starting. Once the `startupProbe` succeeds a single time, Kubernetes stops running it and hands control over to the regular `livenessProbe` for the rest of the pod's life. Without a `startupProbe`, a tight `livenessProbe` timing tuned for steady-state operation would repeatedly kill a pod that legitimately needs 60+ seconds to boot, creating a crash-restart loop that never lets the app finish starting. Configure `failureThreshold × periodSeconds` on the `startupProbe` to comfortably exceed your worst observed cold-start time.

**Q14: The case study uses `tenant_id` (about 200 values) as a Prometheus label — why is this acceptable when `user_id` (millions of values) is forbidden?**
**Short:** tenant_id is safe as a label because its few hundred values keep cardinality small and bounded.

Because cardinality cost scales with the number of *unique label value combinations*, and 200 tenants multiply a metric by only 200. That is a bounded, small, and predictable memory cost, unlike `user_id` with potentially millions of distinct values growing unboundedly over time. The general rule from Q5 still applies: keep only low-cardinality dimensions as metric labels. The distinction is that "low cardinality" is a threshold, not a ban on all identifiers — a label with a few hundred realistic, roughly-fixed values (tenant, region, environment, payment method) is a normal and useful metric dimension, while one with millions of ever-growing values is not. When in doubt, estimate the maximum realistic cardinality before adding any identifier as a label, and put anything that could grow unbounded into logs or trace attributes instead.

**Q15: Why should you add a Prometheus histogram bucket that matches your SLO exactly, rather than relying on the default buckets?**
**Short:** An explicit bucket boundary at the SLO value lets compliance queries be exact instead of interpolated.

Because the client library's default buckets almost certainly have no boundary at your SLO value. `prometheus_client`'s `DEFAULT_BUCKETS` run `0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1.0, 2.5, 5.0, 7.5, 10.0, +Inf` — with no boundary at 200 ms, any query computing "fraction of requests meeting the SLO" must linearly interpolate between the two buckets that straddle it, introducing approximation error into a number that should be exact. Adding an explicit bucket at, say, `0.2` for a 200ms SLO means `histogram_quantile` and simple bucket-ratio queries can report the SLO compliance percentage precisely, because a real bucket boundary exists exactly where the business requirement is defined. This costs a small amount of extra memory per histogram — one more bucket per label combination — but is worth it for any latency metric that feeds an SLO dashboard or alert. Define your histogram's `buckets=[...]` list explicitly rather than accepting the client library's default whenever the metric backs an SLO.

**Q16: What is a Prometheus recording rule, and why does the module recommend one for `rate(http_requests_total[5m])`?**
**Short:** A recording rule pre-computes an expensive query once so dashboards and alerts reuse the cached result.

A recording rule pre-computes a PromQL expression on a schedule and stores the result as a new time series. Dashboards and alerts then query the cheap pre-computed series instead of re-running the original aggregation every time a panel refreshes. `rate(http_requests_total[5m])` computed across 50 label combinations on every 15-second dashboard refresh means Prometheus repeats that aggregation constantly across every viewer and every panel; a recording rule named `job:http_requests_total:rate5m` runs the computation once on Prometheus's own evaluation interval and everyone reads the cached result. This matters most for expressions used in multiple dashboards or in alerting rules, where redundant computation directly increases Prometheus server load. Reach for a recording rule once you notice the same non-trivial `rate()`/`histogram_quantile()` expression appearing in more than one place.

**Q17: You upgraded FastAPI past 0.143 and traces stopped reaching the collector, or started arriving twice. Why?**
**Short:** FastAPI 0.143 made its OTLP exporter setup opt-in, so OTEL_* variables alone export nothing; enabling it while another library also exports to that endpoint sends every span twice.

FastAPI 0.142.0 added native OpenTelemetry: request spans, metrics, and logs are recorded by
default through the global providers. In 0.142 FastAPI also attached an OTLP exporter whenever
`OTEL_EXPORTER_OTLP_ENDPOINT` was set. 0.143.0 made that step opt-in: without
`FASTAPI_OTEL_AUTO_CONFIGURE=true` or `FastAPI(telemetry={"auto_configure": True})`, spans are
still created but no exporter is added, so a service that relied on the environment variables
alone goes dark with no error. The duplicate case is the reverse: auto-configure is on, and an
agent, distro, or vendor SDK has already put an exporter for the same endpoint on the provider,
so each span is exported by both. Pick one owner for export. Contrib's `FastAPIInstrumentor`
does not cause doubles, because FastAPI detects its `OpenTelemetryMiddleware` in the stack and
switches its own telemetry off. After any upgrade, check one known request end to end in the
backend before you trust the dashboards.

**Q18: You have OpenTelemetry tracing and structlog JSON logs, but cannot pivot from a log line to its trace. Why, and what fixes it?**
**Short:** A hand-rolled correlation id and OTel's trace_id are independent identifiers; a structlog processor must copy the span context into the log event.

They are two unrelated ids for the same request: your middleware generates a `uuid4()`
correlation id into a `ContextVar`, while the OTel SDK generates `trace_id`/`span_id` inside
the span. Nothing copies one into the other, so a log line groups with its siblings but has no
route to the span, and a slow span has no route to the log explaining it. Fix it with a
structlog processor that calls `trace.get_current_span().get_span_context()` and writes
`trace_id` and `span_id` into the event dict. Two details decide whether it actually works:
format them as zero-padded lowercase hex (`format(ctx.trace_id, "032x")`), because that is
what Tempo, Jaeger, Grafana and Datadog index and a raw integer joins to nothing; and guard on
`ctx.is_valid`, because outside a span the context is all-zero and writing that value poisons
the index with an id shared by every non-traced line.

**Q19: What does `OTEL_SEMCONV_STABILITY_OPT_IN` control, and why does it matter to a running service?**
**Short:** It selects old vs stable HTTP attribute names — flipping it without a dual-emit window silently empties every dashboard built on the old ones.

It selects which HTTP semantic conventions the instrumentation emits. Unset gives the old
names; `http` gives the stable ones only; `http/dup` emits both. The rename touched everything
a dashboard is built on — `http.method` became `http.request.method`, `http.status_code` became
`http.response.status_code`, `http.url` became `url.full`, `http.target` split into `url.path`
and `url.query`, `net.peer.name` became `server.address`. That makes it a breaking change with
no error: deploy with `http` and the spans are perfectly valid, but every query written against
the old names matches nothing, and the first sign is an alert that never fires. Migrate with
`http/dup`, rewrite the dashboards and alerts against the stable names while the old ones still
work, then switch to `http`. Do not leave `http/dup` on permanently — it adds roughly six extra
attributes to every HTTP span, which is a real cost at volume.

---

## 13. Best Practices

1. **One JSON line per log record.** Multi-line logs break log shippers. Format exceptions as
   `"exception": {"type": "ValueError", "message": "...", "traceback": "..."}` within the JSON
   object.

2. **Log at the boundary, not inside loops.** A loop that calls `log.info(...)` on every iteration
   at 10 000 iterations/request produces 10 000 log lines per request. Log once at entry and once at
   exit with a count: `log.info("batch.processed", record_count=10000, duration_ms=42)`.

3. **Never log secrets or PII.** Correlation IDs, order IDs, and status codes are safe. Passwords,
   API keys, full credit card numbers, and SSNs must be scrubbed before logging. Use a structlog
   processor to redact known-sensitive field names.

4. **Use recording rules for expensive metric queries.** A Prometheus query that computes
   `rate(http_requests_total[5m])` across 50 label combinations runs every 15 s per dashboard panel.
   Pre-compute it as a recording rule: `record: job:http_requests_total:rate5m`.

5. **Set histogram buckets to your SLO.** `prometheus_client`'s `DEFAULT_BUCKETS` are
   `[0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1.0, 2.5, 5.0, 7.5, 10.0, +Inf]` seconds.
   If your SLO is 200 ms, add a bucket at `0.2` so you can compute the fraction of requests meeting
   the SLO exactly, without linear interpolation error.

6. **Add `service.name` and `service.version` as OTel resource attributes.** These appear in every
   span and log record, enabling instant service identification in multi-service Jaeger UIs.

7. **Test observability in CI.** Write a test that calls a route, then asserts the Prometheus counter
   incremented and a log line with `request_id` was emitted. `prometheus_client.REGISTRY` is
   queryable in tests; structlog has a `capture_logs` context manager for assertions.

8. **Gate deployments on error-rate SLO.** In CI/CD, after a canary deployment, wait 5 minutes and
   query Prometheus: if `rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m])
   > 0.01` return non-zero, roll back automatically. This is the observability-driven deployment
   pattern used by Google's SRE teams.

9. **Use `include_in_schema=False` on probe endpoints.** Prevents `/health` and `/ready` from
   cluttering the OpenAPI docs and being indexed by API discovery tools.

10. **Instrument the OTel exporter's failure.** `BatchSpanProcessor` drops spans when its queue
    fills or the OTLP endpoint is unreachable, and the request path never notices. Enable the SDK's
    own self-observability metrics and alert on
    `otel.sdk.processor.span.processed{error.type="queue_full"}` alongside
    `otel.sdk.processor.span.queue.size` versus `...queue.capacity` — exporter failures are invisible
    otherwise.

---

## 14. Case Study

### Multi-tenant SaaS API: full observability stack

A B2B SaaS API with 200 tenants, 5 000 req/min at peak, p99 latency SLO of 300 ms, error-rate SLO
of 99.9%. Deployed on K8s with 3 replicas. The team wants: correlation IDs in every log, per-tenant
latency breakdown in Grafana, distributed traces to Jaeger, and automated canary roll-back.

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

    CL([Client]) --> ING

    subgraph POD["FastAPI Pod ×3"]
        CIM(Correlation ID<br/>middleware) --> OTM(OTel ASGI<br/>middleware) --> RH(Route handlers)
        RH --> HP(["/health<br/>liveness"])
        RH --> RP(["/ready<br/>PG + Redis"])
    end

    ING --> CIM

    RH --> LOG(structlog<br/>JSON logs) --> STD(stdout) --> ALLOY(Grafana Alloy) --> LOKI(Loki)
    RH --> MET(prometheus_client) --> MEP(["/metrics :9090"]) --> PROMETHEUS --> GRAF
    RH --> TRC(manual OTel spans) --> BSP(Span batches<br/>BatchSpanProcessor) --> OCOL(OTel Collector) --> JAEG

    ING@{ icon: "logos:nginx", form: "square", label: "Nginx Ingress", pos: "b", h: 44 }
    PROMETHEUS@{ icon: "logos:prometheus", form: "square", label: "Prometheus", pos: "b", h: 44 }
    GRAF@{ icon: "logos:grafana", form: "square", label: "Grafana", pos: "b", h: 44 }
    JAEG@{ icon: "simple-icons:jaeger", form: "square", label: "Jaeger", pos: "b", h: 44 }

    class CL io
    class CIM,OTM,RH mathOp
    class HP,RP,LOG,MET,TRC io
    class STD,MEP,BSP req
    class ALLOY,OCOL base
    class LOKI frozen
```

Nginx forwards the client's X-Request-ID into one of three FastAPI pods, whose route handlers fan
out into the same three pipelines as the single-service view — now labeled with this deployment's
concrete backends (Grafana Alloy, port 9090, BatchSpanProcessor) and readiness dependencies (PG + Redis).

#### Full application setup

```python
import uuid
import structlog
import logging
import sys
from contextvars import ContextVar
from fastapi import FastAPI, Depends, HTTPException, status
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from prometheus_client import Counter, Histogram
from prometheus_fastapi_instrumentator import Instrumentator
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource

# ── ContextVar for correlation ID ─────────────────────────────────────────────
request_id_var: ContextVar[str] = ContextVar("request_id", default="")
tenant_id_var: ContextVar[str] = ContextVar("tenant_id", default="unknown")

# ── structlog processors ──────────────────────────────────────────────────────
def inject_context(_logger: object, _method: str, event_dict: dict) -> dict:
    event_dict["request_id"] = request_id_var.get() or "none"
    event_dict["tenant_id"] = tenant_id_var.get() or "unknown"
    return event_dict

structlog.configure(
    processors=[
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        inject_context,
        structlog.processors.JSONRenderer(),
    ],
    logger_factory=structlog.stdlib.LoggerFactory(),
    cache_logger_on_first_use=True,
)
logging.basicConfig(stream=sys.stdout, level=logging.INFO)
log = structlog.get_logger()

# ── OpenTelemetry setup ───────────────────────────────────────────────────────
_resource = Resource.create({"service.name": "order-api", "service.version": "2.1.0"})
_provider = TracerProvider(resource=_resource)
_provider.add_span_processor(
    BatchSpanProcessor(OTLPSpanExporter(endpoint="http://otel-collector:4317", insecure=True))
)
trace.set_tracer_provider(_provider)
tracer = trace.get_tracer("order-api")

# ── FastAPI app ───────────────────────────────────────────────────────────────
# Native telemetry (FastAPI 0.142+) picks up the global provider set above.
# On an older pin, drop `telemetry=` and call FastAPIInstrumentor.instrument_app(app) instead.
app = FastAPI(
    title="Order API",
    telemetry={"exclude": lambda scope: scope["path"] in ("/health", "/ready", "/metrics")},
)

# ── Middleware ────────────────────────────────────────────────────────────────
class CorrelationIdMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        token = request_id_var.set(request_id)
        try:
            response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            return response
        finally:
            request_id_var.reset(token)   # always reset — prevents context leak

app.add_middleware(CorrelationIdMiddleware)

# ── Prometheus metrics ────────────────────────────────────────────────────────
Instrumentator().instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)

orders_created = Counter(
    "orders_created_total",
    "Orders created",
    ["tenant_id", "payment_method"],   # tenant_id: max 200 values — acceptable cardinality
)
order_value_hist = Histogram(
    "order_value_dollars",
    "Order value distribution",
    buckets=[1, 10, 25, 50, 100, 250, 500, 1000, 5000],
)

# ── Health probes ─────────────────────────────────────────────────────────────
@app.get("/health", status_code=200, include_in_schema=False)
async def liveness() -> dict[str, str]:
    return {"status": "ok"}

@app.get("/ready", status_code=200, include_in_schema=False)
async def readiness() -> dict[str, str]:
    # In real code: inject AsyncEngine and Redis client via Depends
    return {"status": "ready"}

# ── Route handler ─────────────────────────────────────────────────────────────
@app.post("/orders", status_code=201)
async def create_order(
    order: dict,
    tenant_id: str = "tenant-1",   # simplified; real: extracted from JWT
) -> dict:
    tenant_id_var.set(tenant_id)   # inject into logging context

    with tracer.start_as_current_span("order.create") as span:
        span.set_attribute("tenant.id", tenant_id)
        span.set_attribute("order.amount_usd", order.get("amount", 0))

        log.info("order.create.started", amount=order.get("amount"))
        orders_created.labels(
            tenant_id=tenant_id,
            payment_method=order.get("payment_method", "unknown"),
        ).inc()
        order_value_hist.observe(float(order.get("amount", 0)))

        order_id = uuid.uuid4().hex
        log.info("order.create.complete", order_id=order_id)
        span.set_attribute("order.id", order_id)

    return {"order_id": order_id, "status": "created"}
```

#### BROKEN → FIX: silently swallowing exceptions breaks traces and metrics

```python
# BROKEN: catching all exceptions without recording them in the span or metrics
@app.post("/payments")
async def process_payment(payment: dict) -> dict:
    try:
        result = await payment_gateway.charge(payment)
        return result
    except Exception:
        return {"status": "error"}   # span shows success (no exception recorded)
                                     # metrics show 200, not 5xx
                                     # logs show nothing
                                     # impossible to diagnose in production

# FIX: record exception in span + log + let FastAPI exception handler return 500
@app.post("/payments")
async def process_payment(payment: dict) -> dict:
    with tracer.start_as_current_span("payment.process") as span:
        try:
            result = await payment_gateway.charge(payment)
            span.set_attribute("payment.status", "success")
            return result
        except Exception as exc:
            span.record_exception(exc)               # attaches stack trace to span
            span.set_status(trace.Status(trace.StatusCode.ERROR, str(exc)))
            log.exception("payment.failed", error=str(exc))   # logs full traceback
            raise HTTPException(status_code=502, detail="Payment gateway error")
            # FastAPI's exception handler returns 502 → Prometheus records 5xx → alert fires
```

#### Discussion questions

1. The SLO is p99 < 300 ms. You observe p99 = 450 ms in Grafana. Walk through the debugging steps
   using only the three observability pillars.

2. A tenant reports that 5% of their orders fail silently. Metrics show overall error rate < 0.1%.
   Explain why per-tenant metrics with `tenant_id` labels are essential here and what query you
   would write in PromQL to isolate the affected tenant.

3. The OTel Collector crashes. What happens to in-flight traces? How does `BatchSpanProcessor`
   behave? What monitoring would detect the exporter failure before it becomes an incident?

4. You are asked to add per-user response time tracking. Why can you not add `user_id` as a
   Prometheus histogram label, and what alternative approach provides the same analytical capability?

---

*Cross-references:*
- [Production Deployment and Scaling](../production_deployment_and_scaling/production_deployment_and_scaling.md) — K8s probe
  configuration, Gunicorn/Uvicorn worker tuning, graceful shutdown
- [Async Database SQLAlchemy](../async_database_sqlalchemy/async_database_sqlalchemy.md) — SQLAlchemy
  `SQLAlchemyInstrumentor` for automatic DB span generation
- [OpenTelemetry for LLM Apps](../../llm/case_studies/cross_cutting/opentelemetry_for_llm_apps.md)
  — OTel span conventions for LLM token usage, model latency, and prompt tracing
