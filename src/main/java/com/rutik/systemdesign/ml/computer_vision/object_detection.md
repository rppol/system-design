# Object Detection

## 1. Concept Overview

Object detection is the computer vision task of localizing and classifying every object instance in an image. The output is a set of bounding boxes, each annotated with a class label and a confidence score. Detection is strictly harder than classification because the model must simultaneously answer "what is it?" and "where is it?" for an arbitrary, unknown number of objects.

Detection architectures fall into three families:
- **Two-stage** (Faster R-CNN): first propose regions of interest, then classify each region. High accuracy, slower throughput.
- **One-stage** (YOLO, SSD): predict boxes and classes in a single forward pass over a dense grid. Fast, lower accuracy on small/overlapping objects.
- **Transformer-based** (DETR, DINO-Det): frame detection as a set prediction problem using bipartite matching, eliminating NMS entirely.

---

## 2. Intuition

Imagine a security guard scanning a crowded room. A two-stage detector is like the guard first marking all suspicious areas on a map (region proposals), then walking to each spot for a close inspection (classification). A one-stage detector is like the guard making instant judgments everywhere simultaneously without a prior scouting pass.

The key insight: detection is fundamentally a regression + classification problem over spatial locations. Every architecture addresses three sub-problems — where to look (spatial anchoring), what scale to use (feature pyramid), and how to suppress redundant predictions (NMS or set matching).

---

## 3. Core Principles

**Anchor boxes**: pre-defined boxes of various aspect ratios and scales placed at each grid cell. The model predicts offsets relative to anchors rather than absolute coordinates, which stabilizes training. YOLOv3 uses 9 anchors (3 per scale); Faster R-CNN uses 9 per location.

```
anchors = cells x k
```

**Stated plainly.** "Anchor count is a multiplication, not a design mystery: every cell of every feature map gets one copy of every (scale × aspect-ratio) template, so the total is `cells × anchors_per_cell`."

The number matters because it *is* the model's output width and the size of the label-assignment problem each training step. Anchors are cheap individually and enormous in aggregate.

| Symbol | What it is |
|--------|------------|
| `stride` | How many input pixels one feature-map cell covers. Stride 16 turns an 800px side into 50 cells |
| `cells` | Feature-map height × width. One prediction site per cell |
| `k` | Anchors per cell — the (scales × aspect ratios) template count. Faster R-CNN: 3 × 3 = 9 |
| `scales` | Template sizes in pixels, e.g. 32 / 64 / 128. Must bracket your dataset's real object sizes |
| `aspect ratios` | Width:height shapes, typically 1:2, 1:1, 2:1 |

**Walk one example.** Two detectors, same multiplication:

```
  Faster R-CNN, 800 x 1333 input, single stride-16 feature map
    cells   = ceil(800/16) x ceil(1333/16) = 50 x 84 = 4200
    anchors = 4200 x 9                              = 37800

  YOLO-style, 640 x 640 input, three FPN levels, 3 anchors per cell
    P3 stride  8 -> 80 x 80 = 6400 cells
    P4 stride 16 -> 40 x 40 = 1600 cells
    P5 stride 32 -> 20 x 20 =  400 cells
                              -----
    total cells             =  8400
    anchors = 8400 x 3      = 25200
```

Those 25200 candidates are exactly what NMS has to sift through on every frame, and — since a typical image holds fewer than 10 objects — well over 99.9% of them are background. That extreme imbalance is the reason detection needs hard-negative mining or a re-weighted classification loss at all; the multiplication above is where the imbalance is born.

**Why the scales must match your data.** Anchors only train the boxes they overlap: an anchor that never reaches IoU 0.5 with any ground-truth box is labelled background forever and its regression head gets no gradient. Ship COCO's 32px-and-up anchors onto 8–20px drones (Pitfall 2 in Section 10) and every one of the 25200 anchors is a negative — the model trains cleanly to a loss that never detects anything.

**Feature Pyramid Network (FPN)**: combines features from multiple CNN stages at different resolutions via lateral connections and top-down pathways. Small objects are detected from high-resolution early features; large objects from low-resolution deep features. Used in Faster R-CNN + FPN, YOLOv5/8, RetinaNet.

**IoU (Intersection over Union)**: the standard overlap metric.
```
IoU = |A ∩ B| / |A ∪ B|
    = intersection_area / (area_A + area_B - intersection_area)
```
IoU >= 0.5 is the standard threshold for TP in PASCAL VOC; COCO uses 0.5:0.05:0.95.

**In plain terms.** "Of all the area these two boxes cover between them, what fraction do they agree on?"

The denominator is the whole trick. Dividing by the *union* rather than by either box means IoU cannot be gamed by shrinking a prediction to a safe pixel inside the object, nor by drawing one giant box over the whole image — both moves inflate the union and crash the score.

| Symbol | What it is |
|--------|------------|
| `A`, `B` | The two boxes, in `[x1, y1, x2, y2]` corner format — top-left and bottom-right |
| `A ∩ B` | Intersection: the overlap rectangle. Zero area when the boxes miss each other |
| `A ∪ B` | Union: total area covered by either box. Always `area_A + area_B - intersection` |
| `intersection_area` | `max(0, min(x2) - max(x1)) × max(0, min(y2) - max(y1))` — the `max(0, ·)` is the clamp in the code |
| `IoU` | The ratio, always in `[0, 1]`. `1.0` = identical boxes, `0.0` = no overlap at all |

**Walk one example.** Two concrete boxes, each 100 × 100 pixels:

```
  A = [ 10,  20, 110, 120]   ->  area_A = (110-10) x (120-20) = 100 x 100 = 10000
  B = [ 50,  60, 150, 160]   ->  area_B = (150-50) x (160-60) = 100 x 100 = 10000

  intersection rectangle: take the INNER edges
    x1 = max(10, 50) =  50        x2 = min(110, 150) = 110
    y1 = max(20, 60) =  60        y2 = min(120, 160) = 120

    width  = 110 - 50 = 60        height = 120 - 60 = 60
    intersection = 60 x 60 = 3600

  union = 10000 + 10000 - 3600 = 16400

  IoU = 3600 / 16400 = 0.2195
```

`0.2195` is below every COCO threshold, so this prediction scores as a **false positive** even though it lands squarely on the object — a 40-pixel drift in each axis is enough to fail. That sensitivity is why localization quality, not just classification, dominates detection metrics.

**Why the `max(0, ·)` clamp exists.** With disjoint boxes the "inner edges" cross over and `x2 - x1` goes negative; multiplying two negative sides would produce a *positive* phantom intersection. The clamp forces zero. Drop it and two far-apart boxes can report a healthy IoU — a bug that silently corrupts NMS and mAP alike, which is why `.clamp(min=0)` appears on both `inter_w` and `inter_h` in the Section 6 code.

**Non-Maximum Suppression (NMS)**: removes duplicate detections. Sort boxes by confidence score; greedily keep the highest-confidence box; suppress all remaining boxes with IoU > threshold (0.45 is the YOLOv5 default). Soft-NMS decays scores instead of hard removal, better for overlapping objects.

**Read it like this.** "Trust the most confident box, then delete anything that looks too much like it — where 'too much' is a single number you choose."

The threshold is a *precision-recall dial disguised as a hyperparameter*. Nothing about it is learned; it silently decides how many real neighbouring objects you are willing to throw away in exchange for killing duplicates.

| Symbol | What it is |
|--------|------------|
| `iou_threshold` | The cut. Boxes overlapping a kept box by more than this are removed. YOLOv5 default `0.45` |
| `scores` | Per-box confidence. The sort order is everything — NMS never reconsiders a suppressed box |
| `keep` | Survivor list, built greedily. Each pass takes the top remaining box and prunes its neighbours |
| lower threshold | Stricter suppression → fewer duplicates, more real objects lost (worse recall) |
| higher threshold | Looser suppression → real neighbours survive, duplicates leak through (worse precision) |

**Walk one example.** One kept box `K = [100, 100, 200, 200]` and three overlapping candidates, all 100 × 100:

```
  candidate            intersection   union    IoU
  B1 = [110,110,210,210]    8100      11900   0.6807
  B2 = [125,125,225,225]    5625      14375   0.3913
  B3 = [140,140,240,240]    3600      16400   0.2195

  B2 against B3            7225      12775   0.5656   <- B3 meets B2 if B2 is kept

  now slide the threshold -- the boxes never change, only the cut does:

  threshold 0.30   suppress B1, B2      keep K, B3        aggressive
  threshold 0.45   suppress B1, B3      keep K, B2        YOLOv5 default
  threshold 0.70   suppress nothing     keep K, B1, B2, B3  permissive
```

