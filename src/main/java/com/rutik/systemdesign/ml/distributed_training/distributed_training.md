# Distributed Training for ML

## 1. Concept Overview

Distributed training splits the work of training a machine learning model across multiple devices (GPUs) or multiple machines (nodes). It is necessary when either the dataset is too large to iterate over in reasonable time on a single GPU, or the model itself is too large to fit in a single GPU's VRAM.

There are two fundamental decomposition strategies:

- **Data parallelism**: each GPU holds a full copy of the model, processes a different batch of data, and gradients are synchronized across all GPUs after each backward pass. Linear throughput scaling: N GPUs = N times the batch per second.
- **Model parallelism**: the model is partitioned across GPUs so each GPU holds only a portion of the parameters. Required when the model does not fit on a single device. Subdivides into tensor parallelism (split within a layer) and pipeline parallelism (split between layers).

Modern large model training combines all three: data parallelism across nodes, tensor parallelism within a node (fast NVLink), and pipeline parallelism across nodes (slower interconnect).

The primary communication primitive underlying distributed training is **AllReduce**: every GPU sends its gradient tensor, the reduce operation (sum) is applied across all GPUs, and every GPU receives the result. NCCL (NVIDIA Collective Communications Library) implements AllReduce efficiently over NVLink and InfiniBand.

Running the clusters behind these jobs (checkpoint storage, failure recovery, node health and goodput) is covered in [Training Infrastructure Operations](../../mlops/training_infrastructure_operations/training_infrastructure_operations.md).

---

## 2. Intuition

One-line analogy: training a model across multiple GPUs is like having N employees each read a different chapter of a book, then voting on the best summary — each employee's "vote" (gradient) must be collected, averaged, and broadcast back to everyone before the next chapter begins.

Mental model: think of DDP (DistributedDataParallel) as a synchronized ensemble. At each step: (1) each GPU independently computes a forward pass and backward pass on its local data batch; (2) the NCCL AllReduce operation sums and averages gradients across all GPUs — this is the synchronization point; (3) every GPU applies the identical gradient update to its model copy. All copies stay in sync because they start from the same weights and receive the same gradient delta.

Why it matters: GPT-3 (175B parameters) training required approximately 3.14 × 10^23 FLOP — on a single A100 GPU (312 TFLOP/s, ~40% utilization) this would take about 80 years. With 1,024 A100 GPUs at 45% MFU (model FLOP utilization) it takes about 25 days. NVIDIA's Megatron-LM paper estimates 34 days for the same GPUs and rate, because it also counts the forward passes that activation recomputation repeats.

Key insight: communication is the bottleneck in distributed training, not compute. GPU compute has scaled 100x in 10 years; network bandwidth has scaled 10x. Reducing communication volume (gradient compression, mixed precision, FSDP sharding) is as important as increasing FLOP/s.

---

## 3. Core Principles

**Synchronous vs asynchronous training**: synchronous (the default) requires all GPUs to complete their backward pass before AllReduce — stragglers slow everyone down. Asynchronous (parameter server pattern) allows parameter updates without waiting — risk of stale gradients causing convergence instability. Synchronous DDP is the production standard.

**Linear scaling rule**: when scaling from 1 GPU to N GPUs, the global batch size scales proportionally (local_batch × N), and the learning rate should scale by the same factor. For scale-ups beyond about 8x, the full LR can diverge in the first steps; use warmup (ramp LR over 5 epochs) to stabilize.

```
global_batch = local_batch x N
scaled_lr    = base_lr x N
```

**What this actually says.** "Adding GPUs does not make each step better-informed for free — it silently makes your batch N times bigger, and a batch N times bigger deserves a step N times longer, or you are throwing away the extra information you just paid for."

The rule is a statement about *keeping training equivalent*, not about going faster. Scale the GPUs and leave the LR alone, and you will train the same number of steps on N times more data per step while moving the same distance each step — you have bought N times the compute and converted it into nothing.

| Symbol | What it is |
|--------|------------|
| `local_batch` | Samples processed per GPU per step. Set by what fits in VRAM, not by the math |
| `N` | Number of data-parallel workers (`world_size`). The multiplier on everything |
| `global_batch` | `local_batch x N`. The batch the optimizer actually sees, since AllReduce averages across all ranks |
| `base_lr` | The learning rate tuned for the single-GPU baseline. Meaningless without the batch size it was tuned at |
| `scaled_lr` | `base_lr x N`. The rate that keeps per-epoch progress equivalent |
| warmup | Ramping `base_lr -> scaled_lr` over the first few epochs, because the full scaled LR is unstable on a randomly-initialized model |

**Walk one example.** A run tuned at `local_batch = 64`, `base_lr = 1e-3` on one GPU, moved to 8 GPUs:

```
  1 GPU  : global batch =  64 x 1 =   64      lr = 0.001
  8 GPUs : global batch =  64 x 8 =  512      lr = 0.001 x 8 = 0.008

  Steps per epoch on a 1M-sample dataset:
    1 GPU  : 1,000,000 /  64 = 15,625 steps
    8 GPUs : 1,000,000 / 512 =  1,953 steps    <- 8x fewer optimizer steps

  Same ground covered per epoch: 1,953 steps x 0.008 == 15,625 steps x 0.001
```

The published reference point is Goyal et al.'s ResNet-50 result: batch 256 at `lr = 0.1`, scaled to batch 8,192 (a `32x` jump) at `lr = 3.2`, matching single-node accuracy — but only with a gradual 5-epoch warmup. Without warmup that same run ended at 24.84% top-1 error against 23.60% for the small batch, because an untrained network changes quickly and a `32x` step is too large for it.

**Gradient accumulation**: simulate a larger batch without more GPUs by accumulating gradients over M steps before calling `optimizer.step()`. Effective batch = local_batch × n_gpus × accumulation_steps. Useful when a single step's batch does not fit in VRAM.

**Put simply.** "Run the batch you can afford several times in a row, add up the gradients instead of applying them, and only step the optimizer once at the end — the optimizer cannot tell the difference between that and one big batch."

Trading wall-clock time for VRAM is the entire deal. Accumulation buys you the *statistics* of a large batch on hardware that can only hold a small one; it buys you no speed whatsoever, and if implemented carelessly it costs speed.

| Symbol | What it is |
|--------|------------|
| `M` | `accumulation_steps` — how many micro-batches you sum before stepping |
| `local_batch` | The micro-batch that actually fits in VRAM. The binding constraint |
| `n_gpus` | Data-parallel world size. Multiplies in exactly as it does without accumulation |
| effective batch | `local_batch x n_gpus x M`. The batch the optimizer's update statistically corresponds to |
| `loss / M` | The rescaling you must not forget — summing `M` gradients without it gives an `M`-times-too-large step |
| `no_sync()` | Suppresses AllReduce on the `M-1` intermediate backward passes. Without it you pay `M x` the communication |

**Walk one example.** Target effective batch of 256, reached three different ways:

```
  route                     local  x  gpus  x  M   =  effective   optimizer steps/epoch
  ------------------------------------------------------------------------------------
  32 GPUs, no accumulation     8   x   32   x  1   =    256           N
  8 GPUs, M = 4                8   x    8   x  4   =    256           N
  1 GPU,  M = 32               8   x    1   x 32   =    256           N

  All three produce the SAME update. They differ only in wall-clock time.
```

**What it costs.** On the 8-GPU, `M = 4` route:

```
  forward+backward passes per optimizer step :  4x   (unavoidable -- this IS the mechanism)
  wall-clock per optimizer step              :  ~4x
  activation memory held                     :  1x   (freed after each micro-batch)
  gradient memory held                       :  1x   (accumulated in place, not stacked)

  AllReduce calls per optimizer step:
    with    no_sync()  :  1     <- correct
    without no_sync()  :  4     <- 4x the communication for zero benefit
```

The memory rows are the point: activations are freed after each micro-batch, and gradients accumulate into the same buffer rather than stacking, so peak VRAM tracks `local_batch` and not the effective batch. The `no_sync()` row is Pitfall 5 in Section 10 — a team that skipped it paid `4x` the communication and ran 2.8x slower than plain DDP.

**Checkpointing discipline**: a full (single-file) state dict is written by rank 0 only, so N processes never write the same file at once; a sharded save is the opposite, with every rank writing its own shard. With FSDP2, each rank holds a shard: use `torch.distributed.checkpoint.state_dict.get_model_state_dict` to gather a full state dict for a single-file save, or save the default sharded form in parallel with `torch.distributed.checkpoint.save` and skip the gather entirely.

**MFU (Model FLOP Utilization)**: actual FLOP/s ÷ peak theoretical FLOP/s. A100 peak is 312 TFLOP/s (dense BF16). Well-tuned LLM training achieves 38-45% MFU. Memory-bound operations (layer norms, embeddings) drag MFU down; computation-bound (large matmuls) push it up.

---

## 4. Types / Architectures / Strategies

**DataParallel (DP) — never use for multi-GPU**
Single-process, multi-thread, one GPU is the master. Master sends model to other GPUs, collects gradients back — creates a bottleneck on the master GPU. Memory imbalanced (master holds activations + gradients for all GPUs). The PyTorch docs say to use `DistributedDataParallel` instead of this class for multi-GPU training even on a single node; DP survives only in older codebases you may inherit.

**DistributedDataParallel (DDP)**
Multi-process (one process per GPU), symmetric AllReduce — no master bottleneck. Uses NCCL backend over NVLink/InfiniBand. Overlaps gradient communication with backward computation (gradient buckets: default bucket size 25 MB). The production standard for data-parallel training on 1-64 GPUs.

**FSDP2 (`fully_shard`)**
Converts each parameter to a per-parameter `DTensor` with a `Shard(dim=0)` placement, in place — not the FlatParameter-per-wrapper approach of the original FSDP class (deprecated; `fully_shard` is the current frontend). Each rank holds 1/N of every parameter, individually addressable rather than flattened into one opaque buffer. Before each forward pass, parameters are gathered via AllGather; after the backward pass, gradients are reduced via ReduceScatter. Memory per GPU scales as ~1/N of model size, enabling training models that exceed single-GPU VRAM. Overhead: up to 1.5x the communication volume of DDP (two AllGathers and one ReduceScatter against one AllReduce), but enables models 10-100x larger. Per-parameter DTensor sharding also means sharded state dicts need no communication to save or load, and it composes directly with tensor and pipeline parallelism through a shared `DeviceMesh`.

**HSDP (Hybrid Sharded Data Parallel)**
Full sharding across every GPU in a cluster sends each layer's AllGather and ReduceScatter over the slow inter-node network. HSDP splits the GPUs into a 2D `DeviceMesh`: shard within a group (usually one node of 8 GPUs on NVLink) and replicate across groups (nodes on InfiniBand). Parameters, gradients and optimizer state are sharded 8 ways inside the node; after backward, each GPU's gradient shard is AllReduced with the matching shard on the other nodes. With FSDP2, passing a 2D mesh to `fully_shard` gives HSDP: dimension 0 replicates, dimension 1 shards.

