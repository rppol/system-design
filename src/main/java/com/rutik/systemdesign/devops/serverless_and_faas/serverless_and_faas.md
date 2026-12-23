# Serverless & FaaS

> Phase 5 — Cloud Platforms · Difficulty: Advanced

> **Version anchor (2026-11-25).** Lambda prices and quotas checked against the AWS pricing page and the Lambda quotas page on this date: compute is **$0.0000166667 per GB-s on x86_64 and $0.0000133334 on arm64** (us-east-1, first tier), requests $0.20 per million; each function scales by at most **1,000 execution environments every 10 seconds**; asynchronous invocation payloads are capped at **1 MB**. Since **2025-08-01** AWS Lambda bills the INIT phase in every configuration, including on-demand ZIP functions on managed runtimes ([AWS announcement](https://aws.amazon.com/blogs/compute/aws-lambda-standardizes-billing-for-init-phase/)). **Knative Serving v1.24.0** (2026-10-26) is the current Knative release. One Lambda invocation runs for at most **30 minutes** (Lambda quotas page, checked on 2026-12-23). Lambda **durable functions** and **Lambda Managed Instances** were launched at re:Invent 2025: durable executions run up to one year via checkpoint and replay (managed-runtime support for Node.js, Python, Java and .NET; Terraform needs AWS provider 6.25.0+), and Managed Instances bill the EC2 instance price plus a 15% management fee. Lambda **response streaming** returns up to 200 MB (buffered responses stay at 6 MB). The Lambda extension facts and the **Cloudflare Workers** limits and prices in §6 were checked against the AWS and Cloudflare documentation on 2026-12-22.

Serverless lets you run code without provisioning or managing servers — the platform handles scaling (including to zero), patching, and capacity, and you pay only for actual execution. **Function-as-a-Service (FaaS)** — AWS Lambda, Google Cloud Run functions, Azure Functions, and the Kubernetes-native **Knative** — is the purest form. This module covers the FaaS execution model, the **cold-start** problem, **event-driven** architectures, **API Gateway** as the HTTP front door, and **Step Functions** for orchestrating multi-step workflows, with concrete limits (Lambda's 30-minute max timeout, ~100ms-1s cold starts, 10 GB memory ceiling) that shape real designs.

---

## 1. Concept Overview

Serverless is a spectrum: FaaS (Lambda) at one end, serverless containers (Fargate, Cloud Run) and managed backends (DynamoDB, S3, SQS) along the way. The defining traits: no server management, automatic fine-grained scaling, scale-to-zero, and per-use billing (e.g., Lambda bills per millisecond of execution times allocated memory, plus per-request).

- **FaaS** runs a function in response to an **event** — an HTTP request via API Gateway, an S3 upload, an SQS/Kinesis message, a cron schedule, a DynamoDB stream. The platform spins up an execution environment (a micro-VM like Firecracker for Lambda), runs your handler, and may reuse or freeze it.
- **Cold start** is the latency when no warm environment exists: the platform must initialize a new one (download code, start runtime, run init). Typically ~100ms-1s; worse for large packages, VPC-attached functions, or heavy init.
- **Event-driven** architecture composes functions and managed services into pipelines, decoupled by queues/streams/event buses (see [../../hld/](../../hld/README.md) for messaging patterns).
- **API Gateway** turns HTTP requests into function invocations, handling auth, throttling, and routing.
- **Step Functions** (AWS) / Workflows (GCP) / Durable Functions (Azure) orchestrate multi-step, stateful workflows with retries, branching, and parallelism — solving the problem that individual functions are stateless and time-limited.

Concrete Lambda limits: 30-minute max timeout, 128 MB-10 GB memory (CPU scales with memory), 6 MB synchronous payload, 250 MB unzipped deployment (or 10 GB container image), 1000 default concurrent executions per account (soft limit).

Serverless GPU and the other targets for model serving are compared in [Deployment Targets and Serving Patterns](../../mlops/deployment_targets_and_serving_patterns/deployment_targets_and_serving_patterns.md).

---

## 2. Intuition

> **One-line analogy**: FaaS is a taxi vs owning a car. You don't buy, insure, park, and maintain a vehicle (a server) that sits idle 95% of the time — you summon a ride exactly when you need it and pay for the trip. The "cold start" is the few seconds you wait for the taxi to arrive when none is nearby.

**Mental model**: Your code is a stateless function the cloud invokes on an event. The platform owns the lifecycle — it creates execution environments on demand, freezes them between invocations, reuses warm ones, and destroys idle ones. You think in events and handlers, not servers and processes. State lives in external managed services (DynamoDB, S3, Redis), never in the function.

**Why it matters**: Serverless collapses operational overhead and matches cost to actual usage — ideal for spiky, event-driven, or unpredictable workloads. But the execution model imposes hard constraints (statelessness, timeouts, cold starts, concurrency limits) that, if ignored, produce slow APIs, dropped messages, and surprise bills. Designing *for* the model — not fighting it — is the skill.

**Key insight**: **The function is ephemeral and stateless; durability and orchestration live elsewhere.** Long-running logic belongs in Step Functions, state in managed stores, and reliability in the event source's retry/DLQ semantics. Treating a Lambda like a long-lived server is the single most common and costly mistake.

---

## 3. Core Principles

1. **Stateless handlers.** No in-memory state survives reliably between invocations; persist to external stores.
2. **Event-driven by design.** Functions react to events; decouple with queues/streams/event buses.
3. **Idempotency is mandatory.** At-least-once delivery means handlers must tolerate duplicate events.
4. **Mind the limits.** Timeout (30 min Lambda), memory/CPU coupling, payload size, concurrency caps.
5. **Optimize the cold path.** Minimize package size and init work; use provisioned concurrency for latency-critical paths.
6. **Orchestrate with state machines** (Step Functions), not by chaining functions that poll each other.
7. **Least-privilege per function.** Each function gets its own narrowly scoped execution role.

---

## 4. Types / Architectures / Strategies

### FaaS platform comparison

| Feature | AWS Lambda | GCP Cloud Run functions | Azure Functions | Knative (K8s) |
|---------|-----------|-------------------------|-----------------|---------------|
| Max timeout | 30 min | 60 min (HTTP) / 9 min (event) | 5-10 min (longer on Premium) | Configurable |
| Memory | 128 MB-10 GB | up to 32 GB | up to 14 GB | Pod limits |
| Scale to zero | Yes | Yes | Yes (Consumption) | Yes |
| Cold start | ~100ms-1s | ~100ms-2s | ~100ms-2s | Depends on image |
| Packaging | Zip / container | Source / container | Zip / container | Container |
| Concurrency | 1 req/instance | configurable | configurable | configurable |

### Event source patterns

| Source | Invocation | Retry/durability |
|--------|-----------|------------------|
| API Gateway (sync) | Request/response | Client retries; no built-in DLQ |
| SQS (async poll) | Batch poll | Redrive to DLQ after N failures |
| Kinesis/DynamoDB streams | Ordered batch | Retries per shard; can block on poison record |
| S3 / EventBridge (async) | Event push | Async retry + on-failure DLQ |
| Schedule (cron) | Timer | At-least-once |

### Scaling/concurrency controls (Lambda)

| Control | Effect |
|---------|--------|
| Reserved concurrency | Caps a function's max concurrent executions (also guarantees that floor) |
| Provisioned concurrency | Pre-warms N environments -> no cold start on those |
| Account concurrency | Default 1000 (soft); shared across functions unless reserved |
| Per-function scaling rate | Each function can add at most **1,000 execution environments every 10 seconds**, so a cold burst to 5,000 concurrent requests takes roughly 40 to 50 s to absorb fully, even with account quota to spare, and the overflow is throttled meanwhile |
| Payload limits | 6 MB request and response (synchronous, buffered), 200 MB streamed response, **1 MB for asynchronous invocations** (S3, SNS, EventBridge targets pass a pointer, not the object) |
| SnapStart (Java 11+, Python 3.12+, .NET 8+) | Snapshots initialized state to cut cold starts ~10x; published versions/aliases only, and mutually exclusive with provisioned concurrency |

<!-- clip burst-outruns-the-scaling-rate -->

### Lambda execution models

| Model | Unit of billing | Longest run | Cold start | Concurrency per environment | Fit |
|---|---|---|---|---|---|
| Lambda (default) | GB-seconds + requests | 30 min per invocation | Yes, scales from zero | 1 | Spiky, short, event-driven |
| Durable functions | Same, but waits are not billed | 1 year per durable execution (each invocation still 30 min max) | Yes | 1 | Multi-step workflows that mostly wait: approvals, polling, LLM agent loops |
| Lambda Managed Instances | EC2 instance price + 15% management fee; Savings Plans and RIs apply to the EC2 part | 30 min per invocation; 90 min for asynchronous and event source mapping invocations | No; scales on CPU utilization, keeps a minimum | Many | High, steady, predictable volume; specific instance types such as Graviton4 |
| Response streaming | Same as default | 30 min | Yes | 1 | Large (up to 200 MB) or incremental responses: LLM tokens, reports |

---

## 5. Architecture Diagrams

**Event-driven serverless pipeline (image processing):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client"]) -->|"HTTPS"| apigw
    apigw -->|"invoke"| presignFn
    client -->|"PUT"| s3up
    s3up -.->|"ObjectCreated<br/>event"| thumbFn
    thumbFn -->|"on error"| dlq
    dlq -->|"alarm / replay"| alarmR(["Alarm & Replay"])
    thumbFn -->|"success"| s3thumb
    thumbFn -->|"success"| ddb

    apigw@{ icon: "logos:aws-api-gateway", form: "square", label: "API Gateway", pos: "b", h: 44 }
    presignFn@{ icon: "logos:aws-lambda", form: "square", label: "Lambda: presign", pos: "b", h: 44 }
    s3up@{ icon: "logos:aws-s3", form: "square", label: "S3 uploads/", pos: "b", h: 44 }
    thumbFn@{ icon: "logos:aws-lambda", form: "square", label: "Lambda: thumbnail", pos: "b", h: 44 }
    dlq@{ icon: "logos:aws-sqs", form: "square", label: "SQS DLQ", pos: "b", h: 44 }
    s3thumb@{ icon: "logos:aws-s3", form: "square", label: "S3 thumbnails/", pos: "b", h: 44 }
    ddb@{ icon: "logos:aws-dynamodb", form: "square", label: "DynamoDB", pos: "b", h: 44 }

    class client io
    class alarmR io
```

*The upload path (top) and the thumbnail path (bottom) run independently: an S3 `ObjectCreated` event — not the client — triggers the thumbnail Lambda, and a failure there lands in a DLQ for alarming and replay instead of silently dropping the image.*

**Synchronous request path + cold start:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    req(["request"]) --> apigw --> decide{"warm or<br/>cold env?"}
    decide -->|"WARM"| warm["reuse env<br/>~1-5ms overhead"]
    decide -->|"COLD"| cold["create micro-VM, download code,<br/>start runtime, run init<br/>~100ms-1s added"]
    warm --> handler((" handler "))
    cold --> handler

    apigw@{ icon: "logos:aws-api-gateway", form: "square", label: "API Gateway", pos: "b", h: 44 }

    class req,cold io
    class decide,handler mathOp
    class warm train
```

*Both branches converge on the same handler; a cold start pays for micro-VM creation, code download, runtime start, and init before it can run — the ~100ms-1s tax a warm environment (~1-5ms overhead) skips entirely.*

**Step Functions orchestration (order workflow):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["Start"]) --> validate["ValidateOrder"] --> choice{"in stock?"}
    choice -->|"yes"| charge["ChargePayment"]
    choice -->|"no"| backorder["Backorder"]
    charge --> reserve["ReserveStock"]
    charge --> notify["NotifyUser"]
    reserve --> ship["Ship"]
    notify --> ship
    ship --> stop(["End"])
    backorder --> stop

    class start,stop io
    class validate,charge,choice mathOp
    class reserve,notify,ship train
    class backorder lossN
```

*Each task is its own Lambda, with retries, catches, and timeouts declared in the state machine rather than hand-rolled in the functions; the parallel branch runs `ReserveStock` and `NotifyUser` concurrently before shipping.*

---

## 6. How It Works — Detailed Mechanics

### A Lambda handler (Python) with idempotency

```python
import boto3, os, time
ddb = boto3.resource("dynamodb").Table(os.environ["IDEMPOTENCY_TABLE"])
LEASE_S = 60   # longer than the function timeout

def claim(msg_id):
    now = int(time.time())
    try:
        ddb.put_item(
            Item={"id": msg_id, "state": "RUNNING", "lease": now + LEASE_S, "ttl": now + 86400},
            ConditionExpression="attribute_not_exists(id) OR (#s = :running AND lease < :now)",
            ExpressionAttributeNames={"#s": "state"},
            ExpressionAttributeValues={":running": "RUNNING", ":now": now})
        return "CLAIMED"
    except ddb.meta.client.exceptions.ConditionalCheckFailedException:
        item = ddb.get_item(Key={"id": msg_id}, ConsistentRead=True).get("Item", {})
        return item.get("state", "RUNNING")

def handler(event, context):
    failures = []
    for record in event["Records"]:
        msg_id = record["messageId"]
        state = claim(msg_id)
        if state == "DONE":
            continue                      # duplicate of a finished message
        try:
            if state == "RUNNING":
                raise RuntimeError("another invocation holds the lease")
            process(record["body"])
            ddb.update_item(Key={"id": msg_id}, UpdateExpression="SET #s = :done",
                            ExpressionAttributeNames={"#s": "state"},
                            ExpressionAttributeValues={":done": "DONE"})
        except Exception:
            if state == "CLAIMED":
                ddb.delete_item(Key={"id": msg_id})   # let the retry claim it
            failures.append({"itemIdentifier": msg_id})
    return {"batchItemFailures": failures}   # needs ReportBatchItemFailures on the event source
```

Write `DONE` only after the work succeeds. A handler that stores the key first and then fails makes the retry skip a message that was never processed. The lease covers a crash: another invocation can claim the message after 60 s. One gap remains. If `process` succeeds and the `DONE` write fails, the message runs again, so pass `msg_id` to payment APIs as their idempotency key. Powertools for AWS Lambda has an idempotency utility that implements this pattern.

<!-- clip done-mark-written-too-early-loses-the-message -->

### Defining a Lambda + API Gateway (Terraform)

```hcl
resource "aws_lambda_function" "api" {
  function_name = "orders-api"
  runtime       = "python3.12"
  handler       = "app.handler"
  memory_size   = 512          # CPU scales with memory; 1,769 MB = 1 vCPU, so 512 MB ~= 0.29
  timeout       = 10           # synchronous API path -> keep short
  filename      = "build.zip"
  role          = aws_iam_role.lambda.arn   # least-privilege per function
  publish       = true         # provisioned concurrency needs a version, not $LATEST
}

resource "aws_lambda_provisioned_concurrency_config" "warm" {
  function_name                     = aws_lambda_function.api.function_name
  provisioned_concurrent_executions = 5     # 5 pre-warmed envs -> no cold start
  qualifier                         = aws_lambda_function.api.version
}

resource "aws_apigatewayv2_api" "http" {
  name          = "orders"
  protocol_type = "HTTP"     # HTTP API: cheaper/faster than REST API
}
```

### Decoding the two numbers that govern every Lambda design

Section 1 states the billing rule as "per millisecond of execution times allocated memory,
plus per-request," and Section 4 caps you at 1000 concurrent executions. Both are one-line
formulas worth writing out, because the `memory_size = 512` above is chosen by the first
and the reserved-concurrency cap is chosen by the second.

```
cost = (memory_GB x duration_seconds x invocations) x price_per_GB_second
     + (invocations x price_per_request)
```

**Read it like this.** "You rent a slice of RAM by the millisecond, and pay a small toll each
time the door opens." The rented quantity is memory *multiplied by* time — a single number
called a GB-second — which is why memory and duration are not two independent knobs.

| Symbol | What it is |
|--------|------------|
| `memory_GB` | The `memory_size` you set, in GB (512 MB = 0.5). CPU is allocated in proportion |
| `duration_seconds` | Billed wall-clock run time of the handler, plus the INIT phase on a cold start, metered per millisecond |
| `memory_GB x duration_seconds` | One **GB-second** — the actual billed unit of compute |
| `price_per_GB_second` | $0.0000166667 in us-east-1 on x86_64; **$0.0000133334 on arm64 (Graviton), 20% lower** (first pricing tier) |
| `price_per_request` | ~$0.20 per million invocations, charged regardless of duration |

**Walk one example.** 1,000,000 invocations, comparing two memory settings where the extra
CPU at 1024 MB halves the run time of a CPU-bound handler:

```
  setting          memory   duration   GB-s per call   total GB-s   compute $   req $   total $
  512 MB           0.5 GB     200 ms       0.100        100,000      1.6667     0.20    1.8667
  1024 MB          1.0 GB     100 ms       0.100        100,000      1.6667     0.20    1.8667
  1024 MB arm64    1.0 GB     100 ms       0.100        100,000      1.3333     0.20    1.5333
```

Identical bill for the two x86 rows. Doubling memory is *free* whenever it at least halves duration — and strictly
cheaper the moment it does better than halve it, while also cutting user-visible latency by
100 ms. This is the whole reason Section 13 says to right-size via power tuning rather than
defaulting to the smallest setting: the smallest memory is only the cheapest for work that is
I/O-bound, where extra CPU buys no speedup and the GB-seconds simply rise.

The third row is the other lever: the same function on `arm64` costs 100,000 x $0.0000133334 =
$1.33 of compute instead of $1.67, 20% less, with the request charge unchanged. That holds only
if duration does not rise on arm64, so benchmark first: pure-Python, Node.js and Java code usually
moves with no change, while a dependency that ships only x86_64 native wheels or binaries will not
load at all until it is rebuilt for `aarch64`. In Terraform it is one line,
`architectures = ["arm64"]` on the `aws_lambda_function`.

Cold starts add to the same bill. Since 2025-08-01 AWS bills the INIT phase for every configuration, including on-demand ZIP functions on managed runtimes where it used to be free. A 1 s INIT at 1 GB is 1 GB-s, so 10,000 cold starts in the month above add 10,000 GB-s, about $0.17, on top of the $1.67 of handler compute.

**The idea behind it.** The 1000-concurrency cap is Little's Law, not a request-rate limit:

```
  concurrent_executions = requests_per_second x average_duration_seconds
```

**Walk one example.** The same traffic sits far below or exactly at the account cap depending
only on how long each call runs:

```
  workload                        rps    avg duration   concurrency   vs 1000 cap
  short API handler                500      0.2 s            100       10% used
  same handler, 4x traffic        2000      0.2 s            400       40% used
  slow report generator            200      5.0 s          1,000       AT THE CAP
```

The report generator serves 10x fewer requests than the API yet consumes the entire account
quota, throttling every other function that shares it — exactly the Pitfall 4 failure. Read
the formula backwards for the sizing rule: at a 200 ms average, 1000 concurrency supports
5,000 rps; at 5 s it supports 200 rps. Shaving duration raises headroom just as effectively
as raising the quota, which is why reserved concurrency caps belong on the *slow* functions.

### SQS event source with DLQ (poison-message handling)

```hcl
resource "aws_lambda_event_source_mapping" "from_sqs" {
  event_source_arn = aws_sqs_queue.work.arn
  function_name    = aws_lambda_function.worker.arn
  batch_size       = 10
  function_response_types = ["ReportBatchItemFailures"]  # partial-batch retry
}

resource "aws_sqs_queue" "work" {
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dlq.arn
    maxReceiveCount     = 5    # after 5 failed receives -> DLQ
  })
}
```

### Step Functions state machine (Amazon States Language)

```json
{
  "StartAt": "ChargePayment",
  "States": {
    "ChargePayment": {
      "Type": "Task",
      "Resource": "arn:aws:lambda:...:function:charge",
      "Retry": [{"ErrorEquals": ["TransientError"], "MaxAttempts": 3, "BackoffRate": 2.0, "IntervalSeconds": 2}],
      "Catch": [{"ErrorEquals": ["States.ALL"], "ResultPath": "$.error", "Next": "RefundAndFail"}],
      "Next": "Fulfill"
    },
    "Fulfill": {
      "Type": "Task",
      "Resource": "arn:aws:lambda:...:function:fulfill",
      "Catch": [{"ErrorEquals": ["States.ALL"], "ResultPath": "$.error", "Next": "RefundAndFail"}],
      "End": true
    },
    "RefundAndFail": { "Type": "Task", "Resource": "arn:aws:lambda:...:function:refund", "End": true }
  }
}
```

### Durable functions: checkpoint and replay

A durable function is a normal Lambda function created with `DurableConfig` (only at creation; an existing function cannot be converted) and wrapped by the Durable Execution SDK. Every `context.step()` writes a checkpoint with its result. A `context.wait()` ends the current invocation and Lambda re-invokes the function when the wait expires; the SDK then **replays** the handler from the top, returning stored results for completed steps instead of running them again. The durable execution can last up to one year, but each underlying invocation is still bounded by the function timeout of 30 minutes or less.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff

    inv1(["Invocation 1"]) --> s1["step charge<br/>runs, checkpoint"]
    s1 --> w["wait 3 days<br/>invocation ends,<br/>no compute billed"]
    w --> inv2(["Invocation 2<br/>replay from top"])
    inv2 --> r1["step charge<br/>result read from<br/>checkpoint"]
    r1 --> s2["step ship<br/>runs, checkpoint"]

    class inv1,inv2 io
    class s1,s2 train
    class w frozen
    class r1 mathOp
```