At `0.45`, K does not remove B3 (0.2195), but the kept B2 does (0.5656). At `0.30`, B2 is gone before it can remove B3. Move the dial from `0.45` to `0.30` and B2 — potentially a real second pedestrian — vanishes. That single step is exactly the crowd-counting failure in Pitfall 1 of Section 10, where a `0.3` threshold cost 40% recall.

<!-- clip one-threshold-two-overlaps -->

**How Soft-NMS changes the verdict.** Instead of deleting, Soft-NMS multiplies the neighbour's score by its non-overlap `(1 - IoU)` and lets it keep competing. After the pass against `K`:

```
  candidate    original score   IoU vs K   decayed score = s x (1 - IoU)
  B1               0.82          0.6807         0.2618      heavily punished
  B2               0.71          0.3913         0.4322      survives, demoted
  B3               0.65          0.2195         0.5073      barely touched
```

Nothing is destroyed, so a real object hidden behind a confident neighbour can still clear the final score threshold. The cost is that duplicates never fully disappear — they sink, and you now tune a score cutoff instead of an IoU cutoff. That trade is why Soft-NMS wins on crowded benchmarks and is usually unnecessary on sparse ones.

**mAP**: see Section 6 for full calculation.

---

## 4. Types / Architectures / Strategies

### Two-Stage: Faster R-CNN

Region Proposal Network (RPN) slides over the feature map, predicting objectness scores and box deltas for k anchors at each location. Top-N proposals (post-NMS, N=1000 during training, 300 at inference) are passed to RoI pooling, which extracts a fixed-size feature map from each proposal. Two heads then predict class probabilities and refined box coordinates.

**Speed**: ~26 fps on a V100 GPU (38 ms per image, Detectron2 model zoo).
**mAP**: ResNet-50-FPN backbone achieves 37.4 mAP on COCO val2017.

### One-Stage: YOLO

YOLOv8 makes one prediction at each cell of its feature maps: the distances from the cell centre to the four box edges, plus C class probabilities. It has no separate objectness score, so the best class probability is the confidence. Multi-scale prediction heads operate on three FPN levels (large, medium, small objects). YOLOv8 uses anchor-free prediction (predicts offset from center rather than from anchor boxes).

**Speed**: YOLOv8-L takes 1.3 ms per image on an RTX PRO 6000 (TensorRT FP16) and 101 ms on a CPU (ONNX Runtime), without pre- and post-processing (Ultralytics docs).
**mAP**: YOLOv8-L achieves 52.9 mAP on COCO val2017.

### Transformer-Based: DETR

DETR uses a CNN backbone (no FPN) for feature extraction, then feeds the flattened tokens of its stride-32 feature map into a transformer encoder-decoder. The decoder takes N learned object queries (N=100) and outputs N box predictions. A Hungarian matching loss assigns predictions to ground-truth objects (bipartite matching), eliminating the need for NMS. Empty slots predict the "no-object" class.

**Speed**: DETR-R50 achieves ~28 fps on V100.
**mAP**: 42.0 on COCO val2017.

### NMS-Free Detection: YOLOv10 and YOLO26

NMS has two costs in production: its runtime grows with the number of candidate boxes, and its IoU threshold is a hyperparameter that fails in crowded scenes (Pitfall 1). DETR removed NMS with one-to-one Hungarian matching, but YOLO-style detectors used one-to-many label assignment, which gives each object several positive anchors and so needs NMS at inference. YOLOv10 (Wang et al., NeurIPS 2024) trains two heads with **consistent dual assignments**: a one-to-many head that supplies dense supervision during training and a one-to-one head, matched with the same metric, that is the only head used at inference. Each object then produces one box and NMS is removed. YOLO26 (Ultralytics, January 2026) keeps both heads at inference and removes the Distribution Focal Loss (DFL) head, which simplifies export to TensorRT, CoreML, and edge runtimes. Its `predict`, `val`, and `export` default to the one-to-many head with NMS for accuracy; pass `nms=False` to run the one-to-one head with no NMS, which costs about 0.6 mAP (YOLO26-L: 55.0 with NMS, 54.4 end-to-end).

<!-- clip one-to-one-match-leaves-no-duplicate -->

### Real-Time DETRs: RT-DETR, D-FINE, RF-DETR

The DETR lineage now competes with YOLO on latency, with NMS-free output and Apache-2.0 code.

- **RT-DETR** (Baidu, CVPR 2024) uses an efficient hybrid encoder and IoU-aware query selection to reach real-time speed.
- **D-FINE** (ICLR 2025) replaces fixed box regression with **Fine-grained Distribution Refinement**: each decoder layer refines a probability distribution over the offset of each box edge, and **Global Optimal Localization Self-Distillation** distills the final layer's distributions into earlier layers.
- **RF-DETR** (Roboflow, ICLR 2026) builds on LW-DETR with a DINOv2 backbone and uses weight-sharing neural architecture search to produce a family of sizes from one training run. The DINOv2 backbone is why it transfers well to small custom datasets.

COCO val2017 numbers below are from Roboflow's RF-DETR README, measured by Roboflow on an NVIDIA T4 with TensorRT FP16 at batch size 1. They are vendor-measured, so rerun them on your own hardware and data before choosing.

| Model | COCO AP50:95 | T4 latency (ms) | Params (M) | License |
|-------|--------------|-----------------|------------|---------|
| YOLO26-S | 47.7 | 2.6 | 9.4 | AGPL-3.0 or Ultralytics Enterprise |
| RF-DETR-S | 53.0 | 3.5 | 32.1 | Apache 2.0 |
| D-FINE-M | 55.0 | 5.4 | 19.2 | Apache 2.0 |
| YOLO26-L | 54.1 | 5.7 | 25.3 | AGPL-3.0 or Ultralytics Enterprise |
| RF-DETR-L | 56.5 | 6.8 | 33.9 | Apache 2.0 |
| D-FINE-X | 59.3 | 11.5 | 62.0 | Apache 2.0 |
| RF-DETR-2XL | 60.1 | 17.2 | 126.9 | PML 1.0 (Roboflow) |

Not every checkpoint in a family shares a license: RF-DETR's N to L sizes are Apache 2.0, while its Atto, Femto, Pico, XL, and 2XL sizes need the `rfdetr_plus` extension under Roboflow's PML 1.0, and D-FINE checkpoints pretrained on Objects365 carry that dataset's terms.

### Licensing: AGPL-3.0 versus Apache 2.0

Ultralytics YOLO code and weights (YOLOv8, YOLO11, YOLO26) are dual-licensed: AGPL-3.0 or a paid Ultralytics Enterprise License. AGPL-3.0 is copyleft with a network clause (section 13): if users interact with a modified version over a network, they must be offered its complete source. Ultralytics states that integrating its software or models into commercial products, internal tools, or production services needs the Enterprise License unless the whole product is released under AGPL-3.0. Apache 2.0 (RT-DETR, D-FINE, RF-DETR N to L, Detectron2, torchvision, MMDetection) allows closed-source commercial use with attribution and a patent grant. For a closed commercial product, the license decision comes before the accuracy comparison: either budget the Enterprise License or start from an Apache-2.0 detector.

### Anchor-Free: FCOS

FCOS (Fully Convolutional One-Stage) predicts, at each foreground pixel, the distance to the four sides of the ground-truth box: (l, r, t, b). A centerness branch suppresses low-quality boxes near object boundaries, partially replacing NMS. No anchor hyperparameters to tune.

---

## 5. Architecture Diagrams

### Faster R-CNN Pipeline (Two-Stage)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    img([Input\n800×1333]) --> bb["CNN backbone\n+ FPN"]
    bb --> fm([Feature maps\nP2-P6])
    subgraph st1["Stage 1 · Region Proposal Network"]
        rpn["RPN\n3×3 conv → objectness + box deltas"] --> prop([~2000 proposals])
    end
    subgraph st2["Stage 2 · Classify + Refine"]
        roi["RoI Align\n7×7 features"] --> cls["FC → softmax · class scores"]
        roi --> reg["FC → box delta · refinement"]
    end
    fm --> rpn
    prop -->|"top-1000 · NMS IoU > 0.7"| roi

    class img,fm,prop io
    class bb,rpn,roi,cls,reg train
