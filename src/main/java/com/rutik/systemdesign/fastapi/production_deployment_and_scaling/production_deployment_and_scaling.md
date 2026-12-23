# Production Deployment and Scaling

---

## 1. Concept Overview

Running a FastAPI application locally with `uvicorn app.main:app --reload` works for
development, but production requires a different mental model: process supervision,
horizontal scaling, graceful lifecycle management, container packaging, and Kubernetes
orchestration. This module covers the entire path from a single Uvicorn process to a
production-grade deployment handling thousands of requests per second.

Core topics:

- **Gunicorn + Uvicorn worker model**: process supervision vs ASGI protocol handling
- **Worker sizing formulas**: CPU-bound vs I/O-bound workloads, memory budgeting
- **Graceful shutdown**: SIGTERM handling, `lifespan` cleanup, request draining
- **Container packaging**: multi-stage Dockerfile, non-root user, single-process per container
- **Kubernetes deployment**: Deployment, HPA, readiness/liveness/startup probes, `preStop` hooks
- **Zero-downtime strategies**: rolling updates, blue-green, canary with traffic splitting
- **ASGI performance tuning**: `uvloop`, connection limits, event loop blocking detection

Python baseline for this module: **3.13** (3.14 notes where applicable).

---

## 2. Intuition

> Gunicorn is the restaurant manager who keeps the right number of waiters (Uvicorn workers)
> on the floor and replaces anyone who collapses. Uvicorn is the waiter who understands the
> ASGI menu and serves each table concurrently without blocking.

**Mental model**: Think of deployment as two orthogonal concerns stacked on top of each
other. The _process layer_ (Gunicorn, systemd, Kubernetes Deployment) ensures the right
number of processes are alive and restarts them when they crash. The _protocol layer_
(Uvicorn, the ASGI event loop) handles HTTP/WebSocket protocol parsing, routes requests to
your FastAPI app, and manages concurrency inside a single process. You need both layers — but
not necessarily in the same container.

**Why it matters**: An improperly sized deployment wastes 60-80% of available CPU while
simultaneously dropping requests under load. Workers set too low leave CPU idle; workers set
too high cause memory pressure and GC pauses that increase tail latency. A process without
graceful shutdown drops in-flight requests during every deployment, causing user-visible
errors with no code change needed to reproduce them.

**Key insight**: In Kubernetes, process-level supervision (Gunicorn) and replica-level
supervision (Deployment controller) solve the same problem at different granularities. Running
Gunicorn inside a K8s pod creates invisible sub-processes that the Kubernetes scheduler cannot
see, measure, or route traffic to individually — defeating HPA scaling and making liveness
probes unreliable.

---

## 3. Core Principles

**1. Separate concerns by layer**
Process supervision, ASGI protocol, and application logic each belong to a distinct layer.
Never conflate them.

**2. Match worker count to workload character**
I/O-bound (DB queries, HTTP calls): `2 * CPU_count + 1`. CPU-bound (image processing,
crypto): `CPU_count`. Mixed: profile first, start with `2 * CPU + 1` and tune.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start{"Workload<br/>character?"}
    IO(I/O-bound<br/>DB queries, HTTP calls)
    CPUB(CPU-bound<br/>image processing, crypto)
    Mixed(Mixed workload)
    F1(["2 × CPU + 1"])
    F2(["1 × CPU"])
    F3(["2 × CPU + 1<br/>to start, then profile"])

    Start --> IO --> F1
    Start --> CPUB --> F2
    Start --> Mixed --> F3

    class Start mathOp
    class IO,CPUB,Mixed req
    class F1,F2,F3 train
```

The worker-count formula branches on workload character: I/O-bound services double the CPU count (plus one) to keep the CPU busy while other workers wait on network/DB, CPU-bound services use the raw core count, and mixed workloads start from the I/O-bound formula and get tuned from a profile.

**3. Graceful shutdown is non-negotiable**
Every SIGTERM must drain in-flight requests, run `lifespan` cleanup (close DB pools, flush
metrics), and exit cleanly within an explicit drain budget. Gunicorn's `--graceful-timeout`
defaults to 30s; bare Uvicorn's `--timeout-graceful-shutdown` defaults to *unbounded*, so set it
yourself or the pod's `terminationGracePeriodSeconds` becomes your only bound.

**4. Single process per container in Kubernetes**
K8s Deployment replicas replace Gunicorn's role in K8s environments. One Uvicorn process per
pod means HPA can measure CPU/RPS per unit of work (the pod) and scale with precision.

**5. Health probes must reflect real readiness**
`readinessProbe` must check that the app is ready to serve traffic (DB pool connected, caches
warm). `livenessProbe` must check that the process is not deadlocked. `startupProbe` grants
slow-starting apps sufficient time without triggering premature liveness restarts.

**6. Zero-downtime requires both application and infrastructure cooperation**
Rolling updates require `maxUnavailable=0`, `preStop` sleep to drain load-balancer connections,
and the app to return HTTP 200 on readiness before Kubernetes routes traffic.

---

## 4. Types / Architectures / Strategies

### 4.1 Process Model Variants

| Deployment Target | Recommended Stack | Notes |
|-------------------|-------------------|-------|
| Bare VM / systemd | Gunicorn + UvicornWorker | systemd provides restart on crash |
| Docker Compose (dev/staging) | Gunicorn + UvicornWorker OR single Uvicorn | Small scale; easy config |
| Kubernetes | Single Uvicorn per pod, HPA for replicas | K8s replaces Gunicorn supervision |
| Serverless (Lambda, Cloud Run) | Single Uvicorn via Mangum adapter | Cold start budget matters |
| Edge (Fly.io machines) | Single Uvicorn or Hypercorn | HTTP/3 where available |

### 4.2 Zero-Downtime Deployment Strategies

**Rolling Update** (default K8s strategy)
- Replace pods one at a time; some old, some new pods serve traffic simultaneously.
- `maxSurge=1, maxUnavailable=0`: new pod starts, passes readiness, old pod terminates.
- Risk: both versions handle traffic simultaneously — requires backward-compatible schemas.

<!-- clip rolling-update -->

**Blue-Green**
- Run two identical environments (blue=live, green=new). Switch load balancer in one atomic
  step. Rollback = switch back. Cost: 2x infrastructure during transition.

**Canary**
- Route a small percentage of traffic (1-5%) to the new version. Observe error rate and
  latency. Gradually shift weight. Best with Istio/Argo Rollouts traffic splitting.

### 4.3 Uvicorn Worker Class Options

The Gunicorn worker classes live in the standalone **`uvicorn-worker`** package
(`pip install uvicorn-worker`), imported as `uvicorn_worker.UvicornWorker`.

| Worker Class | HTTP Version | Use Case |
|--------------|--------------|----------|
| `uvicorn_worker.UvicornWorker` | HTTP/1.1 + WebSocket | Standard production choice |
| `uvicorn_worker.UvicornH11Worker` | HTTP/1.1 only (h11 parser) | Stricter HTTP compliance, slower |
| Hypercorn worker | HTTP/1.1, HTTP/2, HTTP/3 | HTTP/2 and QUIC (HTTP/3) termination in the app process |

### 4.4 The ASGI Runtime Matrix

"Gunicorn plus Uvicorn workers" is one of five shapes, and it is the one an orchestrated
deployment least often wants.

| Runtime | Process model | Admission control | Pick it when |
|---|---|---|---|
| Uvicorn, single process | one process, one event loop | `--limit-concurrency` (immediate 503) | K8s / Cloud Run / App Runner — the orchestrator already replicates |
| Uvicorn `--workers N` | Uvicorn's own supervisor forks N children over a shared socket | same, per worker | a bare VM where you want multiple cores without adding Gunicorn; `kill -HUP` does a rolling worker restart (0.51.0+) |
| Gunicorn + `uvicorn_worker.UvicornWorker` | pre-fork supervisor, mature signal handling | none of its own — Gunicorn queues | a bare VM already standardized on Gunicorn's config, hooks, and `max_requests` recycling |
| Granian | Rust (Hyper + Tokio) supervisor; ASGI, WSGI, and its own RSGI | per-worker backpressure limiter on the accept loop | one binary instead of three packages; HTTP/2 that is not marked experimental |
| Hypercorn | asyncio/trio, HTTP/1.1 + HTTP/2 + HTTP/3 | none of its own | you genuinely need HTTP/2 or QUIC at the app tier |

**Uvicorn's own `--workers` makes Gunicorn optional on a bare VM.** Uvicorn ships a
multiprocess supervisor: it binds the socket in the parent, forks N children, and restarts a
child that dies. It does not have Gunicorn's full hook system, `preload_app`, or per-worker
`max_requests` recycling — if you rely on those, keep Gunicorn. If you were only using
Gunicorn to get N processes, you can delete it and one dependency with it.

Graceful reload is no longer a reason to keep Gunicorn either. Since Uvicorn 0.51.0, `kill -HUP`
on the parent rolls the workers one slot at a time: it starts the replacement, waits until that
worker's server has finished startup, then sends the old worker `SIGTERM` so it drains in-flight
requests. Old and new share the parent's socket, so the slot is never empty. If a replacement
does not become ready within the healthcheck timeout, the restart stops and the old worker keeps
serving, which can leave a mix of old and new workers until the next `HUP`.

**HTTP/2 at the app tier has two Python options.** Granian serves HTTP/2 from its Rust (Hyper)
stack. Uvicorn 0.53.0 added HTTP/2 through the `zttp` parser (`pip install zttp`, then
`--http zttp --http2`), negotiated by ALPN over TLS or by cleartext prior knowledge; it is
marked experimental, and h2c upgrade and WebSockets over HTTP/2 are not supported. Most
deployments still terminate HTTP/2 at the load balancer and speak HTTP/1.1 to the pod, which
needs neither. The same Uvicorn release added `--loop zuvloop` (installed separately, CPython
3.14+) as a third event-loop choice beside `asyncio` and `uvloop`.

**Where multi-process load balancing actually happens.** No Python server distributes requests
itself. Either the parent binds one socket and all children `accept()` on it (the pre-fork
model — the kernel wakes one child per connection), or each worker binds its own socket with
`SO_REUSEPORT` and the kernel hashes the connection's 4-tuple to a worker. Both let you restart one
worker while the port stays open. In the first the parent holds the socket, and in the second the
other workers hold theirs, so no common parent is needed. Both hand out connections, not requests,
which is why per-worker load can look uneven: one long-lived keep-alive connection carrying 10,000
requests lands entirely on one worker.

```mermaid
flowchart LR
    C([Clients]) --> K{{Kernel}}
    K -->|"pre-fork: one shared socket"| P(Parent binds<br/>children accept)
    P --> W1(Worker 1)
    P --> W2(Worker 2)
    K -->|"SO_REUSEPORT: one socket each"| H(Kernel hashes<br/>4-tuple)
    H --> S1(Worker 1<br/>own listener)
    H --> S2(Worker 2<br/>own listener)

    classDef src fill:#61afef,stroke:#3b7dd8,color:#282c34
    classDef ker fill:#c678dd,stroke:#a552c4,color:#282c34
    classDef mid fill:#e5c07b,stroke:#c9a227,color:#282c34
    classDef wrk fill:#98c379,stroke:#6a9c4d,color:#282c34
    class C src
    class K,H ker
    class P mid
    class W1,W2,S1,S2 wrk
