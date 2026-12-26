# Model Serving and Inference

## 1. Concept Overview

Model serving is the process of deploying a trained ML model into a production environment where it can receive requests, run inference, and return predictions. It bridges the gap between offline model training and online value delivery. Inference refers to the execution of a trained model on new input data to produce predictions.

Production serving demands more than correctness — it requires low latency, high throughput, scalability, versioning, graceful degradation, and observability. A model that achieves 95% accuracy in a notebook but takes 500ms per request or cannot handle 1,000 QPS is not production-ready.

Key responsibilities of a serving system:
- Accept prediction requests over HTTP (REST) or binary protocols (gRPC)
- Load model artifacts and manage model lifecycle (versioning, hot-swap)
- Batch requests to maximize hardware utilization
- Return predictions with acceptable latency (P99 under SLA)
- Expose health, readiness, and metrics endpoints

Choosing a deployment target and serving pattern for a model is covered in [Deployment Targets and Serving Patterns](../../mlops/deployment_targets_and_serving_patterns/deployment_targets_and_serving_patterns.md).

---

## 2. Intuition

Think of model serving like a restaurant kitchen. The trained model is the recipe. Serving is the kitchen operation — taking orders (requests), processing ingredients (features), cooking (inference), and plating the result (response). A single chef (single-threaded serving) can handle a handful of tables; you need parallelism, prep work (preprocessing pipelines), and batching (cooking multiple dishes at once in the oven) to handle a full restaurant at peak hours.

One-line analogy: Model serving is the production kitchen that turns a recipe (trained weights) into meals (predictions) at scale.

Why it matters: 90% of ML value is unrealized until a model serves real traffic. The serving layer determines latency, cost, and reliability.

Key insight: The bottleneck is almost never model accuracy — it is latency, throughput, and operational complexity.

---

## 3. Core Principles

**Separation of concerns**: Keep model inference logic separate from business logic, feature engineering, and serving infrastructure. Use well-defined interfaces.

**Idempotency**: Identical inputs must produce identical outputs. Serving systems must not have hidden mutable state that changes predictions.

**Graceful degradation**: If the primary model is unavailable, fall back to a simpler model, cached result, or rule-based system rather than returning errors.

**Observability**: Every request should emit latency, input shape, output distribution, and error rate. Blind serving is untestable.

**Horizontal scalability**: Serving instances must be stateless so they can be scaled out behind a load balancer. Model weights are loaded at startup from a shared artifact store.

**Hardware-model fit**: Not all models benefit equally from GPU. A 100-parameter logistic regression should serve on CPU; a 7B parameter LLM needs GPU or it will be unusably slow.

**Worked example: sizing replicas with Little's law.** The number of requests in flight is arrival rate times time in system, `L = lambda x W`. At 2,000 requests/s and 40 ms per request, `L = 2,000 x 0.040 = 80` requests are in flight at any moment. If one replica can work on 8 requests at once (its batch size or worker count) and you run replicas at 70% of that to leave headroom for bursts, you need `80 / (8 x 0.7) = 14.3`, so 15 replicas, plus one per zone for N+1. The same formula shows why latency regressions are capacity regressions: if a new model takes 60 ms, `L` becomes 120 and the fleet needs 22 replicas for the same traffic.

<!-- clip littles-law-shop -->

---

## 4. Types / Architectures / Strategies

A note on where the model comes from: MLflow packages and hands off, and the runtimes below run it — `mlflow models serve` is a single-model Python process with no batching scheduler, no multi-model repository and no GPU concurrency control, so the production path is MLflow-as-registry feeding a KServe `InferenceService` or a Triton model repository. See [MLflow Deep Dive](../mlflow_deep_dive/mlflow_deep_dive.md) for the packaging and handoff mechanics.

### REST API Serving (Flask / FastAPI)
- Protocol: HTTP/1.1 or HTTP/2, JSON body
- Best for: prototyping, low-QPS internal services, teams with HTTP expertise
- Latency overhead: ~1–5ms serialization per request
- Tools: FastAPI (async, Pydantic validation), Flask (sync, simpler)

### gRPC Serving
- Protocol: HTTP/2, Protocol Buffers (binary)
- Best for: high-QPS production, microservice-to-microservice, latency-sensitive paths
- Speedup over REST: 2–10x faster serialization, persistent connections, bidirectional streaming
- Tools: grpcio, Dynamo Triton gRPC endpoint, TF Serving gRPC

### Dynamo Triton (NVIDIA)
- Multi-framework model server: TensorRT, ONNX Runtime, PyTorch, TensorFlow and Python backends behind one HTTP/gRPC surface
- Backend-based: a Python-backend model implements `execute` (required) plus optional `initialize` / `finalize`, so preprocessing, inference and postprocessing stay user-authored while the server owns concurrency
- Model repository layout gives versioning for free; `dynamic_batching { max_queue_delay_microseconds: ... }` in `config.pbtxt` turns on batching
- HTTP on 8000, gRPC on 8001, Prometheus metrics on 8002; model-control API for load/unload

### TF Serving
- TensorFlow-native, SavedModel format
- Model versioning with automatic promotion of latest version
- A/B testing via traffic routing configuration
- gRPC and REST endpoints, warm model loading

### ONNX + ONNXRuntime
- Open Neural Network Exchange: cross-framework model interchange format
- Convert PyTorch/TF/sklearn → ONNX once, run everywhere
- ONNXRuntime: graph optimizations, operator fusion, no Python runtime needed. CPU speedups over eager PyTorch are model-dependent and commonly land in the low single digits — benchmark your own model rather than assuming a multiplier
- Execution providers: CPUExecutionProvider, CUDAExecutionProvider, TensorrtExecutionProvider

### Streaming / SSE
- Server-Sent Events or WebSocket for token-by-token output (generative models)
- Reduces time-to-first-token perception; user sees output immediately
- Required for LLM chat interfaces

### Batching Strategies
- Static batching: wait for exactly N requests, send together; simple but adds fixed latency
- Dynamic batching: wait up to max_wait_ms or until max_batch_size reached; adaptive
- Continuous batching (iteration-level): for LLMs, adds new requests mid-generation; maximizes GPU utilization

<!-- clip finished-sequence-frees-its-slot-at-once -->

### Batch / Offline Inference
- Scheduled or triggered scoring job that reads a table of inputs, runs the model over all of them, and writes predictions back — no online request path, no latency SLA
- Runs the hardware only for the duration of the job, at whatever batch size maximizes throughput, then releases it; there is no idle time between the last request of one hour and the first of the next because there is no "between requests" — the job either runs or does not exist
- Best fit: nightly or hourly scoring (recommendations refreshed daily, credit decisions batched overnight), anything with no synchronous user waiting on the response
- Tools: SageMaker Batch Transform, Spark UDFs over a trained model, Ray Data

### Serverless Inference
- Fully managed autoscale-to-zero: no instance to size or keep warm, the platform provisions compute per request and bills for the time it actually runs, scaling back to zero between bursts
- AWS SageMaker Serverless Inference bills per millisecond of compute at a rate proportional to a chosen memory tier (1024–6144 MB, in six fixed steps) plus a small per-GB data-processing charge, with a monthly free tier of compute-seconds. Verified against the AWS docs (`docs.aws.amazon.com/sagemaker/latest/dg/serverless-endpoints.html`) and AWS SageMaker pricing page, read 2026-08-25: **on-demand Serverless Inference explicitly excludes GPUs** — it is a CPU-only tier, unlike SageMaker's real-time endpoints. A model that needs a GPU cannot be deployed serverless on SageMaker today; GPU-class serverless inference exists on other platforms, but verify GPU support against the specific provider's current docs rather than assuming SageMaker's feature set generalizes
- **Cold start is the defining tradeoff.** AWS's own guidance ties cold-start length directly to model size, container image size, and container start-up time — there is no published fixed number because it is workload-dependent; measure `OverheadLatency` (the CloudWatch metric SageMaker emits for exactly this) on your own container rather than assuming a figure. Optional Provisioned Concurrency (paid, keeps N instances warm) removes the cold start entirely for traffic you can forecast, at the cost of paying for that reserved capacity whether or not it is used — which reintroduces the idle-capacity cost this section's arithmetic is about
- Good fit: bursty or unpredictable traffic with real idle periods between spikes, and non-production endpoints specifically — AWS's published MLOps pattern uses a serverless endpoint for a pipeline's staging/test stage precisely because CI hits it in short intense bursts and it sits idle the rest of the day (see Section 11)
- Poor fit: sustained high-traffic or latency-sensitive endpoints. Once traffic is steady enough that the endpoint would rarely be idle anyway, a provisioned real-time endpoint is cheaper per prediction and has no cold start to budget for