```

The two stages are explicit: the RPN narrows ~2000 proposals to a focused top-1000,
then RoI Align crops fixed 7×7 features that two heads classify and refine — accuracy
comes from spending stage 2 only on promising regions.

### YOLO Multi-Scale Prediction (One-Stage)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    img([Input 640×640]) --> bb["Backbone · C2f blocks"]
    bb --> p3([P3 · 80×80])
    bb --> p4([P4 · 40×40])
    bb --> p5([P5 · 20×20])
    p3 --> neck["FPN + PAN neck\ntop-down + bottom-up"]
    p4 --> neck
    p5 --> neck
    neck --> hs["Head · small objects"]
    neck --> hm["Head · medium objects"]
    neck --> hl["Head · large objects"]
    hs --> out(["per cell: 4 box edges · class probs"])
    hm --> out
    hl --> out

    class img,p3,p4,p5,out io
    class bb,neck,hs,hm,hl train
```

A single forward pass predicts boxes and classes on three FPN scales at once, so
small, medium, and large objects each get a dedicated head. There is no second stage
per region, which is why YOLO is faster than the two-stage Faster R-CNN.

### DETR Set Prediction

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    img([Image]) --> bb["ResNet-50"]
    bb --> tok([flattened tokens · H/32 · W/32 × dim 256])
    tok --> enc["Transformer Encoder\n6 layers · self-attention"]
    q([N=100 object queries]) --> dec["Transformer Decoder"]
    enc --> dec
    dec --> ffn["FFN head per query"]
    ffn --> pred(["class + box × N predictions"])
    pred --> hm["Hungarian Matching\nbipartite · no NMS"]

    class img,tok,q,pred io
    class bb,enc,dec,ffn,hm train
```

Detection is reframed as set prediction: 100 learned queries each emit one box, and
bipartite Hungarian matching assigns exactly one prediction per ground-truth object,
which is why DETR needs no anchors and no NMS.

### IoU Visualization

```
  ┌──────────────────┐
  │    Box A         │
  │        ┌─────────┼──────┐
  │        │ A ∩ B   │      │
  │        │         │  B   │
  └────────┼─────────┘      │
           │                │
           └────────────────┘

IoU = area(A ∩ B) / area(A ∪ B)
    = intersection / (area_A + area_B - intersection)
```

### NMS Greedy Suppression

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["Boxes + scores"]) --> sort["Sort by confidence · descending"]
    sort --> pick["Pick highest-scoring box · keep it"]
    pick --> comp["Compute IoU of kept box\nvs each remaining box"]
    comp --> dec{"IoU > threshold\n0.45 default?"}
    dec -->|yes| supp["Suppress overlapping box"]
    dec -->|no| keep2["Retain box for next round"]
    supp --> more{"Boxes remaining?"}
    keep2 --> more
    more -->|yes| pick
    more -->|no| done([Final detections])

    class start,done io
    class sort,pick,comp req
    class supp,keep2 train
    class dec,more mathOp
```

Greedy suppression keeps the top box and deletes anything overlapping it above the
threshold, then repeats — a low threshold in dense crowds wrongly deletes real
neighbors, which is what Soft-NMS decays instead of hard-removing.

### Detector Accuracy Comparison

```mermaid
xychart-beta
    title "COCO mAP by Detector Architecture"
    x-axis ["Faster R-CNN", "YOLOv8-N", "YOLOv8-L", "DETR-R50", "DINO Swin-L"]
    y-axis "mAP (COCO val2017)" 0 --> 70
    bar [37.4, 37.3, 52.9, 42.0, 63.3]
```

From the §8 tradeoff table: the nano YOLO matches Faster R-CNN's accuracy with
3.2M parameters against about 42M, while transformer detectors (DETR, DINO) push mAP highest at the cost of
throughput.

---

## 6. How It Works — Detailed Mechanics

### IoU and NMS Implementation

```python
import torch
from torch import Tensor


def compute_iou(boxes_a: Tensor, boxes_b: Tensor) -> Tensor:
    """
    Compute pairwise IoU between two sets of boxes.
    Args:
        boxes_a: (N, 4) in [x1, y1, x2, y2] format
        boxes_b: (M, 4) in [x1, y1, x2, y2] format
    Returns:
        iou: (N, M) IoU matrix
    """
    # Intersection coordinates
    inter_x1 = torch.max(boxes_a[:, None, 0], boxes_b[None, :, 0])  # (N,M)
    inter_y1 = torch.max(boxes_a[:, None, 1], boxes_b[None, :, 1])
    inter_x2 = torch.min(boxes_a[:, None, 2], boxes_b[None, :, 2])
    inter_y2 = torch.min(boxes_a[:, None, 3], boxes_b[None, :, 3])

    inter_w = (inter_x2 - inter_x1).clamp(min=0)
    inter_h = (inter_y2 - inter_y1).clamp(min=0)
    intersection = inter_w * inter_h  # (N, M)

    area_a = ((boxes_a[:, 2] - boxes_a[:, 0]) *
              (boxes_a[:, 3] - boxes_a[:, 1]))[:, None]  # (N, 1)
    area_b = ((boxes_b[:, 2] - boxes_b[:, 0]) *
              (boxes_b[:, 3] - boxes_b[:, 1]))[None, :]  # (1, M)

    union = area_a + area_b - intersection
    return intersection / union.clamp(min=1e-6)


def nms(boxes: Tensor,
        scores: Tensor,
        iou_threshold: float = 0.45) -> Tensor:
    """
    Standard greedy NMS.
    Args:
        boxes:  (N, 4) [x1, y1, x2, y2]
        scores: (N,) confidence scores
        iou_threshold: suppress boxes with IoU > this value
    Returns:
        keep: indices of boxes to keep
    """
    order = scores.argsort(descending=True)
    keep: list[int] = []

    while order.numel() > 0:
        idx = order[0].item()
        keep.append(idx)
        if order.numel() == 1:
            break
        remaining_boxes = boxes[order[1:]]
        current_box = boxes[idx].unsqueeze(0)
        iou = compute_iou(current_box, remaining_boxes).squeeze(0)
        mask = iou <= iou_threshold
        order = order[1:][mask]

    return torch.tensor(keep, dtype=torch.long)
```

### mAP Calculation

```python
import numpy as np
from numpy.typing import NDArray


def compute_ap(recall: NDArray, precision: NDArray) -> float:
    """
    Average Precision: area under the precision-recall curve, where each
    recall step takes the best precision at that recall or beyond.
    """
    # Prepend sentinel values
    recall    = np.concatenate([[0.0], recall,    [1.0]])
    precision = np.concatenate([[1.0], precision, [0.0]])

    # Make precision monotonically decreasing (right-to-left max)
    for i in range(len(precision) - 2, -1, -1):
        precision[i] = max(precision[i], precision[i + 1])

    # Integrate at recall breakpoints
    indices = np.where(recall[1:] != recall[:-1])[0] + 1
    ap = np.sum((recall[indices] - recall[indices - 1]) * precision[indices])
    return float(ap)


def compute_map(predictions: list[dict],
                ground_truths: list[dict],
                iou_threshold: float = 0.5,
                num_classes: int = 80) -> float:
    """
    predictions: list of {"image_id": int, "boxes": Tensor(N,4),
                           "scores": Tensor(N), "labels": Tensor(N)}
    ground_truths: list of {"image_id": int, "boxes": Tensor(M,4),
                             "labels": Tensor(M)}
    Returns: mAP at given IoU threshold
    """
    aps: list[float] = []

    for cls in range(num_classes):
        tp_list: list[int] = []
        fp_list: list[int] = []
        n_gt = 0

        # Collect per-image GT boxes for this class
        gt_by_image: dict[int, Tensor] = {}
        for gt in ground_truths:
            mask = gt["labels"] == cls
            if mask.any():
                gt_by_image[gt["image_id"]] = gt["boxes"][mask]
                n_gt += mask.sum().item()

        if n_gt == 0:
            continue

        # One ranking over all images, highest score first
        ranked = [(score.item(), pred["image_id"], box)
                  for pred in predictions
                  for box, score, label in zip(
                      pred["boxes"], pred["scores"], pred["labels"])
                  if label == cls]
        ranked.sort(key=lambda r: -r[0])

        for _, img_id, box in ranked:
            gt_boxes = gt_by_image.get(img_id, None)
            if gt_boxes is None or len(gt_boxes) == 0:
                tp_list.append(0)
                fp_list.append(1)
                continue
            iou = compute_iou(box.unsqueeze(0), gt_boxes)
            max_iou, max_idx = iou.max(dim=1)
            if max_iou.item() >= iou_threshold:
                tp_list.append(1)
                fp_list.append(0)
                # Remove matched GT (each GT matched once)
                mask_gt = torch.ones(len(gt_boxes), dtype=torch.bool)
                mask_gt[max_idx] = False
                gt_by_image[img_id] = gt_boxes[mask_gt]
            else:
                tp_list.append(0)
                fp_list.append(1)

        tp_cumsum = np.cumsum(tp_list)
        fp_cumsum = np.cumsum(fp_list)
        precision = tp_cumsum / (tp_cumsum + fp_cumsum + 1e-10)
        recall    = tp_cumsum / (n_gt + 1e-10)
        aps.append(compute_ap(recall, precision))

    return float(np.mean(aps)) if aps else 0.0
```