```python
from aws_durable_execution_sdk_python import DurableContext, durable_execution, durable_step
from aws_durable_execution_sdk_python.config import Duration

@durable_step
def charge(step_context, order_id):
    return payments.charge(order_id, idempotency_key=order_id)   # runs once; result checkpointed

@durable_step
def close_order(step_context, order_id, receipt):
    return orders.close(order_id, receipt["id"])

@durable_execution
def handler(event, context: DurableContext):
    receipt = context.step(charge(event["orderId"]))
    context.wait(Duration.from_seconds(3 * 86400))   # 3-day return window, not billed
    # BROKEN: datetime.now() or uuid4() here returns a new value on each replay
    return context.step(close_order(event["orderId"], receipt))
```

Four rules follow from replay. Code outside a step runs on every replay, so every side effect and every non-deterministic value (time, random, UUID) goes inside a step. Invoke a qualified ARN (version or alias): a paused execution resumes on the version it started on, while one started on `$LATEST` resumes on whatever code is deployed then and can fail replay. A synchronous invoke still waits at most 30 minutes, so long executions are started asynchronously (`--invocation-type Event`) and polled through the durable execution APIs. The role needs `AWSLambdaBasicDurableExecutionRolePolicy` for `lambda:CheckpointDurableExecution`. Durable functions support DLQs but not Lambda destinations.