---

## 5. Architecture Diagrams

### Single-Model REST Serving

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client\nHTTP POST /predict"]) --> lb["Load Balancer\nnginx / ALB / GLB"]
    lb --> s1["Serving Instance 1\nFastAPI / Dynamo Triton"]
    lb --> s2["Serving Instance 2\nFastAPI / Dynamo Triton"]
    s1 --> store[("Model Artifact Store\nS3 / GCS / NFS")]
    s2 --> store
    store -.->|"loaded at startup"| s1
    store -.->|"loaded at startup"| s2

    class client io
    class lb req
    class s1,s2 mathOp
    class store base
```

*Stateless serving replicas sit behind a load balancer and each loads the same model artifact once at startup — this is what lets you scale out horizontally by just adding pods.*

### Request Lifecycle with Dynamic Batching

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    r1(["Request 1"]) --> q["Request Queue"]
    r2(["Request 2"]) --> q
    r3(["Request N"]) --> q
    q --> batch{"max_batch_size=32\nOR max_wait_ms=5ms?"}
    batch -->|"batch ready"| model["Model\nsingle GPU kernel launch"]
    model --> post["Postprocess\nsoftmax / decode / format"]
    post --> resp(["Predictions\n+ latency_ms"])

    class r1,r2,r3,resp io
    class q req
    class batch,post mathOp
    class model base
```

*The batcher holds requests until either the size or the wait-time bound trips, then runs one combined kernel; the response only leaves after postprocessing, so `max_wait_ms` is pure added latency you trade for throughput.*

<!-- clip batch-leaves-when-full-or-late -->

### Deployment Strategies: Canary vs Shadow vs Blue-Green

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    traffic(["Live Traffic 100%"]) --> router{"Deployment\nstrategy"}

    router -->|"Canary"| canV1["v1 stable\nserves 95%"]
    router -->|"Canary"| canV2["v2 candidate\nserves 5%"]

    router -->|"Shadow"| shV1["v1 live\nserves 100%"]
    router -->|"Shadow"| shV2["v2 shadow\nlogged, reply dropped"]

    router -->|"Blue-Green"| blue["Blue v1\nactive"]
    router -->|"Blue-Green"| green["Green v2\nidle, warmed"]

    canV1 --> metrics
    canV2 --> metrics["Compare metrics\nlatency / accuracy / KPI"]
    shV1 --> metrics
    shV2 --> metrics
    blue --> metrics
    green --> metrics
    metrics --> decide{"Promote or\nrollback?"}

    class traffic io
    class router,decide mathOp
    class canV1,shV1,blue io
    class canV2,shV2,green train
    class metrics req
```

*All three route or duplicate traffic to a candidate model, but differ in blast radius: canary exposes a small slice of users, shadow exposes none (predictions are only logged), and blue-green flips everyone at once with instant rollback.*

### ONNX Inference Pipeline

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Training
        pt@{ icon: "logos:pytorch-icon", form: "square", label: "PyTorch", pos: "b", h: 44 }
        pt -->|"export"| onnx["model.onnx"]
    end
    subgraph Serving
        inp(["Input Tensor"]) --> sess["ONNXRuntime\nSession\nCUDA / CPU"]
        sess --> outp(["Output Tensor"])
        outp --> post2["Postprocess"]
        post2 --> resp2(["Response"])
    end
    onnx -.->|"load"| sess

    class inp,outp,resp2 io
    class onnx base
    class sess mathOp
    class post2 train
```

*Export once at training time to a framework-neutral graph, then serve it through ONNXRuntime with a GPU or CPU execution provider — the same `.onnx` artifact runs anywhere, decoupling the training framework from the serving runtime.*

---

## 6. How It Works — Detailed Mechanics

### FastAPI + ONNX Serving

```python
from __future__ import annotations

import numpy as np
import onnxruntime as ort
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import time
import logging

logger = logging.getLogger(__name__)

class PredictRequest(BaseModel):
    features: list[list[float]]  # batch of feature vectors

class PredictResponse(BaseModel):
    predictions: list[float]
    latency_ms: float

# Global session — loaded once at startup, safe to call run() concurrently
_session: ort.InferenceSession | None = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Everything before `yield` runs once at startup; everything after, at shutdown.
    global _session
    # Use CUDAExecutionProvider if GPU available, fall back to CPU
    providers = ["CUDAExecutionProvider", "CPUExecutionProvider"]
    _session = ort.InferenceSession("model.onnx", providers=providers)
    logger.info("ONNX model loaded. Providers: %s", _session.get_providers())
    yield
    _session = None

app = FastAPI(title="ML Model Server", lifespan=lifespan)

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}

@app.get("/ready")
def ready() -> dict[str, str]:
    if _session is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    return {"status": "ready"}

@app.post("/predict", response_model=PredictResponse)
def predict(req: PredictRequest) -> PredictResponse:
    if _session is None:
        raise HTTPException(status_code=503, detail="Model not ready")

    t0 = time.perf_counter()
    input_array = np.array(req.features, dtype=np.float32)

    input_name = _session.get_inputs()[0].name
    output_name = _session.get_outputs()[0].name

    try:
        result = _session.run([output_name], {input_name: input_array})
    except Exception as exc:
        logger.error("Inference failed: %s", exc)
        raise HTTPException(status_code=500, detail="Inference error")

    latency_ms = (time.perf_counter() - t0) * 1000
    predictions = result[0].flatten().tolist()
    return PredictResponse(predictions=predictions, latency_ms=round(latency_ms, 2))
```

### Dynamic Batching with asyncio Queue

```python
import asyncio
from dataclasses import dataclass, field
from typing import Any

MAX_BATCH_SIZE = 32
MAX_WAIT_MS = 5.0

@dataclass
class BatchRequest:
    inputs: np.ndarray
    future: asyncio.Future = field(default_factory=asyncio.Future)

_queue: asyncio.Queue[BatchRequest] = asyncio.Queue()

async def batch_worker() -> None:
    """Background worker: drains queue into batches and runs inference."""
    while True:
        batch: list[BatchRequest] = []
        try:
            # Block until at least one item arrives
            first = await asyncio.wait_for(_queue.get(), timeout=1.0)
            batch.append(first)
        except asyncio.TimeoutError:
            continue

        deadline = asyncio.get_event_loop().time() + MAX_WAIT_MS / 1000
        while len(batch) < MAX_BATCH_SIZE:
            remaining = deadline - asyncio.get_event_loop().time()
            if remaining <= 0:
                break
            try:
                item = await asyncio.wait_for(_queue.get(), timeout=remaining)
                batch.append(item)
            except asyncio.TimeoutError:
                break

        # Run inference on the combined batch
        combined = np.stack([r.inputs for r in batch])
        results = run_inference(combined)  # your model call here

        for i, req in enumerate(batch):
            req.future.set_result(results[i])

async def predict_async(inputs: np.ndarray) -> Any:
    req = BatchRequest(inputs=inputs)
    await _queue.put(req)
    return await req.future
```

### Exporting PyTorch to ONNX

```python
import torch
import torch.nn as nn

class SimpleClassifier(nn.Module):
    def __init__(self, input_dim: int, num_classes: int) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, 128),
            nn.ReLU(),
            nn.Linear(128, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)

def export_to_onnx(model: nn.Module, input_dim: int, path: str) -> None:
    model.eval()
    dummy_input = torch.randn(1, input_dim)  # batch_size=1, made dynamic below
    # `dynamic_shapes` is keyed by the forward() argument name (`x` here),
    # not by the ONNX `input_names` strings.
    torch.onnx.export(
        model,
        (dummy_input,),
        path,
        input_names=["features"],
        output_names=["logits"],
        dynamic_shapes={"x": {0: torch.export.Dim.DYNAMIC}},
        opset_version=18,
        dynamo=True,
    )
    print(f"Exported to {path}")
```

