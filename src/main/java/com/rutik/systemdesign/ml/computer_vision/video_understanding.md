# Video Understanding - Deep Dive

> Paper numbers (I3D, SlowFast, VideoMAE, ActionFormer, V-JEPA 2), dataset sizes, the TorchCodec and `transformers` APIs and the Gemini API video token rates were checked against the papers, official docs and repositories on 2026-12-06.

Parent module: [Computer Vision](computer_vision.md). The parent covers image classification, detection and segmentation on single frames. This file adds the time axis: how models see motion, how frame sampling sets both the accuracy and the cost, and how to find when an action starts and ends. Image transformers and CLIP are in [vision_transformers.md](vision_transformers.md). Masked and joint-embedding pretraining for images is in [self_supervised_vision.md](self_supervised_vision.md). SAM 2's video mask tracking is in [open_vocabulary_and_vision_foundation.md](open_vocabulary_and_vision_foundation.md).

---

## 1. Concept Overview

A video is a stack of frames, shape `(T, C, H, W)`. Video understanding asks questions that a single frame cannot answer: is the person opening or closing the door, when did the fall start, what happens next. The main tasks are:

| Task | Input | Output | Standard benchmark |
|------|-------|--------|--------------------|
| Action recognition | A trimmed clip | One label per clip | Kinetics-400, Something-Something V2 |
| Temporal action localization | An untrimmed video | Start time, end time, label for each action | THUMOS14, ActivityNet |
| Spatio-temporal action detection | A video | A box per person per keyframe, with action labels | AVA |
| Video object tracking and segmentation | A video plus a prompt | A mask or box per frame | DAVIS, SA-V |
| Action anticipation | A video up to time t | The next action | Epic-Kitchens-100 |
| Video-language tasks | A video plus text | An answer, a caption or a retrieved clip | MSR-VTT, PerceptionTest |

Four model families carry most of the field. **2D CNN plus temporal pooling** runs an image model on a few frames and averages. **Two-stream networks** add a second network on optical flow to see motion. **3D CNNs** (C3D, I3D, R(2+1)D, SlowFast) convolve over time as well as space. **Video transformers** (TimeSformer, ViViT, MViT) attend across space and time, and are now usually pretrained with masked or joint-embedding objectives (VideoMAE, V-JEPA 2).

One decision runs through all of them: **which frames you feed the model**. A 10-second Kinetics clip at 30 fps has 300 frames. Models see 8 to 64 of them. The sampling rule sets the compute cost, the motion the model can see, and a contract between training and inference that silently breaks if the two sides differ.

---

## 2. Intuition

**One-line analogy:** an image model reads one page of a flip book. A video model flips the pages, and the story is in how the drawing changes from page to page, not in any single page.

**Mental model:** split the signal into **appearance** (what is in the frame: a pool, a guitar, a horse) and **motion** (how things move: up versus down, toward versus away). Many Kinetics classes are mostly appearance. "Playing guitar" is clear from one frame. Something-Something V2 was built so that appearance does not help: "pushing something from left to right" and "pushing something from right to left" contain the same objects, and only the motion separates them. A model that scores well on Kinetics and badly on Something-Something V2 has learned appearance, not motion.

**Why it matters:** video is the largest share of internet traffic and of camera data in factories, stores, vehicles and hospitals. The tasks people pay for (safety alerts, sports highlights, content moderation, video search) need time.

**Key insight:** video is very redundant. Neighbouring frames at 30 fps are almost identical. That redundancy is why sparse sampling works (8 frames carry most of the information of 300), and why VideoMAE can hide 90% of the input and still learn. It also means compute spent on dense frames is mostly spent on repeats.

---

## 3. Core Principles

**Temporal receptive field.** A model can only reason about motion that spans the frames it sees. Eight frames sampled from a 10-second clip are about 1.25 seconds apart. A fast motion (a punch, a slip) can fall between two samples. Eight consecutive frames at 30 fps span 0.27 seconds and miss the start and end of a slow action. The sampling rule is a receptive field choice.

**The sampling contract.** The training sampler and the inference sampler must match in frame count, stride in seconds and resolution. A model trained on 16 frames spread over the whole clip learns a different temporal scale from one tested on 16 consecutive frames. Nothing errors. Accuracy just drops.

**Factorisation saves compute.** Joint space-time operators (a full 3D kernel, full attention over all space-time tokens) cost the most. Splitting them into a spatial part and a temporal part, as R(2+1)D does for convolutions and TimeSformer does for attention, cuts cost a lot with little or no accuracy loss.

**Inflation reuses image pretraining.** I3D showed that a 2D ImageNet filter of size `k x k` can become a 3D filter of size `t x k x k` by repeating it `t` times along time and dividing by `t`. On a video of a still image, the inflated network gives the same output as the original 2D network, so the image weights are a valid starting point.

**Two rates for two signals.** SlowFast runs a slow pathway at a low frame rate with many channels for appearance, and a fast pathway at a frame rate `alpha` times higher with a fraction `beta` of the channels for motion. The paper uses `alpha = 8` and `beta = 1/8`. Appearance changes slowly and needs capacity. Motion changes fast and needs temporal resolution.

**Decoding is part of the model's cost.** Compressed video must be decoded before the GPU sees a pixel. Seeking to a frame means decoding from the previous keyframe. A training pipeline can be CPU-bound on decode while the GPU waits, so frame sampling is also an I/O decision.

**Localization is detection in one dimension.** Temporal action localization predicts `(start, end, class)` segments. The same tools as 2D detection apply in 1D: proposals or anchor-free regression, IoU measured in time (tIoU), and non-maximum suppression over segments.

---

## 4. Types / Architectures / Strategies

### A. 2D CNN plus temporal pooling (late fusion, TSN)

Run a pretrained image network on each sampled frame, then average the per-frame scores or features. **Temporal Segment Networks (TSN)** made this the standard sparse baseline: split the video into `K` equal segments, sample one frame at random from each during training, and average the segment scores. The original paper used `K = 3`. This is cheap and uses image pretraining fully, but it cannot tell "opening" from "closing", because averaging throws away order.