```

*Pre-fork shares one listener, which stays open while workers come and go and closes when the
parent exits. `SO_REUSEPORT` gives each worker its own. Both balance connections, not requests.*

---

## 5. Architecture Diagrams

### 5.1 Bare-VM: Gunicorn + Uvicorn Workers

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Internet([Internet]) --> LB
    LB@{ icon: "logos:nginx", form: "square", label: "Nginx / LB", pos: "b", h: 44 }
    LB --> Gun(Gunicorn<br/>process supervisor<br/>reads gunicorn.conf.py)
    subgraph Workers["Pre-fork pool — workers share loaded app module"]
        direction TB
        W1(UvicornWorker 1<br/>asyncio loop + FastAPI)
        W2(UvicornWorker 2<br/>asyncio loop + FastAPI)
        W3(UvicornWorker 3<br/>asyncio loop + FastAPI)
        W4(UvicornWorker 4<br/>asyncio loop + FastAPI)
    end
    Gun --> W1
    Gun --> W2
    Gun --> W3
    Gun --> W4

    class Internet io
    class Gun mathOp
    class W1,W2,W3,W4 train
```

Gunicorn owns SIGTERM handling and respawns any crashed worker; each pre-forked `UvicornWorker` runs its own asyncio event loop and holds as many concurrent connections as the loop and the file-descriptor limit allow (Gunicorn's `worker_connections` defaults to 1000, but the Uvicorn worker does not enforce it — cap it with Uvicorn's `--limit-concurrency` if you need a hard bound). Worker count follows `2 * nproc + 1`: a 4-core VM computes to 9 workers at ~80MB each, ~720MB total RAM.

### 5.2 Kubernetes: Single Uvicorn per Pod

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Internet([Internet]) --> Ingress(Ingress Controller<br/>nginx / traefik<br/>:443)
    Ingress --> Svc(Kubernetes Service<br/>ClusterIP / LoadBalancer)
    subgraph Pods["Pods — uvicorn :8000, 1 event loop, ~80MB each"]
        direction TB
        Pod1(Pod 1)
        Pod2(Pod 2)
        PodN(Pod N)
    end
    Svc --> Pod1
    Svc --> Pod2
    Svc --> PodN
    Pods -.->|"CPU / RPS metrics"| HPA{"HPA<br/>CPU 60% or<br/>RPS 200/s target"}
    HPA -.->|"scale decision"| Deploy(Deployment<br/>replicas 3..50<br/>maxSurge 1, maxUnavailable 0)
    Deploy -.-> Pods

    class Internet io
    class Ingress req
    class Svc base
    class Pod1,Pod2,PodN train
    class HPA mathOp
    class Deploy frozen
```

Each pod also exposes `/healthz` (livenessProbe — is the process alive?), `/ready` (readinessProbe — is the app ready to serve?), and `/metrics` (Prometheus scrape). The HPA watches per-pod CPU/RPS and the Deployment controller adjusts replica count between 3 and 50 under a `maxSurge=1, maxUnavailable=0` rollout policy.

### 5.3 Graceful Shutdown Sequence

```mermaid
sequenceDiagram
    participant K8s
    participant Pod as Uvicorn + FastAPI

    K8s->>K8s: Remove pod from Service endpoints
    K8s->>Pod: SIGTERM, in parallel
    Pod->>Pod: Stop accepting new connections
    Note over Pod: Drain in-flight requests<br/>up to timeout-graceful-shutdown 30s
    Pod->>Pod: lifespan shutdown block<br/>close DB engine, flush OTel spans,<br/>drain Kafka producer queue
    Pod-->>K8s: Process exits 0
```

The shutdown handoff runs entirely between Kubernetes and the pod. Kubernetes starts to remove the pod from the Service endpoints and sends SIGTERM in parallel. SIGTERM stops new connections, in-flight requests drain for up to `--timeout-graceful-shutdown` (set to 30s here — Uvicorn leaves it unbounded by default), then FastAPI's `lifespan` shutdown block releases the DB engine, telemetry, and queue resources before the process exits.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Gunicorn + UvicornWorker Startup

```bash
# gunicorn.conf.py
import multiprocessing

# I/O-bound workload: 2*CPU+1
workers = 2 * multiprocessing.cpu_count() + 1
worker_class = "uvicorn_worker.UvicornWorker"   # pip install uvicorn-worker
bind = "0.0.0.0:8000"
graceful_timeout = 30
timeout = 120          # kill a worker that gives no sign of life for 120s, such as a blocked loop
keepalive = 5
preload_app = True     # load app once in master, fork to workers (saves ~50MB per worker)
                       # trade-off: app code runs before fork; thread-unsafe init causes issues
accesslog = "-"        # stdout
errorlog = "-"
loglevel = "info"
```

```bash
# Command-line equivalent (prefer gunicorn.conf.py in production)
gunicorn -w 9 -k uvicorn_worker.UvicornWorker \
    --bind 0.0.0.0:8000 \
    --graceful-timeout 30 \
    --timeout 120 \
    app.main:app
```

`preload_app=True` loads the FastAPI application in the master Gunicorn process before
forking workers. Each worker inherits a copy-on-write snapshot. This saves ~50-100MB RAM
per worker (the app module is not loaded N times) but means any connection (DB pool, Redis)
opened at import time is shared across the fork boundary — which corrupts most connection
pools. Always open connections inside `lifespan`, not at module level.

### 6.2 FastAPI Lifespan for Safe Resource Management

```python
# app/main.py
from contextlib import asynccontextmanager
from fastapi import FastAPI
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker, create_async_engine

engine: AsyncEngine | None = None
session_factory: async_sessionmaker | None = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    # --- startup ---
    global engine, session_factory
    engine = create_async_engine(
        "postgresql+asyncpg://user:pass@db/mydb",
        pool_size=10,
        max_overflow=20,
        pool_pre_ping=True,
    )
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    yield
    # --- shutdown (runs when SIGTERM drains) ---
    await engine.dispose()  # closes all pool connections cleanly

app = FastAPI(lifespan=lifespan)
```

With `preload_app=True`, this lifespan runs once per worker _after_ forking (because
`asynccontextmanager` executes in the async event loop, which is per-worker). The engine and
pool are created safely in each worker's isolated address space.

### 6.3 uvloop for 2-3x Throughput

```bash
# "uvicorn[standard]" pulls in uvloop + httptools (faster HTTP parser)
pip install "uvicorn[standard]"

# --loop auto is the default and picks uvloop when it is installed.
# --loop uvloop makes the start fail when it is missing.
uvicorn app.main:app --loop uvloop
```

A script without Uvicorn uses `uvloop.run(main())` in place of `asyncio.run(main())`.

**Illustrative numbers** — a plaintext echo benchmark on a 4-core box. Treat the ratios as the
lesson and re-measure the absolutes on your own hardware. uvloop's own README claims only that
"uvloop makes asyncio 2-4x faster":
- asyncio default loop: ~28,000 req/s
- uvloop: ~65,000 req/s (~2.3x)
- uvloop + httptools parser: ~72,000 req/s

```mermaid
xychart-beta
    title "Plaintext Throughput, 4-core, illustrative (req/s)"
    x-axis ["asyncio default", "uvloop", "uvloop + httptools"]
    y-axis "Requests / sec" 0 --> 80000
    bar [28000, 65000, 72000]
```

uvloop delivers roughly 2.3x the throughput of the default asyncio loop on this illustrative benchmark; layering in the httptools HTTP parser adds another step, a ~2.6x improvement over baseline with zero application code changes. The shape of the result — a large win from swapping the loop, a smaller further win from the parser — is what transfers; the absolute req/s do not.

`uvloop` is a drop-in CPython `asyncio` replacement built on `libuv` (the C event loop
underneath Node.js). It outperforms the pure-Python `asyncio` loop on syscall-heavy I/O.
Install with `pip install uvicorn[standard]`; uvicorn auto-detects and uses it.

### 6.4 Kubernetes Deployment Manifest

```yaml
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: fastapi-app
spec:
  replicas: 3
  selector:
    matchLabels:
      app: fastapi-app
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1        # one extra pod during rollout
      maxUnavailable: 0  # never remove a pod before replacement is ready
  template:
    metadata:
      labels:
        app: fastapi-app
    spec:
      terminationGracePeriodSeconds: 40  # must exceed preStop sleep + drain timeout
      containers:
        - name: app
          image: myregistry/fastapi-app:v1.2.3
          command: ["uvicorn", "app.main:app",
                    "--host", "0.0.0.0",
                    "--port", "8000",
                    "--workers", "1",
                    "--timeout-graceful-shutdown", "30"]
          ports:
            - containerPort: 8000
          resources:
            requests:
              cpu: "250m"
              memory: "128Mi"
            limits:
              cpu: "1000m"
              memory: "512Mi"
          readinessProbe:
            httpGet:
              path: /ready
              port: 8000
            initialDelaySeconds: 5
            periodSeconds: 5
            failureThreshold: 3
          livenessProbe:
            httpGet:
              path: /healthz
              port: 8000
            initialDelaySeconds: 15
            periodSeconds: 10
            failureThreshold: 3
          startupProbe:          # prevents liveness from killing slow-starting pods
            httpGet:
              path: /healthz
              port: 8000
            failureThreshold: 30  # 30 * 10s = 5 minutes startup budget
            periodSeconds: 10
          lifecycle:
            preStop:
              sleep:
                seconds: 5       # kubelet pauses 5 s before SIGTERM; no sleep binary needed
          envFrom:
            - configMapRef:
                name: fastapi-config
            - secretRef:
                name: fastapi-secrets