**What this actually says.** "Walk your predictions from most confident to least, and after each one ask 'how much of the truth have I found, and how clean was I getting there?' — AP is the area under that trace."

Reading down the score-sorted list is what makes AP threshold-free. You never pick a confidence cutoff; you evaluate *every* cutoff at once and integrate, which is why AP compares detectors fairly even when they are calibrated differently.

| Symbol | What it is |
|--------|------------|
| `n_gt` | How many ground-truth boxes of this class exist. The denominator of recall — fixed, never grows |
| `tp_cumsum` | Running count of correct detections so far, going down the sorted list |
| `fp_cumsum` | Running count of wrong ones. Every prediction is exactly one of TP or FP |
| `precision` | `tp / (tp + fp)` — of what I have claimed so far, what fraction was right |
| `recall` | `tp / n_gt` — of everything that exists, what fraction have I found |
| monotone step | The right-to-left `max` — replaces the jagged PR curve with its upper envelope |
| `AP` | Area under that envelope. `sum((recall_i - recall_i-1) x precision_i)` |
| `mAP` | Mean of the per-class APs. The `m` is just an average over classes, nothing more |

**Walk one example.** One class, `n_gt = 4` real objects, 6 predictions already sorted by descending score:

```
  rank  correct?   tp_cum  fp_cum   precision = tp/(tp+fp)   recall = tp/4
    1      TP        1       0        1/1 = 1.0000            0.25
    2      TP        2       0        2/2 = 1.0000            0.50
    3      FP        2       1        2/3 = 0.6667            0.50
    4      TP        3       1        3/4 = 0.7500            0.75
    5      FP        3       2        3/5 = 0.6000            0.75
    6      FP        3       3        3/6 = 0.5000            0.75

  recall stalls at 0.75 -- the 4th object was never detected at any score.

  add sentinels, then take the right-to-left running max (the envelope):
    recall     0.00  0.25  0.50  0.50  0.75  0.75  0.75  1.00
    precision  1.00  1.00  1.00  0.75  0.75  0.60  0.50  0.00

  integrate only where recall actually moved:
    step 1:  (0.25 - 0.00) x 1.00  = 0.2500
    step 2:  (0.50 - 0.25) x 1.00  = 0.2500
    step 3:  (0.75 - 0.50) x 0.75  = 0.1875
    step 4:  (1.00 - 0.75) x 0.00  = 0.0000   <- the missed object, unpaid

  AP = 0.2500 + 0.2500 + 0.1875 + 0.0000 = 0.6875
```

The final term is the lesson: that last quarter of recall was never reached, so it contributes a hard zero and caps AP at `0.6875`. **A missed object costs you a full `1/n_gt` slice of AP no matter how good the rest of the ranking is** — you cannot recover it by being more precise elsewhere.

**Why the right-to-left max exists.** Raw PR curves wobble: rank 3's FP dropped precision to `0.6667`, then rank 4's TP pushed it back to `0.75`. Integrating that sawtooth would make AP depend on where the noise happened to land. The envelope answers the fairer question — "at recall 0.5, what is the best precision achievable at *any* operating point that reaches at least this recall?" — which is why `precision[i] = max(precision[i], precision[i+1])` runs backwards through the array.

<!-- clip walk-down-the-list-to-get-ap -->

**The idea behind it.** COCO's `mAP@[0.5:0.95]` says: "run this whole computation ten times at ten increasingly strict definitions of 'correct', and average the answers."

| Symbol | What it is |
|--------|------------|
| `0.5:0.05:0.95` | Start 0.5, step 0.05, stop 0.95 — the ten IoU thresholds `0.50, 0.55, … 0.95` |
| `mAP@0.5` | PASCAL VOC's metric. Only the first rung of the ladder — loose localization |
| `mAP@0.75` | The strict rung. Roughly "the box edges are basically right" |
| `mAP@[0.5:0.95]` | Plain mean of all ten. The single headline number in every COCO table |

**Walk one example.** One detector's AP at each rung:

```
  IoU threshold   0.50  0.55  0.60  0.65  0.70  0.75  0.80  0.85  0.90  0.95
  AP             0.72  0.70  0.66  0.61  0.55  0.48  0.39  0.28  0.16  0.05

  sum = 4.60      mAP@[0.5:0.95] = 4.60 / 10 = 0.460   ->  reported as 46.0
```

Notice the collapse from `0.72` to `0.05` across the ladder: the same detections that pass at IoU 0.5 mostly fail at 0.95. This is why COCO numbers look so much lower than VOC numbers for the same model — `52.9 mAP` for YOLOv8-L in the Section 8 table is an average over the ladder, and its mAP@0.5 alone would be far higher. Averaging the rungs is deliberate: it makes tight boxes worth points, so a detector cannot top the leaderboard on classification accuracy with sloppy localization.

### Faster R-CNN with torchvision

```python
import torch
import torchvision
from torchvision.models.detection import fasterrcnn_resnet50_fpn_v2
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor
from torch.utils.data import DataLoader
from typing import Any


def build_faster_rcnn(num_classes: int,
                       pretrained: bool = True) -> torch.nn.Module:
    """
    Build Faster R-CNN with ResNet-50-FPN backbone pretrained on COCO.
    num_classes includes background class (background = 0).
    """
    weights = torchvision.models.detection.FasterRCNN_ResNet50_FPN_V2_Weights.COCO_V1
    model = fasterrcnn_resnet50_fpn_v2(weights=weights if pretrained else None)

    # Replace classification head
    in_features: int = model.roi_heads.box_predictor.cls_score.in_features
    model.roi_heads.box_predictor = FastRCNNPredictor(in_features, num_classes)
    return model


def train_step(model: torch.nn.Module,
               images: list[torch.Tensor],
               targets: list[dict[str, torch.Tensor]],
               optimizer: torch.optim.Optimizer) -> dict[str, float]:
    """
    Single training step. torchvision detection models return a dict of losses.
    targets: list of dicts with "boxes" (Tensor[N,4]) and "labels" (Tensor[N]).
    """
    model.train()
    optimizer.zero_grad()
    loss_dict: dict[str, torch.Tensor] = model(images, targets)
    # loss_dict keys: loss_classifier, loss_box_reg, loss_objectness, loss_rpn_box_reg
    total_loss = sum(loss_dict.values())
    total_loss.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
    optimizer.step()
    return {k: v.item() for k, v in loss_dict.items()}


@torch.no_grad()
def inference(model: torch.nn.Module,
              image: torch.Tensor,
              score_threshold: float = 0.5) -> dict[str, Any]:
    """Single image inference. Returns boxes, labels, scores."""
    model.eval()
    outputs = model([image])[0]
    keep = outputs["scores"] >= score_threshold
    return {
        "boxes":  outputs["boxes"][keep],   # (N, 4) [x1,y1,x2,y2]
        "labels": outputs["labels"][keep],  # (N,)
        "scores": outputs["scores"][keep],  # (N,)
    }
```

### Detection Loss Functions