### Decoding the Batching Latency/Throughput Tradeoff

Every batched serving system obeys two equations, and they pull in opposite directions:

```
batch_latency(B)   = fixed_overhead + per_sample_cost x B
throughput(B)      = B / batch_latency(B)
request_latency(B) = max_wait_ms + batch_latency(B)
```

**In plain terms.** "One kernel launch costs the same whether you feed it 1 sample or 32, so the
fixed cost is what you are amortizing — and the price of amortizing it is the time each request
spends waiting for company."

The `fixed_overhead` term is the whole reason batching works. It covers the kernel launch, reading
the model weights out of HBM, and the Python/serialization frame around the call — none of which
scale with `B`. If `fixed_overhead` were zero, batching would buy you nothing.

| Symbol | What it is |
|--------|------------|
| `B` | Batch size — how many requests ride in one forward pass |
| `fixed_overhead` | Per-launch cost paid once per batch: kernel launch, weight read, framework frame |
| `per_sample_cost` | Marginal cost of one extra sample once the batch is already running |
| `throughput(B)` | Requests per second one replica sustains at that batch size |
| `max_wait_ms` | The batcher's timeout — pure added latency, the fee you pay for the throughput |
| `request_latency(B)` | Worst case a single request sees: full wait, then the full batch runs |

**Walk one example.** A model with `fixed_overhead = 4.0ms` and `per_sample_cost = 0.25ms`, batcher
set to `max_wait_ms = 5`:

```
   B     batch_latency        throughput          worst-case request latency
         4.0 + 0.25 x B       B / latency         5ms wait + batch_latency

    1    4.0 + 0.25 =  4.25ms      235 rps            9.25ms
    8    4.0 + 2.00 =  6.00ms    1,333 rps           11.00ms
   32    4.0 + 8.00 = 12.00ms    2,667 rps           17.00ms
   64    4.0 + 16.0 = 20.00ms    3,200 rps           25.00ms

  B = 1 -> B = 32 :  throughput x11.3,  worst-case latency +7.75ms
  B = 32 -> B = 64:  throughput x1.20,  worst-case latency +8.00ms
```

That is the knee, and it is the number Section 13 means by "pick the knee". Going 1 -> 32 buys
11.3x throughput for 7.75ms. Going 32 -> 64 buys 1.2x for another 8ms — you pay the same latency
again for almost nothing, because past `B = 32` the `0.25 x B` term dominates and `fixed_overhead`
is already fully amortized. Amortization only pays until there is nothing left to amortize.

### Decoding Capacity Sizing — Little's Law

Replica counts are not guesswork; they fall out of one 1961 queueing identity:

```
concurrency = QPS x latency_seconds            (Little's Law)

replicas = ceil( QPS / (throughput_per_replica x target_utilization) )
```

**What this actually says.** "The number of requests in flight at any instant is just the arrival
rate multiplied by how long each one sticks around."

The identity holds for any stable system regardless of arrival distribution, service-time
distribution, or scheduling policy — which is why it is the one capacity formula worth memorizing.
It only requires that the system is not growing without bound.

| Symbol | What it is |
|--------|------------|
| `QPS` | Arrival rate — requests per second entering the service |
| `latency_seconds` | Mean time a request spends inside, queue wait included, not just inference |
| `concurrency` | Requests resident in the system at any instant. Sizes your thread pool and queue |
| `throughput_per_replica` | `B / batch_latency(B)` from the block above — one pod's sustainable rps |
| `target_utilization` | Headroom factor, typically 0.6-0.7. Never size to 1.0 |
| `ceil(...)` | Round up — you cannot deploy 6.43 pods |

**Walk one example.** Size the fleet for 12,000 QPS at the `B = 32` operating point above:

```
  step 1  in-flight concurrency  (latency must include the batcher wait, not
                                  just the 12ms batch run: 5 + 12 = 17ms)
          12,000 rps x 0.017 s          = 204 requests resident at any instant

  step 2  per-replica throughput (from the batching block)
          32 / 0.012 s                  = 2,667 rps per replica

  step 3  naive replica count
          12,000 / 2,667                = 4.5   -> 5 replicas

  step 4  same, with 70% utilization headroom
          12,000 / (2,667 x 0.70)       = 6.43  -> 7 replicas

  contrast: unbatched (B = 1, 235 rps/replica)
          12,000 / (235 x 0.70)         = 72.9  -> 73 replicas
```

Seven pods versus seventy-three, for the same traffic and a 7.75ms latency concession. `204` is
the other half of the answer: it is the number your connection pool, queue depth, and `max_num_seqs`
must accommodate, and if any of them is set below 204 you will shed load at target QPS while the
GPUs sit idle.

**Why `target_utilization` exists.** Little's Law describes a stable system; at 100% utilization
queueing theory says wait time goes to infinity. Traffic is bursty, so the mean is not what kills
you — sizing to exactly 5 pods means the first 20% spike pushes latency past the SLA long before a
replacement GPU pod is serving, and that is tens of seconds to minutes once you count the scale-up
decision, scheduling onto a GPU node, image pull, and loading weights. The 0.70 factor is what buys
the autoscaler that time.

### Decoding Tail Latency — Why Percentiles Do Not Add

The single most common capacity-planning error is summing percentiles across a call chain:

```
WRONG:  p99_end_to_end = p99_a + p99_b + p99_c + ...

RIGHT:  measure the end-to-end p99, or simulate it from per-hop latency histograms

        P(all N services fast) = (1 - 0.01)^N        for N independent services each at p99
        P(at least one slow)   = 1 - 0.99^N
```

**Read it like this.** "A percentile is a probability, and independent probabilities multiply
rather than add: a longer chain meets a slow hop more often, but it rarely meets five at once."

| Symbol | What it is |
|--------|------------|
| `p99 = 10ms` | 99% of calls finish in 10ms or less; 1% do not. It is a probability statement |
| `N` | Number of services on the critical path of one user request |
| `0.99^N` | Probability every hop lands in its fast 99%. Shrinks fast as `N` grows |
| `1 - 0.99^N` | Probability at least one hop is in its slow tail |
| `0.99^(1/N)` | The per-service percentile at which 99% of requests meet no slow hop at all |

**Walk one example.** Five services, each with p99 = 10ms:

```
  the naive answer:  5 x 10ms = 50ms "end-to-end p99"     <- wrong

  what the five p99s do tell you:
    P(all five fast) = 0.99^5 = 0.95099
    P(at least one hop in its tail) = 1 - 0.95099 = 4.90%
    -> roughly 1 request in 20 meets a slow hop, not 1 in 100.

  why that is not "1 in 20 exceeds 50ms":
    one slow hop of 11ms + four usual hops of 2ms = 19ms

  simulated end-to-end p99 (lognormal hops, p50 = 2ms, p99 = 10ms):
      independent hops                     27ms
      hops that are always slow together   50ms   <- p99s add up when all hops move together

  The sum is no upper limit: hops of about 2ms with a 200ms stall in 0.8% of calls
  have a p99 of 6ms each (sum 31ms) and an end-to-end p99 of 212ms

  chain length vs. fraction of requests hitting some tail:
      N = 1    1.000%
      N = 2    1.990%
      N = 3    2.970%
      N = 5    4.901%
      N = 10   9.562%

  to let 99% of requests meet no slow hop across 5 hops, each hop needs:
      0.99^(1/5) = 0.997992  ->  every service must hold its budget at p99.8, not at p99
```

The last line is the operationally useful one. When every hop gets its own latency budget, five
independent hops all stay inside it for 99% of requests only if each one meets its **99.8th**
percentile. Two fixes follow directly from the arithmetic: shorten `N` (fewer serial hops), or add
hedged requests so one slow hop does not have to be waited on. Real hops are seldom independent: a
shared GC pause, a saturated NIC, or one hot downstream makes them slow together. Fewer requests then
meet a slow hop, but those meet several at once. For the lognormal hops above, the end-to-end p99
climbs from 27ms towards the sum of 50ms. For rare long stalls it can fall instead: with 200ms stalls
in 0.8% of calls, it is 212ms when the stalls are independent and 18ms when all hops share them. See
[Tail Latency and Fan-Out](../../backend/tail_latency_and_fan_out/tail_latency_and_fan_out.md).

