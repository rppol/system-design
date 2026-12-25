# JAX and XLA

## 1. Concept Overview

JAX is a Python library for array computation that turns ordinary NumPy-style functions into programs a compiler can see. It does this with composable function transformations: `jax.grad` (automatic differentiation), `jax.vmap` (automatic batching), `jax.jit` (compile with XLA) and `jax.shard_map` (run per device with explicit collectives). XLA (Accelerated Linear Algebra, developed in the OpenXLA project) is the compiler underneath. It takes a whole-program graph, fuses operations, assigns memory and partitions the program across devices for CPU, GPU and TPU.

The core idea is tracing. When you call a transformed function, JAX runs your Python once with abstract placeholder values (tracers), records every primitive operation into an intermediate form called a jaxpr, and then either transforms that jaxpr (differentiate it, batch it) or lowers it to StableHLO for XLA to compile. Python control flow and side effects run at trace time only. The compiled program runs without Python.

| Layer | What it is | What you control |
|---|---|---|
| Python function | Pure function of arrays and pytrees | Shapes, dtypes, which arguments are static |
| jaxpr | JAX's typed, functional IR of primitives | Inspect with `jax.make_jaxpr` or `jax.jit(f).trace(...)` |
| StableHLO | Portable MLIR dialect that JAX lowers to | Inspect with `.lower(...).as_text()` |
| XLA HLO and passes | Fusion, layout, buffer assignment, SPMD partitioning | XLA flags, sharding annotations, `precision` |
| Executable | Device binary cached per signature | Cache hits, donation, persistent cache |
| Pallas kernel | Hand-written block kernel inside a JAX program | Grid, `BlockSpec`, memory spaces |

Versions on this page: JAX 0.12.1 (released November 18, 2026), which needs Python 3.12 or newer and NumPy 2.2 or newer. Sharding uses the top-level `jax.shard_map`, `jax.make_mesh` and `jax.set_mesh`. Mesh axes default to `AxisType.Explicit`, so shardings are part of array types. The Pallas API is available as `jax.pallas` from 0.12.1, and `jax.experimental.pallas` imports remain valid.

Boundaries with neighbouring pages. [PyTorch Deep Dive](../pytorch_deep_dive/pytorch_deep_dive.md) owns eager execution, autograd tapes and `torch.compile` guards. This page owns the traced, functional model and its recompilation rules. [Distributed Training](../distributed_training/distributed_training.md) owns data, tensor and pipeline parallelism as ideas. This page shows how JAX expresses them with meshes and partition specs. GPU kernel writing in CUDA and Triton is covered in [Triton and Kernel DSLs](../../cuda/triton_and_kernel_dsls/triton_and_kernel_dsls.md). This page covers Pallas only as the JAX way to drop below XLA.

---

## 2. Intuition

One-line analogy: PyTorch eager is a chef who cooks each step as you read the recipe aloud. JAX reads the whole recipe first, then hands a compiler a full plan, so it can merge steps, reuse pans and split the work across kitchens.

Mental model: every `jax.jit` call has two phases. Phase one is tracing: Python runs with tracers that know only shape, dtype and sharding, and JAX writes down the operations. Phase two is execution: the compiled program runs on device with real values. Anything that depends on a real value (an `if x > 0`, a `print(x)`, an append to a global list) belongs to phase one and sees a tracer, not a number. Most JAX confusion is a phase-one thing expected to happen in phase two.

<!-- clip python-runs-once-then-the-tape-replays -->

Why it matters: a whole-program view lets XLA fuse dozens of elementwise ops into one kernel, keep intermediates in on-chip memory and insert collectives for you when arrays are sharded. Google reports that Pathways, the system that trains its largest models including Gemini, runs JAX programs on TPUs. Apple's AXLearn, built on JAX and XLA, trains Apple's foundation models.

Key insight: the compiled program is specialized to a signature: input shapes, dtypes, weak types, shardings, pytree structure and the values of static arguments. Change any of them and JAX traces and compiles again. Recompilation is the single most common JAX performance bug, and it is silent unless you turn on the logs.

---

## 3. Core Principles

**Functions must be pure.** A transformed function should compute outputs only from inputs. Global state read at trace time is baked in as a constant, and global state written at trace time is written once. Randomness is explicit: you pass a PRNG key and split it.

**Arrays are immutable.** `x[0] = 1` raises an error. Write `x = x.at[0].set(1)`. Inside `jit`, XLA performs the update in place when the old buffer is dead, so the functional form costs nothing at runtime.

**Transformations compose because they all act on jaxprs.** `jit(vmap(grad(loss)))` is three interpreters applied to one traced program. `grad` is built from forward-mode linearization plus transposition, which is why `jax.jvp`, `jax.vjp`, `jax.jacfwd` and `jax.jacrev` all share one machinery.

**Shapes are static, values are dynamic.** Every array in a jaxpr has a fixed shape. Data-dependent output shapes (`jnp.nonzero(x)` without `size=`, boolean mask indexing) cannot be compiled. Data-dependent control flow uses `lax.cond`, `lax.switch`, `lax.while_loop`, `lax.fori_loop` and `lax.scan`, which stage the branches or the loop body into the program.

**Dispatch is asynchronous.** A jitted call returns as soon as work is enqueued. Timing without `block_until_ready()` measures dispatch, not compute, and the first call includes trace and compile time.

**Sharding is part of the program.** An array carries a `Sharding` that maps its blocks to devices. Under `jit` the compiler propagates shardings through the program and inserts collectives. Under `shard_map` you write the per-device program and the collectives yourself.

**Let XLA fuse, then measure.** Most elementwise and reduction chains fuse automatically. Write a Pallas kernel only when a profile shows XLA materializing a large intermediate it cannot avoid (attention scores, ragged layouts) or a memory pattern it cannot express.

---

## 4. Types / Architectures / Strategies

### 4.1 The core transformations

| Transformation | Input | Output | Typical use |
|---|---|---|---|
| `jax.jit` | Function | Compiled function with a per-signature cache | Every training and inference step |
| `jax.grad` | Scalar-output function | Gradient function (reverse mode) | Loss gradients |
| `jax.value_and_grad` | Scalar-output function | Returns `(value, grad)`, optional `has_aux` | Loss plus metrics in one pass |
| `jax.vmap` | Function on one example | Function on a batch, with `in_axes`, `out_axes` | Per-example gradients, ensembles |
| `jax.jvp`, `jax.vjp` | Function | Forward- or reverse-mode products | Jacobian-vector products, custom solvers |
| `jax.checkpoint` | Function | Same function that recomputes activations in backward | Trade compute for activation memory |
| `jax.shard_map` | Per-device function | Function over a device mesh | Manual collectives, custom parallelism |
| `jax.custom_vjp`, `jax.custom_jvp` | Function | Function with a user-written derivative | Numerically stable gradients, straight-through tricks |

### 4.2 Control flow primitives

| Primitive | Branches or iterations | Reverse-mode differentiable | Compile cost |
|---|---|---|---|
| Python `if` / `for` on static values | Unrolled at trace time | Yes | Grows with unroll length |
| `lax.cond`, `lax.switch` | All branches compiled, one runs | Yes | Each branch once |
| `lax.scan` | Fixed trip count, body compiled once | Yes | Constant in trip count |
| `lax.fori_loop` | Static bounds lower to `scan` | Yes, when bounds are static | Constant |
| `lax.while_loop` | Dynamic trip count | No (forward mode only) | Constant |
| `jnp.where` | Both sides computed, then selected | Yes, but see the NaN trap in Section 6.4 | Both sides |

### 4.3 Sharding modes

| Mesh axis type | Who decides shardings | Visible in `jax.typeof` | How you steer it |
|---|---|---|---|
| `Explicit` (default) | You, through array types | Yes, for example `float32[8@data,4@model]` | `jax.device_put`, `jax.reshard`, sharding-aware ops |
| `Auto` | The compiler's propagation pass | No | `jax.lax.with_sharding_constraint` hints |
| `Manual` | You, per device | Per-device shapes | `jax.shard_map` plus `psum`, `all_gather`, `ppermute` |

Shardy is the default sharding propagation system in the JAX and XLA stack and replaces GSPMD.