```python
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch import Tensor


def smooth_l1_loss(pred: Tensor, target: Tensor,
                   beta: float = 1.0) -> Tensor:
    """Huber loss for bounding box regression."""
    diff = (pred - target).abs()
    return torch.where(diff < beta,
                       0.5 * diff ** 2 / beta,
                       diff - 0.5 * beta).mean()


def giou_loss(pred_boxes: Tensor, target_boxes: Tensor) -> Tensor:
    """
    Generalized IoU loss — penalizes distance even when boxes don't overlap.
    Both in [x1, y1, x2, y2] format.
    """
    iou = compute_iou(pred_boxes, target_boxes).diagonal()

    # Enclosing box
    enc_x1 = torch.min(pred_boxes[:, 0], target_boxes[:, 0])
    enc_y1 = torch.min(pred_boxes[:, 1], target_boxes[:, 1])
    enc_x2 = torch.max(pred_boxes[:, 2], target_boxes[:, 2])
    enc_y2 = torch.max(pred_boxes[:, 3], target_boxes[:, 3])
    enc_area = (enc_x2 - enc_x1).clamp(0) * (enc_y2 - enc_y1).clamp(0)

    area_sum = (
        (pred_boxes[:, 2] - pred_boxes[:, 0]) *
        (pred_boxes[:, 3] - pred_boxes[:, 1]) +
        (target_boxes[:, 2] - target_boxes[:, 0]) *
        (target_boxes[:, 3] - target_boxes[:, 1])
    )
    union_area = area_sum / (1 + iou)  # iou = I/U and U = area_sum - I
    giou = iou - (enc_area - union_area) / enc_area.clamp(min=1e-6)
    return (1 - giou).mean()
```

**Put simply.** Smooth L1 says: "square the error while it is small so the gradient fades as you close in, but switch to plain absolute error once it is large so one bad box cannot blow up the update."

It is two losses glued together at `beta`, chosen so the value and the slope match at the seam — the curve has no kink and no jump, which is why it trains stably where raw L2 does not.

| Symbol | What it is |
|--------|------------|
| `diff` | `\|pred - target\|`, the absolute coordinate error for one box edge |
| `beta` | The changeover point, default `1.0`. Below it quadratic, at or above it linear |
| `0.5 × diff² / beta` | The quadratic arm. Gradient is `diff / beta` — shrinks toward 0 as the box lands |
| `diff - 0.5 × beta` | The linear arm. Gradient is a constant `1` — capped, regardless of how wrong the box is |
| `- 0.5 × beta` | The offset that makes the two arms meet at exactly the same value when `diff = beta` |

**Walk one example.** `beta = 1.0`, four errors, against what pure L2 would have charged:

```
  diff    branch      smooth L1              pure L2 (0.5 x d^2)   gradient
  0.2     quadratic   0.5 x 0.04   = 0.020   0.020                  0.2
  0.5     quadratic   0.5 x 0.25   = 0.125   0.125                  0.5
  1.0     seam        1.0 - 0.5    = 0.500   0.500                  1.0   <- arms agree
  3.0     linear      3.0 - 0.5    = 2.500   4.500                  1.0
  8.0     linear      8.0 - 0.5    = 7.500  32.000                  1.0
```

At `diff = 8` — one mislabelled or badly-matched anchor — L2 charges `32.0` and hands back a gradient of `8`, enough to wrench the whole batch. Smooth L1 charges `7.5` with a gradient of `1`. **The cap on the gradient, not the cap on the loss, is the point**: outliers stop steering training. Meanwhile the quadratic arm keeps the gradient proportional near zero, so a box that is already close is nudged rather than jerked, which is what makes the final pixel of localization converge.

**What the formula is telling you.** GIoU says: "start from IoU, then charge a penalty for how much empty space the smallest box enclosing both of them wastes."

That second term is a repair for IoU's fatal flaw as a *loss*. Two disjoint boxes both score IoU `0`, whether they are 10 pixels apart or across the image — identical loss, zero gradient, no signal about which direction to move. GIoU breaks the tie.

| Symbol | What it is |
|--------|------------|
| `iou` | Ordinary IoU between the predicted and target box, in `[0, 1]` |
| `enc_area` | Area of the smallest axis-aligned box containing both. Always ≥ union |
| `union_area` | `area_pred + area_target - intersection` — the area the two boxes actually cover |
| `(enc_area - union_area) / enc_area` | Fraction of the enclosing box that is empty. `0` when the boxes coincide |
| `giou` | `iou - that fraction`. Range `(-1, 1]`, unlike IoU's `[0, 1]` |
| `1 - giou` | The loss. `0` for a perfect box, approaching `2` for boxes flung far apart |

**Walk one example.** All boxes 10 × 10, so `area_pred = area_target = 100`:

```
  case          pred            target          inter  union  enclosing   IoU     GIoU     loss
  identical  [0,0,10,10]  [ 0, 0,10,10]          100    100      100    1.0000   1.0000   0.0000
  overlap    [0,0,10,10]  [ 5, 5,15,15]           25    175      225    0.1429  -0.0794   1.0794
  disjoint   [0,0,10,10]  [20,20,30,30]            0    200      900    0.0000  -0.7778   1.7778
  far        [0,0,10,10]  [50,50,60,60]            0    200     3600    0.0000  -0.9444   1.9444
```

<!-- clip lost-boxes-get-a-direction -->

Look at the last two rows. IoU calls them identical — both `0.0000`, both flat. GIoU separates them, `1.7778` versus `1.9444`, and the gradient now points the far box toward the near box's position. **That is the entire contribution of GIoU: a usable gradient in the no-overlap regime**, which is exactly the regime a randomly-initialized detector starts in.

Note the enclosing-box term is also what makes GIoU slower to converge early (the Section 8 tradeoff table): while boxes are disjoint the loss is dominated by "shrink the empty space", which drags boxes together before it starts refining edges. Once they overlap, the term shrinks toward zero and GIoU degenerates gracefully into plain IoU.

---

## 7. Real-World Examples

**Autonomous driving (Waymo Open Dataset)**: the public benchmark that shaped 3D detection. Its perception set has 1,150 scenes of 20 seconds each, recorded with five LiDARs and five cameras at 10 Hz and labelled with 3D boxes. Leaderboards score mAPH (mAP weighted by heading accuracy), because a box with the right position and the wrong heading predicts the wrong future path. The 10 Hz rate sets the latency budget: a detector that takes longer than 100 ms per sweep falls behind the sensor.

**Medical pathology (Paige Prostate)**: the FDA granted De Novo authorization DEN200080 on 2021-09-21 for Paige Prostate, software that flags the area of a prostate biopsy slide most likely to contain cancer for the pathologist to review. It is assistive by design: the pathologist still reads the slide, and the device's job is recall on a gigapixel image no human scans exhaustively. That framing, detection as a pointer for a human rather than a final decision, is the common pattern for regulated detection products.

**Worked example: will the detector even see the object?** A 1920-pixel-wide camera with a 60-degree horizontal field of view has a focal length of `960 / tan(30 deg) = 1,663` pixels. A 30 cm traffic sign at 100 m therefore spans `0.30 x 1,663 / 100 = 5` pixels. The finest feature map of a typical FPN detector (P3) has stride 8, so the whole sign falls inside one cell and its features are averaged with the background. The options follow from the arithmetic: a narrower lens for the forward camera (a 30-degree lens doubles the focal length to about 3,580 pixels, 11 pixels for the sign), a stride-4 P2 level at roughly 4x the compute of P3, or tiling the image at inference time. Doing this calculation before training saves a month of tuning anchors for an object the network cannot resolve.

---

## 8. Tradeoffs

| Architecture | Speed | mAP COCO | Anchor-free | NMS-free | Best For |
|---|---|---|---|---|---|
| Faster R-CNN R50-FPN | ~26 fps (V100) | 37.4 | No | No | High accuracy, offline |
| YOLOv8-N (nano) | 0.33 ms (RTX PRO 6000 TensorRT) | 37.3 | Yes | No | Edge/mobile |
| YOLOv8-L (large) | 1.3 ms (RTX PRO 6000 TensorRT) | 52.9 | Yes | No | Real-time production |
| YOLO26-N (nano) | ~590 fps (T4 TensorRT) | 40.1 e2e | Yes | Yes | Edge/mobile, CPU |
| YOLO26-L (large) | ~160 fps (T4 TensorRT) | 54.4 e2e | Yes | Yes | Real-time production default |
| DETR-R50 | ~28 fps (V100) | 42.0 | Yes | Yes | Crowded scenes |
| DINO-Det Swin-L | ~6 fps | 63.3 | Yes | Yes | SOTA accuracy |

| Loss | Advantage | Disadvantage |
|------|-----------|--------------|
| Smooth L1 | Stable, no gradient explosion | Ignores shape overlap |
| GIoU | Penalizes non-overlapping boxes | Slower convergence early |
| CIoU | Accounts for aspect ratio | More hyperparameters |

---

## 9. When to Use / When NOT to Use