<!-- clip replay-sends-the-email-twice -->

```hcl
resource "aws_lambda_function" "order_flow" {
  function_name = "order-flow"
  runtime       = "python3.14"
  timeout       = 60                 # per invocation; replays each get a fresh 60 s
  durable_config {
    execution_timeout = 604800       # 7 days for the whole durable execution, in seconds
    retention_period  = 7            # days the execution history is kept
  }
  # requires hashicorp/aws >= 6.25.0
}
```

### Lambda Managed Instances

Managed Instances run the function on current-generation EC2 instances inside your account, chosen through a **capacity provider** (VPC, instance requirements, scaling settings). Publishing a version launches three instances by default, for AZ resilience, and starts three execution environments before the version goes `ACTIVE`. Three things change. One environment serves many concurrent requests, so handler code must be thread-safe and must not keep per-request state in globals. Scaling is asynchronous on CPU utilization with no cold start per request, and absorbs traffic doubling within five minutes by default, so traffic that more than doubles within five minutes can be throttled while instances launch. Cost is the EC2 price plus a 15% management fee, with Savings Plans and Reserved Instances applying to the EC2 part only, and it does not scale to zero. Isolation is containers on Nitro instances, with the capacity provider as the security boundary, instead of Firecracker microVMs on a shared fleet.