```

```python
# app/routes/health.py
from fastapi import APIRouter, HTTPException
from sqlalchemy import text

from app import main  # import the MODULE, not the name: `from app.main import engine`
                      # binds the import-time None and never sees the lifespan assignment

router = APIRouter()

@router.get("/healthz")
async def liveness():
    """Kubernetes liveness probe: is the process alive and not deadlocked?"""
    return {"status": "ok"}

@router.get("/ready")
async def readiness():
    """Kubernetes readiness probe: is the app ready to serve traffic?
    Before lifespan startup completes and after SIGTERM, Uvicorn does not
    listen, so the probe fails there with a refused connection.
    """
    if main.engine is None:
        raise HTTPException(status_code=503, detail="DB pool not initialized")
    try:
        async with main.engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"DB unreachable: {exc}")
    return {"status": "ready"}
```

**`preStop.sleep` instead of `exec: sleep`** [Kubernetes 1.34 GA]. The manifest uses the native
sleep lifecycle action (`PodLifecycleSleepAction`: alpha in 1.29, beta and on by default from
1.30, GA and locked on in 1.34). The difference is where the pause runs. An `exec` hook runs a
command *inside the container*, so `command: ["sleep", "5"]` needs a `sleep` binary in the image.
`python:3.13-slim` has one; a distroless or `FROM scratch`-style runtime image does not, the hook
fails, Kubernetes records a `FailedPreStopHook` event and goes straight to SIGTERM, and the pod
drops the requests the pause was meant to protect. The `sleep` action is executed by the kubelet
itself, the same way it runs `httpGet` hooks, so it works on any image and costs no process
start inside the container. The pause still counts against `terminationGracePeriodSeconds`, so
the sizing in Pitfall 3 is unchanged. Since 1.34 `seconds: 0` is also accepted
(`PodLifecycleSleepActionAllowZero`), which lets a shared Helm chart template the hook and turn
the pause off per service without deleting the block.

### 6.5 Horizontal Pod Autoscaler

```yaml
# k8s/hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: fastapi-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: fastapi-app
  minReplicas: 3
  maxReplicas: 50
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60   # scale up when average CPU > 60% of the request
    - type: Pods
      pods:
        metric:
          name: http_requests_per_second   # custom metric via Prometheus adapter
        target:
          type: AverageValue
          averageValue: "200"              # scale up when avg RPS per pod > 200
  behavior:
    scaleUp:
      stabilizationWindowSeconds: 0       # react immediately on spike
      policies:
        - type: Pods
          value: 4
          periodSeconds: 60               # add up to 4 pods per minute
    scaleDown:
      stabilizationWindowSeconds: 300     # wait 5m before scaling down (prevents flapping)
```

### 6.6 Multi-Stage Dockerfile

```dockerfile
# --- Stage 1: dependency build ---
FROM python:3.13-slim AS builder

# Same path as in the runtime image: the scripts in .venv/bin start with the
# full path of the interpreter, so a venv does not work after a move
WORKDIR /app

# Install uv for fast dependency resolution
COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /usr/local/bin/uv

COPY pyproject.toml uv.lock ./
# Install deps into /app/.venv, no system package pollution
RUN uv sync --frozen --no-dev --no-install-project

# --- Stage 2: runtime image ---
FROM python:3.13-slim AS runtime

# Non-root user: prevents container escape privilege escalation
RUN useradd --uid 1001 --create-home appuser
WORKDIR /app
USER appuser

# Copy only the virtualenv and app source — no build tools in runtime image
COPY --from=builder /app/.venv /app/.venv
COPY --chown=appuser:appuser app/ ./app/

ENV PATH="/app/.venv/bin:$PATH"
# stdout/stderr unbuffered for container log capture
ENV PYTHONUNBUFFERED=1
# no .pyc files in container
ENV PYTHONDONTWRITEBYTECODE=1

EXPOSE 8000

# Single process: K8s Deployment replicas handle horizontal scale
CMD ["uvicorn", "app.main:app", \
     "--host", "0.0.0.0", \
     "--port", "8000", \
     "--workers", "1", \
     "--loop", "uvloop", \
     "--timeout-graceful-shutdown", "30"]
```

**Image size impact**: multi-stage build with a `python:3.13-slim` base and uv produces a
runtime image in the low hundreds of MB, against roughly 1 GB for a naive `python:3.13` image. Smaller images reduce pull time
during K8s pod scheduling (critical during burst scale-out).

### 6.7 Decoding the Worker-Count Formula and Its Memory Budget

`workers = 2 * multiprocessing.cpu_count() + 1` from §6.1 is the single most-cited number
in this module. It is worth taking apart, because it silently assumes memory is free.

**In plain terms.** "Run two workers per core so that whenever one is parked waiting on the
database the core still has something to do, and add one spare for scheduler jitter." It is
a CPU-utilisation heuristic — it has no opinion whatsoever about RAM, and that is where it
gets deployments killed.

| Symbol | What it is |
|--------|------------|
| `cpu_count()` | Cores the process can schedule on — on K8s this is the node's count, not the limit |
| `2 x` | Two workers per core, so one can run while the other waits on I/O |
| `+ 1` | Spare worker absorbing scheduling jitter and worker respawns |
| `RSS per worker` | Resident memory of one forked process; ~80 MB here, far more with an ML model |

**Walk one example.** A 4-core VM at the ~80MB per worker figure quoted in §5.1, checked
against two different container memory limits:

```
  workers = (2 x 4) + 1 = 9
  memory  = 9 x 80 MB   = 720 MB total RSS

  limit 1024Mi = 1073.7 MB  ->  720 MB fits,       353.7 MB headroom
  limit  512Mi =  536.9 MB  ->  720 MB OOMKilled,  over by 183.1 MB
                                max workers = floor(536.9 / 80) = 6

  On a 4-core box with a 512Mi limit the two constraints disagree:
  the CPU formula says 9 workers, the memory limit permits 6. Memory wins.
```

The failure mode is unpleasant because it is not gradual: the ninth worker does not run
slowly, the kernel OOM-killer terminates a process outright and Gunicorn respawns it into
the same wall. Always recompute `workers` from `limits.memory / RSS` and take the smaller
of the two answers — and note that `cpu_count()` inside a container reports the *node's*
cores, not the cgroup CPU limit, so on a 64-core node the formula happily asks for 129
workers.

### 6.8 Decoding the HPA Replica Formula

The HPA in §6.5 declares two targets — CPU at 60% and 200 RPS per pod. Kubernetes turns
those into a replica count with one arithmetic rule.

**Stated plainly.** "Scale the fleet by exactly the ratio your measurement overshoots the
target, round up, and when several metrics are declared take whichever demands the most
pods." Nothing about the rule is proportional-integral or predictive — it is a single
ratio recomputed every sync interval.

| Symbol | What it is |
|--------|------------|
| `currentReplicas` | Pods running right now |
| `currentMetricValue` | Measured average across pods: CPU as a percentage of the CPU `request`, or per-pod RPS |
| `desiredMetricValue` | The target you declared (`averageUtilization: 60`, `averageValue: "200"`) |
| `ceil(...)` | Round up — a fractional pod is impossible, so the HPA always over-provisions |
| max over metrics | With several metrics declared, the largest desired count wins |

**Walk one example.** The §14 case-study fleet: 800 req/s across 10 pods with a CPU request of
`700m`. Each request costs ~5 ms of inference and ~2 ms of DB time. The DB time is a wait, so only
the 5 ms count as CPU. Against both declared targets:

```
  desiredReplicas = ceil(currentReplicas x currentMetric / desiredMetric)

  Per-pod load     800 req/s / 10 pods       = 80 req/s per pod
  CPU per second   80 x 0.005 s              = 0.40 s = 0.40 cores
  Utilisation      0.40 / 0.70 requested     = 57%

  CPU metric   ceil(10 x 57 / 60)  = ceil( 9.50) = 10 pods   (no change)
  RPS metric   ceil(10 x 80 / 200) = ceil( 4.00) =  4 pods   (would scale down)
  HPA takes the max                              = 10 pods

  More traffic -- 100 req/s per pod, 100 x 0.005 = 0.50 cores = 71% of 0.70:
  CPU metric   ceil(10 x 71 / 60)  = ceil(11.83) = 12 pods   <- the §14 figure

  The first load again, with the request at 250m as in §6.4:
  Utilisation      0.40 / 0.25 requested     = 160%
  CPU metric   ceil(10 x 160 / 60) = ceil(26.67) = 27 pods