### Decoding Cost per Prediction

The number that decides GPU-vs-CPU and batch-size arguments, once and for all:

```
cost_per_prediction = (replicas x instance_cost_per_hour)
                      / (QPS x 3600)
```

**Put simply.** "Take what the fleet bills you per hour, divide by how many predictions it produced
in that hour."

| Symbol | What it is |
|--------|------------|
| `replicas` | Pod count from the Little's Law block — the batching decision lands here |
| `instance_cost_per_hour` | On-demand list price of one serving instance |
| `QPS x 3600` | Predictions actually produced in an hour at target load |
| `cost_per_prediction` | Dollars per single inference. Usually quoted per million to stay readable |

**Walk one example.** Both fleets sized above, at $3.06/hour per instance (AWS `p3.2xlarge`
on-demand, us-east-1, verified 2026-07) and 12,000 QPS. Re-run the arithmetic with your own
region's current rate — GPU list prices move (AWS cut P4/P5 on-demand by up to 45% in June 2025,
which left P3 untouched but would change every figure below if you sized on a P4d or P5):

```
  predictions per hour = 12,000 x 3,600 = 43,200,000

  batched fleet  (B = 32, 7 replicas)
    fleet cost   = 7  x $3.06  = $21.42 / hour
    per million  = $21.42 / 43.2M x 1e6 = $0.4958 per million predictions

  unbatched fleet (B = 1, 73 replicas)
    fleet cost   = 73 x $3.06  = $223.38 / hour
    per million  = $223.38 / 43.2M x 1e6 = $5.1708 per million predictions

  ratio = 10.4x cheaper, for +7.75ms of worst-case latency
  annual delta = ($223.38 - $21.42) x 24 x 365 = $1,769,170
```

That last line is the whole argument for dynamic batching stated in the only unit that ends
budget debates. Treat the absolute dollars as illustrative — they are driven entirely by the
assumed `fixed_overhead = 4.0ms` / `per_sample_cost = 0.25ms` pair. A model with a smaller fixed
overhead has less to amortize and a flatter curve, which is why you measure your own
latency-vs-batch curve before quoting a saving to anyone.

**Idle capacity is already inside this formula — and it usually dominates it.**
`instance_cost_per_hour` bills for the whole hour whether the replica is busy or sitting idle
waiting for the next request. `cost_per_prediction` only looks cheap when `QPS` stays near the
level the fleet was sized for; a fleet sized for peak traffic that actually runs at a fraction of
peak most of the day is paying full price for GPU time nobody used. Utilization, not raw
per-request latency, is usually the first thing to fix, because the formula says so directly: cut
`replicas` (or move off an always-on fleet entirely) and the numerator shrinks with nothing lost
on the served side.

**Walk one example.** The same `p3.2xlarge` at $3.06/hour, sized for a peak of 3,600
predictions/hour (one per second) but averaging only **8% utilization** — 288 predictions/hour —
because real traffic is concentrated in a few hours a day:

```
  always-on real-time endpoint, run at 8% utilization
    cost_per_prediction = $3.06 / 288                = $0.010625 / prediction
                                                       = $10,625 per million

  the same GPU, run only long enough to clear the same daily volume,
  as a batch job at full utilization (no idle hour billed)
    cost_per_prediction = $3.06 / 3,600               = $0.000850 / prediction
                                                       = $850 per million

  ratio = $10,625 / $850                              = 12.5x worse, always-on at 8% utilization
```

That `12.5x` is not specific to these dollar figures — it falls straight out of the formula as
`1 / utilization`, so it holds for any instance type at 8% utilization. This is the arithmetic
behind "fix utilization before you fix latency": the endpoint above could halve its P50 latency
and the cost-per-prediction would not move at all, because latency never appears in the formula —
only `replicas` (which utilization drives) does. It is also the argument for the batch and
serverless alternatives in Section 4: a batch job never bills for the idle hours, and a serverless
endpoint bills per active millisecond instead of per wall-clock hour, so its cost-per-prediction
does not carry a utilization penalty at all — see Section 8 for the three-way comparison.

---

## 7. Real-World Examples

**Uber Michelangelo**: Uber reports "more than 5K models in production, serving 10 million real-time predictions per second at peak" across ETA, pricing and fraud use cases, backed by the Palette feature store (20,000+ features). The online prediction service is a Java service that forwards requests to a gRPC server inside the model's own container over a Unix domain socket, which is how Python models are hosted without a cross-network hop.

**Netflix Model Scoring Service (MSS)**: one shared inference backend behind a single gRPC interface for XGBoost, TensorFlow, PyTorch and LLMs, with NVIDIA Triton underneath handling model loading, batching and GPU scheduling, vLLM as the LLM engine, and a JVM control plane owning routing, feature retrieval, candidate generation, post-processing and logging alongside deployment, versioning, autoscaling and multi-region rollout. Netflix's own account (July 2026) is worth reading for the engine decision as much as the architecture: MSS originally ran TensorRT-LLM, and they re-benchmarked and moved to vLLM in 2025 not on raw throughput — open engines had closed that gap — but on operational fit, because vLLM loads custom architectures without a compilation step, exposes hooks for custom decoding, and is far easier to debug than a compiled engine. The lesson is the boundary: the inference server owns batching and the GPU, the control plane owns rollout, and the engine underneath is replaceable precisely because that boundary is clean. One operational scar they call out: mismatched Triton and vLLM versions can stop a deployment loading, so pin them together.

**Stripe Radar (fraud detection)**: Stripe states Radar decides "in less than 100 milliseconds" whether to let a payment through, and has migrated from a Wide-and-Deep ensemble (XGBoost plus a DNN) to a DNN-only multi-branch architecture inspired by ResNeXt. Stripe does not publish the serving stack; the general pattern for a synchronous authorization path is CPU inference, because a sub-100ms hard deadline leaves no room for GPU queueing or cold starts.

**Hosted LLM chat products**: stream tokens over SSE so users see output as it is generated, which masks total inference time. Providers do not publish their internal serving stacks, but the open-source engines in the same class (vLLM, TensorRT-LLM) all use continuous batching for exactly this workload.

---

## 8. Tradeoffs

| Dimension | REST (JSON) | gRPC (Protobuf) | ONNX Runtime | Native Framework (PyTorch) |
|-----------|------------|-----------------|-------------|---------------------------|
| Latency | Higher (JSON parsing) | Lower (binary) | Lower (optimized kernels) | Higher (Python overhead) |
| Throughput | Moderate | High | High | Moderate |
| Portability | Universal | Requires stub gen | Universal | Framework-specific |
| Streaming | SSE / chunked | Native streaming | N/A | N/A |
| Debug ease | Easy (human-readable) | Harder | Moderate | Easy |
| Hardware support | CPU/GPU | CPU/GPU | CPU/GPU/Edge | CPU/GPU |

| Batching Strategy | Latency | Throughput | Complexity |
|-------------------|---------|------------|------------|
| No batching | Lowest | Lowest | Simplest |
| Static batching | Fixed overhead | High | Low |
| Dynamic batching | Adaptive | High | Medium |
| Continuous batching | Best for LLMs | Highest for LLMs | High |

| Deployment Mode | Idle capacity billed? | Cost-per-prediction driver | Cold start | GPU support | Best-fit traffic |
|---|---|---|---|---|---|
| Real-time endpoint (provisioned, always-on) | Yes — pays the full instance-hour regardless of traffic | `1 / utilization` (see Section 6) — cheap only near the sizing target | None once warm | Yes | Steady, latency-sensitive, near-continuous traffic |
| Batch / offline inference | No — runs only for the job's duration | Fixed by hardware throughput at full utilization, since the job runs at full utilization by construction | N/A — not on the request path | Yes | Scheduled scoring, no synchronous caller waiting |
| Serverless inference | No — bills per active millisecond, scales to zero | Compute time per request x per-millisecond rate; no utilization penalty | The defining tradeoff — pays container/model load on the first request after idle | No on SageMaker on-demand Serverless Inference (verified 2026-08-25); verify per provider | Bursty, unpredictable traffic; non-production (staging/test) endpoints |

---

## 9. When to Use / When NOT to Use

**Use REST + FastAPI when:**
- Prototyping or internal low-QPS service (< 100 RPS)
- Clients are diverse and cannot generate gRPC stubs
- Team has no gRPC experience

