# Continuous Profiling

> Phase 6 - Observability & SRE · Difficulty: Advanced · Follows [Distributed Tracing & OpenTelemetry](../observability_tracing_and_otel/observability_tracing_and_otel.md)

> **Version anchor (2026-12-06).** **Grafana Pyroscope v2.5.1** (2026-12-03) is current. Pyroscope 2.0 (announced 2026-04-21) added the v2 storage architecture (`distributor`, `segment-writer`, `metastore`, `compaction-worker`, `query-frontend`, `query-backend`), selected with `-architecture.storage` (`v1`, `v1-v2-dual` default, or `v2`). **Parca v0.30.0** (2026-11-06) and **Parca Agent v0.52.0** (2026-11-23). **Grafana Alloy v1.22.0** (2026-11-13): `pyroscope.ebpf` defaults to 19 Hz and a 15 s `collect_interval`, `pyroscope.scrape` to a 15 s `scrape_interval`, `pyroscope.java` to 100 Hz with async-profiler. The **OpenTelemetry Profiles** signal is in **public alpha** (March 2026), Collector support starts at **v0.148.0**, the current Collector release is **v0.166.0** (2026-11-24), and the eBPF profiler ships as the `otelcol-ebpf-profiler` distribution, which needs **Linux 5.10 or later**. **async-profiler 4.6** (2026-10-19), **py-spy 0.4.4** (2026-11-19).

Metrics say a service uses 400 vCPU. Traces say one request spent 180 ms inside the service. Neither says which function burned the CPU. A **continuous profiler** answers that question for every process in the fleet, all the time, at an overhead low enough to leave on in production. This page is the operator's view: how to run the profiler fleet, what it costs, how to link it to traces, and how to turn a flame graph into a smaller bill or a fixed regression.

---

## 1. Concept Overview

**Continuous profiling** is low-frequency statistical sampling of stack traces from every production process, stored as a time series of profiles that you can query by service, version, node, pod and time range. It is the fourth observability signal next to metrics, logs and traces.

| Signal | Answers | Unit | Cost driver |
|--------|---------|------|-------------|
| Metrics | Is something wrong, and how much? | Numeric time series | Series cardinality |
| Logs | What happened at this moment? | Event record | Bytes ingested |
| Traces | Where did this request spend its time across services? | Span tree | Spans kept after sampling |
| **Profiles** | **Which code paths use the CPU, memory, locks or wall time?** | **Aggregated stack samples** | **Unique stacks, label sets, retention** |

**Profile types you will meet.**

| Type | What a sample means | Typical source |
|------|--------------------|----------------|
| CPU (on-CPU) | A thread was running on a CPU when the timer fired | `perf_event` via eBPF, Go `runtime/pprof`, async-profiler `cpu`, py-spy |
| Wall-clock | A thread existed at the tick, running or waiting | async-profiler `wall`, Go `fgprof`, py-spy with `--idle` |
| Off-CPU | A thread was blocked (I/O, lock, sleep) and for how long | eBPF scheduler tracepoints |
| Allocations | Bytes or objects allocated by a stack | Go `allocs`, async-profiler `alloc`, JFR |
| Heap in use | Live bytes held by a stack at snapshot time | Go `heap`, JFR old-object sampling |
| Lock / mutex | Time a stack waited on a contended lock | Go `mutex`, async-profiler `lock` |
| Block | Time goroutines blocked on channels or sync primitives | Go `block` |
| Goroutines / threads | How many exist and where they are parked | Go `goroutine` |

**Boundaries.** The sampling theory (safepoint bias, flame-graph construction, the differential-flame-graph algorithm) is taught in [`hld` continuous profiling](../../hld/observability/continuous_profiling.md). One-shot profiling of a single process with `pprof`, `perf` and async-profiler is in [`backend` performance profiling](../../backend/performance_profiling/performance_profiling.md), and Go's profiler internals are in [`go` profiling and tracing](../../go/profiling_and_tracing/profiling_and_tracing.md). The OTel Profiles **wire format** and its stability status are in the [OpenTelemetry deep dive](../observability_tracing_and_otel/opentelemetry_deep_dive.md). The eBPF kernel mechanism (verifier, maps, CO-RE) is in [Runtime Security and eBPF Observability](../runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md). This page owns the **practice**: agents, deployment, storage, linking, cost, and the workflow that uses the data.

---

## 2. Intuition

> **One-line analogy**: A profiler is a photographer who takes a picture of every CPU 19 times a second and writes down which function was on screen. One photo tells you nothing. A million photos, sorted by function, tell you exactly where the time goes.

**Mental model.** A CPU profile is a histogram over stack traces. Each sample increments the count of one stack. The width of a frame in a flame graph is its share of all samples. Low frequency is fine because the fleet produces enormous numbers of samples: 100 replicas on 4 cores at 19 Hz make 7,600 samples every second.

**Why it matters.** Three questions come up every week in a platform team, and only a profiler answers them cheaply:
1. A deploy raised CPU by 15%. Which change did it?
2. The compute bill grew 30% with flat traffic. Which code paths grew?
3. A p99 latency spike has no slow downstream span. What was the process doing?

**Key insight.** Ad hoc profiling needs you to predict the problem, reproduce it, and attach a tool in time. Continuous profiling already has the data for the incident that happened at 03:12 last Tuesday. It turns profiling from an investigation you start into a query you run.

---

## 3. Core Principles

1. **Sample, never trace every call.** A timer interrupt captures the current stack. Overhead is set by sample rate, not by call rate.
2. **Aggregate to get precision.** Error falls with the square root of sample count. Low per-process frequency plus fleet-wide aggregation gives accurate shares.
3. **Choose frequencies that do not align with periodic work.** Parca samples at 19 Hz because 19 is prime, and `perf` users pick 99 Hz instead of 100 Hz for the same reason.
4. **Label with the dimensions you deploy by.** `service_name`, `version` (or commit), `namespace`, `pod`, `node`, `region`. Never a per-request value.
5. **Symbols are part of the pipeline.** A stack of hex addresses is useless. Plan symbol tables, debug info or `debuginfod` the same way you plan the agent.
6. **CPU time is not latency.** A request that waits on a lock or the network uses no CPU. Use wall-clock or off-CPU profiles for latency questions.
7. **Compare like with like.** A diff between two time windows is valid only when load and traffic mix are similar. Normalize per request or compare canary against baseline at the same moment.
8. **Budget the overhead in writing.** Put the agent's CPU and memory limits in the DaemonSet and track them as a cost line.
9. **Link signals by ID, not by timestamp.** Join a span to its profile with `span_id` and `trace_id` labels, not by "same second, same pod".

---

## 4. Types / Architectures / Strategies

### 4.1 Collection strategies