### Response streaming and function URLs

A **function URL** (`https://<url-id>.lambda-url.<region>.on.aws`) is a dedicated HTTPS endpoint on `$LATEST` or an alias, with `AuthType` `AWS_IAM` or `NONE` and built-in CORS. It has no request throttling or API keys of its own; reserved concurrency is the throttle (maximum RPS is 10x reserved concurrency, and reserved concurrency 0 turns the URL off with HTTP 429). With `InvokeMode: RESPONSE_STREAM`, or through `InvokeWithResponseStream` and the API Gateway proxy integration, the function writes the body incrementally: up to 200 MB instead of 6 MB, the first 6 MB at uncapped bandwidth and the rest at 2 MBps, so a 200 MB response takes about 97 s after the first 6 MB. Node.js managed runtimes stream natively; Python needs a custom runtime or the Lambda Web Adapter. Function URLs cannot stream from inside a VPC, and a streaming function keeps running and billing if the client disconnects.

### Lambda extensions

An extension adds an agent to a function without a change to the handler. Typical uses are telemetry shipping, a local secrets cache, and security scanning.

| | Internal extension | External extension |
|---|---|---|
| Runs as | Code inside the runtime process | A separate process in the same environment |
| Added with | An environment variable or a wrapper script, such as `JAVA_TOOL_OPTIONS` | An executable in `/opt/extensions/`, from a layer or the container image |
| Language | The function's language | Any. A compiled binary is best, because it needs no second runtime |
| Runs after the handler returns | No | Yes |
| Time to clean up at shutdown | 500 ms | 2,000 ms |

An external extension registers once, then asks for the next event in a loop. That request blocks, and it is also the signal that the extension has finished its work:

```bash
#!/bin/bash
# /opt/extensions/flush-telemetry (must be executable)
API="http://${AWS_LAMBDA_RUNTIME_API}/2020-01-01/extension"

ID=$(curl -sS -D - -o /dev/null -X POST "$API/register" \
  -H "Lambda-Extension-Name: $(basename "$0")" \
  -d '{"events": ["INVOKE", "SHUTDOWN"]}' \
  | awk 'tolower($1) == "lambda-extension-identifier:" {print $2}' | tr -d '\r')

while true; do
  EVENT=$(curl -sS "$API/event/next" -H "Lambda-Extension-Identifier: $ID")
  /opt/bin/flush-buffer                       # your work, before the next /event/next call
  [[ "$EVENT" == *SHUTDOWN* ]] && exit 0
done
```

```mermaid
sequenceDiagram
    participant L as Lambda service
    participant X as External extension
    participant R as Runtime + handler
    X->>L: register (Extension init)
    Note over L,R: Runtime init and function init<br/>start after every extension registers
    L->>R: INVOKE
    L->>X: INVOKE
    R-->>L: response
    Note over L: The client gets the response here
    X->>X: flush telemetry
    X->>L: event/next
    Note over L,R: Billing stops, environment freezes
    L->>X: SHUTDOWN (2,000 ms, then SIGKILL)
```

*The client does not wait for the extension. The bill and the concurrency slot do.*

**The cost of the time after the response.** The invocation ends only when the runtime and every extension have asked for the next event. Take a function with a handler of 80 ms and an extension that flushes for 40 ms after each response:

```
  billed duration        80 ms + 40 ms = 120 ms            (+50%)
  concurrency at 500 rps 500 x 0.080 = 40  ->  500 x 0.120 = 60 environments
  timeout                covers handler + extensions together
```

CloudWatch reports this overhead as `PostRuntimeExtensionsDuration`. To lower it, buffer in the extension and flush every N invocations and at `SHUTDOWN`. The risk is lost data: the environment freezes between invocations, and a crash loses the buffer.

Four limits shape the design:

- A function can register at most 10 extensions.
- Extension files count toward the 250 MB unzipped limit of a zip function.
- Extensions share the function's memory, CPU, `/tmp`, and **IAM role**. A third-party extension can call everything that the function can, so review it like any other dependency.
- Extensions start before your code, so a slow one makes every cold start longer.

To receive logs and platform metrics inside an extension, subscribe with the **Telemetry API** (it supersedes the Logs API). On Lambda Managed Instances, an extension can register for `SHUTDOWN` only, because one environment serves many invocations at once.

### Cloudflare Workers: isolates instead of environments

Lambda gives each concurrent request its own microVM environment. Workers runs your code in a **V8 isolate**, the sandbox that a browser tab uses, and one process holds hundreds or thousands of them. Cloudflare states that an isolate starts about 100 times faster than a Node.js process in a container or VM. The code runs in the Cloudflare location that receives the request, so no Region is chosen.

| | AWS Lambda | Cloudflare Workers (Paid plan) |
|---|---|---|
| Isolation | Firecracker microVM | V8 isolate in a shared process |
| Runs in | One Region that you pick | Every Cloudflare location |
| Concurrency | 1 request per environment | Many requests per isolate |
| Memory | 128 MB to 10 GB | 128 MB per isolate, fixed |
| Time limit | 30 min of wall-clock time | 5 min of CPU time (default 30 s), no wall-clock limit for HTTP |
| Billed on | Wall-clock duration x memory, plus requests | CPU time, plus requests |
| Languages | Any, through a runtime or container | JavaScript, TypeScript, Python, and WebAssembly (for example from Rust) |
| State | DynamoDB, S3, ElastiCache | KV, Durable Objects, R2, D1 |

```jsonc
// wrangler.jsonc
{
  "name": "edge-auth",
  "main": "src/index.js",
  "compatibility_date": "2026-12-22",   // pins runtime behavior; change it on purpose
  "route": {"pattern": "example.com/api/*", "zone_name": "example.com"},
  "kv_namespaces": [{"binding": "SESSIONS", "id": "<KV_ID>"}],
  "limits": {"cpu_ms": 50}              // stops a runaway loop from running for 30 s
}
```

```javascript
// src/index.js
export default {
  async fetch(request, env, ctx) {
    const token = request.headers.get("Authorization");
    const user = token && (await env.SESSIONS.get(token, "json"));
    if (!user) return new Response("Unauthorized", { status: 401 });   // the origin sees no traffic

    const headers = new Headers(request.headers);
    headers.set("X-User-Id", user.id);
    const response = await fetch(new Request(request, { headers }));
    ctx.waitUntil(logRequest(user.id, response.status));   // up to 30 s after the response
    return response;
  },
};

async function logRequest(id, status) {
  await fetch("https://logs.example.com/ingest", {
    method: "POST",
    body: JSON.stringify({ id, status }),
  });
}
```

**CPU billing favors code that waits.** Take 100 million requests a month that each use 7 ms of CPU. The Workers bill is the same whether a request waits 20 ms or 2 s for a backend:

```
  Workers  subscription                                         $ 5.00
           requests  (100M - 10M included) x $0.30 / M          $27.00
           CPU       (700M ms - 30M included) x $0.02 / M ms    $13.40
                                                       total    $45.40

  Lambda, 128 MB, x86, us-east-1, 2 s duration, free tier ignored
           requests  100M x $0.20 / M                           $20.00
           compute   100M x 2 s x 0.125 GB = 25M GB-s
                     25M x $0.0000166667                       $416.67
                                                       total   $436.67
```

At a duration of 20 ms, the Lambda compute line falls to $4.17 and the total to $24.17, below Workers. The waiting time decides the comparison.

**State at the edge.** Workers KV is eventually consistent. A write can take 60 seconds or more to appear in other locations, so a revoked session token stays valid for that time. When one key needs strict order or an immediate read of the last write, use a **Durable Object**, a single instance that owns the state for one ID.

**When to choose it.** Workers fits authentication, redirects, header changes, A/B routing, and API aggregation close to the user. It does not fit jobs that need more than 128 MB, native binaries, or many round trips to a database in one Region. In the last case the code is near the user and far from its data, so each query crosses the distance again.

### Cold-start anatomy and mitigation