```

Three things fall out of this. First, the percentage is measured against the CPU `request`, not
against a core or the limit, so the request decides the fleet size as much as the target does.
Second, the RPS target of 200/pod is far looser than the CPU
target of 60% for this workload, so it never binds — a second metric only helps when it can
actually become the maximum. Third, the gap between 57% and 71% is a single step of traffic
growth, not a design margin: 800 req/s across 10 pods holds the fleet where it is, and 1,000
req/s across the same 10 pods is what actually trips the scale-out to 12.

### 6.9 Admission control: the only backstop the server itself gives you

Every layer above — HPA, load balancer, the queue in front — reacts on a delay measured in
seconds. The ASGI server is the one place that can reject work in microseconds, and by
default it rejects nothing.

```bash
# --limit-concurrency:  200 in flight -> the next one gets a 503 at once, NOT queued
# --limit-max-requests: recycle the process, caps slow leaks
# --backlog:            OS accept queue, independent of the above
uvicorn app.main:app \
    --limit-concurrency 200 \
    --limit-max-requests 20000 \
    --limit-max-requests-jitter 2000 \
    --backlog 2048
```

`--limit-concurrency` is checked when the request line is parsed: if in-flight connections or
tasks are at the limit, uvicorn substitutes a `service_unavailable` app and returns 503 right
there. That is the behaviour you want — an overloaded service that answers 503 in 1 ms sheds
load and tells the caller something true, while one that queues for 30 seconds converts an
overload into a timeout storm and hides the signal from every dashboard.

<!-- clip longer-queue-only-later-answers -->

`--backlog` (default 2048) is a different knob at a different layer: it is the OS accept
queue passed to `listen()`. Connections sitting in the backlog have not been accepted yet, so
`--limit-concurrency` cannot see them; a deep backlog is how latency accumulates invisibly.
Set the concurrency limit from what the process can actually serve — roughly
`target_p99_seconds x sustainable_rps` — and leave the backlog alone unless you have measured
accept-queue overflow.

Granian takes the other approach: its per-worker backpressure limiter halts the connection
accept loop when too many requests are outstanding, so excess connections wait in the kernel
backlog rather than being answered. Rejecting (uvicorn) surfaces overload to the client
immediately; halting the accept loop (Granian) pushes it back to the TCP layer and the load
balancer. Gunicorn's pre-fork model has neither and will queue until it OOMs.

Whatever the runtime, a scarce downstream resource needs its own limit inside the app — an
`anyio.CapacityLimiter` sized to real GPU slots or database connections, not to the ASGI
server's connection count. See
[`../websockets_sse_and_streaming/websockets_sse_and_streaming.md`](../websockets_sse_and_streaming/websockets_sse_and_streaming.md)
Section 6.6.

### 6.10 Free-threaded Python (3.14t): what actually runs

Python 3.14 promotes the free-threaded build from experimental to a supported configuration,
shipped as a separate interpreter (`python3.14t`) alongside the default GIL build. For an ASGI
deployment the honest summary is narrower than the headline:

| Workload | Effect of moving to `3.14t` |
|---|---|
| I/O-bound endpoints (the usual FastAPI service) | ~nothing. One event loop is still one thread; concurrency already came from `await`, not from threads |
| `def` handlers doing real CPU work in the anyio thread pool | this is where it pays — those 40 threads stop serializing on the GIL |
| Single-threaded throughput | slightly worse; the free-threaded build carries measurable per-operation overhead |

**The blocker that decides it for most services is greenlet, which SQLAlchemy's asyncio
extension requires.** greenlet enabled free-threaded support in 3.3.0 and expanded it in 3.4.0,
so async SQLAlchemy does *run* on `3.14t` — but the project describes that support as having
"only limited testing", and the known caveats are the kind you do not want under a production
data layer: forking at the wrong moment can hang a child process, `GreenletExit` may stop being
raised in some multi-threaded scenarios, memory may leak, and avoiding rare crashes can require
disabling the thread-local bytecode cache (`PYTHON_TLBC=0` or `-X tlbc=0`). So the honest
position is "runs, but not qualified for production yet", not "will not start". That single
dependency, not any property of FastAPI, is what keeps most of this ecosystem on the GIL build.

Two related facts worth carrying:

- **SQLAlchemy 2.1 (GA 2026-09-24) moved greenlet entirely into the `[asyncio]` extra**, so it is no longer
  installed by default and `AsyncSession` needs `pip install "sqlalchemy[asyncio]"`. The stated
  reason is packaging, not free-threading — 1.4 and 2.0 carried "a complex expression to
  determine if the `greenlet` dependency... could be installed from pypi using a pre-built
  wheel", which broke tools like poetry. Pin the extra in every install line; it is also valid on
  2.0, so the same pin works on both lines.
- **A C extension not built for free-threading re-enables the GIL at import.** CPython's own
  guidance is blunt: extension modules "need to explicitly indicate that they support running
  with the GIL disabled; otherwise importing the extension will raise a warning and enable the
  GIL at runtime" — a module without `Py_mod_gil = Py_MOD_GIL_NOT_USED` turns it back on. You
  then get the slower interpreter and none of the parallelism, and only a warning says so. Verify
  against your real dependency set, never a bare interpreter:
  `python3.14t -c "import sys, yourapp; print(sys._is_gil_enabled())"`, and run the import under
  `-W error` in CI so the warning fails the build and names the offending module.

Granian supports free-threaded builds from 2.0 but its own documentation calls that support
experimental and discourages it in production. Treat `3.14t` as a measured experiment for a
CPU-bound service with a verified-clean dependency tree, not as a deployment default. The
interpreter-level detail lives in
[`../../python/the_gil_and_free_threading/the_gil_and_free_threading.md`](../../python/the_gil_and_free_threading/the_gil_and_free_threading.md).

### 6.11 Serving under a path prefix behind an ingress

When the ingress routes `https://api.example.com/api/v1/*` to the pod and strips the prefix, the
app sees `/items/1` but must generate `/api/v1/...` in OpenAPI, redirects and `url_for`. Set the
prefix on the server with `--root-path`:

```bash
fastapi run app/main.py --root-path /api/v1
# or, with Uvicorn directly:
uvicorn app.main:app --root-path /api/v1 --proxy-headers --forwarded-allow-ips 10.0.0.0/8
```

`--proxy-headers` makes Uvicorn take the client address and scheme from `X-Forwarded-For` and
`X-Forwarded-Proto`, but only from peers listed in `--forwarded-allow-ips` (default
`127.0.0.1` and, since 0.53.0, `::1`). List the ingress pod CIDR there, never `*` on a pod that
is reachable without the proxy, or any client can spoof its IP and scheme.

### 6.12 Python 3.15 for service runtimes

Python 3.15.0 (2026-10-09) adds three things a deployment notices:

- **Explicit lazy imports (PEP 810).** `lazy import heavy_module` defers loading until the
  name is first used. Cold start drops for CLIs, serverless handlers and worker processes that
  import a large tree but use a small part per run. Pydantic 2.14 supports lazy imports. A web
  server that serves every route soon after boot gains little, because the first requests load
  everything anyway.
- **Frame pointers on by default (PEP 831).** CPython is built with `-fno-omit-frame-pointer`,
  so `perf`, eBPF profilers and `py-spy --native` get complete native stacks. One extension
  built without frame pointers still breaks the chain for its frames.
- **Tachyon sampling profiler (PEP 799).** `python -m profiling.sampling attach <PID>` samples
  a running process with no restart and no code change, with `--mode cpu|wall|gil`,
  `--async-aware` task stacks, and `--flamegraph` output. It covers what `py-spy` is usually
  installed for, from the standard library.

Python 3.10 reached end of life on 2026-10-01, and Starlette 1.8, SQLAlchemy 2.1, and
pydantic-settings 2.16 already require 3.11, so 3.11 is the practical floor for a FastAPI stack.

---

## 7. Real-World Examples

**FastAPI's own deployment docs** make the one-process-per-container rule explicit: "you would
want to have a **single Uvicorn process** per container" when an external orchestrator (Kubernetes,
Docker Swarm, Nomad, Cloud Run) is already handling replication, restarts and load balancing. The
multi-worker Gunicorn image the project used to publish (`tiangolo/uvicorn-gunicorn-fastapi`) is
now explicitly **deprecated** for exactly this reason — the anti-pattern in Pitfall 1 is one the
ecosystem walked into and then walked back out of.

**uvicorn-worker**: Uvicorn moved its Gunicorn worker classes out of `uvicorn.workers` and into
the standalone `uvicorn-worker` package; importing the old path now emits a `DeprecationWarning`.
This is the ecosystem drawing the same line — the ASGI server and the pre-fork supervisor are
separate concerns, packaged separately.

**Kubernetes issue #67592** ("Pod is removed from endpoints list for service even `preStop` defined
and not finished") is the upstream record of the race Pitfall 3 fixes: endpoint-controller removal
and the kubelet's `preStop`-then-SIGTERM sequence start in *parallel*, so a pod can still be an
active load-balancer target after it has begun shutting down. A `preStop` sleep is the standard
mitigation — it buys the endpoint propagation time to finish before the process stops serving.

**Google Cloud Run and AWS App Runner** both instantiate the single-process model directly: the
platform runs one container instance per unit of concurrency accounting and scales instances, not
in-container workers — the same trade Principle 4 describes, enforced by the platform rather than
by convention.

---

## 8. Tradeoffs

### 8.1 Gunicorn vs Single Uvicorn

| Dimension | Gunicorn + UvicornWorker | Single Uvicorn |
|-----------|--------------------------|----------------|
| Crash recovery | Automatic (master respawns workers) | Depends on supervisor (systemd/K8s) |
| Memory use | N * (base app memory) | 1 * (base app memory) |
| K8s HPA visibility | Opaque (N workers behind 1 IP) | Transparent (1 pod = 1 unit) |
| `preload_app` savings | ~50MB per worker saved | Not applicable |
| Startup complexity | gunicorn.conf.py needed | One `uvicorn` command |
| Graceful reload | `kill -HUP $MASTER_PID` | Pod rolling update; on a VM, `kill -HUP` on `uvicorn --workers N` (0.51.0+) |

### 8.2 Rolling Update vs Blue-Green vs Canary

| Strategy | Downtime | Rollback Speed | Infrastructure Cost | Risk |
|----------|----------|----------------|---------------------|------|
| Rolling | Zero (if maxUnavailable=0) | Slow (roll forward) | 1x + surge | Schema backward compat required |
| Blue-Green | Zero | Instant (LB switch) | 2x | Full traffic cut-over |
| Canary | Zero | Fast (shift weight to 0%) | 1.1x | Requires traffic splitting infra |