Worked numbers for a 7B model on 8 nodes x 8 H100 with mixed-precision Adam (16 bytes per parameter of state): full FSDP over 64 GPUs holds `112 GB / 64 = 1.75 GB` of state per GPU, but every per-layer collective crosses nodes. HSDP holds `112 GB / 8 = 14 GB` per GPU, keeps the per-layer AllGather and ReduceScatter on NVLink (900 GB/s per GPU), and sends only one gradient AllReduce per step over InfiniBand, on a 1/8 shard: `14 GB bf16 gradients / 8 = 1.75 GB` per GPU. When the model state fits in one node's memory, HSDP trades memory you have for inter-node traffic you do not want. Each replica group also holds a full copy of the model, which is what makes per-group fault tolerance (torchft, below) possible.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph N0[Node 0 - replica 0]
        A0[GPU 0..7<br/>1/8 shard each]
    end
    subgraph N1[Node 1 - replica 1]
        A1[GPU 0..7<br/>1/8 shard each]
    end
    subgraph N2[Node 2 - replica 2]
        A2[GPU 0..7<br/>1/8 shard each]
    end
    A0 -. AllGather + ReduceScatter<br/>per layer, NVLink .-> A0
    A0 <== gradient AllReduce<br/>once per step, InfiniBand ==> A1
    A1 <== gradient AllReduce ==> A2

    class A0,A1,A2 train
```

**DeepSpeed ZeRO**
The factors are the limits for many GPUs. Stage 1: shard only optimizer states, up to 4x less memory. Stage 2: + gradient sharding, up to 8x less. Stage 3: + parameter sharding, the same memory and the same AllGathers as FSDP. ZeRO-Infinity offloads to CPU RAM and NVMe SSD for near-infinite model capacity.

**Tensor Parallelism (TP)**
Split individual matrix multiplications across GPUs. A linear layer (A × W) with weight W split column-wise: each GPU computes partial results, then AllReduce to combine. Requires fast NVLink (within a node, 600 GB/s A100). Megatron-LM implements column-parallel and row-parallel linear layers.

**Pipeline Parallelism (PP)**
Split model layers into stages, each stage on a different node. Data flows forward through stages (forward pass) then backward through stages (backward pass). GPUs are idle while waiting for the next micro-batch — "pipeline bubble." More micro-batches shrink its share. The 1F1B schedule has the same bubble as GPipe but holds fewer activations; interleaved 1F1B gives each GPU several smaller stages and shrinks the bubble itself.

**3D Parallelism**
DP × TP × PP: data parallel across super-nodes, tensor parallel within a node, pipeline parallel across nodes. Used for 100B+ parameter models. Megatron-Turing NLG (530B) used 8-way TP × 35-way PP, so 280 GPUs for one copy of the model, and data parallelism across several copies.

Two more mesh dimensions appear in LLM-scale jobs and are covered in the LLM section. **Context parallelism** shards the sequence dimension of long inputs across GPUs and passes key/value blocks between them with ring attention; see [Context Windows and Long Context](../../llm/context_windows_and_long_context/context_windows_and_long_context.md). **Expert parallelism** places the experts of a mixture-of-experts layer on different GPUs and routes tokens to them with all-to-all collectives; see [Mixture of Experts](../../llm/mixture_of_experts/mixture_of_experts.md). With these, a job's `DeviceMesh` can have up to five dimensions: replicate, shard, tensor, pipeline, and context or expert.

**Fault tolerance and elastic recovery**
Synchronous training has no slack for a dead rank: when one process crashes or its node drops, every other rank blocks inside its next collective until the process-group timeout fires (10 minutes by default for NCCL). The recovery layers, from oldest to newest:

| Layer | What it does on a lost rank | What you lose |
|---|---|---|
| `torchrun` (TorchElastic) | Tears down every worker and restarts the whole group, up to `--max-restarts` times; `--nnodes=MIN:MAX` lets it restart on fewer nodes | All steps since the last checkpoint, plus restart and reload time |
| `torch.distributed.checkpoint` (DCP) | Every rank writes its own shard; load reshards to the new world size, so a 16-node checkpoint loads on 15 nodes | Nothing beyond the checkpoint interval |
| In-place process-group reconfiguration (PyTorch 2.14, experimental) | Surviving processes rebuild the process group in place instead of exiting; supported on Gloo and on the rewritten NCCL backend (the `nccl2` preview in 2.14, the default `backend="nccl"` from PyTorch 2.15) | The in-flight step; the APIs are experimental |
| torchft (per-step fault tolerance) | With DDP or HSDP, a Lighthouse server tracks which replica groups are alive each step; the live groups form a quorum and keep training, and a recovered group copies weights from a healthy peer and rejoins at a step boundary | Only the failed replica group's share of the current step |
| Flight Recorder | Keeps a per-rank ring buffer of recent collectives; the dump shows which rank stopped at which collective. Backend-agnostic since PyTorch 2.14 (NCCL-only before) | Nothing; it is a diagnosis tool |

torchft (Meta PyTorch, presented at PyTorch Conference 2024) works on the replicate dimension because each replica group holds a full copy of the model. Each step, every group's Manager asks the Lighthouse for a quorum; the gradient AllReduce runs only over the groups in that quorum, through fault-tolerant process groups that can be reinitialized without killing the job. A failure inside a replica group still takes that group down, so smaller groups mean a smaller blast radius but less sharding. torchft also implements LocalSGD and DiLoCo, which synchronize replicas every few hundred steps instead of every step, for training across clusters with slow links.

A straggler is the opposite case: no rank is lost, one is slow, so it needs per-rank step-time monitoring and node replacement rather than reconfiguration. Since PyTorch 2.15 the rewritten NCCL backend is the default for `backend="nccl"` and carries a flight recorder that dumps on hangs; `backend="nccl-legacy"` or `TORCH_DIST_USE_NCCL2=0` on every rank restores the old implementation for 2.15 only.

### The Scaling Math: Data Parallel vs Model Parallel

The two strategies divide different quantities, and that single difference determines everything else:

```
  Data parallel across N devices:
    memory per device      = M                (unchanged -- full replica)
    throughput             = N x single       (each device does a full step)
    sync points per step   = 1                (one gradient AllReduce)
    max trainable model    = whatever fits on ONE device

  Model parallel across N devices:
    memory per device      = M / N            (each holds a slice)
    throughput             = up to N x single, minus sync (TP) or bubble (PP)
                             1 x single if the layers simply run in turn on one batch
    sync points per step   = 2 per layer (TP) or 1 per stage boundary (PP)
    max trainable model    = N x device VRAM
```

**The idea behind it.** "Data parallel divides the *batch* and leaves the memory alone; model parallel divides the *model*, so it divides memory and work, but it pays for that with much more traffic. You add data parallelism to go faster, and model parallelism when the model does not fit."

Reading them as substitutes is the classic mistake. With tensor parallelism, eight GPUs each do an eighth of every matmul, so one sample finishes sooner, but the GPUs must combine their results in every layer. With pipeline parallelism, eight stages work at the same time only while enough micro-batches are in flight: the speedup is `N x m / (m + N - 1)` for `m` micro-batches. With one micro-batch the stages run in turn, and eight GPUs are as fast as one. Data parallelism syncs once per step, so it is the cheapest way to add speed once the model fits.

| Symbol | What it is |
|--------|------------|
| `M` | Total resident state per model replica: params + grads + optimizer state (see the 16 bytes/param breakdown in Section 5) |
| `N` | Number of devices the strategy spans |
| throughput | Samples processed per second, relative to one device |
| sync point | A collective every device must reach before proceeding. Each one exposes network latency |
| TP | Tensor parallel — splits a single matmul. Two AllReduces per transformer block, so it needs NVLink |
| PP | Pipeline parallel — splits the layer stack. Only activations cross stage boundaries, so it tolerates Ethernet |

**Walk one example.** A 7B model in BF16 with Adam needs `M = 112 GB` of resident state against an 80 GB A100:

```
  8 GPUs, pure data parallel:
    memory per GPU   = 112 GB        -> EXCEEDS 80 GB. Will not launch.
    throughput       = 8x
    verdict          : fastest option, but impossible for this model

  8 GPUs, pure model parallel (8-way TP):
    memory per GPU   = 112 / 8 = 14 GB   -> fits comfortably
    throughput       = below 8x          -> each layer waits for its AllReduces
    verdict          : it runs and it is faster, but the traffic binds it to NVLink

  8 GPUs, FSDP / ZeRO-3 (shards state, keeps data parallelism):
    memory per GPU   = 112 / 8 = 14 GB   -> fits
    throughput       = ~7x               -> still 8 independent data shards
    verdict          : the reason FSDP exists
```

FSDP is the resolution of the dilemma: it achieves model-parallel *memory* while preserving data-parallel *throughput*, paying for it with up to 1.5x the communication of DDP. That is why Section 9 sends you to DDP first and to FSDP when memory fails. Tensor or pipeline parallelism comes in when FSDP's per-layer AllGathers get too slow or one layer does not fit. Large jobs then stack data parallelism on top, which is exactly what 3D parallelism is.

**Why 3D parallelism has the shape it does.** Megatron-Turing NLG's `8-way TP x 35-way PP` layout, 280 GPUs per copy of the model, is not arbitrary: TP is set to 8 because that is the number of GPUs sharing one node's NVLink fabric, PP spans nodes because it only ships activations across the slow link, and DP takes whatever is left over to recover throughput. Each axis is matched to the interconnect that can afford its traffic.

---

## 5. Architecture Diagrams

### Three ways to split the work: data vs tensor vs pipeline parallel

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph DP["Data parallel — split the batch"]
        dp0["GPU0\nfull model\nbatch shard 0"]
        dp1["GPU1\nfull model\nbatch shard 1"]
        dp0 <-->|"AllReduce grads"| dp1
    end
    subgraph TP["Tensor parallel — split each layer"]
        tp0["GPU0\nW columns 0..k/2"]
        tp1["GPU1\nW columns k/2..k"]
        tp0 <-->|"AllReduce per layer"| tp1
    end
    subgraph PP["Pipeline parallel — split the layers"]
        pp0["GPU0\nlayers 0..15"] --> pp1["GPU1\nlayers 16..31"]
    end

    class dp0,dp1 train
    class tp0,tp1 mathOp
    class pp0,pp1 base
```

Data parallel replicates the whole model and only syncs gradients (one AllReduce per step); tensor parallel splits a single weight matrix and syncs inside every layer (needs NVLink); pipeline parallel splits the layer stack and passes activations between stages. 3D parallelism combines all three: TP inside a node, PP across nodes, DP across replica groups.

### DDP: data-parallel training with gradient AllReduce

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph N0["Node 0"]
        g0["GPU0\ncopy · batch_0"]
        g1["GPU1\ncopy · batch_1"]
    end
    subgraph N1["Node 1"]
        g4["GPU4\ncopy · batch_4"]
        g5["GPU5\ncopy · batch_5"]
    end
    g0 --> ar(("AllReduce\nsum grads · NCCL"))
    g1 --> ar
    g4 --> ar
    g5 --> ar
    ar --> upd["Averaged gradient\nbroadcast to every GPU\nidentical update applied"]

    class g0,g1,g4,g5 train
    class ar mathOp
    class upd base