### 4.4 Parallelism layouts on a 2D mesh

| Layout | Batch | Parameters | Collectives the compiler inserts |
|---|---|---|---|
| Data parallel | `P("data")` | Replicated `P()` | All-reduce of gradients |
| FSDP (ZeRO-3 style) | `P("data")` | Sharded on `"data"` | All-gather params before use, reduce-scatter grads |
| Tensor parallel (Megatron style) | Replicated over `"model"` | Columns or rows on `"model"` | All-reduce or reduce-scatter of activations |
| FSDP x TP | `P("data")` | `P("data", "model")` | Both of the above, on different axes |

### 4.5 Ecosystem

| Library | Role | Note |
|---|---|---|
| Optax | Gradient transformations and optimizers | `optax.adamw`, `optax.chain`, `optax.clip_by_global_norm` |
| Flax NNX | Neural network modules with mutable-looking state | Flax recommends NNX for new users, Linen stays supported |
| Orbax | Checkpointing of sharded pytrees | Async and multi-host checkpoint writes |
| MaxText | Reference LLM training code in pure JAX | Targets TPUs and GPUs |
| Pallas | Kernel language inside JAX | TPU through Mosaic, GPU through Triton or Mosaic GPU |

---

## 5. Architecture Diagrams

### From a Python function to a cached executable

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Python call<br/>f(x, y)"]) --> K("Cache key:<br/>shapes, dtypes,<br/>shardings, statics")
    K -->|"hit"| X(["Run cached<br/>executable"])
    K -->|"miss"| T("Trace with<br/>tracers")
    T --> J("jaxpr")
    J --> L("Lower to<br/>StableHLO")
    L --> P("XLA passes:<br/>fusion, layout,<br/>SPMD partition")
    P --> E("Compiled<br/>executable")
    E --> X

    class A io
    class K mathOp
    class T,J train
    class L,P req
    class E base
    class X frozen
```

Only the miss path pays for tracing and compilation, which can take seconds to minutes for a large model. A steady-state training loop should take the hit path on every step after the first.

### How transformations stack on one jaxpr

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    F(["loss(params, x, y)<br/>one example"]) --> G("grad:<br/>linearize + transpose")
    G --> V("vmap:<br/>add batch axis<br/>to every primitive")
    V --> JI("jit:<br/>lower and compile")
    JI --> O(["per-example grads<br/>one XLA program"])

    class F io
    class G,V mathOp
    class JI req
    class O base
```

Each transformation is an interpreter over the jaxpr the previous one produced, so the order you write them in (`jit(vmap(grad(f)))`) is the order they wrap.

### A 4 x 2 mesh and the blocks of a P("data", "model") array

```
MESH: 8 devices, axes ("data"=4, "model"=2)          ARRAY x: float32[1024, 4096]
                                                       sharding P("data", "model")
             model=0   model=1
data=0       dev0      dev1                 rows    0- 255 | cols 0-2047 -> dev0 | 2048-4095 -> dev1
data=1       dev2      dev3                 rows  256- 511 | cols 0-2047 -> dev2 | 2048-4095 -> dev3
data=2       dev4      dev5                 rows  512- 767 | cols 0-2047 -> dev4 | 2048-4095 -> dev5
data=3       dev6      dev7                 rows  768-1023 | cols 0-2047 -> dev6 | 2048-4095 -> dev7

per-device block: float32[256, 2048] = 2 MiB     P("data", None): each block [256, 4096], 2 copies
```

The first array dimension splits over the `"data"` axis and the second over `"model"`. Leaving a mesh axis out of the spec replicates the array along it, which doubles memory per device for a 2-wide axis.

### Fusion removes HBM round trips

```mermaid
xychart-beta
    title "HBM traffic for an 8-op elementwise chain on 64M float32 (MB)"
    x-axis ["Unfused: 8 kernels", "Fused: 1 kernel"]
    y-axis "MB moved to and from HBM" 0 --> 4500
    bar [4096, 512]
```

Unfused, each of the 8 ops reads and writes 256 MB, so 8 x 2 x 256 = 4096 MB move through HBM. Fused, the chain reads the input once and writes the output once, 512 MB. The arithmetic is the reason a fused elementwise chain runs close to memory bandwidth.

### Recompilation diagnosis loop

```mermaid
sequenceDiagram
    participant U as Training loop
    participant J as jit cache
    participant X as XLA compiler
    U->>J: step(params, batch of len 317)
    J->>J: key differs, new sequence length
    J->>X: trace, lower, compile
    X-->>J: executable for len 317
    J-->>U: result after a long stall
    Note over U,X: jax_explain_cache_misses names the changed input
    U->>J: step(params, second batch padded to 512)
    J-->>U: cache hit
```

With padding to a fixed bucket, every batch of length up to 512 reuses one executable. Without it, each new length pays a full compile.

<!-- clip new-length-means-new-compile -->

---

## 6. How It Works - Detailed Mechanics

All code is Python 3.12+ with type hints against JAX 0.12.1 and Optax. To run the sharding examples on a laptop, set `XLA_FLAGS=--xla_force_host_platform_device_count=8` before importing JAX to get 8 CPU devices.

### 6.1 Tracing and jaxprs

```python
from __future__ import annotations

import jax
import jax.numpy as jnp


def f(x: jax.Array) -> jax.Array:
    print("tracing with", x)          # runs at trace time only
    return jnp.sum(jnp.sin(x) * 2.0)


print(jax.make_jaxpr(f)(jnp.ones(3)))
# { lambda ; a:f32[3]. let
#     b:f32[3] = sin a
#     c:f32[3] = mul b 2.0:f32[]
#     d:f32[] = reduce_sum[axes=(0,)] c
#   in (d,) }

jf = jax.jit(f)
jf(jnp.ones(3))   # prints "tracing with" plus a float32[3] tracer, then compiles
jf(jnp.zeros(3))  # same shape and dtype: cache hit, prints nothing
jf(jnp.ones(4))   # new shape: traces and compiles again
```

The `print` shows a tracer, not values, and only on a cache miss. Use `jax.debug.print("x = {}", x)` to print runtime values from inside a compiled function. The exact jaxpr text (parameter names on primitives) changes between versions. The structure, typed variables and a flat list of primitives, does not.

Ahead-of-time stages are explicit: `traced = jax.jit(f).trace(x)`, `lowered = traced.lower()`, `compiled = lowered.compile()`. Each stage has an inspection method (`traced.jaxpr`, `lowered.as_text()`, `compiled.as_text()`, `compiled.cost_analysis()`), which Section 6.8 uses.

### 6.2 grad, vmap and jit together: per-example gradients

```python
from collections.abc import Callable

Params = dict[str, jax.Array]


def predict(params: Params, x: jax.Array) -> jax.Array:
    h = jnp.tanh(x @ params["w1"] + params["b1"])
    return h @ params["w2"] + params["b2"]


def loss_one(params: Params, x: jax.Array, y: jax.Array) -> jax.Array:
    """Loss for ONE example: x is [d], y is a scalar class id."""
    logits = predict(params, x)
    return -jax.nn.log_softmax(logits)[y]


# grad w.r.t. params, mapped over examples (params shared, x and y batched on axis 0)
per_example_grads: Callable = jax.jit(jax.vmap(jax.grad(loss_one), in_axes=(None, 0, 0)))


def batch_loss(params: Params, x: jax.Array, y: jax.Array) -> tuple[jax.Array, dict[str, jax.Array]]:
    losses = jax.vmap(loss_one, in_axes=(None, 0, 0))(params, x, y)
    return losses.mean(), {"max_loss": losses.max()}


loss_and_grads = jax.jit(jax.value_and_grad(batch_loss, has_aux=True))
# (loss, aux), grads = loss_and_grads(params, x, y)
```