| Strategy | How it works | Code change | Languages | Gives you | Watch out for |
|----------|--------------|-------------|-----------|-----------|---------------|
| **eBPF whole-system agent** | DaemonSet attaches a `perf_event` program per CPU, unwinds kernel and user stacks in the kernel | None | Native (C/C++, Rust, Zig, Go), HotSpot JVM, Python, Ruby, PHP, Node.js/V8, Perl, .NET, Erlang (OTel profiler list) | CPU profiles for every process on the node, including ones you did not write | Privileged pod, kernel version floor, CPU only for most agents |
| **Pull (scrape)** | Collector scrapes `/debug/pprof/*` on each pod, like Prometheus | Expose the endpoint | Go first, any language that serves pprof | CPU, allocs, heap, goroutine, mutex, block | Endpoint security, a scrape timeout shorter than the CPU window |
| **Push (language SDK)** | In-process library profiles and uploads every few seconds | Add the SDK and config | Go, Java, Python, Ruby, .NET, Node.js, Rust (Pyroscope SDKs) | Richest profile types, span labels, custom tags | One dependency per service, version drift |
| **Runtime attach** | Collector attaches a profiler to a running VM (`pyroscope.java` loads async-profiler) | None | Java | CPU, alloc, lock from async-profiler | Needs host PID namespace and extra capabilities |
| **Managed agent** | Vendor agent per host or per process | Agent install | Vendor-specific | Hosted storage and UI | Price per host or per GB, lock-in |

### 4.2 Backends

| Backend | Model | Storage | Notes |
|---------|-------|---------|-------|
| Grafana Pyroscope | OSS, horizontally scaled | Object storage (v2 writes each profile once) | Grafana integration, span profiles, OTLP profiles ingestion in 2.0 |
| Parca | OSS, single binary or scaled | Columnar store | 19 Hz eBPF agent, debuginfo upload with `parca-debuginfo` |
| Polar Signals Cloud | Hosted Parca | Managed | Same agent as Parca |
| Grafana Cloud Profiles | Hosted Pyroscope | Managed | Same SDKs and Alloy components |
| Datadog Continuous Profiler | Commercial | Managed | Agent-based, linked to APM traces |
| Elastic Universal Profiling | Commercial | Elasticsearch | Elastic donated its agent to OpenTelemetry, where it became `opentelemetry-ebpf-profiler` |
| Google Cloud Profiler | Managed (GCP) | Managed | Samples one instance per deployment per minute (§7) |

### 4.3 Where profiling runs

| Placement | Purpose | Sample source | Retention |
|-----------|---------|---------------|-----------|
| Production, always on | Cost attribution, regressions, incident forensics | eBPF agent + SDK for extra types | 7-30 days typical |
| Canary | Compare new version against baseline under the same traffic | Same as production, `version` label | Life of the rollout |
| CI benchmark | Catch regressions before merge | `go test -cpuprofile`, JMH with async-profiler | Per build artifact |
| Load test | Find the bottleneck at target load | Same agents as production | Per test run |

---

## 5. Architecture Diagrams

### 5.1 The profiling pipeline on Kubernetes

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph NODE["Each node"]
        direction TB
        PODS("App pods<br/>Go, Java, Python") --> EBPF("eBPF unwinder<br/>19 Hz per CPU")
        PODS --> PPROF("/debug/pprof<br/>admin port")
        SDK("Push SDK<br/>span labels")
    end
    EBPF --> ALLOY("Alloy DaemonSet<br/>relabel, k8s metadata")
    PPROF -->|"scrape 15s"| ALLOY
    ALLOY --> DIST("distributor")
    SDK --> DIST
    DIST --> SW("segment-writer<br/>groups by service")
    SW --> OBJ[("Object storage<br/>single copy")]
    SW --> META("metastore<br/>Raft index")
    META --> CW("compaction-worker<br/>merge segments")
    CW --> OBJ
    QF("query-frontend") --> QB("query-backend<br/>parallel reads")
    QB --> OBJ
    QB --> META
    GRAF("Grafana<br/>flame graph, diff") --> QF

    class PODS,SDK io
    class EBPF,PPROF req
    class ALLOY mathOp
    class DIST,SW,CW,QF,QB base
    class OBJ frozen
    class META base
    class GRAF train
```

The metastore is the only stateful component in Pyroscope v2. Segment-writers keep no local disk, write small segments to object storage, and register them in the metastore index. Compaction-workers merge segments into larger blocks on the metastore's schedule, and the metastore also enforces retention. If the metastore is down, segment-writers park metadata in a dead-letter area in object storage and the metastore replays it later.

### 5.2 From timer tick to flame graph

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    T("perf timer<br/>every 52.6 ms") --> U("Unwind stack<br/>kernel + user")
    U --> H("Hash stack<br/>count in BPF map")
    H --> R("Agent reads map<br/>every 15 s")
    R --> S("Symbolize<br/>gopclntab, symtab")
    S --> L("Attach labels<br/>service, pod, version")
    L --> P("pprof or OTLP<br/>profile")
    P --> Q("Store, merge<br/>by label set")
    Q --> F(["Flame graph<br/>width = share"])

    class T io
    class U,H req
    class R,L mathOp
    class S mathOp
    class P,Q base
    class F train
```

At 19 Hz the gap between two samples on one CPU is 1000 / 19 = 52.6 ms. The kernel program counts each stack in a map, so the agent ships one count per unique stack, not one record per sample. That is why the wire volume is much smaller than "samples per second" suggests.

The clip shows the same path for a profiler that samples at 100 Hz, so its clock ticks every 10 ms.

<!-- clip stacks-become-a-flame-graph -->

### 5.3 Trace-to-profile link

```mermaid
sequenceDiagram
    participant C as Client
    participant S as checkout pod
    participant T as Tracer (OTel SDK)
    participant P as Profiler (pprof labels)
    participant B as Tempo + Pyroscope
    C->>S: POST /checkout
    S->>T: start root span (span_id=ab12)
    T->>P: set pprof labels span_id=ab12, trace_id=9f3c
    Note over S,P: CPU samples taken during the span carry the labels
    T->>T: set span attribute<br/>pyroscope.profile.id<br/>= ab12
    S-->>C: 200 OK
    T->>B: export span
    P->>B: upload profile with labeled samples
    B->>B: Grafana joins span to samples on span_id
```

By default the Go integration (`grafana/otel-profiling-go`) labels only the local root span, and descendants inherit the root's `span_id`. `ScopeAllSpans` labels every span and raises label cardinality a lot.

### 5.4 Why low frequency is accurate at fleet scale

```
share of CPU in function f: p = 2%       standard error = sqrt(p(1-p)/n)

one core, one minute      n =       1,140  ->  SE = 0.41 pp   |##########            | +/-21% of p
one pod (4 cores), 1 min  n =       4,560  ->  SE = 0.21 pp   |#####                 | +/-10% of p
100 pods, one minute      n =     456,000  ->  SE = 0.02 pp   |#                     | +/-1% of p
100 pods, one hour        n =  27,360,000  ->  SE = 0.003 pp  |                      | +/-0.13% of p
```

*Relative error of a 2% function share at 19 Hz. Aggregating across replicas and time does what a high sample rate on one process would do, at a fraction of the overhead.*

---

## 6. How It Works - Detailed Mechanics

### 6.1 Sampling and precision math

A CPU sample is a Bernoulli trial: the stack contains function `f` or it does not. With `n` samples and true share `p`, the observed share has standard error `sqrt(p(1-p)/n)`.

```
rate             = 19 Hz per busy CPU
one core, 60 s   : n = 19 x 60                   = 1,140
                   SE = sqrt(0.02 x 0.98 / 1140) = 0.00415   -> 2% +/- 0.41 pp
100 pods x 4 cores x 60 s at full load
                 : n = 19 x 400 x 60             = 456,000
                   SE = sqrt(0.0196 / 456000)    = 0.000207  -> 2% +/- 0.02 pp
```