**Use Faster R-CNN when**: accuracy is paramount and throughput below about 25 fps is enough (medical imaging, satellite analysis, quality control where each image is high-value).

**Use a one-stage YOLO (YOLO26 for new work) when**: real-time is required (robotics, drone tracking, security cameras, sports analytics). Default starting point for most production detection systems.

**Use DETR when**: scenes have heavily overlapping objects where NMS fails, or when you want a cleaner end-to-end pipeline without anchor and NMS hyperparameters.

**Do NOT use detection when**: you only need classification (no localization needed — use a classifier, 10x cheaper). Do NOT use heavy two-stage detectors on mobile/edge unless quantized and distilled.

---

## 10. Common Pitfalls

**Pitfall 1: NMS threshold too low in crowded scenes**
A crowd-counting system set NMS IoU threshold to 0.3 (aggressive suppression). In dense pedestrian scenes, legitimate nearby detections were suppressed, causing 40% recall drop. Fix: raise threshold to 0.5–0.6 for crowded scenarios or use Soft-NMS.

**Pitfall 2: Anchor sizes mismatched to dataset object sizes**
A drone detection model used COCO-pretrained anchor sizes (tuned for street-level objects). Drones appear very small (8–20px) in wide-angle footage. Default anchors (32px+) never matched. Fix: re-cluster anchor sizes from the training set using k-means on box dimensions before training.

**Pitfall 3: Score threshold too high at inference**
A production system used score threshold 0.9 to minimize false positives. Recall was 52%. Lowering to 0.5 and adding a downstream rule-based filter raised recall to 84% with acceptable precision. Always tune threshold on a held-out validation set with the actual business SLA (FP cost vs FN cost).

**Pitfall 4: Forgetting to resize both image and annotations**
An engineer resized images from 1920x1080 to 640x640 using cv2 but did not scale the ground-truth bounding boxes. Boxes were still in original pixel coordinates. Loss diverged immediately. Always apply the same scale transform to annotations: `box_xyxy = box_xyxy * scale_factor`.

**Pitfall 5: Batch size too small for detection training**
Detection models with FPN and RPN are sensitive to batch normalization statistics. Training with batch size 1–2 (common when GPU memory is limited) causes noisy BN estimates. Fix: use Synchronized BN across GPUs, or freeze BN and use Group Normalization, or use gradient accumulation to simulate larger batches.

**Pitfall 6: Shipping an AGPL-3.0 detector inside a closed product**
A startup fine-tuned YOLO11 with the `ultralytics` package and served it behind a paid API. During due diligence for an acquisition, the buyer's counsel flagged that the AGPL-3.0 network clause applied to the modified training and inference code and that Ultralytics requires an Enterprise License for closed commercial use. The deal paused until the team bought a license, which they could have avoided by retraining RF-DETR or D-FINE (Apache 2.0) at a similar accuracy and latency. Fix: record the license of every model, checkpoint, and training library in the model card at project start, and treat a license change as a design decision.

**Pitfall 4 as code: the image is resized, the boxes are not.**

```python
# BROKEN: boxes stay in the original pixel coordinates
from torchvision.transforms import v2

img = v2.functional.resize(img, [640, 640])
target = {"boxes": boxes, "labels": labels}      # boxes still for an (h, w) image
```

```python
# FIX: wrap boxes as tv_tensors so every v2 transform moves them with the image
from torchvision import tv_tensors

boxes = tv_tensors.BoundingBoxes(boxes, format="XYXY", canvas_size=(h, w))
img, boxes = v2.Resize((640, 640))(img, boxes)
target = {"boxes": boxes, "labels": labels}
```

Training still runs and the loss still falls, because the model can partly fit any consistent target. mAP stays far below the expected number, and the error only becomes obvious when one batch is drawn with its boxes. With `tv_tensors.BoundingBoxes`, the same `v2` pipeline handles resize, crop and flip for the image and boxes together, so they cannot drift apart. Draw one augmented batch before every long training run.

---

## 11. Technologies & Tools

| Tool | Use Case | Notes |
|------|----------|-------|
| Ultralytics (YOLO26, YOLO11, YOLOv8) | Training & inference | Best DX for production YOLO; YOLO26 ships in `ultralytics` 8.4.0+ |
| Detectron2 (Meta) | Research, Faster R-CNN | Flexible but steep learning curve |
| torchvision.models.detection | Faster R-CNN, SSD, FCOS | Good for quick baselines |
| MMDetection | 50+ detector zoo | Research standard for fair comparison |
| DETR / DINO-Det | Transformer detectors | Official repos on GitHub |
| RF-DETR (`rfdetr`) | Real-time DETR with DINOv2 backbone; detection and segmentation | Apache 2.0 for N to L sizes; PML 1.0 for Plus sizes |
| D-FINE | Real-time DETR with distribution refinement | Apache 2.0; Objects365-pretrained checkpoints carry dataset terms |
| RT-DETR | Baidu real-time DETR | Apache 2.0 |
| ONNX + TensorRT | Production deployment | 2-4x speedup over PyTorch eager |
| Roboflow | Dataset management, annotation | Auto-formats to YOLO/COCO JSON |
| FiftyOne | Dataset visualization, analysis | Visualize mAP, confusion matrix |
| Label Studio | Open-source annotation | Supports bounding boxes, polygons |

---

## 12. Interview Questions with Answers

**Q: What is IoU and what threshold is used for COCO vs PASCAL VOC?**
**Short:** IoU is intersection over union between predicted and ground-truth boxes; PASCAL VOC uses a 0.5 threshold while COCO averages mAP over thresholds 0.5 to 0.95.
IoU (Intersection over Union) measures the overlap between a predicted box and a ground-truth box: IoU = intersection area / union area. A value of 1.0 means perfect overlap; 0.0 means no overlap. PASCAL VOC considers IoU >= 0.5 as a true positive and reports mAP@0.5. COCO computes mAP averaged over 10 thresholds from 0.5 to 0.95 in steps of 0.05 (written mAP@[0.5:0.95]), which is a stricter metric that rewards precise localization.

**Q: Explain the Region Proposal Network (RPN) in Faster R-CNN.**
**Short:** The RPN slides over the backbone feature map evaluating anchors at each location for objectness and box offsets, sharing features instead of running a separate CNN.
The RPN is a small fully convolutional network that slides a 3x3 window over the backbone feature map. At each location it evaluates k anchor boxes (typically 9: 3 scales × 3 aspect ratios), predicting: (1) a two-class objectness score (object vs background) and (2) four box offsets (dx, dy, dw, dh) relative to the anchor. High-scoring proposals (top 1000 training / 300 inference) are passed downstream after NMS with IoU threshold 0.7. The key insight is weight sharing: the RPN reuses backbone features rather than running a separate CNN.

**Q: Why does YOLO divide the image into a grid? What is a limitation of this approach?**
**Short:** YOLO assigns each grid cell responsibility for objects whose center falls inside it, but this causes missed detections when multiple same-class object centers collide in one cell.
YOLO assigns responsibility for detecting an object to the grid cell that contains the object's center. Each cell predicts B bounding boxes and C class probabilities simultaneously in one forward pass, making the model very fast. The limitation is that each cell can predict at most one object per scale, causing missed detections when multiple objects of the same class have overlapping centers — this is called the grid cell collision problem and is partially mitigated by multi-scale prediction in YOLOv3+.

**Q: Your team wants YOLO26 in a closed-source commercial product. What do you check first?**
**Short:** The license: Ultralytics YOLO is AGPL-3.0 or a paid Enterprise License, so either budget the license or pick an Apache-2.0 detector such as RF-DETR or D-FINE.

Ultralytics code and weights are dual-licensed under AGPL-3.0 or its Enterprise License. AGPL-3.0's network clause requires offering complete source to users who interact with a modified version over a network, and Ultralytics states that closed commercial deployment needs the Enterprise License. Apache-2.0 alternatives at similar latency exist: on Roboflow's T4 TensorRT FP16 benchmark, RF-DETR-L reaches 56.5 COCO AP at 6.8 ms against YOLO26-L at 54.1 AP and 5.7 ms. Check per-checkpoint licenses too, since RF-DETR's Plus sizes use PML 1.0 and Objects365-pretrained D-FINE weights carry that dataset's terms.