```

Every GPU holds a full model copy and a different data shard; after the backward pass NCCL AllReduce sums and averages gradients across all 8 GPUs, then each GPU applies the identical update — which is why all copies stay in lockstep with no master bottleneck.

### FSDP2 / ZeRO-3: shard params, grads, and optimizer state

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph shards["Persistent shards — 1/N per GPU"]
        s0["GPU0\nparam+grad+optim\nshard 0"]
        s1["GPU1\nshard 1"]
        s2["GPU2\nshard 2"]
        s3["GPU3\nshard 3"]
    end
    shards -->|"AllGather (pre-forward)"| full["Full param tensor\nfor current layer\nfreed after use"]
    full --> fwd["Forward + backward\non local micro-batch"]
    fwd -->|"ReduceScatter (post-backward)"| shards

    class s0,s1,s2,s3 train
    class full mathOp
    class fwd base
```

Each rank permanently holds only 1/N of parameters, gradients, and optimizer state — with mixed-precision Adam that is `P × 16 bytes / N` for a model of `P` parameters (2 BF16 param + 2 BF16 grad + 12 FP32 master/m/v; the itemized bill is below), so 7B on 64 GPUs is `112 GB / 64 = 1.75 GB` per rank — in FSDP2 each parameter is its own per-parameter `DTensor` shard rather than a flattened buffer. Before a layer runs, AllGather transiently materializes its full weights, which are freed right after; after backward, ReduceScatter distributes reduced gradients back to shards — trading up to 1.5× the communication of DDP for a linear cut in per-GPU memory.

<!-- clip only-one-layer-is-whole-at-a-time -->

### Pipeline parallelism: 1F1B schedule and the bubble

```
Pipeline Parallelism (4 stages, 4 micro-batches, 1F1B schedule)

time     1   2   3   4   5   6   7   8   9  10  11  12  13  14
Stage 0 [F1][F2][F3][F4] .   .   .  [B1] .  [B2] .  [B3] .  [B4]
Stage 1  .  [F1][F2][F3] .   .  [B1][F4][B2] .  [B3] .  [B4] .
Stage 2  .   .  [F1][F2] .  [B1][F3][B2][F4][B3] .  [B4] .   .
Stage 3  .   .   .  [F1][B1][F2][B2][F3][B3][F4][B4] .   .   .

F=forward, B=backward, one slot each. "." = idle: 6 of 14 slots in every stage
```

Each stage owns a slice of layers. The dots are the "bubble": a stage sits idle until the stage before it hands over a micro-batch, or the stage after it hands back a gradient. The idle time is (p-1)/m of the useful time for p stages and m micro-batches, 3/4 here. With 8 micro-batches it is 3/8, still 6 idle slots but out of 22. GPipe, which runs all forwards and then all backwards, idles for the same 6 slots, but every stage must hold the activations of all m micro-batches. In 1F1B, stage 0 holds at most p of them and the last stage 1.

<!-- clip stages-wait-while-the-pipe-fills -->

### DDP scaling efficiency: ideal vs measured

```mermaid
xychart-beta
    title "DDP scaling: ideal linear (line) vs measured throughput (bars)"
    x-axis "Number of GPUs" [1, 8, 16, 32, 64]
    y-axis "Throughput (x single-GPU)" 0 --> 64
    bar "measured" [1, 7.6, 14.8, 28.5, 54]
    line "ideal linear" [1, 8, 16, 32, 64]
```

The straight line is perfect linear scaling; the bars are realistic measured throughput. The gap widens with scale because AllReduce communication grows with GPU count — the reason well-tuned DDP lands at ~90-95% efficiency and why communication, not compute, is the scaling bottleneck.

Where those bar heights come from:

```
  efficiency = T_compute / (T_compute + T_comm_exposed)
  speedup    = N x efficiency

  T_comm_exposed = T_comm x (1 - overlap_fraction)
```

**Stated plainly.** "You only get credit for the fraction of the step spent doing math. Every millisecond a GPU spends waiting on the network — and cannot hide behind computation it was going to do anyway — comes straight off your speedup."

The `overlap_fraction` term is the one people forget, and it is what DDP's `bucket_cap_mb=25` setting exists to control. Gradients for the last layers are ready long before the backward pass reaches the first layer, so DDP fires an AllReduce per full 25 MB bucket while the backward pass continues. Communication that overlaps with compute is invisible; only the leftover is charged.

<!-- clip bucket-leaves-while-backward-still-runs -->

| Symbol | What it is |
|--------|------------|
| `T_compute` | Time for one local forward + backward. Constant per GPU under weak scaling — this is why the batch grows with `N` |
| `T_comm` | Total wall-clock the AllReduce would take if nothing overlapped it |
| overlap_fraction | Share of `T_comm` hidden behind the backward pass by gradient bucketing. `0.75` is typical for a well-tuned run |
| `T_comm_exposed` | The un-hidden remainder. The only communication that actually costs you |
| efficiency | Fraction of ideal linear scaling achieved. `1.0` would be perfect |
| `N x efficiency` | The bar height on the chart above |

**Walk one example.** A 1.5B model (gradients in BF16 = 3.0 GB) on 8 GPUs, `T_compute = 100 ms`, intra-node NVLink at 250 GB/s effective NCCL bandwidth:

```
  ring volume per GPU = 2 x (8 - 1) / 8 x 3.0 GB     = 5.25 GB
  T_comm              = 5.25 GB / 250 GB/s           = 21.0 ms

  Without overlap:
    step time  = 100 + 21.0                          = 121.0 ms
    efficiency = 100 / 121.0                         = 82.6%
    speedup    = 8 x 0.826                           = 6.6x

  With 75% of communication hidden behind the backward pass:
    T_comm_exposed = 21.0 x 0.25                     =   5.25 ms
    step time      = 100 + 5.25                      = 105.25 ms
    efficiency     = 100 / 105.25                    = 95.0%
    speedup        = 8 x 0.950                       = 7.60x    <- the chart's bar
```

That 6.6x-to-7.6x jump is bought entirely by bucketing, with no change to hardware, batch size, or model — which is why `bucket_cap_mb` is worth tuning and why `find_unused_parameters=True` (which forces DDP to wait and re-scan the graph before it can bucket) is called out as costly in the Section 6 code.

**Why the gap widens at 64 GPUs.** Not because the volume grows — it barely does:

```
    N = 8   ->  ring volume 5.250 GB
    N = 64  ->  ring volume 5.906 GB     (only 12.5% more data)
```

The damage is that the traffic now crosses node boundaries. At 80 GB/s effective inter-node bandwidth instead of NVLink's 250 GB/s:

```
  T_comm         = 5.906 GB / 80 GB/s   = 73.8 ms
  T_comm_exposed = 73.8 x 0.25          = 18.5 ms
  efficiency     = 100 / 118.5          = 84.4%
  speedup        = 64 x 0.844           = 54.0x    <- the chart's 64-GPU bar
```

Efficiency fell from 95% to 84% almost entirely because the interconnect got ~3x slower, not because there is more to send. This is the quantitative version of "communication is the bottleneck": the scaling curve bends at the node boundary, and every mitigation in this module — mixed precision (halves the gradient bytes), gradient compression, hierarchical AllReduce (reduce within a node over NVLink first, then across nodes) — is an attack on one of the three numbers in that division.

### Per-GPU memory by sharding strategy (7B model)

```mermaid
xychart-beta
    title "Per-GPU memory, 7B model, Adam mixed precision, 8-way sharding"
    x-axis "Strategy" ["DDP", "ZeRO-1", "ZeRO-2", "ZeRO-3 / FSDP"]
    y-axis "GB per GPU" 0 --> 120
    bar "per-GPU memory" [112, 40, 26, 14]
    line "A100 80 GB" [80, 80, 80, 80]
```

DDP replicates all ~16 bytes/param (params + grads + fp32 master + Adam m/v) = 112 GB, which does not fit under the 80 GB A100 ceiling (the flat line); ZeRO-1 shards optimizer state, ZeRO-2 adds gradients, and ZeRO-3/FSDP shards everything down to ~14 GB — each stage trading more communication for less resident memory.

The "16 bytes/param" is not a rule of thumb; it is an itemized bill:

```
  bytes_per_param = 2 (BF16 param) + 2 (BF16 grad)
                  + 4 (FP32 master weight) + 4 (Adam m) + 4 (Adam v)
                  = 16

  memory_per_gpu = params x bytes_per_param, with each term divided
                   by N only if that ZeRO stage shards it
```

**In plain terms.** "Every parameter you train drags four extra copies of itself around — a gradient, a full-precision master copy, and Adam's two running statistics — so the weights themselves are only one-eighth of what actually sits in VRAM."

This is the number that decides whether a job launches at all, and it explains why "the model is 7B, the GPU has 80 GB, it should fit" is wrong by a factor of 1.4. The parameters are 14 GB. The other 98 GB is bookkeeping.

| Symbol | What it is |
|--------|------------|
| BF16 param | 2 bytes. The working copy used in the forward and backward pass |
| BF16 grad | 2 bytes. One per parameter, produced every backward pass |
| FP32 master | 4 bytes. The authoritative copy the optimizer updates — BF16 has too few mantissa bits to accumulate small updates without losing them |
| Adam `m` | 4 bytes. Exponential moving average of the gradient (first moment) |
| Adam `v` | 4 bytes. Exponential moving average of the squared gradient (second moment) |
| activations | Not in this 16 — they scale with batch and sequence length, and are what gradient checkpointing attacks |

**Walk one example.** A 7B model on 8 GPUs, tracing each ZeRO stage:

```
  Total state = 7e9 x 16 bytes = 112 GB   (per replica)

                params    grads          optimizer (12 B/param)     total/GPU
  ---------------------------------------------------------------------------
  DDP           14 GB     14 GB          84 GB                      112.00 GB
  ZeRO-1        14 GB     14 GB          84 / 8 = 10.5 GB            38.50 GB
  ZeRO-2        14 GB     14 / 8 = 1.75  84 / 8 = 10.5 GB            26.25 GB
  ZeRO-3        1.75 GB   1.75 GB        10.5 GB                     14.00 GB

  A100 ceiling: 80 GB.  DDP is 1.4x over. Every ZeRO stage fits.
```

Notice where the big win is: going DDP -> ZeRO-1 removes 73.5 GB by sharding *only* the optimizer state, because optimizer state is 12 of the 16 bytes — three-quarters of the bill. That is why Stage 1 is nearly free (optimizer state is touched once per step, so sharding it costs almost no extra communication) and delivers the single largest reduction, while Stage 3 sheds only another 12 GB but must AllGather parameters before *every* layer's forward pass. The stages are ordered by exactly this ratio of memory saved to communication added.

---

## 6. How It Works — Detailed Mechanics

### PyTorch DDP — Correct Setup