Two consequences for operators:
- **Per-pod views are noisy.** A 2% function on one core over one minute reads anywhere from about 1.2% to 2.8% (two standard errors). Do not page on a single pod's profile.
- **Idle CPUs produce no CPU samples.** At 40% average utilization a 16 vCPU node produces about 16 x 19 x 0.4 = 122 samples per second, not 304. Sample count, and therefore precision and storage, follows load.

**Short spans.** Go's profiler samples at 100 Hz, so one sample covers 10 ms of CPU time. A span that uses 3 ms of CPU gets 0.3 samples on average, so most such spans show no profile at all. Span profiles answer "what do requests to this endpoint spend CPU on" by aggregating thousands of spans, not "what did this one 3 ms request do".

<!-- clip short-span-slips-between-samples -->

### 6.2 The eBPF agent on Kubernetes

The eBPF agent runs once per node and sees every process. Grafana Alloy's `pyroscope.ebpf` embeds Grafana's fork of the OpenTelemetry eBPF profiler. It needs root in the host PID namespace.

```yaml
# DaemonSet excerpt for Alloy with pyroscope.ebpf, least-privilege variant.
apiVersion: apps/v1
kind: DaemonSet
metadata: {name: alloy-profiles, namespace: profiling}
spec:
  selector: {matchLabels: {app: alloy-profiles}}
  template:
    metadata: {labels: {app: alloy-profiles}}
    spec:
      hostPID: true
      serviceAccountName: alloy-profiles
      containers:
        - name: alloy
          image: grafana/alloy:v1.22.0
          args: [run, /etc/alloy/config.alloy]
          env:
            - name: HOSTNAME
              valueFrom: {fieldRef: {fieldPath: spec.nodeName}}
          securityContext:
            runAsUser: 0
            capabilities:
              add: [BPF, PERFMON, SYS_PTRACE, CHECKPOINT_RESTORE, SYS_RESOURCE, DAC_READ_SEARCH, SYSLOG]
          resources:
            requests: {cpu: 100m, memory: 256Mi}
            limits: {memory: 512Mi}
          volumeMounts:
            - {name: tracing, mountPath: /sys/kernel/tracing, readOnly: true}
            - {name: config, mountPath: /etc/alloy}
      volumes:
        - {name: tracing, hostPath: {path: /sys/kernel/tracing}}
        - {name: config, configMap: {name: alloy-profiles}}
```

`CHECKPOINT_RESTORE` needs kernel 5.9 or later. On older kernels the documented fallback is `SYS_ADMIN`. The simplest option is `privileged: true`, which the docs also allow. Either way, the `profiling` namespace must carry the Pod Security Admission label `pod-security.kubernetes.io/enforce: privileged`, because `baseline` forbids `hostPID` and added capabilities beyond its allow list.

```alloy
// Discover only the pods on this node. Without the field selector,
// every agent keeps a watch on every pod in the cluster.
discovery.kubernetes "local_pods" {
  role = "pod"
  selectors {
    role  = "pod"
    field = "spec.nodeName=" + sys.env("HOSTNAME")
  }
}

discovery.relabel "profiles" {
  targets = discovery.kubernetes.local_pods.targets
  rule {
    source_labels = ["__meta_kubernetes_namespace", "__meta_kubernetes_pod_container_name"]
    separator     = "/"
    target_label  = "service_name"
  }
  rule {
    source_labels = ["__meta_kubernetes_pod_label_app_kubernetes_io_version"]
    target_label  = "version"
  }
}

pyroscope.ebpf "default" {
  targets     = discovery.relabel.profiles.output
  forward_to  = [pyroscope.write.backend.receiver]
  sample_rate = 19        // default; per logical CPU
}

pyroscope.write "backend" {
  endpoint { url = "http://pyroscope-distributor.profiling.svc:4040" }
}
```

### 6.3 Pull: scraping pprof endpoints

Go services already serve `net/http/pprof`. Alloy's `pyroscope.scrape` pulls them on a 15 s `scrape_interval` with a 10 s `scrape_timeout`.

| Profile | Path | Default in `pyroscope.scrape` |
|---------|------|-------------------------------|
| `process_cpu` | `/debug/pprof/profile` | On, delta (Alloy sends `seconds` = interval minus 1 = 14) |
| `memory` | `/debug/pprof/allocs` | On |
| `goroutine` | `/debug/pprof/goroutine` | On |
| `block` | `/debug/pprof/block` | On (empty unless the app sets a block rate) |
| `mutex` | `/debug/pprof/mutex` | On (empty unless the app sets a mutex fraction) |
| `fgprof` | `/debug/fgprof` | Off (wall-clock for Go) |
| `godeltaprof_*` | `/debug/pprof/delta_heap`, `delta_block`, `delta_mutex` | Off (the target computes the delta) |

Go's allocation, mutex and block profiles are cumulative since process start, so they grow for the life of the process. `godeltaprof` computes the delta inside the process and keeps uploads small. Go's heap sampler records one sample per 512 KiB allocated on average (`runtime.MemProfileRate` default), and the block and mutex profilers are off until the program calls `runtime.SetBlockProfileRate` or `runtime.SetMutexProfileFraction`.

```go
// Serve pprof on an admin port that the Service does not expose.
package main

import (
	"net/http"
	_ "net/http/pprof" // registers /debug/pprof/* on http.DefaultServeMux
	"runtime"
)

func main() {
	runtime.SetMutexProfileFraction(100) // 1 in 100 contention events
	runtime.SetBlockProfileRate(10_000)  // 1 sample per 10 us blocked
	go func() { _ = http.ListenAndServe(":6060", nil) }() // admin port, open only to Alloy
	appMux := http.NewServeMux()
	// ... register application handlers on appMux, never on DefaultServeMux
	_ = http.ListenAndServe(":8080", appMux)
}
```

The admin port `:6060` serves only `http.DefaultServeMux`, where the pprof handlers live. A NetworkPolicy opens it to the Alloy pods only, and no Service or Ingress exposes it. Binding to `127.0.0.1` would be safer still but also blocks the scrape, so it suits only a sidecar collector.

### 6.4 Push: SDK with span labels

```go
package main

import (
	"runtime"

	"github.com/grafana/pyroscope-go"
	otelpyroscope "github.com/grafana/otel-profiling-go"
	"go.opentelemetry.io/otel"
)

func main() {
	tp := initTracer() // your OTel TracerProvider
	otel.SetTracerProvider(otelpyroscope.NewTracerProvider(tp))

	// Without these two rates the mutex and block profiles below stay empty.
	runtime.SetMutexProfileFraction(100)
	runtime.SetBlockProfileRate(10_000)

	_, err := pyroscope.Start(pyroscope.Config{
		ApplicationName: "shop.checkout",
		ServerAddress:   "http://pyroscope-distributor.profiling.svc:4040",
		Tags:            map[string]string{"version": buildVersion, "region": "us-east-1"},
		ProfileTypes: []pyroscope.ProfileType{
			pyroscope.ProfileCPU, pyroscope.ProfileAllocSpace, pyroscope.ProfileInuseSpace,
			pyroscope.ProfileGoroutines, pyroscope.ProfileMutexDuration, pyroscope.ProfileBlockDuration,
		},
	})
	if err != nil {
		panic(err)
	}
	// ... run the server
}
```

The wrapper sets pprof labels `trace_id` and `span_id` on the local root span and the span attribute `pyroscope.profile.id`. Grafana's "Traces to profiles" link uses that attribute. Presence of the attribute does not prove the span has samples (§6.1). Only CPU profiling is fully supported by the Go integration.

### 6.5 Symbolization