**Q: What is the Hungarian algorithm and why does DETR use it?**
**Short:** The Hungarian algorithm finds the minimum-cost one-to-one bipartite match between predictions and ground truths, letting DETR skip NMS and anchor heuristics entirely.
The Hungarian algorithm solves the assignment problem: find the minimum-cost one-to-one matching between N predictions and M ground-truth objects. DETR uses it to compute a bipartite matching between the 100 output slots and the ground-truth boxes, ensuring each GT is matched to exactly one prediction (no duplicates). This replaces the need for NMS and anchor matching heuristics. The matching cost combines class probability and box GIoU.

**Q: What is the difference between GIoU, DIoU, and CIoU?**
**Short:** GIoU adds an enclosing-box penalty so non-overlapping boxes still get gradient, DIoU adds a center-distance term, and CIoU further adds an aspect-ratio term.
Standard IoU loss is zero when boxes don't overlap, giving no gradient signal to move a completely wrong box. GIoU (Generalized IoU) adds a term penalizing the fraction of the enclosing box not covered by either box, providing gradient even for non-overlapping cases. DIoU (Distance IoU) adds a term for the normalized distance between box centers, promoting faster convergence. CIoU adds an aspect ratio consistency term on top of DIoU, further stabilizing box shape. YOLOv8 uses CIoU as its regression loss.

**Q: How does NMS work and when does it fail?**
**Short:** NMS suppresses boxes overlapping a kept high-confidence box beyond an IoU threshold, but it wrongly removes real detections in dense crowds of adjacent objects.
NMS sorts boxes by confidence, keeps the highest-scoring box, then suppresses all remaining boxes whose IoU with the kept box exceeds a threshold (0.45 is the YOLOv5 default). It fails in dense crowds where legitimate adjacent objects have high mutual IoU — the suppression removes real detections. Solutions: Soft-NMS (decays scores by a Gaussian function of IoU instead of hard removal), DIoU-NMS (uses center distance instead of IoU), or DETR (no NMS needed).

**Q: What is an FPN and why is it important for detection?**
**Short:** A Feature Pyramid Network merges a bottom-up backbone with a top-down pathway so the detector gets both semantic richness and spatial precision at every scale.
A Feature Pyramid Network (FPN) creates a multi-scale feature hierarchy by combining a bottom-up CNN backbone with a top-down pathway and lateral connections. The bottom-up pass captures semantics (rich features at low resolution); the top-down pass up-samples and merges with high-resolution features that retain spatial detail. This gives the detector access to both semantic richness and spatial precision at every scale, enabling detection of both small and large objects simultaneously.

**Q: What is the role of anchor boxes and what are their disadvantages?**
**Short:** Anchor boxes let the detector predict small offsets instead of absolute coordinates, but they require per-dataset tuning and create severe positive/negative imbalance.
Anchor boxes are pre-defined boxes of various aspect ratios and scales placed at each grid location. The detector predicts offsets relative to anchors, which stabilizes training (predicting small offsets is easier than absolute coordinates). Disadvantages: anchor hyperparameters (sizes, aspect ratios, number) require careful tuning for each dataset; anchor mismatch causes misses; the large number of anchors (100k+) creates a severe class imbalance between positive and negative anchors (addressed by focal loss in RetinaNet). Anchor-free methods (FCOS, YOLOv8) eliminate this complexity.

**Q: How does Focal Loss address class imbalance in one-stage detectors?**
**Short:** Focal loss multiplies cross-entropy by (1-p_t)^gamma to automatically down-weight the vast number of easy background anchors relative to hard foreground ones.
One-stage detectors evaluate ~100k anchor locations per image but have only a handful of true objects. Most anchors are easy negatives (background), which dominate the loss and swamp gradients from hard positives. Focal Loss modifies cross-entropy by multiplying by (1 - p_t)^gamma, where p_t is the model's estimated probability for the correct class. Easy examples (high confidence) have small (1-p_t) and are down-weighted automatically. Hard examples (low confidence, typical of foreground objects) retain high loss weight. Gamma=2.0 is the standard setting.

**Q: What metrics beyond mAP are important for production detection systems?**
**Short:** Average Recall at a fixed detection budget, size-stratified AP for small/medium/large objects, FPS, P50/P99 latency, and false negative rate all matter beyond mAP.
AR (Average Recall) measures the coverage at a fixed number of detections per image (AR@100 in COCO). Small/medium/large AP (AP_S, AP_M, AP_L) breaks down performance by object size. FPS (throughput) and latency (P50/P99 per image) are critical for real-time systems. False negative rate is often more important than precision in safety-critical applications (e.g., pedestrian detection in AV). Memory footprint matters for edge deployment.

**Q: How do you fine-tune a pretrained COCO detector on a custom dataset?**
**Short:** Replace the classification head, re-cluster anchors if object sizes differ from COCO, and use a lower backbone LR with a higher head LR during fine-tuning.
Start from COCO-pretrained weights which provide rich detection priors. Replace the classification head with a new linear layer sized for your number of classes (including background). If your object sizes differ significantly from COCO, re-cluster anchor sizes from your dataset. Use a lower learning rate for the backbone (1e-4) and higher for the new head (1e-3). Apply the same augmentation pipeline used during COCO pretraining. Train for 12–24 epochs with cosine LR schedule; evaluate mAP@[0.5:0.95] on a held-out validation set.

**Q: What is the difference between mAP@0.5 and mAP@[0.5:0.95]?**
**Short:** mAP@0.5 accepts any box with 50% overlap, while mAP@[0.5:0.95] averages across ten stricter thresholds, rewarding precise rather than merely roughly correct boxes.
mAP@0.5 considers a detection correct if IoU with the ground truth exceeds 0.5. mAP@[0.5:0.95] averages mAP over 10 thresholds: 0.50, 0.55, ..., 0.95. The higher thresholds (0.75, 0.90, 0.95) reward precise localization. A detector with sloppy but roughly correct boxes scores well on mAP@0.5 but poorly on mAP@[0.5:0.95]. COCO uses the latter as its primary metric, making it a stricter and more informative evaluation.

**Q: What is Soft-NMS and when should you use it?**
**Short:** Soft-NMS decays overlapping boxes' scores by a Gaussian function of IoU instead of hard-suppressing them, improving AP in dense crowd detection scenarios.
Soft-NMS decays the confidence score of overlapping boxes by a Gaussian function of their IoU with the selected box, rather than hard suppression. Boxes that strongly overlap the selected box get low scores and are filtered out at the final score threshold. Boxes with moderate overlap survive with reduced scores. Use Soft-NMS in dense crowd detection (pedestrian counting, sports tracking) where hard NMS suppresses legitimate adjacent detections. It typically improves AP by 1–2 points in dense scenarios.

**Q: How does Faster R-CNN handle multi-scale detection?**
**Short:** FPN attaches the RPN to five feature-pyramid levels, assigning small anchors to high-resolution levels and each RoI to a level chosen by its box size.
Modern Faster R-CNN uses FPN: the RPN attaches to all five FPN levels (P2–P6). Anchor sizes are assigned to levels — small anchors to high-resolution P2, large anchors to low-resolution P6. RoI pooling is replaced by RoI Align, which uses bilinear interpolation to extract features without quantization artifacts. The level for each RoI is assigned based on its size using the formula: level = clip(floor(lvl_0 + log2(sqrt(wh)/224)), P2, P5). This ensures each object is detected at the appropriate feature scale.

**Q: What is the COCO benchmark and what does AP_S, AP_M, AP_L measure?**
**Short:** COCO covers 80 categories across 330k images and breaks accuracy down by object area into small, medium, and large AP, with small objects remaining hardest.
COCO (Common Objects in Context) is the primary detection benchmark with 80 object categories, 330k images, and 1.5M object instances. AP_S measures AP for small objects (area < 32x32 pixels), AP_M for medium (32x32 to 96x96), and AP_L for large (> 96x96). Small object detection is the hardest sub-problem — state-of-the-art models still struggle with AP_S < 30. Models with FPN significantly outperform those without on AP_S.

**Q: What is the core difference between one-stage and two-stage object detectors?**
**Short:** Two-stage detectors first propose regions then classify them for higher accuracy on small objects, while one-stage detectors predict directly for much higher speed.
Two-stage detectors first generate region proposals and then classify each one, while one-stage detectors predict boxes and classes directly in a single pass over a dense grid. Two-stage models like Faster R-CNN are more accurate on small and overlapping objects because the second stage refines a focused set of proposals, but they run slower, at about 26 fps on a V100 for a ResNet-50 FPN. One-stage models like YOLO and SSD skip the second stage and run faster. They must handle the massive background imbalance in training, for example with hard negative mining (SSD) or focal loss (RetinaNet). Choose two-stage for offline high-accuracy work and one-stage for real-time.

