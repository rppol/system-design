# Vision-Language-Action (VLA) Models & Robotics Foundation Models

## Deep Dive Files

| File | Topic |
|------|-------|
| [world_models.md](world_models.md) | World models for robotics: Dreamer-style imagination training, interactive video world models, JEPA latent models, driving world models, action conditioning, simulators and data engines for policies |

## 1. Concept Overview

Vision-Language-Action (VLA) models extend a vision-language model (VLM) with an **action output
head**, turning a model that can *describe* what it sees into one that can *act* on it. The
backbone is typically a pretrained VLM (so it inherits broad visual and semantic understanding from
internet-scale pretraining), fine-tuned or co-trained on **robot trajectory data** — sequences of
`(image observation, language instruction) -> robot action`. The output is either a sequence of
**discretized action tokens** (treated as just another vocabulary the LLM can emit) or a
**continuous action vector** produced by a dedicated "action expert" module trained with
flow-matching or diffusion.

This module covers the architectural lineage from **RT-1** (2022, the first "transformer for
robotics" trained purely on robot demonstrations) through **RT-2** (2023, the first to show that
*co-fine-tuning* on web-scale vision-language data plus robot data transfers semantic knowledge —
e.g., "pick up the extinct animal" — into physical actions) to the current generation of
**generalist policies**: **OpenVLA** (7B, fully open), **pi-0/pi-0.5** (Physical Intelligence's
flow-matching "action expert"), **Octo**, **Gemini Robotics**, **Figure's Helix**, and **NVIDIA
GR00T N1**.

As of 2026, this is genuinely **net-new coverage** for this repository — VLA/robotics foundation
models sit at the intersection of everything covered elsewhere in the LLM section (transformer
architectures, vision-language fusion, RL-style training, edge deployment) but applied to a domain
(physical robot control) with constraints — hard real-time latency budgets, safety, sim-to-real
transfer — that don't arise in text or even standard multimodal chat applications.

> VLA models are architecturally **VLMs with an action head bolted on**. For the vision-language
> fusion techniques (CLIP encoders, cross-attention adapters, visual grounding) that form the
> backbone of every model in this module, see
> [Vision-Language Models](../vision_language_models/vision_language_models.md) — in particular its coverage of
> Grounding DINO and SAM for "pick the red mug"-style grasp-point grounding
> ([VLM README §4, §8, §12](../vision_language_models/vision_language_models.md)), which is the perception
> front-end many VLA stacks reuse directly.

---

## 2. Intuition

> **One-line analogy**: A VLM is a person who can look at a scene and describe it in detail; a VLA
> is that same person handed a robot's joystick — they already understand "pick up the extinct
> animal toy," the only new skill is mapping that understanding to specific joint movements.

**Mental model**: Think of a VLA as a translator with three "languages": **images** (what the robot
sees, from one or more cameras), **language** (the task instruction, "put the banana in the bowl"),
and **actions** (a vector of numbers — typically 6-DOF end-effector pose deltas plus a gripper
open/close command, repeated at the robot's control frequency). The VLM backbone already speaks
images and language fluently from pretraining; the "VLA-ness" comes entirely from teaching it to
*also* speak the action language, usually by literally adding action values as extra tokens in its
vocabulary (RT-2's approach) or by attaching a small separate network that speaks only actions,
fed by the VLM's understanding (pi-0's "action expert" approach).

**Why it matters**:

- **Generalist policies beat specialist policies on novel combinations.** A robot trained only on
  "pick up X" demonstrations for a fixed set of objects will fail on an object it's never seen. A
  VLA that inherited broad visual/semantic knowledge from web-scale VLM pretraining can often
  generalize to novel objects and instructions ("pick up the bag of chips with the bear printed on
  it") it was never explicitly trained to manipulate — this is RT-2's headline result.
- **Cross-embodiment training is now possible.** The **Open X-Embodiment** dataset aggregates
  trajectories from 22+ different robot platforms (different arms, grippers, camera setups) into a
  single training corpus, and models like RT-X/OpenVLA train across all of them — a single
  checkpoint that transfers (with light fine-tuning) across physically different robots.
- **The control-frequency constraint is unforgiving.** Unlike a chat application where 500ms
  latency is barely noticeable, a robot arm performing a manipulation task typically needs a new
  action command every **20-50ms** (20-50Hz). A 7B-parameter VLM forward pass on a single GPU can
  easily take 100-300ms — far too slow to run *every* control step, which is why action **chunking**
  (predicting a sequence of future actions in one forward pass) and **dual-system architectures**
  (a slow VLM "thinks" while a fast small network "acts") are central design patterns, not optional
  optimizations.

**Key insight**: The hardest part of VLA design isn't making the model understand the scene — VLM
pretraining already solved most of that. It's **bridging the latency gap between "thinking" (VLM
forward pass, 100s of ms) and "acting" (robot control loop, 10s of ms)**, and **bridging the
representation gap between continuous, high-frequency robot actions and a token-based model**
that was designed for discrete language.

---

## 3. Core Principles

### 3.1 Vision-Language Backbone + Action Head

Every VLA in this module starts from (or closely resembles) a pretrained VLM: a vision encoder
(ViT, SigLIP, DINOv2) produces image tokens, a language model (PaLM, Llama2, etc.) processes them
alongside the instruction text, and the model's final hidden states are decoded into an action.
*How* they're decoded into an action is the primary axis of variation across the field (§3.2).

### 3.2 Action Representation: Discrete Tokens vs. Continuous Flow-Matching

- **Discretized action tokens (RT-2, OpenVLA)**: each dimension of the continuous action vector
  (e.g., delta-x, delta-y, delta-z, delta-roll, delta-pitch, delta-yaw, gripper) is binned into,
  typically, **256 discrete values**, and each bin is mapped to a token in (or repurposed from) the
  model's existing vocabulary. The model then *literally generates action tokens the same way it
  generates text tokens* — autoregressively, one dimension at a time. This is elegant (zero new
  architecture) but loses precision (256 bins over a typical ±0.05m range = ~0.4mm resolution per
  step — adequate for many tasks, marginal for fine manipulation) and is slow (7 action dimensions
  = 7 sequential autoregressive steps per control command).

- **Continuous via flow-matching / diffusion ("action expert", pi-0, Octo)**: a separate, smaller
  network (the "action expert") takes the VLM's final hidden state as conditioning and generates a
  **continuous action chunk** via a flow-matching or diffusion process (denoising from noise to a
  continuous action vector, conceptually identical to image diffusion's denoising but for a
  low-dimensional action vector instead of pixels). This avoids discretization error and can
  produce a whole *chunk* of future actions in one pass.

- **Compressed action tokens (FAST, pi-0-FAST)**: still discrete and autoregressive, but each token
  encodes frequency content of a whole chunk rather than one bin of one timestep (§6.5). This keeps
  the plain next-token training of RT-2 while fixing the reason per-step binning fails at high
  control rates: consecutive per-step bins are nearly identical, so the next-token loss is easy to
  minimize without learning anything useful.

### 3.3 Action Chunking

Rather than predicting one action and immediately re-running the full VLM for the next, most modern
VLAs predict a **chunk** of `H` future actions (e.g., `H=8` to `H=50` timesteps) in a single
forward pass — the **Action Chunking Transformer (ACT)** pattern. The robot then executes this
chunk of actions open-loop (or with lightweight closed-loop correction) while the next chunk is
being computed, **decoupling the VLM's slow inference rate from the robot's fast control rate**.

### 3.4 Observation Encoding: Multi-Camera + Proprioception

Production VLA inputs typically combine **multiple camera views** (e.g., a wrist-mounted camera for
close-up gripper view + an overhead/external camera for scene context) with **proprioception** —
the robot's own joint angles, end-effector pose, and gripper state, fed as additional numeric
tokens. Proprioception is critical for precise manipulation: vision alone often can't resolve
sub-millimeter gripper position relative to an object.

### 3.5 Cross-Embodiment Training

The **Open X-Embodiment** collaboration (Google DeepMind + 20+ academic/industry labs, 2023)
aggregated **over 1 million robot trajectories across 22 robot embodiments and 527 distinct
skills** into one dataset, with a unified action/observation schema. Training a single model
(RT-1-X, RT-2-X, OpenVLA, Octo) across this corpus produces **positive transfer**: models trained
cross-embodiment outperform the *same architecture* trained only on single-embodiment data, even
when evaluated on that single embodiment — the diversity of "what a robot arm moving through space
looks like" is itself a useful training signal.

### 3.6 Co-Fine-Tuning (RT-2's Core Innovation)

RT-2's key finding was that **mixing web-scale vision-language data (image captioning, VQA) into
the *same* fine-tuning run as robot action data** — rather than fully fine-tuning on robot data
alone — preserves the VLM's semantic generalization while teaching it to act. A model fine-tuned
*only* on robot demonstrations tends to "forget" broad visual-semantic knowledge (catastrophic
forgetting, see [Fine-Tuning](../fine_tuning/fine_tuning.md)); co-fine-tuning with the original
pretraining-style data as a regularizer is what enables RT-2's headline novel-object generalization.

### 3.7 Control Frequency and the Latency Budget

A robot arm's low-level controller typically runs at **20-50Hz** (a new command every 20-50ms).
A 7B VLA's forward pass on a single high-end GPU is commonly **100-300ms** — 4-15x too slow to
drive the control loop directly. The field's solutions (action chunking, dual-system architectures,
distillation to smaller "fast" policies) all exist to close this gap, and **any production VLA
design discussion must explicitly account for it**.

---

## 4. Types / Architectures / Strategies