| Binary | Where names come from | Failure mode |
|--------|----------------------|--------------|
| Go | `.gopclntab`, which `-ldflags="-s -w"` does not remove | Rare. Go stacks symbolize on the node |
| C, C++, Rust | `.symtab`, `.dynsym`, or DWARF in a separate debug file | Stripped release binary shows hex addresses |
| JVM (JIT code) | The agent reads HotSpot structures (eBPF) or JVMTI (async-profiler) | `perf` alone shows `[unknown]` without a perf map |
| Python, Ruby, Node.js | The eBPF agent reads interpreter state | Unsupported interpreter versions show only native frames |

For native code, keep a debug file per build and serve it. Parca accepts uploads with `parca-debuginfo`. Pyroscope's eBPF component locates separate debug files with the GDB separate-debug-file algorithm. A public `debuginfod` server covers distribution packages. Key the files by GNU build ID so that every version symbolizes correctly.

**Unwinding.** Frame-pointer unwinding walks the `rbp` chain and is cheap, but code built with `-fomit-frame-pointer` breaks the chain. Fedora 38 turned on `-fno-omit-frame-pointer` by default, and Ubuntu 24.04 LTS turned on frame pointers for 64-bit platforms (with exceptions such as the Python interpreter, where the cost was high). Canonical estimated the overhead as typically under 1%. The OpenTelemetry eBPF profiler does not depend on them: it unwinds native code from `.eh_frame` data and profiles system libraries without frame pointers and without debug symbols on the host. Go enables frame pointers on amd64 and arm64 by default.

### 6.6 Labels and cardinality

Every unique label set is a separate profile series in the backend.

```
good labels  : service_name(200) x version(3 live) x namespace(1 per service) x pod(10 avg)
               x profile types(6)
             = 200 x 3 x 10 x 6                         = 36,000 series
bad label    : add http_path with 400 distinct paths per service
             = 36,000 x 400                              = 14,400,000 series
```

Rules: label with deploy dimensions (`service_name`, `version`, `namespace`, `pod`, `node`, `region`). Put request-level detail in span profiles through `span_id`, which the backend treats specially, and keep it at root-span scope. Avoid dynamic span names that embed URLs or SQL. The Pyroscope docs warn that they degrade performance.

### 6.7 Overhead budget

| Source | Stated figure | What it means |
|--------|---------------|---------------|
| OpenTelemetry eBPF profiler README | Upper limits in testing: 1% CPU, 250 MB memory | Ceiling for the agent, typically far below |
| Google Cloud Profiler docs | Under 5% during collection, commonly under 0.5% averaged over time and replicas | One instance per deployment profiled for about 10 s per minute |
| Ubuntu frame-pointer change | Typically under 1% | Cost of keeping frame pointers in compiled code |

```
fleet: 500 nodes x 16 vCPU x 64 GiB
agent CPU ceiling     = 1% x 16 vCPU          = 0.16 vCPU per node   -> 80 vCPU fleet-wide
agent memory ceiling  = 250 MB / 64 GiB       = 0.36% of node memory -> 125 GB fleet-wide
DaemonSet request     = 100m CPU, 256 Mi      -> 50 vCPU, 125 GiB reserved fleet-wide
```

Set the request near measured use and the memory limit above the agent's peak. A CPU limit on the agent causes CFS throttling, which delays map reads and can drop samples when the map fills.

### 6.8 Storage and retention math

Profiles are compressed and deduplicated per unique stack, so size depends on code shape. Measure bytes per profile from your own ingest before planning. The numbers below use an **assumed** 50 KB per node per 15 s window to show the method.

```
profiles per node per day = 86,400 / 15                    = 5,760
fleet profiles per day    = 500 x 5,760                    = 2,880,000
ingest per day (assumed)  = 2,880,000 x 50 KB              = 144 GB
30-day retention          = 144 GB x 30                    = 4.32 TB before compaction
```

Pyroscope v1 wrote each profile three times through replicated ingesters. v2 writes it once to object storage, and Grafana reports symbol storage down by up to 95% in its own production after co-locating each service's profiles. Retention is the main cost lever: 7 days for full resolution is enough for regression work, and a longer retention of downsampled or per-service aggregates covers quarterly cost reviews.

### 6.9 Turning a profile into money

```
service:  shop.checkout, 400 vCPU at peak, autoscaled on CPU
profile:  encoding/json.Marshal + reflect = 12% of CPU samples
fix:      generated marshaller removes 50% of that cost
saved     = 400 x 0.12 x 0.50                  = 24 vCPU
in nodes  = 24 / 16 vCPU                       = 1.5 nodes at peak
```

The math holds only if the service is CPU-bound and scales on CPU. If replicas are set by memory or by a fixed count, the saved CPU becomes idle headroom, not a smaller bill. Check the HPA metric before you claim savings in a FinOps review ([cloud cost optimization and FinOps](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md)).

### 6.10 Regression workflow

1. Tag every profile with `version` from the pod label `app.kubernetes.io/version`.
2. During a canary, query `service_name="shop.checkout"` split by `version`, for the same window.
3. Normalize: divide CPU samples by requests served in the window to get CPU per request.
4. Open the diff flame graph (baseline vs canary). Red frames grew, green frames shrank.
5. Gate the rollout on CPU per request. A canary analysis step can read a recording rule built from the profiler or from `container_cpu_usage_seconds_total` divided by request rate.
6. Keep the diff link in the rollback ticket.

### 6.11 OpenTelemetry Profiles

The OTel Profiles signal entered public alpha in March 2026. The data model stores each unique call stack once, normalizes other entities into dictionary tables, supports aggregated and timestamped samples, and can carry `trace_id` and `span_id`. pprof converts to OTLP Profiles and back without loss through a translator in the Collector contrib repository. A conformance tool, `profcheck`, validates exports. The OTLP/HTTP path is `/v1development/profiles`.

```yaml
# Collector v0.166 pipeline for OTLP profiles. Start the Collector with
# --feature-gates=service.profilesSupport, or the profiles pipeline is rejected.
receivers:
  otlp:
    protocols:
      grpc: {endpoint: 0.0.0.0:4317}
processors:
  k8s_attributes: {}      # profiles support is at development stability
  batch: {}
exporters:
  otlp_grpc/pyroscope:    # the old type name `otlp` is deprecated
    endpoint: pyroscope-distributor.profiling.svc:4040
    tls: {insecure: true}
service:
  pipelines:
    profiles:
      receivers: [otlp]
      processors: [k8s_attributes, batch]
      exporters: [otlp_grpc/pyroscope]
```

Two names changed in recent Collector releases: the OTLP gRPC exporter type is `otlp_grpc`, and the Kubernetes attributes processor is `k8s_attributes`. The old names still load as deprecated aliases.

The SIG states that the alpha "should not be used for critical production workloads". Treat OTLP profiles as a transport to evaluate, keep a pprof-based path in production, and pin the Collector version because the format can still change.

### 6.12 Security of the profiling plane

- **The eBPF agent is a node-level privileged workload.** Run it in a dedicated namespace, pin its image by digest, and restrict who can edit its ConfigMap. Anyone who controls it can read memory layouts of every process.
- **`/debug/pprof` is an attack surface.** The CPU endpoint costs CPU for the requested `seconds`, heap profiles reveal code structure, and `cmdline` reveals flags. Never expose it through a Service, Ingress or the public port.
- **Profiles contain function names and file paths, not request payloads.** Labels can leak data if someone adds a user ID or email as a tag. Review tag code like log code.
- **Tenancy.** Pyroscope is multi-tenant through the `X-Scope-OrgID` header. Give each team a tenant only when you need separate limits or access. Otherwise, one tenant with `service_name` access control is simpler.