```python
import contextlib
import os
import torch
import torch.distributed as dist
from torch.nn.parallel import DistributedDataParallel as DDP
from torch.utils.data import DataLoader, DistributedSampler
from torch.amp import GradScaler, autocast
from torch import nn
from typing import Optional


def setup_distributed(backend: str = "nccl") -> tuple[int, int]:
    """
    Initialize process group. Called once per process.
    Reads RANK, LOCAL_RANK, WORLD_SIZE from environment (set by torchrun).
    Returns (rank, world_size).
    """
    dist.init_process_group(backend=backend)
    rank = dist.get_rank()
    world_size = dist.get_world_size()
    local_rank = int(os.environ["LOCAL_RANK"])
    torch.cuda.set_device(local_rank)
    return rank, world_size


def cleanup_distributed() -> None:
    dist.destroy_process_group()


def train_ddp(
    model: nn.Module,
    dataset,
    epochs: int = 10,
    batch_size: int = 64,
    lr: float = 1e-3,
    gradient_accumulation_steps: int = 4,
) -> None:
    rank, world_size = setup_distributed()
    device = torch.device(f"cuda:{int(os.environ['LOCAL_RANK'])}")

    # Move model to device BEFORE wrapping with DDP
    model = model.to(device)
    model = DDP(
        model,
        device_ids=[int(os.environ["LOCAL_RANK"])],
        # find_unused_parameters=True adds overhead; only enable if needed
        find_unused_parameters=False,
        # Gradient bucket size: larger = fewer AllReduce calls, more memory
        bucket_cap_mb=25,
    )

    # DistributedSampler ensures each rank gets a different data slice
    sampler = DistributedSampler(
        dataset,
        num_replicas=world_size,
        rank=rank,
        shuffle=True,
        drop_last=True,  # avoid uneven batch sizes across ranks
    )
    loader = DataLoader(dataset, batch_size=batch_size, sampler=sampler, num_workers=4, pin_memory=True)

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr)
    # BF16: better numerical range than FP16, no GradScaler needed on A100/H100
    # FP16: use GradScaler to handle underflow
    scaler = GradScaler("cuda")  # for FP16 training

    for epoch in range(epochs):
        # Must set epoch so DistributedSampler reshuffles correctly each epoch
        sampler.set_epoch(epoch)
        optimizer.zero_grad()

        for step, (inputs, labels) in enumerate(loader):
            inputs, labels = inputs.to(device), labels.to(device)

            # Gradient accumulation: disable sync on all but the last step
            sync_context = (
                model.no_sync()
                if (step + 1) % gradient_accumulation_steps != 0
                else contextlib.nullcontext()
            )

            with sync_context:
                with autocast("cuda", dtype=torch.float16):  # use torch.bfloat16 on A100
                    outputs = model(inputs)
                    loss = criterion(outputs, labels)
                    loss = loss / gradient_accumulation_steps

                scaler.scale(loss).backward()

            if (step + 1) % gradient_accumulation_steps == 0:
                # Unscale before gradient clipping
                scaler.unscale_(optimizer)
                torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
                scaler.step(optimizer)
                scaler.update()
                optimizer.zero_grad()

        # Only rank 0 saves checkpoint
        if rank == 0:
            torch.save({
                "epoch": epoch,
                "model_state_dict": model.module.state_dict(),  # .module to unwrap DDP
                "optimizer_state_dict": optimizer.state_dict(),
            }, f"checkpoint_epoch_{epoch}.pt")

    cleanup_distributed()


# Launch with: torchrun --nproc_per_node=8 --nnodes=2 --node_rank=0 \
#              --master_addr=<ip> --master_port=29500 train.py
```

### Ring AllReduce — the Communication Volume Formula

The `DDP(...)` wrapper above hides one collective, and this is its cost model. Ring AllReduce runs in two phases around a logical ring — ReduceScatter, then AllGather — and the bytes each GPU pushes onto the wire are:

```
  bytes_per_gpu = 2 x (N - 1) / N x params x bytes_per_param

  Phase 1, ReduceScatter : N - 1 steps, each sending params/N   (the "2 x" first half)
  Phase 2, AllGather     : N - 1 steps, each sending params/N   (the "2 x" second half)

  total steps = 2 x (N - 1)
  chunk size  = params / N
```

**Read it like this.** "Chop the gradient into N pieces, pass the pieces around the circle twice — once to add them up, once to hand the finished sums back — so nobody ever sends the whole tensor and nobody ever sits idle."

<!-- clip chunks-go-round-the-ring-twice -->

The naive alternative is the reason this matters: a single-master gather would push `(N-1) x params` into one GPU's NIC, so cost grows linearly with cluster size and the master's link becomes the ceiling. The ring makes every GPU send and receive simultaneously and caps the per-GPU volume at a constant.

| Symbol | What it is |
|--------|------------|
| `N` | Number of GPUs in the ring (`world_size`) |
| `params` | Parameter count. The gradient tensor has exactly one entry per parameter |
| `bytes_per_param` | `2` for BF16/FP16 gradients, `4` for FP32. Halving this halves the whole bill — the hidden reason mixed precision speeds up multi-GPU runs |
| `(N - 1)` | Number of hops each chunk makes to visit every other GPU. Both phases need it |
| `/ N` | Each hop carries only `1/N` of the tensor, because the work was split into `N` chunks |
| `2 x` | Two phases. ReduceScatter leaves each GPU owning one fully-reduced chunk; AllGather distributes those chunks back |

**Walk one example.** A 1.5B-parameter model with BF16 gradients (`3.0 GB`) on 8 GPUs:

```
  chunk size    = 1.5e9 / 8               = 187.5 M params = 0.375 GB

  ReduceScatter : 7 steps x 0.375 GB      = 2.625 GB sent
  AllGather     : 7 steps x 0.375 GB      = 2.625 GB sent
                                            ---------
  bytes_per_gpu                           = 5.250 GB

  Check against the formula:
    2 x (8 - 1) / 8 x 3.0 GB = 2 x 0.875 x 3.0 = 5.25 GB   agrees

  At 250 GB/s effective NCCL bandwidth: 5.25 / 250 = 21 ms per step.
```

**The property the whole design rests on.** Watch the coefficient `2(N-1)/N` as the cluster grows:

```
    N        2(N-1)/N     bytes moved per GPU      total hops
  --------------------------------------------------------------
      2        1.000            3.00 GB                2
      4        1.500            4.50 GB                6
      8        1.750            5.25 GB               14
     16        1.875            5.63 GB               30
     64        1.969            5.91 GB              126
   1024        1.998            6.00 GB             2046

                                 ^ converges to 2 x gradient size
```

Per-GPU communication volume is **bounded by twice the gradient size no matter how many GPUs you add** — going from 8 GPUs to 1,024 raises it by only 14%. This is what "bandwidth-optimal" means, and it is why data-parallel training scales to thousands of GPUs at all.

**So why does scaling still degrade?** Because the right-hand column is not bounded. Step count is `2(N-1)`, growing linearly forever, and every step pays one network latency. At `N = 8` you eat 14 latencies; at `N = 1024`, 2,046 of them. With a 5 microsecond hop that is 70 microseconds versus 10 milliseconds — the volume stayed flat while the latency floor rose 146x. That is the real reason large clusters move to hierarchical AllReduce: reduce inside each node over NVLink first, then run a much shorter ring of 128 nodes rather than one ring of 1,024 GPUs.

### PyTorch FSDP2 — Large Model Training

```python
import torch
from torch.distributed.fsdp import fully_shard, MixedPrecisionPolicy
from torch.distributed.checkpoint.state_dict import get_model_state_dict, StateDictOptions
from transformers import AutoModelForCausalLM


def setup_fsdp2_model(model_name: str) -> torch.nn.Module:
    """
    Wrap a HuggingFace model with FSDP2.
    fully_shard() converts each wrapped module's parameters to per-parameter
    DTensors with Shard(dim=0) placements, IN PLACE -- there is no wrapper
    class and no auto_wrap_policy. Call it on each sharding unit yourself:
    one call per transformer block, then one call on the root module.
    """
    model = AutoModelForCausalLM.from_pretrained(model_name, torch_dtype=torch.bfloat16)

    # BF16 for compute, FP32 for the gradient reduction -- avoids underflow
    # in the all-reduce that a pure-BF16 reduction would risk.
    mp_policy = MixedPrecisionPolicy(
        param_dtype=torch.bfloat16,
        reduce_dtype=torch.float32,
    )

    # Shard each transformer block (the standard sharding unit), root last.
    # reshard_after_forward=True is the default: free the all-gathered
    # params after forward and re-all-gather them in backward -- the
    # FULL_SHARD / ZeRO-3 memory profile.
    # reshard_after_forward=False keeps params unsharded after forward and
    # skips the backward all-gather -- the SHARD_GRAD_OP / ZeRO-2 profile.
    for block in model.model.layers:
        fully_shard(block, mp_policy=mp_policy)
    fully_shard(model, mp_policy=mp_policy)
    return model


def save_fsdp2_checkpoint(model: torch.nn.Module, save_path: str) -> None:
    """
    Save an FSDP2 model checkpoint with torch.distributed.checkpoint (DCP).
    get_model_state_dict(full_state_dict=True) gathers every rank's DTensor
    shard onto rank 0 -- no state_dict_type context manager needed. Saving
    the default SHARDED_STATE_DICT form instead needs no gather at all,
    since each rank's shard is already local; that is DCP's whole point.
    """
    full_sd = get_model_state_dict(
        model,
        options=StateDictOptions(full_state_dict=True, cpu_offload=True),
    )
    if torch.distributed.get_rank() == 0:
        torch.save(full_sd, save_path)
```

### HSDP with FSDP2: a 2D DeviceMesh

```python
import torch.distributed as dist
from torch.distributed.device_mesh import init_device_mesh
from torch.distributed.fsdp import fully_shard

# 8 nodes x 8 GPUs: replicate across nodes (dim 0), shard within a node (dim 1).
mesh = init_device_mesh("cuda", (dist.get_world_size() // 8, 8),
                        mesh_dim_names=("replicate", "shard"))
for block in model.layers:
    fully_shard(block, mesh=mesh)
fully_shard(model, mesh=mesh)
```

Passing a 1D mesh, or no mesh, gives full FSDP over all ranks. The shard dimension should match the NVLink domain: 8 on an HGX node, larger on an NVL72 rack, where one shard group can span 72 GPUs.

### DeepSpeed ZeRO Configuration

```python
# deepspeed_config.json — ZeRO Stage 2
ds_config = {
    "train_batch_size": 256,
    "train_micro_batch_size_per_gpu": 8,     # effective batch = 256 across 32 GPUs
    "gradient_accumulation_steps": 1,
    "bf16": {"enabled": True},
    "zero_optimization": {
        "stage": 2,                           # Stage 2: optimizer + gradient sharding
        "allgather_partitions": True,
        "allgather_bucket_size": 500_000_000, # 500 MB AllGather bucket
        "overlap_comm": True,                 # overlap gradient comm with backward pass
        "reduce_scatter": True,
        "reduce_bucket_size": 500_000_000,
        "contiguous_gradients": True,         # reduces memory fragmentation
    },
    "gradient_clipping": 1.0,
    "optimizer": {
        "type": "AdamW",
        "params": {"lr": 1e-4, "betas": [0.9, 0.95], "eps": 1e-8, "weight_decay": 0.1}
    },
    "scheduler": {
        "type": "WarmupDecayLR",
        "params": {"warmup_min_lr": 0, "warmup_max_lr": 1e-4, "warmup_num_steps": 2000, "total_num_steps": 100000}
    }
}
```

---

## 7. Real-World Examples