```text
Init phase (billed like handler time since 2025-08-01): runtime bootstrap + global/module-level code
  -> heavy SDK clients, large dependencies, VPC ENI attach all extend this
Mitigations:
  - keep package small; lazy-import infrequently used modules
  - reuse clients across invocations (define boto3 client at module scope)
  - provisioned concurrency for latency-critical sync paths
  - SnapStart on Java 11+, Python 3.12+, .NET 8+ (~10x faster cold start via Firecracker snapshot)
  - avoid unnecessary VPC attachment (modern Hyperplane ENIs reduced this penalty)
```

---

## 7. Real-World Examples

- **Netflix** uses Lambda extensively for event-driven operations — encoding triggers on S3 uploads, security automation, and ops tooling — rather than for the core streaming hot path.
- **Coca-Cola** rebuilt vending/loyalty backends on Lambda + API Gateway + DynamoDB, paying per transaction and scaling automatically to seasonal spikes, cutting infrastructure cost dramatically vs always-on servers.
- **iRobot** runs its IoT backend serverless (Lambda + IoT Core + DynamoDB) to handle millions of robots reporting intermittently — a textbook spiky, event-driven workload.
- **Step Functions for ETL/ML**: teams orchestrate multi-step data pipelines (validate -> transform -> load -> notify) as state machines, getting built-in retries, visual execution history, and per-step error handling instead of brittle function chains.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Compute model | FaaS (Lambda) | Containers/VMs | Spiky/event-driven vs steady high-throughput |
| Cold start | Scale to zero (cheap) | Provisioned concurrency (fast) | Cost vs tail latency |
| Orchestration | Chain functions manually | Step Functions state machine | Simplicity vs reliability/visibility |
| API front door | API Gateway (managed) | ALB + Lambda | Features (auth/throttle) vs cost at high volume |
| Event delivery | SQS (decoupled, DLQ) | Direct sync invoke | Resilience vs latency |
| Packaging | Zip (fast) | Container image (10 GB, custom) | Simplicity vs large deps/custom runtime |
| Vendor lock-in | Native FaaS | Knative (portable) | Managed convenience vs portability |
| Long workflow | Step Functions (ASL graph, 220+ service integrations) | Lambda durable functions (code, checkpoint/replay) | Visual, cross-service orchestration vs workflow logic kept in application code |
| Steady high volume | Lambda (default), per-request billing | Lambda Managed Instances, EC2 price + 15% | Scale to zero and burst vs no cold starts, multi-concurrency and EC2 discounts |
| HTTP front door | API Gateway | Function URL | Throttling, keys, custom domains vs one free endpoint with streaming |
| Where code runs | Regional FaaS (Lambda) | Edge isolates (Workers) | Memory, runtimes and nearness to data vs start time and nearness to users |
| Telemetry agent | External extension | Library in the handler | No code change and work after the response vs no added billed time |

---

## 9. When to Use / When NOT to Use

**Use serverless/FaaS when:** workloads are spiky, event-driven, or unpredictable; you want zero ops and pay-per-use; tasks are short and stateless (image processing, webhooks, cron jobs, glue code, ETL steps); or you're prototyping and want to move fast. It shines for "glue" between managed services.

**Reconsider when:** workloads are steady and high-throughput (a constantly busy service is often cheaper on reserved/containers — see [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md)); a single piece of work needs more than 30 minutes of continuous compute (durable functions cover long workflows that are mostly waiting) or needs persistent connections; you need predictable sub-10ms tail latency (cold starts hurt); or you require GPUs/specialized hardware. Very chatty, latency-sensitive microservices can suffer from cold starts and per-invocation overhead — containers on [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md) may fit better.

**Choosing FaaS vs the alternative:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["New workload"]) --> d1{"Steady,<br/>high-throughput?"}
    d1 -->|"yes"| containers["Reserved instances<br/>/ containers"]
    d1 -->|"no"| d2{"Needs persistent<br/>connections?"}
    d2 -->|"yes"| containers
    d2 -->|"no"| d4{"One run over<br/>30 min?"}
    d4 -->|"no"| d3{"Needs sub-10ms tail latency,<br/>or GPU/specialized HW?"}
    d4 -->|"yes"| d5{"Each compute burst<br/>under 30 min,<br/>rest is waiting?"}
    d5 -->|"yes"| durable(["Lambda durable<br/>functions"])
    d5 -->|"no"| containers
    d3 -->|"yes"| containers
    d3 -->|"no"| faas(["FaaS<br/>(Lambda / Cloud Run functions)"])

    class start io
    class d1,d2,d3,d4,d5 mathOp
    class containers base
    class faas,durable train
```

*A run longer than 30 minutes no longer rules Lambda out by itself: if the time is mostly waiting between short steps, durable functions hold it for up to a year. Each "reconsider" criterion becomes a gate a workload must clear before landing on FaaS: steady high-throughput load, work exceeding Lambda's 30-minute timeout or needing persistent connections, and sub-10ms tail latency or GPU needs all route to reserved instances/containers instead.*

---

## 10. Common Pitfalls

**Pitfall 1 — Treating a Lambda as a long-lived server (in-memory state, long tasks).**

```python
# BROKEN: accumulating state in memory and running a long job in one invocation
CACHE = {}                      # NOT durable: lost when the env is recycled; not shared across concurrent envs
def handler(event, context):
    CACHE[event["id"]] = event["data"]   # vanishes; different invocations hit different envs
    for item in range(10_000_000):       # may exceed the 30-min timeout -> killed mid-work
        slow_process(item)
```

```python
# FIX: externalize state; offload long work to Step Functions / batched async
import boto3
ddb = boto3.resource("dynamodb").Table("state")   # client reused across warm invocations
def handler(event, context):
    ddb.put_item(Item={"id": event["id"], "data": event["data"]})  # durable, shared
    # long work -> emit to SQS/Step Functions to process in bounded chunks
    boto3.client("stepfunctions").start_execution(stateMachineArn=ARN, input=event["body"])
```

**Pitfall 2 — Ignoring at-least-once delivery (duplicate processing).** SQS/Kinesis/EventBridge deliver at least once; a non-idempotent handler double-charges or double-inserts. FIX: dedupe on a stable key with a conditional write (see §6) or idempotency keys.

**Pitfall 3 — No DLQ on async/event sources.** Failures retry then silently vanish, losing data. FIX: configure a DLQ (SQS) with `maxReceiveCount` and alarm on its depth; replay after fixing the bug.

**Pitfall 4 — Runaway concurrency / recursive triggers.** A Lambda writing to the same S3 bucket/prefix that triggers it creates an infinite loop and a huge bill; or unbounded fan-out exhausts account concurrency (default 1000) and throttles everything. FIX: scope triggers to distinct prefixes, set reserved concurrency caps, and add concurrency alarms.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    lambda -->|"writes to"| s3prefix
    s3prefix -.->|"ObjectCreated<br/>re-triggers"| lambda
    lambda -->|"fan-out<br/>consumes"| pool["Account concurrency<br/>cap (1000 default)"]
    pool -->|"exhausted"| throttled(["Other functions<br/>throttled"])

    lambda@{ icon: "logos:aws-lambda", form: "square", label: "Lambda", pos: "b", h: 44 }
    s3prefix@{ icon: "logos:aws-s3", form: "square", label: "S3 prefix", pos: "b", h: 44 }

    class pool base
    class throttled lossN
```

*Writing to the same S3 prefix that triggers the function creates a self-sustaining loop (dotted edge); unbounded fan-out then exhausts the account's default 1000-concurrency cap and throttles every other function sharing it.*

**Pitfall 5: Request data in global scope on Workers.** One isolate serves many requests at the same time, so a global variable is shared between users. Lambda code moved to Workers often has this bug, because a default Lambda environment handles one request at a time.

<!-- clip global-variable-answers-with-the-other-user -->

```javascript
// BROKEN: request B overwrites currentUser while request A waits for the fetch.
let currentUser;
export default {
  async fetch(request, env) {
    currentUser = await lookup(request, env);
    const data = await fetch("https://api.example.com/data");
    return Response.json({ user: currentUser, data: await data.json() });   // may be B's user
  },
};
```