### 8.3 uvloop vs asyncio default

| Dimension | asyncio default | uvloop |
|-----------|----------------|--------|
| Throughput (plaintext, illustrative) | ~28k req/s | ~65k req/s |
| Latency (p50, illustrative) | ~1.2ms | ~0.5ms |
| Platform support | All CPython platforms | Linux/macOS (no Windows) |
| Installation | Built-in | `pip install uvloop` |
| Compatibility | Any asyncio code | Drop-in; rare edge cases with subprocess |

---

## 9. When to Use / When NOT to Use

### Use Gunicorn + UvicornWorker when:
- Deploying to bare VMs or Docker Compose without Kubernetes
- You need process-level crash recovery without external supervision
- Running 4+ CPU cores and want to exploit all of them within one host
- `preload_app=True` memory savings matter (large model loaded at startup)

### Use single Uvicorn per pod (K8s) when:
- Running in Kubernetes — always
- You want HPA to accurately measure per-unit CPU/memory
- You want liveness/readiness probes to reflect the process that handles requests
- You want K8s event logs to show individual worker crashes, not silent restarts

### Use rolling update when:
- Your database schema is backward compatible with the previous version
- You can tolerate brief mixed-version traffic during the rollout window
- Infrastructure cost is a constraint (rolling uses ~1x + surge)

### Do NOT use:
- `--reload` flag in production (inotify watch has non-trivial overhead; triggers full reload on any file change including temp files)
- `--workers > 1` inside a K8s container (defeats HPA visibility — see Pitfalls)
- `preload_app=True` with connection pools opened at module level (use `lifespan` instead)
- Blue-green when you cannot afford 2x infrastructure or your DB migration is destructive

---

## 10. Common Pitfalls

### Pitfall 1: Gunicorn inside Kubernetes (double supervision anti-pattern)

```python
# BROKEN: running Gunicorn inside K8s pod
# Dockerfile CMD:
#   CMD ["gunicorn", "-w", "4", "-k", "uvicorn_worker.UvicornWorker", "app.main:app"]
# K8s Deployment replicas: 3
#
# Result: 3 pods * 4 workers = 12 processes
# K8s HPA sees 3 pods, each at ~25% CPU: one worker at its limit, three idle
# HPA does NOT scale, because the average of 4 workers hides the busy one
# One pod dies => all 4 workers die => every request in flight on the 4 event loops is dropped
# Probe hits pod IP => hits any one of the 4 workers => readiness is inaccurate

# FIX: single Uvicorn process per pod, let K8s HPA handle horizontal scaling
# Dockerfile CMD:
#   CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
# K8s Deployment replicas: 12  (HPA scales based on real per-pod CPU/RPS)
#
# Now: K8s HPA sees 12 pods at 25% CPU each => scales accurately
# One pod dies => only the requests in flight on its one event loop are dropped
# Probe hits pod IP => hits the single Uvicorn process => readiness is accurate
# Gunicorn is still appropriate on bare VMs or outside K8s
```

### Pitfall 2: Opening DB connections at module level with `preload_app=True`

```python
# BROKEN: DB connection opened at module import time
# When preload_app=True, this runs in the master Gunicorn process.
# After fork(), all workers share the same file descriptor for the connection.
# Multiple workers writing to the same socket causes corrupted responses.

from sqlalchemy import create_engine, text

engine = create_engine("postgresql+psycopg://user:pass@db/mydb")  # opens nothing yet

with engine.connect() as conn:                                    # <-- BROKEN: opens a socket
    FLAGS = dict(conn.execute(text("SELECT name, enabled FROM flags")).all())
# The connection goes back into the pool, and fork() copies the pool with it.

app = FastAPI()

@app.get("/users/{id}")
def get_user(id: int):
    with engine.connect() as conn:  # every worker takes the same socket from its copy
        ...
```

```python
# FIX: open connections inside lifespan, after fork
from contextlib import asynccontextmanager
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine, AsyncEngine

_engine: AsyncEngine | None = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    global _engine
    # This runs AFTER fork in each worker's event loop: safe
    _engine = create_async_engine(
        "postgresql+asyncpg://user:pass@db/mydb",
        pool_size=10,
    )
    async with _engine.connect() as conn:
        rows = await conn.execute(text("SELECT name, enabled FROM flags"))
        app.state.flags = dict(rows.all())
    yield
    if _engine:
        await _engine.dispose()

app = FastAPI(lifespan=lifespan)
```

### Pitfall 3: Missing `preStop` hook causes dropped requests during rolling update

Without a `preStop` hook, Kubernetes removes the pod from the Service endpoints and sends
SIGTERM simultaneously. Cloud load balancers (ALB, GKE LB) take 3-10 seconds to propagate
the endpoint removal. During this window, the LB continues routing traffic to a pod that has
already started shutting down — resulting in connection refused errors for clients.

<!-- clip keep-serving-until-the-news-arrives -->

```yaml
# BROKEN: no preStop hook
# lifecycle: {}   <-- missing

# FIX: sleep before SIGTERM to let LB drain
lifecycle:
  preStop:
    sleep:
      seconds: 5   # 5s > typical LB propagation delay of 3-4s; run by the kubelet
# terminationGracePeriodSeconds must be > preStop sleep + graceful drain time
# If preStop=5s and drain=30s, set terminationGracePeriodSeconds=40
terminationGracePeriodSeconds: 40
```

**The idea behind it.** "The grace period is a budget that must cover every phase of
shutdown end to end, because the moment it expires Kubernetes sends SIGKILL regardless of
what is still in flight." It is a sum, not a timeout to tune by feel.

| Symbol | What it is |
|--------|------------|
| `preStop` | Sleep that lets the load balancer notice the endpoint removal before SIGTERM |
| `timeout-graceful-shutdown` | Uvicorn's window for finishing in-flight requests after SIGTERM. Unset means unbounded |
| safety margin | Slack for `lifespan` shutdown — pool dispose, span flush, queue drain |
| `terminationGracePeriodSeconds` | Total budget; SIGKILL fires the instant it elapses |

**Walk one example.** The settings used throughout this module, added up:

```
  preStop sleep                   :   5 s   (LB propagation is 3-4 s)
  graceful HTTP drain             :  30 s   (--timeout-graceful-shutdown, set explicitly)
  lifespan cleanup + margin       :   5 s
                                    ------
  terminationGracePeriodSeconds   :  40 s

  Set it to 30 (the Kubernetes default) instead:
    5 s preStop leaves 25 s of the 30 s budget for a 30 s drain
    -> SIGKILL lands 5 s early, mid-drain, every single rollout
    -> the requests still in flight at that instant become client-side 502s
```

Note the default is the trap: Kubernetes ships a 30 s grace period, so the moment you choose a
30 s drain any non-zero `preStop` makes the two incompatible by construction. Leaving
`--timeout-graceful-shutdown` unset is worse, not safer — the drain then has no bound of its own
and SIGKILL at the grace period becomes the only thing that ever stops it. The case study in
§14 uses 45 s for the same reason, buying extra slack for slower ML-model teardown.

<!-- clip grace-budget-runs-out -->

### Pitfall 4: Liveness probe too aggressive — restarts healthy pods under load

<!-- clip busy-pods-killed-one-after-another -->

```yaml
# BROKEN: liveness probe times out under high load, killing healthy pods
livenessProbe:
  httpGet:
    path: /healthz
    port: 8000
  initialDelaySeconds: 5
  periodSeconds: 5
  timeoutSeconds: 1     # 1s timeout during a CPU spike = false positive kill
  failureThreshold: 1   # one failure => restart => cascading pod restarts

# FIX: lenient liveness, strict readiness
livenessProbe:
  httpGet:
    path: /healthz
    port: 8000
  initialDelaySeconds: 15
  periodSeconds: 10
  timeoutSeconds: 5      # 5s timeout tolerates momentary load spikes
  failureThreshold: 3    # 3 consecutive failures = 30s of unresponsiveness before restart

readinessProbe:
  httpGet:
    path: /ready
    port: 8000
  initialDelaySeconds: 5
  periodSeconds: 5
  timeoutSeconds: 3
  failureThreshold: 2    # faster to remove from LB pool if DB is unreachable
```

### Pitfall 5: Shipping the free-threaded interpreter without checking the GIL actually stayed off

```dockerfile
# BROKEN: "we moved to 3.14t for the throughput"
# The official python images have no free-threaded tag, so uv installs it.
FROM debian:trixie-slim
COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /usr/local/bin/uv
WORKDIR /srv
RUN uv venv --python 3.14t && uv pip install fastapi uvicorn "sqlalchemy[asyncio]" asyncpg
COPY app/ ./app/
CMD [".venv/bin/python", "-m", "uvicorn", "app.main:app"]

# Two failures, neither of which raises:
# 1. SQLAlchemy's async engine needs greenlet, whose free-threaded support is
#    explicitly "limited testing" -- it imports and runs, then leaks memory,
#    hangs a forked child, or drops a GreenletExit, hours or days in.
# 2. Any dependency whose C extension is not free-threading-ready re-enables
#    the GIL at import time. The service runs on the SLOWER interpreter with
#    none of the parallelism, and every dashboard looks normal.
```

```dockerfile
# FIX: prove it, per build, with the real dependency set imported.
# This line goes after the COPY of the app.
RUN .venv/bin/python -c "import app.main, sys; \
assert not sys._is_gil_enabled(), 'GIL re-enabled by an extension'"
# ...and if the app uses async SQLAlchemy, stay on the default build for now.
# greenlet runs on 3.14t but calls its own support "limited testing";
# revisit when that hardens, and set PYTHON_TLBC=0 if you evaluate it early.
```