**Use gRPC when:**
- High QPS (> 1,000 RPS) between services
- Bidirectional streaming required (real-time scoring)
- Latency SLA is tight (< 20ms P99)

**Use ONNX Runtime when:**
- You need more CPU throughput than eager PyTorch gives and have no GPU (measure the actual multiplier for your model)
- Cross-framework portability required (TF model serving in PyTorch ecosystem)
- Edge deployment with limited runtime

**Use a dedicated model server (Dynamo Triton / KServe / TF Serving / Ray Serve / BentoML) when:**
- Need production-grade model versioning, A/B testing out of the box
- Multi-model serving on the same instance
- Metrics and management API required without custom code
- Serving PyTorch specifically: Dynamo Triton's PyTorch or Python backend, Ray Serve, or BentoML

**Do NOT use GPU for:**
- Low-QPS (< 10 RPS) synchronous single-request services — GPU cold-start dominates
- Very small models (logistic regression, small decision trees) — CPU is faster end-to-end
- Cost-sensitive batch jobs that can run overnight on CPU

---

## 10. Common Pitfalls

**War story 1: The cold-start latency spike.** A team deployed a PyTorch model on GPU for a payment fraud endpoint. P99 latency was acceptable at steady state but spiked after the autoscaler added a new pod. Root cause: the first CUDA call on a fresh process pays for context creation, and the first inference then pays again for cuDNN/cuBLAS algorithm selection at that input shape. Do not budget a number for the context-creation cost from a document like this one — NVIDIA publishes none, developer-forum measurements span an order of magnitude, and the real figure moves with GPU memory size, driver version and whether persistence mode is on. What you can rely on is the *ordering*, and that is enough to design against: container image pull dominates, weight load is next, CUDA context creation is smaller than both, and all three land on whichever request arrives first. Measure your own by timing a `cudaFree(0)` in a fresh process with persistence mode on and off. Fix: warm-up requests sent during pod startup, gated behind the readiness probe so no user request is the one that pays.

**War story 2: Session-per-request memory leak.** An engineer created a new `ort.InferenceSession` per request to avoid shared state. Each session re-loads the weights and allocates its own arenas, so memory grew by gigabytes under sustained load. Fix: create one session at startup and reuse it — with the CPU and CUDA execution providers, concurrent `run()` calls on one session are supported (this is not universal: the DirectML provider does not support concurrent `Run` on a shared session).

**Broken pattern: Missing dynamic axes in ONNX export.**
```python
# BROKEN: fixed batch size baked into graph
torch.onnx.export(model, (torch.randn(1, 128),), "model.onnx")
# At serving time a batch of 16 fails in ORT with INVALID_ARGUMENT:
# "Got invalid dimensions for input ... index: 0 Got: 16 Expected: 1"

# ALSO BROKEN: dynamic_shapes keyed by the ONNX tensor name instead of the
# forward() parameter name. `forward(self, x)` means the key must be "x".
torch.onnx.export(
    model, (torch.randn(1, 128),), "model.onnx",
    input_names=["input"], output_names=["output"],
    dynamic_shapes={"input": {0: torch.export.Dim.DYNAMIC}},
)

# FIXED: dynamic_shapes is keyed by the forward() argument name; input_names /
# output_names only label the tensors in the exported graph.
torch.onnx.export(
    model, (torch.randn(1, 128),), "model.onnx",
    input_names=["input"], output_names=["output"],
    dynamic_shapes={"x": {0: torch.export.Dim.DYNAMIC}},
)
```

**War story 3: JSON deserialization dominates latency.** A model took 2ms to run but P99 was 45ms. Profiling revealed the request body was the problem: a batch of ~500 rows x 200 features is ~100,000 JSON numbers and about 2MB, which costs roughly 20ms in `json.loads` alone on CPython before Pydantic validates a single field. Fix: switched to gRPC with Protobuf and validated shapes instead of per-element types. Note the scale that makes this real — a *single* 500-feature vector parses in about 0.1ms, so if your payload is one small row, deserialization is not your problem and you should keep profiling.

**War story 4: No readiness probe; traffic before model loaded.** Kubernetes sent live traffic to a pod before `model.onnx` was downloaded from S3 (15 seconds). Result: 15 seconds of 500 errors on every deploy. Fix: added `/ready` endpoint that returns 503 until session is initialized; configured readiness probe in Kubernetes deployment spec.

---

## 11. Technologies & Tools

| Tool | Category | Notes |
|------|----------|-------|
| FastAPI | REST serving | Async, Pydantic, OpenAPI docs auto-generated |
| Flask | REST serving | Sync, simpler for prototypes |
| TF Serving | TF serving | SavedModel, versioning, A/B routing; still actively released |
| ONNX | Model format | Cross-framework interchange |
| ONNXRuntime | Inference engine | Graph fusion + no Python runtime; CPU speedup is model-dependent, GPU/NPU execution providers |
| TensorRT | NVIDIA optimization | INT8/FP16, layer fusion, kernel auto-tuning on NVIDIA GPUs; speedup over eager PyTorch CUDA is model- and precision-dependent, so benchmark it |
| Dynamo Triton (Triton Inference Server) | Multi-framework | NVIDIA; TF/PyTorch/ONNX/TensorRT/Python backends, HTTP+gRPC, dynamic batching in `config.pbtxt` |
| BentoML | Serving framework | Python-native, Docker/Kubernetes baked in |
| Ray Serve | Distributed serving | Composable pipelines, autoscaling, model multiplexing |
| Seldon Core | K8s-native serving | Inference graphs, drift detection sidecar |
| KServe (KFServing) | K8s CRD serving | Standardized inference protocol, canary built-in |
| SageMaker Serverless Inference | Serverless (CPU-only) | Scales to zero, billed per active millisecond; no idle-capacity cost — see the utilization arithmetic in Section 6 and the AWS testing-cost pattern below |
| SageMaker Batch Transform | Batch / offline inference | Scheduled scoring job, no request path, no idle billing |

An AWS-published pattern (`aws.amazon.com/blogs/machine-learning/use-serverless-inference-to-reduce-testing-costs-in-your-mlops-pipelines/`, read 2026-08-25) deploys serverless specifically for a pipeline's staging/test endpoint — CI hits it in short bursts and it is idle the rest of the day — while keeping the production endpoint on a provisioned real-time instance; the article reports moving staging off an always-on `ml.m5.xlarge` cut that endpoint's monthly cost by roughly 45%, which is the same idle-capacity argument worked out in Section 6.

---

## 12. Interview Questions with Answers

**Q: What is the difference between REST and gRPC for model serving, and when would you choose each?**
**Short:** gRPC's binary Protocol Buffers over HTTP/2 serialize 2-10x faster than REST/JSON, making it the pick for high-QPS internal serving calls.
REST uses HTTP/1.1 with JSON bodies; gRPC uses HTTP/2 with binary Protocol Buffers. gRPC serialization is 2–10x faster and connections are persistent, reducing overhead. For high-QPS internal microservice calls or latency-sensitive paths, gRPC is preferred. REST is better for external-facing APIs, diverse clients, or when human readability of payloads matters for debugging.

**Q: How does dynamic batching reduce cost while maintaining latency SLAs?**
**Short:** Dynamic batching amortizes the fixed per-launch GPU cost across many requests, capping added latency at the configured max_wait_ms.
Dynamic batching waits up to `max_wait_ms` (e.g., 5ms) or until `max_batch_size` (e.g., 32) requests accumulate before sending a single GPU kernel launch. The mechanism is amortization: the per-launch cost (kernel launch, reading model weights out of HBM, the framework frame) is paid once per batch instead of once per request. With the worked example in Section 6 — 4.0ms fixed overhead, 0.25ms per sample — going from B=1 to B=32 raises throughput about 11x for 7.75ms of worst-case added latency. The SLA is maintained because the added latency is bounded by `max_wait_ms`.