**Meta Llama 3 405B**: trained on up to 16,384 H100 80GB GPUs with 4D parallelism, in the order tensor (TP), context (CP), pipeline (PP), data (DP). The paper's Table 4 gives the three pre-training stages: 8,192 GPUs at TP8 / CP1 / PP16 / DP64 reached 430 TFLOP/s per GPU (43% BF16 MFU); 16,384 GPUs at TP8 / CP1 / PP16 / DP128 reached 400 (41%); and the 131,072-token long-context stage at TP8 / CP16 / PP16 / DP8 reached 380 (38%). Every stage held 16M tokens per batch. TP stays inside one 8-GPU NVLink server, and the drop from 43% to 41% is the paper's own example of a cost of scale: doubling DP halved the batch per DP group, which lowers per-GPU efficiency. The model card lists 6.4 million H100-80GB GPU-hours for the 70B model and 1.3 million for the 8B.

**Worked check of the 43% figure**: MFU = achieved model TFLOP/s / peak. The H100 SXM's dense BF16 peak is 989 TFLOP/s, and 430 / 989 = 0.435. The same arithmetic on the case study in Section 14 (85 / 312 on an A100) gives 27%, which is why that run's next step is a profiler trace.

**Google PaLM 540B**: trained on 6,144 TPU v4 chips across two pods using Pathways, **without pipeline parallelism**. Inside each 3,072-chip pod, every weight tensor is split with 12-way model parallelism and 256-way fully sharded data parallelism, so each pod holds a full copy of the model; the two pods are data-parallel replicas that exchange gradients over the data-center network. Reported MFU: 46.2% (45.7% without counting self-attention FLOPs). It is the standard counter-example to "large models need pipeline parallelism": a fast enough interconnect let PaLM avoid pipeline bubbles altogether.

**QLoRA (community fine-tuning)**: Dettmers et al. (2023) fine-tuned a 65B model on a single 48 GB GPU by freezing the base weights in 4-bit NF4 and training LoRA adapters in BF16. The usual Hugging Face pattern follows from the memory arithmetic in Section 5: DDP for models whose full training state fits one GPU, FSDP or DeepSpeed ZeRO-3 once it does not, and QLoRA when only adapters need training.

---

## 8. Tradeoffs

| Strategy | Memory/GPU | Communication | Complexity | Max Model Size | Use When |
|---|---|---|---|---|---|
| DDP | Full training state (16 bytes/param) | AllReduce (gradients only) | Low | Fits in 1 GPU | Standard multi-GPU training |
| FSDP2, `reshard_after_forward=False` | Full params + 1/N optimizer+grad | ReduceScatter + AllGather | Medium | ~1.5x single GPU | Model just exceeds GPU memory |
| FSDP2, `reshard_after_forward=True` (default) | 1/N params + 1/N optimizer+grad | Up to 1.5× the volume of DDP; AllGather and ReduceScatter share one NCCL communicator and serialize unless `set_separate_reduce_scatter_group()` (PyTorch 2.13+, opt-in) gives ReduceScatter its own | Medium | N × GPU VRAM | Large models (7B-70B) |
| DeepSpeed ZeRO-3 | Same as FSDP2 default | Similar | High (JSON config) | N × GPU VRAM | Large models, DeepSpeed ecosystem |
| ZeRO-Infinity | ~1/N GPU + CPU/NVMe | Much slower | Very high | Virtually unlimited | Research, very large models |

| Precision | Memory | Stability | Hardware | Notes |
|---|---|---|---|---|
| FP32 | 4 bytes/param | Very stable | All GPUs | Too slow and large for LLMs |
| FP16 | 2 bytes/param | Overflow risk | All GPUs | Needs GradScaler; master weights in FP32 |
| BF16 | 2 bytes/param | Stable (same range as FP32) | A100/H100/H200/B200/TPU | Preferred for modern LLM training |
| FP8 | 1 byte/param | Needs per-tensor scaling | H100/H200/B200 (Transformer Engine) | ~2x BF16 matmul throughput; Transformer Engine manages scaling automatically |
| FP4 | 0.5 bytes/param | Narrow range, needs careful scaling | B200 (Blackwell) | Emerging for inference and select training recipes, not yet standard for full pretraining |

**FP8 training on Hopper and Blackwell.** H100/H200 and B200 GPUs carry native FP8 Tensor Cores; NVIDIA's Transformer Engine wraps linear layers and attention with automatic per-tensor dynamic scaling, so FP8 matmuls stay numerically stable without hand-tuned loss scaling. FP8 roughly doubles matmul throughput over BF16 and halves activation memory for the layers it covers, while gradients and the optimizer's master weights typically stay in BF16/FP32 — only the compute-heavy matmuls run in FP8. B200 adds FP4 support for further throughput at the cost of a narrower usable range, used today mostly for inference and select training recipes rather than full pretraining.

---

## 9. When to Use / When NOT to Use

**Use DDP when**: model fits on a single GPU, you want maximum simplicity, training on 2-64 GPUs, team is familiar with PyTorch but not distributed systems.

**Use FSDP2 when**: model parameters exceed single GPU VRAM, training 7B-70B parameter models, and you want a native PyTorch solution without external dependencies. The choice is gated by whether the model composes cleanly with per-parameter DTensor sharding (virtually all `nn.Module` architectures do), not by a PyTorch version floor — `fully_shard` is the current, actively maintained frontend.

**Use DeepSpeed ZeRO when**: working in a DeepSpeed ecosystem (Megatron-DeepSpeed), need ZeRO-Infinity (NVMe offload) for very large models, need CPU-Adam optimizer for massive optimizer state offload.

**Use tensor parallelism when**: working within a single node with fast NVLink interconnect, model width (hidden dimension) is large enough to split (Megatron-style TP works well for hidden_dim >= 4096), using Megatron-LM or compatible framework.

**Do NOT use DDP when**: model does not fit in a single GPU's VRAM — DDP keeps a full copy on each GPU.

**Do NOT use FSDP with tiny models**: the AllGather/ReduceScatter overhead dominates for small models (< 1B parameters). DDP is faster.

**Do NOT mix tensor parallelism with slow interconnect**: tensor parallelism requires multiple AllReduce operations per layer during forward and backward passes — running TP across nodes over 10 Gb/s Ethernet (1.25 GB/s) instead of NVLink (600 GB/s) will make training slower than single-GPU.

---

## 10. Common Pitfalls

**Pitfall 1 — Forgetting sampler.set_epoch(epoch)**
Production incident: a team used `DistributedSampler` but did not call `sampler.set_epoch(epoch)` at the start of each epoch. The sampler uses the epoch number to seed its shuffle — without updating it, all epochs trained on the same data order. The model converged to a worse local minimum (0.7% lower accuracy) and the team spent 2 weeks investigating optimizer hyperparameters before discovering the root cause. Fix: always call `sampler.set_epoch(epoch)` at the top of the epoch loop.

**Pitfall 2 — Saving checkpoint from all ranks**
In DDP training, a team had every process call `torch.save(model.state_dict(), path)`. With 64 processes all writing to the same NFS path simultaneously, they hit filesystem corruption (partial overwrites). Fix: gate checkpoint writes with `if dist.get_rank() == 0`. For FSDP2, use `get_model_state_dict(model, options=StateDictOptions(full_state_dict=True, cpu_offload=True))` to gather the full model onto rank 0 before saving — or better, save the default `SHARDED_STATE_DICT` form with `torch.distributed.checkpoint.save`, which needs no gather at all since each rank already holds its own shard.

**Pitfall 3 — Using DataParallel instead of DDP**
A team's training throughput scaled from 1 GPU to 4 GPUs as: 1 GPU → 3.2x (not 4x). They were using `nn.DataParallel` (single-process, all GPUs on one thread). The master GPU held all activations for all sub-batches before the gather step — causing 70% GPU memory utilization on rank 0 and only 30% on ranks 1-3. Migrating to `torchrun` + DDP achieved 3.8x speedup with 4 GPUs. DP is single-process; DDP is multi-process — always use DDP.

**Pitfall 4 — FSDP2 and separately-sharded tied parameters**
A model had an embedding layer shared (tied weights) between the input embedding and the output projection (standard in transformer LMs). The team called `fully_shard` on the input embedding and the output projection as two separate units, which sharded what should have been one tensor into two independent DTensor shards. Gradient updates desynchronized the tied weights over training — loss oscillated instead of decreasing. Fix: call `fully_shard` on a single module that contains both tied parameters so they shard together as one unit, or exclude the tied pair from sharding entirely via `ignored_params` on the `fully_shard` call.

**Pitfall 5 — Gradient accumulation without set_requires_gradient_sync(False)**
A team implemented gradient accumulation with FSDP2 but never called `model.set_requires_gradient_sync(False)` for the non-update steps. Each backward pass triggered a full ReduceScatter (gradient sync), not just the final step. With 4 accumulation steps, they paid 4x the communication cost instead of 1x. This made training 2.8x slower than DDP despite the memory savings. Fix: call `model.set_requires_gradient_sync(False)` before the intermediate backward passes and re-enable it (`set_requires_gradient_sync(True)`) before the final one, so only the last backward pass in the accumulation window synchronizes gradients.

**Pitfall 1 as code: the same shuffle every epoch.**

```python
# BROKEN: DistributedSampler is seeded with seed + epoch, and epoch never changes
from torch.utils.data import DataLoader, DistributedSampler

sampler = DistributedSampler(dataset, shuffle=True)
loader = DataLoader(dataset, batch_size=64, sampler=sampler)
for epoch in range(epochs):
    for batch in loader:
        train_step(batch)
```

```python
# FIX: tell the sampler which epoch it is, before iterating
for epoch in range(epochs):
    sampler.set_epoch(epoch)
    for batch in loader:
        train_step(batch)
```

The broken loop trains normally and every rank still sees a disjoint shard. The only thing missing is a new permutation per epoch, so each rank replays the same samples in the same order every epoch and generalisation is slightly worse. No error and no warning shows it. `set_epoch` reseeds the permutation identically on every rank, which keeps the shards disjoint and changes them each epoch.

---

## 11. Technologies & Tools

| Tool | Purpose |
|---|---|
| PyTorch DDP | Standard data-parallel training (multi-process) |
| FSDP2 (`fully_shard`) | Per-parameter DTensor sharding; ZeRO-2/ZeRO-3 equivalent via `reshard_after_forward` |
| DeepSpeed | ZeRO optimizer, ZeRO-Infinity, pipeline parallelism |
| Megatron-LM | Tensor + pipeline parallelism for LLMs (NVIDIA) |
| torchrun | PyTorch distributed launcher (replaces torch.multiprocessing.spawn) |
| torchft | Per-step fault tolerance for DDP and HSDP: Lighthouse quorum, live peer recovery, LocalSGD, DiLoCo |
| torchtitan | PyTorch reference LLM trainer composing FSDP2/HSDP, TP, PP, CP, and torchft |
| NCCL | GPU collective communication library (AllReduce, AllGather) |
| Horovod | Uber's distributed training library (less common now) |
| Accelerate (HuggingFace) | Abstraction over DDP/FSDP/DeepSpeed with minimal code change |
| PyTorch Lightning | Higher-level training loop with distributed strategy plugins |
| TensorFlow MirroredStrategy | TF equivalent of DDP |
| Gemini Enterprise Agent Platform serverless training | Managed distributed training on Google Cloud |
| AWS SageMaker Training | Managed distributed training with SMP library |
| Weights & Biases | Experiment tracking for distributed runs |
| NVIDIA Nsight Systems | GPU profiling for identifying bottlenecks |

---

## 12. Interview Questions with Answers