`per_example_grads` returns a pytree shaped like `params` with a leading batch axis on every leaf. That is the building block of DP-SGD (clip each example's gradient), influence functions and gradient-norm diagnostics. In PyTorch the same thing needs `torch.func.vmap` over `torch.func.grad`, which mirrors this design.

`jax.grad` requires a scalar output. `has_aux=True` lets the function return `(loss, aux)` so metrics ride along without a second forward pass. `argnums` picks which arguments to differentiate.

### 6.3 Pytrees

A pytree is any nesting of lists, tuples, dicts, `None` and registered classes. Leaves are arrays or scalars. Every JAX transformation flattens pytrees to a list of leaves plus a `treedef`, so the structure is part of the cache key.

```python
import dataclasses
import functools

import optax


@functools.partial(jax.tree_util.register_dataclass, data_fields=["w", "b"], meta_fields=["activation"])
@dataclasses.dataclass
class Dense:
    w: jax.Array
    b: jax.Array
    activation: str            # static metadata: part of the treedef, not a leaf

    def __call__(self, x: jax.Array) -> jax.Array:
        y = x @ self.w + self.b
        return jax.nn.relu(y) if self.activation == "relu" else y


def init_dense(key: jax.Array, d_in: int, d_out: int, activation: str) -> Dense:
    w = jax.random.normal(key, (d_in, d_out)) * (2.0 / d_in) ** 0.5
    return Dense(w=w, b=jnp.zeros(d_out), activation=activation)


layers = [init_dense(k, 128, 128, "relu") for k in jax.random.split(jax.random.key(0), 4)]
n_params = sum(leaf.size for leaf in jax.tree.leaves(layers))       # 4 * (128*128 + 128) = 66,048
halved = jax.tree.map(lambda p: p * 0.5, layers)                     # same structure, new leaves

opt = optax.adamw(learning_rate=3e-4, weight_decay=1e-2)
opt_state = opt.init(layers)                                         # Adam moments mirror the tree
```

Two pytree rules cause most bugs. `None` is a pytree node with no leaves, not a leaf, so a dict entry that is sometimes `None` and sometimes an array changes the treedef and forces a retrace. And metadata fields must be hashable and stable: putting a Python list or a value that changes every step into `meta_fields` also forces a retrace.

### 6.4 Control flow inside jit

```python
from jax import lax


def relu_or_neg(x: jax.Array, use_relu: jax.Array) -> jax.Array:
    # use_relu is a traced boolean, so Python `if use_relu:` would raise TracerBoolConversionError
    return lax.cond(use_relu, jax.nn.relu, jnp.negative, x)


def rnn(params: Params, xs: jax.Array, h0: jax.Array) -> tuple[jax.Array, jax.Array]:
    """xs: [T, d]. scan compiles the body once, so compile time does not grow with T."""

    def step(h: jax.Array, x: jax.Array) -> tuple[jax.Array, jax.Array]:
        h = jnp.tanh(x @ params["wx"] + h @ params["wh"])
        return h, h

    h_last, hs = lax.scan(step, h0, xs)
    return h_last, hs


def newton_sqrt(a: jax.Array, tol: float = 1e-6) -> jax.Array:
    # dynamic trip count: while_loop. Not reverse-differentiable; use custom_jvp or a fixed scan for grads
    def cond(x: jax.Array) -> jax.Array:
        return jnp.abs(x * x - a) > tol

    return lax.while_loop(cond, lambda x: 0.5 * (x + a / x), a)
```

The `jnp.where` NaN trap. `jnp.where(x > 0, jnp.sqrt(x), 0.0)` computes `sqrt` on every element, including negative ones. The forward value is fine because the bad branch is discarded. In the backward pass, the gradient of the discarded branch is multiplied by zero, but `0 * NaN` is `NaN`, so the gradient is `NaN`. The fix is the double `where`: make the input of the dangerous op safe first.

```python
def safe_sqrt(x: jax.Array) -> jax.Array:
    x_safe = jnp.where(x > 0, x, 1.0)                 # dangerous op never sees x <= 0
    return jnp.where(x > 0, jnp.sqrt(x_safe), 0.0)
```

### 6.5 A complete training step: PRNG keys, Optax, donation

```python
from typing import NamedTuple


class TrainState(NamedTuple):           # NamedTuple is a pytree out of the box
    params: Params
    opt_state: optax.OptState
    key: jax.Array


tx = optax.chain(optax.clip_by_global_norm(1.0), optax.adamw(3e-4, weight_decay=1e-2))


def dropout(key: jax.Array, x: jax.Array, rate: float) -> jax.Array:
    keep = jax.random.bernoulli(key, 1.0 - rate, x.shape)
    return jnp.where(keep, x / (1.0 - rate), 0.0)


def train_loss(params: Params, key: jax.Array, x: jax.Array, y: jax.Array) -> jax.Array:
    h = dropout(key, jnp.tanh(x @ params["w1"] + params["b1"]), rate=0.1)
    logits = h @ params["w2"] + params["b2"]
    return optax.softmax_cross_entropy_with_integer_labels(logits, y).mean()


@functools.partial(jax.jit, donate_argnums=(0,))
def train_step(state: TrainState, x: jax.Array, y: jax.Array) -> tuple[TrainState, jax.Array]:
    key, sub = jax.random.split(state.key)          # never reuse a key: split, use sub, keep key
    loss, grads = jax.value_and_grad(train_loss)(state.params, sub, x, y)
    updates, opt_state = tx.update(grads, state.opt_state, state.params)
    params = optax.apply_updates(state.params, updates)
    return TrainState(params, opt_state, key), loss
```

`donate_argnums=(0,)` tells XLA it may reuse the buffers of the incoming `state` for the outgoing one. For AdamW in fp32 that is 16 bytes per parameter (weight, gradient workspace, two moments), so a 1B-parameter model avoids holding a second 12 GB copy of params and moments during the update. After the call, the donated input arrays are deleted: touching `old_state.params` raises an error. If a donated buffer cannot be reused (shape or dtype mismatch with every output), JAX warns that some donated buffers were not usable.

### 6.6 Sharding with jit: Explicit and Auto modes

```python
from jax.sharding import AxisType, NamedSharding, PartitionSpec as P

mesh = jax.make_mesh((4, 2), ("data", "model"))      # axis types default to Explicit

with jax.set_mesh(mesh):
    x = jax.device_put(jnp.ones((1024, 512)), NamedSharding(mesh, P("data", None)))
    w = jax.device_put(jnp.ones((512, 4096)), NamedSharding(mesh, P(None, "model")))
    y = jax.jit(jnp.dot)(x, w)
    print(jax.typeof(y))   # float32[1024@data,4096@model]: rows on data, columns on model
```

In Explicit mode the sharding is part of the type, so you can read it under `jit` and an operation whose output sharding is ambiguous raises an error rather than guessing. That turns "the compiler inserted an all-gather I did not expect" into a type error at trace time. Resharding is explicit with `jax.reshard(y, P("data", None))` inside a program or `jax.device_put` outside one.

In Auto mode the compiler propagates shardings from inputs and from hints:

```python
auto_mesh = jax.make_mesh((4, 2), ("data", "model"), axis_types=(AxisType.Auto, AxisType.Auto))


@jax.jit
def mlp_block(x: jax.Array, w_in: jax.Array, w_out: jax.Array) -> jax.Array:
    h = jax.nn.gelu(x @ w_in)
    # pin the hidden activation: batch on data, hidden dim on model (Megatron column split)
    h = jax.lax.with_sharding_constraint(h, NamedSharding(auto_mesh, P("data", "model")))
    return h @ w_out          # row-split w_out: compiler inserts a reduce over "model"
```

With `w_in` sharded `P(None, "model")` and `w_out` sharded `P("model", None)`, this is the tensor-parallel MLP: no communication for the first matmul, one all-reduce (or reduce-scatter) over `"model"` after the second. FSDP is the same program with parameters also sharded on `"data"`, where the compiler adds an all-gather before each use and a reduce-scatter for gradients.

Multi-host runs use the same code. Each host process calls `jax.distributed.initialize()`, runs the same program (multi-controller SPMD), and builds global arrays from its local slice with `jax.make_array_from_process_local_data`. `jax.process_index()` tells a host which slice of the input pipeline to read.

### 6.7 shard_map: write the per-device program yourself

```python
dp_mesh = jax.make_mesh((8,), ("data",))


def dp_grads(params: Params, x: jax.Array, y: jax.Array) -> tuple[jax.Array, Params]:
    # inside shard_map: x and y are this device's shard, [B/8, d] and [B/8]
    loss, grads = jax.value_and_grad(lambda p: jax.vmap(loss_one, (None, 0, 0))(p, x, y).mean())(params)
    return jax.lax.pmean(loss, "data"), jax.lax.pmean(grads, "data")   # all-reduce mean over devices


sharded_grads = jax.jit(
    jax.shard_map(
        dp_grads,
        mesh=dp_mesh,
        in_specs=(P(), P("data"), P("data")),   # params replicated, batch split on axis 0
        out_specs=(P(), P()),                   # promise: outputs equal on every device
    )
)
```

Inside `shard_map` each function instance sees local shapes: an argument of shape `[1024, d]` with spec `P("data")` on an 8-device axis arrives as `[128, d]`. `out_specs=P()` is a promise that the output is identical on every device along unmentioned axes. With `check_vma=True` (the default) JAX checks that promise statically, which catches a forgotten `pmean`. The collectives available inside are `psum`, `pmean`, `pmax`, `all_gather`, `psum_scatter`, `all_to_all` and `ppermute` (point-to-point, used for ring attention and pipeline schedules).

Reach for `shard_map` when you need a collective pattern the compiler will not choose: overlapping a ring of `ppermute` calls with compute, an expert-parallel `all_to_all`, or a custom reduction order. For standard data, FSDP and tensor parallelism, `jit` with sharded inputs is less code.

### 6.8 Reading what XLA did

```python
def gelu_chain(x: jax.Array) -> jax.Array:
    return jax.nn.gelu(x * 1.702 + 0.5) * jnp.tanh(x)


lowered = jax.jit(gelu_chain).lower(jnp.ones((8192, 8192)))
print(lowered.as_text()[:600])            # StableHLO: one op per jnp call, no fusion yet

compiled = lowered.compile()
hlo = compiled.as_text()                  # optimized HLO after XLA passes
print(hlo.count("fusion"))                # elementwise chain collapses into fusion computations
print(compiled.cost_analysis()["flops"])  # XLA's FLOP estimate for the compiled program
print(compiled.memory_analysis())         # argument, output, temp buffer sizes
```

The StableHLO text is what JAX produced. The compiled HLO text is what XLA decided: fused computations, layouts, and for sharded programs the collectives (`all-reduce`, `all-gather`, `reduce-scatter`, `collective-permute`) the partitioner inserted. Grep the compiled HLO for collectives before blaming the network for a slow step. To see every pass, set `XLA_FLAGS=--xla_dump_to=/tmp/xla_dump` and read the dumped modules. For runtime behaviour, wrap a few steps in `jax.profiler.trace("/tmp/trace")` and open the trace in Perfetto or TensorBoard.

XLA fuses elementwise ops into their producers and consumers, fuses elementwise prologues and epilogues into reductions, and on GPU hands large matmuls and convolutions to vendor libraries or its own emitters with fused epilogues. What it does not do well is avoid materializing a large intermediate that the math requires in full, for example the `[seq, seq]` attention score matrix. That gap is what Pallas is for.

### 6.9 Pallas: a block kernel inside the JAX program

```python
from jax.experimental import pallas as pl   # also importable as jax.pallas from 0.12.1


def bias_gelu_kernel(x_ref, b_ref, o_ref) -> None:
    # refs point at one block in fast memory (VMEM on TPU, shared memory/registers on GPU)
    o_ref[...] = jax.nn.gelu(x_ref[...] + b_ref[...])


def bias_gelu(x: jax.Array, b: jax.Array, block_rows: int = 256, interpret: bool = False) -> jax.Array:
    n, d = x.shape
    assert n % block_rows == 0, "pad rows to a multiple of block_rows"
    return pl.pallas_call(
        bias_gelu_kernel,
        out_shape=jax.ShapeDtypeStruct(x.shape, x.dtype),
        grid=(n // block_rows,),
        in_specs=[
            pl.BlockSpec((block_rows, d), lambda i: (i, 0)),   # program i reads row block i
            pl.BlockSpec((1, d), lambda i: (0, 0)),            # every program reads the same bias
        ],
        out_specs=pl.BlockSpec((block_rows, d), lambda i: (i, 0)),
        interpret=interpret,                                   # True: run on CPU for debugging
    )(x, b.reshape(1, d))
```

The `grid` is the set of program instances. Each `BlockSpec` gives a block shape and an index map from program ids to block indices, and Pallas moves those blocks into fast memory and hands the kernel `Ref`s to them. On TPU the kernel lowers through Mosaic, and on GPU through Triton or Mosaic GPU. `interpret=True` runs the same kernel with ordinary JAX ops so you can test it on a laptop.

This specific kernel buys nothing: XLA already fuses bias plus GELU. It shows the mechanics. Pallas pays off for patterns such as flash attention (tile the score matrix, keep a running softmax, never write `[seq, seq]` to HBM), paged or ragged attention, and fused quantized matmuls. JAX ships reference Pallas kernels under `jax.experimental.pallas.ops`, including TPU flash attention.

### 6.10 Recompilation: find it, then stop it

```python
import numpy as np

jax.config.update("jax_log_compiles", True)           # log every trace, lower and compile with timing
jax.config.update("jax_explain_cache_misses", True)   # say which part of the key changed

BUCKETS = (128, 256, 512, 1024, 2048)


def bucket_len(n: int) -> int:
    for b in BUCKETS:
        if n <= b:
            return b
    raise ValueError(f"sequence of {n} tokens exceeds the largest bucket {BUCKETS[-1]}")


def pad_batch(tokens: np.ndarray, pad_id: int = 0) -> tuple[np.ndarray, np.ndarray]:
    """Pad on the host to a bucketed length. Returns (tokens, mask) with a fixed set of shapes."""
    b, n = tokens.shape
    L = bucket_len(n)
    out = np.full((b, L), pad_id, dtype=tokens.dtype)
    out[:, :n] = tokens
    mask = np.zeros((b, L), dtype=bool)
    mask[:, :n] = True
    return out, mask


jax.config.update("jax_compilation_cache_dir", "/var/cache/jax")   # persist executables across runs
```

What changes the cache key:

| Cause | Example | Fix |
|---|---|---|
| New input shape | Variable sequence length or last partial batch | Pad to buckets, drop or pad the last batch |
| New dtype or weak type | Passing Python `1.0` one step and `jnp.float32` array the next | Convert inputs once with `jnp.asarray(x, jnp.float32)` |
| New static argument value | `static_argnums` on a learning rate or step count | Pass it as a traced array |
| New pytree structure | Optional field that is `None` some steps | Use a fixed structure, zero arrays plus a mask |
| New sharding | Input arrives replicated one step, sharded the next | `device_put` inputs with one fixed sharding |
| New function object | `jax.jit(lambda x: ...)` created inside the loop | Create the jitted function once, outside the loop |

The persistent cache writes executables whose compile took longer than `jax_persistent_cache_min_compile_time_secs` (default 1.0 s) to disk, so a restarted job or a second host can skip compilation. It must be configured before the first compile.

### 6.11 Scan over layers and remat for large models

```python
def block(h: jax.Array, p: Params) -> jax.Array:
    a = jax.nn.gelu(h @ p["w_in"])
    return h + a @ p["w_out"]


def forward(stacked: Params, h: jax.Array) -> jax.Array:
    """stacked: every leaf has a leading [n_layers] axis, built with jax.tree.map(jnp.stack...)."""
    body = jax.checkpoint(block, policy=jax.checkpoint_policies.dots_with_no_batch_dims_saveable)
    h, _ = lax.scan(lambda carry, p: (body(carry, p), None), h, stacked)
    return h
```

A Python loop over 48 layers puts 48 copies of the block into the jaxpr, and compile time grows with depth. `lax.scan` over stacked weights compiles the block once. `jax.checkpoint` (also called remat) drops activations in the forward pass and recomputes them in the backward pass. The policy `dots_with_no_batch_dims_saveable` keeps matmul outputs that have no batch dimension and recomputes the rest, a common middle ground. Activation memory falls and step time rises by roughly one extra forward pass in the worst case (full remat).

### 6.12 Numerics defaults that surprise newcomers

| Default | What happens | Override |
|---|---|---|
| 64-bit disabled | `jnp.array(1.0, dtype=jnp.float64)` becomes float32 with a warning | `jax.config.update("jax_enable_x64", True)` at startup |
| `Precision.DEFAULT` for float32 matmuls | TPU computes in bfloat16, GPU uses TF32 where available (A100, H100) | `precision=lax.Precision.HIGHEST` or `jax.default_matmul_precision("highest")` |
| Weak types | Python scalars adopt the other operand's dtype | Cast explicitly when it matters |
| NaN checks off | NaNs propagate silently | `jax.config.update("jax_debug_nans", True)` while debugging |

When a JAX result disagrees with a NumPy reference by more than float32 rounding, run once under `jax.default_matmul_precision("highest")`. If the gap disappears, it was reduced-precision matmul accumulation, not a bug.

---

## 7. Real-World Examples

**Gemini and Pathways (Google).** Google describes Pathways as the distributed runtime it built to train its largest models, including Gemini, and says it runs JAX programs on TPUs. In default JAX every TPU host runs its own Python process executing the same program (multi-controller). Pathways uses a single controller that orchestrates many slices, which Google credits with simpler fault recovery. Pathways is offered to Cloud customers as a managed runtime.

**AXLearn (Apple).** Apple's open-source AXLearn library (Apache 2.0) is built on JAX and XLA. The AXLearn paper reports that the team used XLA so parallelism strategies can be generated automatically for different hardware while still allowing hand-written kernels, and that the system has trained thousands of models across hundreds of engineers.

**AlphaFold 2 (DeepMind).** The open-source AlphaFold 2 inference and model code is written in JAX with the Haiku neural network library, so the protein structure model that won CASP14 ships as a JAX program.

**Grok-1 (xAI).** When xAI released the Grok-1 open weights in March 2024, the reference code for loading and running the model was JAX.

**MaxText (Google).** An open-source LLM training and inference codebase in pure JAX that targets TPUs and GPUs. It relies on `jit` with sharding annotations rather than hand-written communication, and is the usual starting point for reading a production JAX training loop.

**Pallas kernels in the JAX repo.** `jax.experimental.pallas.ops` carries reference kernels such as TPU flash attention. They show the pattern this page describes: XLA for everything that fuses, a Pallas kernel for the one operation where materializing an intermediate costs more than the arithmetic.

---

## 8. Tradeoffs

**JAX versus PyTorch:**

| Dimension | JAX | PyTorch eager | PyTorch with `torch.compile` |
|---|---|---|---|
| Execution model | Trace whole functions, compile with XLA | Op by op | Dynamo captures graphs, Inductor compiles, falls back to eager on graph breaks |
| State | Explicit pytrees, pure functions | Mutable `nn.Module` | Mutable, guarded |
| Randomness | Explicit keys | Global generator state | Global generator state |
| Recompilation trigger | Any change in shape, dtype, sharding, pytree or static value | None | Guard failure (shape, dtype, Python values) |
| Per-example grads, Jacobians | `vmap(grad)`, `jacrev`, first-class | `torch.func` | `torch.func` |
| Multi-device | `jit` with shardings, `shard_map` | DDP, FSDP2, DTensor | Same, with compile |
| TPU support | Native | Through PyTorch/XLA | Through PyTorch/XLA |
| Debugging | Harder inside `jit`: `jax.debug.print`, `jax.disable_jit()` | Easiest | Mixed |
| Ecosystem breadth | Smaller, research and Google-scale training heavy | Largest | Largest |

**Sharding modes:**

| Mode | Code size | Control | Failure mode |
|---|---|---|---|
| Explicit | Medium: shardings on inputs and a few reshards | High, checked at trace time | Errors on ambiguous ops until you choose |
| Auto | Smallest | Compiler decides, hints guide | Surprise all-gathers that blow memory |
| Manual (`shard_map`) | Largest | Total | Wrong collective or a broken replication promise |

**Loop and memory choices:**

| Choice | Compile time | Step time | Memory |
|---|---|---|---|
| Python loop over layers | Grows with depth | Best (fully unrolled) | Same as scan |
| `lax.scan` over stacked layers | Constant in depth | Close to unrolled | Same |
| No remat | Low | Lowest step time | Highest activation memory |
| `dots_with_no_batch_dims_saveable` | Low | Middle | Middle |
| Full `jax.checkpoint` | Low | Up to about one extra forward pass | Lowest |

**Below-XLA options:**

| Option | When | Cost |
|---|---|---|
| Plain JAX ops | Default | None, XLA fuses |
| `jax.custom_vjp` | Wrong or unstable gradient, not slow forward | A few lines |
| Pallas | Profile shows a materialized intermediate or memory-bound pattern XLA cannot fix | Kernel to write, test per backend and maintain |
| Custom call to CUDA or C++ through the FFI | Existing kernel you must reuse | Build and packaging per platform |

---

## 9. When to Use / When NOT to Use

**Use JAX when:**
- You train on TPUs, or you need one codebase that runs on TPU and GPU.
- The model needs transformations beyond plain gradients: per-example gradients, Jacobians, Hessian-vector products, ensembles with `vmap`, meta-learning with gradients through an inner loop.
- You train large models and want to express parallelism as sharding annotations and let the compiler insert collectives.
- Shapes are mostly static (fixed image size, bucketed sequence lengths), so the compiled program is reused.

**Use `shard_map` when:**
- You need a communication pattern the partitioner will not pick (ring attention, overlapped collective matmuls, expert parallel `all_to_all`).
- You want per-device code for a custom reduction order or a numerically sensitive sum.

**Use Pallas when:**
- A profile shows a hot op that is memory bound because of an intermediate XLA materializes.
- You need a layout or access pattern (ragged batches, paged KV cache) that does not map onto dense array ops.

**Do NOT use JAX when:**
- The team's tooling, pretrained checkpoints and serving stack are all PyTorch and you run on GPUs only. The switching cost rarely pays back.
- Shapes are highly dynamic per step (graph neural networks with varying node counts and no padding strategy, tree-structured models). Every new shape compiles again.
- You depend on libraries that are PyTorch-only (many vision, audio and serving tools).
- Interactive debugging of model internals matters more than throughput.

**Do NOT write a Pallas kernel when:**
- XLA already fuses the pattern (elementwise chains, standard reductions, matmul plus bias plus activation).
- You have not profiled. Most "slow JAX" turns out to be recompilation, host-side input pipelines or a missing `block_until_ready` in the benchmark.

---

## 10. Common Pitfalls

The war stories below are illustrative composites with constructed numbers. The mechanisms are the ones documented in the JAX docs.

**Pitfall 1 - Recompiling every step on variable sequence lengths.** A text classifier fed raw batches whose maximum length ranged from 40 to 1,900 tokens. With `jax_log_compiles` on, the log showed a new compile on 62% of steps in the first epoch, each taking 20 to 40 seconds, and the run took nine times longer than planned. GPU utilization looked low, which pointed the team at the input pipeline first.

```python
# BROKEN: every distinct max length is a new shape, so a new trace and compile
for tokens, labels in loader:                       # tokens: int32[32, n] with n varying
    state, loss = train_step(state, jnp.asarray(tokens), jnp.asarray(labels))
```

```python
# FIX: pad on the host to a handful of buckets, mask the padding inside the loss
for tokens, labels in loader:
    tokens, mask = pad_batch(tokens)                # n in {128, 256, 512, 1024, 2048}
    state, loss = train_step(state, jnp.asarray(tokens), jnp.asarray(mask), jnp.asarray(labels))
# at most 5 compiles per run; enable jax_compilation_cache_dir so restarts reuse them
```

A shape is part of the compiled program, so each new length is a new program. Nothing errors: each step is correct, just slow, and only the compile log or `jax_explain_cache_misses` shows why. Sort-and-bucket batching keeps padding waste low while bounding the number of executables.

**Pitfall 2 - Reusing a PRNG key.** A data augmentation function took a key from the training state but never split it, so every step applied the same crop and the same dropout mask. Training loss dropped faster than usual and validation loss stalled. `jax.random.normal(key, ...)` is a pure function of the key: the same key always gives the same numbers.

```python
# BROKEN: the same key every step means the same dropout mask every step
loss, grads = jax.value_and_grad(train_loss)(state.params, state.key, x, y)
return TrainState(new_params, opt_state, state.key), loss
```

```python
# FIX: split, consume the subkey, carry the new key forward
key, sub = jax.random.split(state.key)
loss, grads = jax.value_and_grad(train_loss)(state.params, sub, x, y)
return TrainState(new_params, opt_state, key), loss
```

**Pitfall 3 - Benchmarking dispatch instead of compute.** A team reported a 40x speedup from `jit` because the timer stopped when the call returned. JAX dispatch is asynchronous: the call returns once work is enqueued. Warm up once (to exclude compile time), then time `f(x).block_until_ready()` over many iterations.

**Pitfall 4 - A Python side effect that runs once.** A step function appended the loss to a global list and incremented a global step counter. Inside `jit` both ran only on the tracing call, so the list held one tracer and the counter read 1 forever. The learning-rate schedule keyed on that counter never decayed. Return values from the jitted function and keep host-side state outside it, or put the step count in the train state as an array.

**Pitfall 5 - NaN gradients from `jnp.where`.** A log-likelihood used `jnp.where(p > 0, jnp.log(p), 0.0)`. Forward values were finite, but gradients were NaN whenever any element of `p` was exactly zero, because the unused `log(0)` branch still produced `-inf` and its zero cotangent turned into NaN. Use the double `where` from Section 6.4, or `jax.scipy.special.xlogy`.

<!-- clip thrown-away-branch-poisons-the-gradient -->

**Pitfall 6 - Surprise all-gather in Auto mode.** A model sharded with FSDP ran out of memory at a layer norm because the compiler chose to gather the full activation on every device to compute the statistics. Grepping the compiled HLO for `all-gather` found a gather of a `[batch, seq, hidden]` tensor. A `with_sharding_constraint` on the activation, or switching that part of the model to Explicit mode where the ambiguity becomes a trace-time error, fixed it.

**Pitfall 7 - Static arguments that change.** `@partial(jax.jit, static_argnums=(2,))` on a function whose third argument was the current learning rate compiled a new program every time the schedule moved. Static arguments are hashed into the cache key. Use static only for values with few distinct settings that change the program structure (number of layers, activation name, `training: bool`).

**Pitfall 8 - Touching a donated buffer.** After `state = train_step(state, x, y)` with `donate_argnums=(0,)`, a logging hook held a reference to the old `state.params` and read it. JAX raised an error about a deleted array. Read metrics from the returned state or the returned loss, never from the donated input.

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|---|---|---|
| JAX (0.12.1) | Transformations, sharding, compilation | Python 3.12+, NumPy 2.2+ |
| `jax.make_jaxpr`, `jit(...).trace/lower/compile` | Inspect each compilation stage | `compiled.cost_analysis()["flops"]`, `compiled.memory_analysis()` |
| `jax_log_compiles` / `jax_explain_cache_misses` | Find recompilation and its cause | Turn both on in the first run of any new training script |
| JAX | Reuse executables across processes | `jax_compilation_cache_dir`; writes entries that took over 1.0 s to compile by default |
| `jax.profiler` | Device traces | View in Perfetto or TensorBoard |
| `XLA_FLAGS` | Dump HLO before and after passes | Read fusion decisions and inserted collectives |
| `jax.debug.print`, `jax.debug.breakpoint`, `jax.disable_jit()` | Debug inside compiled code | `disable_jit` runs ops eagerly for pdb |
| `jax.experimental.checkify` | Runtime checks (NaN, out-of-bounds) inside `jit` | Adds error values to the program |
| Optax | Optimizers and gradient transforms | `chain`, `clip_by_global_norm`, `adamw`, schedules |
| Flax NNX | Module system | Recommended for new Flax users, Linen stays supported |
| Orbax | Checkpointing sharded pytrees | Multi-host, async saves |
| Pallas | Custom kernels in JAX | `jax.pallas` or `jax.experimental.pallas`; TPU via Mosaic, GPU via Triton or Mosaic GPU |
| MaxText / AXLearn | Reference large-model training code | Pure JAX, sharding-annotation style |

---

## 12. Interview Questions with Answers

**Q: Why does print inside a jitted function show a tracer, and only once?**
**Short:** jit runs the Python body once with abstract tracers to record the program, so print runs at trace time on a placeholder; later calls run the compiled program without Python.
Tracing is phase one: JAX executes your function with tracer objects that carry shape, dtype and sharding but no values, and records the primitives into a jaxpr. Python side effects such as `print`, list appends and counter increments happen during that pass only. Subsequent calls with the same signature hit the cache and never run the Python body. Use `jax.debug.print` for runtime values, and return anything you need on the host as an output.

**Q: Why does an if statement on an array value fail under jit, and what do you use instead?**
**Short:** The condition is a tracer with no concrete value at trace time, so Python cannot pick a branch; use lax.cond, lax.switch, jnp.where, or make the value static.
Python control flow runs during tracing, and a traced boolean cannot be converted to a Python `bool`, which raises `TracerBoolConversionError`. `lax.cond` and `lax.switch` stage both branches into the program and pick one at runtime. `jnp.where` computes both sides and selects elementwise. If the value really is configuration (a `training` flag, a layer count), mark it with `static_argnames` so each setting gets its own compiled program.

**Q: What causes a jitted function to recompile?**
**Short:** Any change to the cache key: input shapes, dtypes, weak types, shardings, pytree structure, static argument values, or a new function object.
The compiled program is specialized to an abstract signature, so variable sequence lengths, a smaller last batch, a Python float that becomes an array, an optional field that turns into `None`, a different input sharding or a changed `static_argnums` value each produce a new trace and compile. Re-wrapping `jax.jit(lambda ...)` inside a loop also misses, because the cache is keyed on the function object. Fix the signature: bucket and pad shapes, convert dtypes once, keep pytree structure fixed, and create jitted functions once.

**Q: How do you find out why a JAX training loop keeps recompiling?**
**Short:** Turn on jax_log_compiles to see each compile with timings and jax_explain_cache_misses to see which part of the cache key changed.
`jax.config.update("jax_log_compiles", True)` logs trace, lower and compile times as warnings, so a compile on every step is obvious. `jax_explain_cache_misses` prints, for each miss, the closest previous key and what differs, for example input `x` was `i32[3]` and is now `f32[3]`. Run the first few hundred steps with both on in any new script. Then add a persistent compilation cache so restarts and other hosts skip the remaining compiles.

**Q: Why is timing a JAX function with time.time around the call misleading?**
**Short:** Dispatch is asynchronous, so the call returns when work is enqueued, and the first call also includes trace and compile time.
A jitted call hands work to the device and returns an array future. Measuring around the call times Python dispatch, which can look tens of times faster than reality. Call once to warm up, then time `f(x).block_until_ready()` over many iterations and report the median. The same rule applies to comparing JAX against PyTorch, where `torch.cuda.synchronize()` plays the same role.

**Q: What is a jaxpr and why does JAX need one?**
**Short:** A jaxpr is JAX's typed, functional intermediate representation of a traced function, the common input that grad, vmap, jit and shard_map transform or lower.
It lists typed input variables, a flat sequence of primitive applications (`sin`, `mul`, `dot_general`, `reduce_sum`, `cond`, `scan`) and outputs, with no Python left. Because every transformation is an interpreter over jaxprs, they compose: `vmap` adds a batch dimension to each primitive through batching rules, `grad` linearizes and transposes, and `jit` lowers the result to StableHLO. Print one with `jax.make_jaxpr(f)(x)` when you need to see what your Python actually traced into, for example to spot an unrolled loop.

**Q: How do you compute per-example gradients in JAX?**
**Short:** Write the loss for one example and map its gradient over the batch with vmap, using in_axes None for params and 0 for inputs and labels.
`jax.vmap(jax.grad(loss_one), in_axes=(None, 0, 0))(params, x, y)` returns a pytree shaped like `params` with a leading batch axis on each leaf, computed in one XLA program rather than a Python loop. Wrap it in `jit`. This is how DP-SGD clips per-example gradients and how gradient-norm or influence diagnostics are computed. Memory scales with batch size times parameter count, so chunk the batch for large models.

**Q: What is a pytree, and what are the common pytree bugs?**
**Short:** A pytree is a nested container of lists, tuples, dicts, None and registered classes whose leaves are arrays; structure changes and unregistered classes are the usual bugs.
JAX flattens every argument into leaves plus a treedef, and the treedef is part of the jit cache key. `None` is a node with no leaves, so a field that is sometimes `None` and sometimes an array changes the structure and forces a retrace. A plain class that is not registered is treated as a single opaque leaf and fails inside transformations. Register dataclasses with `jax.tree_util.register_dataclass`, keep metadata fields hashable and stable, and use `jax.tree.map` instead of hand-written recursion.

**Q: Why can jnp.where produce NaN gradients even when the forward value is correct?**
**Short:** Both branches are computed, and the discarded branch's gradient is multiplied by zero, but zero times NaN or infinity is NaN, so the gradient is poisoned.
`jnp.where(x > 0, jnp.sqrt(x), 0.0)` evaluates `sqrt` on negative inputs, and `jnp.where(p > 0, jnp.log(p), 0.0)` evaluates `log(0)`. The forward pass discards those values, but backpropagation through the unused branch produces `0 * inf` or `0 * nan`. The fix is the double `where`: first replace unsafe inputs with a safe value, then apply the op, then select. Library functions like `xlogy` already do this.

**Q: Why are JAX arrays immutable, and is x.at[i].set(v) slow?**
**Short:** Immutability keeps functions pure so they can be traced and transformed; under jit XLA performs the update in place when the old buffer is no longer used, so it costs nothing extra.
In-place mutation would make tracing and differentiation ambiguous, since a jaxpr is a functional dataflow graph. `x.at[idx].set(v)`, `.add`, `.mul` and `.min` return a new array semantically. Outside `jit` that does copy, which is why a Python loop of `.at[].set` calls in eager mode is slow. Inside `jit`, XLA's buffer analysis reuses the input buffer, and `donate_argnums` extends the same reuse across the function boundary.

**Q: How does randomness work in JAX, and what is the classic bug?**
**Short:** Random functions are pure functions of an explicit key, so you must split keys; reusing one key gives identical random numbers every time.
`jax.random.key(0)` creates a key, `jax.random.split(key)` derives independent subkeys, and `jax.random.normal(subkey, shape)` is deterministic given the subkey. This makes randomness reproducible and safe under `vmap` and `pmap`, since there is no hidden global state. The classic bug is carrying the same key in the train state without splitting, which repeats the same dropout mask or augmentation on every step. Split once per use and carry the new key forward.

**Q: When should you use static_argnums or static_argnames, and what goes wrong?**
**Short:** Use them for hashable configuration values that change the program structure and take few distinct values; a frequently changing static value recompiles on each change.
Static arguments are treated as Python constants during tracing and hashed into the cache key, so a `training: bool` flag or a layer count is a good fit. A learning rate, step counter or batch-dependent integer marked static triggers a compile for every new value. Arrays cannot be static because they are not hashable. If a value only enters arithmetic, pass it as a traced array instead.

**Q: What is the difference between Explicit, Auto and Manual sharding in JAX?**
**Short:** Explicit puts shardings in array types and errors on ambiguity, Auto lets the compiler propagate shardings from hints, and Manual via shard_map gives you per-device code and explicit collectives.
Mesh axes default to Explicit, where `jax.typeof` shows types like `float32[1024@data,4096@model]` even under `jit` and an op with an unclear output sharding fails at trace time. Auto axes are invisible in types, and `with_sharding_constraint` hints guide the propagation pass, which can surprise you with large all-gathers. Manual mode, entered by `jax.shard_map`, shows local shapes and requires `psum`, `all_gather` and friends. Pick Explicit for predictability, Auto for brevity, and Manual for custom communication.

**Q: What does shard_map give you that jit with sharded inputs does not?**
**Short:** Control over the per-device program and the exact collectives, for patterns the compiler will not choose such as ring communication overlapped with compute or expert-parallel all_to_all.
Inside `shard_map` each instance sees its local shard, for example `[128, d]` of a `[1024, d]` array split eight ways, and you call collectives by mesh axis name. `in_specs` describe how inputs are split, and `out_specs` describe how outputs are concatenated or promise replication, which `check_vma` verifies. Standard data, FSDP and tensor parallelism are less code with `jit` and sharded arrays. Use `shard_map` for ring attention, collective matmul overlap or a custom reduction order.

**Q: What is XLA operator fusion and why does it matter for performance?**
**Short:** Fusion merges chains of ops into one kernel so intermediates stay in registers or on-chip memory instead of round-tripping through HBM, which is what limits elementwise code.
Most activation, normalization and elementwise math is memory bound: each unfused op reads and writes its whole tensor. An 8-op chain on 256 MB of float32 moves about 4 GB unfused and 512 MB fused. XLA fuses elementwise ops into producers and consumers and into reduction prologues and epilogues automatically. It cannot avoid materializing an intermediate the math needs in full, such as attention scores, which is where hand-written kernels come in.

**Q: How do you see what XLA actually compiled?**
**Short:** Use jit(f).lower(args) for StableHLO and .compile().as_text() for the optimized HLO, plus cost_analysis, memory_analysis, XLA_FLAGS dumps and a profiler trace.
The lowered text shows what JAX emitted, one op per call. The compiled text shows fusions, layouts and the collectives the partitioner inserted, so grep it for `all-gather` or `all-reduce` when memory or step time is off. `cost_analysis()` gives a FLOP estimate and `memory_analysis()` gives buffer sizes. For time, wrap steps in `jax.profiler.trace` and read the trace in Perfetto.

**Q: When should you write a Pallas kernel instead of relying on XLA?**
**Short:** Only after profiling shows a hot operation that XLA cannot make efficient, typically one that materializes a large intermediate or needs a ragged or paged memory layout.
Pallas kernels operate on blocks described by a `grid` and `BlockSpec`s, with `Ref`s into fast memory, and lower through Mosaic on TPU or Triton and Mosaic GPU on GPU. Flash attention is the canonical win: tile the score matrix and keep a running softmax so `[seq, seq]` never hits HBM. Elementwise chains and matmul epilogues gain nothing because XLA already fuses them. Test with `interpret=True` on CPU, then benchmark on each backend you support.

**Q: Why use lax.scan over layers instead of a Python for loop?**
**Short:** A Python loop unrolls into the jaxpr, so compile time grows with depth; scan over stacked weights compiles the layer body once.
For a 48-layer transformer, a Python loop traces 48 copies of the block, and XLA compiles all of them, which can take many minutes. Stacking each layer's parameters along a leading axis and scanning compiles one body regardless of depth, with step time close to the unrolled version. Combine it with `jax.checkpoint` inside the body for activation memory. Unroll only small, fixed loops where the per-iteration overhead matters.

**Q: What does jax.checkpoint (remat) trade, and how do policies help?**
**Short:** It discards forward activations and recomputes them during the backward pass, trading extra compute for lower activation memory; policies choose which values to keep.
Full remat costs up to roughly one extra forward pass per step and gives the lowest memory. Policies such as `jax.checkpoint_policies.dots_with_no_batch_dims_saveable` keep matmul outputs without batch dimensions and recompute cheaper elementwise work, which often recovers most of the speed. Apply it per layer, usually inside a `scan` body. Measure both step time and peak memory, because the best policy depends on the model and the chip.

**Q: What does donate_argnums do and what is the gotcha?**
**Short:** It lets XLA reuse an input buffer for an output, avoiding a second copy of params and optimizer state; the donated input is deleted and must not be read afterwards.
For AdamW in fp32, params plus two moments are 12 bytes per parameter, so donating the train state avoids holding two copies of that during the update. After the call, the old arrays are invalid and reading them raises an error, which bites logging hooks that kept a reference. JAX warns when a donated buffer could not be matched to any output. Donate the state argument of the training step and read metrics only from return values.

**Q: Why might a JAX float32 result differ from NumPy by more than rounding error?**
**Short:** Default matmul precision on TPU computes float32 in bfloat16 and on recent GPUs uses TF32, and 64-bit types are disabled by default.
`Precision.DEFAULT` trades accuracy for speed: one bfloat16 pass on TPU, TF32 on A100 and H100. `HIGH` uses three bfloat16 passes and `HIGHEST` six on TPU, or true float32 on GPU. Run once under `jax.default_matmul_precision("highest")`: if the gap disappears, it was accumulation precision. Enable `jax_enable_x64` at startup only when you need float64, since it changes default dtypes everywhere.

**Q: When would you choose JAX over PyTorch for a new project?**
**Short:** Choose JAX for TPU training, compiler-driven sharding at large scale, or heavy use of transformations like per-example gradients; choose PyTorch when the ecosystem, checkpoints and serving stack are PyTorch.
JAX's strengths are whole-program compilation, first-class `vmap` and higher-order autodiff, and sharding annotations that the compiler turns into collectives, which is why Google's Pathways and Apple's AXLearn are built on it. Its costs are static shapes, recompilation discipline and a smaller library ecosystem. PyTorch wins on dynamic models, debugging and available tooling, and `torch.compile` narrows the compiled-performance gap on GPUs. Decide on hardware, team experience and model dynamism, not benchmark headlines.

---

## 13. Best Practices

- Turn on `jax_log_compiles` and `jax_explain_cache_misses` for the first run of every new script, and fail CI if the steady-state loop compiles more than the expected number of times.
- Fix the signature of hot functions: bucket and pad shapes, cast dtypes once, keep pytree structure constant, and create jitted functions once at module level.
- Enable the persistent compilation cache (`jax_compilation_cache_dir`) for training and serving so restarts and other hosts reuse executables.
- Keep functions pure. Carry step counters and PRNG keys in the train state, split keys once per use, and return metrics instead of writing globals.
- Donate the train state in the step function, and never read the donated input afterwards.
- Benchmark with a warm-up call and `block_until_ready()`, and report medians over many steps.
- Use `lax.scan` over stacked layers for deep models, with `jax.checkpoint` and a named policy inside the body.
- Prefer Explicit sharding for new code so ambiguous shardings fail at trace time. Grep compiled HLO for collectives before a large run.
- Use `shard_map` only for communication patterns the compiler will not choose, and keep `check_vma` on.
- Profile before writing Pallas. Test kernels with `interpret=True`, then on every backend you ship.
- Pin JAX, jaxlib and accelerator plugin versions together, and re-run numerics checks under `jax.default_matmul_precision("highest")` after upgrades.
- Use double `where` or library functions like `xlogy` for ops with singular points, and run with `jax_debug_nans` when a loss turns NaN.

---

## 14. Case Study

**Scenario (illustrative composite: the team, model and every metric below are constructed to exercise the design, not drawn from a published deployment).** A team ports a 1.3B-parameter decoder-only language model from a PyTorch GPU codebase to JAX to train on a 64-chip TPU slice. Sequences vary from 64 to 4,096 tokens. The first JAX run reaches only 18% of the expected throughput, and step times jump between 0.4 s and 45 s.

**Diagnosis pipeline.**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["First run<br/>18% of target"]) --> B("Compile log:<br/>214 compiles<br/>in 1,000 steps")
    B --> C("Bucket lengths<br/>5 shapes,<br/>persistent cache")
    C --> D("Compile time:<br/>Python loop over<br/>24 layers")
    D --> E("scan over layers<br/>+ remat policy")
    E --> F("HLO grep:<br/>all-gather of<br/>full activations")
    F --> G(["Explicit FSDP<br/>sharding, 71% MFU<br/>target reached"])

    class A io
    class B,D,F mathOp
    class C,E train
    class G base