A bare `python3.14t -c "import sys; print(sys._is_gil_enabled())"` returns `False` and proves
nothing — the GIL comes back when *your* dependencies are imported. Assert it in the image
build, so a transitive upgrade that re-enables the GIL fails CI instead of quietly costing
you the thing you migrated for.

---

## 11. Technologies & Tools

| Tool | Role | Key Config | Production Notes |
|------|------|------------|-----------------|
| Uvicorn | ASGI server and multiprocess supervisor | `--workers 1` in K8s, `--workers N` on a bare VM, `--loop uvloop`, `--limit-concurrency N`, `--timeout-graceful-shutdown 30`, `--root-path` | `uvicorn[standard]` adds uvloop and httptools; its own `--workers` replaces Gunicorn unless you need hooks, `preload_app`, or `max_requests`; `SIGHUP` rolling restart (0.51.0+); experimental HTTP/2 via `--http zttp --http2` (0.53.0+) |
| Gunicorn | Process supervisor | `workers=2*cpu+1`, `worker_class="uvicorn_worker.UvicornWorker"` | Use on bare VMs; skip in K8s |
| uvloop | High-perf event loop | `pip install uvloop`; auto-detected by uvicorn[standard] | Linux/macOS only, no Windows wheels; 2-4x per its README |
| Docker | Container packaging | Multi-stage, non-root, `PYTHONUNBUFFERED=1` | `python:3.13-slim` base; slim + multi-stage keeps it small |
| Kubernetes Deployment | Replica management | `maxSurge=1, maxUnavailable=0` | Rolling update strategy |
| Kubernetes HPA | Autoscaling | CPU 60% target or custom RPS metric | Requires `metrics-server` or Prometheus adapter |
| Argo Rollouts | Advanced deployments | Canary weight, analysis templates | Requires Argo CD integration |
| Granian | Rust (Hyper + Tokio) ASGI/WSGI/RSGI server | `--workers`, `--backpressure`, HTTP/2 built in | One binary instead of server + worker + supervisor; free-threading support is experimental per its own docs |
| Hypercorn | Alternative ASGI server | HTTP/2 + HTTP/3 support | Less mature than Uvicorn; use when the app itself must speak HTTP/3. HTTP/2 server push is not a reason: Chrome removed it in 2022; send 103 Early Hints instead (Starlette 1.8, uvicorn 0.54) |
| uv | Fast dependency management | `uv sync --frozen` in Dockerfile | Astral's README claims 10-100x faster than `pip` |

---

## 12. Interview Questions with Answers

**Q1: Why should you NOT run Gunicorn inside a Kubernetes pod?**
**Short:** Kubernetes can't see individual Gunicorn workers, so HPA and probes operate on inaccurate pod-level signals.

Kubernetes cannot see individual Gunicorn worker processes — it only sees the pod IP. This means HPA scales based on the total pod CPU (which is the sum of all worker CPUs), not per-worker load, making scaling decisions inaccurate. Additionally, readiness and liveness probes hit whichever worker happens to respond, not a reliable single process. In K8s, use one Uvicorn process per pod and let the Deployment replica count plus HPA replace Gunicorn's role.

**Q2: What is the worker count formula for an I/O-bound FastAPI service, and why?**
**Short:** Use 2 times CPU count plus 1 workers for I/O-bound FastAPI services to keep CPUs busy while others wait.

`2 * CPU_count + 1`. The constant 2 accounts for the fact that I/O-bound workers spend most of their time waiting on network/DB — two workers per CPU core keep the CPU busy while others wait. The +1 covers scheduling jitter. For a 4-core machine: 9 workers. For CPU-bound work (image encoding, crypto): use `CPU_count` because adding more workers than cores causes context-switch overhead with no throughput gain.

**Q3: What does `preload_app=True` do in Gunicorn, and what is its risk?**
**Short:** preload_app shares copy-on-write memory across workers but risks sharing file descriptors opened before fork.

`preload_app=True` loads the FastAPI application module in the Gunicorn master process before forking workers. Each worker inherits a copy-on-write snapshot, saving ~50-100MB per worker. The risk: any file descriptor (DB connection, socket, file handle) opened at module level before the fork is shared across all workers after the fork. Multiple workers writing to the same socket corrupts data. Mitigation: always open DB connections, Redis clients, and similar resources inside `lifespan`, which runs after forking in each worker's own event loop.

**Q4: Describe the graceful shutdown sequence when Kubernetes sends SIGTERM to a Uvicorn pod.**
**Short:** Graceful shutdown drains via preStop, stops new connections, finishes in-flight requests, then exits.

(1) `preStop` hook runs (e.g., `sleep 5`) to let the load balancer drain connections. (2) Kubernetes sends SIGTERM to the pod. (3) Uvicorn stops accepting new connections. (4) In-flight requests continue to process up to Uvicorn's `--timeout-graceful-shutdown`, which is unbounded unless you set it — 30s is the usual choice. (5) FastAPI `lifespan` shutdown block executes: closes DB pool, flushes metrics, cleans up resources. (6) Process exits 0. The `terminationGracePeriodSeconds` on the pod must be greater than `preStop` duration + the drain timeout or Kubernetes sends SIGKILL prematurely.

**Q5: A `preStop` hook of `exec: command: ["sleep", "5"]` drops requests on every rollout after the team moves to a distroless image. Why, and what replaces it?**
**Short:** An exec hook runs inside the container and distroless has no sleep binary, so the hook fails; the kubelet-run preStop.sleep action works on any image.

An `exec` lifecycle hook runs its command inside the container, so `sleep 5` needs `/bin/sleep`
in the image. A distroless or scratch-based runtime image has no shell utilities, the hook exits
with an error, the kubelet logs a `FailedPreStopHook` event and sends SIGTERM immediately, and the
pod starts shutting down while the load balancer is still routing to it, which is the 3-10 second
window the pause existed to cover. The replacement is the native action
`lifecycle: preStop: sleep: seconds: 5`, which the kubelet executes itself (feature
`PodLifecycleSleepAction`, beta and default-on from Kubernetes 1.30, GA in 1.34). It needs nothing
in the image and still counts against `terminationGracePeriodSeconds`, so the budget stays
`preStop + drain + margin`.

**Q6: What is the difference between `readinessProbe`, `livenessProbe`, and `startupProbe`?**
**Short:** livenessProbe restarts dead processes, readinessProbe gates traffic, and startupProbe delays both during boot.

`livenessProbe` asks "is this process alive and not deadlocked?" — failure triggers a pod restart. `readinessProbe` asks "is this app ready to serve traffic?" — failure removes the pod from the Service endpoint list without restarting it. `startupProbe` grants the application an extended startup budget before liveness begins checking; it prevents liveness from killing a slow-starting pod (e.g., one that loads a large ML model at startup). Once `startupProbe` succeeds, it stops running and liveness takes over.

**Q7: How does `maxSurge=1, maxUnavailable=0` achieve zero-downtime rolling updates?**
**Short:** maxUnavailable=0 with maxSurge=1 replaces pods one at a time only after the new pod is ready.

`maxUnavailable=0` means Kubernetes will never terminate an old pod until its replacement is fully ready (passes readinessProbe). `maxSurge=1` allows one extra pod to exist during the rollout (temporarily running `replicas + 1` pods). The sequence: start new pod → wait for readiness → terminate one old pod → repeat. This ensures at least `replicas` pods are serving traffic at all times. The trade-off is a slightly slower rollout and one extra pod's worth of resources during the transition.

**Q8: What throughput improvement does uvloop provide, and how do you enable it?**
**Short:** uvloop roughly doubles or quadruples asyncio throughput on I/O-heavy workloads versus the default loop.

`uvloop` replaces the asyncio loop with a libuv-backed one; its README claims "uvloop makes asyncio 2-4x faster" on I/O-heavy workloads. In the illustrative §6.3 benchmark: ~28k req/s with the default asyncio event loop vs ~65k req/s with uvloop on a 4-core machine. Enable it with `pip install uvicorn[standard]`, which includes uvloop and httptools; Uvicorn auto-selects uvloop when available. For bare Python scripts: `uvloop.run(main())`. Limitation: uvloop does not support Windows.

**Q9: What is the purpose of a multi-stage Dockerfile for a Python service?**
**Short:** A multi-stage Dockerfile strips build tools from the runtime image, shrinking size and attack surface.

A multi-stage Dockerfile separates build-time dependencies (compilers, pip, uv, dev tools) from the runtime image. Stage 1 installs all dependencies and compiles any C extensions. Stage 2 starts from a fresh slim base image and copies only the virtual environment and application source. Result: runtime image contains no build tools, reducing attack surface and image size (typically 180MB vs 900MB). Smaller images reduce K8s pod scheduling time during scale-out events.

**Q10: Why should the container run as a non-root user?**
**Short:** Running as non-root limits an attacker's blast radius if code execution is achieved inside the container.

If an attacker achieves code execution inside the container, a root container maps to UID 0 on the host kernel, enabling potential container escape via kernel vulnerabilities. A non-root user (UID 1001) limits the blast radius: the attacker has no write access to system directories, cannot bind ports below 1024 (bind to 8000+), and cannot escalate privileges. Kubernetes `securityContext.runAsNonRoot: true` enforces this at the cluster level as a defense-in-depth measure.

**Q11: When should you choose blue-green deployment over a rolling update?**
**Short:** Choose blue-green when old and new versions cannot both take traffic, or when instant rollback is required.

Choose blue-green when the two versions cannot both take traffic, or when you need rollback to be a single instant switch. Three concrete triggers: (1) the two versions cannot both take traffic at the same time (a changed session format or API contract); a destructive DB migration still needs expand-contract, because both sides share one database; (2) you need instant rollback capability (LB switch is sub-second vs minutes for rolling); (3) your integration tests must run against a fully deployed environment before any user traffic is cut over. The cost is 2x infrastructure during the transition window. Rolling updates are preferable when both versions can take traffic together and infrastructure cost matters.

**Q12: How does HPA scale based on a custom RPS metric instead of CPU?**
**Short:** The Prometheus adapter exposes a custom metric like RPS that HPA can scale on instead of CPU.