| Model | Year / Org | Action Representation | Notes |
|---|---|---|---|
| **RT-1** (Robotics Transformer 1) | 2022, Google | Discretized tokens (256 bins/dim) | First "transformer for robotics" — EfficientNet image encoder + Transformer, trained on ~130K real-robot demonstrations across 700+ tasks; no web-data co-training |
| **RT-2** | 2023, Google DeepMind | Discretized tokens, repurposed from VLM's existing text vocabulary | Built on PaLI-X/PaLM-E (12B-55B); **co-fine-tuned** on web VQA + robot data (§3.6); headline result: generalizes to novel objects/instructions never seen in robot data, by leveraging web-pretrained semantic knowledge |
| **RT-X / Open X-Embodiment** | 2023, Google DeepMind + 21 labs | Discretized tokens | Not a single model but a **dataset + model family** (RT-1-X, RT-2-X) trained across the cross-embodiment corpus (§3.5); established that cross-embodiment training improves single-embodiment performance |
| **Octo** | 2023, UC Berkeley/Stanford et al. | Continuous, via **diffusion** action head | Open generalist policy; transformer backbone + diffusion-based action head producing action chunks; trained on Open X-Embodiment subset |
| **OpenVLA** | 2024, Stanford/Berkeley/TRI/UC Berkeley | Discretized tokens | **7B, fully open weights** — Prismatic VLM backbone (Llama2-7B language model + DINOv2 + SigLIP dual vision encoders), trained on ~970K trajectories from Open X-Embodiment; the reference open-source VLA for fine-tuning experiments |
| **pi-0 / pi-0.5** (Physical Intelligence) | 2024-2025 | Continuous, via **flow-matching "action expert"** | VLM backbone (PaliGemma-class) + a separate, smaller flow-matching transformer ("action expert") conditioned on the VLM's hidden states; produces continuous action chunks at high frequency; pi-0.5 extended to longer-horizon, more autonomous tasks (e.g., cleaning a real apartment) |
| **pi-0-FAST** (Physical Intelligence) | January 2025 | Discrete, **FAST** DCT + BPE tokens (§6.5) | pi-0 backbone trained with plain next-token loss on compressed action tokens; matches diffusion pi-0 with up to 5x less training time, but autoregressive decoding is slower at inference |
| **pi*0.6** (Physical Intelligence) | November 2025 | Continuous action expert, **RL fine-tuned** (§6.8) | pi-0.6 improved with Recap: advantage-conditioned training on its own deployment experience and human corrections; over 2x throughput on its hardest tasks |
| **Gemini Robotics** | 2025, Google DeepMind | Continuous (via action decoder on Gemini backbone) | Gemini 2.0 extended with embodied reasoning and action output; emphasizes "thinking before acting" — explicit reasoning traces over the scene before emitting actions |
| **Helix** (Figure AI) | 2025 | Continuous, **dual-system** (System 1 fast / System 2 slow) | Full-upper-body humanoid control (including individual finger control); System 2 (slow VLM, ~7-9Hz) does scene/task understanding, System 1 (fast network, ~200Hz) executes — see §5.4 |
| **GR00T N1** (NVIDIA Isaac) | 2025 | Continuous, **dual-system** (diffusion-based fast policy + VLM slow reasoner) | Foundation model for humanoid robots, built for the NVIDIA Isaac platform; emphasizes large-scale synthetic data generation (Isaac Sim) to address real-data scarcity |

### 4.1 Single-System vs. Dual-System Architectures

- **Single-system** (RT-2, OpenVLA, pi-0): one model (possibly with an attached action-expert
  sub-module) handles both "understanding" and "acting," typically via action chunking to manage
  the latency gap (§3.3).
- **Dual-system** (Helix, GR00T): an explicit architectural split — a **slow System 2** (large VLM,
  running at single-digit Hz, doing high-level scene/task reasoning and producing a compact
  "latent" or "goal" representation) and a **fast System 1** (small network, running at 100-200Hz,
  consuming System 2's latent output plus current proprioception/vision to produce immediate
  low-level actions). This is explicitly analogous to Kahneman's "thinking fast and slow," and to
  the broader [Agentic Workflow Patterns](../agentic_workflow_patterns/agentic_workflow_patterns.md) orchestrator/worker
  split, applied to the control-frequency problem.

### 4.2 World Models for Robotics

A VLA maps observation to action. A **world model** maps observation plus action to the next
observation: it predicts what happens if the robot acts. It is used in two ways, and neither replaces
the policy.

| | V-JEPA 2 (Meta, June 11, 2025) | Cosmos (NVIDIA, January 6, 2025) |
|---|---|---|
| What it predicts | Embeddings of future frames, not pixels (joint-embedding predictive architecture) | Pixels: future video frames, via diffusion and autoregressive models |
| Training data | Over 1M hours of video plus 1M images, self-supervised; then V-JEPA 2-AC, action-conditioned on 62 hours of DROID robot data | Large curated video corpus; NVIDIA reports curating 20M hours of video in 14 days on Blackwell |
| Size | 1.2B parameters | Family of models under the NVIDIA open model license |
| How robots use it | **Planning**: model-predictive control. Sample candidate action sequences, roll them out in latent space, score distance to a goal image, execute the first action, re-plan | **Data**: generate photoreal synthetic video and scenario variations to train and evaluate policies (Cosmos Transfer, Cosmos Predict) |
| Reported result | 65% to 80% pick-and-place success with new objects in unseen environments, zero-shot, no task-specific training | Early adopters include 1X, Agility, Figure AI, Skild AI and others |

The design question is whether the model needs to render pixels. Predicting in embedding space
(V-JEPA 2) skips unpredictable detail such as texture and lighting, which keeps planning cheap enough
to run per step. Pixel prediction (Cosmos) is what you need when the output is training data for
another model or a video a human must review.

---

## 5. Architecture Diagrams

### 5.1 VLA Architecture Overview (Single-System, RT-2/OpenVLA style)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    cam(["Camera image(s)\nRGB, possibly multi-view"]) --> venc["Vision Encoder\n(SigLIP / DINOv2 / ViT)"]
    instr(["Language instruction\n'pick up the cup'"]) --> tok["Tokenizer (text)"]
    venc --> backbone["Vision-Language Transformer Backbone\n(e.g., Llama2-7B based, Prismatic VLM)"]
    tok --> backbone
    proprio(["Proprioception\njoint angles, gripper state"]) --> head
    backbone --> head["Action decode head\ndiscretized tokens (RT-2/OpenVLA), OR\nflow-matching action expert (pi-0)"]
    head --> chunk(["Action chunk\nH future timesteps × 7-DOF delta-pose + gripper"])
    chunk --> ctrl[["Robot low-level controller (20-50Hz)"]]

    class cam,instr,proprio,chunk io
    class venc frozen
    class tok mathOp
    class backbone base
    class head train
    class ctrl req
```

Two pretrained input paths (vision encoder + text tokenizer) fuse in the VLM backbone; the only genuinely new component is the action decode head, which also consumes proprioception and emits an H-step action chunk that the 20-50Hz low-level controller executes while the next chunk is computed.

### 5.2 Action Tokenization (Discretization)

```
Continuous action vector (one timestep, 7-DOF):
  [dx, dy, dz, droll, dpitch, dyaw, gripper] = [0.012, -0.034, 0.001, 0.02, -0.01, 0.0, 0.8]

Each dimension independently binned into 256 bins over its observed range, e.g. dx in [-0.05, 0.05]:

  bin_index = floor( (dx - (-0.05)) / (0.05 - (-0.05)) * 256 )
            = floor( (0.012 + 0.05) / 0.1 * 256 )
            = floor( 158.7 ) = 158

Each bin index (0-255) is mapped to a TOKEN ID -- often by overwriting the 256 LEAST-USED
tokens in the model's existing vocabulary (RT-2's approach: reuses rarely-used text tokens
rather than expanding the vocabulary, so the pretrained embedding table doesn't need resizing).

Result: 7-DOF action -> 7 discrete tokens, generated AUTOREGRESSIVELY:
  [TOKEN_158, TOKEN_096, TOKEN_129, TOKEN_205, TOKEN_115, TOKEN_128, TOKEN_230]
   ^dx         ^dy        ^dz        ^droll     ^dpitch    ^dyaw      ^gripper

  7 sequential autoregressive decode steps PER CONTROL COMMAND -- this is the
  precision/speed cost of the discretized-token approach (see Tradeoffs 8.1).