```

**Step 1: recompilation.** With `jax_log_compiles` on, the first 1,000 steps showed 214 compiles. `jax_explain_cache_misses` named the token array's second dimension each time. The data loader yielded batches padded to the longest sequence in the batch, so almost every batch had a new shape. Bucketing to 512, 1,024, 2,048 and 4,096 (plus 256 for short-text shards) cut compiles to 5, and the persistent cache made restarts compile-free.

**Step 2: compile time.** Each of the 5 compiles took about 9 minutes because the model's forward pass was a Python loop over 24 transformer blocks, which XLA compiled as 24 separate copies. Stacking block parameters and scanning compiled one body, and compile time fell to under a minute per bucket.

**Step 3: sharding.** The team started with Auto axes and only annotated parameters. The compiled HLO showed an all-gather of the `[batch, seq, hidden]` activation before every layer norm, which also explained an out-of-memory error at the 4,096 bucket. They moved to an Explicit `("data", "model")` mesh with FSDP on `"data"` and annotated activations at block boundaries.

**BROKEN to FIX: the layer stack.**

```python
# BROKEN: Python loop over layers, unrolled into the jaxpr, compiled 24 times per bucket
def forward(params: list[Params], h: jax.Array) -> jax.Array:
    for p in params:                       # 24 blocks -> 24 copies in the HLO
        h = block(h, p)
    return h