Install the Prometheus adapter (`k8s-prometheus-adapter`), which queries Prometheus for a metric like `http_requests_per_second` scraped from your pods' `/metrics` endpoint. Configure the adapter to expose this as an `apiserver` custom metrics API. The HPA manifest references it under `metrics[].type: Pods` with `averageValue: "200"` — meaning scale up when average RPS per pod exceeds 200. This is more accurate than CPU for I/O-bound services where a DB slow query can spike RPS without increasing CPU.

**Q13: What is the `--workers 1` flag for in a K8s Uvicorn command, and what happens if you omit it?**
**Short:** --workers 1 keeps one process per pod so HPA and probes see accurate per-pod signals.

`--workers 1` instructs Uvicorn to run exactly one worker process per pod. If omitted, Uvicorn defaults to 1 worker, so the effect is the same — but the flag is explicit documentation of intent. If you pass `--workers 4`, Uvicorn forks 4 processes, recreating the double-supervision anti-pattern: K8s sees one pod IP but 4 processes serve traffic, HPA cannot measure individual worker load, and probes become unreliable. In K8s, keep `--workers 1` and control parallelism through replica count.

**Q14: How do ConfigMaps and Secrets differ in Kubernetes, and how do you inject them into FastAPI?**
**Short:** ConfigMaps hold non-sensitive config while Secrets hold sensitive data, both injected as environment variables.

`ConfigMap` stores non-sensitive key-value pairs (feature flags, log levels, service URLs). `Secret` stores sensitive data (DB passwords, API keys) encoded as base64 and optionally encrypted at rest with KMS. Both are injected into pods via `envFrom` (all keys as env vars) or `env[].valueFrom` (individual keys). In FastAPI, `pydantic-settings` reads env vars with `BaseSettings`, providing type validation and `.env` file fallback for local development. The app code never references ConfigMap or Secret names — it reads from environment variables, keeping it portable. See `../configuration_and_settings_management/configuration_and_settings_management.md` for the full `BaseSettings` pattern.

**Q15: Why does a `livenessProbe` with `timeoutSeconds: 1` and `failureThreshold: 1` risk killing healthy pods under load?**
**Short:** A 1-second liveness timeout with failureThreshold 1 kills healthy pods during ordinary transient load spikes.

A 1-second timeout paired with a single-failure threshold treats any transient delay — a CPU spike, a GC pause, a burst of concurrent requests — identically to a genuinely deadlocked process. Any health-check response that misses that single 1-second window triggers an immediate pod restart, even though the application was about to recover on its own. Under real production load — the exact moment you most need pods to stay up — this aggressive configuration causes cascading restarts: a busy pod gets killed, its traffic shifts to the remaining pods, they get busier, and they start failing their own liveness checks too. The fix is a more lenient liveness probe (`timeoutSeconds: 5`, `failureThreshold: 3`, meaning 30 seconds of sustained unresponsiveness before a restart) paired with a stricter, faster-to-react `readinessProbe` that pulls an overloaded pod out of the load balancer without killing it outright. Reserve tight thresholds for readiness, where the failure mode is "stop sending traffic," not liveness, where the failure mode is "destroy the process."

**Q16: In the ML inference case study, why does calling `_model.predict(arr)` directly inside an `async def` route handler stall the event loop, and what fixes it?**
**Short:** A synchronous predict() call blocks the event loop; asyncio.to_thread offloads it to a worker thread.

`predict()` is synchronous and CPU-bound, so it runs on the very thread that hosts the asyncio event loop and blocks every other coroutine for its full duration. Each call freezes that thread for roughly 5ms — no other requests served, no health-probe handlers, no telemetry flush — and at 100 concurrent requests those blocks stack up to roughly 500ms of total event-loop stall. The fix is `await asyncio.to_thread(_model.predict, arr)`, which hands the blocking call to asyncio's default thread pool executor and immediately frees the event loop to keep processing other coroutines while `predict()` runs in the background thread. This is the same class of bug as any synchronous DB driver call or `time.sleep()` inside an `async def` route — one blocking call silently negates the concurrency benefit of the entire async model. Profile with `py-spy` to catch this pattern before it reaches production, since it produces no error, only mysteriously rising p99 latency under load.

**Q17: How do you correctly size `terminationGracePeriodSeconds`, and what happens if it is set too low?**
**Short:** Size terminationGracePeriodSeconds as preStop delay plus drain timeout, or Kubernetes SIGKILLs mid-request.

Size it as `preStop` sleep + graceful HTTP drain timeout + a small safety margin, never by feel. For example, a 5-second `preStop` sleep plus a 30-second drain needs at least 40 seconds. If the value is set too low, Kubernetes sends SIGKILL the instant the grace period expires regardless of whether requests are still in flight, hard-killing the process mid-request and dropping any connection that had not yet completed — the exact outcome graceful shutdown was meant to prevent. Kubernetes' shutdown sequence is fixed: SIGTERM first, then a wait of exactly `terminationGracePeriodSeconds`, then SIGKILL if the process has not exited on its own. Always compute this value explicitly from your own `preStop` and drain settings rather than trusting Kubernetes' 30-second default, which may not match your application's actual drain time.

**Q18: Do you still need Gunicorn to run FastAPI on multiple cores on a bare VM?**
**Short:** No — Uvicorn ships its own multiprocess supervisor, so `--workers N` covers it unless you need Gunicorn's hooks, preload_app, or max_requests recycling.

No. Uvicorn has a built-in supervisor: `uvicorn app.main:app --workers 4` binds the socket in
the parent, forks four children, and restarts one that dies. If the only reason Gunicorn was
in the stack was "we need more than one process", it can be deleted along with the
`uvicorn-worker` package. Keep Gunicorn when you actually use what it adds — the full server
hook system, `preload_app`, per-worker `max_requests` recycling, or an existing
`gunicorn.conf.py` your operations tooling depends on. Zero-downtime reloads are not on that
list: since 0.51.0, `kill -HUP` on Uvicorn's parent starts each replacement worker, waits for it
to be ready, then drains the old one. Inside Kubernetes the question is moot:
run a single process per pod and let replicas be the unit of scale, because a multi-worker
process hides per-worker load from the HPA and makes readiness probes lie.

**Q19: How does a request get distributed across worker processes, and why is per-worker load uneven?**
**Short:** The kernel distributes, not the server — either children accept on one shared socket or SO_REUSEPORT hashes the connection 4-tuple to a worker.

No Python server balances requests itself. In the pre-fork model the parent binds one listening
socket and every child calls `accept()` on it, so the kernel wakes one child per incoming
connection. With `SO_REUSEPORT` each worker binds its own socket on the same port and the
kernel hashes the connection's 4-tuple to pick a worker, so the processes need no common parent.
Either way the unit of distribution is the
**connection**, not the request — so a client holding one keep-alive connection that carries
10,000 requests sends all 10,000 to a single worker. That is the usual explanation for a
worker at 90% CPU beside three at 20%, and it is why per-worker metrics matter more than the
process average.

**Q20: What does `--limit-concurrency` do, and how is it different from `--backlog`?**
**Short:** limit-concurrency returns an immediate 503 above N in-flight requests; backlog is the OS accept queue and holds connections the server has not seen yet.

`--limit-concurrency N` is an application-level admission control: when in-flight connections
or tasks reach N, uvicorn answers the next request with an immediate 503 rather than queueing
it. `--backlog` (default 2048) is the OS-level accept queue passed to `listen()` — those
connections have not been accepted yet, so the concurrency limit cannot see them, and a deep
backlog is where latency hides. Size the concurrency limit from what the process can actually
serve, roughly `target_p99_seconds x sustainable_rps`, and leave the backlog alone unless you
have measured accept-queue overflow. This matters because it is the only backstop that reacts
in microseconds: an HPA takes tens of seconds, and until it acts a service with no limit
converts an overload into a timeout storm.

**Q21: Should you deploy FastAPI on free-threaded Python 3.14t?**
**Short:** Almost certainly not yet — greenlet calls its own free-threaded support "limited testing", so async SQLAlchemy runs there but is not production-qualified.

Rarely, and only after measuring. The decisive blocker is dependency-level, not framework-level:
SQLAlchemy's asyncio extension requires greenlet, and while greenlet enabled free-threaded
support in 3.3.0 and expanded it in 3.4.0, the project itself describes that support as having
"only limited testing" — with known caveats around forking hanging a child process, `GreenletExit`
no longer being raised in some multi-threaded scenarios, possible memory leaks, and rare crashes
that need `PYTHON_TLBC=0`. So async SQLAlchemy on `3.14t` starts and serves traffic; it is simply
not something to put a production data layer on yet, and the distinction matters because the
failure is a slow leak rather than a loud import error. Even without that, the upside is narrow: a typical FastAPI service is
I/O-bound and already gets its concurrency from `await` on a single event-loop thread, so
removing the GIL changes nothing; the gain is real only for `def` handlers doing CPU work in
the anyio thread pool, and single-threaded throughput is slightly worse. The trap on top is
silent: a C extension not built for free-threading re-enables the GIL at import with no error,
so you get the slower interpreter and none of the parallelism. If you evaluate it, assert
`sys._is_gil_enabled()` is `False` in the image build *after importing your real application*,
not on a bare interpreter.

---

## 13. Best Practices

**Worker sizing**
- Start with `2 * CPU + 1` for I/O-bound FastAPI services; benchmark under realistic load
- Set the CPU `request` so that one worker's steady state sits just below the HPA target, because utilization is measured against the request; set the memory `request` to its steady-state memory
- Target 60% average CPU utilization at HPA threshold — leaving 40% headroom for traffic spikes before new pods are ready (~60-90s for K8s to schedule, pull image, and pass readiness)

**Graceful lifecycle**
- Always use `lifespan` for resource init/cleanup; never open connections at module level
- Set `terminationGracePeriodSeconds` = `preStop` sleep + drain timeout + 5s safety margin, and set
  `--timeout-graceful-shutdown` explicitly so the drain has a bound of its own