```javascript
// FIX: keep request data in local variables. Use global scope only for constants.
export default {
  async fetch(request, env) {
    const user = await lookup(request, env);
    const data = await fetch("https://api.example.com/data");
    return Response.json({ user, data: await data.json() });
  },
};
```

---

## 11. Technologies & Tools

| Tool/Service | Purpose |
|--------------|---------|
| AWS Lambda / Cloud Run functions / Azure Functions | FaaS |
| Knative | Kubernetes-native serverless ([kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md)) |
| API Gateway (HTTP/REST) / Cloud Endpoints | HTTP front door, auth, throttling |
| Step Functions / Workflows / Durable Functions | Stateful workflow orchestration |
| SQS / Pub/Sub / EventBridge | Event/message delivery ([../../hld/](../../hld/README.md)) |
| DynamoDB / Firestore | Serverless state store ([../../database/](../../database/README.md)) |
| AWS SAM / Serverless Framework | Serverless IaC/deploy ([infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md)) |
| Provisioned Concurrency / SnapStart | Cold-start mitigation |
| Lambda Powertools | Idempotency, tracing, structured logging |
| Lambda Extensions API / Telemetry API | Add an agent process and stream logs and platform events to it |
| Cloudflare Workers / Wrangler / Durable Objects | Edge functions on V8 isolates, their CLI, and single-instance state |

---

## 12. Interview Questions with Answers

**Q: A Lambda durable function sends two confirmation emails for one order after resuming from a wait. Why?**
**Short:** Replay re-runs the handler from the top; the email call sat outside `context.step`, so it ran again on replay instead of returning a checkpointed result.
After a `context.wait()` Lambda invokes the function again and the SDK replays the handler from the first line. Completed steps return their checkpointed results without running, but plain code between steps runs on every replay. An email sent outside a step therefore goes out once per replay, and a `datetime.now()` or `uuid4()` outside a step returns a different value each time, which can send the workflow down a different branch. Put every side effect and non-deterministic value inside a `context.step()`, keep the downstream call idempotent anyway (a step can retry), and invoke a published version or alias so a paused execution does not resume on changed code.

**Q: When would you choose Lambda durable functions over Step Functions?**
**Short:** When the workflow is application logic owned by one team and is easier as sequential code; Step Functions fits visual, cross-service orchestration with its 220+ native integrations.
Both persist workflow state, retry steps and wait without paying for compute. Durable functions keep the workflow inside one Lambda function in Node.js, Python, Java or .NET: steps, waits, callbacks and chained invokes are SDK calls, so the code is unit-testable and versioned with the function, and an execution can run up to one year. The cost is the replay discipline (deterministic code, side effects in steps) and the 30-minute ceiling per underlying invocation. Step Functions defines the graph in Amazon States Language or the visual designer, calls 220+ AWS services directly without a Lambda in between, and shows each state in the console, which suits workflows that span services and teams. A common split: Step Functions for the cross-service pipeline, durable functions for an order or agent loop inside one service.

**Q: What do Lambda Managed Instances change compared with default Lambda?**
**Short:** Functions run on EC2 instances in your account at the EC2 price plus 15%, one environment serves many concurrent requests, there are no per-request cold starts, and it does not scale to zero when idle.
A capacity provider defines the VPC and instance requirements; publishing a version launches three instances by default and three execution environments before the version is `ACTIVE`. Each environment handles multiple invocations at once, so globals become shared mutable state and the handler must be thread-safe. Scaling follows CPU utilization asynchronously and handles traffic doubling within about five minutes by default, so it suits steady, predictable volume, not sudden spikes. Billing is the instance price plus a 15% management fee; Savings Plans and Reserved Instances discount the EC2 part, which is what makes it cheaper than per-GB-second Lambda for a function that is busy all day.

**Q: How do you return a 50 MB report, or stream LLM tokens, from Lambda?**
**Short:** Use response streaming through a function URL with `RESPONSE_STREAM`, `InvokeWithResponseStream` or API Gateway; it allows 200 MB versus 6 MB buffered, uncapped for the first 6 MB then 2 MBps.
A buffered response is capped at 6 MB and the client sees nothing until the handler returns. With streaming the handler writes chunks as they are ready, so time to first byte drops to the first token and the payload limit rises to 200 MB. The first 6 MB stream at uncapped bandwidth and the rest at 2 MBps, so the remaining 44 MB of a 50 MB report takes about 22 s; past roughly 100 MB a presigned S3 URL is still faster for the client. Node.js managed runtimes support it natively; Python needs the Lambda Web Adapter or a custom runtime. Function URLs do not stream inside a VPC, and a disconnected client does not stop the function, so keep the timeout tight.

**Q: What is a cold start, what causes it, and how do you mitigate it?**
**Short:** A cold start is the added latency from initializing a fresh execution environment when no warm one exists, mitigated by small packages, reused clients, and provisioned concurrency.

A cold start is the added latency (~100ms-1s) when the platform must initialize a new execution environment — downloading code, starting the runtime, and running your init code — because no warm one is available. It's worsened by large deployment packages, heavy module-level initialization, and (historically) VPC ENI attachment. Mitigate by minimizing package size, reusing SDK clients at module scope, using provisioned concurrency for latency-critical synchronous paths, and SnapStart on Java, Python, or .NET; for truly latency-sensitive endpoints, keep instances warm.

**Q: Why must serverless functions be idempotent?**
**Short:** Event sources like SQS and Kinesis guarantee at-least-once delivery, so the same event can invoke a function twice, and a non-idempotent handler would double-process it.

Because event sources like SQS, Kinesis, and EventBridge guarantee at-least-once delivery, so the same event can invoke your function more than once. A non-idempotent handler would double-charge a card or double-insert a record. Make handlers idempotent by deduplicating on a stable key with a conditional write to DynamoDB or by using idempotency keys (e.g., Lambda Powertools), so reprocessing a duplicate is a no-op.

**Q: When is serverless the wrong choice?**
**Short:** Serverless is wrong for steady high-throughput workloads, tasks exceeding the timeout or needing persistent connections, single-digit-ms tail latency, or specialized hardware.

When the workload is steady and high-throughput, an always-on container or reserved instance is usually cheaper than per-invocation billing; when one piece of work needs more than 30 minutes of continuous compute (a long workflow that mostly waits fits durable functions) or needs persistent connections; when you need predictable single-digit-millisecond tail latency that cold starts violate; or when you need GPUs/specialized hardware. Serverless excels at spiky, event-driven, short, stateless work — not at constant heavy load or long-running stateful processes.

**Q: How does Lambda's memory setting affect performance and cost?**
**Short:** Lambda memory and CPU are coupled, so a CPU-bound function can run faster and sometimes cheaper at higher memory because it finishes sooner, not at the smallest setting.

Memory and CPU are coupled — increasing memory proportionally increases allocated vCPU, so a CPU-bound function can run faster (and sometimes cheaper) at higher memory because it finishes sooner. Billing is memory-GB times execution-milliseconds plus per-request, so the cost-optimal setting is found by tuning (e.g., AWS Lambda Power Tuning). Don't assume the smallest memory is cheapest; faster execution at higher memory can lower total cost.

**Q: What problem do Step Functions solve that plain function chaining doesn't?**
**Short:** Step Functions provide stateful orchestration — sequencing, branching, retries, and error catching — across stateless functions, unlike brittle hand-chained function calls.

Step Functions provide stateful orchestration — sequencing, branching, parallelism, retries with backoff, error catching, and timeouts — across multiple stateless, time-limited functions, with a durable execution history. Chaining functions that invoke or poll each other is brittle: there's no central state, retries and error handling are hand-rolled, and debugging is hard. Use a state machine for any multi-step workflow that needs reliability and visibility, like order processing or ETL.

**Q: How do you handle failures in an event-driven serverless pipeline?**
**Short:** Configure dead-letter queues with a `maxReceiveCount` so poison messages move off the queue after N failures instead of vanishing, and make handlers idempotent.