---

## 7. Real-World Examples

- **Google-Wide Profiling (GWP).** Ren, Tune, Shi, Rus and Hundt, *IEEE Micro* 2010, describe continuous profiling across Google's data centers "with negligible overhead", used for fleet-wide performance analysis and for measuring how well applications fit specific hardware platforms.
- **Google Cloud Profiler.** Each minute, for each deployment and each profile type, the backend selects one agent to capture a profile, usually for 10 s. Over a 10-minute window you get about 10 profiles. The docs give overhead as under 5% during collection and commonly under 0.5% averaged over time and replicas. This is the same "sample the fleet, not every process" idea as §6.1.
- **Grafana Pyroscope 2.0.** Grafana rebuilt the storage layer to write each profile once to object storage instead of three times, and reports symbol storage reduced by up to 95% in its production environment. Grafana Cloud Profiles had processed 19.5 PB of profiling data at the time of the release coverage.
- **Elastic's agent donation.** Elastic donated its eBPF profiling agent to OpenTelemetry. It is now the reference `opentelemetry-ebpf-profiler`, runs as a Collector receiver, and ships as the `otelcol-ebpf-profiler` distribution.
- **Parca's 19 Hz choice.** The Parca design docs state that the agent samples at 19 Hz per logical CPU because 19 is prime, which avoids collisions with periodic activity on the machine.
- **Distribution frame pointers.** Fedora 38 and Ubuntu 24.04 LTS both turned on frame pointers by default so that profilers get full native stacks. Red Hat's own analysis notes that frame pointers alone do not solve every unwinding case.

Related designs: [Design an Observability Platform](../case_studies/design_observability_platform.md) for where profiles sit next to metrics, logs and traces, and [`backend` design a continuous performance platform](../../backend/case_studies/design_continuous_performance_platform/design_continuous_performance_platform.md) for the regression-detection side.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Collection | eBPF DaemonSet | Language SDK | Coverage with no code change vs richer types and span labels |
| Profile types | CPU only | CPU + alloc + lock + wall | Simplicity vs answering latency and memory questions |
| Sample rate | 19 Hz | 97-100 Hz | Overhead and storage vs per-pod precision |
| Pull vs push | Scrape pprof | SDK upload | Central config vs per-service dependency |
| Backend | Self-hosted Pyroscope or Parca | Vendor SaaS | Object-storage cost and ops time vs per-host price |
| Retention | 7 days | 30-90 days | Storage vs quarter-over-quarter comparison |
| Span profiles | Root span only | All spans | Cardinality vs per-span detail |
| Native symbols | Ship debug files | Keep symbols in binaries | Smaller images vs simpler pipeline |
| Privilege | `privileged: true` | Explicit capabilities | Simplicity vs least privilege, kernel-dependent |
| OTLP profiles | Adopt now | Wait for beta | Vendor-neutral path vs alpha format churn |
| Regression gate | Profile diff in canary | Benchmark in CI | Real traffic vs earlier feedback |

---

## 9. When to Use / When NOT to Use

**Use continuous profiling when:**
- Compute spend is a top-five cost line and nobody can name the functions behind it.
- A service autoscales on CPU, so every CPU percent saved removes replicas.
- Deploys regularly change CPU or memory and the team finds out from the bill.
- You run many languages and want one view without per-service work (eBPF).
- Latency incidents end with "no slow span, the process was just slow".

**Do not, or not yet:**
- A handful of services on fixed-size VMs with low utilization. Ad hoc `pprof` or async-profiler during an incident is enough.
- Kernels older than the agent's floor (5.10 for the OTel eBPF profiler) and no way to run privileged pods. Use SDK push instead.
- Managed runtimes where you cannot run a DaemonSet (some serverless platforms). Use the vendor's profiler or an in-process SDK.
- As a replacement for tracing. A profile shows where CPU goes inside one process, not which downstream call was slow.
- To debug a single slow request of a few milliseconds. The sample count is too low (§6.1). Use a trace and, for Go, the execution tracer ([execution tracer and flight recorder](../../go/profiling_and_tracing/execution_tracer_and_flight_recorder.md)).

---

## 10. Common Pitfalls

**Pitfall 1: Stripped native binaries.** A Rust payments gateway built with `strip = true` showed flame graphs of hex addresses for six months. Nobody used the profiler, so nobody noticed.

```toml
# BROKEN: release profile strips all symbols; the profiler cannot name frames.
[profile.release]
strip = true
debug = false
```

```toml
# FIX: build with line tables inside the binary. CI uploads them before it strips.
[profile.release]
debug = "line-tables-only"
strip = "none"
```

```bash
# CI steps after the build. The order matters: a stripped file has no debug info to upload.
readelf -n target/release/gateway      # must print a build ID, the key of the upload
parca-debuginfo upload --store-address=parca.profiling.svc:7070 target/release/gateway
strip --strip-debug target/release/gateway    # ship this copy: same build ID, symbol table kept
```

**Pitfall 2: Reading CPU profiles to explain latency.** A p99 spike from 120 ms to 900 ms showed no change in the CPU flame graph. The requests waited on a connection pool, which uses no CPU. Use wall-clock or off-CPU profiles and the pool metrics. CPU profiles answer "what costs compute", not "what makes requests slow".

<!-- clip camera-misses-the-waiting -->

**Pitfall 3: CFS throttling looks like nothing.** A pod with `limits.cpu: 2` was throttled 40% of periods. Its CPU profile looked normal because a throttled thread is not running, so it produces no CPU samples. Check `container_cpu_cfs_throttled_periods_total` next to the profile. See [Kubernetes scheduling and autoscaling](../kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md).

**Pitfall 4: A request path as a profile label.**

```go
// BROKEN: per-request tag creates one series per path and per user.
pyroscope.TagWrapper(ctx, pyroscope.Labels("path", r.URL.Path, "user", userID), func(ctx context.Context) {
	handle(ctx, w, r)
})
```

```go
// FIX: tag with the route template, a bounded set; leave per-request detail to span_id.
pyroscope.TagWrapper(ctx, pyroscope.Labels("route", routeTemplate), func(ctx context.Context) {
	handle(ctx, w, r)
})
```

**Pitfall 5: Diffing two different loads.** An engineer compared Monday 10:00 with Sunday 03:00 and found JSON encoding up 300%. Traffic was 6x higher on Monday. Compare CPU per request, or compare canary and baseline in the same window.

**Pitfall 6: The agent blocked by Pod Security Admission.** The DaemonSet showed `DESIRED 500, CURRENT 0`. The DaemonSet's `FailedCreate` events said `violates PodSecurity "baseline:latest": host namespaces (hostPID=true)`. Put the agent in its own namespace labeled `enforce: privileged`, and do not relax the label on application namespaces.

**Pitfall 7: Every agent watching every pod.** Five hundred Alloy pods each ran a cluster-wide pod watch, and API server watch traffic grew with node count times pod churn. Add the `spec.nodeName` field selector (§6.2).

**Pitfall 8: `/debug/pprof` on the public port.** A service registered pprof on `http.DefaultServeMux`, which also served the public API. An external scanner found `/debug/pprof/profile?seconds=60` and ran it in a loop. Serve application routes on their own mux and pprof on an admin port behind a NetworkPolicy.