**Q: Why might you choose ONNX Runtime over native PyTorch for CPU-based serving?**
**Short:** ONNX Runtime applies graph-level fusion and drops the Python interpreter from the request path, often speeding up small dense models on CPU.
ONNXRuntime applies graph-level optimizations (operator fusion, constant folding, memory layout optimization) that PyTorch's eager mode cannot. It also drops the Python interpreter from the request path entirely. The size of the CPU win is model-dependent — small dense models with many little ops gain the most from fusion, and you should measure it rather than quote a multiplier. ONNX also enables cross-framework portability — a model trained in TensorFlow can be exported to ONNX and served in an ONNXRuntime-based PyTorch microservice.

**Q: Explain the cold-start problem in GPU-based model serving and how to mitigate it.**
**Short:** Cold start comes from CUDA context creation, weight transfer, and kernel selection, and is mitigated with warm-up requests and pre-built engines.
A fresh serving process pays several one-time costs before its first prediction, so early requests are far slower than steady state. Those costs are CUDA context creation on the first CUDA call (tens to a couple hundred milliseconds, scaling with the memory mapped), copying model weights to GPU memory (100ms to several seconds for large models), and cuDNN/cuBLAS algorithm selection or JIT compilation at the first input shape. At the pod level, image pull and node provisioning dominate everything else and push the real cold start into tens of seconds. Mitigation: send warm-up requests during pod startup; use Kubernetes readiness probes to hold traffic until the model is ready; use pre-built TensorRT engines that skip JIT compilation; keep a warm buffer of pods so scale-up is not on the critical path.

**Q: What is continuous batching and why is it important for LLM serving?**
**Short:** Continuous batching inserts new requests into a running LLM batch at every step, reaching up to 23x the throughput of naive static batching.
Traditional static batching for LLMs waits until all sequences in a batch finish generation, wasting GPU cycles on idle sequences. Continuous batching (iteration-level scheduling) allows inserting new requests into the batch at each forward pass step, filling slots freed by completed sequences. The published Anyscale benchmark (OPT-13B on one A100-40GB) measured up to 23x throughput over naive static batching for vLLM, and about 8x for continuous-batching servers without vLLM's paged KV cache — and median latency improved rather than regressed, because queued requests start generating sooner.

**Q: How do you implement A/B testing for model updates in production?**
**Short:** Route a small traffic percentage to the new model version, compare business and technical metrics, then promote or roll back after significance.
Deploy both model versions as separate serving instances. Configure the load balancer or a feature flag system to route a small percentage of traffic (e.g., 5%) to the new version. Collect business and technical metrics (conversion rate, latency, accuracy on delayed labels) for both versions. After a statistically significant observation period, either promote the new version to 100% or roll back. Shadow mode (run both, compare offline without affecting users) is safer for high-stakes models.

**Q: What are the tradeoffs between serving on GPU vs CPU?**
**Short:** GPU maximizes throughput for large models at high QPS but adds cold-start and cost; CPU scales cheaply but can't handle large models at scale.
GPU maximizes throughput for large models and high QPS but has high fixed cost, cold-start latency, and is harder to autoscale quickly. CPU has lower per-instance cost, near-zero cold-start, and scales easily, but is insufficient for large models (LLMs, large CNNs) at production QPS. Rule of thumb: use CPU for models under ~10M parameters at < 50 RPS; use GPU for large models or when throughput demands batch sizes > 8.

**Q: How do you handle model versioning in a production serving system?**
**Short:** Version model artifacts in a registry and point serving at a mutable alias like @champion, so promotion and rollback are both a single atomic pointer move.
Store model artifacts in a versioned artifact store (S3 with versioning, GCS, MLflow artifact store). Assign semantic or timestamp-based version identifiers. Register each build in a model registry (MLflow Model Registry) and attach mutable **aliases** — `@champion` for the version serving live traffic, `@challenger` for the validated candidate — plus key-value tags for anything else you need to query on. Serving resolves `models:/<name>@champion` at load time rather than pinning a raw version number, so promotion is one `set_registered_model_alias` call and rollback is the same call pointing back at the prior version. Aliases beat a fixed promotion ladder because one model can carry several at once (per-region champions, a shadow candidate) without inventing new states.

**Q: What observability signals should every model serving endpoint emit?**
**Short:** Every serving endpoint should emit latency percentiles, throughput, error rate, and prediction distribution, all labelled by model version.
Every endpoint must emit latency percentiles, throughput, error rate, and the prediction distribution, all labelled by model version. Concretely: request latency (P50, P95, P99) per model version; throughput (RPS); error rate (5xx, timeout); batch size distribution; input feature statistics (mean, std, null rate for drift detection); model output distribution (prediction score histogram); hardware utilization (GPU memory and utilization, CPU, memory). These should feed into Prometheus/Grafana with alerts on SLA breaches.

**Q: How does a model server's handler/backend architecture separate infrastructure from model code?**
**Short:** The server owns concurrency, batching and versioning while the user writes only a preprocess/inference/postprocess handler, so infra and ML teams own different code.
Every mainstream model server splits the request path into a server-owned part and a user-owned part. In Dynamo Triton's Python backend the user-authored class implements `execute` (a batch of `InferenceRequest` objects in, `InferenceResponse` objects out) plus optional `initialize` and `finalize` for load-time setup and teardown; BentoML expresses the same thing as a service class with `@bentoml.api` methods. The three logical stages inside are always preprocess (raw request bytes → tensor), inference (tensor → tensor), and postprocess (tensor → response bytes). Concurrency, dynamic batching, model versioning, health endpoints and metrics stay with the server. That boundary is the point: an infrastructure team owns the server and its scaling behaviour, ML engineers own only the handler, and neither has to redeploy the other's code.

**Q: What is shadow mode serving and when do you use it?**
**Short:** Shadow mode runs a candidate model on live traffic without returning its output to users, logging predictions for safe offline comparison.
Shadow mode runs a candidate model on live traffic alongside the production model, but only the production model's response is returned to users. The candidate's predictions are logged and compared offline. This is used when the model update is high-risk (medical, financial), when labeling is slow, or when you want to validate model behavior at real traffic distribution before any user is affected. It doubles inference cost during the shadow period.

**Q: Your model runs in 2ms but P99 latency is 45ms — where is the time going?**
**Short:** The missing latency is almost always outside the model itself, in payload deserialization, feature-store lookups, or queue wait time.
The time is almost certainly outside inference, so profile the whole request lifecycle before touching the model. Check payload deserialization, feature-store lookups, queue wait, and response serialization. Size each one instead of guessing: on CPython a single 500-float JSON array parses in about 0.1ms and cannot explain 43ms, but a 2MB batch payload of ~100,000 numbers costs around 20ms in `json.loads` plus more in validation, and a synchronous feature-store round trip easily costs tens of milliseconds. Switching JSON to gRPC with Protobuf, reusing connections, and moving remote lookups off the critical path are the usual fixes.

**Q: What is the difference between a liveness (`/health`) and a readiness (`/ready`) probe, and why does confusing them cause deploy outages?**
**Short:** Liveness only checks the process is alive, so relying on it alone routes traffic before the model finishes loading, causing deploy-time 500s.
Liveness answers "is the process alive?" and readiness answers "can it serve traffic yet?". If you only implement liveness, Kubernetes routes traffic to a pod the moment the process starts — before the model is downloaded and loaded — producing seconds of 500 errors on every deploy. The readiness endpoint must return 503 until the model session is initialized so the load balancer holds traffic until the pod is genuinely ready.

**Q: How do you set `max_batch_size` and `max_wait_ms` for dynamic batching?**
**Short:** Set max_wait_ms as a small fraction of your latency SLA and pick max_batch_size at the knee of the measured latency-versus-batch-size curve.
Derive them from your latency budget, not from defaults. `max_wait_ms` is worst-case latency you add to every request while it waits for a batch to fill, so set it to a fraction of your P99 budget (e.g., 5ms of a 50ms SLA); `max_batch_size` should be the largest batch the GPU runs before per-request latency starts climbing. Measure the latency-vs-batch curve for your model and hardware, then pick the knee.

**Q: Why must a serving instance be stateless, and what breaks if it is not?**
**Short:** A serving instance must be stateless because holding per-user state locally forces sticky sessions and breaks horizontal scaling and failover.
Stateless instances can be freely added or removed behind a load balancer, which is what makes horizontal scaling work. If an instance holds per-user state (a session cache, an accumulating counter) in local memory, requests must be pinned to one pod via sticky sessions, scaling and failover break, and predictions become non-reproducible. Push shared state to an external store (feature store, Redis) and keep the loaded model weights the only in-process state.