**Temporal Shift Module (TSM)** keeps the 2D cost and adds some temporal modelling by shifting a fraction of channels one step forward or backward in time inside each block, so each frame's features mix with its neighbours at zero extra FLOPs.

### B. Two-stream networks

Simonyan and Zisserman (2014) used two networks. The spatial stream sees one RGB frame. The temporal stream sees a stack of optical flow fields (horizontal and vertical displacement per pixel) from 10 consecutive frames, so 20 input channels. Scores are fused at the end. Flow gives the network motion directly, and the temporal stream was often the stronger of the two. The cost is computing optical flow, which is expensive and done offline in most two-stream pipelines.

### C. 3D CNNs: C3D, I3D, R(2+1)D, SlowFast, X3D

| Model | Year | Idea | What it fixed |
|-------|------|------|---------------|
| C3D | 2015 | Plain `3 x 3 x 3` convolutions over 16-frame clips | First generic 3D feature extractor |
| I3D | 2017 | Inflate ImageNet Inception filters to 3D, two streams (RGB and flow) | 3D nets could start from image weights; introduced Kinetics |
| R(2+1)D | 2018 | Split each `t x k x k` kernel into a `1 x k x k` spatial and a `t x 1 x 1` temporal conv | Fewer parameters, an extra nonlinearity, easier optimisation |
| SlowFast | 2019 | A slow, wide pathway plus a fast, thin pathway with lateral links | Motion and appearance at their own rates |
| X3D | 2020 | Grow a tiny network step by step along time, space, width and depth | Strong accuracy per FLOP for edge budgets |

Reported numbers to know: Two-Stream I3D pretrained on ImageNet and Kinetics reached 98.0% on UCF-101 and 80.7% on HMDB-51. SlowFast 16x8 with a ResNet-101 and non-local blocks reached 79.8% top-1 on Kinetics-400 with no ImageNet pretraining, and the paper reports that pretrained and from-scratch versions perform within about 0.3%.

### D. Video transformers: TimeSformer, ViViT, MViT