**Pitfall 9: Cumulative profiles uploaded raw.** A long-running Go process uploaded its full `allocs` profile every 15 s. The profile had grown to several MB because Go's allocation profile is cumulative since start. Use delta profiles (`godeltaprof`, or Alloy's delta mode).

**Pitfall 10: Building on the alpha signal.** A team replaced its pprof path with OTLP profiles and a Collector upgrade changed the message shape. Keep pprof in production until the signal reaches beta. Pin the Collector.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|------|------|-------|
| Grafana Pyroscope | Profile database | v2 storage on object storage, span profiles, OTLP profiles ingestion |
| Grafana Alloy | Collector | `pyroscope.ebpf`, `pyroscope.scrape`, `pyroscope.java`, `pyroscope.write` |
| Parca / Parca Agent | Profile database and eBPF agent | 19 Hz default, `parca-debuginfo` upload |
| OpenTelemetry eBPF profiler | Reference whole-system profiler | Collector receiver, `otelcol-ebpf-profiler`, Linux 5.10+ |
| OpenTelemetry Collector | Pipeline | `profiles` pipelines behind `service.profilesSupport`, `k8s_attributes`, pprof receiver (alpha) |
| `runtime/pprof` / `net/http/pprof` | In-process profiles | 100 Hz CPU, 512 KiB heap sample rate |
| `godeltaprof` | Delta heap, mutex, block for Go | Small uploads from long-running processes |
| `grafana/otel-profiling-go` | Span labels for Go | Root-span scope by default |
| async-profiler | JVM profiler | CPU, wall, alloc, lock without safepoint bias |
| py-spy | Python sampling profiler | 100 samples/s default, attaches without code change |
| `perf` / bpftrace | Ad hoc kernel-level profiling | See [`backend` off-CPU and eBPF analysis](../../backend/off_cpu_and_ebpf_analysis/off_cpu_and_ebpf_analysis.md) |
| Datadog, Elastic, Polar Signals, Grafana Cloud | Hosted backends | Compare on price per host or per GB and retention |
| Google Cloud Profiler | GCP managed profiler | One sampled instance per deployment per minute |
| `debuginfod` | Debug-info server | Symbolize distribution packages by build ID |

---

## 12. Interview Questions with Answers

**Q: Why can a profiler that samples only 19 times per second give accurate results?**
**Short:** Precision depends on total samples, and a fleet aggregated over time produces hundreds of thousands per minute, so a low per-CPU rate still gives tight error bars at low overhead.
The observed share of a function has standard error `sqrt(p(1-p)/n)`. For a 2% function on one core over one minute, `n` is 1,140 and the error is about 0.41 percentage points, which is noisy. Across 100 pods with 4 busy cores the same minute gives 456,000 samples and an error of about 0.02 points. Low frequency keeps per-process overhead small, and aggregation buys back the precision. The practical rule is to read fleet or service views, not a single pod over a single minute.

**Q: Why do profilers sample at 19, 97 or 99 Hz instead of 20 or 100 Hz?**
**Short:** A prime or off-round rate avoids sampling in lockstep with periodic work such as 10 ms timers, which would over- or under-count the code that runs on that schedule.
If a job wakes every 10 ms and the profiler ticks every 10 ms, every sample can land in the same phase of the job's cycle, so its share is badly wrong. Parca's design docs say the agent uses 19 Hz because 19 is prime, and `perf` users pick 99 Hz for the same reason. The defaults in Alloy's `pyroscope.ebpf` and Parca Agent are both 19 Hz. Language SDKs often use 100 Hz because the runtime's own profiler is fixed there, which is acceptable because they sample per thread CPU time rather than wall time.

**Q: A flame graph shows hex addresses instead of function names. What went wrong and how do you fix it?**
**Short:** The binary has no symbols the agent can read, usually a stripped C, C++ or Rust release build; upload the debug info before you strip the binary, keyed by build ID.
Go binaries rarely have this problem because `.gopclntab` survives `-ldflags="-s -w"`. Native code built with `strip = true` or `strip --strip-all` removes `.symtab` and DWARF. Build with debug info, upload it with `parca-debuginfo` before you strip the binary that ships, or place it where the agent's separate-debug-file lookup finds it. For distribution packages, point at a `debuginfod` server. Make the upload a CI step so that every deployed version symbolizes without manual work.

**Q: Does a CPU profile explain a slow p99?**
**Short:** Usually not: a request waiting on a lock, a pool, disk or the network uses no CPU, so it produces no CPU samples; use wall-clock or off-CPU profiles with traces.
CPU profiles answer "what costs compute". Latency is often time spent blocked. Wall-clock profiling (async-profiler `wall`, Go `fgprof`) samples threads whether they run or wait, and eBPF off-CPU profiling records blocked time per stack. CFS throttling is another blind spot, because a throttled thread is not running and the CPU profile looks normal. Start latency work from the trace, then use a wall-clock or off-CPU profile for the process the trace points at.

**Q: How do you link a trace span to the profile samples taken during it?**
**Short:** The tracer sets pprof labels `span_id` and `trace_id` while the span is active and adds the span attribute `pyroscope.profile.id`, so the UI joins span to samples by ID.
With `grafana/otel-profiling-go`, you wrap the OTel `TracerProvider`. The wrapper labels the local root span by default, and descendant spans inherit the root's labels through pprof context propagation. Grafana's "Traces to profiles" link reads `pyroscope.profile.id`. Labeling every span is possible with `ScopeAllSpans` but raises cardinality a lot. Never join by timestamp and pod, because many concurrent requests share both.

**Q: Why does a span carry `pyroscope.profile.id` but show no profile data?**
**Short:** The span used less CPU than one sample interval, so no sample landed in it; at 100 Hz one sample covers 10 ms of CPU, and a 3 ms span gets 0.3 samples on average.
The attribute marks spans that can have a profile, not spans that do. Short spans are the normal case in a microservice, so span profiles are useful in aggregate: select all spans of one endpoint over an hour and read the combined samples. For a single short request, a trace plus a runtime execution trace is the right tool.

**Q: When do you choose an eBPF agent and when a language SDK?**
**Short:** eBPF gives every process on the node a CPU profile with no code change; SDKs add allocation, lock, heap and span-linked profiles but need a dependency in each service.
Run the eBPF DaemonSet as the baseline because it covers third-party software, sidecars and services nobody wants to touch. Add the SDK, or a pprof scrape, to the services where memory, contention or trace links matter. The eBPF path needs a privileged or capability-heavy pod and a kernel at or above the agent's floor (5.10 for the OTel profiler). The SDK path works on platforms where you cannot run a DaemonSet.

**Q: What privileges does an eBPF profiler need on Kubernetes, and how do you contain it?**
**Short:** Root in the host PID namespace plus BPF, PERFMON, SYS_PTRACE and related capabilities, or privileged mode; contain it in a dedicated privileged namespace with a pinned image and tight RBAC.
Alloy's docs list BPF, PERFMON, SYS_PTRACE, CHECKPOINT_RESTORE (kernel 5.9 or later, otherwise SYS_ADMIN), SYS_RESOURCE, DAC_READ_SEARCH and SYSLOG, and a read-only mount of `/sys/kernel/tracing`. Pod Security Admission `baseline` rejects `hostPID`, so the agent's namespace needs `enforce: privileged` while application namespaces keep `restricted`. Pin the image by digest and limit who can change its config. The agent can read every process on the node, so treat it like a security agent.