**Q: How do you autoscale GPU-backed model servers, and why is it harder than autoscaling CPU services?**
**Short:** GPU autoscaling must key on queue depth or GPU utilization rather than CPU%, since a saturated GPU server can show low CPU and never scale up.
GPU autoscaling is harder because a new pod takes tens of seconds to become useful and GPUs are expensive, so reactive scaling always lags demand. That cold start is node provisioning, image pull, weight load and CUDA/kernel warm-up stacked together, not a sub-second event. Scale on a leading signal that tracks the actual bottleneck — request queue depth, in-flight sequences, or GPU utilization — never CPU%, which on a GPU-bound server stays low while the GPU saturates and will simply never trigger the scale-up. Keep a warm buffer of pre-initialized pods so a traffic spike does not hit cold CUDA-context initialization, and set conservative scale-down to avoid thrashing pods up and down.

**Q: What is the difference between blue-green and canary deployment for models?**
**Short:** Blue-green flips all traffic to a validated new environment at once for instant rollback, while canary ramps traffic gradually to limit blast radius.
Blue-green keeps two full environments and flips 100% of traffic from the old (blue) to the new (green) at once after validating green, giving instant rollback by flipping back. Canary instead shifts traffic gradually (5% → 25% → 100%), limiting blast radius and letting you watch metrics at each step, but exposing some users to a bad model before you catch it. Blue-green optimizes for fast, clean cutover; canary optimizes for early detection on real traffic.

**Q: When and why would you use server-sent events (SSE) or streaming for model serving?**
**Short:** Streaming tokens as they're generated slashes a generative model's perceived latency even though it doesn't change total inference time.
Use streaming for generative models so users see tokens as they are produced instead of waiting for the full response. It does not make inference faster, but it slashes perceived latency — time-to-first-token is what users feel, so a 3-second completion can feel instant. Streaming also enables natural backpressure: a client that stops reading signals the server to abort and reclaim resources, which is essential for LLM chat interfaces.

**Q: How do you compute cost per prediction, and why does idle capacity usually matter more than latency?**
**Short:** Cost per prediction is fully-loaded fleet cost per hour divided by predictions actually served that hour, so idle GPU-hours dominate it.
`cost_per_prediction = (replicas x instance_cost_per_hour) / (QPS x 3600)` — the numerator bills for wall-clock instance time whether a replica is busy or idle, and the denominator is only the predictions actually served, not the fleet's theoretical capacity. An always-on GPU endpoint sized for peak traffic but averaging 8% utilization pays the same instance-hour whether it serves 1 request or 3,600, so its cost per prediction is `1 / utilization` times worse than the same hardware run only when needed — a worked example lands that at 12.5x. Cutting P50 latency in half does not move this number at all, since latency never appears in the formula; only replica count (which utilization drives) does. That is why utilization, not latency, is usually the first cost lever to pull, and why the batch and serverless deployment modes exist — both remove the idle-hour term the formula otherwise bills for.

**Q: When is serverless inference the right call for a model endpoint, and what disqualifies it?**
**Short:** Serverless fits bursty or non-production traffic with real idle gaps; sustained high-QPS, latency-critical, or GPU-only models disqualify it.
It is the right call when traffic is bursty or unpredictable with genuine idle periods between spikes, because it bills per active millisecond and scales to zero rather than billing a wall-clock instance-hour regardless of use — AWS's own published pattern deploys it specifically for a pipeline's staging/test endpoint, since CI traffic arrives in short intense bursts and the endpoint is otherwise idle all day. Three things disqualify it. First, cold start: the platform has to provision compute and load the container and model before the first request after an idle period completes, and that latency is workload-dependent and can be unacceptable for a synchronous, latency-critical path. Second, sustained high traffic: once an endpoint is rarely idle, a provisioned real-time endpoint is cheaper per prediction and never pays a cold-start tax. Third, on SageMaker specifically, on-demand Serverless Inference is CPU-only — a model that requires a GPU cannot be deployed on it at all, full stop, regardless of traffic shape.

**Q: Why can't a GPU-dependent model be deployed on SageMaker's on-demand Serverless Inference?**
**Short:** SageMaker's on-demand Serverless Inference is a CPU-only tier — GPUs are an explicitly listed feature exclusion, unlike real-time endpoints.
AWS's own documentation lists GPUs among the features available on SageMaker real-time endpoints but explicitly excluded from Serverless Inference, alongside multi-model endpoints, VPC configuration, and a few others — it is a deliberate scope limit of the on-demand serverless tier, not a temporary gap or a capacity constraint you can request around. The tier caps memory at 1024–6144 MB across six fixed steps, which is consistent with a CPU-sized workload rather than a GPU one. A model that needs a GPU has to run on a real-time endpoint, a batch job, or a GPU-capable serverless product from another provider — never assume a serverless tier supports GPUs without checking that specific provider's current feature list, since this varies and changes.

---

## 13. Best Practices

- Export models to ONNX for CPU serving; benchmark against native framework before choosing
- Always define dynamic axes in ONNX export to support variable batch sizes
- Implement `/health` (liveness) and `/ready` (readiness) endpoints; configure K8s probes accordingly
- Load model once at process startup into a module-level variable; never reload per request
- Use async endpoints (FastAPI `async def`) only when the model call is truly async or when I/O overlaps with inference; for CPU/GPU-bound inference, use a thread pool
- Set `max_batch_size` and `max_wait_ms` based on measured latency budgets, not defaults
- Pin model version in serving config; never auto-promote `latest` without a gate
- Emit prediction score distributions as metrics; sudden shifts indicate silent model failures
- Test rollback procedure monthly — know the exact steps to revert to the previous version in under 5 minutes
- For gRPC, pre-generate stubs at build time and distribute via an internal package registry

---

## 14. Case Study

**Scenario: Serving an 8B-parameter LLM with vLLM.** A chat product needs to serve an 8B model (`Qwen/Qwen3-8B`) under 100 concurrent requests with streaming responses. vLLM provides PagedAttention (no KV-cache fragmentation) and continuous batching (new requests slot into gaps left by finished ones), with tensor parallelism across 2x A100. The deployment ships via shadow mode for a week before a canary rollout.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    clients(["100 concurrent clients<br/>streaming"]) --> gw["API Gateway<br/>auth, rate limit, timeout"]

    subgraph vLLM["vLLM Engine"]
        sched["Continuous batching<br/>per-step admission"]
        paged["PagedAttention KV cache<br/>no fragmentation"]
        tp["Tensor parallelism<br/>2x A100, split per layer"]
    end

    gw --> sched
    gw --> paged
    gw --> tp
    sched --> resp(["Token stream to client<br/>SSE"])
    paged --> resp
    tp --> resp

    class clients,resp io
    class gw req
    class sched,paged,tp base
```

*Illustrative operating point: ~3,000 output tok/s aggregate, p99 time-to-first-token ~800ms.*

**Illustrative operating point, and how to sanity-check one.** Take ~3,000 output tokens/sec aggregate at 100-way concurrency. With continuous batching every live sequence advances one token per decode step, so that is ~30 steps/sec — about 30 tokens/sec per stream, and a 200-token completion streams over roughly 7 seconds. The user-visible number is time-to-first-token, ~800ms at p99; the 7 seconds is hidden by streaming. Check it against the hardware before believing it: 8.2B weights in BF16 are ~16.4GB, split across 2x A100-80GB (2,039 GB/s each), so the weight read alone floors a decode step at ~4.0ms, and at 100 sequences of a few thousand tokens the KV-cache read (~0.5MB per token per sequence) is the dominant term and lands the step in the tens of milliseconds — consistent with ~30 steps/sec. Published vLLM benchmarks put a 7-8B model on a single A100-80GB at roughly 2,500-2,800 output tok/s at 50 concurrent requests, so a few thousand tok/s across two GPUs is the right order of magnitude. Any "p99 800ms for the full 200-token completion" claim would mean 250 tok/s *per stream*, which is above what a single stream can do on this hardware and 8x the aggregate budget — that is the arithmetic trap to catch in a design review. PagedAttention lets many sequences share GPU memory efficiently; continuous batching keeps the GPU busy instead of waiting for the slowest sequence in a fixed batch.

**Launching vLLM with tensor parallelism and bounded concurrency:**

```python
from vllm import LLM, SamplingParams