- `preStop: sleep: seconds: 5` (the kubelet-run action, not `exec: sleep`) is the minimum; increase to 10s for services behind cloud LBs (ALB, GKE LB propagation can take 8s)
- Test graceful shutdown by running `kubectl delete pod <name>` during a load test and verifying zero 5xx errors

**Container packaging**
- Always multi-stage; always non-root user; always pin the Python base image to a patch tag (`python:3.13.14-slim`, not `python:3.13-slim`)
- Set `PYTHONUNBUFFERED=1` so container log drivers capture stdout/stderr without buffering delays
- Use `uv sync --frozen` in CI to reproduce exact dependency versions from `uv.lock`

**Kubernetes deployment**
- `maxSurge=1, maxUnavailable=0` for zero-downtime rolling updates — never use `maxUnavailable=1` on stateful services
- Separate `livenessProbe` (lenient, 5s timeout, 3 failures) from `readinessProbe` (strict, 3s timeout, 2 failures)
- Always set `startupProbe` for services with >10s startup time (ML model loading, large cache warm-up)
- Set resource `requests` and `limits` on every container — unset `requests` makes the pod a BestEffort class, first to be evicted under node pressure

**Performance**
- Use `uvicorn[standard]` in production to get uvloop and httptools automatically
- Set `--limit-concurrency` on every public service. It is the only backstop that sheds load
  in microseconds; an unlimited server turns an overload into a timeout storm and hides the
  signal from the HPA
- On a bare VM, reach for `uvicorn --workers N` before adding Gunicorn — one fewer dependency
  and one fewer supervisor unless you actually use Gunicorn's hooks or `preload_app`
- Treat free-threaded `3.14t` as an experiment, not a default: greenlet's free-threaded support
  is self-described as "limited testing", so async SQLAlchemy runs but is not production-
  qualified, and any non-ready C extension silently re-enables the GIL. Assert
  `sys._is_gil_enabled()` is `False` after importing the real app
- Never use `--reload` in production; use K8s rolling updates for code changes
- Profile with `py-spy` or `austin` before over-provisioning workers; one blocking sync call in an async route negates all concurrency gains — see `../../python/async_patterns_and_pitfalls/async_patterns_and_pitfalls.md`

**Observability cross-cutting**
- Emit structured JSON logs with correlation IDs (`request_id`, `trace_id`) from every request; configure `accesslog` in Gunicorn to emit JSON — see `../observability_and_monitoring/observability_and_monitoring.md`
- Expose `/metrics` (Prometheus format) on a separate internal port to prevent metrics scraping from consuming request worker capacity

---

## 14. Case Study

**Scenario**: A FastAPI-based ML inference service that runs a scikit-learn model per request
is deployed on Kubernetes. It starts as 3 pods behind an ALB. Traffic grows from 50 req/s
to 800 req/s over 6 months. The team needs to get from "it works on my machine" to a
production deployment that scales to 800 req/s with zero-downtime rolling updates and
graceful shutdown.

### Architecture Diagram

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Internet([Internet]) --> ALB(ALB / Ingress<br/>:443 TLS termination)
    ALB --> Svc(K8s Service<br/>ClusterIP)
    subgraph Pods["Pods, HPA: 3..30 replicas"]
        direction TB
        Pod1(Pod 1<br/>uvicorn :8000)
        Pod2(Pod 2<br/>uvicorn :8000)
        Pod3(Pod 3<br/>uvicorn :8000)
        PodN(Pod N<br/>uvicorn :8000)
    end
    Svc --> Pod1
    Svc --> Pod2
    Svc --> Pod3
    Svc --> PodN

    class Internet io
    class ALB req
    class Svc base
    class Pod1,Pod2,Pod3,PodN train
```

Each pod runs `uvicorn app.main:app --workers 1 --loop uvloop` with `700m`/`256Mi` requests and `1000m`/`1Gi` limits, a `readinessProbe` on `/ready` (DB pool + model loaded), a `startupProbe` budget of 5 minutes (`30 * 10s`) for model load, and `preStop: sleep 5`. At 800 req/s (~5ms inference + ~2ms DB per request) spread across 10 pods, each pod takes 80 req/s. That is 80 x 5ms = 400ms of CPU per second, because the DB time is a wait: 0.4 cores, or ~57% of the `700m` request. It sits just under the 60% HPA target, so the fleet holds at 10 pods. Growth to ~1,000 req/s pushes each pod to 100 req/s and ~71% utilization, and the HPA then scales to 12 (§6.8 walks the arithmetic).

### Implementation

```python
# app/main.py
from contextlib import asynccontextmanager
import pickle
from pathlib import Path

from fastapi import FastAPI
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncEngine
from sklearn.pipeline import Pipeline  # type: ignore

from app.config import Settings

settings = Settings()

_engine: AsyncEngine | None = None
_session_factory = None
_model: Pipeline | None = None
_model_ready: bool = False

@asynccontextmanager
async def lifespan(app: FastAPI):
    global _engine, _session_factory, _model, _model_ready

    # Load ML model from disk (can take 2-8s for large models)
    model_path = Path(settings.model_path)
    with model_path.open("rb") as f:
        _model = pickle.load(f)
    _model_ready = True

    # Open DB pool after model loads (avoids holding DB connections during model load)
    _engine = create_async_engine(
        settings.database_url,
        pool_size=10,
        max_overflow=5,
        pool_pre_ping=True,
    )
    _session_factory = async_sessionmaker(_engine, expire_on_commit=False)

    yield  # application serves requests here

    # Shutdown: cleanup in reverse order
    _model_ready = False
    if _engine:
        await _engine.dispose()

app = FastAPI(lifespan=lifespan, title="ML Inference Service")
```

```python
# app/routes/health.py
from fastapi import APIRouter, HTTPException
from sqlalchemy import text

from app import main  # module import: `from app.main import _engine` would freeze the
                      # import-time None and the probe would 503 forever

router = APIRouter()

@router.get("/healthz")
async def liveness():
    # Minimal: just confirm the event loop is responsive
    return {"status": "ok"}

@router.get("/ready")
async def readiness():
    if not main._model_ready:
        raise HTTPException(status_code=503, detail="model not loaded")
    if main._engine is None:
        raise HTTPException(status_code=503, detail="db pool not ready")
    try:
        async with main._engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"db: {exc}")
    return {"status": "ready"}
```

```python
# app/routes/predict.py
import asyncio
from fastapi import APIRouter, Depends
from pydantic import BaseModel
import numpy as np

from app import main  # module import so the lifespan-loaded model is visible

router = APIRouter()

class PredictRequest(BaseModel):
    features: list[float]

class PredictResponse(BaseModel):
    prediction: float
    model_version: str

# BROKEN: CPU-bound sklearn predict() called directly in async route
# Blocks the event loop for ~5ms per request.
# At 100 concurrent requests: 100 * 5ms = 500ms event loop stall.
# All other coroutines (health probes, log flushes) are blocked for 500ms.
@router.post("/predict_broken", response_model=PredictResponse)
async def predict_broken(req: PredictRequest) -> PredictResponse:
    arr = np.array(req.features).reshape(1, -1)
    result = main._model.predict(arr)  # BROKEN: CPU-bound call blocks event loop
    return PredictResponse(prediction=float(result[0]), model_version="1.0")

# FIX: offload CPU-bound work to a thread pool via asyncio.to_thread()
# The event loop is free to serve other requests while sklearn runs in a thread.
@router.post("/predict", response_model=PredictResponse)
async def predict(req: PredictRequest) -> PredictResponse:
    arr = np.array(req.features).reshape(1, -1)
    # asyncio.to_thread() runs the sync function in the default ThreadPoolExecutor
    result = await asyncio.to_thread(main._model.predict, arr)  # FIX: non-blocking
    return PredictResponse(prediction=float(result[0]), model_version="1.0")
```

### Kubernetes Manifests

```yaml
# k8s/deployment.yaml  (abbreviated — full version in §6.4)
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    spec:
      terminationGracePeriodSeconds: 45
      containers:
        - name: app
          command: ["uvicorn", "app.main:app",
                    "--host", "0.0.0.0", "--port", "8000",
                    "--workers", "1", "--loop", "uvloop",
                    "--timeout-graceful-shutdown", "30"]
          resources:
            requests: {cpu: "700m", memory: "256Mi"}
            limits: {cpu: "1000m", memory: "1Gi"}
          startupProbe:
            httpGet: {path: /healthz, port: 8000}
            failureThreshold: 30   # 30 * 10s = 5 minutes for model load
            periodSeconds: 10
          lifecycle:
            preStop:
              sleep:
                seconds: 5
```

### Discussion Questions

1. At what point would you add a second Uvicorn worker (or switch to Gunicorn) inside the pod rather than adding more pods via HPA? Consider model memory footprint, K8s scheduling latency, and inter-pod communication overhead.

2. The ML model is 2GB in RAM. With 12 pods, that is 24GB of model memory. How would you restructure the architecture to share the model across requests without duplicating it 12 times? (Hint: consider a dedicated model-server sidecar or a separate TorchServe/Triton deployment.)

3. Your `startupProbe` allows 5 minutes for model loading, but in practice the model loads in 8 seconds. What is the risk of the wide `failureThreshold`, and how would you tune it?

4. During a rolling update, 30% of requests return HTTP 502 for 10 seconds. What is the most likely cause, and which manifest change would fix it?

---

*Cross-references:*
- `../configuration_and_settings_management/configuration_and_settings_management.md` — `BaseSettings`, ConfigMap/Secret injection
- `../observability_and_monitoring/observability_and_monitoring.md` — structured logging, Prometheus metrics, OpenTelemetry
- `../../python/async_patterns_and_pitfalls/async_patterns_and_pitfalls.md` — blocking-in-async detection, `asyncio.to_thread()`
- `../middleware_and_lifecycle/middleware_and_lifecycle.md` — `lifespan`, middleware ordering, BackgroundTasks