**Q: What is the difference between DataParallel and DistributedDataParallel?**
**Short:** DDP runs one process per GPU with symmetric NCCL AllReduce achieving 90-95% scaling efficiency, versus DataParallel's single master-GPU threading model at only 60-75%.
DataParallel uses a single process with multiple threads — one GPU is the master that scatters input data, gathers outputs and gradients, and applies updates. This creates a memory imbalance (master GPU uses more VRAM) and a GIL bottleneck (Python's GIL limits parallelism). DistributedDataParallel uses one process per GPU with no master — each process computes its own forward and backward pass, then NCCL performs AllReduce to synchronize gradients symmetrically. DDP consistently achieves 90-95% linear scaling efficiency; DataParallel typically achieves 60-75%. Always use DDP for new training code.

**Q: How does AllReduce work and which backend should you use?**
**Short:** Ring-AllReduce synchronizes gradients via ReduceScatter then AllGather around a logical ring, and NCCL over NVLink or InfiniBand is the right GPU backend versus Gloo for CPU training.
AllReduce is a collective operation: every process sends its tensor, the operation (typically sum) is applied element-wise across all tensors, and every process receives the result. In Ring-AllReduce (the standard algorithm), data is sent around a logical ring of processes in two phases: ReduceScatter (each process sends and accumulates a chunk) then AllGather (each process broadcasts its chunk). Use NCCL backend for GPU-to-GPU communication — it leverages NVLink (600 GB/s, A100) and InfiniBand (400 Gb/s NDR). Use Gloo backend only for CPU training. MPI backend is available but NCCL outperforms it for GPU workloads.

**Q: What is gradient accumulation and when should you use it?**
**Short:** Gradient accumulation delays the optimizer step across M micro-batches to reach a larger effective batch size, using model.no_sync() to skip AllReduce on intermediate steps.
Gradient accumulation postpones the optimizer update by accumulating gradients across M steps before calling `optimizer.step()`. The effective batch size becomes `local_batch × n_gpus × M`. Use it when: (1) the target batch size exceeds what fits in VRAM for a single step; (2) you want to match a larger-batch baseline without adding GPUs; (3) training with FSDP/ZeRO where per-GPU batch is small. Critical implementation detail: in DDP, use `model.no_sync()` for all non-update steps to suppress AllReduce on each intermediate backward pass — only AllReduce on the final accumulation step.

**Q: How does FSDP2 reduce memory usage compared to DDP?**
**Short:** FSDP2 shards each parameter as a DTensor, cutting resident state from 16 bytes/param per GPU (mixed-precision Adam) to 16/N, and AllGathers full parameters only around each layer's compute.
In DDP with mixed-precision Adam, each GPU holds the whole bill for `P` parameters: 2P bytes of BF16 parameters + 2P of BF16 gradients + 12P of FP32 master weights and Adam `m`/`v` = 16P bytes (112 GB for 7B). With FSDP2's default configuration (`reshard_after_forward=True`) across N GPUs, each GPU holds 2P/N + 2P/N + 12P/N = 16P/N bytes — a linear memory reduction, 1.75 GB per GPU for 7B on 64 GPUs. FSDP2 shards each parameter individually as a `DTensor` rather than flattening a wrapping unit's parameters into one buffer, so parameters stay individually addressable. Before each forward pass, `fully_shard` issues AllGather to temporarily materialize the full parameter tensor on each GPU (then frees it after use, unless `reshard_after_forward=False`). This means peak memory during forward pass exceeds 1/N, but the steady-state footprint is 1/N.

**Q: When is HSDP faster than full FSDP across all GPUs?**
**Short:** When the model state fits in one node sharded 8 ways: HSDP keeps per-layer AllGather and ReduceScatter on NVLink and sends only one gradient AllReduce per step across nodes.

Full FSDP over 64 GPUs puts every per-layer AllGather and ReduceScatter on the inter-node network, which is several times slower per GPU than NVLink. HSDP shards within a node and replicates across nodes, so per-layer traffic stays inside the node and only a gradient AllReduce of each 1/8 shard crosses InfiniBand once per step. The cost is memory: each GPU holds 1/8 of the model state instead of 1/64, so for a 7B model with Adam that is 14 GB instead of 1.75 GB. If 1/8 fits with room for activations, HSDP is usually faster; if not, widen the shard group to two nodes or use full FSDP.

**Q: What is ZeRO and how do its stages differ?**
**Short:** ZeRO Stage 1 shards optimizer states, Stage 2 adds gradient sharding, and Stage 3 additionally shards parameters, matching FSDP2's default sharding profile.
ZeRO (Zero Redundancy Optimizer, from DeepSpeed) progressively eliminates memory redundancy across data-parallel ranks: Stage 1 shards optimizer states (Adam m/v) — each rank holds 1/N of optimizer state, reducing optimizer memory by N×. Stage 2 additionally shards gradients — gradients are immediately discarded on each rank after ReduceScatter, saving another ~M bytes. Stage 3 additionally shards parameters — equivalent to FSDP2's default configuration, which shards every parameter, gradient, and optimizer state. ZeRO-Infinity extends Stage 3 by offloading parameter and optimizer shards to CPU RAM and NVMe storage, enabling trillion-parameter models at the cost of slower training (PCIe bandwidth ~32 GB/s vs NVLink 600 GB/s).

**Q: Why is BF16 preferred over FP16 for training large language models?**
**Short:** BF16 keeps FP32's 8 exponent bits so it avoids the gradient underflow and overflow that forces FP16 training to rely on a GradScaler.
BF16 (Brain Float 16) and FP16 both use 2 bytes per value, but BF16 allocates 8 exponent bits (same as FP32) and 7 mantissa bits; FP16 allocates 5 exponent bits and 10 mantissa bits. The larger exponent range in BF16 (same as FP32) prevents the gradient underflow/overflow that requires GradScaler in FP16 training. LLM training frequently encounters large gradient values during attention head training — FP16 overflows to infinity, causing NaN loss and training instability. BF16 handles these ranges natively. BF16 is supported natively on A100, H100, TPU v3+, and RTX 30/40 series. For older GPUs (V100), FP16 + GradScaler is the only option.

**Q: How do you implement checkpointing in distributed training without bugs?**
**Short:** Save a full state dict from rank 0 only or a sharded torch.distributed.checkpoint from every rank, then barrier after the save and unwrap DDP's .module.
Three rules: (1) for a full state dict, only rank 0 writes, so gate `torch.save` with `if dist.get_rank() == 0`; for a sharded `torch.distributed.checkpoint.save`, call it on every rank, since each rank writes its own shard; (2) add a `dist.barrier()` after the save so no other rank proceeds until rank 0 finishes writing (prevents processes from loading a partially-written checkpoint); (3) save `model.module.state_dict()` (unwrap DDP) not `model.state_dict()`. For FSDP2: call `get_model_state_dict(model, options=StateDictOptions(full_state_dict=True, cpu_offload=True))` to gather all DTensor shards to rank 0's CPU RAM before saving; no context manager is needed. For large models, skip the gather and save the default `SHARDED_STATE_DICT` form with `torch.distributed.checkpoint.save` instead, which writes each rank's shard in parallel with zero communication and can be reloaded onto a different world size (resharding).

**Q: What is the linear scaling rule and when does it break down?**
**Short:** The linear scaling rule multiplies learning rate by N when data-parallel workers multiply by N, holding reliably up to about 8x before needing an LR warmup.
The linear scaling rule states: when multiplying the number of data-parallel workers by N, multiply the learning rate by N (keep the number of epochs, so there are N times fewer steps). The intuition: N workers process N times the data per step, so each gradient update is based on N times more signal and should take N times larger steps. It holds reliably for scale factors up to ~8x. Beyond 8x, gradient noise increases (larger batch means less noisy gradient, but LR cannot scale indefinitely without divergence). Practical fix: use a warmup phase — start with 1× LR, linearly increase to N× LR over the first 5-10 epochs, then apply the schedule normally.

**Q: How does pipeline parallelism work and what is the pipeline bubble?**
**Short:** Pipeline parallelism splits layers across GPUs and adds an idle bubble of (p-1)/m of the useful time during fill and drain; more micro-batches or interleaved stages shrink it.
Pipeline parallelism assigns consecutive transformer layers to different GPUs (e.g., layers 0-7 on GPU 0, layers 8-15 on GPU 1). Data flows through stages in sequence. The "pipeline bubble" is the startup/teardown idle time: in a standard schedule, GPU 1 cannot start until GPU 0 finishes its forward pass on the first micro-batch; during the backward pass, GPU 0 is idle while GPU 1 computes backward. The bubble is (p-1)/m of the useful time, where p = number of pipeline stages and m = number of micro-batches. With p=4 stages and m=8 micro-batches it is 3/8, so each GPU idles for 3/11 = 27% of the step. 1F1B (one-forward-one-backward) has the same bubble as GPipe, but the first stage holds the activations of at most p micro-batches, not all m. Interleaved 1F1B gives each GPU v smaller stages and cuts the bubble to (p-1)/(v×m), for more traffic between GPUs.

**Q: What is model FLOP utilization (MFU) and what numbers should you target?**
**Short:** Model FLOP utilization is achieved FLOP/s divided by peak hardware FLOP/s, with well-tuned LLM training on A100s reaching 38-45% and below 30% signaling a bottleneck.
MFU = (actual FLOP/s achieved) / (peak theoretical FLOP/s of hardware). For an A100 80GB with BF16 Tensor Cores, peak is 312 TFLOP/s. Actual FLOP/s is estimated from the number of forward and backward pass operations per step (approximately 6 × parameter_count × tokens_per_step). Well-tuned transformer LLM training on A100 clusters achieves 38-45% MFU. Values below 30% indicate a bottleneck: data loading (IO-bound), excessive communication overhead (poorly tuned TP/PP), memory-bound operations (layer norms on small batches), or suboptimal parallelism configuration. Target: ≥ 40% MFU for production training runs.

**Q: What is gradient checkpointing and when should you use it?**
**Short:** Gradient checkpointing recomputes activations from saved checkpoints during backward instead of storing them all, trading roughly 33% extra compute for large activation-memory savings.
Gradient checkpointing (also called activation recomputation) trades compute for memory: instead of storing all intermediate activations in memory during the forward pass, only a subset of "checkpoint" tensors are stored. During the backward pass, the omitted activations are recomputed from the nearest checkpoint. This reduces activation memory from O(layers × batch × sequence × hidden) to O(sqrt(layers) × batch × sequence × hidden) with optimal placement. Chen et al. cut the memory of a 1,000-layer ResNet from 48 GB to 7 GB. Use it when VRAM is the bottleneck (not compute) — it adds approximately 33% extra compute (one extra forward pass per layer) but reduces peak memory enough to increase batch size or train a larger model.

**Q: Why is communication, not compute, the bottleneck in distributed training?**
**Short:** Communication dominates distributed training because network bandwidth has scaled far slower than GPU compute, making AllReduce time, not FLOPs, the limiting factor at scale.
Because GPU compute has scaled roughly 100× in a decade while network bandwidth scaled only about 10×, so synchronizing gradients now dominates each step. Every synchronous step must move gradient tensors between GPUs — over NVLink (600 GB/s) intra-node or InfiniBand (400 Gb/s) inter-node — and this AllReduce time does not shrink as you add compute; it grows with model size and GPU count. That is why the highest-leverage optimizations reduce communication *volume* (mixed precision halves gradient bytes, FSDP/ZeRO shard state, gradient compression), and why techniques that overlap communication with the backward pass (gradient bucketing, `overlap_comm`) matter as much as raw FLOP/s. Adding nodes to a communication-bound job makes it slower, not faster.

**Q: What is the difference between synchronous and asynchronous distributed training?**
**Short:** Synchronous DDP averages gradients identically across all replicas each step, while asynchronous parameter-server training risks stale gradients from workers updating without waiting.
Synchronous training waits for all workers to finish the backward pass before syncing gradients, so every replica stays identical. Asynchronous training lets each worker update a shared parameter server without waiting, at the risk of stale gradients. Synchronous DDP is the production standard because the gradient every GPU applies is the exact average across all GPUs, giving deterministic, reproducible convergence — its weakness is that the slowest worker gates every step. The asynchronous parameter-server pattern removes that wait and tolerates heterogeneous hardware, but a worker computing on weights that are several updates old injects stale gradients that destabilize convergence, so it is rarely used for modern large-model training.

**Q: What is a straggler in synchronous training and how do you mitigate it?**
**Short:** A straggler is the slowest worker that stalls a synchronous AllReduce step, mitigated by equal-size batches via drop_last=True and per-rank utilization profiling.
A straggler is the slowest worker in a synchronous step; because AllReduce waits for everyone, one slow GPU stalls the entire cluster. Causes include an unbalanced data shard (one rank gets larger samples), a thermally throttled or faulty GPU, contended data loading, or a slow network link on one node. Mitigations: use `DistributedSampler(drop_last=True)` so every rank processes equal-size batches, pin data-loader workers and prefetch to hide I/O, monitor per-rank GPU utilization (uneven utilization is the tell), and enable backup/elastic workers where the framework supports them. In practice, most stragglers trace back to data skew or a single degraded node, so per-rank profiling is the first diagnostic step.

**Q: What causes a NCCL hang or timeout, and how do you debug it?**
**Short:** NCCL hangs happen when ranks issue mismatched collectives, shapes, or batch counts, diagnosed with NCCL_DEBUG=INFO and TORCH_DISTRIBUTED_DEBUG=DETAIL.
A NCCL hang is usually a collective mismatch — one rank calls a different collective, shape, or dtype than the others, so all ranks block forever waiting to rendezvous. Common triggers: a conditional code path that skips an AllReduce on some ranks (e.g., an early `continue` in the loop), uneven batch counts across ranks (fix with `drop_last=True`), or `find_unused_parameters=False` when the model actually has unused parameters. Debug by setting `NCCL_DEBUG=INFO` to see which collective and transport each rank reached, `TORCH_DISTRIBUTED_DEBUG=DETAIL` to catch shape/param mismatches, and check that every rank executes the same number of forward/backward passes. Timeouts also appear when one rank crashes silently — inspect all rank logs, not just rank 0.

**Q: How do you make recovery from a lost rank cheap in a multi-node training job?**
**Short:** Save sharded DCP checkpoints often so a torchrun restart on fewer nodes reshards and resumes; PyTorch 2.14 adds experimental in-place process-group rebuild so survivors skip the restart.
The baseline is a full group restart: the dead rank makes every other rank block in its next collective until the NCCL timeout (10 minutes by default), then `torchrun` kills all workers and relaunches them, up to `--max-restarts` times. Two things make that restart cheap. First, checkpoint with `torch.distributed.checkpoint` (DCP), where each rank writes its own shard and load reshards to whatever world size comes back, so with `--nnodes=MIN:MAX` the job resumes on 15 of 16 nodes instead of waiting for a replacement. Second, set the checkpoint interval from the failure rate: lost work per failure is on average half the interval, so a 30-minute interval on a cluster that loses a node daily costs about 15 minutes of compute per failure plus reload. PyTorch 2.14 (September 2026) adds experimental in-place process-group reconfiguration on Gloo and the rewritten NCCL backend (the `nccl2` preview in 2.14, the default `nccl` from 2.15): the surviving processes rebuild the group instead of exiting, so only the in-flight step is lost. Use the Flight Recorder dump, backend-agnostic since 2.14, to find which rank stopped at which collective before deciding it is a dead node rather than a collective mismatch.

**Q: How does torchft keep training running when a node fails, and what does it need from the parallelism layout?**
**Short:** It needs replicated groups (DDP or HSDP); a Lighthouse forms a per-step quorum of live groups, training continues without the failed group, and it rejoins by copying weights from a peer.

Plain synchronous training blocks every rank when one dies, then restarts the whole job from a checkpoint. torchft treats each replica group, which holds a full model copy, as the unit of failure. Each step a per-group Manager joins a quorum through the Lighthouse server, and the gradient AllReduce runs only across groups in the quorum using process groups that can be rebuilt in place. When a group fails, the others keep stepping with a smaller effective batch. When it comes back, it copies current weights and optimizer state from a healthy peer and joins at the next step boundary. A failure inside a group still loses that group, so the layout needs a replicate dimension.

**Q: Why is Ring-AllReduce bandwidth-optimal, and how does its cost scale with GPU count?**
**Short:** Ring-AllReduce keeps per-GPU data sent at roughly 2(N-1)/N of the gradient size regardless of GPU count, which is why it scales better than a naive parameter-server scheme.
Ring-AllReduce moves each gradient chunk around a logical ring so the total data each GPU sends is ~2×(N−1)/N of the gradient size — nearly constant and independent of N. It runs in two phases: ReduceScatter (each GPU accumulates one chunk as it travels the ring) then AllGather (each GPU broadcasts its finished chunk), each taking N−1 steps of size M/N. The key property is that per-GPU bandwidth does not blow up as you add GPUs — unlike a naive scheme where a parameter server's ingress scales with N — which is why NCCL uses ring (and tree/hierarchical variants) to keep AllReduce time bounded at scale. Latency still grows with N (more hops), so very large clusters use hierarchical topology-aware collectives.

**Q: How does FP16 mixed-precision training use a GradScaler and FP32 master weights?**
**Short:** FP16 training keeps FP32 master weights and uses GradScaler to multiply the loss before backward so small gradients don't underflow to zero in FP16's narrow range.
FP16 training keeps an FP32 master copy of the weights and multiplies the loss by a scale factor so small gradients do not underflow to zero in FP16. The forward and backward passes run in FP16 for speed and memory, but FP16's narrow range (5 exponent bits) means tiny gradient values round to zero — the `GradScaler` multiplies the loss by a large factor (e.g., 2^16) before backward, unscales the gradients before the optimizer step, and dynamically halves the scale if it detects inf/NaN. The optimizer updates the FP32 master weights (so small updates are not lost to FP16 rounding), which are then cast back to FP16 for the next step. BF16 avoids all of this because its FP32-equivalent exponent range does not underflow — which is why BF16 needs no GradScaler on A100/H100.

**Q: What is the difference between weak scaling and strong scaling?**
**Short:** Weak scaling grows the global batch with GPU count to keep per-GPU work fixed, while strong scaling splits a fixed batch across more GPUs and quickly hits diminishing returns.
Weak scaling grows the total problem with the GPU count so work per GPU stays fixed (e.g., keep local batch constant, global batch grows with N); strong scaling keeps the problem fixed and adds GPUs to finish it faster. Distributed training is almost always weak scaling: you add GPUs to process a larger global batch per step, then apply the linear scaling rule to the learning rate. Strong scaling — splitting a fixed batch across more GPUs — hits diminishing returns quickly because per-GPU compute shrinks while communication stays constant, so the communication-to-compute ratio worsens. Understanding which regime you are in tells you whether adding GPUs will actually speed up your run.

**Q: What is ZeRO-Infinity and what is the tradeoff of CPU/NVMe offloading?**
**Short:** ZeRO-Infinity offloads parameter and optimizer shards to CPU RAM and NVMe to enable trillion-parameter models, at the cost of PCIe and NVMe bandwidth becoming the new bottleneck.
ZeRO-Infinity extends ZeRO-3 by offloading parameter and optimizer shards to CPU RAM and NVMe SSD, enabling near-unlimited model size at the cost of speed. When even ZeRO-3's 1/N GPU footprint is too large, ZeRO-Infinity stages shards on host memory and disk, streaming them to the GPU just in time for each layer. This lets a small GPU cluster train trillion-parameter models, but throughput drops sharply because PCIe (~32 GB/s) and NVMe are far slower than NVLink (600 GB/s) — the data movement becomes the bottleneck. Use it only for research or capacity-constrained runs where fitting the model at all matters more than training speed; for production, keep state on the GPU (`offload_optimizer: none`) whenever it fits.

---

## 13. Best Practices

- Always use `torchrun` (not `torch.multiprocessing.spawn`) for launching distributed jobs — torchrun handles rank assignment, fault tolerance signaling, and rendezvous automatically
- Set `NCCL_DEBUG=INFO` in early development to verify NCCL is using the correct transport (NVLink for intra-node, InfiniBand for inter-node) and detect misconfiguration
- Keep DDP's default `find_unused_parameters=False` unless the model has conditional computation paths; setting it to True makes DDP walk the autograd graph every iteration and adds up to 10% overhead
- Apply BF16 mixed precision on A100/H100 hardware — do not use FP16 for training LLMs (overflow risk); use FP32 for loss computation and accumulation in scaler if FP16 is unavoidable
- Profile with `torch.profiler.profile()` for 2-3 steps before tuning — identify whether training is compute-bound or communication-bound before adding nodes
- Match global batch size to the `O(sqrt(dataset_size))` heuristic for stable training; do not increase batch size purely because more GPUs are available without adjusting LR
- Use `torch.compile()` together with FSDP2 for up to 20-30% additional throughput from kernel fusion and graph optimization — FSDP2's per-parameter DTensor sharding composes with `torch.compile` natively, with no `use_orig_params` flag needed
- Monitor GPU utilization per rank with `nvidia-smi dmon` or W&B system metrics — uneven utilization across ranks indicates data skew or communication bottlenecks
- Set `drop_last=True` in DistributedSampler to avoid incomplete batches that cause hangs when all-reduce operations expect equal-size inputs from all ranks

---

## 14. Case Study

**Scenario: Training a 7B-parameter LLaMA-style model with DeepSpeed ZeRO-3.** The cluster is 64 A100 80GB GPUs (8 nodes x 8 GPUs), NVLink within a node and InfiniBand between nodes. ZeRO-3 partitions optimizer states, gradients, AND parameters across all 64 ranks, so each GPU holds 7B/64 ~ 110M parameters resident. Global batch size 512 with gradient accumulation 4 and micro-batch 2 per GPU.

```
8 nodes x 8 A100 = 64 ranks
  intra-node: NVLink (fast all-reduce within node)
  inter-node: InfiniBand (200Gb/s)

ZeRO-3 sharding (per rank holds 1/64 of):
  parameters  (fp16)   : 7B/64  ~ 110M
  gradients   (fp16)   : 7B/64
  optimizer   (fp32 master,m,v): 7B/64  <- 12 of the 16 B/param

forward/backward: all-gather params for the layer in use, then free
global batch = micro(2) x grad_accum(4) x ranks(64) = 512
```

Throughput 85 TFLOP/s per GPU is ~27% Model FLOPs Utilization (MFU) against the A100's 312 TFLOP/s dense BF16 peak (85 / 312), so there is headroom: at this scale the per-layer AllGather over 200 Gb/s InfiniBand is the usual limiter, and HSDP (shard within a node, replicate across nodes) is the first thing to try. Per rank, the resident state is 112 GB / 64 = 1.75 GB. Checkpoints every 500 steps to object storage. Without ZeRO-3, a 7B model with Adam (params + grads + fp32 m/v + fp32 master ~ 16 bytes/param = 112GB) would not fit on a single 80GB GPU.

**DeepSpeed ZeRO-3 config and launch:**

```python
ds_config = {
    "train_micro_batch_size_per_gpu": 2,
    "gradient_accumulation_steps": 4,
    "gradient_clipping": 1.0,                # prevents grad-norm explosion
    "bf16": {"enabled": True},               # bf16 mixed precision
    "zero_optimization": {
        "stage": 3,
        "overlap_comm": True,                # overlap all-gather with compute
        "contiguous_gradients": True,
        "stage3_max_live_parameters": 1_000_000_000,
        "offload_optimizer": {"device": "none"},  # keep on GPU at this scale
    },
}
```

```python
import deepspeed
import torch

def setup(model: torch.nn.Module, params, ds_config: dict):
    engine, optimizer, _, _ = deepspeed.initialize(
        model=model, model_parameters=params, config=ds_config,
    )
    return engine, optimizer
```

**Training loop with periodic checkpointing:**

```python
import deepspeed

def train(engine, loader, total_steps: int, ckpt_dir: str,
          ckpt_every: int = 500) -> None:
    step = 0
    for batch in loader:
        loss = engine(batch["input_ids"], labels=batch["labels"]).loss
        engine.backward(loss)        # grad accumulation handled internally
        engine.step()                # all-reduce + clip + optimizer step
        step += 1
        if step % ckpt_every == 0:
            # DeepSpeed saves sharded optimizer + params across all ranks
            engine.save_checkpoint(ckpt_dir, tag=f"step_{step}")
        if step >= total_steps:
            break
```

**Pitfall 1 — Gradient-norm explosion.** Long-context language modeling can produce occasional huge gradients; without clipping the loss spikes to NaN and the run is dead.

```python
# BROKEN: no gradient clipping -> a single bad batch sends loss to NaN
engine.backward(loss)
engine.step()

# FIX: clip global grad norm (set in ds_config so DeepSpeed applies it
# correctly across the ZeRO shards).
ds_config["gradient_clipping"] = 1.0
```

**Pitfall 2 — Checkpointing too infrequently.** A node fails 6 hours into training; if the last checkpoint was at the start, 6 hours of GPU time (and thousands of dollars) is lost.

```python
# BROKEN: checkpoint once per epoch -> a mid-epoch node failure loses hours
if epoch_done:
    engine.save_checkpoint(ckpt_dir)

# FIX: checkpoint every N steps so worst-case loss is bounded to N steps,
# and write asynchronously to object storage to hide I/O latency.
if step % 500 == 0:
    engine.save_checkpoint(ckpt_dir, tag=f"step_{step}")
```

**Pitfall 3 — Communication bottleneck on slow links.** Putting all 64 GPUs in one flat all-reduce over the slowest link wastes the fast NVLink and stalls on inter-node bandwidth.

```python
# BROKEN: topology-unaware collectives saturate the slow inter-node link
# (all ranks treated identically, NVLink advantage wasted)

# FIX: hierarchical communication, NVLink within node, InfiniBand between
# nodes; enable overlap_comm so all-gather overlaps with compute.
ds_config["zero_optimization"]["overlap_comm"] = True
# launch with NCCL topology awareness:  NCCL_NET_GDR_LEVEL, NCCL_IB_HCA set
```

**Interview Q&A:**

**What does each ZeRO stage partition, and why does stage 3 enable 7B on 80GB GPUs?** Stage 1 partitions optimizer states, stage 2 adds gradients, stage 3 adds the parameters themselves. With Adam, optimizer states (fp32 momentum + variance + master weights) are the largest memory consumer; sharding all three across 64 ranks means each holds only 1/64 of everything, so the per-GPU footprint drops from ~112GB to single-digit GB plus transient all-gathered layers.

**What is MFU and what does 27% tell you here?** Model FLOPs Utilization is achieved FLOPs divided by the hardware peak, so 85 TFLOP/s on a 312 TFLOP/s A100 is ~27%. Communication, memory stalls, data loading, and bubble time all reduce it. For large distributed training, 38-45% MFU is well tuned; below 30% usually signals a data-loading or communication bottleneck worth profiling, which is why this run's next step is a profiler trace of the ZeRO-3 AllGathers.

**Why bf16 instead of fp16 for the 7B run?** bf16 has the same exponent range as fp32, so it avoids the gradient-underflow and overflow problems that force fp16 to use loss scaling. On A100 the throughput is comparable, and bf16 training is more numerically stable for large models, which is why it is the default for modern LLM pretraining.

**How does gradient accumulation interact with global batch size?** Global batch = micro-batch x accumulation steps x number of ranks. Accumulation lets you reach a large effective batch (512 here) without the memory of holding it all at once: gradients sum over several micro-batches before a single optimizer step. The all-reduce happens once per optimizer step, not per micro-batch.

**Why checkpoint every 500 steps rather than per epoch?** At 64-GPU scale, epochs are long and hardware failures are frequent enough that per-epoch checkpointing risks losing hours of compute. Step-level checkpointing bounds the worst-case loss to N steps. Writing asynchronously to durable object storage keeps the checkpoint off the critical path so it does not stall training.

**How do you diagnose a communication bottleneck?** Profile with the PyTorch profiler or DeepSpeed's wall-clock breakdown and look for high all-gather/all-reduce time relative to compute. Fixes include enabling overlap_comm so communication hides behind compute, ensuring NVLink is used intra-node and InfiniBand inter-node, tuning NCCL environment variables, and increasing micro-batch size to improve the compute-to-communication ratio.

**Pitfall — DDP bucket size too small causes excessive AllReduce communication.**

```python
# BROKEN: default DDP bucket_cap_mb=25 creates about 80 AllReduce calls for a
# 1B-param model (2 GB of BF16 gradients) → per-call latency adds up at scale
from torch.nn.parallel import DistributedDataParallel as DDP
model = DDP(model)   # default 25MB buckets → about 80 AllReduce calls per backward pass

# FIX: increase bucket size to reduce AllReduce frequency
model = DDP(model, bucket_cap_mb=100)  # about 20 AllReduce calls; measure the step time
# Tune: larger buckets reduce communication calls but delay gradient synchronization
# Target: bucket_cap_mb = gradient_megabytes / desired_allreduce_calls
```

**How does ZeRO Stage 3 achieve linear memory scaling with the number of GPUs?** ZeRO Stage 3 shards optimizer states (Stage 1), gradients (Stage 2), and model parameters (Stage 3) across all GPU workers. With N GPUs and a 70B-parameter model: each GPU holds only 1/N of the parameters in memory at any time (70B/N × 2 bytes/param for BF16). During the forward pass, parameters are gathered from all GPUs via `all_gather`, used locally, then freed. This reduces per-GPU memory from O(model_size) to O(model_size/N), enabling models larger than single-GPU VRAM. The cost: up to 1.5× the communication volume of DDP (two all-gathers and one reduce-scatter per step).

**When should you prefer FSDP over DDP for model training?** Use DDP when the model fits in single-GPU memory with a reasonable batch size — DDP is simpler and faster (no sharding overhead). Switch to FSDP2 (or DeepSpeed ZeRO) when: (1) the model doesn't fit in single-GPU memory (e.g., > 40GB on an 80GB A100 with activations + optimizer states); (2) you want to scale to hundreds of GPUs without pipeline parallelism complexity; (3) you need gradient checkpointing combined with sharding. Calling `fully_shard` on each transformer block in a loop, then once on the root module, is the standard setup for LLM training — there is no wrap-policy object to configure.

**What is gradient accumulation and when does it substitute for a larger batch size?** Gradient accumulation runs N forward-backward passes before calling `optimizer.step()`, simulating an effective batch size of `batch_size × N`. It allows training with effective batch sizes (e.g., 4096) on GPUs with limited VRAM (which can only fit 256 samples per step) without multi-GPU infrastructure. The trade-off: N sequential passes take N× longer than one large batch would — throughput is identical to a smaller batch but memory is lower. Use gradient accumulation when: you need a large batch size for training stability (LLM training typically uses effective batch 1M+ tokens), but GPU VRAM limits the physical batch size.

**What is tensor parallelism and when is it preferable to data parallelism?** Tensor parallelism (TP) splits individual weight matrices across GPUs — for a linear layer `Y = XW`, TP splits `W` column-wise across GPUs, each computing part of the output. TP requires `all_reduce` after every linear layer (per-layer synchronization), so it is only efficient with high-bandwidth interconnects (NVLink: 600GB/s, vs. PCIe: 32GB/s). Use TP when a single layer's weights don't fit in one GPU's VRAM (e.g., a 40,000×40,000 attention projection at FP16 = 3.2GB per matrix). Data parallelism scales easily across nodes with slower interconnects (Ethernet); TP is for intra-node scaling on NVLink-connected GPU clusters.

**How does pipeline parallelism differ from tensor parallelism, and when do you combine them?** Pipeline parallelism (PP) splits model layers across GPUs — GPU 0 runs layers 1-8, GPU 1 runs layers 9-16, etc. Each micro-batch flows through the pipeline sequentially; multiple micro-batches are interleaved to reduce pipeline bubbles (idle time). PP transfers only the activations at the stage boundaries, and their gradients on the way back (lower bandwidth than TP's all-reduce), making it suitable for slower inter-node connections. In Megatron-LM and DeepSpeed, both are combined (3D parallelism): TP within a node (NVLink), PP across nodes (InfiniBand), DP across replica groups — enabling training of models with 100B+ parameters across 1000+ GPUs.

---

**Quick-reference comparison table:**

| Approach | When to use | Trade-off |
|---|---|---|
| Rule-based baseline | Always — establish before ML | Interpretable, brittle on edge cases |
| Simple ML (LR, RF) | < 100k rows, tabular, fast iteration | Lower ceiling than deep models |
| Deep learning | Large data, unstructured input (images/text) | Expensive training, needs GPU |
| Ensembling | Final 1-2% accuracy gain in competition | Complexity, inference latency |
| Distillation/quantization | Inference cost reduction | Accuracy-efficiency trade-off |

---

## See Also
- [Training Infrastructure (LLM)](../../llm/training_infrastructure/training_infrastructure.md) — tensor/pipeline parallelism, ZeRO, FSDP at LLM scale (70B+ parameters)
- [Context Windows and Long Context (LLM)](../../llm/context_windows_and_long_context/context_windows_and_long_context.md): context parallelism and ring attention
- [Mixture of Experts (LLM)](../../llm/mixture_of_experts/mixture_of_experts.md): expert parallelism and all-to-all routing
- [ML Platform & GPU Infrastructure (DevOps)](../../devops/ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md) — GPU node lifecycle, cluster orchestration, cost management