Configure dead-letter queues (DLQs) on async invocations and SQS event sources with a `maxReceiveCount` so poison messages move to the DLQ after N failed attempts instead of vanishing, and alarm on DLQ depth. Use partial batch failure reporting for SQS so one bad record doesn't fail the whole batch, and make handlers idempotent so retries are safe. After fixing the root cause, replay messages from the DLQ.

**Q: API Gateway vs ALB in front of Lambda — how do you choose?**
**Short:** API Gateway adds rich API management like throttling and authorizers for public APIs; an ALB is cheaper at very high volume but lacks API-management features.

API Gateway provides rich API features — request validation, throttling, API keys, usage plans, authorizers (JWT/IAM/Cognito), and caching — and is the default for public APIs, but costs more per request at high volume. An ALB invoking Lambda is cheaper at very high request volumes and integrates with existing VPC/WAF setups but lacks API-management features. Use API Gateway (HTTP API for lower cost) for managed public APIs and ALB-to-Lambda when you need cheap, high-volume routing alongside other targets.

**Q: What is the cheapest change that cuts a Lambda compute bill by a fifth, and what can break?**
**Short:** Switching the function to `arm64` (Graviton): compute is billed at $0.0000133334 per GB-s instead of $0.0000166667, 20% less, provided duration does not rise and native dependencies are rebuilt.
In us-east-1 the first pricing tier charges $0.0000166667 per GB-second on x86_64 and $0.0000133334 on arm64, so the same 100,000 GB-s costs $1.33 instead of $1.67; the $0.20 per million request charge is the same on both. The saving is real only if the function runs at least as fast on Graviton, so run the same benchmark or power-tuning pass on both architectures before switching. The thing that breaks is native code: a layer or package built only for x86_64 (a Python wheel with C extensions, a bundled binary) fails to load on `aarch64` until it is rebuilt or replaced, which is why the switch belongs in CI with a test invocation, not in a console toggle. Change it with `architectures = ["arm64"]` on the function and keep the x86 version published until the arm64 one has run in production.

**Q: A function has 10,000 of spare concurrency quota, yet a sudden spike still gets throttled. Why?**
**Short:** Lambda scales each function by at most 1,000 execution environments every 10 seconds, so a cold burst outruns the scaling rate long before it reaches the concurrency quota.
Concurrency quota caps how many environments may exist; the scaling rate caps how fast they can be created. Each function can add at most 1,000 execution environments every 10 seconds, so going from near zero to 5,000 concurrent requests takes roughly 40 to 50 seconds, and requests above the environments that exist so far are throttled (synchronous callers get a 429, asynchronous events are retried). Raising the account quota does nothing for this. The fixes are to keep environments warm ahead of a known spike with provisioned concurrency, to put a queue (SQS) in front so the burst is absorbed and drained at a controlled rate, or to smooth the client side. Load-test the burst shape you expect, not just the steady peak.

**Q: What is provisioned concurrency and when do you use it?**
**Short:** Provisioned concurrency keeps a set number of execution environments pre-initialized so requests never cold-start, used for latency-sensitive synchronous endpoints.

Provisioned concurrency keeps a configured number of execution environments initialized and ready, so requests hitting them incur no cold start. You use it for latency-sensitive synchronous endpoints (user-facing APIs) where the occasional ~500ms cold start is unacceptable, accepting that you pay for the warm capacity even when idle. Reserved concurrency, by contrast, caps maximum concurrency (and guarantees a floor) but doesn't pre-warm.

**Q: How does scale-to-zero work and what's the tradeoff?**
**Short:** Scale-to-zero destroys idle execution environments so you pay nothing when there are no events, at the cost of a cold start on the next request after a quiet period.

When there are no events, the platform destroys idle execution environments so you pay nothing for compute — ideal for intermittent workloads. The tradeoff is that the next request after a quiet period hits a cold start. Platforms like Cloud Run and Lambda let you set a minimum/provisioned instance count above zero to trade some cost for guaranteed warm capacity, balancing cost against tail latency.

**Q: What is Knative and why might you choose it over Lambda?**
**Short:** Knative brings scale-to-zero and request-driven autoscaling to your own Kubernetes cluster, chosen to avoid vendor lock-in at the cost of operating the cluster yourself.

Knative is a Kubernetes-based serverless framework that brings scale-to-zero, request-driven autoscaling, and eventing to your own cluster, so functions/containers run portably on any Kubernetes (any cloud or on-prem). You'd choose it to avoid vendor lock-in, to run serverless alongside existing Kubernetes workloads, or to meet on-prem/regulatory constraints — at the cost of operating the cluster yourself, which managed FaaS abstracts away.

**Q: How do you prevent a runaway Lambda from causing a huge bill or outage?**
**Short:** Cap a function's maximum concurrency with reserved concurrency, avoid recursive triggers, and alarm on concurrency and error rate, since the account default is shared.

Set reserved concurrency to cap a function's maximum concurrent executions, avoid recursive triggers (e.g., a function writing to the same S3 prefix that invokes it), and add CloudWatch alarms on concurrency, error rate, and DLQ depth. Account concurrency defaults to 1000 (soft), shared across functions, so one runaway function can throttle everything unless capped. Test fan-out behavior and put guardrails in before going to production.

**Q: How do you give a Lambda least-privilege access to other AWS services?**
**Short:** Give each function its own IAM execution role scoped to only the exact actions and resources it needs, never a broad role shared across many functions.

Each function gets its own IAM execution role with a policy scoped to exactly the actions and resources it needs — for example, `dynamodb:PutItem` on one table and `s3:GetObject` on one bucket prefix — and nothing more. Avoid sharing a broad role across many functions, because that widens the blast radius if one function is compromised. Use IAM Access Analyzer and per-function roles, and reference [secrets_management](../secrets_management/secrets_management.md) for any credentials the function needs.

**Q: What are Lambda's key hard limits, and how should they shape a design?**
**Short:** Lambda enforces a 30-minute timeout, a 6 MB sync payload, a 250 MB unzipped package (10 GB for containers), and a shared 1000 concurrent executions.

Lambda enforces a 30-minute max timeout, a 6 MB synchronous payload, a 250 MB unzipped deployment package (10 GB for container images), and a default 1000 concurrent executions per account. These push you toward short, stateless, small-footprint functions: a task needing more than 30 minutes of continuous compute belongs in a container, a long workflow of short steps belongs in Step Functions or durable functions, and a payload over 6MB should go through S3 with a presigned URL or, for responses up to 200 MB, response streaming. The 250MB package ceiling (or 10GB container image) forces lean dependencies, which directly reduces cold-start init time too. Design any Lambda-based system around these ceilings from the start rather than discovering them under production load.

**Q: How does a poison record on a Kinesis or DynamoDB stream differ from an SQS failure, and how do you handle it?**
**Short:** A poison record on an ordered stream blocks the whole shard from progressing, unlike SQS where one bad message is isolated and redriven independently.

A poison record on an ordered stream can block the entire shard from progressing, unlike SQS where one bad message is isolated and redriven to a DLQ independently. Kinesis and DynamoDB streams deliver ordered batches per shard, so if a single record repeatedly fails processing, Lambda keeps retrying that batch and no later record on the same shard is processed until it's resolved — a stuck shard, not just a stuck message. Handle it with a bounded retry count plus `BisectBatchOnFunctionError` to isolate the bad record, and an on-failure destination to remove it from the retry loop, or by catching and swallowing known-bad-record errors in the handler. Unlike SQS's per-message DLQ, stream poison-record handling has to account for ordering being blocked, not just one message being lost.

**Q: You add an observability extension to a Lambda function. Client latency does not change, but the bill and the concurrency go up. Why?**
**Short:** Lambda returns the response before the extension finishes, but the invocation stays open, billed and counted against concurrency until every extension asks for the next event.
Lambda sends the response to the client as soon as the runtime returns it, and the invoke phase continues until every external extension calls `/event/next`. That extra time is billed and holds the environment, so a 40 ms flush after an 80 ms handler raises both duration and concurrency by 50%. The metric `PostRuntimeExtensionsDuration` shows it. Flush in batches instead of on every invocation, and accept that a crash can lose the unflushed batch. Extensions also run during init, so measure the cold start again after you add one.