**Q: How does YOLOv10 remove NMS while keeping YOLO's dense training signal?**
**Short:** Consistent dual assignments: a one-to-many head gives dense supervision in training, a one-to-one head matched by the same metric is used alone at inference, so each object yields one box.

One-to-many assignment gives each object several positive predictions, which trains fast but produces duplicates that NMS must remove. One-to-one assignment, as in DETR, produces one prediction per object but gives sparse supervision and slow training. YOLOv10 trains both heads on a shared backbone and uses the same matching metric for both so their rankings agree. At inference only the one-to-one head runs, so there are no duplicates and no NMS. YOLO26 ships both heads: the default path still runs NMS, and `nms=False` selects the one-to-one head, which removes the NMS IoU threshold and the NMS step from the export graph.

**Q: What does D-FINE change about box regression compared with predicting four coordinates?**
**Short:** It predicts a probability distribution over each box edge's offset and refines it layer by layer, then distills the last layer's distributions into earlier layers.

A standard detector regresses four numbers per box, and an L1 or IoU loss pushes them toward the target. D-FINE's Fine-grained Distribution Refinement has each decoder layer output a distribution over offsets for each of the four edges, and each later layer refines the previous one's distribution rather than predicting from scratch. Global Optimal Localization Self-Distillation then uses the final layer's refined distributions as soft targets for earlier layers. The distribution carries localization uncertainty, which helps on blurred or occluded edges, and the distillation adds accuracy at no inference cost.

**Q: Why does DETR converge slowly and how does Deformable DETR fix it?**
**Short:** DETR needs about 500 epochs because global attention and Hungarian matching are slow to stabilize; Deformable DETR's sparse key-point sampling cuts that to about 50.
DETR needs roughly 500 training epochs because its global attention must learn from scratch which image regions each object query should attend to. The Hungarian matching is also unstable early in training, and dense self-attention over every feature token is expensive at high resolution. Deformable DETR replaces dense attention with deformable attention that samples a small set of key points per query, cutting training to about 50 epochs and markedly improving small-object AP.

---

## 13. Best Practices

1. Start with YOLO26 (Ultralytics 8.4.0+, January 2026) pretrained on COCO for any real-time application. It drops DFL, and exporting with `nms=False` gives an NMS-free graph that simplifies TensorRT and edge export; YOLO26-L reaches 54.4 COCO mAP end-to-end at 6.2 ms on a T4.
2. Use GIoU or CIoU loss for box regression instead of Smooth L1 — faster convergence and higher mAP, especially for oddly-shaped or non-overlapping boxes during early training.
3. Validate anchor sizes before training: run k-means clustering (k=9) on your training set box dimensions and compare to the default COCO anchors. Mismatched anchors can cost 5–10 mAP points.
4. Apply mosaic augmentation (YOLOv5+): randomly combines 4 training images into one, exposing the model to objects at non-standard scales and positions. Improves small object AP significantly.
5. Use multi-scale training: randomly vary input resolution within a range (e.g., 480–800px) during training. At inference, test at multiple scales and average predictions (TTA) for +1–3 mAP.
6. Set NMS IoU threshold based on expected scene density: 0.45 for typical scenes, 0.5–0.65 for dense crowds.
7. Monitor per-class AP in addition to mAP. Classes with AP < 0.3 likely need more training data or targeted augmentation.
8. Export to TensorRT INT8 for edge deployment: 4x faster than FP32, < 1% mAP drop with proper calibration dataset (500–1000 representative images).
9. Use WBF (Weighted Boxes Fusion) instead of NMS when ensembling multiple models — it averages overlapping boxes rather than discarding them, which typically improves precision by 1–2 points.
10. For custom datasets, allocate at least 100 annotated instances per class for reliable detection. Below 50 per class, the model usually cannot learn reliable features.

---

## 14. Case Study

**Problem**: A logistics company needs to detect packages, labels, and damage indicators on a conveyor belt at 60 fps. Camera: 1920x1080 at 60Hz, GPU: A10G (24GB VRAM).

**Baseline**: YOLOv8-L fine-tuned on 5,000 annotated frames (3 classes: package, label, damage).

Training setup:
- Input resolution: 640x640
- Batch size: 32 (gradient accumulation to simulate 64)
- AdamW LR 1e-3, cosine schedule, 100 epochs
- Mosaic augmentation enabled
- COCO pretrained weights

Results: mAP@0.5 = 0.847, mAP@[0.5:0.95] = 0.612. Inference: 15ms per image (67 fps) — meets the 60 fps SLA.

**Problem discovered**: damage class AP = 0.31 (far below others at 0.89+). Damage regions are small (< 30x30 px) and rare (3% of images).

**Fix**:
1. Collected 2,000 additional damage-specific images via targeted annotation.
2. Used SAHI (Slicing Aided Hyper Inference): sliced each frame into 8 overlapping 640x640 tiles at full resolution, ran the detector on each tile, merged the predictions. This improved AP_S for damage class from 0.31 to 0.58.
3. Applied class-weighted loss: damage class weight = 3.0.

**Final results**: damage AP = 0.63, overall mAP@0.5 = 0.891. Deployed as a TensorRT FP16 engine, 8ms per pass. All 8 tiles of a frame take 64ms, about 15 fps, so tiling each frame misses the 60 fps SLA. The full-frame pass therefore runs on each frame, and one tile of a stored frame runs after it: 8 + 8 = 16ms, inside the 16.7ms of a 60 fps frame. A stored frame is done after 8 frames (133ms), so about 7 frames per second get the full tiled pass, one for each package.

**BROKEN → FIX: shrinking the frame to the model's input size.** Small-object recall is mostly decided before the network runs.

```python
from collections.abc import Callable

import torch
import torch.nn.functional as F
from torchvision.ops import batched_nms

# detect(image CHW) -> (boxes xyxy (N, 4), scores (N,), labels (N,))
Detector = Callable[[torch.Tensor], tuple[torch.Tensor, torch.Tensor, torch.Tensor]]


# BROKEN: letterbox the whole 1920x1080 frame down to the 640 px model input
def detect_broken(frame: torch.Tensor, detect: Detector) -> tuple[torch.Tensor, ...]:
    small = F.interpolate(frame[None], scale_factor=640 / 1920, mode="bilinear")[0]
    boxes, scores, labels = detect(small)
    return boxes * (1920 / 640), scores, labels   # a 30x30 px dent was 10x10 px when the model saw it
```

```python
# FIX: run the detector on overlapping native-resolution tiles, then de-duplicate
def _starts(length: int, tile: int, step: int) -> list[int]:
    starts = list(range(0, max(length - tile, 0) + 1, step))
    if starts[-1] + tile < length:
        starts.append(length - tile)               # last tile flush with the edge
    return starts


def detect_sliced(frame: torch.Tensor, detect: Detector, tile: int = 640,
                  overlap: float = 0.2, iou: float = 0.5) -> tuple[torch.Tensor, ...]:
    _, h, w = frame.shape
    step = int(tile * (1 - overlap))
    boxes, scores, labels = [], [], []
    for y in _starts(h, tile, step):
        for x in _starts(w, tile, step):
            b, s, l = detect(frame[:, y:y + tile, x:x + tile])
            boxes.append(b + torch.tensor([x, y, x, y], dtype=b.dtype))   # back to frame coords
            scores.append(s)
            labels.append(l)
    b, s, l = torch.cat(boxes), torch.cat(scores), torch.cat(labels)
    keep = batched_nms(b, s, l, iou)               # objects seen by two overlapping tiles
    return b[keep], s[keep], l[keep]
```

<!-- clip tiles-keep-the-dent-big -->

Downscaling by 3x shrinks a 30x30 px damage region to 10x10 px, which covers barely one cell of the detector's finest stride-8 feature map and leaves only about 100 pixels of texture to recognise; tiling keeps it at 30x30 (900 pixels). For a 1920x1080 frame with 640 px tiles and 20% overlap the start positions are x = 0, 512, 1024, 1280 and y = 0, 440, so 8 tiles per frame. At 8 ms per pass that is 64 ms, which does not fit the 16.7 ms of a 60 fps frame, so the tiled pass runs on a stored frame, one tile at a time, next to the full-frame pass. Add one full-frame pass to the merge so a package larger than a tile is not cut into pieces.