A ViT splits an image into `16 x 16` patches. A video transformer does the same on each frame, or cuts **tubelets** that span several frames (ViViT's tubelet embedding, for example `2 x 16 x 16`). The problem is token count. Eight frames of `224 x 224` with `16 x 16` patches are `8 x 196 = 1,568` tokens, and full attention over them costs `1,568^2`, about 2.46 million pairs per layer per head.

**TimeSformer** (Bertasius et al., 2021) compared several attention layouts and found that **divided space-time attention** works best: each block first attends over time (each patch to the same patch position in the other frames), then over space (each patch to the other patches in its own frame). That is `T + N` comparisons per token instead of `T x N`. The paper reports that divided attention is both cheaper and more accurate than joint space-time attention. **ViViT** (Arnab et al., 2021) tested four factorisations, including a factorised encoder that runs a spatial transformer per frame and then a temporal transformer over the per-frame outputs. **MViT** builds a feature pyramid inside the transformer, starting with many small tokens and few channels, and pooling to fewer tokens with more channels in deeper stages.

### E. Self-supervised video pretraining: VideoMAE and V-JEPA 2

**VideoMAE** (Tong et al., NeurIPS 2022) applies masked autoencoding to video. Because neighbouring frames are near copies, it masks 90% to 95% of tubelets, far more than the 75% image MAE uses. It uses **tube masking**: the same spatial positions are masked in every frame, so the model cannot copy a hidden patch from the next frame. In the paper's ablation on a 16-frame ViT-B on Kinetics-400, tube masking at 90% reaches 80.0% top-1, against 79.5% for random masking at 90%. The encoder only processes the visible tokens, so pretraining is cheap per step.

**V-JEPA 2** (Meta, June 2025) predicts the **embeddings** of masked regions instead of their pixels. It was pretrained on more than 1 million hours of video plus 1 million images, with an encoder of up to 1B parameters, and reports 77.3% top-1 on Something-Something V2 and 39.7 recall@5 on Epic-Kitchens-100 action anticipation. An action-conditioned version, V-JEPA 2-AC, trained on under 62 hours of robot video, plans pick-and-place on robot arms zero-shot. See [self_supervised_vision.md](self_supervised_vision.md) for the JEPA idea on images.

### F. Temporal action localization

The input is a long, untrimmed video. Most systems are two-stage: a frozen backbone (I3D, VideoMAE, V-JEPA) turns short snippets into a feature sequence, then a localization head predicts segments on that sequence.

- **Proposal-based** heads (BMN and its relatives) score every possible `(start, end)` pair for "is this an action", then classify the top proposals.
- **Anchor-free** heads predict, for every time step, a class score and the distances to the action's start and end, like FCOS in 2D. **ActionFormer** (ECCV 2022) uses a local-attention transformer over a multi-scale feature pyramid and reports 71.0 mAP at tIoU 0.5 on THUMOS14, 14.1 points above the previous best, and 66.8 average mAP over tIoU 0.3 to 0.7, using I3D features.

Evaluation is mAP at several tIoU thresholds. THUMOS14 reports the average over 0.3 to 0.7. ActivityNet reports the average over 0.5 to 0.95.

### G. Video-language models

A vision-language model reads video by sampling frames, encoding each one to visual tokens, and passing the tokens to a language model with timestamps. Cost is set by sampling rate times tokens per frame. The Gemini API documents a default of 1 frame per second at 258 tokens per frame, plus 32 tokens per second of audio, about 300 tokens per second of video in total. A one-hour video is then about 1.04 million tokens. Frame sampling and per-frame token budgets are the main levers on cost. See [Multimodal Models](../../llm/multimodal_models/multimodal_models.md) for how the vision encoder connects to the language model.

### Datasets to know

| Dataset | Size | Classes | What it tests |
|---------|------|---------|---------------|
| Kinetics-400 | About 240K training clips of about 10 s from YouTube (fewer still online) | 400 | Recognition, strong appearance bias |
| Something-Something V2 | 220,847 videos (168,913 train) | 174 | Motion and object interaction, weak appearance bias |
| UCF-101, HMDB-51 | Small, older | 101, 51 | Transfer benchmarks |
| AVA | Movie clips, labels at 1 Hz keyframes | Atomic actions | Who does what, where, when |
| THUMOS14 | Untrimmed sports videos | 20 for localization | Temporal localization |
| ActivityNet v1.3 | Untrimmed YouTube videos | 200 | Temporal localization at scale |
| Epic-Kitchens-100 | 100 hours of egocentric kitchen video | Verb and noun classes | Fine-grained actions, anticipation |

---

## 5. Architecture Diagrams

### The model families and where time enters

```mermaid
flowchart LR
    classDef io     fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef img    fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef time   fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef out    fill:#c678dd,stroke:#9b59b6,color:#fff

    v(["Video<br/>T x C x H x W"]) --> s("Frame<br/>sampler")

    s --> tsn("2D CNN<br/>per frame")
    tsn --> avg("Average<br/>over time")

    s --> rgb("RGB<br/>stream")
    s --> flow("Optical flow<br/>stream")
    rgb --> fuse("Late<br/>fusion")
    flow --> fuse

    s --> c3d("3D conv<br/>t x k x k")

    s --> tok("Tubelet<br/>tokens")
    tok --> att("Space-time<br/>attention")

    avg --> y(["Action<br/>label"])
    fuse --> y
    c3d --> y
    att --> y

    class v,y io
    class tsn,rgb img
    class avg,flow,fuse,c3d,tok,att time
    class s out
```

Orange boxes are where the model mixes information across frames. TSN mixes only at the end by averaging, which is why it cannot see order. 3D convolutions and attention mix in every layer.

### Divided space-time attention in one TimeSformer block

```mermaid
flowchart LR
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef attn  fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef mlp   fill:#98c379,stroke:#27ae60,color:#1a1a1a

    x(["Tokens<br/>B x T x N x D"]) --> ta("Temporal attention<br/>each patch vs same<br/>position in T frames")
    ta --> r1("Residual<br/>add")
    r1 --> sa("Spatial attention<br/>each patch vs N<br/>patches in its frame")
    sa --> r2("Residual<br/>add")
    r2 --> m("MLP")
    m --> y(["Tokens<br/>B x T x N x D"])

    class x,y io
    class ta,sa attn
    class r1,r2,m mlp
```

Temporal attention runs `B x N` sequences of length `T`. Spatial attention runs `B x T` sequences of length `N`. Neither ever builds the `(T x N)^2` matrix.

<!-- clip each-patch-looks-along-time-then-across -->

### Attention pairs per layer: joint versus divided

```mermaid
xychart-beta
    title "Attention pairs per layer, 196 patches per frame (millions)"
    x-axis ["8 frames", "16 frames", "32 frames", "64 frames"]
    y-axis "Million pairs" 0 --> 160
    bar "joint attention" [2.46, 9.83, 39.3, 157.4]
    bar "divided attention" [0.32, 0.66, 1.43, 3.26]
```

The first bars are joint space-time attention, `(T x 196)^2`. The second bars are divided attention, `T x 196^2 + 196 x T^2`. At 8 frames divided attention needs 7.7 times fewer pairs. At 64 frames it needs 48 times fewer, because joint cost grows with `T^2` and divided cost grows almost linearly in `T`.

### Tube masking versus random masking

```
 frame t=1      frame t=2      frame t=3      frame t=4
 Random masking (each frame drawn independently)
 X . X X        X X . X        . X X X        X X X .
 X X . X        . X X X        X X X .        X . X X
 Tube masking (one 2D mask, repeated over time)
 X . X X        X . X X        X . X X        X . X X
 X X . X        X X . X        X X . X        X X . X
 X = masked patch    . = visible patch
```

With random masking, a hidden patch at `t=2` is often visible at the same position in `t=1` or `t=3`, so the model learns to copy from a neighbour frame. Tube masking hides the same position in every frame, so the model must reason about motion and content. That is why VideoMAE's tube masking at 90% beats random masking at 90% (80.0 versus 79.5 top-1).

### Two-stage temporal action localization

```mermaid
flowchart LR
    classDef io     fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train  fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef post   fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    v(["Untrimmed<br/>video"]) --> snip("Snippets<br/>every 0.5 s")
    snip --> bb("Frozen backbone<br/>I3D or VideoMAE")
    bb --> seq("Feature<br/>sequence")
    seq --> head("Localization head<br/>class + start/end<br/>offsets per step")
    head --> nms("Temporal<br/>NMS")
    nms --> out(["start, end,<br/>class, score"])

    class v,out io
    class bb frozen
    class snip,seq,head train
    class nms post
```

Features are extracted once and cached. The head trains in hours on the cached sequences, which is why most localization research swaps heads and keeps a frozen backbone.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Frame sampling: segment, dense and timestamp-based

```python
import numpy as np


def segment_indices(num_frames: int, k: int, train: bool, rng: np.random.Generator) -> np.ndarray:
    """TSN-style: split into k equal segments, one frame per segment.
    Train: random frame inside each segment. Test: the centre frame."""
    edges = np.linspace(0, num_frames, k + 1)
    if train:
        idx = edges[:-1] + rng.random(k) * (edges[1:] - edges[:-1])
    else:
        idx = (edges[:-1] + edges[1:]) / 2
    return np.clip(idx.astype(int), 0, num_frames - 1)


def dense_indices(num_frames: int, t: int, stride: int, start: int) -> np.ndarray:
    """Consecutive-style clip: t frames, every `stride` frames, from `start`."""
    return np.clip(start + stride * np.arange(t), 0, num_frames - 1)


def timestamp_seconds(duration_s: float, t: int, span_s: float, start_s: float) -> np.ndarray:
    """Sample by time, not by index, so clips at 25 and 60 fps cover the same span."""
    return start_s + np.linspace(0.0, span_s, t, endpoint=False).clip(max=duration_s)


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    print(segment_indices(300, 8, train=False, rng=rng))   # [ 18  56  93 131 168 206 243 281]
    print(dense_indices(300, 8, stride=8, start=100))      # [100 108 ... 156]
    print(timestamp_seconds(10.0, 8, span_s=2.0, start_s=3.0))
```

Segment sampling covers the whole clip and suits recognition of a trimmed clip. Dense sampling with a stride gives a fixed temporal resolution and suits 3D CNNs and localization snippets. Timestamp-based sampling is the only one of the three that stays correct when videos have different frame rates (§14).

### 6.2 Token count and attention cost

```python
def video_tokens(frames: int, size: int, patch: int, tubelet_t: int = 1) -> tuple[int, int]:
    """Return (tokens per time slice N, number of time slices T)."""
    return (size // patch) ** 2, frames // tubelet_t


def attention_pairs(n: int, t: int) -> dict[str, int]:
    joint = (n * t) ** 2
    divided = t * n**2 + n * t**2
    return {"joint": joint, "divided": divided, "ratio_x10": round(10 * joint / divided)}


if __name__ == "__main__":
    n, t = video_tokens(frames=8, size=224, patch=16)          # TimeSformer-style input
    print(n, t, attention_pairs(n, t))  # 196 8 {'joint': 2458624, 'divided': 319872, 'ratio_x10': 77}
    n, t = video_tokens(frames=16, size=224, patch=16, tubelet_t=2)  # VideoMAE-style tubelets
    visible = t * (n - int(0.9 * n))                           # tube masking keeps 20 of 196 per slice
    print(n * t, visible)               # 1568 160
```

VideoMAE's 16-frame input with `2 x 16 x 16` tubelets gives 1,568 tokens. At a 90% mask ratio the encoder sees 160 of them, so the expensive encoder runs on about a tenth of the tokens. The lightweight decoder handles the full set only during pretraining.

### 6.3 A divided space-time attention block in PyTorch

```python
import torch
from torch import nn


class DividedSpaceTimeBlock(nn.Module):
    """One TimeSformer-style block: temporal attention, then spatial attention, then MLP."""

    def __init__(self, dim: int, heads: int) -> None:
        super().__init__()
        self.norm_t, self.norm_s, self.norm_m = nn.LayerNorm(dim), nn.LayerNorm(dim), nn.LayerNorm(dim)
        self.attn_t = nn.MultiheadAttention(dim, heads, batch_first=True)
        self.attn_s = nn.MultiheadAttention(dim, heads, batch_first=True)
        self.mlp = nn.Sequential(nn.Linear(dim, 4 * dim), nn.GELU(), nn.Linear(4 * dim, dim))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        b, t, n, d = x.shape
        # temporal: each spatial position is a sequence of length t
        xt = x.permute(0, 2, 1, 3).reshape(b * n, t, d)
        h = self.norm_t(xt)
        xt = xt + self.attn_t(h, h, h, need_weights=False)[0]
        x = xt.reshape(b, n, t, d).permute(0, 2, 1, 3)
        # spatial: each frame is a sequence of length n
        xs = x.reshape(b * t, n, d)
        h = self.norm_s(xs)
        xs = xs + self.attn_s(h, h, h, need_weights=False)[0]
        x = xs.reshape(b, t, n, d)
        return x + self.mlp(self.norm_m(x))


if __name__ == "__main__":
    torch.manual_seed(0)
    block = DividedSpaceTimeBlock(dim=64, heads=4).eval()
    x = torch.randn(2, 8, 196, 64)  # batch 2, 8 frames, 14x14 patches, dim 64
    shuffled = x[:, torch.randperm(8)]
    with torch.no_grad():
        assert block(x).shape == x.shape
        # no time embedding: attention is permutation-equivariant, so a time-pooled output is order-blind
        print(torch.allclose(block(x).mean(1), block(shuffled).mean(1), atol=1e-5))  # True
        time_embed = 0.5 * torch.randn(1, 8, 1, 64)  # learned in a real model
        print(torch.allclose(block(x + time_embed).mean(1), block(shuffled + time_embed).mean(1), atol=1e-5))  # False
```

The two `permute` and `reshape` pairs are where most hand-written video blocks go wrong. A `reshape` alone, with no `permute`, gives the right shape and mixes tokens from different frames and positions (§10, Pitfall 1). The test in `__main__` shows a second trap: attention with no time embedding treats frames as a set, so after pooling over time it cannot tell a clip from its shuffled version. TimeSformer and ViViT add a learned time (or space-time) position embedding to the tokens for this reason.

### 6.4 Tube masking for VideoMAE-style pretraining

```python
import numpy as np


def tube_mask(t_slices: int, n_patches: int, ratio: float, rng: np.random.Generator) -> np.ndarray:
    """Boolean mask of shape (t_slices, n_patches). True = hidden. Same 2D mask per slice."""
    n_hide = int(ratio * n_patches)
    one = np.zeros(n_patches, dtype=bool)
    one[rng.choice(n_patches, n_hide, replace=False)] = True
    return np.broadcast_to(one, (t_slices, n_patches)).copy()


if __name__ == "__main__":
    m = tube_mask(8, 196, 0.9, np.random.default_rng(0))
    assert (m == m[0]).all()          # identical across time
    print(m.sum(), (~m).sum())        # 1408 hidden, 160 visible
```

### 6.5 Temporal IoU and temporal NMS for localization

```python
import numpy as np


def t_iou(seg: np.ndarray, segs: np.ndarray) -> np.ndarray:
    """seg: (2,) start, end in seconds. segs: (m, 2)."""
    inter = np.clip(np.minimum(seg[1], segs[:, 1]) - np.maximum(seg[0], segs[:, 0]), 0, None)
    union = (seg[1] - seg[0]) + (segs[:, 1] - segs[:, 0]) - inter
    return inter / np.maximum(union, 1e-9)


def temporal_nms(segs: np.ndarray, scores: np.ndarray, thr: float = 0.5) -> list[int]:
    order = np.argsort(-scores)  # highest score first
    keep: list[int] = []
    while order.size:
        i = int(order[0])
        keep.append(i)
        rest = order[1:]
        order = rest[t_iou(segs[i], segs[rest]) < thr]
    return keep


if __name__ == "__main__":
    segs = np.array([[10.0, 20.0], [11.0, 21.0], [40.0, 45.0]])
    scores = np.array([0.9, 0.8, 0.7])
    print(temporal_nms(segs, scores))  # [0, 2]: the near-duplicate of segment 0 is removed
```

Localization heads often use Soft-NMS (decay the scores of overlapping segments instead of removing them), because two real actions can overlap in time, for example two people in the same shot.

### 6.6 Decoding and inference with TorchCodec and `transformers`

`torchvision`'s own video decoding (`read_video`, `VideoReader`) is deprecated in favour of TorchCodec. TorchCodec decodes to tensors on CPU or CUDA and supports time-based frame access.

```python
import numpy as np
import torch
from torchcodec.decoders import VideoDecoder
from transformers import VideoMAEForVideoClassification, VideoMAEImageProcessor

CKPT = "MCG-NJU/videomae-base-finetuned-kinetics"
processor = VideoMAEImageProcessor.from_pretrained(CKPT)
model = VideoMAEForVideoClassification.from_pretrained(CKPT).eval()

decoder = VideoDecoder("clip.mp4")
duration = decoder.metadata.duration_seconds
# 16 frames by timestamp across the clip, so the model sees the same span at any fps
seconds = ((np.arange(16) + 0.5) * duration / 16).tolist()
frames = decoder.get_frames_played_at(seconds=seconds).data  # (16, 3, H, W) uint8

inputs = processor(list(frames), return_tensors="pt")
with torch.no_grad():
    logits = model(**inputs).logits
print(model.config.id2label[int(logits.argmax(-1))])
```

The checkpoint expects 16 frames. Feeding 8 or 32 frames either fails on the position embeddings or, with interpolation, runs at a temporal scale the model never trained on.

---

## 7. Real-World Examples

**Meta, TimeSformer (2021).** Meta AI published TimeSformer as the first video architecture built only on transformers, and reported the best accuracy at the time on Kinetics-400 and Kinetics-600. Its blog and paper stress that divided attention made training faster and test-time inference cheaper than 3D CNNs, and that the model could process clips over one minute long.

**Meta, V-JEPA 2 (June 2025).** Meta released V-JEPA 2 as a self-supervised video world model trained on more than 1 million hours of video. Besides 77.3% top-1 on Something-Something V2, the action-conditioned variant ran zero-shot pick-and-place on Franka robot arms in two labs, trained on under 62 hours of robot video. Checkpoints load in Hugging Face `transformers` through `AutoModelForVideoClassification` and `AutoVideoProcessor`.

**Meta, SAM 2 and SAM 3 for video masks.** SAM 2 propagates a mask from one prompt through a video with a streaming memory. SAM 3 tracks every instance of a named concept. The video segmentation side of these models is covered in [open_vocabulary_and_vision_foundation.md](open_vocabulary_and_vision_foundation.md).

**Google, Gemini API video input.** Google documents that the Gemini API samples video at 1 frame per second by default and counts 258 tokens per frame, plus 32 tokens per second of audio. The same docs warn that 1 fps sampling can miss detail in fast-changing scenes. This is the frame-sampling tradeoff of §3 in a product price list: halving the frame rate halves the visual token bill and the temporal resolution together.

**The video recommendation and content-moderation case studies.** [Design a video recommendation system](../case_studies/design_video_recommendation.md) uses video embeddings as item features. [Design harmful content detection](../case_studies/design_harmful_content_detection.md) needs clip-level classifiers for violent or unsafe video, where frame sampling decides whether a two-second event is ever seen.

---

## 8. Tradeoffs

### Model families

| Family | Motion modelling | Compute | Needs | Good fit |
|--------|-----------------|---------|-------|----------|
| 2D CNN + pooling (TSN) | None (order lost) | Lowest | ImageNet weights | Appearance-heavy classes, tight budgets |
| TSM | Some, at zero FLOPs | Low | ImageNet weights | Edge devices that need some motion |
| Two-stream | Strong, from flow | High (flow computation) | Offline flow pipeline | Older systems, motion-critical tasks |
| 3D CNN (I3D, SlowFast, X3D) | Strong, learned | Medium to high | Kinetics-scale pretraining | Recognition and localization features |
| Video transformer (supervised) | Strong, long range | High | Large labeled video data | Long clips with enough data |
| Video transformer (VideoMAE, V-JEPA 2 pretrained) | Strong | High to pretrain, medium to fine-tune | Unlabeled video, then a small labeled set | Most new projects with a GPU budget |
| Video VLM | Depends on frame rate | Highest per video | API or large GPU | Open questions, captions, search, zero-shot labels |

### Sampling strategies

| Strategy | Temporal coverage | Motion detail | Cost | Use for |
|----------|------------------|---------------|------|---------|
| Segment (TSN) | Whole clip | Low | Fixed per clip | Trimmed clip recognition |
| Dense with stride | One window | High | Fixed per window | 3D CNNs, fast actions |
| Multi-clip test (several windows, averaged) | Whole clip | High | `k` times one clip | Offline accuracy, benchmarks |
| Fixed fps for VLMs | Whole video | Set by fps | Linear in duration | Long video question answering |
| Event-triggered (motion or scene change) | Where things happen | High where it matters | Variable | Surveillance, long sparse videos |

### Training choices

| Choice | Option A | Option B |
|--------|----------|----------|
| Backbone in localization | Frozen, cached features: fast experiments, hours to train | End-to-end: higher accuracy, much more GPU memory |
| Pretraining | Supervised Kinetics: simple | Self-supervised (VideoMAE, V-JEPA 2): better on motion-heavy targets and small labeled sets |
| Input resolution vs frames | Higher resolution, fewer frames: better for small objects | More frames, lower resolution: better for fast motion |

---

## 9. When to Use / When NOT to Use

**Use a frame-level image model plus pooling when** the classes are visible in one frame (scene type, object present, NSFW imagery). It is the cheapest option and reuses image models directly. Test this baseline first. If it matches a video model, the task does not need time.

**Use a 3D CNN or SlowFast when** you need strong motion features on a moderate budget, or a frozen feature extractor for a localization head. These models are well understood and export cleanly to TensorRT and ONNX.

**Use a pretrained video transformer (VideoMAE, V-JEPA 2) when** the task depends on motion and you have a few thousand labeled clips. Fine-tuning a self-supervised video backbone is the default starting point for a new motion-heavy task in 2026.

**Use temporal action localization when** the input is long and untrimmed and the business needs times, not just labels: sports highlights, safety events in factory footage, surgical phase detection.

**Use a video VLM when** the questions are open, the label set changes, or you need captions and search. It is also a strong offline auto-labeler for a smaller served model, the same pattern as open-vocabulary detection.

**Do not use a video model when** a single keyframe per scene answers the question. **Do not use** a video VLM for high-volume, low-latency classification: the per-video token cost and latency are too high, so distil it into a small classifier. **Do not use** optical flow two-stream pipelines in new systems unless you have a measured reason. Learned 3D and attention models capture motion without the flow cost.

---

## 10. Common Pitfalls

**Pitfall 1: `view` where `permute` was needed.** A data loader yields `(B, T, C, H, W)`. A 3D CNN expects `(B, C, T, H, W)`. The engineer calls `.view(B, C, T, H, W)`, which returns the right shape and the wrong data: each "channel" now holds a mix of frames and colour planes. Training runs, loss drops a little, and accuracy stalls near an appearance-only baseline.

```python
# BROKEN
import torch

clip = torch.arange(2 * 4 * 3 * 2 * 2, dtype=torch.float32).reshape(2, 4, 3, 2, 2)  # B,T,C,H,W
x = clip.view(2, 3, 4, 2, 2)  # right shape, but memory order is still T-major
# x[0, 0, 1] should be frame 1, channel 0. It is frame 0, channel 1.
print(torch.equal(x[0, 0, 1], clip[0, 1, 0]))  # False
```

```python
# FIX
import torch

clip = torch.arange(2 * 4 * 3 * 2 * 2, dtype=torch.float32).reshape(2, 4, 3, 2, 2)  # B,T,C,H,W
x = clip.permute(0, 2, 1, 3, 4).contiguous()  # B,C,T,H,W, data moved with the axes
print(torch.equal(x[0, 0, 1], clip[0, 1, 0]))  # True
```

`view` and `reshape` reinterpret the same memory in a new shape. `permute` moves the axes. The bug is silent because every later layer accepts the tensor, and the model can still learn some appearance from the scrambled channels. Add an assert in the loader that compares one known frame and channel after the transpose.

<!-- clip view-recuts-permute-moves -->

**Pitfall 2: different sampling at training and at serving.** Training used 16 frames spread over each 10-second clip (one every 0.6 s). The serving team took the last 16 frames from a live stream buffer at 30 fps, which span 0.5 s. Offline accuracy was 84%, online agreement with human review was 61%. Fix: define the sampler once, in seconds, and import the same function in training and serving.

**Pitfall 3: horizontal flip on direction-sensitive classes.** Flip augmentation is standard for images. On Something-Something V2, "pushing something from left to right" flipped is "pushing something from right to left". The flipped clip keeps the old label, so the model learns that the two classes are the same. Fix: turn off flips, or swap the labels of mirrored class pairs when you flip. The same applies to temporal reversal augmentation for "opening" and "closing".

**Pitfall 4: clips from the same source video in train and test.** A long video is cut into 10-second clips, and the clips are split at random. Neighbouring clips share the scene, the people and the lighting, so the test score measures memory of the scene. Fix: split by source video, and for camera data split by camera and by day.

**Pitfall 5: the data loader is the bottleneck.** A team moved to A100 GPUs and saw no speed-up. Profiling showed the GPU idle 60% of each step, waiting on CPU decode of 1080p H.264 with random seeks. Fix: pre-decode and resize to short-side 256 or 320 once, store as smaller video files or frame shards, decode on the GPU where supported, and use many loader workers.

**Pitfall 6: a high Kinetics score taken as proof of motion understanding.** Kinetics classes can often be guessed from one frame. A model that is strong on Kinetics can still fail on a factory task where every clip shows the same scene and only the motion differs. Fix: check on a motion-heavy validation set (your own, or Something-Something V2) and compare against a single-frame baseline.

**Pitfall 7: localization evaluated at one tIoU threshold.** A team reported 70 mAP at tIoU 0.3 and shipped. Boundaries were off by several seconds, which broke the highlight-clipping product. Fix: report the average over the standard range, and also check the boundary error in seconds against the product's tolerance.

---

## 11. Technologies & Tools

| Tool | Purpose | Note |
|------|---------|------|
| TorchCodec | Video and audio decoding to PyTorch tensors on CPU or CUDA | `VideoDecoder`, time-based access with `get_frames_played_at`. Replaces torchvision's deprecated video decoding |
| FFmpeg | Transcode, resize, cut, extract frames | The decoder under most Python libraries |
| PyAV / decord | Python decoding libraries | Common in older training code |
| NVIDIA DALI | GPU decode and augmentation pipelines | Moves decode off the CPU |
| Hugging Face `transformers` | VideoMAE, TimeSformer, ViViT, V-JEPA 2, video VLMs | `AutoVideoProcessor` handles frame sampling for newer models |
| MMAction2 (OpenMMLab) | Recognition, localization and spatio-temporal detection model zoo | Configs for TSN, TSM, SlowFast, VideoMAE and more |
| PyTorchVideo | Model zoo and transforms for SlowFast, X3D and others | Reference implementations from the SlowFast authors' group |
| SAM 2 / SAM 3 | Promptable video segmentation and tracking | See the open-vocabulary deep dive |
| Gemini API | Video question answering, captions, zero-shot labeling | Cost scales with sampled frames times tokens per frame |

---

## 12. Interview Questions with Answers

**Q: Why can a model that averages per-frame predictions not tell "opening a door" from "closing a door"?**
**Short:** Averaging over time is order-invariant, so a clip and its reverse give the same output, and these two actions differ only in order.
TSN-style late fusion computes the mean of per-frame scores, and the mean of a set does not depend on the order of its elements. Opening and closing contain the same frames in reverse order, so the model sees identical inputs. Fixes are temporal convolutions, temporal attention, TSM's channel shift, or a recurrent layer over frame features. Always test a video model on reversed clips if the label set contains direction-dependent pairs.

**Q: What is the most common silent bug when a video model is trained and served by different teams?**
**Short:** The frame sampler differs between training and serving, so the model sees a temporal scale at inference that it never trained on.
Training might spread 16 frames over 10 seconds while serving takes 16 consecutive frames from a stream buffer. Shapes match, nothing errors, and accuracy drops. Define the sampler in seconds, put it in one shared function, and log the sampled timestamps at serving so you can compare them with training.

**Q: Why does VideoMAE use a 90% mask ratio when image MAE uses 75%?**
**Short:** Neighbouring video frames are near copies, so a lower ratio lets the model fill gaps by copying nearby frames instead of learning.
Video has much more redundancy than a single image. At low mask ratios the reconstruction task becomes easy interpolation. Masking 90% to 95% of tubelets keeps the task hard, and it also makes pretraining cheap because the encoder only processes the visible 5% to 10% of tokens. The paper pairs the high ratio with tube masking so the same position is hidden in every frame.

**Q: What is tube masking and why does it beat random masking for video?**
**Short:** Tube masking hides the same spatial positions in every frame, so the model cannot recover a hidden patch from the same spot in a neighbour frame.
With random per-frame masking, a hidden patch is often visible at the same location one frame earlier or later, and the model learns to copy it. Tube masking removes that shortcut. In VideoMAE's ViT-B ablation on Kinetics-400, tube masking at 90% gives 80.0% top-1 against 79.5% for random masking at 90%.

**Q: How does divided space-time attention reduce cost compared with joint attention?**
**Short:** Each token attends over T positions in time and then N in space, about T + N comparisons, instead of all T x N space-time tokens.
For 8 frames of 196 patches, joint attention needs `1,568^2`, about 2.46 million pairs per layer. Divided attention needs `8 x 196^2 + 196 x 8^2`, about 320 thousand, which is 7.7 times fewer. The gap grows with clip length, because joint cost is quadratic in `T`. TimeSformer reports that divided attention is also more accurate than joint attention.

**Q: What does I3D's filter inflation do, and why does it work?**
**Short:** It copies a 2D ImageNet filter t times along time and divides by t, so a static video gives the same output as the 2D net on one frame.
This "boring video" property makes ImageNet weights a valid starting point for a 3D network, instead of random initialisation. The network then learns real temporal filters during Kinetics training. I3D also introduced the Kinetics dataset, and Two-Stream I3D pretrained on ImageNet and Kinetics reached 98.0% on UCF-101 and 80.7% on HMDB-51.

**Q: How does SlowFast split work between its two pathways?**
**Short:** A slow, wide pathway at a low frame rate learns appearance, and a fast, thin pathway at alpha times the frame rate learns motion.
The paper's typical setting is `alpha = 8` (the fast pathway sees 8 times more frames) and `beta = 1/8` (it has one eighth of the channels), so the fast pathway is cheap. Lateral connections feed motion features into the slow pathway. SlowFast 16x8 R101 with non-local blocks reached 79.8% top-1 on Kinetics-400 with no ImageNet pretraining.

**Q: Why might a model score well on Kinetics-400 and badly on Something-Something V2?**
**Short:** Many Kinetics classes can be recognised from scene and objects in one frame, while SSv2 classes differ only in motion.
Kinetics rewards appearance: a pool means swimming, a guitar means playing guitar. Something-Something V2 has 174 classes built around object interactions where the same objects appear in several classes and only the motion differs. A model with weak temporal modelling does well on the first and poorly on the second. Use a motion-heavy benchmark, or a single-frame baseline, to check what a model has learned.

**Q: How do you evaluate temporal action localization?**
**Short:** Match predicted segments to ground truth by temporal IoU, compute mAP per class at several tIoU thresholds, and average.
A prediction is a true positive if its tIoU with an unmatched ground-truth segment of the same class is above the threshold. THUMOS14 reports the average over tIoU 0.3 to 0.7, and ActivityNet averages over 0.5 to 0.95. A single low threshold hides boundary errors, so also check boundary error in seconds against what the product tolerates. ActionFormer, for reference, reports 71.0 mAP at tIoU 0.5 and 66.8 average on THUMOS14.

**Q: Why do most temporal localization systems use a frozen backbone and cached features?**
**Short:** Untrimmed videos are long, so end-to-end training does not fit in GPU memory, and cached features let you train the head in hours.
A THUMOS or ActivityNet video can be minutes long, which is thousands of frames. Extracting features once with I3D, VideoMAE or V-JEPA and caching them turns each video into a short feature sequence. The localization head trains quickly on these sequences, which is why research compares heads on fixed features. End-to-end fine-tuning helps accuracy but costs much more memory and time.

**Q: How do you estimate the token cost of sending a video to a vision-language model?**
**Short:** Multiply duration by the sampling rate and the tokens per frame, then add audio tokens; Gemini's default is 1 fps at 258 tokens per frame.
With the Gemini API defaults, one second of video costs about 258 visual tokens plus 32 audio tokens, so a one-hour video is about 1.04 million tokens. The levers are frame rate, per-frame resolution or token budget, and clipping the video to the relevant part. Lower frame rates cut cost linearly and can miss short events, which Google's docs also warn about.

**Q: What is the difference between action recognition, temporal localization and spatio-temporal action detection?**
**Short:** Recognition labels a trimmed clip, localization finds start and end times in a long video, and spatio-temporal detection adds a box per actor.
Recognition (Kinetics, SSv2) outputs one label per clip. Temporal localization (THUMOS14, ActivityNet) outputs `(start, end, class)` segments in untrimmed video. Spatio-temporal detection (AVA) outputs, for each keyframe, a box per person with that person's actions, so it answers who, what, where and when together. Each step adds output structure and labeling cost.

**Q: Why is optical flow less common in new video systems than in older two-stream ones?**
**Short:** Flow is expensive to compute and store, and 3D CNNs and video transformers learn motion features directly from RGB frames.
Two-stream networks needed precomputed flow, which costs a lot of compute and disk and adds a separate pipeline. Learned spatio-temporal models such as SlowFast and VideoMAE-pretrained transformers capture motion from raw frames, and they reach strong motion-heavy results without flow. Flow still helps in some low-data or very motion-specific settings, so treat it as an option to measure, not a default.

**Q: How does R(2+1)D differ from a full 3D convolution?**
**Short:** It splits each t x k x k kernel into a spatial 1 x k x k conv and a temporal t x 1 x 1 conv, with a nonlinearity between them.
The split keeps a similar parameter count when the intermediate width is chosen to match, but adds an extra nonlinearity and makes optimisation easier. The paper reports better accuracy than full 3D convolutions of similar size. The same factorisation idea appears in transformers as divided space-time attention.

**Q: Why should a video dataset be split by source video and not by clip?**
**Short:** Clips cut from one video share scene, people and lighting, so a clip-level split leaks the scene into the test set and inflates scores.
The model can recognise the specific kitchen or camera angle instead of the action. The test score then measures memory of the scene, and it collapses on a new camera. Split by source video, and for fixed cameras also split by camera and by date.

**Q: What makes horizontal flip augmentation dangerous for some video datasets?**
**Short:** Flipping turns a left-to-right motion into right-to-left, so direction-dependent classes get the wrong label after a flip.
Something-Something V2 has class pairs that differ only in direction. Flipping a clip without changing its label teaches the model that the two classes are the same. Turn off flips for such datasets, or map each class to its mirrored class when you flip. Temporal reversal has the same problem for pairs like opening and closing.

**Q: When should you choose a video VLM over a trained video classifier?**
**Short:** Use a VLM for open or changing questions, captions and zero-shot labels, and a trained classifier for a fixed label set at high volume.
A VLM answers new questions with no training, but costs far more per video in tokens and latency. A trained classifier on a pretrained video backbone is cheap and fast once you have labels. A common pattern uses the VLM offline to label a few thousand clips, then fine-tunes a VideoMAE or V-JEPA classifier on those labels for serving.

---

## 13. Best Practices

1. **Start with a single-frame baseline.** If it matches the video model, the task does not need temporal modelling.
2. **Define sampling in seconds, in one shared function**, imported by training, evaluation and serving.
3. **Assert axis order in the loader** after every transpose: check one known frame and channel.
4. **Split by source video**, and by camera and date for fixed-camera data.
5. **Audit augmentations against the label set**: flips and temporal reversal break direction-dependent classes.
6. **Pre-decode and resize long videos once**, and profile GPU idle time before buying faster GPUs.
7. **Fine-tune a self-supervised video backbone** (VideoMAE, V-JEPA 2) before training a video transformer from scratch.
8. **For localization, cache backbone features** and iterate on the head. Report the full tIoU range and boundary error in seconds.
9. **Use multi-clip testing offline**, and measure its accuracy gain against its `k`-times cost before you use it online.
10. **Budget video VLM calls by frames times tokens per frame**, and clip the video to the relevant window before sending it.

---

## 14. Case Study

**Problem.** A logistics company wants alerts when a worker climbs on racking or a forklift passes too close to a person, from 400 fixed warehouse cameras. An alert must fire within 5 seconds of the event. The cameras are a mix of older units at 25 fps and newer units at 60 fps. There are 3,000 labeled event clips and about 20,000 hours of unlabeled footage.

**Design.** A cheap motion and person detector on every stream proposes a 4-second window every second while people move. Each window goes to a classifier: a VideoMAE ViT-B, first pretrained further on 2,000 hours of the company's own unlabeled footage with tube masking at 90%, then fine-tuned on the 3,000 labeled clips. The classifier takes 16 frames spread over the 4-second window. Data is split by camera, so the test cameras are never seen in training. A frame-level image classifier baseline reached 0.58 recall at the target precision. The video model reached 0.83, which confirms the task needs motion (climbing versus standing next to racking looks the same in one frame).

**BROKEN -> FIX: sampling by frame index across mixed frame rates.** The first sampler took 16 frames, 6 frames apart, from the start of each window. At 25 fps that spans 3.6 seconds. At 60 fps it spans 1.5 seconds. Most training clips came from the older 25 fps cameras, so the model learned the 4-second scale. On the newer cameras, the model saw a much shorter, slower-looking window, and recall on those cameras was 0.52 against 0.86 on the old ones. Nothing errored. The gap appeared only when the team sliced recall by camera model.

```python
# BROKEN
import numpy as np

def sample_broken(num_frames: int, t: int = 16, step: int = 6) -> np.ndarray:
    return np.minimum(np.arange(t) * step, num_frames - 1)  # frames, not seconds

for fps in (25, 60):
    idx = sample_broken(num_frames=4 * fps)
    print(fps, "fps covers", round(idx[-1] / fps, 2), "s")  # 25: 3.6 s, 60: 1.5 s
```

```python
# FIX
import numpy as np

def sample(fps: float, window_s: float = 4.0, t: int = 16) -> np.ndarray:
    seconds = (np.arange(t) + 0.5) * window_s / t      # centre of each of t equal slices
    return np.minimum((seconds * fps).astype(int), int(window_s * fps) - 1)

for fps in (25, 60):
    idx = sample(fps)
    print(fps, "fps:", round(idx[0] / fps, 2), "s to", round(idx[-1] / fps, 2), "s")  # 0.12 to 3.84-3.87 at both
```

The fix samples by time, so every camera gives the model the same 4-second view. In production the team moved to TorchCodec's `get_frames_played_at(seconds=...)`, which reads the stream's real timestamps and also handles variable frame rate files. Recall on the 60 fps cameras rose to 0.84, level with the rest. The team added two checks: recall sliced by camera model in every evaluation report, and a serving log of the sampled timestamps that a nightly job compares with the training sampler.

<!-- clip same-step-count-different-seconds -->

**Serving.** The proposal stage runs on the edge box per camera. Windows go to a central GPU pool, where the classifier runs in FP16 with TensorRT. The windows overlap, so the pool gets up to four times as many as it would without overlap. With motion-gated proposals, the pool handles all 400 cameras because most windows in a warehouse at night contain no people. A window closes every second, so the end of an event waits at most 1 second for its window. The clip is classified and the alert fires within 3 more seconds, so the alert comes at most 4 seconds after the event.

**Iteration.** A video VLM labels new candidate event types offline (for example, "person under a raised load"), reviewers check a sample, and the labeled clips extend the classifier's label set. The VLM never runs in the live path, because the per-window token cost across 400 cameras would be far above the GPU pool's cost.