**Q: What is the state of the OpenTelemetry Profiles signal, and should you build on it?**
**Short:** It entered public alpha in March 2026 with Collector support from v0.148.0, and the SIG says not to use it for critical production workloads, so evaluate it but keep pprof in production.
The alpha brings a pprof-compatible data model with deduplicated stacks and dictionary tables, lossless pprof round-trip conversion, the `profcheck` conformance tool, and the eBPF profiler as a Collector receiver. The OTLP path is `/v1development/profiles`, which signals the status. Pin the Collector version if you test it, and plan for message changes before beta.

**Q: What overhead should you budget for continuous profiling?**
**Short:** Budget around 1% CPU and a few hundred MB per node for an eBPF agent, the OTel profiler's stated testing ceiling, and confirm it with the agent's own resource metrics.
The OTel eBPF profiler README gives 1% CPU and 250 MB memory as upper limits in testing. Google Cloud Profiler reports under 5% during collection and commonly under 0.5% averaged, because it profiles one instance per deployment per minute. For 500 nodes of 16 vCPU, the ceiling is 80 vCPU fleet-wide. Set requests near measured use, avoid a CPU limit on the agent, and report the cost next to what the profiler saved.

**Q: Why did Linux distributions turn frame pointers back on, and does an eBPF profiler need them?**
**Short:** Fedora 38 and Ubuntu 24.04 restored frame pointers so profilers get cheap, complete native stacks; the OTel eBPF profiler unwinds from `.eh_frame` and does not need them.
Compilers omitted frame pointers for decades to free a register, which broke cheap stack walking. Canonical estimated the cost of restoring them as typically under 1% and kept exceptions such as the Python interpreter. `perf` with frame-pointer unwinding benefits directly. The OTel profiler profiles system libraries without frame pointers and without debug symbols on the host, which is one reason it suits fleets with mixed build flags. Go has frame pointers on amd64 and arm64 by default.

**Q: What causes cardinality explosions in a profiling backend?**
**Short:** Labels with unbounded values, such as request path, user ID or per-span IDs on every span, because each unique label set becomes its own profile series.
Two hundred services, three live versions, ten pods each and six profile types make 36,000 series. Adding a 400-value `http_path` multiplies that to 14.4 million. Use route templates, not raw paths. Keep span IDs at root-span scope, and avoid dynamic span names that embed URLs or SQL. Review profiling tags in code review the same way you review metric labels.

**Q: How do you find which change caused a CPU regression after a deploy?**
**Short:** Label profiles with `version`, compare canary and baseline over the same window as CPU per request, and read the differential flame graph for frames that grew.
Comparing two different times mixes the code change with a load change. Same-window canary comparison removes that. Normalize by requests served, because more traffic means more samples. The diff flame graph colors grown frames red and shrunk frames green. Gate the rollout on CPU per request and attach the diff link to the rollback or fix ticket.

**Q: How does Pyroscope 2.0's storage differ from v1?**
**Short:** v2 drops replicated in-memory ingesters and writes each profile once to object storage through diskless segment-writers, with a Raft metastore as the only stateful component.
v1 was built on Cortex patterns and wrote each profile three times. In v2, distributors route profiles to segment-writers that co-locate one service's data, which deduplicates symbols. The metastore keeps the block index, schedules compaction and enforces retention. Stateless compaction-workers merge segments, and stateless query-backends read object storage in parallel. Grafana reports up to 95% less symbol storage in its own production. The `-architecture.storage` flag defaults to `v1-v2-dual` for migration.

**Q: How do you profile memory growth in a Go service continuously?**
**Short:** Collect heap in-use and allocation profiles as deltas with `godeltaprof` or Alloy's delta mode, and compare in-use bytes per stack across hours, not single snapshots.
Go's heap sampler records one sample per 512 KiB allocated on average. The `allocs` profile is cumulative since process start, so raw uploads grow without bound. Delta profiles show what changed in each window. A leak shows as a stack whose in-use bytes rise across many windows while allocation rate stays flat. Goroutine profiles catch the other common leak, goroutines parked forever on a channel.

**Q: Why is exposing `/debug/pprof` on the public port dangerous?**
**Short:** The CPU endpoint costs CPU for as many seconds as the caller asks, and the other endpoints reveal code structure and command-line flags, so it is a DoS and information-leak surface.
Importing `net/http/pprof` registers handlers on `http.DefaultServeMux`. If the public server uses the default mux, the profiler is public. Serve application routes on their own mux and pprof on an admin port that only the collector can reach through a NetworkPolicy. Never route it through a Service or Ingress.

**Q: How does CPU throttling show up in a CPU profile?**
**Short:** It does not: a throttled thread is not running, so it produces no samples, and the profile looks normal while latency suffers; check the CFS throttling counters alongside the profile.
`container_cpu_cfs_throttled_periods_total` divided by `container_cpu_cfs_periods_total` gives the throttled share. A pod near its CPU limit with high throttling needs a higher limit or no CPU limit, not code changes. Wall-clock profiles show the time as waiting. This is a common false lead: an engineer looks for a hot function that does not exist.

**Q: How do you turn a profile finding into a cost saving you can defend?**
**Short:** Multiply the service's CPU by the function's share and the fix's reduction, then confirm the service scales on CPU, because saved CPU only shrinks the bill if replicas drop.
A 400 vCPU service where JSON encoding is 12% of samples, halved by a generated marshaller, saves 400 x 0.12 x 0.5 = 24 vCPU, or 1.5 nodes of 16 vCPU. If the HPA scales on memory or replicas are fixed, the CPU becomes idle headroom. Report the saving after the HPA has settled, from node count or cost data, not from the profile.

**Q: Where should continuous profiling run besides production?**
**Short:** In canaries for same-traffic version comparison, in load tests to find the bottleneck at target load, and in CI benchmarks to catch regressions before merge.
Production profiles find what real traffic exercises. Canary profiles split by `version` give the cleanest regression signal. Load-test profiles show which function saturates first at the target rate ([performance and load testing](../performance_and_load_testing/performance_and_load_testing.md)). CI benchmarks with `go test -cpuprofile` or JMH plus async-profiler catch hot-loop regressions early but miss production data shapes. Use all three. They answer different questions.

**Q: When is continuous profiling not worth running?**
**Short:** When compute is a small cost, services run on fixed low-utilization capacity, or you cannot meet the agent's kernel and privilege needs and have no SDK path.
The value comes from CPU-scaled services, frequent deploys and a compute bill large enough to care about. A few services on fixed VMs at 15% CPU gain little that ad hoc `pprof` during an incident would not give. Old kernels below 5.10 or platforms that forbid privileged pods rule out the eBPF agent. Profiling also never replaces tracing for cross-service latency.

**Q: What sampling approach does Google Cloud Profiler use, and why is it a useful model?**
**Short:** Each minute it profiles one instance per deployment and profile type for about 10 seconds, so overhead is under 5% during collection and commonly under 0.5% averaged.
Over a 10-minute window you get about 10 profiles spread across instances with random timing. The approach trades per-instance coverage for low fleet overhead and still converges on accurate service-level profiles. It shows that "continuous" means "always collecting somewhere", not "every process at every moment". Self-hosted agents can copy the idea by sampling a subset of pods for expensive profile types such as wall-clock or allocation.