**Q: How do Cloudflare Workers avoid the cold starts that Lambda has, and what do you give up?**
**Short:** Workers starts a V8 isolate inside a running process instead of a microVM and runtime, and in return you get 128 MB of memory, no native binaries and a weaker isolation boundary.
Workers creates a V8 isolate inside a process that is already running, so there is no VM or language runtime to boot. The limits come from the same design: 128 MB per isolate, no arbitrary runtimes or native binaries, and isolation by V8 instead of by hardware virtualization. Billing also differs, because Workers charges CPU time and Lambda charges wall-clock duration. Choose Workers for short logic near the user, and Lambda for jobs that need memory, other runtimes, or a database in the same Region.

**Q: What is SnapStart, and how does it reduce Java cold starts?**
**Short:** SnapStart cuts Java cold starts roughly 10x by snapshotting an already-initialized environment and restoring from it, instead of rerunning JVM boot and module-level init.

SnapStart cuts Java cold starts roughly 10x by snapshotting an initialized execution environment and restoring from that snapshot instead of rerunning startup. A normal cold start pays for JVM boot plus all module-level init (class loading, connection pools, DI wiring), which is especially expensive for Java; SnapStart runs that init once when you publish a function version, takes an encrypted Firecracker snapshot of the initialized environment, and resumes new environments from that snapshot on subsequent cold starts. It covers Java 11 and later, Python 3.12 and later, and .NET 8 and later — Java sees the largest win because its init is the heaviest, and Java is also the one runtime where SnapStart carries no extra charge (Python and .NET add snapshot-caching and per-restore charges). The operational constraints matter: SnapStart works only on published versions and aliases, never on `$LATEST`, and it cannot be combined with provisioned concurrency, so you pick one or the other per function. Use it for functions with expensive init, but re-test any code that assumes fresh randomness or fresh connections on every cold start, since a restored snapshot reuses whatever the init phase produced.

**Q: When would you package a Lambda as a container image instead of a zip, and what's the tradeoff?**
**Short:** Package as a container image when large dependencies or custom runtimes need the 10 GB size ceiling, trading a heavier build pipeline and slower cold starts for that headroom.

Package as a container image when you need large dependencies, custom runtimes, or existing Docker tooling, since it raises the size ceiling to 10 GB versus 250 MB unzipped for a zip package. Container images let you reuse existing Dockerfiles and base images — useful for ML models or native libraries — and share the same ECR-based tooling as your other containerized services, at the cost of a heavier build/push pipeline and typically slower cold starts than a lean zip package. Zip packaging stays the default for simple functions because it's faster to build, deploy, and cold-start. Choose container images when dependency size or tooling consistency outweighs the cold-start and pipeline cost, not as a default.

---

## 13. Best Practices

- **Keep handlers stateless and idempotent**; externalize state to DynamoDB/S3/Redis.
- **Right-size memory** via power tuning — faster execution can be cheaper.
- **Always configure DLQs** on async/event sources and alarm on their depth.
- **Orchestrate multi-step work with Step Functions**, not hand-chained functions.
- **Mitigate cold starts** with small packages, reused clients, and provisioned concurrency on latency-critical paths.
- **One least-privilege role per function**; never a shared wildcard role.
- **Cap concurrency** (reserved) and add alarms to prevent runaway cost/throttling.
- **Use HTTP API over REST API** on API Gateway for lower cost/latency when you don't need REST-only features.
- **In durable functions, put every side effect and non-deterministic value inside a step,** and invoke a published version or alias.
- **Move a function that is busy all day to Lambda Managed Instances** only after making the handler thread-safe; keep spiky functions on default Lambda.
- **Measure extensions before you adopt them**: compare init duration, `PostRuntimeExtensionsDuration`, and memory with and without each one.
- **Keep edge functions free of request data in global scope**, and keep data that needs immediate consistency out of Workers KV.
- **Stream large or incremental responses** instead of buffering them; keep timeouts tight because a disconnected client does not stop a streaming function.

---

## 14. Case Study

### Scenario: A synchronous "do everything in one Lambda" API times out under load

A team built an order-submission endpoint as a single Lambda behind API Gateway: it validated the order, charged the card via a slow third-party API, reserved inventory, and emailed the customer — all synchronously in one invocation. Under a flash sale, the third-party charge API slowed to 8 seconds, invocations piled up, the function hit its 15-second timeout, customers were charged but got errors, and concurrency maxed out at 1000, throttling unrelated functions.

```python
# BROKEN: monolithic synchronous Lambda doing everything inline
def handler(event, context):
    validate(event)              # fast
    charge_card(event)           # slow 3rd-party (can take 8s+), no retry isolation
    reserve_inventory(event)     # if this fails after charge -> charged but no order
    send_email(event)            # blocks the response
    return {"statusCode": 200}   # times out under load; partial failures corrupt state
```

```json
// FIX: decompose into a Step Functions workflow; API just accepts + enqueues
// API Gateway -> tiny Lambda: validate + start execution, return 202 immediately
{
  "StartAt": "ChargePayment",
  "States": {
    "ChargePayment": {
      "Type": "Task", "Resource": "arn:...:charge",
      "Retry": [{"ErrorEquals": ["Transient"], "MaxAttempts": 4, "BackoffRate": 2.0, "IntervalSeconds": 2}],
      "Catch": [{"ErrorEquals": ["States.ALL"], "ResultPath": "$.error", "Next": "Refund"}],
      "Next": "ReserveAndNotify"
    },
    "ReserveAndNotify": {
      "Type": "Parallel",
      "Branches": [
        {"StartAt": "Reserve", "States": {"Reserve": {"Type": "Task", "Resource": "arn:...:reserve", "End": true}}},
        {"StartAt": "Email",   "States": {
          "Email":   {"Type": "Task", "Resource": "arn:...:email",
                      "Catch": [{"ErrorEquals": ["States.ALL"], "Next": "NoEmail"}], "End": true},
          "NoEmail": {"Type": "Pass", "End": true}}}
      ],
      "Catch": [{"ErrorEquals": ["States.ALL"], "ResultPath": "$.error", "Next": "Refund"}],
      "End": true
    },
    "Refund": {"Type": "Task", "Resource": "arn:...:refund", "End": true}
  }
}
```

The redesign split the monolith: API Gateway invokes a tiny Lambda that validates and starts a Step Functions execution, returning `202 Accepted` instantly. The state machine handles the charge with retries/backoff, and reserves inventory and emails in parallel. When the charge or the reservation fails, a `Catch` starts the refund, so a customer who was charged gets the money back when there is no order. `ResultPath` keeps the input next to the error, so the refund still knows the order; without it the error replaces the whole input. The result of the charge function becomes the next input, so that function must return the order ID too. The refund does nothing when no charge exists, and a failed email does not cancel the order. Each task got its own least-privilege role, idempotency keys deduplicated retries, and reserved concurrency capped the charge function so it couldn't starve others.

**Outcome:** the API responded in ~50ms instead of timing out, the slow third-party call no longer blocked users, partial failures were handled by compensation instead of corrupting state, and the throttling cascade disappeared because concurrency was capped per function. The lesson: **keep the synchronous path tiny, push multi-step and slow work into an orchestrated, idempotent, durable workflow.**

**Discussion questions:**
1. Why did doing everything synchronously in one Lambda cause both correctness (charged-but-no-order) and availability (throttling) failures?
2. How does the Step Functions retry/catch/compensate model prevent the "charged but no order" bug?
3. When would you use SQS + worker Lambdas instead of Step Functions for this workflow?

---

**Cross-references:** [cloud_fundamentals_and_aws](../cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) (Lambda IAM roles, VPC), [gcp_and_azure_essentials](../gcp_and_azure_essentials/gcp_and_azure_essentials.md) (Cloud Run functions/Cloud Run/Azure Functions equivalents), [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md) (per-invocation vs always-on cost), [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md) (Knative on K8s), [../../hld/](../../hld/README.md) (event-driven/messaging patterns), [../../database/](../../database/README.md) (DynamoDB as serverless state), [secrets_management](../secrets_management/secrets_management.md) (function secrets).