```

```python
# FIX: stack the blocks once, scan with remat, keep activations on a fixed sharding
def stack_blocks(params: list[Params]) -> Params:
    return jax.tree.map(lambda *leaves: jnp.stack(leaves), *params)


def forward(stacked: Params, h: jax.Array) -> jax.Array:
    body = jax.checkpoint(block, policy=jax.checkpoint_policies.dots_with_no_batch_dims_saveable)

    def step(carry: jax.Array, p: Params) -> tuple[jax.Array, None]:
        carry = jax.reshard(body(carry, p), P("data", None, None))   # batch on data, rest local
        return carry, None

    h, _ = lax.scan(step, h, stacked)
    return h
```

The Python loop worked: the model trained and the loss matched the PyTorch reference. Nothing told the team that each loop iteration became a separate block of HLO, so compile time scaled with depth and multiplied by the number of shape buckets. The scan version compiles once per bucket, remat bounds activation memory, and `jax.reshard` pins the activation layout at every block boundary, so the compiler cannot choose to gather the activation.

**Results (illustrative).**

| Stage | Compiles per 1,000 steps | Compile time per shape | Median step time (2,048 bucket) | Model FLOPs utilization |
|---|---|---|---|---|
| First port | 214 | about 9 min | 2.9 s (with stalls up to 45 s) | 18% |
| + length buckets, persistent cache | 5 | about 9 min | 1.1 s | 47% |
| + scan over layers, remat policy | 5 | under 1 min | 0.95 s | 54% |
| + Explicit FSDP sharding, activation reshard | 5 | under 1 min | 0.72 s | 71% |

**Operational plan.** CI runs 200 steps of every config with compile logging and fails if the steady-state loop compiles more than once per bucket. The compiled HLO for the largest bucket is grepped for activation-sized all-gathers on each model change. Upgrades of JAX and the TPU runtime run a numerics check against a stored loss curve under `jax.default_matmul_precision("highest")` for 50 steps. A Pallas flash-attention kernel is the next candidate, and only because the profile shows the attention score buffer as the largest temporary at the 4,096 bucket.

---

## See Also

- [PyTorch Deep Dive](../pytorch_deep_dive/pytorch_deep_dive.md) - eager execution, autograd tapes, and `torch.compile` guards compared with JAX tracing
- [Distributed Training](../distributed_training/distributed_training.md) - data, tensor, pipeline and FSDP parallelism that JAX expresses as shardings
- [GPU and Hardware Optimization](../gpu_and_hardware_optimization/gpu_and_hardware_optimization.md) - memory bandwidth, tensor cores and TPUs, the hardware fusion and Pallas target
- [Training Deep Networks](../training_deep_networks/training_deep_networks.md) - mixed precision, gradient clipping and checkpointing used in the training step
- [Triton and Kernel DSLs](../../cuda/triton_and_kernel_dsls/triton_and_kernel_dsls.md) - block-level kernel programming on GPUs, the model Pallas shares
- [Privacy-Preserving ML](../privacy_preserving_ml/privacy_preserving_ml.md) - DP-SGD, which needs the per-example gradients `vmap(grad)` provides
- [Meta-Learning and Few-Shot](../meta_learning_and_few_shot/meta_learning_and_few_shot.md) - MAML-style gradients through inner loops, a natural fit for composable transformations