def build_engine() -> LLM:
    return LLM(
        model="Qwen/Qwen3-8B",
        tensor_parallel_size=2,            # split across 2 A100s
        gpu_memory_utilization=0.90,       # fraction of GPU memory vLLM may use
                                           # (weights + activations + KV cache)
        max_num_seqs=100,                  # cap concurrent sequences
        max_model_len=4096,
    )

PARAMS = SamplingParams(temperature=0.7, top_p=0.95, max_tokens=200)
```

**Streaming generation with the async engine:**

```python
from vllm import AsyncLLMEngine, SamplingParams
from vllm.engine.arg_utils import AsyncEngineArgs
from vllm.sampling_params import RequestOutputKind
import uuid

class LLMService:
    def __init__(self) -> None:
        args = AsyncEngineArgs(model="Qwen/Qwen3-8B",
                               tensor_parallel_size=2, max_num_seqs=100)
        self.engine = AsyncLLMEngine.from_engine_args(args)

    async def stream(self, prompt: str):
        # output_kind defaults to CUMULATIVE — every RequestOutput repeats the
        # whole text so far. Ask for DELTA or you will re-send the prefix each step.
        params = SamplingParams(temperature=0.7, max_tokens=200,
                                output_kind=RequestOutputKind.DELTA)
        async for out in self.engine.generate(prompt, params, str(uuid.uuid4())):
            yield out.outputs[0].text   # just the new tokens for this step
```

**Server-side timeout to protect GPU memory:**

```python
import asyncio

async def generate_with_timeout(service: "LLMService", prompt: str,
                                deadline_s: float = 30.0) -> str:
    async def collect() -> str:
        chunks: list[str] = []
        async for piece in service.stream(prompt):
            chunks.append(piece)
        return "".join(chunks)
    try:
        return await asyncio.wait_for(collect(), deadline_s)
    except asyncio.TimeoutError:
        return "[response timed out]"   # frees the sequence + its KV cache
```

**Pitfall 1 — Static batching waits for the slowest request.** Fixed batching collects N requests, runs them together, and cannot return any until the longest completes, wasting GPU on padding and inflating tail latency.

```python
# BROKEN: fixed batch with a wait timeout -> short requests blocked by long ones
batch = collect_requests(n=32, timeout_ms=100)   # all finish together

# FIX: continuous batching, the scheduler admits/evicts sequences every step,
# so completed sequences free slots for new ones immediately (vLLM default).
engine = build_engine()   # max_num_seqs governs concurrency, not a fixed batch
```

**Pitfall 2 — KV-cache eviction under overload.** Admitting more concurrent sequences than KV-cache memory allows forces eviction/recompute and degrades quality and latency.

```python
# BROKEN: unbounded concurrency -> KV cache thrashes, sequences preempted
engine = LLM(model=..., max_num_seqs=10_000)

# FIX: cap max_num_seqs to what KV-cache memory supports and queue the rest;
# tune gpu_memory_utilization to size the KV cache deliberately.
engine = LLM(model=..., max_num_seqs=100, gpu_memory_utilization=0.90)
```

**Pitfall 3 — No request timeout lets a slow client hold GPU memory.** A client that stops reading keeps its sequence and KV cache alive for minutes, starving others.

```python
# BROKEN: generate until EOS with no deadline -> stuck sequences pin memory
text = await service.collect(prompt)   # could run for minutes

# FIX: server-side timeout that aborts the sequence and reclaims its KV cache,
# plus streaming so slow consumers apply natural backpressure.
text = await generate_with_timeout(service, prompt, deadline_s=30.0)
```

**Interview Q&A:**

**What problem does PagedAttention solve?** Naive KV-cache allocation reserves a contiguous block per sequence sized to the max length, wasting memory and fragmenting it so fewer sequences fit. PagedAttention stores the KV cache in fixed-size pages (like OS virtual memory), allocating on demand, which eliminates fragmentation and lets many more sequences share GPU memory, raising throughput.

**How does continuous batching differ from static batching?** Static batching forms a fixed batch and runs all sequences to completion together, so short requests wait for the longest and the GPU pads. Continuous (in-flight) batching makes admission decisions every decode step: as soon as a sequence finishes, its slot is freed and a queued request joins, keeping the GPU saturated and cutting tail latency.

**When do you use tensor parallelism versus other parallelism for inference?** Tensor parallelism splits each layer's matrices across GPUs and is used when a model is too large for one GPU or when you need lower per-token latency; it requires fast interconnect (NVLink) because of frequent all-reduces. Pipeline parallelism splits by layers and suits very large models, while data/replica parallelism scales throughput by running independent copies.

**Why deploy with shadow mode before a canary?** Shadow mode sends real production traffic to the new model without serving its responses to users, so you can compare quality, latency, and cost with zero user risk. Only after shadow results look good does a canary route a small fraction of live traffic, limiting blast radius if something regresses.

**How do you bound tail latency for LLM serving?** Cap concurrent sequences to fit KV-cache memory (avoid eviction), use continuous batching to avoid head-of-line blocking, stream tokens so clients see progress and apply backpressure, and enforce a server-side timeout that reclaims memory from stuck or slow sequences. Separately scaling prefill-heavy and decode-heavy workloads also helps.

**What governs throughput vs latency trade-offs here?** Larger effective batches raise throughput (tokens/sec) but can raise per-request latency; smaller batches do the opposite. KV-cache memory caps how many sequences run at once. The levers are max_num_seqs, gpu_memory_utilization, and tensor-parallel degree; you tune them to hit the p99 SLA at the required concurrency.

**Pitfall — Synchronous batch aggregation blocks fast requests behind slow ones.**

```python
# BROKEN: dynamic batching holds all requests until batch is full (or timeout)
# A single large request (2000 tokens) delays 15 small requests (50 tokens each)
class BatchingServer:
    def __init__(self, max_batch=16, timeout_ms=50):
        self.queue = []
        self.max_batch = max_batch
        self.timeout_ms = timeout_ms

    async def predict(self, request):
        self.queue.append(request)
        if len(self.queue) == self.max_batch:
            return await self._run_batch()   # fast requests blocked by one slow one

# FIX: per-request padding + timeout-based batching; or use vLLM continuous batching
# which interleaves prefill and decode, preventing head-of-line blocking
# For non-LLM models: group requests by input length before batching
from collections import defaultdict
def group_by_length(requests, bucket_sizes=(64, 128, 256, 512)):
    buckets = defaultdict(list)
    for r in requests:
        b = next((s for s in bucket_sizes if len(r.tokens) <= s), bucket_sizes[-1])
        buckets[b].append(r)
    return buckets
```

**How do you decide between a model server, ONNX Runtime, and TensorRT for serving?** They sit at different layers, so the question is really which one you need first. A model server (Dynamo Triton, KServe, Ray Serve, BentoML) gives you the HTTP/gRPC surface, model archive, versioning and batching for the least engineering effort, and hosts Python-heavy pre/postprocessing. ONNX Runtime is a runtime, not a server: export to the ONNX graph IR and run on CPU/GPU/edge with no Python interpreter in the request path. TensorRT is a compiler: hardware-specific layer fusion, precision calibration (INT8/FP16) and kernel auto-tuning for one NVIDIA GPU family, which is also why its engines are not portable across GPU generations. Choose on constraint rather than on a quoted multiplier: ONNX for CPU and edge portability, TensorRT for maximum GPU throughput on fixed NVIDIA hardware, a model server for rapid iteration and multi-model hosting. Benchmark the speedup on your own model — it ranges from marginal to large depending on op mix and precision.

**What is canary deployment for ML models and what metrics gate the rollout?** Canary deploys the new model to 5% of traffic. Gate metrics typically include: (1) primary business metric (CTR, AUC, revenue-per-user) vs. baseline — require no regression > 1%; (2) serving latency p99 — require no regression > 20%; (3) error rate — require < 0.01%. Monitor for 24-48 hours at each traffic step (5% → 25% → 50% → 100%). Automatic rollback triggers if any gate metric degrades. The key is what only a canary can measure: shadow mode also runs on mirrored production traffic, but because its responses are never returned it cannot measure any business metric that depends on a user reacting to the prediction.