```

**What this actually says.** "Rescale the real-world motion onto a 0-to-1 scale, multiply by how
many bins you have, and throw away the fraction — the bin index is just 'what fraction of the way
across the range was this motion, counted in 256ths'."

The formula has three moves stacked into one line, and separating them makes the precision loss
obvious. `(dx - low)` shifts the range so it starts at zero. `/ (high - low)` squashes it to 0-1.
`* n_bins` stretches it to 0-256. The `floor` is where the information is destroyed — everything
after the decimal point is gone forever, and the size of that discarded fraction is your control
error.

| Symbol | What it is |
|--------|------------|
| `dx` | One dimension of the commanded motion, in metres. Here a 12 mm move in x |
| `action_low` / `action_high` | The observed range of that dimension across the training data. Here -0.05 m to +0.05 m |
| `high - low` | The span the bins must cover. Here 0.1 m of travel |
| `n_bins` | How many discrete values you allow. 256, chosen so one bin fits one repurposed vocabulary token |
| `floor(...)` | Drops the fractional part. The discarded fraction *is* the quantization error |
| `vocab_offset` | Where the action tokens start in the vocabulary, so dimension `i`'s bins do not collide with dimension `i+1`'s |

**Walk one example.** Push the 12 mm move through, then decode it back and measure what was lost:

```
  ENCODE  dx = 0.012 m,  range [-0.05, 0.05]

    shift to zero:  0.012 - (-0.05)      = 0.062
    squash to 0-1:  0.062 / 0.1          = 0.620
    stretch to 256: 0.620 x 256          = 158.72
    floor:          floor(158.72)        = 158        <- 0.72 of a bin thrown away

  DECODE  bin 158 back to metres (take the bin's CENTER, not its edge)

    bin center frac: (158 + 0.5) / 256   = 0.6191
    back to metres:  -0.05 + 0.6191 x 0.1 = 0.011914 m

  ROUND-TRIP ERROR
    commanded 0.012000 m
    recovered 0.011914 m
    error     0.000086 m = 0.086 mm

  BIN WIDTH (the worst case, and the number quoted in 6.1)
    0.1 m / 256 = 0.000391 m = 0.39 mm
```

The 0.39 mm figure is the *bin width*; the error on any single command is at most half of it,
because decoding takes the bin center. Our example landed 0.086 mm off — comfortably inside that
bound. Whether 0.39 mm is acceptable is entirely task-dependent: for placing a box on a conveyor it
is invisible, for seating a connector with a 0.2 mm tolerance the discretization alone exceeds the
tolerance budget before any model error is counted. That single comparison is the whole argument for
continuous flow-matching action heads.

**Why the `vocab_offset + i * n_bins` term exists.** Without it, every dimension would map onto the
same 256 token ids, and the model could not tell "bin 158 of dx" from "bin 158 of dyaw" — the
decoder would have no way to know which axis a token referred to. Offsetting dimension `i` by
`i * 256` gives each of the 7 dimensions its own private block, consuming `7 x 256 = 1,792`
vocabulary slots in total. RT-2 harvests these from the least-used text tokens precisely so the
pretrained embedding table never has to be resized.

### 5.3 Action Chunking Timeline

```
WITHOUT chunking (H=1): VLM forward pass required EVERY control step

  t=0ms     VLM fwd (150ms) -----------------> action_0 -> execute (20ms)
  t=170ms   VLM fwd (150ms) -----------------> action_1 -> execute (20ms)
  t=340ms   ...

  Effective control rate: ~1 / 170ms =~ 5.9 Hz   <-- WAY below 20-50Hz target


WITH chunking (H=16): one VLM forward pass produces 16 future actions

  t=0ms     VLM fwd (150ms) -> [action_0 ... action_15]
  t=150ms   execute action_0 (20ms), action_1 (20ms), ..., action_15 (20ms)
            = 16 x 20ms = 320ms of execution
            MEANWHILE: next VLM fwd pass (150ms) runs in parallel/pipelined,
            producing [action_16...action_31] BEFORE action_15 finishes

  Effective control rate: 20ms per action = 50Hz  <-- meets target,
  VLM latency is AMORTIZED across H=16 actions instead of paid per-action
```

**The idea behind it.** "Control rate is one divided by the time between actions — so if you must
run a 150 ms model to get each action, you are capped at roughly 6 Hz, and the only escape is to get
more than one action per model run."

Stated that way, chunking stops looking like an architecture trick and starts looking like the only
available move. You cannot make a multi-billion-parameter VLM run in 20 ms. You *can* make it emit
16 actions instead of 1, which divides its cost by 16.

| Symbol | What it is |
|--------|------------|
| `H` | Chunk size — how many future timesteps one forward pass predicts |
| VLM latency | Time for one backbone forward pass. ~150 ms here |
| control period | How long the robot spends executing one action. 20 ms at 50 Hz |
| effective rate | `1 / (time between consecutive actions)`, which is what the hardware actually feels |
| open-loop window | `H x control period` — how long the robot runs on stale predictions before the next chunk lands |

**Walk one example.** Compute the rate both ways, then find the smallest `H` that works:

```
  WITHOUT chunking (H = 1) -- pay the VLM once per action
    time per action = VLM 150 ms + execute 20 ms = 170 ms
    control rate    = 1 / 0.170 s                = 5.88 Hz
    target          = 20-50 Hz                   -> MISSED by ~8.5x

  WITH chunking (H = 16) -- pay the VLM once per 16 actions
    VLM cost per action = 150 ms / 16            = 9.4 ms  (amortized)
    but it is PIPELINED, so it overlaps execution and costs 0 on the critical path
    time per action     = 20 ms
    control rate        = 1 / 0.020 s            = 50 Hz   -> MET

  THE PIPELINING CONDITION -- the chunk must outlast the next forward pass
    execution window = H x 20 ms  must be >=  VLM latency 150 ms
    minimum H        = 150 / 20   = 7.5  ->  H >= 8

    at H = 16:  16 x 20 ms = 320 ms of execution vs 150 ms of compute
                slack = 320 - 150 = 170 ms of margin
```

The `H >= 8` floor is the number worth remembering. Below it the action queue drains before the next
chunk arrives and the robot stalls mid-motion — visible as a stutter, and dangerous if the gripper is
mid-grasp. `H = 16` doubles that floor, buying 170 ms of slack to absorb a GPU hiccup or a slow
camera frame. Push `H` much higher and a different cost appears: the chunk is executed open-loop, so
`H = 50` at 20 ms means the robot commits to a full second of motion based on a one-second-old
observation. `H` is therefore squeezed from both sides — too small and you stall, too large and you
stop reacting to the world.

### 5.4 Dual-System Architecture (Helix / GR00T style)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    sys2["SYSTEM 2 (slow, ~7-9 Hz)<br/>Large VLM: scene understanding,<br/>task decomposition, language grounding<br/>In: camera images + instruction<br/>Out: compact LATENT vector"] -->|"latent updates<br/>~every 110-140ms"| sys1["SYSTEM 1 (fast, ~100-200 Hz)<br/>Small network (MLP / small transformer)<br/>consumes latest latent + CURRENT<br/>proprioception + CURRENT vision<br/>Out: low-level joint/end-effector cmds"]
    sys1 --> act(["Robot actuators<br/>joints, grippers, individual<br/>fingers (humanoids)"])

    class sys2 base
    class sys1 train
    class act io
```

System 2 sets the "what/why" (updated ~10x/sec); System 1 handles the "how, right now" (updated ~100-200x/sec) -- directly analogous to an orchestrator (slow, deliberative) delegating to a fast reactive worker.

### 5.5 Cross-Embodiment Training Data Pipeline (Open X-Embodiment)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph robots["22 robot platforms"]
        pA(["Robot Platform A\n7-DOF arm, 2 cameras"])
        pB(["Robot Platform B\nmobile manipulator"])
        pC(["Robot Platform C\nhumanoid dual-arm"])
        pV(["... Robot Platform V\n(22 total)"])
    end
    robots --> schema
    schema["UNIFIED SCHEMA\nimage(s), language instruction, proprioception, action vector\naction spaces normalized/padded to a common interface"]
    schema --> dataset["Open X-Embodiment:\n1M+ trajectories, 22 embodiments, 527 skills"]
    dataset --> model["Single model (RT-1-X / RT-2-X / OpenVLA / Octo)\ntrained across ALL embodiments"]
    model -->|"fine-tune for deployment on a\nSPECIFIC target embodiment"| deploy(["Deployed policy — outperforms a model trained ONLY\non the target embodiment's own data (positive transfer, §3.5)"])

    class pA,pB,pC,pV,deploy io
    class schema mathOp
    class dataset base
    class model train
```

Trajectories from 22 physically different robots funnel through one normalized schema into a single training corpus; the resulting cross-embodiment model, lightly fine-tuned per target robot, beats a specialist trained on that robot's data alone.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Action Discretization and Detokenization

```python
from dataclasses import dataclass
import numpy as np

@dataclass
class ActionTokenizer:
    """Maps continuous action dimensions to/from discrete vocabulary tokens.

    Follows RT-2/OpenVLA: each action dimension is independently binned into
    `n_bins` (typically 256), and bins are mapped onto a contiguous block of
    token IDs reserved in (or repurposed from) the model's vocabulary.
    """
    action_dims: int = 7          # dx, dy, dz, droll, dpitch, dyaw, gripper
    n_bins: int = 256
    action_low: np.ndarray = None   # (action_dims,) per-dim min, e.g. -0.05
    action_high: np.ndarray = None  # (action_dims,) per-dim max, e.g. +0.05
    vocab_offset: int = 31_900       # first token id reserved for actions

    def encode(self, action: np.ndarray) -> list[int]:
        """Continuous action (action_dims,) -> list of token ids."""
        normalized = (action - self.action_low) / (self.action_high - self.action_low)
        normalized = np.clip(normalized, 0.0, 0.999999)
        bin_indices = (normalized * self.n_bins).astype(int)         # (action_dims,)
        return [self.vocab_offset + i * self.n_bins + b for i, b in enumerate(bin_indices)]

    def decode(self, token_ids: list[int]) -> np.ndarray:
        """List of token ids -> continuous action (action_dims,)."""
        action = np.zeros(self.action_dims)
        for i, tok in enumerate(token_ids):
            bin_index = tok - self.vocab_offset - i * self.n_bins
            bin_center = (bin_index + 0.5) / self.n_bins
            action[i] = self.action_low[i] + bin_center * (self.action_high[i] - self.action_low[i])
        return action
```

**Concrete numbers**: with `n_bins=256` and a typical end-effector delta-position range of
`[-0.05m, 0.05m]`, each bin represents `0.1 / 256 ≈ 0.39mm` of resolution per control step. For
tasks requiring sub-millimeter precision (e.g., inserting a connector), this resolution can be the
binding constraint — one reason continuous (flow-matching) action representations exist.

### 6.2 Action Chunking Head

```python
import torch
import torch.nn as nn

class ActionChunkingHead(nn.Module):
    """Predicts a chunk of H future actions from the VLM's final hidden state.

    Decouples VLM inference rate (one forward pass per chunk) from the
    robot's control rate (one action executed per control tick), per §3.3.
    """
    def __init__(self, hidden_dim: int = 4096, action_dims: int = 7, chunk_size: int = 16):
        super().__init__()
        self.chunk_size = chunk_size
        self.action_dims = action_dims
        # Project the VLM's pooled hidden state to H * action_dims continuous values.
        self.proj = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.GELU(),
            nn.Linear(hidden_dim // 2, chunk_size * action_dims),
        )

    def forward(self, vlm_hidden: torch.Tensor) -> torch.Tensor:
        """vlm_hidden: (B, hidden_dim) -> (B, chunk_size, action_dims)"""
        out = self.proj(vlm_hidden)
        return out.view(-1, self.chunk_size, self.action_dims)
```

### 6.3 Flow-Matching Action Expert (pi-0 style)

```python
@dataclass
class FlowMatchingActionExpert:
    """Continuous action generation via flow matching, conditioned on the
    VLM backbone's hidden state.

    Flow matching learns a velocity field v_theta(a_t, t, condition) that
    transports a sample from a simple noise distribution (a_0 ~ N(0,I)) to
    the target action-chunk distribution (a_1 = real action chunk) along a
    straight-line interpolation path a_t = (1-t) * a_0 + t * a_1.
    """
    model: "torch.nn.Module"   # small transformer, conditioned on VLM hidden state
    num_integration_steps: int = 10   # far fewer than diffusion's typical 50-100

    def sample(self, condition: torch.Tensor, chunk_size: int, action_dims: int) -> torch.Tensor:
        """condition: VLM hidden state. Returns (chunk_size, action_dims) action chunk."""
        a = torch.randn(chunk_size, action_dims)   # start from noise (t=0)
        dt = 1.0 / self.num_integration_steps
        for step in range(self.num_integration_steps):
            t = step * dt
            velocity = self.model(a, t=torch.tensor(t), condition=condition)
            a = a + velocity * dt   # Euler integration toward t=1 (real actions)
        return a   # a is now an approximate sample from p(actions | condition)

    def training_loss(self, a0_noise, a1_real, t, condition) -> torch.Tensor:
        """Flow-matching loss: regress the model's predicted velocity toward
        the CONSTANT target velocity (a1 - a0) of the straight-line path."""
        a_t = (1 - t) * a0_noise + t * a1_real
        target_velocity = a1_real - a0_noise
        pred_velocity = self.model(a_t, t=t, condition=condition)
        return ((pred_velocity - target_velocity) ** 2).mean()
```

**Concrete numbers**: pi-0's action expert is a small transformer (tens of millions of parameters,
vs. the multi-billion-parameter VLM backbone) and runs `num_integration_steps ≈ 10` — far fewer than
the 50-100 steps typical of image diffusion — because the action space is low-dimensional (a
`16 x 7` chunk = 112 numbers, vs. an image's tens of thousands of pixel values).

**Stated plainly.** "Draw a straight line from random noise to the real action chunk, and train the
network to answer one question at every point on that line: which direction is the finish, and how
fast?"

The straightness is the entire reason flow matching needs ~10 steps where diffusion needs 50-100.
Along a straight line the correct velocity is the *same constant everywhere* — `a_1 - a_0` — so a
crude Euler integrator with big steps lands exactly on target. Diffusion's path curves, so large
steps cut the corner and you must take many small ones to stay on it.

| Symbol | What it is |
|--------|------------|
| `a_0` | A pure-noise sample from `N(0, I)`. The start of the path, at `t = 0` |
| `a_1` | The real action chunk from the demonstration data. The end of the path, at `t = 1` |
| `t` | Position along the path, 0 to 1. Not wall-clock time, not a robot timestep |
| `a_t = (1-t)a_0 + t*a_1` | The straight-line interpolation. At `t=0` it is pure noise, at `t=1` pure action |
| `v_theta(a_t, t, cond)` | The network's guess at which way to move. This is all it ever learns |
| `a_1 - a_0` | The training target. Constant along the whole path — the source of the step-count win |
| `dt = 1 / steps` | Euler step size. 10 steps means `dt = 0.1` |
| `cond` | The VLM's hidden state — what makes the generated chunk match *this* scene and instruction |

**Walk one example.** One action dimension, noise `a_0 = -0.8`, true action `a_1 = 0.3`:

```
  TARGET VELOCITY (constant for the entire path)
    v = a_1 - a_0 = 0.3 - (-0.8) = 1.1

  EULER INTEGRATION, 10 steps, dt = 1/10 = 0.1, each step adds v x dt = 0.11

    step   t      a
      0   0.0   -0.80        <- pure noise
      1   0.1   -0.69
      5   0.5   -0.25
     10   1.0    0.30        <- the real action, recovered exactly

  CROSS-CHECK against the interpolation formula at t = 0.5
    a_t = (1 - 0.5) x (-0.8) + 0.5 x 0.3 = -0.40 + 0.15 = -0.25   <- matches step 5
```

The integrator arrives exactly, not approximately, and it would arrive exactly with 2 steps or 100 —
because integrating a constant is exact at any step size. Real error comes only from `v_theta`
mispredicting the velocity, never from the integrator. That is why `num_integration_steps = 10` is a
safe default rather than a quality compromise.

**Why this beats discrete tokens on step count.** For an `H = 16` chunk of 7-DOF actions, the
discretized approach must autoregressively decode `16 x 7 = 112` tokens — 112 sequential passes
through the multi-billion-parameter backbone. Flow matching produces the entire chunk in 10 passes
through a tens-of-millions-parameter action expert. That is 11x fewer steps through a model roughly
two orders of magnitude smaller, and it is why pi-0-style architectures hit high control rates
without the amortization gymnastics that discrete-token VLAs depend on.

### 6.4 Control Loop with Latency Budget

```python
import time

class VLAControlLoop:
    """Demonstrates the timing relationships from §5.3: a slow VLM forward
    pass produces an action chunk that is executed at the robot's fast
    control rate while the next chunk is computed."""

    def __init__(self, vla_model, chunk_size: int = 16, control_hz: float = 50.0):
        self.vla_model = vla_model
        self.chunk_size = chunk_size
        self.control_period_s = 1.0 / control_hz   # 20ms at 50Hz

    def run(self, observation_stream, n_chunks: int = 100) -> dict:
        total_actions = 0
        chunk_latencies = []

        action_queue: list = []
        for _ in range(n_chunks):
            obs = observation_stream.get_latest()

            if len(action_queue) <= self.chunk_size // 2:
                # Trigger the (slow) VLM forward pass for the NEXT chunk
                # BEFORE the current queue is exhausted -- pipelining.
                start = time.perf_counter()
                next_chunk = self.vla_model.predict_action_chunk(obs)  # ~100-300ms
                chunk_latencies.append((time.perf_counter() - start) * 1000)
                action_queue.extend(next_chunk)

            # Execute one action from the queue at the control rate.
            action = action_queue.pop(0)
            self._execute(action)              # ~control_period_s
            total_actions += 1
            time.sleep(self.control_period_s)

        return {
            "control_hz_achieved": total_actions / (total_actions * self.control_period_s),
            "p50_chunk_latency_ms": sorted(chunk_latencies)[len(chunk_latencies) // 2],
        }

    def _execute(self, action) -> None:
        ...  # send to robot controller
```

This loop appends the new chunk after the old one, so the first action of chunk N+1 was planned
from an observation that is already one inference delay old and need not match where chunk N left
the arm. §6.6 fixes that seam.

### 6.5 FAST Action Tokenization

FAST (Frequency-space Action Sequence Tokenization; Pertsch et al., Physical Intelligence,
January 16, 2025) compresses an action chunk the way JPEG compresses an image block:

1. Normalize each action dimension (quantiles mapped to [-1, 1]).
2. Run a discrete cosine transform (DCT) over time, separately for each dimension. Smooth motion
   puts almost all energy in the first few low-frequency coefficients.
3. Scale and round the coefficients. Most high-frequency coefficients become 0.
4. Flatten low frequencies first, interleaving dimensions, and compress the integer sequence with
   byte-pair encoding (BPE). Runs of zeros collapse into a few tokens.

```
One chunk: H = 50 steps (1 s at 50 Hz) x 7 dims = 350 values

Per-step binning (RT-2 / OpenVLA)       FAST
  350 tokens, one per value              DCT per dim -> 50 coefficients x 7 dims
  t:   0    1    2    3   ...            round(scale * c):
  x: 131  131  132  132   ...              dim x: [ 12, -4,  1,  0,  0,  0, ...]
  y:  97   97   97   98   ...              dim y: [ -8,  3,  0,  0,  0,  0, ...]
  next token ~= previous token           interleave low-freq first, BPE merges zero runs
  -> loss is low, signal is weak         -> tens of tokens, each one carries information
```

The left column is why OpenVLA-style binning degrades as control frequency rises: the more steps
per second, the more each token copies its neighbor. The right column spends tokens only where the
trajectory changes.

```python
import numpy as np
from scipy.fft import dct, idct


def fast_encode(chunk: np.ndarray, scale: float = 10.0) -> np.ndarray:
    """chunk: (H, D) normalized actions -> flat int sequence, low frequencies first."""
    coeffs = dct(chunk, axis=0, norm="ortho")          # (H, D)
    q = np.round(coeffs * scale).astype(np.int32)
    return q.reshape(-1)                                # row-major: freq 0 for all dims, then freq 1


def fast_decode(flat: np.ndarray, horizon: int, dims: int, scale: float = 10.0) -> np.ndarray:
    q = flat.reshape(horizon, dims).astype(np.float64) / scale
    return idct(q, axis=0, norm="ortho")


t = np.linspace(0, 1, 50)
chunk = np.stack([np.sin(np.pi * t) * 0.5, t - 0.5], axis=1)   # smooth 2-dim trajectory
codes = fast_encode(chunk)
recon = fast_decode(codes, 50, 2)
assert np.count_nonzero(codes) < 0.3 * codes.size              # mostly zeros before BPE
assert np.abs(recon - chunk).max() < 0.06                      # rounding error stays small
```

BPE (trained once on the action dataset) then maps the integer sequence to vocabulary tokens; the
code above stops before that step. Reported results: with the pi-0 backbone, pi-0-FAST matches the
diffusion pi-0 policy while cutting training time by up to 5x. FAST+, a universal tokenizer trained
on 1M real robot trajectories, works across embodiments without refitting. The cost is at inference:
decoding is autoregressive, so pi-0-FAST took about twice as long as flow-matching pi-0 to finish
the same bussing task in Physical Intelligence's comparison.

### 6.6 Real-Time Action Chunking (RTC)

Real-time chunking (Black, Galliker and Levine, June 9, 2025; NeurIPS 2025) removes the seam between
chunks for any flow-matching or diffusion policy, at inference time and without retraining.

Let `d` be the inference delay in control steps. While the model computes chunk N+1, the robot keeps
executing the first `d` remaining actions of chunk N; those are certain to run. RTC treats the new
chunk as an inpainting problem: the first `d` actions are **frozen** to the values already
committed, the overlapping actions after them are guided toward the old chunk with a weight that
decays over the overlap, and the rest are generated freely. The guidance is applied during the
flow-matching denoising steps, the same way image inpainting fills a masked region.

```
control step:      t0   t1   t2   t3   t4   t5   t6   t7   t8   t9
chunk N plan:      a0   a1   a2   a3   a4   a5   a6   a7
inference starts at t0, takes d = 3 steps; robot keeps executing chunk N
chunk N+1 plan:   [a0'  a1'  a2'] a3'  a4'  a5'  a6'  a7'  a8'  a9'
                   frozen = a0..a2  guided toward a3..a7  free
                   (already run)    (weight decays)
```

Naive concatenation (§6.4) jumps at the boundary; waiting for the full chunk to finish before
inferring adds a pause every chunk. RTC keeps both continuity and reactivity, and the paper reports
it stays robust as inference delay grows, on 12 dynamic simulated tasks and 6 real bimanual tasks
including lighting a match.

### 6.7 Knowledge Insulation

Training a flow-matching action expert end to end with the VLM backbone sends noisy gradients from
a freshly initialized module into a pretrained model, which erodes its language and visual
knowledge and slows training. Knowledge insulation (Driess et al., Physical Intelligence, May 28,
2025) splits the objectives:

- The 3B VLM backbone trains on next-token prediction of FAST action tokens (§6.5), plus web
  vision-language data and high-level robot commands.
- The 300M flow-matching action expert reads the backbone's features through a **stop-gradient**:
  its loss never updates the backbone.
- At inference the FAST head is unused; actions come from the expert, so control runs at pi-0 speed.

Reported effect on a bussing task: about 7.5x fewer training steps than pi-0 to reach the same
performance, inference as fast as pi-0, and correct instruction following where the end-to-end
model grasped the wrong object (trash instead of the spoon).

### 6.8 RL Fine-Tuning of VLAs (Recap, pi*0.6)

Imitation learning copies demonstrations, so a policy is capped by its demonstrator and has no
signal about which of its own mistakes matter. Physical Intelligence's Recap (RL with Experience
and Corrections via Advantage-conditioned Policies, November 17, 2025) adds RL on the robot's own
experience without on-policy PPO, which is too slow and unsafe on hardware:

1. Collect demonstrations, then deploy the policy and collect its autonomous episodes, plus human
   teleoperated corrections when it goes wrong.
2. Train a value function that predicts task progress from a state. The change in predicted value
   after an action is its **advantage**.
3. Train the VLA on all of the data, good and bad actions alike, with the advantage as an extra
   conditioning input.
4. At deployment, condition on "high advantage" so the policy produces the actions the value
   function rated best.

The resulting pi*0.6 more than doubled throughput and cut failure rates by 2x or more on its hardest
tasks: making espresso drinks (run from 5:30am to 11:30pm), folding novel laundry in an unseen home,
and assembling 59 chocolate-packaging boxes in a factory. The design point: advantage conditioning
turns RL into supervised learning on a relabeled dataset, so the same training stack as imitation
learning applies.

---

## 7. Real-World Examples

- **RT-2 (Google DeepMind, 2023)** — built on PaLI-X (55B) and PaLM-E (12B) backbones,
  co-fine-tuned on web vision-language data plus ~130K robot demonstrations. Headline result:
  **3x improvement on emergent/novel-skill evaluations** (tasks involving objects, instructions,
  or environments not in the robot training data but present in web-scale pretraining) compared to
  RT-1, demonstrating that web knowledge transfers into physical generalization.

- **OpenVLA (Stanford/Berkeley/TRI, 2024)** — fully open 7B model (Prismatic VLM: Llama2-7B +
  DINOv2 + SigLIP dual encoders), trained on **970K trajectories** from Open X-Embodiment.
  Outperformed the much larger closed RT-2-X (55B) on a suite of generalization benchmarks despite
  being **~8x smaller**, demonstrating that **data diversity and architecture choices can matter
  more than raw parameter count** for this domain — and, being open, became the standard base for
  fine-tuning research.

- **pi-0 / pi-0.5 (Physical Intelligence, 2024-2025)** — flow-matching action expert attached to a
  PaliGemma-class VLM backbone. pi-0.5 demonstrated **long-horizon, multi-step autonomous tasks in
  real, never-before-seen homes** (e.g., a full apartment cleanup involving multiple rooms, novel
  furniture layouts, and dozens of sequential sub-tasks) — a substantial step beyond the
  single-tabletop-manipulation evaluations typical of earlier VLA work. pi-0.7 (2026-04-16) is the
  steerable successor. Since 2026-10-13 the Pi API beta lets a team upload its own robot data,
  fine-tune Physical Intelligence's models, and run cloud-hosted inference on its own robots. That
  is the managed alternative to self-hosting OpenVLA: no training cluster or inference GPU to run,
  but the weights stay with the vendor and every control step crosses the network, so the robot
  must execute action chunks locally while the next chunk is in flight.

- **Figure Helix (Figure AI, 2025)** — first VLA to demonstrate **full upper-body humanoid control
  including individual finger actuation**, using the dual-system architecture (§5.4): System 2
  (7-9Hz VLM) for scene/task understanding, System 1 (~200Hz) for whole-body control. Notably, two
  Figure robots running Helix were shown **collaborating on a shared task** (one handing items to
  the other), driven by a *single shared model checkpoint* running on both robots.

- **NVIDIA GR00T N1 (2025)** — foundation model for humanoid robots built for the Isaac platform,
  emphasizing **synthetic data generation via Isaac Sim** to address the fundamental data-scarcity
  problem in robotics (real robot teleop data is expensive and slow to collect; photorealistic
  simulation can generate orders of magnitude more trajectories, at the cost of a sim-to-real gap —
  see Pitfall 10.5).

---

## 8. Tradeoffs

### 8.1 Discrete Action Tokens vs. Continuous Flow-Matching/Diffusion

| Dimension | Discrete Tokens (RT-2, OpenVLA) | Continuous Flow-Matching (pi-0) / Diffusion (Octo) |
|---|---|---|
| Architecture changes needed | None — reuses existing LLM vocabulary/decoding | Requires a separate action-expert module + training procedure |
| Precision | Bounded by bin resolution (e.g., ~0.4mm at 256 bins over 10cm range) | Continuous — no discretization error |
| Inference steps per control command | One autoregressive step per action dimension (e.g., 7) | One small-model integration loop (~10 steps), independent of action-dim count |
| Multimodal action distributions | Poorly represented (single token per dim = single mode) | Naturally represented (flow/diffusion can model multi-modal distributions, e.g., "go around the obstacle on the left OR right") |
| Maturity / ecosystem | Most mature, simplest to implement and fine-tune (OpenVLA) | Newer; requires understanding flow-matching/diffusion training (§6.3) |

### 8.2 Generalist (Cross-Embodiment) vs. Specialist Policy

| | Generalist (trained on Open X-Embodiment) | Specialist (trained on one robot's data only) |
|---|---|---|
| Data requirements | Leverages 1M+ trajectories across 22 embodiments | Limited to whatever data exists for the target robot |
| Novel-object/instruction generalization | Strong (inherits broad visual-semantic knowledge, §3.6) | Weak — only generalizes within the training distribution |
| Performance on the SPECIFIC target robot | Often *better* than specialist due to positive transfer (§3.5) | Baseline |
| Fine-tuning needed for deployment | Usually yes — light fine-tuning on target-embodiment data | N/A — already specialist |
| Best for | New robot platforms, rapid prototyping, research | Mature, high-volume single-platform deployments where every millisecond/mm of precision is tuned |

### 8.3 Control Frequency vs. Model Size (Latency Budget)

| Approach | Effective Control Rate | Model Size Constraint |
|---|---|---|
| Direct VLM inference, no chunking (H=1) | ~5-7Hz (VLM latency-bound) | Any size — but rate is far below typical 20-50Hz target |
| Action chunking (H=8-16) | 20-50Hz (chunked execution amortizes VLM latency) | 7B-class VLMs become viable (§5.3) |
| Dual-system (Helix/GR00T) | System 1 at 100-200Hz, System 2 at 7-9Hz | Largest VLMs viable for System 2; System 1 must be small/fast by design |
| Distilled "fast policy" only (no VLM at inference) | 100s of Hz | Smallest — but loses the VLM's generalization; typically used only for a narrow, well-characterized task |

### 8.4 Dual-System vs. Single-System Architecture

| | Single-System (chunking) | Dual-System (Helix/GR00T) |
|---|---|---|
| Architectural complexity | Lower — one model, one training run | Higher — two models/components, two (possibly asynchronous) update rates |
| Reactivity to sudden environment changes | Limited within a chunk (open-loop for H steps) | High — System 1 reacts every 5-10ms regardless of System 2's update cycle |
| Best for | Tasks with relatively stable short-horizon dynamics (tabletop manipulation) | Whole-body / humanoid control, dynamic environments, safety-critical reactive behaviors |
| Training complexity | Single end-to-end objective (or chunk + action-expert loss) | Two systems may need separate training/distillation pipelines |

---

## 9. When to Use / When NOT to Use

**Use VLA / robotics foundation models when:**

- The task is **language-conditioned manipulation** ("pick up the X and put it in Y") across a
  **variety of objects/instructions**, where a generalist policy's broad knowledge provides real
  value over a hand-coded or narrowly-trained specialist policy.
- You're **prototyping across multiple robot platforms** or plan to deploy to a new platform —
  cross-embodiment pretraining (OpenVLA, RT-X) gives a strong starting point that's faster to
  fine-tune than training from scratch.
- The task has a **natural action-chunking structure** (reach, grasp, lift, place — discrete
  sub-phases) where 100-300ms of "thinking" latency per chunk is acceptable.
- You need **rapid iteration on new tasks via fine-tuning** rather than full retraining — OpenVLA
  and pi-0 are explicitly designed to be fine-tuned on a small number (tens to hundreds) of
  task-specific demonstrations.

**Do NOT use VLA / robotics foundation models when:**

- The control loop requires **hard real-time guarantees with sub-millisecond determinism** (e.g.,
  certain industrial safety interlocks) — use classical control theory (PID, MPC) for the
  innermost safety-critical loop, and reserve the VLA for higher-level task planning if at all.
- The task is **highly repetitive, single-object, and already solved by a classical/specialist
  controller** at the required precision and speed — a VLA's generalization is wasted overhead if
  there's nothing to generalize to, and the latency/compute cost (§8.3) is pure downside.
- **Safety certification requirements** demand formally verifiable behavior — current VLAs are
  end-to-end neural networks with no formal guarantees on action-space bounds beyond what's
  enforced by an external safety layer (Pitfall 10.7).
- You're evaluating **only in simulation** without a real-world validation plan — sim-to-real gap
  (Pitfall 10.5) means simulation success does not guarantee deployment success, and "when NOT to
  use" includes "not yet, until you've validated on hardware."

---

## 10. Common Pitfalls

### 10.1 BROKEN -> FIX: Single-Frame Observation Without History or Multi-View

A naive VLA wrapper feeds the model a single current-frame image from one camera, discarding
temporal context and occluded-view information.

```python
# BROKEN: single camera, single frame -- the model has no way to perceive
# velocity/motion (is the object moving toward or away?) and is blind to
# anything outside this one camera's field of view (e.g., the gripper's
# current grasp state if the wrist camera is excluded).

def get_observation_broken(robot) -> dict:
    return {
        "image": robot.get_camera_image("overhead"),   # ONE frame, ONE camera
        "instruction": robot.current_instruction,
    }
```

```python
# FIX: multi-camera (overhead + wrist) + proprioception, matching what
# production VLAs (OpenVLA, pi-0) actually condition on. Temporal context
# is handled via action CHUNKING (§3.3) rather than feeding frame history
# directly -- chunking lets the model commit to a short trajectory rather
# than re-deciding from a single ambiguous frame every step.

def get_observation_fixed(robot) -> dict:
    return {
        "images": {
            "overhead": robot.get_camera_image("overhead"),
            "wrist": robot.get_camera_image("wrist"),       # close-up gripper view
        },
        "proprioception": {
            "joint_angles": robot.get_joint_angles(),
            "gripper_state": robot.get_gripper_state(),     # open/closed/force
            "end_effector_pose": robot.get_ee_pose(),
        },
        "instruction": robot.current_instruction,
    }
```

### 10.2 Control Loop Latency Budget Blown by an Oversized Backbone

Choosing a 13B+ VLM backbone "because bigger is better" without checking that its forward-pass
latency, *divided by the action chunk size*, fits the control loop. If `forward_pass_ms /
chunk_size > control_period_ms`, the action queue (§6.4) drains faster than it refills, and the
robot **stalls waiting for the next chunk** — observable as jerky, stop-start motion. Always compute
this ratio explicitly during model selection, and prefer a smaller backbone with a larger chunk
size over a larger backbone with a smaller one, unless the larger backbone's quality gain is
validated to be worth the latency cost.

### 10.3 Discretization Bin Resolution Too Coarse for the Task

Using the default `n_bins=256` for a task requiring sub-millimeter precision (e.g., USB connector
insertion, needle threading) produces visibly jerky, imprecise motion because each action step
snaps to one of only 256 discrete positions per dimension (§6.1's ~0.4mm resolution example). For
precision tasks, either increase `n_bins` (at the cost of a larger action vocabulary and more
autoregressive steps), or switch to a continuous flow-matching/diffusion action representation
(§8.1) which has no inherent resolution limit.

### 10.4 Ignoring Proprioception ("Vision-Only" VLA)

A model conditioned only on camera images, with no joint-angle/end-effector-pose input, must infer
the robot's *current* precise state purely visually — which is often ambiguous (e.g., is the
gripper 2mm or 5mm from the object? Hard to tell from a single 2D image). Production VLAs
(OpenVLA, pi-0) explicitly include proprioception as a separate input modality (§3.4); omitting it
is a common simplification in early prototypes that causes precision failures specifically in the
final approach/grasp phase of manipulation tasks.

### 10.5 Underestimating the Sim-to-Real Gap

Training (or heavily augmenting training data) in simulation — increasingly common given
NVIDIA Isaac Sim's role in GR00T-class models — introduces a **sim-to-real gap**: visual rendering
differences (lighting, texture, reflections), physics differences (friction, contact dynamics,
cable/deformable-object behavior), and sensor-noise differences between simulation and the real
robot. A policy that achieves 95% success in simulation can drop to 40-60% on real hardware without
domain randomization (varying simulated lighting/textures/physics during training) and/or real-world
fine-tuning data. **Never report simulation-only success rates as deployment-readiness metrics.**

### 10.6 Cross-Embodiment Data Imbalance Biasing the Policy

The Open X-Embodiment corpus is not uniformly distributed across its 22 embodiments — some robot
platforms contributed orders of magnitude more trajectories than others. A model trained naively
(uniform sampling over the raw dataset) can become implicitly biased toward the over-represented
embodiments' action distributions, kinematics, and camera placements, degrading transfer to
under-represented target platforms. Production training recipes (RT-X, OpenVLA) apply
**per-embodiment data-weighting/balancing** rather than uniform sampling — verify this is in place
before fine-tuning for an under-represented target robot.

### 10.7 No Action-Space Safety Constraints

An end-to-end VLA, like any neural network, can produce **out-of-distribution outputs** for
out-of-distribution inputs — including action vectors that would command the robot to move beyond
its physical joint limits, at unsafe velocities, or into a collision. Production deployments wrap
the VLA's raw output in an **external safety layer**: hard joint-limit clamping, velocity/torque
limits, and (ideally) a collision-checking layer (e.g., via a kinematic model in a framework like
MoveIt or Isaac) that can override or reject unsafe commands *before* they reach the actuators.
**The VLA itself provides no safety guarantee** — treat its output as untrusted input to a
separate safety system, the same way you'd treat untrusted user input to an LLM-backed application
(see [Guardrails & Content Safety](../guardrails_and_content_safety/guardrails_and_content_safety.md) for the analogous
pattern in the text domain).

### 10.8 Evaluating Only on In-Distribution Tasks/Objects

Reporting success rates only on tasks/objects present in the fine-tuning data overstates real
deployment performance — the entire value proposition of VLA models (§2) is generalization to
*novel* objects and instructions. A rigorous evaluation protocol explicitly partitions held-out
**novel objects, novel instructions, and novel object-instruction combinations** (RT-2's evaluation
methodology), reporting separate success rates for each category — a model that performs well only
in-distribution has not demonstrated the generalist capability that justifies the VLA approach over
a cheaper specialist policy.

---

## 11. Technologies & Tools

| Tool / Resource | Role |
|---|---|
| **Open X-Embodiment dataset** | The standard cross-embodiment training corpus (1M+ trajectories, 22 embodiments, 527 skills); basis for RT-X, OpenVLA, Octo |
| **OpenVLA (open weights + training/fine-tuning code)** | The reference open VLA — 7B, Prismatic VLM backbone; standard base for fine-tuning research and production prototyping |
| **Pi API (Physical Intelligence, beta since 2026-10-13)** | Hosted VLA service: upload robot data, fine-tune Physical Intelligence's models, and serve cloud-hosted inference to your own robots. The managed counterpart to self-hosting OpenVLA |
| **FAST tokenizer** (`physical-intelligence/fast` on Hugging Face) | Universal FAST+ action tokenizer (DCT + BPE, trained on 1M trajectories); loaded through `transformers` `AutoProcessor` |
| **openpi** (Physical Intelligence) | Open-source code and checkpoints for pi-0, pi-0-FAST and pi-0.5, with fine-tuning recipes |
| **V-JEPA 2 / V-JEPA 2-AC** (Meta) | Open 1.2B latent world model; action-conditioned variant for model-predictive-control planning |
| **NVIDIA Cosmos** | World foundation models (Predict, Transfer, Reason) for synthetic video data and policy evaluation |
| **LeRobot (HuggingFace)** | Open-source library for robot policy training/fine-tuning/deployment, with pretrained checkpoints (including ACT, diffusion policies, and VLA integrations) and standardized dataset formats |
| **NVIDIA Isaac Sim / Isaac Lab** | Photorealistic robot simulation for synthetic data generation and sim-to-real research; underpins GR00T's data pipeline |
| **MuJoCo** | Physics simulator widely used for robot learning research, RL environments, and sim-to-real domain randomization |
| **ROS2 (Robot Operating System)** | Standard middleware for robot control software; VLA inference servers typically integrate as a ROS2 node publishing action commands |
| **MoveIt** | Motion-planning and collision-checking framework, commonly used as the external safety layer (Pitfall 10.7) wrapping a VLA's raw output |

---

## 12. Interview Questions with Answers

**Q1: What's the core architectural difference between a VLM and a VLA — is it really "just adding an action head"?**
**Short:** A VLA adds an action-output pathway to a VLM, but the hard problem is that robot actions are continuous, high-frequency, and safety-critical in ways text tokens never are.
At a high level, yes — a VLA is a VLM (vision encoder + language model backbone) with an additional output pathway that produces robot actions instead of (or in addition to) text. But the devil is in *how* that action pathway is implemented and trained: RT-2 represents actions as tokens in the *existing* text vocabulary and generates them autoregressively (zero new architecture, but limited precision and slow per-command, §6.1); pi-0 attaches a genuinely new component (a flow-matching "action expert," §6.3) trained with a different objective than the language-modeling loss. The harder problem isn't the architecture diagram — it's that robot actions are continuous, high-frequency, and safety-critical in ways that text tokens are not, which is why §3.7's latency budget and §10.7's safety layer are first-class design concerns that have no analogue in a pure VLM.

**Q2: Why does RT-2's "co-fine-tuning" on web data matter — wouldn't fine-tuning purely on robot demonstrations produce a more accurate robot policy?**
**Short:** RT-2's co-fine-tuning mixes web-scale vision-language data into the same run as robot demonstrations, preventing forgetting of general knowledge and boosting novel-skill performance 3x.
Fine-tuning purely on robot demonstrations does produce a policy that's accurate *on the demonstrated tasks*, but it tends to suffer catastrophic forgetting of the broad visual-semantic knowledge from VLM pretraining (see [Fine-Tuning](../fine_tuning/fine_tuning.md)) — the model "forgets" what an "extinct animal" looks like because robot demo data never mentions extinct animals. RT-2's co-fine-tuning mixes the original web-scale vision-language data into the *same* fine-tuning run as robot data, acting as a regularizer that preserves general knowledge while still teaching the action-token "language." The 3x improvement on emergent/novel-skill evaluations (§7) is the direct empirical payoff of this regularization — it's the mechanism, not just "more data is better."

**Q3: A robot needs 50Hz control, but your VLA's forward pass takes 150ms. Isn't that fundamentally incompatible?**
**Short:** Action chunking decouples VLM thinking rate from robot acting rate by producing many future actions per forward pass, amortizing the 150ms latency across all of them.
Not if you decouple the VLM's *thinking rate* from the robot's *acting rate* via action chunking (§3.3, §5.3): the 150ms forward pass produces a *chunk* of, say, 16 future actions (16 x 20ms = 320ms of execution time) in one pass. The robot executes that chunk at 50Hz while the *next* chunk is computed in parallel/pipelined — so the achieved control rate is 50Hz (limited by execution, not VLM latency), and the 150ms VLM latency is amortized across 16 actions (effectively ~9.4ms of "VLM cost" per action). The tradeoff is that for `H` steps, the robot is executing somewhat open-loop (committed to a plan made `H` steps ago) — dual-system architectures (§5.4, Q4) address this by adding a fast reactive layer on top.

**Q4: What problem does a "dual-system" architecture (Helix, GR00T) solve that action chunking alone doesn't?**
**Short:** A dual-system architecture adds a fast 100-200Hz reactive layer reading current sensor state every tick, letting the robot react to sudden change within a chunk instead of waiting.
Action chunking amortizes VLM latency but means the robot executes `H` actions somewhat open-loop — if the environment changes mid-chunk (an object slips, a person walks into the workspace), the robot won't react until the next chunk is computed, up to `H` control-periods later (e.g., 16 x 20ms = 320ms). A dual-system architecture adds a **fast reactive layer (System 1, 100-200Hz)** that consumes the *current* sensor state every control tick, regardless of System 2's (the slow VLM's) update cycle — so the robot can react to sudden changes within a few milliseconds while System 2 continues updating the higher-level task/goal representation on its own slower schedule. It's the same orchestrator/fast-worker split used in [Agentic Workflow Patterns](../agentic_workflow_patterns/agentic_workflow_patterns.md), applied to the control-frequency mismatch rather than to LLM-tool-call latency.

**Q5: Why did OpenVLA (7B) outperform RT-2-X (55B) on generalization benchmarks despite being ~8x smaller — doesn't that contradict scaling laws?**
**Short:** OpenVLA beat a much larger RT-2-X because curated dual-encoder architecture and balanced training data can dominate raw parameter count in robotics foundation models.
It doesn't contradict scaling laws so much as highlight that **for this domain, data composition and architecture choices can dominate raw parameter count within the ranges tested**. OpenVLA used a different (Prismatic) VLM backbone with dual vision encoders (DINOv2 + SigLIP, which capture complementary visual features — DINOv2's self-supervised features are known to transfer well to spatial/geometric tasks), and was trained on a curated 970K-trajectory subset of Open X-Embodiment with deliberate per-embodiment balancing (avoiding Pitfall 10.6). The lesson for an interview isn't "smaller is always better" — it's that **robotics foundation models are still in a regime where data curation and architectural choices for the *visual* encoder produce larger marginal gains than scaling the *language* backbone**, unlike pure-text LLMs where scaling the backbone has historically dominated.

**Q6: Walk through what happens, end to end, when you give a VLA the instruction "pick up the red mug."**
**Short:** Given an instruction, a VLA's vision and text tokens fuse into a hidden state that decodes into a chunk of future actions, passed through a safety layer before execution.
First, the vision encoder(s) process the camera image(s) into visual tokens; the text "pick up the red mug" is tokenized normally. Both feed into the VLM backbone, which — having inherited broad visual-semantic grounding from pretraining (and, per [Vision-Language Models](../vision_language_models/vision_language_models.md), potentially using a Grounding-DINO/SAM-style front-end to explicitly localize "the red mug" as a bounding box/mask) — produces a hidden-state representation combining "what I see," "what I'm asked to do," and (via proprioception input) "where my gripper currently is." This hidden state is decoded into an action chunk — either as a sequence of discretized tokens (RT-2/OpenVLA, §6.1) or via a flow-matching action expert (pi-0, §6.3) — representing, e.g., 16 future timesteps of end-effector pose deltas and gripper commands that move toward and grasp the mug. The action chunk passes through an external safety layer (joint limits, collision checks, Pitfall 10.7) before being sent to the robot's low-level controller, which executes it at 20-50Hz while the VLA computes the next chunk.

**Q7: What's the precision tradeoff of discretized action tokens, concretely — when does it actually matter?**
**Short:** Standard 256-bin action discretization gives roughly 0.4mm resolution, fine for pick-and-place but too coarse for sub-millimeter precision insertion tasks.
With the standard 256-bin discretization over a typical ±5cm end-effector delta range (§6.1), each bin represents ~0.4mm. For tasks like "pick up a mug" or "open a drawer," 0.4mm resolution is far finer than the task requires — the mug doesn't care if the gripper is 0.4mm off. It matters for **precision insertion/assembly tasks** — connecting a USB plug, threading a bolt, inserting a key into a lock — where the tolerance between success and failure can be sub-millimeter. For those tasks, either increase `n_bins` (more autoregressive steps per command, §6.1) or use a continuous action representation (flow-matching/diffusion, §8.1) which has no inherent quantization. The interview-relevant point: **the precision cost of discretization is task-dependent, and "256 bins" is a default, not a universal constant** — always check it against the target task's tolerance.

**Q8: How does Open X-Embodiment's cross-embodiment training actually produce "positive transfer" — intuitively, why would training on a different robot's data help THIS robot?**
**Short:** Cross-embodiment training helps because most of what a manipulation policy learns is embodiment-agnostic visual and task structure rather than robot-specific kinematics.
The mechanism is that a large fraction of what a manipulation policy needs to learn — "how does a gripper's appearance/position change as it approaches an object," "what does successful grasping look like visually," "how does a scene change as a task progresses" — is **embodiment-agnostic visual and task structure**, not embodiment-specific kinematics. Training across 22 embodiments exposes the model to far more variation in *that* shared structure than any single embodiment's dataset could provide, acting similarly to data augmentation: the model learns more robust, generalizable visual-task representations, which then transfer back to any specific embodiment (including ones with relatively little of their own data) better than a model that only ever saw that one embodiment's narrower data distribution.

**Q9: If you were choosing between OpenVLA and pi-0 for a new manipulation task, what questions would you ask first?**
**Short:** Choosing between OpenVLA and pi-0 comes down to the task's precision requirement, since pi-0's flow-matching action expert avoids OpenVLA's tokenized-action discretization error.
First, what's the task's precision requirement (§8.1) — if it's a coarse pick-and-place, OpenVLA's discretized tokens are simpler to deploy and fine-tune (mature, open, well-documented); if it involves fine manipulation/insertion, pi-0's flow-matching action expert avoids discretization error. Second, what's the control-frequency requirement and is action chunking sufficient, or do you need pi-0.5-style long-horizon autonomy with potentially a dual-system extension? Third, what's the available fine-tuning data — both are designed for fine-tuning on relatively small task-specific datasets, but verify each model's published fine-tuning recipes match your data scale (tens vs. hundreds of demonstrations). Fourth — and often decisive in practice — what's the team's familiarity and the available tooling/community support (OpenVLA's fully-open status and LeRobot integration make it the lower-friction starting point for most teams as of 2026).

**Q10: What does "the robot collaborating with another robot using the same model checkpoint" (Figure Helix) actually demonstrate technically?**
**Short:** Two robots driven by the same VLA checkpoint with no fine-tuning demonstrates the System 2 representation captures shared task state rather than one robot's specific next action.
It demonstrates that the dual-system architecture's System 2 (the VLM doing scene/task understanding) produces a representation general enough that **the same weights, with no robot-specific fine-tuning, can drive two physically distinct control contexts** (two robots with different roles in a shared task) — each robot's System 1 consumes its own proprioception/vision and the shared System 2 understanding to produce role-appropriate actions. Technically, this is a strong signal that the System 2 representation has learned something like "shared task state" rather than "this specific robot's next action," which is the generalization property the whole VLA research program is aiming for — analogous to how a single LLM can play different roles in a [multi-agent system](../multi_agent_systems/multi_agent_systems.md) via different prompts/contexts without retraining.

**Q11: Your team trained a VLA in simulation and it achieves 95% success in Isaac Sim. What do you tell leadership before they greenlight real-hardware deployment?**
**Short:** A 95% simulation success rate isn't deployment-ready evidence, since the sim-to-real gap routinely causes 30-50-plus point drops without domain randomization and real evaluation.
That 95% simulation success is necessary but nowhere near sufficient evidence of deployment-readiness (Pitfall 10.5) — the sim-to-real gap (rendering differences, contact-physics differences, sensor noise) routinely causes 30-50+ percentage-point drops on real hardware for policies trained without domain randomization. Before greenlighting: confirm the training pipeline used domain randomization (varied lighting, textures, physics parameters during simulated training) specifically to reduce this gap; run a real-hardware evaluation on a held-out set of real-world trials (not just simulation) as the actual go/no-go metric; and budget for a real-world fine-tuning pass using a modest amount of real teleop data, which is standard practice even for simulation-heavy pipelines like GR00T's.

**Q12: Why is proprioception input necessary if the cameras can already see the robot's gripper?**
**Short:** Proprioception gives exact, noise-free joint and pose data that vision alone can't match due to depth ambiguity and occlusion, critical during the final grasp phase.
Vision alone often can't resolve the robot's *precise* current state — depth ambiguity in 2D images, occlusion of the gripper by the object it's grasping, and the simple fact that joint encoders provide exact, noise-free angle measurements that visual estimation cannot match. Proprioception (joint angles, end-effector pose, gripper force/state) gives the model ground-truth "where am I right now" information that complements vision's "what does the world look like" information — particularly critical in the final approach/grasp phase of manipulation (Pitfall 10.4), where millimeter-scale positioning matters and vision-only estimation error is largest relative to the task tolerance.

**Q13: How would you debug a VLA policy that works well on a stationary tabletop but fails when the object is moving (e.g., on a conveyor)?**
**Short:** A VLA that fails on moving objects but works on stationary ones likely suffers open-loop chunking latency, fixed by shrinking chunk size or adding a dual-system reactive layer.
Start by checking whether the failure is a **chunking/latency issue** (§5.3, §10.2): if the action chunk is computed from a single observation and executed open-loop for `H` steps, a moving object will have moved by the time later actions in the chunk execute — reducing `H` (smaller chunks, more frequent VLM calls) trades latency-amortization for reactivity. If reducing `H` doesn't fully fix it, consider whether the architecture needs a dual-system upgrade (§5.4) — System 1's high-frequency loop can track the moving object's *current* position even if System 2's task-level plan ("pick up the object on the conveyor") was set less frequently. Finally, verify the training data itself includes moving-object demonstrations — if the model was only trained on stationary-object data, no amount of architectural tuning will produce a behavior it never learned.

**Q14: What's the relationship between VLA action chunking (§3.3) and the action-chunking transformer (ACT) — is ACT a specific model or a general technique?**
**Short:** ACT is a specific named model and training recipe for bimanual manipulation, while action chunking is the now-general technique of predicting many future actions per pass.
ACT (Action Chunking Transformer) originated as a specific model/training recipe (predict a chunk of future actions via a transformer with a CVAE-style latent, trained on teleoperated demonstrations) for bimanual manipulation, but "action chunking" as a *technique* — predicting `H` future actions in one forward pass rather than one — has since been adopted broadly across the VLA field (RT-2, OpenVLA, pi-0 all use some form of chunked output) because it directly addresses the control-frequency/VLM-latency mismatch (§3.7) regardless of the specific backbone. In an interview, it's useful to distinguish "ACT" (a specific named model/paper) from "action chunking" (the now-general architectural pattern it popularized).

**Q15: Why might a VLA trained primarily on Open X-Embodiment data underperform on a brand-new robot embodiment with a very different gripper (e.g., a suction gripper vs. a parallel-jaw gripper)?**
**Short:** A VLA pretrained mostly on parallel-jaw grippers transfers scene and task understanding to a new suction-gripper robot but not the gripper-specific grasping behavior.
Cross-embodiment training provides positive transfer for *shared* structure (visual scene understanding, task semantics, general arm kinematics) but the gripper-object interaction — how grasping actually looks and what action sequence produces a successful grasp — differs substantially between a parallel-jaw gripper (close fingers around object) and a suction gripper (approach and activate vacuum at contact). If Open X-Embodiment's gripper-type distribution is dominated by parallel-jaw grippers (a real instance of Pitfall 10.6's data imbalance), the pretrained policy's "grasping" behavior will be biased toward parallel-jaw-style actions, and fine-tuning on the new embodiment's own (likely much smaller) suction-gripper dataset becomes essential — cross-embodiment pretraining gives a head start on the *non-gripper* aspects of the task, not a free pass on gripper-specific behavior.

**Q16: From a systems-design perspective, where does a VLA inference server fit in a robot's software stack, and what are the key SLAs?**
**Short:** A VLA inference server's key SLAs are bounded p99 forward-pass latency relative to chunk size and an even tighter-latency safety layer that gates every action.
The VLA inference server is typically a ROS2 node (or equivalent) that subscribes to camera/proprioception topics, runs the model (on a GPU, often co-located with or networked closely to the robot given latency sensitivity), and publishes action-chunk messages consumed by the low-level controller. Key SLAs mirror §3.7 and §8.3: **p99 forward-pass latency** must be bounded relative to the chunk size and control period (a single slow inference shouldn't stall the action queue — Pitfall 10.2), and the **safety layer** (Pitfall 10.7, often a separate node/process) must have a tighter latency bound than the VLA itself, since it gates every action regardless of VLA latency. Unlike a typical LLM-serving SLA (p50/p99 in seconds is often fine for chat), VLA serving SLAs are in the tens-of-milliseconds range, closer to real-time systems than to typical [LLM deployment](../deployment_and_mlops/deployment_and_mlops.md) SLAs.

**Q17: Why does per-step action binning get worse as control frequency rises, and how does FAST fix it?**
**Short:** At high control rates consecutive per-step bins are nearly identical, so next-token loss is trivially low; FAST tokenizes DCT coefficients of the whole chunk, so each token carries new information.
With RT-2/OpenVLA-style binning, each token is one bin of one action dimension at one timestep. At 50 Hz the arm barely moves between steps, so each token almost equals the previous one, the model can minimize next-token loss by copying, and training learns little about the actual motion; Physical Intelligence found naive tokenization fails on high-frequency dexterous tasks for this reason. FAST (January 2025) applies a discrete cosine transform over time to each normalized dimension of the chunk, scales and rounds the coefficients so most high-frequency ones become zero, flattens low frequencies first, and compresses the result with BPE, so a 50-step chunk becomes tens of informative tokens instead of 350 redundant ones. With the pi-0 backbone, pi-0-FAST matched the diffusion pi-0 while cutting training time by up to 5x, and FAST+, trained on 1M real trajectories, works across robots. The trade-off is inference: decoding stays autoregressive, and pi-0-FAST took about twice as long as flow-matching pi-0 on the same task, so use FAST as a training signal or where latency allows, and a flow-matching expert where the control loop is tight.

**Q18: What goes wrong at the boundary between two action chunks, and how does real-time chunking fix it?**
**Short:** The next chunk is planned from an observation one inference delay old, so naive switching jerks the arm; real-time chunking freezes the actions that will run during inference and inpaints the rest to match.
If inference takes d control steps, the robot keeps executing the old chunk while the new one is computed, and the new chunk was planned from a stale observation, so its first actions can disagree with where the old chunk actually took the arm. Switching at the boundary produces a jump; pausing until inference finishes adds a stall every chunk; averaging the two chunks (temporal ensembling) can blend two different strategies into a third, invalid one, such as passing between two grasp points. Real-time chunking (Black, Galliker and Levine, June 2025) treats the new chunk as inpainting during flow-matching sampling: the first d actions are frozen to what will certainly be executed, the overlap after them is guided toward the old chunk with a decaying weight, and the tail is free. It needs no retraining, works with any flow or diffusion policy, and stayed robust as delay grew on 12 dynamic simulated tasks and 6 real bimanual tasks including lighting a match. Measure your p99 inference delay in control steps and set d from it, not from the p50.

**Q19: How do you apply reinforcement learning to a VLA on real hardware without on-policy PPO?**
**Short:** Train a value function on demonstrations, autonomous episodes and human corrections, then condition the VLA on each action's advantage and ask for high-advantage actions at deployment, as in Recap for pi*0.6.
On-policy RL needs fresh rollouts after every update, which is slow, wears hardware and is unsafe on a real robot, while pure imitation caps the policy at its demonstrator. Physical Intelligence's Recap (November 2025) is off-policy and supervised in form: collect demonstrations, deploy the policy and log its own episodes plus teleoperated corrections when it fails, train a value function that predicts task progress, compute each action's advantage as the change in predicted value, and train the VLA on all of the data with the advantage as an extra input; at deployment, condition on high advantage. Bad actions stay in the training set and teach the model what not to do, rather than being filtered out. The resulting pi*0.6 more than doubled throughput and cut failure rates by 2x or more on espresso making, laundry folding and box assembly, running for hours, including 5:30am to 11:30pm on espresso. The practical lesson is that the expensive part is the data loop (deploy, log, correct, relabel), not the optimizer, so build that logging and correction tooling before choosing an RL algorithm.

---

## 13. Best Practices

1. **Always compute the latency-budget ratio (forward-pass time / chunk size vs. control period)
   before selecting a backbone size** — a model that's "better" on offline benchmarks but blows the
   control loop (Pitfall 10.2) is worse in deployment than a smaller model that fits the budget.
2. **Start from an open cross-embodiment checkpoint (OpenVLA, Octo) and fine-tune**, rather than
   training from scratch — positive transfer from cross-embodiment pretraining (§3.5) is
   well-established and dramatically reduces the data you need to collect.
3. **Include multi-camera observations and proprioception** in every production VLA — single-frame,
   vision-only setups (Pitfall 10.1, 10.4) are a common source of precision failures.
4. **Match the action representation to the task's precision requirements** — discretized tokens
   (simple, mature) for coarse pick-and-place; flow-matching/diffusion (no quantization) for
   precision insertion/assembly (§8.1).
5. **Never deploy a raw VLA output directly to actuators** — wrap it in an external safety layer
   (joint limits, velocity limits, collision checking, Pitfall 10.7) regardless of how well-trained
   the model is.
6. **Evaluate on held-out novel objects/instructions/combinations separately from in-distribution
   tasks** (Pitfall 10.8) — in-distribution success rate alone does not validate the generalist
   value proposition.
7. **If training involves simulation, use domain randomization and budget for real-world
   fine-tuning** — simulation-only success rates (Pitfall 10.5) are not deployment metrics.
8. **Check per-embodiment data balance before fine-tuning for an under-represented target
   platform** (Pitfall 10.6) — naive uniform sampling over Open X-Embodiment can bias the policy.
9. **For dynamic environments (moving objects, humans in the workspace), evaluate whether action
   chunking alone is sufficient or whether a dual-system architecture (§5.4) is needed** for
   adequate reactivity.
10. **Treat the VLA inference server as a real-time-adjacent system in your SLA design** (p99
    latency bounds, not just p50/throughput) — the operational mindset is closer to robotics/control
    systems than to typical LLM-serving deployments.

---

## 14. Case Study: Deploying an OpenVLA/pi-0-Style Policy on a Warehouse Pick-and-Place Manipulator

### Scenario

A warehouse automation company wants to deploy a generalist VLA-based policy on a 7-DOF robot arm
to pick varied SKUs (different shapes, sizes, packaging) from a bin and place them onto a conveyor.
Requirements: **control loop at 30Hz**, **p99 pick success rate >= 90%** across a catalog of 2,000+
SKUs (most never seen during training), and a **hard safety requirement**: the arm must never exceed
its rated joint velocity/torque limits, verified independently of the model.

### Step 1 — Architecture Selection

The team selects an OpenVLA-7B checkpoint, fine-tuned on ~300 teleoperated demonstrations covering
~50 representative SKUs spanning the size/shape/material distribution of the full 2,000-SKU
catalog (relying on cross-embodiment pretraining + fine-tuning generalization, §3.5, rather than
attempting to collect demonstrations for all 2,000 SKUs).

```python
# Latency budget check (Pitfall 10.2), BEFORE committing to the 7B backbone:
forward_pass_ms = 180          # measured p50 on target GPU (A10)
control_hz = 30
control_period_ms = 1000 / control_hz   # 33.3ms
chunk_size = 12                          # H=12 actions per VLM forward pass

vlm_cost_per_action_ms = forward_pass_ms / chunk_size   # 15ms
assert vlm_cost_per_action_ms < control_period_ms       # 15ms < 33.3ms -- OK, with margin
```

### Step 2 — BROKEN: Trusting Raw Model Output Directly to the Controller

```python
# BROKEN: directly forwards the VLA's predicted action chunk to the robot
# controller with no validation. Works fine for in-distribution SKUs, but
# for a small fraction of NOVEL SKUs (unusual shapes/sizes not well
# represented in the 50-SKU fine-tuning set), the model occasionally
# predicts an end-effector pose delta that would drive the arm INTO the
# bin wall or exceed a joint's rated velocity for that pose.

def control_loop_broken(vla_model, robot):
    obs = robot.get_observation()
    action_chunk = vla_model.predict_action_chunk(obs)
    for action in action_chunk:
        robot.send_command(action)  # NO validation -- directly to hardware
```

Pilot deployment on a sample of 200 novel SKUs: **2 incidents** of the arm contacting the bin wall
at above-rated velocity, triggering an emergency stop and (in one case) minor gripper damage.

### Step 3 — FIX: External Safety Layer with Joint-Limit and Collision Checking

```python
@dataclass
class SafetyLayer:
    """Validates VLA-predicted actions BEFORE sending to the controller.
    Implements Pitfall 10.7's recommendation: the VLA's output is UNTRUSTED
    input to this layer, not a command with inherent guarantees.
    """
    joint_velocity_limits: dict       # per-joint rated max velocity
    joint_position_limits: dict       # per-joint min/max angle
    workspace_bounds: "BoundingBox"   # safe end-effector workspace (excludes bin walls)
    kinematic_model: "RobotKinematics"  # forward kinematics for collision checks

    def validate(self, current_state, proposed_action) -> tuple[bool, "Action"]:
        next_state = self.kinematic_model.apply(current_state, proposed_action)

        # Check 1: joint velocity limits
        for joint, vel in next_state.joint_velocities.items():
            if abs(vel) > self.joint_velocity_limits[joint]:
                proposed_action = self._clamp_velocity(proposed_action, joint)

        # Check 2: joint position limits
        for joint, pos in next_state.joint_positions.items():
            lo, hi = self.joint_position_limits[joint]
            if not (lo <= pos <= hi):
                return False, None   # reject -- do not execute this action

        # Check 3: end-effector workspace / collision bounds (bin walls, etc.)
        ee_pose = self.kinematic_model.end_effector_pose(next_state)
        if not self.workspace_bounds.contains(ee_pose):
            return False, None       # reject

        return True, proposed_action


def control_loop_fixed(vla_model, robot, safety: SafetyLayer):
    obs = robot.get_observation()
    action_chunk = vla_model.predict_action_chunk(obs)
    for action in action_chunk:
        current_state = robot.get_state()
        ok, safe_action = safety.validate(current_state, action)
        if not ok:
            robot.hold_position()   # safe fallback: stop, don't guess
            break                    # discard rest of chunk; re-plan next cycle
        robot.send_command(safe_action)
```

### Production Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    cam(["Cameras +<br/>Proprioception"]) --> openvla["OpenVLA-7B<br/>(fine-tuned,<br/>chunk_size=12)"]
    openvla --> safety["Safety Layer<br/>- joint limits<br/>- workspace bounds<br/>- collision check"]
    safety -->|"validated"| ctrl["Robot Controller<br/>(30Hz)"]
    safety -->|"rejected"| hold["hold_position()<br/>+ re-plan"]

    class cam io
    class openvla base
    class safety mathOp
    class ctrl train
    class hold lossN
```

### Results

| Configuration | Pick success (50 fine-tuned SKUs) | Pick success (200 novel SKUs) | Safety incidents (200-SKU pilot) |
|---|---|---|---|
| BROKEN (no safety layer) | 96% | 89% | 2 |
| FIX (safety layer, reject + hold + re-plan) | 96% | 87% | 0 |

The safety layer cost **~2 percentage points** of novel-SKU success rate (some borderline-valid
actions get conservatively rejected) in exchange for **eliminating both safety incidents** — an
explicitly acceptable tradeoff given the hard safety requirement. The team additionally logs every
rejected action for offline analysis: if certain SKU shapes trigger rejections disproportionately,
those become candidates for additional fine-tuning demonstrations.

### Embedded Q&A

**Why "hold_position() and re-plan" instead of having the safety layer compute a corrected, safe alternative action itself?**
Computing a corrected action would require the safety layer to have its own notion of "what the task is trying to achieve" — which is exactly the VLA's job, and duplicating it in the safety layer reintroduces the complexity the VLA was meant to handle. Holding position is a *safe, simple, model-independent* fallback that buys time for the next VLA inference cycle (15ms in this config) to produce a fresh action chunk from the now-current (post-hold) state — the cost is one wasted control cycle, not a safety risk.

**The fine-tuning set has 50 SKUs but the catalog has 2,000 — how do you decide WHICH 50 to use?**
Sample to cover the *distribution* of relevant variation (size, shape category, surface material/friction, packaging type) across the full catalog, not just the most common SKUs — the goal is for the 50 demonstrations to span the feature space the model needs to generalize across, similar in spirit to how Open X-Embodiment's value comes from *diversity* of embodiments rather than volume on any one. The safety-layer rejection logs (Step 3) provide a feedback loop: SKUs whose shapes correlate with rejections are strong candidates for the *next* round of fine-tuning data collection.

**If the safety layer rejects an action and the robot holds position, could the robot get permanently "stuck" repeatedly proposing the same unsafe action?**
Yes, in principle — if the VLA's policy deterministically proposes the same rejected action given the same (held) state, it could loop. Production implementations guard against this with a rejection counter per task attempt: after N consecutive rejections (e.g., N=3), the system escalates — falling back to a conservative scripted recovery behavior (e.g., retract to a known-safe pose and flag the bin for human review) rather than holding indefinitely. This is the same "don't trust the model to self-correct out of a bad loop" principle as agent-loop guards in [Agent Reliability](../agents_and_tool_use/agent_reliability.md).

---

## Related

- [Vision-Language Models](../vision_language_models/vision_language_models.md) — the VLM backbones (CLIP, SigLIP, DINOv2) and visual-grounding techniques (Grounding DINO, SAM) that every VLA in this module builds on
- [Diffusion Language Models](../diffusion_language_models/diffusion_language_models.md) — the other major Phase 6 "new generation paradigm" module; pi-0's flow-matching action expert (§6.3) shares mathematical lineage with diffusion
- [World Models](world_models.md) — deep dive: imagination-trained agents, interactive video world models, JEPA latent models, driving world models, and world models as simulators for robot policies
- [Multimodal Models](../multimodal_models/multimodal_models.md) — broader multimodal architecture context
- [Small Language Models & Edge AI](../small_language_models_and_edge_ai/small_language_models_and_edge_ai.md) — on-device/on-robot inference constraints relevant to System 1 in dual-system architectures
- [Alignment & RLHF — GRPO and RLVR](../alignment_and_rlhf/grpo_and_rlvr.md) — contrasts classic robotics RL formulations with LLM-style RL
- [Agentic Workflow Patterns](../agentic_workflow_patterns/agentic_workflow_patterns.md) — the orchestrator/fast-worker pattern that dual-system VLA architectures mirror
- [Guardrails & Content Safety](../guardrails_and_content_safety/guardrails_and_content_safety.md) — the text-domain analogue of the external safety-layer pattern in §10.7/§14