**Q: How do you keep the profiling backend's own cost under control?**
**Short:** Measure bytes per profile from real ingest, cut label cardinality, set retention by use (7 days full resolution covers regression work), and store on object storage.
Size depends on unique stacks, so measure before you plan. At an assumed 50 KB per node per 15 s, 500 nodes produce 144 GB a day and 4.32 TB over 30 days before compaction. Pyroscope v2 removed the 3x replication of v1. Drop profile types nobody reads, and keep long retention only for per-service aggregates used in quarterly cost reviews.

---

## 13. Best Practices

- Run an eBPF agent as the baseline on every node. Add SDKs or pprof scrapes where memory, locks or trace links matter.
- Label every profile with `service_name`, `version`, `namespace`, `pod`, `node` and `region`. Ban per-request labels in code review.
- Derive `service_name` the same way as in metrics and traces, so one query works across all four signals.
- Put the agent in its own namespace with `enforce: privileged`, a digest-pinned image, a memory limit, and no CPU limit.
- Use the `spec.nodeName` field selector on pod discovery in every DaemonSet collector.
- Upload native debug info from CI, keyed by build ID. Check that a sample of services symbolizes after each release.
- Serve pprof on an admin port behind a NetworkPolicy, never on the public mux.
- Use delta profiles for Go allocation, mutex and block data.
- Compare canary and baseline in the same window, as CPU per request.
- Pair CPU profiles with throttling metrics and wall-clock profiles for latency work.
- Keep 7 days at full resolution. Keep longer, coarser data only where a cost review reads it.
- Report profiler cost (agent CPU, storage) next to the savings it found every quarter.
- Evaluate OTLP profiles in a staging pipeline with a pinned Collector. Keep pprof in production until beta.

---

## 14. Case Study

### Scenario: A checkout release adds 18% CPU and nobody can say why

An e-commerce company runs `shop.checkout` (Go) on EKS. It autoscales on CPU at 65% target and peaks at 400 vCPU. Release 4.12 raised peak CPU to 472 vCPU with flat traffic. The numbers are illustrative; the mechanisms are documented behavior. The platform team had a Pyroscope cluster, but checkout profiles showed only native frames from a sidecar, the Alloy DaemonSet was crash-looping on half the nodes, and the backend's series count had grown about 400-fold.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph BAD["Before: profiler present, unusable"]
        direction LR
        B1("Alloy with cluster-wide<br/>pod watch") --> B2(["OOMKilled at 256Mi<br/>half the nodes"])
        B3("SDK tag path + user") --> B4(["Series x400<br/>queries time out"])
        B5("No version label") --> B6(["Cannot split<br/>4.11 vs 4.12"])
    end
    subgraph GOOD["After: node-local, bounded, versioned"]
        direction LR
        G1("Field selector<br/>spec.nodeName") --> G2("Route label<br/>version label")
        G2 --> G3("Canary diff<br/>CPU per request")
        G3 --> G4(["Regex compile<br/>in hot path found"])
    end

    class B1,B3,B5 io
    class B2,B4,B6 lossN
    class G1,G2 req
    class G3 mathOp
    class G4 train
```

```alloy
// BROKEN: cluster-wide discovery on every node, no version label.
discovery.kubernetes "pods" {
  role = "pod"
}

pyroscope.ebpf "default" {
  targets    = discovery.kubernetes.pods.targets
  forward_to = [pyroscope.write.backend.receiver]
}
```

```go
// BROKEN: per-request tags in the checkout handler.
pyroscope.TagWrapper(ctx, pyroscope.Labels("path", r.URL.Path, "user", claims.UserID), func(ctx context.Context) {
	checkout(ctx, w, r)
})
```

```alloy
// FIX: node-local discovery, service and version labels from pod metadata.
discovery.kubernetes "local_pods" {
  role = "pod"
  selectors {
    role  = "pod"
    field = "spec.nodeName=" + sys.env("HOSTNAME")
  }
}

discovery.relabel "profiles" {
  targets = discovery.kubernetes.local_pods.targets
  rule {
    source_labels = ["__meta_kubernetes_namespace", "__meta_kubernetes_pod_container_name"]
    separator     = "/"
    target_label  = "service_name"
  }
  rule {
    source_labels = ["__meta_kubernetes_pod_label_app_kubernetes_io_version"]
    target_label  = "version"
  }
}

pyroscope.ebpf "default" {
  targets    = discovery.relabel.profiles.output
  forward_to = [pyroscope.write.backend.receiver]
}
```

```go
// FIX: bounded route label; per-request detail goes to span profiles.
pyroscope.TagWrapper(ctx, pyroscope.Labels("route", "/v1/checkout"), func(ctx context.Context) {
	checkout(ctx, w, r)
})
```

The canary diff (4.12 against 4.11, same hour, CPU per request) showed `regexp.MustCompile` at 13% of 4.12's samples, called inside the per-item price validation. Release 4.12 had moved a package-level compiled pattern into the function. The fix moved it back to a package variable.

```go
// BROKEN in 4.12: compiles the pattern for every cart item.
func validSKU(s string) bool {
	return regexp.MustCompile(`^[A-Z]{3}-\d{6}$`).MatchString(s)
}

// FIX: compile once at package init.
var skuPattern = regexp.MustCompile(`^[A-Z]{3}-\d{6}$`)

func validSKU(s string) bool { return skuPattern.MatchString(s) }
```

**Outcome metrics (illustrative):**

| Metric | Before | After |
|--------|--------|-------|
| Alloy pods running | 250 of 500 (OOMKilled) | 500 of 500 |
| Profile series in backend | about 14.4 million | 36,000 |
| Peak checkout CPU | 472 vCPU | 410 vCPU |
| Checkout nodes at peak (16 vCPU at 65% target) | 46 | 40 |
| Time from release to root cause | 9 days (found by the bill) | 40 minutes on the next regression |
| `regexp.MustCompile` share of samples | 13% | under 0.1% |

### Where the numbers come from

```
added CPU            = 472 - 400                         = 72 vCPU  (+18%)
regex share          = 0.13 x 472                        = 61.4 vCPU
CPU after fix        = 472 - 61.4                        = 410.6 vCPU  (~410)
nodes before         = ceil(472 / (16 x 0.65)) = ceil(45.4) = 46
nodes after          = ceil(410 / (16 x 0.65)) = ceil(39.4) = 40
series (bounded)     = 200 x 3 x 10 x 6                   = 36,000
series (path label)  = 36,000 x 400                       = 14,400,000
```

The remaining 10 vCPU over the old 400 came from a real feature in 4.12 (a new fraud check), visible as a new green-to-red frame in the same diff and accepted as a cost of the feature.

**Stated plainly.** The company had a profiler for a year and could not use it, because the collector was not node-local, the labels were unbounded, and profiles had no version. The code bug was one line. Finding it took nine days only because the profiling plane was broken.

**What to do differently.** Treat the profiler as a production service with its own SLO: agent pods running, symbolization rate, query latency. Add `version` on day one, because version comparison is the main use. Gate canaries on CPU per request from profiles or metrics ([deployment strategies](../deployment_strategies/deployment_strategies.md)). Put profile links next to trace links in incident runbooks ([incident management and on-call](../incident_management_and_oncall/incident_management_and_oncall.md)). Send the savings to the FinOps review with the HPA evidence ([cloud cost optimization and FinOps](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md)). For the regression-detection pipeline in CI, see [`backend` performance regression detection](../../backend/performance_regression_detection/performance_regression_detection.md).
