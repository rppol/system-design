# Semi-Supervised Learning — Deep Dive

> Deep dive extending §4.4 of the parent module
> [active_learning_and_weak_supervision](active_learning_and_weak_supervision.md), which names pseudo-labeling and
> FixMatch but does not develop them. This file is the mechanics: the three assumptions
> that decide whether unlabeled data helps, self-training and its confirmation-bias trap,
> consistency regularization (Pi-model, Mean Teacher), FixMatch/MixMatch, and graph-based
> label propagation. Cross-links: `../graph_neural_networks/graph_neural_networks.md`,
> `../computer_vision/self_supervised_vision.md`,
> `../self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md`.

## 1. Concept Overview

Semi-supervised learning (SSL) trains on a small labeled set `L` together with a large unlabeled set `U`, where typically `|U| >> |L|` (e.g. 40 labeled and 50,000 unlabeled CIFAR-10 images). It sits between supervised learning (all labels) and unsupervised learning (no labels), and it answers one question that dominates real projects: **when the unlabeled data is nearly free, can it lift accuracy that the handful of labels alone cannot reach?**

The answer is conditional. Unlabeled data carries information about the *marginal* distribution `p(x)` — where the data clusters, which manifold it lives on — but nothing directly about `p(y|x)`. SSL only helps when the structure of `p(x)` is informative about `p(y|x)`; that link is exactly what the three SSL assumptions (smoothness, cluster/low-density, manifold; §3) formalize. When those assumptions hold, modern SSL closes most of the gap to fully-supervised training: **FixMatch reaches ~88% test accuracy on CIFAR-10 with only 40 labels (4 per class) and ~95% with 250, versus ~95% for the fully-supervised model trained on all 50,000 labels.** When they are violated, SSL can *hurt* — adding unlabeled data drives accuracy *below* the supervised-only baseline.

SSL is distinct from two neighbors it is constantly confused with. **Self-supervised pretraining** (SimCLR, MAE, BERT) also uses unlabeled data, but it learns a task-agnostic representation via a pretext task and only sees labels in a separate fine-tuning stage; SSL uses labels and unlabeled data *jointly in one objective*. **Active learning** (the parent module) reduces the *number* of gold labels a human must supply by choosing the most informative ones; SSL exploits unlabeled data *without* asking for more labels. The three are complementary and often stacked.

---

## 2. Intuition

One-line analogy: a student given ten worked examples and a thousand unworked problems can still learn a lot — the unworked problems reveal which problems look alike, so the ten worked answers "spread" to their neighbors.

Mental model: the labeled points pin down a few locations; the unlabeled cloud reveals the shape of the terrain between them. If the terrain has valleys (dense clusters) separated by ridges (low-density gaps), the decision boundary should run along the ridges — and unlabeled data is what makes the ridges visible. With only labels you would draw a boundary that cuts straight through a valley.

<!-- clip unlabeled-points-show-the-gap -->

Why it matters: labels are the budget-limited resource; raw data is usually abundant and cheap. A team with 200 labeled medical images and 200,000 unlabeled scans can either train on 200 (and overfit) or let the 200,000 shape the representation and the boundary. That is often the difference between a 70% and an 88% classifier at zero extra labeling cost.

Key insight: **unlabeled data tells you where the data is, not what it means.** SSL turns "where the data is" into a usable training signal by *assuming* the label surface is smooth and the boundary lives in the sparse regions. The whole game is (a) picking methods whose assumptions match your data and (b) not letting the model's early wrong guesses feed back into itself (confirmation bias).

---

## 3. Core Principles

**The three SSL assumptions.** Every SSL method leans on at least one of these, and it *silently fails* when they do not hold for your data:

1. **Smoothness (continuity) assumption.** If two points are close in input space, their labels are likely the same. This licenses consistency regularization: a perturbed input should get the same prediction.
2. **Cluster / low-density-separation assumption.** Points in the same cluster share a label, so the decision boundary should pass through *low-density* regions, not dense ones. This licenses entropy minimization and pseudo-labeling (push the boundary out of the dense clusters).
3. **Manifold assumption.** High-dimensional data lies near a much lower-dimensional manifold, and the label varies smoothly *along* the manifold. This licenses graph-based methods that measure distance along the data manifold rather than in raw pixel/token space.

**Consistency is a free supervision signal.** For unlabeled `x`, you do not know `y`, but you *do* know that a label-preserving transform of `x` (crop, flip, dropout, EMA of weights) must not change the prediction. Enforcing that invariance is a loss you can compute without any label.

**Entropy minimization sharpens the boundary.** Confident predictions on unlabeled data push the boundary away from dense regions (the low-density assumption made into a loss). Overdone, it collapses everything to one class — hence it is always paired with a supervised anchor.

**Pseudo-labels are only as good as their calibration.** Self-training treats confident predictions as truth. If the model is over-confident (typical for deep nets), a low confidence bar admits wrong labels that the model then *reinforces* — confirmation bias. High thresholds and strong augmentation are the guardrails.

**When SSL hurts.** If `p(x)` structure is unrelated to `p(y|x)` (assumptions violated), or the unlabeled set's class distribution differs from the labeled set's (distribution mismatch — e.g. `U` contains out-of-distribution classes), the extra "signal" is noise or bias, and SSL underperforms the supervised baseline. Always keep a supervised-only baseline to detect this.

---

## 4. Types / Architectures / Strategies

### 4.1 The three assumptions and what they license

| Assumption | Statement | Methods it licenses | Fails when |
|-----------|-----------|--------------------|-----------|
| Smoothness | close inputs -> same label | Consistency reg (Pi, Mean Teacher, UDA) | Classes interleave finely |
| Cluster / low-density | boundary lies in sparse regions | Pseudo-labeling, entropy min, S3VM | Clusters mix classes |
| Manifold | data on low-dim manifold; label smooth along it | Label propagation/spreading, graph SSL | No manifold structure |

### 4.2 Family taxonomy

| Family | Core idea | Representative methods |
|--------|-----------|-----------------------|
| Self-training | model labels its own confident unlabeled data | Pseudo-labeling, Noisy Student |
| Consistency regularization | invariance to perturbation | Pi-model, Temporal Ensembling, Mean Teacher, UDA |
| Hybrid / holistic | consistency + pseudo-label + mixup + sharpening | MixMatch, ReMixMatch, **FixMatch** |
| Graph-based (transductive) | diffuse labels over a similarity graph | Label Propagation, Label Spreading |
| Multi-view | two feature views teach each other | Co-training, Tri-training |
| Generative | model `p(x,y)` jointly | SSL-VAE, GAN-based |

### 4.3 Self-training / pseudo-labeling

Train on `L`, predict on `U`, keep predictions whose confidence exceeds `tau`, add them to the training set with their predicted (hard) label, retrain, repeat. Simple and model-agnostic. The failure mode is **confirmation bias**: an early mistake becomes a training label, the model grows *more* confident in it, and the error compounds. Controls: a high `tau` (0.9–0.95), calibrating probabilities before thresholding, capping how many pseudo-labels are added per round, and re-deriving pseudo-labels each round rather than freezing them. **Noisy Student** (Xie et al., 2020) is self-training done at scale: a larger student is trained on teacher pseudo-labels *with noise* (dropout, stochastic depth, RandAugment) added to the student, which is what lets it surpass the teacher.

### 4.4 Consistency regularization

The loss is `d(f(aug1(x)), f(aug2(x)))` on unlabeled `x`, for some distance `d` (MSE or KL). Variants differ in what provides the second, more stable prediction (the "target"):

| Method | Target comes from | Note |
|--------|-------------------|------|
| Pi-model | a second stochastic forward pass (different dropout/aug) | Two forward passes per step; noisy target |
| Temporal Ensembling | EMA of the model's *past predictions* per example | Stable target, but stores a prediction vector per example (memory) |
| Mean Teacher | prediction of an **EMA of the model's weights** (teacher) | Averages weights not predictions; scales to large `U`; the standard |

**Mean Teacher (Tarvainen & Valpola, 2017)** keeps a "teacher" network whose weights are an exponential moving average of the "student": `theta_teacher = decay * theta_teacher + (1 - decay) * theta_student`, with `decay ~ 0.999`. The teacher gives more stable targets than any single noisy forward pass, and averaging in weight space is cheaper and smoother than averaging predictions.

### 4.5 FixMatch and holistic methods

**FixMatch (Sohn et al., 2020)** is the dominant modern recipe because it is simple and strong. For each unlabeled image it (1) computes a prediction on a **weakly** augmented view (flip + shift), (2) keeps it *only if* the max softmax probability exceeds `tau = 0.95`, hardening it into a one-hot pseudo-label, and (3) trains the model to predict that pseudo-label on a **strongly** augmented view (RandAugment + Cutout) via cross-entropy. The asymmetry is the crux: the weak view yields a *reliable* target; the strong view is the *hard* input the model must learn to be invariant to. FixMatch = confidence-thresholded pseudo-labeling + strong-augmentation consistency, unified.

Precursors it subsumes:

- **MixMatch (Berthelot et al., 2019):** average predictions over K augmentations of an unlabeled image, **sharpen** the average (temperature `T` on the softmax) into a soft pseudo-label, then **mixup** labeled and unlabeled examples and train on the mixed targets. Sharpening implements entropy minimization; mixup enforces linear-in-between smoothness.
- **ReMixMatch:** adds *distribution alignment* (make pseudo-label marginals match the labeled-set class distribution) and *augmentation anchoring*.
- **UDA (Unsupervised Data Augmentation):** consistency between a prediction on the original unlabeled input and on an *advanced-augmentation* view (RandAugment for images, back-translation for text). UDA is what made consistency SSL work well for NLP.

### 4.6 Graph-based / transductive (label propagation & spreading)

Build a similarity graph over *all* points (labeled + unlabeled) — usually kNN or an RBF kernel — then let labels diffuse from labeled nodes to unlabeled neighbors, so the manifold assumption does the work. **Label Propagation** clamps the seed labels; **Label Spreading** uses a normalized graph Laplacian and allows soft relabeling (parameter `alpha`), which is more robust to label noise. These are **transductive**: they output labels only for the specific points in the graph, not a function you can apply to new data — to generalize you train an inductive model on the propagated labels afterward. This is the SSL cousin of the message-passing idea in `../graph_neural_networks/graph_neural_networks.md` (a GCN is essentially learnable, feature-aware label propagation).

### 4.7 Co-training, entropy minimization

- **Co-training (Blum & Mitchell, 1998):** requires two conditionally-independent feature *views* (e.g. a web page's text and its inbound-link text). Train one classifier per view; each labels the unlabeled examples it is most confident about and hands them to the *other* classifier. Works only when the two views are genuinely complementary and each is sufficient on its own. **Tri-training** relaxes the view requirement using three models and majority agreement.
- **Entropy minimization (Grandvalet & Bengio, 2005):** add `-Σ p log p` on unlabeled predictions to the loss so the model is *confident* on unlabeled data, pushing the boundary into low-density regions. Rarely used alone (it can collapse to a single class); it is a component inside MixMatch (via sharpening) and is implicit in FixMatch's hard pseudo-labels.

### 4.8 Foundation-feature baselines (frozen encoder + linear probe or kNN)

FixMatch-era results (2020) start from a randomly initialized WideResNet. A 2026 project starts from a frozen foundation encoder such as DINOv2, DINOv3, CLIP, or SigLIP, and that changes what SSL has to beat. The encoder already places same-class images close together, so the cluster and manifold assumptions that SSL relies on are satisfied by the features before any SSL loss runs.

- **Linear probe:** embed every image once with the frozen encoder, then fit logistic regression on the labeled embeddings. DINOv2 ViT-g/14 reaches 86.5% ImageNet top-1 this way and 83.5% with a 20-nearest-neighbor classifier, with no fine-tuning (Oquab et al., 2023).
- **kNN pseudo-labels:** label each unlabeled embedding by a vote of its k labeled neighbors, keep the confident ones, and train the probe on both. This is label propagation in a good feature space and runs in minutes on a CPU.
- **Zero-shot:** a CLIP-family model can classify from class names alone, about 95% on CIFAR-10 for CLIP ViT-L/14 (Radford et al., 2021), which is above the 40-label FixMatch result in 5.4.

The USB benchmark (Wang et al., NeurIPS 2022) reran classic SSL methods on pretrained ViTs and found they need far fewer iterations and the gap between methods shrinks. In practice the frozen-feature baseline often gets within a few points of full FixMatch at less than 1% of its training compute. SSL still adds value when the domain is far from web images (medical scans, satellite, industrial inspection) and the frozen features do not separate the classes, or when the last few points of accuracy pay for a full fine-tuning run.

---

## 5. Architecture Diagrams

### 5.1 FixMatch: weak-view pseudo-label, strong-view consistency

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    u([unlabeled image u]) --> wa["weak aug\nflip + shift"]
    wa --> mw["model f_theta"]
    mw --> q["softmax q\nover K classes"]
    q --> gate{"max(q) >= tau\n(0.95)?"}
    gate -->|"no"| drop([discard: no loss])
    gate -->|"yes"| ph["pseudo-label\nq-hat = argmax q"]
    u --> sa["strong aug\nRandAugment + Cutout"]
    sa --> ms["model f_theta"]
    ms --> ps["softmax p_strong"]
    ph --> ce["cross-entropy\nH(q-hat, p_strong)"]
    ps --> ce

    class u,drop io
    class wa,sa,q,ph,ps mathOp
    class mw,ms train
    class gate req
    class ce mathOp
```

*The pseudo-label is derived from the reliable weak view and applied only if confident; the loss makes the model reproduce it on the hard strong view. `mw` and `ms` are the same weights `f_theta`. This asymmetry is why FixMatch avoids the confirmation bias that plain pseudo-labeling suffers.*

### 5.2 Self-training / pseudo-labeling loop

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    L([labeled seed set L]) --> tr["train model f_theta"]
    tr --> pr["predict on\nunlabeled pool U"]
    pr --> gate{"confidence >= tau?"}
    gate -->|"no: keep unlabeled"| ku([leave in U])
    gate -->|"yes"| add["add high-confidence\npseudo-labels to L"]
    add --> tr
    tr --> fin([final model])

    class L,ku,fin io
    class tr,add train
    class pr mathOp
    class gate req
```

*Each round re-derives pseudo-labels from the current model. A low `tau` here is exactly where confirmation bias enters: wrong-but-confident labels feed back into `L` and compound.*

### 5.3 Label propagation over a similarity graph (transductive)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    P([seed label +]) -->|"sim 0.9"| u1["u1"]
    u1 -->|"sim 0.8"| u2["u2"]
    N([seed label -]) -->|"sim 0.9"| u4["u4"]
    u4 -->|"sim 0.7"| u3["u3"]
    u2 -.->|"sim 0.1 low-density gap"| u3

    class P base
    class N req
    class u1,u2 train
    class u4,u3 req
```

*Labels diffuse along high-similarity edges: `u1,u2` absorb positive (green), `u3,u4` absorb negative (red). The dotted low-weight edge marks the sparse region where the boundary lands — the manifold and low-density assumptions working together. Predictions exist only for these graph nodes (transductive).*

### 5.4 Accuracy vs number of labeled examples: supervised vs SSL

```mermaid
xychart-beta
    title "CIFAR-10 test accuracy vs labeled examples (labels log-spaced)"
    x-axis "labeled examples" [40, 250, 1000, 4000, 50000]
    y-axis "test accuracy (%)" 20 --> 100
    line "supervised only" [30, 52, 70, 84, 95]
    line "FixMatch (SSL)" [88, 95, 95, 96, 96]
```

*Upper line = FixMatch (SSL) using the 50,000-image unlabeled pool; lower line = supervised-only on the same labels. SSL's advantage is enormous in the low-label regime (40 labels: ~88% vs ~30%) and vanishes as labels approach the full set — the classic SSL payoff curve.*

---

## 6. How It Works — Detailed Mechanics

### 6.1 Pseudo-labeling with a confidence threshold

```python
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch import Tensor


@torch.no_grad()
def confident_pseudo_labels(
    model: nn.Module, u: Tensor, tau: float = 0.95
) -> tuple[Tensor, Tensor]:
    """Return (indices_kept, hard_pseudo_labels) for unlabeled batch `u`.

    Only predictions with max softmax probability >= tau are kept. A LOW tau is
    the classic confirmation-bias trap: wrong-but-confident labels get baked in.
    """
    probs = F.softmax(model(u), dim=1)
    max_probs, hard = probs.max(dim=1)
    keep = (max_probs >= tau).nonzero(as_tuple=True)[0]
    return keep, hard[keep]
```

**What this actually says.** "Only promote a guess to a training label when the model is at least `tau` sure of it — because every guess you promote becomes something the model will be trained to believe more strongly next round."

`tau` is not a tuning knob you sweep for accuracy. It is a bound on how much wrong supervision you are willing to manufacture, and it compounds: a bad label admitted at round 1 is reinforced at rounds 2, 3, and 4.

| Symbol | What it is |
|--------|------------|
| `tau` | Confidence bar. Standard is `0.95`; `0.9-0.95` is the usable range per §4.3 |
| `max_probs` | The top softmax value per unlabeled example — the model's confidence in its own guess |
| `hard` | The `argmax` class index. "Hard" = one-hot, all the soft probability discarded |
| `keep` | Indices clearing the bar. Everything else is dropped this round, not labeled wrongly |
| `@torch.no_grad()` | No gradient through pseudo-label generation. The target must be a constant, not something the model can optimize |

**Walk one example.** Assume a *calibrated* model, so "confidence `p`" really does mean "right `p` of the time." Then `tau` directly bounds the wrong labels you inject:

```
   tau     worst-case wrong rate     wrong labels per 100,000 accepted
   0.60           40%                          40,000
   0.80           20%                          20,000
   0.90           10%                          10,000
   0.95            5%                           5,000
```

Moving `tau` from `0.90` to `0.95` halves the injected noise, from 10,000 wrong labels to 5,000. That is the entire argument for the high bar, and it is why `0.95` — not `0.5`, not `0.7` — is the FixMatch default.

**Now the part the table hides.** That analysis assumed calibration, and deep networks are systematically *over*-confident: a network reporting `0.95` may be right only 70% of the time. Under that miscalibration, `tau = 0.95` is not admitting 5% noise — it is admitting 30%. The bound does not fail gracefully; it fails silently, because the accepted labels look maximally confident on the way in. This is why §3 states pseudo-labels are "only as good as their calibration," and why temperature scaling before thresholding is worth the small dev set it costs.

**Why the confidence bar is a coverage dial too.** Raising `tau` does not only cut noise — it cuts how much of `U` you use at all. At the start of training almost nothing clears `0.95`, so a high bar means you train on `L` alone for a while. That is the intended behavior, not a failure: you want the model competent before it starts teaching itself.

### 6.2 FixMatch training step (the core recipe)

```python
def fixmatch_step(
    model: nn.Module,
    x_lab: Tensor,          # weakly-augmented labeled batch
    y_lab: Tensor,          # true labels
    u_weak: Tensor,         # weakly-augmented unlabeled batch
    u_strong: Tensor,       # strongly-augmented SAME unlabeled batch
    tau: float = 0.95,
    lambda_u: float = 1.0,
) -> tuple[Tensor, Tensor]:
    """One FixMatch optimization step.

    Supervised CE on labeled data + masked consistency CE on unlabeled data,
    where the target is the hard pseudo-label from the WEAK view (no gradient),
    and the input the loss is applied to is the STRONG view.
    Returns (total_loss, fraction_of_U_used).
    """
    # supervised term
    loss_sup = F.cross_entropy(model(x_lab), y_lab)

    # pseudo-labels from the weak view — detached target, no gradient flows in
    with torch.no_grad():
        probs_weak = F.softmax(model(u_weak), dim=1)
        max_probs, pseudo = probs_weak.max(dim=1)
        mask = (max_probs >= tau).float()          # 1.0 where confident

    # consistency term: predict the hard pseudo-label on the strong view
    logits_strong = model(u_strong)
    loss_u_per = F.cross_entropy(logits_strong, pseudo, reduction="none")
    loss_unsup = (loss_u_per * mask).mean()

    total = loss_sup + lambda_u * loss_unsup
    return total, mask.mean()   # mask.mean() = coverage of the unlabeled batch
```

Early in training almost every unlabeled example is below `tau`, so `mask.mean()` is near 0 and the model learns mostly from `L`; as it improves, coverage climbs toward 1 and `U` dominates. This *self-paced* ramp is why FixMatch needs no explicit `lambda_u` schedule (it fixes `lambda_u = 1`).

**The idea behind it.** "Ask the easy version of the question, and if you are confident in the answer, force yourself to give that same answer to the hard version."

Everything in FixMatch follows from that asymmetry. The weak view exists to produce a target you can trust; the strong view exists to be difficult. Swap them and the method collapses — a target read off a heavily corrupted image is noise, and training on an easy view teaches nothing.

| Symbol | What it is |
|--------|------------|
| `u_weak` | The unlabeled image under flip + shift only. Barely changed, so the prediction is reliable |
| `u_strong` | The *same* image under RandAugment + Cutout. Deliberately hard; this is the training input |
| `mask` | `1.0` where the weak view cleared `tau`, else `0.0`. Zeroes out the loss on unconfident examples |
| `pseudo` | `argmax` of the weak view, hardened to one-hot — the target the strong view must reproduce |
| `lambda_u` | Weight on the unsupervised term. Fixed at `1.0`; the mask does the scheduling instead |
| `.mean()` on `loss_u_per * mask` | Averages over the **whole batch**, not over the kept examples — this is the self-pacing mechanism |

**Walk one example.** A 64-example unlabeled batch, early in training and then late:

```
   phase     confident (>= 0.95)   mask.mean()   mean CE on kept   loss_unsup
   early          6 / 64             0.0938           2.00       (6 x 2.00)/64 = 0.1875
   late          58 / 64             0.9062           0.35      (58 x 0.35)/64 = 0.3172

   what if the code divided by the kept count instead of the batch size?
   early:  2.00                    <- 10.7x the masked value, driven by just 6 examples
   late:   0.35                    <- and it would SHRINK as the model improves
```

Read the early row carefully. Six examples produce an unsupervised loss of `0.1875`, small next to the supervised term, so `L` dominates exactly as it should while the model is still weak. Dividing by `mask.sum()` instead would have let six lucky examples generate a loss of `2.00` and hijack training in the first epoch — and worse, the term would *decrease* as coverage improved, which is backwards. `.mean()` over the batch is not a stylistic choice; it is the schedule.

**Why no ramp-up schedule is needed.** Methods like Pi-model and Mean Teacher need an explicit `consistency_ramp_up` (§6.6) because their unsupervised loss is live from step 0, when the targets are garbage. FixMatch's mask *is* a ramp: coverage goes `0.09 -> 0.91` on its own, driven by the model's actual competence rather than by a step counter you had to tune. That is why `lambda_u = 1` needs no sweeping, and it is the most quotable design win in the paper.

**What the hardening throws away, and why that is deliberate.** `probs_weak.max()` gives `0.97`, but `pseudo` keeps only the class index — the `0.97` is discarded and the target is treated as certain. That hard target is entropy minimization smuggled in (§4.7): training toward a one-hot target pushes the prediction toward that corner of the simplex, driving the boundary out of dense regions. MixMatch does the same thing explicitly with temperature sharpening; FixMatch gets it for free from the `argmax`.

### 6.3 Mean Teacher: EMA weights as a stable target

```python
@torch.no_grad()
def update_ema(student: nn.Module, teacher: nn.Module, decay: float = 0.999) -> None:
    """teacher <- decay * teacher + (1 - decay) * student (weights, not preds)."""
    for t_p, s_p in zip(teacher.parameters(), student.parameters()):
        t_p.mul_(decay).add_(s_p, alpha=1.0 - decay)
    for t_b, s_b in zip(teacher.buffers(), student.buffers()):
        t_b.copy_(s_b)   # copy BatchNorm running stats verbatim


def mean_teacher_consistency(
    student: nn.Module,
    teacher: nn.Module,
    aug1: Tensor,        # student sees one augmentation
    aug2: Tensor,        # teacher sees another augmentation of the same input
    weight: float = 1.0,
) -> Tensor:
    """MSE between student softmax (aug1) and EMA-teacher softmax (aug2)."""
    student_p = F.softmax(student(aug1), dim=1)
    with torch.no_grad():
        teacher_p = F.softmax(teacher(aug2), dim=1)
    return weight * F.mse_loss(student_p, teacher_p)
```

The teacher is never trained by gradient descent — only by the EMA update. Because its weights are a temporal average of the student, its predictions are smoother and more accurate than any single student snapshot, which is exactly what makes it a trustworthy consistency target.

**Read it like this.** "Keep a slow-moving copy of the model that only ever inches toward the student. Because it averages away the student's step-to-step jitter, it is a steadier — and usually better — model than the student itself."

The surprising claim is that the average is *more accurate*, not merely smoother. SGD bounces around a minimum rather than sitting in it; averaging the trajectory lands nearer the center of the basin than any point on the trajectory does.

| Symbol | What it is |
|--------|------------|
| `decay` | How much of the old teacher to keep each step. `0.999` is standard; higher = slower and steadier |
| `1 - decay` | How much of the student to absorb. At `0.999`, one part in a thousand per step |
| `t_p.mul_(decay).add_(s_p, alpha=1-decay)` | The whole update, done in place on each weight tensor |
| `t_b.copy_(s_b)` | BatchNorm running stats are **copied, not averaged** — averaging already-averaged statistics double-counts |
| `1 / (1 - decay)` | The effective averaging window, in optimizer steps |

**Walk one example.** What `decay = 0.999` actually buys, in steps:

```
   effective window   = 1 / (1 - 0.999)        = 1,000 steps
   half-life          = ln(0.5) / ln(0.999)    =   693 steps

   influence of a student snapshot taken N steps ago, = 0.999^N:
        N =   100  ->  0.905      still nearly fully present
        N =   693  ->  0.500      half faded, by definition
        N = 1,000  ->  0.368
        N = 3,000  ->  0.050      effectively forgotten

   compare decay = 0.99:  half-life = ln(0.5)/ln(0.99) = 69 steps
```

A decay of `0.99` forgets ten times more per step (1% instead of 0.1%), which turns a 693-step memory into a 69-step one — a 10x shorter window. That is the tuning tradeoff in one line: too low and the teacher is just a laggy student with the same jitter you were trying to average out; too high and the teacher is stale, still teaching last epoch's mistakes long after the student has fixed them. `0.999` sits where a ~700-step memory is long enough to smooth SGD noise and short enough to track real progress.

**Why weights are averaged instead of predictions.** Temporal Ensembling averages *predictions*, which forces you to store one probability vector per training example — on a million-image unlabeled set at 1,000 classes that is a gigabyte-scale table, and each example's target only refreshes when that example is revisited. Mean Teacher averages *weights*, so the storage cost is one extra copy of the model regardless of `|U|`, and the target improves every single step for every example. That is the scaling argument that made Mean Teacher the standard, and it is why §4.4 lists it as such.

**The BatchNorm line is not a detail.** `t_b.copy_(s_b)` copies running means and variances verbatim rather than EMA-ing them. Those buffers are *already* exponential moving averages maintained by BatchNorm itself; applying a second EMA on top gives the teacher activation statistics that lag the student's by two compounded windows. The result is a teacher whose normalization no longer matches its own weights, and the consistency targets degrade for a reason that is genuinely hard to find.

### 6.4 Entropy minimization (the low-density assumption as a loss)

```python
def entropy_minimization(logits_unlabeled: Tensor) -> Tensor:
    """Mean predictive entropy on unlabeled data; minimizing it pushes the
    boundary out of dense regions. Use ONLY alongside a supervised anchor —
    on its own it collapses all predictions to one class."""
    p = F.softmax(logits_unlabeled, dim=1)
    log_p = F.log_softmax(logits_unlabeled, dim=1)
    return -(p * log_p).sum(dim=1).mean()
```

### 6.5 Graph-based label spreading (transductive, sklearn)

```python
import numpy as np
from sklearn.semi_supervised import LabelSpreading


def label_spreading(X: np.ndarray, y_partial: np.ndarray) -> np.ndarray:
    """X = ALL points (labeled + unlabeled); y_partial uses -1 for unlabeled.

    LabelSpreading diffuses labels over a kNN graph using a normalized Laplacian;
    alpha=0.2 lets ~20% of a node's label come from neighbors (noise-robust).
    Transductive: returns a label for every input row, not a reusable model.
    """
    model = LabelSpreading(kernel="knn", n_neighbors=7, alpha=0.2, max_iter=1000)
    model.fit(X, y_partial)
    return model.transduction_   # inferred label for each of the N points
```

To generalize beyond these N points, train an inductive classifier (e.g. a small MLP) on `(X, model.transduction_)` — the propagated labels become a training set.

### 6.6 Ramp-up schedule for the consistency weight

```python
def consistency_ramp_up(step: int, ramp_steps: int, max_weight: float) -> float:
    """Sigmoid ramp so consistency starts near 0 (model still random -> bad
    targets) and reaches max_weight after ramp_steps. Standard for Pi/Mean
    Teacher; FixMatch avoids it because its confidence mask self-paces instead."""
    if step >= ramp_steps:
        return max_weight
    phase = 1.0 - step / ramp_steps
    return float(max_weight * np.exp(-5.0 * phase * phase))
```

**Stated plainly.** "Turn the consistency loss on gradually, starting from almost nothing — because at step zero the model's own predictions are the targets, and a random model teaching itself confidently is the fastest way to collapse."

The shape matters as much as the schedule. A linear ramp spends its early steps at meaningfully non-zero weight; this Gaussian ramp starts at essentially off and stays near-off for the first quarter, which is exactly the window where the targets are worthless.

| Symbol | What it is |
|--------|------------|
| `step` | Current optimizer step |
| `ramp_steps` | Length of the warm-up. Typically the first several epochs' worth of steps |
| `phase` | `1 - step/ramp_steps`. Counts *down* from `1.0` to `0.0` as the ramp completes |
| `-5.0` | Curve sharpness. Sets the starting weight at `exp(-5) = 0.0067`, i.e. 0.67% of full |
| `exp(-5·phase²)` | Gaussian ramp: flat-and-low early, steep in the middle, flat-and-high at the end |
| `max_weight` | Final consistency weight once the ramp is done |

**Walk one example.** The fraction of `max_weight` in force across the ramp:

```
   step / ramp_steps    phase    exp(-5 x phase^2)    fraction of max_weight
        0.00            1.00          0.0067                  0.7%
        0.25            0.75          0.0601                  6.0%
        0.50            0.50          0.2865                 28.7%
        0.75            0.25          0.7316                 73.2%
        0.90            0.10          0.9512                 95.1%
        1.00            0.00          1.0000                100.0%
```

The first quarter of the ramp delivers only 6% of the weight — the model trains almost purely supervised while it is still incompetent. The middle half does the real work, `6% -> 73%`. The last stretch is nearly flat, so the transition to full strength is smooth rather than a step change the optimizer has to absorb. Compare a linear ramp, which would already be at 25% by `step/ramp = 0.25`: roughly four times the early weight, at precisely the moment the targets deserve the least trust.

**What breaks without it.** With full consistency weight from step 0, the model is rewarded for being *self-consistent* before it is rewarded for being *correct*. The cheapest way to satisfy that is to predict the same class for every input regardless of augmentation — a degenerate constant function that scores perfectly on the consistency term. Training collapses to one class and never recovers, because the supervised signal now has to fight an established minimum rather than merely find one. This is the same collapse §4.7 warns about for standalone entropy minimization, arriving by a different route.

**And why FixMatch skips this entirely.** FixMatch has no ramp because its confidence mask already is one: at step 0 nothing clears `tau = 0.95`, so the effective unsupervised weight is near zero without anyone scheduling it. The difference is that this ramp is a function of `step` — you must guess `ramp_steps` correctly — whereas FixMatch's is a function of the model's measured competence, and so cannot be mistuned.

---

### 6.7 Frozen-feature baseline: linear probe plus kNN pseudo-labels

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.neighbors import KNeighborsClassifier


def frozen_feature_baseline(
    z_lab: np.ndarray, y_lab: np.ndarray, z_unl: np.ndarray, k: int = 10, tau: float = 0.8
) -> LogisticRegression:
    """z_* are L2-normalized embeddings from a frozen encoder (DINOv2, CLIP, SigLIP)."""
    knn = KNeighborsClassifier(n_neighbors=k, metric="cosine", weights="distance").fit(z_lab, y_lab)
    proba = knn.predict_proba(z_unl)
    keep = proba.max(axis=1) >= tau
    z = np.vstack([z_lab, z_unl[keep]])
    y = np.concatenate([y_lab, knn.classes_[proba[keep].argmax(axis=1)]])
    return LogisticRegression(max_iter=2000, C=1.0).fit(z, y)
```

Embedding 1M images with a ViT-L takes a few GPU-hours once; every experiment after that is a scikit-learn fit on cached vectors. Run this before writing any FixMatch code. If FixMatch does not beat it by more than the seed-to-seed variance on the same labeled set, ship the probe.

## 7. Real-World Examples

**Image classification with scarce labels (FixMatch/Noisy Student).** The canonical benchmark: CIFAR-10 with 40–250 labels, SVHN, STL-10. FixMatch hits ~88% on CIFAR-10 with 40 labels and ~95% with 250; Noisy Student pushed ImageNet to 88.4% top-1 by self-training a student on ~300M unlabeled JFT images with the teacher's pseudo-labels plus heavy student noise. This is the standard playbook when you have a large unlabeled image pool and a small annotation budget. See `../computer_vision/self_supervised_vision.md` for the pretraining alternative.

**NLP text classification (UDA).** UDA (consistency between original text and its back-translation) matched supervised BERT on IMDb sentiment using only 20 labeled examples in total, because back-translation is a strong, meaning-preserving augmentation. In practice teams combine self-supervised pretraining (BERT) with UDA-style consistency fine-tuning when labels are few.

**Medical imaging.** Labels require radiologists (expensive, slow); unlabeled scans are plentiful. Mean Teacher and FixMatch are widely used for chest X-ray and pathology classification, and consistency under realistic augmentations (rotation, intensity shift) both improves accuracy and regularizes against annotator noise.

**Speech (Noisy Student for ASR).** Google applied Noisy Student to speech recognition: a teacher labels a huge unlabeled audio corpus, a noised student trains on those pseudo-transcripts, cutting word error rate — the same self-training loop as vision.

**Graph / relational data (label propagation).** Fraud rings, citation networks, and product-category tagging use label spreading over a similarity or interaction graph to extend a few known labels across the network — the transductive precursor to graph neural networks (`../graph_neural_networks/graph_neural_networks.md`).

---

## 8. Tradeoffs

### 8.1 Method family comparison

| Method | Assumption used | Extra compute | Memory | Confirmation-bias risk | Best for |
|--------|-----------------|---------------|--------|------------------------|----------|
| Pseudo-labeling (self-training) | Cluster/low-density | Low (re-predict `U`) | Low | **High** (needs high `tau`) | Any model; quick win |
| Pi-model | Smoothness | 2x forward | Low | Medium | Small `U` |
| Temporal Ensembling | Smoothness | 1x forward | High (per-example preds) | Medium | Fixed dataset |
| Mean Teacher | Smoothness | 2 networks | Medium (teacher copy) | Low | Large `U`, standard baseline |
| FixMatch | Smoothness + low-density | Strong-aug + 2 views | Medium | Low (high `tau` + strong aug) | Images with few labels |
| MixMatch/ReMixMatch | Smoothness + low-density | K augs + mixup | Medium | Low | Images; strong but complex |
| UDA | Smoothness | Advanced aug | Medium | Low | NLP + vision |
| Label Spreading | Manifold | Build kNN graph O(N^2) naive | High (graph) | N/A | Transductive; small-to-mid `N` |
| Co-training | Multi-view redundancy | 2 models | Low | Medium | Genuine two-view data |

### 8.2 SSL vs neighboring paradigms

| Dimension | Supervised | Semi-supervised | Self-supervised pretraining | Active learning |
|-----------|-----------|-----------------|-----------------------------|-----------------|
| Uses unlabeled data | No | Yes (jointly with labels) | Yes (pretext task, no labels) | No (selects what to label) |
| Labels in the loss | Always | Small labeled set + unlabeled | Only in downstream fine-tune | Requests new gold labels |
| Output | Model | Model (+ transductive labels) | Reusable representation | Reduced labeling cost |
| Main risk | Overfit tiny `L` | Wrong assumptions / confirmation bias | Pretext-task mismatch | Sampling/feedback bias |

---

## 9. When to Use / When NOT to Use

### Use SSL when

- Labels are scarce/expensive but unlabeled data is abundant (the defining case).
- The three assumptions plausibly hold: classes form clusters, the boundary lives in sparse regions, and strong label-preserving augmentations exist (this is why images and text are SSL-friendly).
- You already have a supervised baseline and want to beat it with near-free data.

### Do NOT use SSL when

- Labeled and unlabeled sets come from **different distributions** (`U` contains classes or domains absent from `L`) — SSL can then drive accuracy *below* the supervised baseline.
- The assumptions are violated: fine-grained interleaved classes (smoothness fails), or no meaningful clusters/manifold. On some tabular problems SSL gives nothing.
- Labels are cheap/automatic (logged clicks, outcomes) — just label more; SSL's complexity is not worth it.
- You need a *reusable representation* across many tasks — prefer self-supervised pretraining (`../self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md`), then fine-tune.

### Watch out for

- Always keep a **supervised-only baseline** and a **randomly-sampled i.i.d. test set**; SSL failures are silent and only visible against the baseline.
- Deep nets are over-confident, so raw softmax is a poor confidence gate — calibrate (temperature scaling) before thresholding pseudo-labels.

---

## 10. Common Pitfalls

### Pitfall 1 — Confirmation bias from low-threshold pseudo-labels (the central SSL trap)

<!-- clip wrong-guess-becomes-a-label -->

```python
# BROKEN: self-training with a LOW confidence bar and no augmentation.
# The model labels its own uncertain predictions as ground truth, retrains on
# them, and grows MORE confident in its mistakes each round -> error compounds.
def broken_self_training(model, unlabeled, tau: float = 0.6):
    probs = F.softmax(model(unlabeled), dim=1)
    max_p, hard = probs.max(dim=1)
    keep = max_p >= tau                 # tau=0.6 admits many WRONG labels
    return unlabeled[keep], hard[keep]  # wrong labels baked into training set
# Symptom: train/pseudo-label accuracy rises while HELD-OUT test accuracy falls.
# A minority class the model is confidently-wrong about gets erased entirely.
```

```python
# FIX: high confidence threshold + strong augmentation on the loss view
# (this IS FixMatch). The high tau admits only reliable pseudo-labels; the
# strong augmentation forces the model to genuinely generalize rather than
# memorize its own guess, and the weak-view/strong-view split decouples the
# target from the input the loss trains on.
def fixed_self_training(model, u_weak, u_strong, tau: float = 0.95):
    with torch.no_grad():
        max_p, pseudo = F.softmax(model(u_weak), dim=1).max(dim=1)
        mask = (max_p >= tau).float()               # reliable targets only
    loss_u = (F.cross_entropy(model(u_strong), pseudo, reduction="none")
              * mask).mean()                         # supervise the HARD view
    return loss_u
# Also: calibrate probs before thresholding, cap pseudo-labels per round,
# and keep a random i.i.d. test set to catch a falling test curve early.
```

### Pitfall 2 — Distribution mismatch between labeled and unlabeled sets

If `U` contains classes or domains not present in `L` (a common real-world accident — you scraped "extra unlabeled data" that includes off-topic images), consistency and pseudo-labels inject systematic bias, and SSL underperforms supervised-only. Filter `U` to the in-distribution set (an OOD detector or a coverage check), or use distribution-alignment methods (ReMixMatch). Always benchmark against the supervised baseline to detect it.

### Pitfall 3 — Trusting raw softmax as calibration

Deep nets are systematically over-confident, so `max softmax = 0.97` does not mean 97% correct. Thresholding on uncalibrated probabilities admits wrong pseudo-labels. Apply temperature scaling on a held-out set first (see `../uncertainty_quantification_and_conformal_prediction/uncertainty_quantification_and_conformal_prediction.md`), or use ensemble/MC-dropout confidence.

### Pitfall 4 — No consistency ramp-up (or ramping FixMatch unnecessarily)

For Pi-model/Mean Teacher, applying full consistency weight from step 0 forces the model to be consistent with a *random* network's predictions — garbage targets that hurt. Use a sigmoid ramp-up (§6.6). Conversely, FixMatch's confidence mask self-paces (near-zero coverage early), so adding a ramp on top is redundant and can slow convergence.

### Pitfall 5 — Weak augmentation on both views of FixMatch

The whole point is the *asymmetry*: reliable target from the weak view, hard input from the strong view. If both views are weakly augmented, the consistency task is trivial (the model already agrees with itself), the loss provides almost no signal, and accuracy stalls near the supervised baseline. Verify the strong augmentation (RandAugment + Cutout) is actually applied to the loss view.

### Pitfall 6 — Treating label propagation output as an inductive model

Label Propagation/Spreading are transductive: `transduction_` labels only the points in the graph. Teams sometimes try to `predict` on genuinely new points and get poor results (the new point was not in the graph the labels diffused over). Fix: train an inductive model on the propagated labels, or rebuild the graph including the new points.

### Pitfall 7 — Reporting SSL accuracy without a supervised baseline

Because SSL sometimes *hurts*, a good-looking absolute number is meaningless without the supervised-only comparison on the identical labeled set and test set. Always report both; the SSL claim is the *delta*.

### Pitfall 8: Comparing SSL against a from-scratch baseline

A team reported that FixMatch on a ResNet-50 lifted a 250-label product classifier from 48% to 81% and spent two weeks of GPU time tuning it. A linear probe on frozen DINOv2 ViT-L/14 features, fit in under a minute on the same 250 labels, scored 79%. The from-scratch supervised baseline made SSL look like a 33-point win when the real gain over the right baseline was 2 points. Fix: the baseline for any SSL claim is a frozen foundation encoder with a linear probe or kNN on the same labels.

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| PyTorch | Custom SSL losses (FixMatch, Mean Teacher, consistency) | Full control; the research default |
| USB (Unified SSL Benchmark) | Reference implementations of FixMatch, FlexMatch, UDA, Mean Teacher | Fair, comparable baselines |
| sklearn `LabelPropagation` / `LabelSpreading` | Graph-based transductive SSL | kNN or RBF kernel; small-to-mid `N` |
| sklearn `SelfTrainingClassifier` | Wraps any probabilistic estimator for self-training | Confidence threshold + `k_best` per round |
| Hugging Face + back-translation | UDA-style text augmentation | Consistency SSL for NLP |
| PyTorch Geometric | Graph SSL / GNNs (learnable label propagation) | See `../graph_neural_networks/graph_neural_networks.md` |
| cleanlab | Detect wrong pseudo-labels / label errors | Guards against confirmation bias |
| DINOv2 / DINOv3 / open_clip / timm | Frozen encoders for linear-probe and kNN baselines | Embed once, cache, fit scikit-learn on top |

---

## 12. Interview Questions with Answers

**Q: What is semi-supervised learning and when does it actually help?**
**Short:** SSL helps only when smoothness, cluster/low-density, or manifold structure makes the unlabeled data informative about labels.

SSL trains on a small labeled set plus a large unlabeled set jointly, and it helps only when the data's structure (`p(x)`) is informative about the labels (`p(y|x)`). Concretely, that means one of the three assumptions — smoothness, cluster/low-density separation, or manifold — must hold, so the unlabeled cloud reveals where the decision boundary should go. When they hold, methods like FixMatch reach ~88% on CIFAR-10 with 40 labels and ~95% with 250, as high as a fully-supervised model; when they are violated, SSL can perform *worse* than the supervised baseline. Always keep a supervised-only baseline to detect that failure.

**Q: What are the three assumptions semi-supervised learning relies on?**
**Short:** SSL relies on smoothness, cluster/low-density separation, and manifold structure, each licensing a different family of methods.

Smoothness (nearby points share a label), cluster/low-density separation (the boundary lies in sparse regions), and manifold (data lies on a low-dimensional manifold with labels smooth along it). Smoothness licenses consistency regularization, low-density licenses pseudo-labeling and entropy minimization, and the manifold assumption licenses graph-based label propagation. If none holds for your data, unlabeled data adds noise, not signal.

**Q: What is confirmation bias in pseudo-labeling and how do you prevent it?**
**Short:** Confirmation bias is a model reinforcing its own wrong confident predictions, prevented by high thresholds, calibration, and capped pseudo-labels.

It is when a model trains on its own confident-but-wrong predictions, reinforcing and amplifying those errors each round. It arises because self-training treats predictions as ground truth, so a low confidence bar admits mistakes that get baked into the training set. Prevent it with a high confidence threshold (tau ~0.95), calibrated probabilities before thresholding, strong augmentation on the loss view (FixMatch), capping pseudo-labels added per round, and watching held-out test accuracy for the tell-tale drop while pseudo-label accuracy rises.

**Q: How does FixMatch work?**
**Short:** FixMatch keeps a weakly-augmented prediction as a pseudo-label above a 0.95 confidence threshold and trains on it via a strongly-augmented view.

FixMatch predicts on a weakly-augmented view of an unlabeled image, keeps it only if the max softmax exceeds tau=0.95, then trains the model to reproduce that hardened pseudo-label on a strongly-augmented view. It unifies confidence-thresholded pseudo-labeling with strong-augmentation consistency. The confidence mask self-paces training (near-zero unlabeled loss early, rising as the model improves), which is why it needs no consistency ramp-up.

**Q: Why does FixMatch use weak augmentation for the pseudo-label but strong augmentation for the loss?**
**Short:** The weak view yields a trustworthy pseudo-label while the strong view forces the model to learn genuine invariance, not trivial matching.

Because the weak view gives a *reliable* target while the strong view is the *hard* input the model must learn to be invariant to. A weakly-augmented image is close to the original, so the model's prediction on it is trustworthy enough to use as a label; the strongly-augmented view (RandAugment + Cutout) is what the model is then forced to classify correctly, which teaches genuine generalization rather than memorizing its own guess. If both views were weakly augmented, the consistency task is trivial and provides almost no signal.

**Q: What is consistency regularization?**
**Short:** Consistency regularization forces matching predictions on two label-preserving perturbations of an unlabeled input, encoding the smoothness assumption.

It is a loss that forces a model to give the same prediction to two label-preserving perturbations of the same unlabeled input, using no labels at all. It operationalizes the smoothness assumption: since the transform (crop, flip, dropout, back-translation) does not change the true label, the prediction should not change either. Pi-model, Temporal Ensembling, Mean Teacher, UDA, and FixMatch are all consistency methods differing mainly in how they produce the stable target.

**Q: What is the Mean Teacher and why use an EMA of weights as the target?**
**Short:** Mean Teacher averages the student's weights via EMA into a teacher network, giving a smoother target with no per-example memory cost.

Mean Teacher keeps a "teacher" network whose weights are an exponential moving average (decay ~0.999) of the trained "student", and enforces consistency between student and teacher predictions. Averaging in weight space gives a smoother, more accurate target than any single noisy forward pass or stored past prediction, and it scales to large unlabeled sets without per-example memory (unlike Temporal Ensembling). The teacher is updated only by the EMA, never by gradients.

**Q: How is semi-supervised learning different from self-supervised pretraining?**
**Short:** SSL jointly trains on labels and unlabeled data for one task, while self-supervised pretraining first learns a reusable label-free representation.

SSL uses labels and unlabeled data jointly in one training objective; self-supervised pretraining first learns a task-agnostic representation from unlabeled data via a pretext task and only sees labels when fine-tuning. Self-supervised produces a reusable representation across many downstream tasks; SSL produces one task-specific model. In practice they stack: pretrain self-supervised, then fine-tune with SSL consistency when labels are scarce.

**Q: You have 500 labeled and 1M unlabeled images. Why might FixMatch not be worth training?**
**Short:** A linear probe or kNN on frozen DINOv2 or CLIP features often lands within a few points of FixMatch at under 1% of the compute, so it is the baseline to beat first.

Foundation encoders already cluster same-class images, so the assumptions SSL exploits are met by the features before any SSL loss. Embed all images once with a frozen DINOv2, DINOv3, or CLIP encoder, fit logistic regression on the 500 labeled vectors, and optionally add kNN pseudo-labels from the 1M unlabeled vectors. That costs a few GPU-hours of embedding and seconds per experiment. The USB benchmark showed that with pretrained ViTs the gaps between SSL methods shrink. FixMatch is worth it when the domain is far from web images and the frozen features separate classes poorly, or when the last few points justify full fine-tuning.

**Q: How do kNN pseudo-labels on frozen embeddings differ from FixMatch pseudo-labels?**
**Short:** kNN labels come from neighbors in a fixed feature space computed once, while FixMatch labels come from the model being trained and move with it, which allows confirmation bias.

With frozen embeddings, each unlabeled point is labeled by a vote of its k nearest labeled points, so the labels do not depend on the classifier being trained and cannot drift toward its own mistakes. That is label propagation in a pretrained space, and it costs one nearest-neighbor search. FixMatch generates pseudo-labels from the network's own weak-view predictions every step, which is why it needs a high threshold such as 0.95 to limit confirmation bias, but it also adapts the representation to the task. Frozen kNN is cheap and stable; FixMatch can exceed it when the features need to change.

**Q: When does semi-supervised learning hurt performance?**
**Short:** SSL hurts when labeled and unlabeled data come from different distributions, since out-of-distribution pseudo-labels inject systematic bias.

When its assumptions are violated or when the labeled and unlabeled sets come from different distributions. If the unlabeled pool contains out-of-distribution classes or domains absent from the labeled set, pseudo-labels and consistency inject systematic bias and can push accuracy below the supervised-only baseline. Fine-grained interleaved classes break smoothness, and data with no cluster/manifold structure gives SSL nothing to exploit — which is why you always benchmark against a supervised baseline.

**Q: What is the difference between the Pi-model and Temporal Ensembling?**
**Short:** The Pi-model targets a second stochastic forward pass each step, while Temporal Ensembling targets an EMA of each example's past predictions.

The Pi-model gets its consistency target from a second stochastic forward pass (different dropout/augmentation) in the same step, so the target is noisy and requires two forward passes per step. Temporal Ensembling instead maintains an exponential moving average of each example's *past predictions* as the target, which is far more stable but needs memory proportional to dataset size times number of classes. Mean Teacher improves on both by averaging *weights* rather than predictions.

**Q: What is label propagation / label spreading, and what does transductive mean?**
**Short:** Label propagation diffuses known labels across a similarity graph so unlabeled nodes inherit neighbors' labels, but only for points already in the graph.

They diffuse a few known labels across a similarity graph (kNN or RBF) over all labeled and unlabeled points, so unlabeled nodes inherit labels from their neighbors — using the manifold assumption. Transductive means they output labels only for the specific points in the graph, not a reusable function for new data. To generalize, you train an inductive model on the propagated labels; this graph diffusion is the conceptual precursor to graph neural networks.

**Q: How does semi-supervised learning relate to active learning?**
**Short:** SSL exploits unlabeled data to improve a fixed labeled set, while active learning instead selects which unlabeled points deserve a new label.

They are complementary ways to cope with scarce labels: SSL exploits unlabeled data without asking for more labels, while active learning selects which unlabeled points a human should label next. SSL improves the model given a fixed labeled set; active learning improves the labeled set itself. A strong pipeline stacks them — use SSL to get value from all unlabeled data, and active learning to spend the small gold budget on the most informative points (see the parent module).

**Q: What is entropy minimization and how does it connect to the low-density assumption?**
**Short:** Entropy minimization pushes the decision boundary into sparse regions by forcing confident unlabeled predictions, directly encoding low-density separation.

Entropy minimization adds a loss that makes unlabeled predictions confident (low entropy), pushing the decision boundary out of dense regions into sparse ones — the low-density assumption as a loss. On its own it can collapse all predictions to a single class, so it is always paired with a supervised anchor. It appears implicitly in FixMatch's hard pseudo-labels and explicitly in MixMatch's sharpening step.

**Q: How do you choose the confidence threshold tau, and what does raising or lowering it trade off?**
**Short:** A high tau trades pseudo-label coverage for correctness, while a low tau admits more examples but risks compounding wrong labels.

A high tau (0.9–0.95) admits fewer but more reliable pseudo-labels, trading coverage for correctness and guarding against confirmation bias; a low tau admits more examples but risks wrong labels compounding. FixMatch fixes tau=0.95 because early over-confident mistakes are catastrophic in self-training. FlexMatch improves on the fixed value with per-class adaptive thresholds so hard classes are not starved of pseudo-labels.

**Q: What is MixMatch and how do sharpening and mixup contribute?**
**Short:** MixMatch sharpens averaged multi-augmentation predictions into low-entropy pseudo-labels, then trains on mixup-interpolated labeled and unlabeled data.

MixMatch averages predictions over K augmentations of an unlabeled image, sharpens the average into a low-entropy pseudo-label, then mixes up labeled and unlabeled examples and trains on the interpolated targets. Sharpening implements entropy minimization (low-density assumption); mixup enforces that predictions vary linearly between examples (a strong smoothness prior). ReMixMatch adds distribution alignment so pseudo-label class frequencies match the labeled set.

**Q: What is co-training and when is it applicable?**
**Short:** Co-training trains two classifiers on conditionally-independent feature views that each label examples for the other, requiring genuinely complementary views.

Co-training trains two classifiers on two conditionally-independent feature *views* of the data, such as a page's text versus its inbound-link text. Each classifier labels the examples it is most confident about and adds them to the other's training set. It applies only when you genuinely have two complementary views that are each individually sufficient — a strong requirement rarely met. Tri-training relaxes it by using three models and majority agreement instead of explicit views.

**Q: What is UDA (Unsupervised Data Augmentation)?**
**Short:** UDA enforces consistency between an unlabeled input and its advanced-augmentation version, showing stronger augmentation drives stronger SSL.

UDA is consistency regularization that enforces the same prediction on an unlabeled input and on an *advanced-augmentation* version of it — RandAugment for images, back-translation for text. Its key insight is that consistency is only as strong as the augmentation, so swapping weak noise for state-of-the-art augmentation dramatically improves results; UDA matched supervised BERT on IMDb with 20 labels in total. It is the method that made consistency-based SSL work well for NLP.

**Q: Why must you calibrate probabilities before thresholding pseudo-labels?**
**Short:** Deep networks are systematically overconfident, so calibrating probabilities before thresholding keeps the confidence gate actually meaningful.

Because deep networks are systematically over-confident, so a raw max softmax of 0.97 does not mean 97% likely correct, and thresholding on it admits wrong pseudo-labels that drive confirmation bias. Temperature scaling on a held-out set (or ensemble/MC-dropout confidence) aligns predicted probabilities with true correctness rates, making the confidence gate meaningful. This is the same calibration machinery used in uncertainty quantification.

**Q: How should you weight the unlabeled loss and schedule it during training?**
**Short:** Ramp the consistency weight up from zero early in training, since enforcing consistency against a near-random early model hurts more than helps.

Start the consistency weight near zero and ramp it up over the first epochs, because early on the model's targets are essentially random and enforcing consistency with them hurts. Mean Teacher and Pi-model rely on this ramp-up; FixMatch instead lets its confidence mask self-pace (near-zero coverage early), so it fixes the weight at 1 with no explicit schedule. Over-weighting unlabeled loss can drown the supervised anchor and cause collapse.

---

## 13. Best Practices

1. State which assumption(s) your method relies on and sanity-check they hold for your data before investing — SSL that violates its assumptions underperforms the supervised baseline.
2. Always keep a supervised-only baseline and a randomly-sampled i.i.d. test set; report the SSL *delta*, never the absolute number alone.
3. Use a high confidence threshold (tau ~0.95) and strong augmentation for pseudo-labeling; calibrate probabilities before thresholding to prevent confirmation bias.
4. Prefer FixMatch as the default modern recipe for images with few labels; it is simple, strong, and self-paces without a consistency ramp-up.
5. For consistency methods (Pi/Mean Teacher), ramp the consistency weight up from ~0 so the model is not forced to match a random network early.
6. Filter the unlabeled set for distribution match (remove OOD classes/domains) before trusting SSL; distribution mismatch is a leading cause of SSL hurting.
7. Treat label propagation as transductive — train an inductive model on its propagated labels if you need to score new points.
8. Stack paradigms when it fits: self-supervised pretraining for a representation, SSL for the task with scarce labels, active learning to spend the gold budget at the boundary.
9. Invest in augmentation quality — consistency SSL is only as strong as the label-preserving transforms (RandAugment for vision, back-translation for text).
10. Fit a linear probe or kNN on frozen foundation-model embeddings before any SSL run, and report the SSL delta against that baseline, not against a from-scratch model.

---

## 14. Case Study

**Problem: train a 10-class product-image classifier with only 1% of images labeled.** A marketplace has 500,000 catalog images across 10 top-level categories. Only 5,000 (1%) are labeled — 500 per class — the rest (495,000) are unlabeled. A supervised model on 5,000 images plateaus at ~78% test accuracy and overfits; the team needs ~90% for auto-tagging but has budget only for a small test set, not for more training labels. Unlabeled images are free.

**Why SSL fits.** Product categories form visual clusters (cluster assumption), photos of the same product under different crops/lighting share a label (smoothness), and standard vision augmentations are strongly label-preserving. The unlabeled pool is same-distribution catalog data, so distribution mismatch is unlikely — but the team will verify.

**Step 1 — Baselines and data hygiene.** Train supervised-only on the 5,000 labels (test accuracy ~78%) as the mandatory comparison. Fit a linear probe on frozen foundation-model embeddings of the same 5,000 labels too (§4.8), and measure the FixMatch gain against the better of the two. Draw a *randomly-sampled* 2,000-image gold test set from the unlabeled pool, label it once, and hold it fixed throughout. Run a quick OOD check on `U` (embed with a pretrained backbone, flag images far from every labeled cluster); ~3% are off-catalog junk and are dropped, leaving ~480,000 clean unlabeled images.

**Step 2 — Self-supervised warm start (optional but strong).** Pretrain the backbone with SimCLR on the 480,000 unlabeled images so the representation is not starting from scratch (`../self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md`). This alone lifts the linear-probe baseline and gives FixMatch a better initialization.

**Step 3 — FixMatch training.**

```python
for x_lab, y_lab, u_weak, u_strong in ssl_loader:   # labeled + 2 views of unlabeled
    loss, coverage = fixmatch_step(
        model, x_lab, y_lab, u_weak, u_strong, tau=0.95, lambda_u=1.0
    )
    loss.backward(); optimizer.step(); optimizer.zero_grad()
    # log coverage = fraction of the unlabeled batch above tau; watch it climb
```

Early on, `coverage` (mask.mean()) is ~0.05 — almost all unlabeled images are below tau — so the model learns mostly from the 5,000 labels. As accuracy improves, coverage rises past 0.6 and the 480,000 unlabeled images dominate the gradient. Test accuracy climbs to ~89%.

**Broken -> fix during the build.** The team first tried plain self-training with tau=0.6 and no strong augmentation to "move faster."

```python
# BROKEN: low threshold + weak-only augmentation -> confirmation bias
keep = max_prob >= 0.60                 # admits many wrong labels
pseudo_set += list(zip(u[keep], hard[keep]))   # frozen wrong labels, reused every round
# Symptom: pseudo-label "accuracy" reported 0.94 while the held-out GOLD test
# accuracy FELL from 0.78 to 0.71 over three rounds. One minority-styled
# category (flat-lay apparel) was confidently mislabeled and got erased.
```

```python
# FIX: switch to FixMatch — high tau + strong augmentation on the loss view,
# pseudo-labels re-derived every step (not frozen), probs temperature-calibrated
# before thresholding.
loss, coverage = fixmatch_step(model, x_lab, y_lab, u_weak, u_strong, tau=0.95)
# Held-out gold accuracy now RISES monotonically; the flat-lay category recovers
# once strong augmentation forces genuine generalization instead of memorization.
```

**Step 4 — Guardrails.** Monitor gold test accuracy every epoch (not pseudo-label accuracy), track per-class recall to catch a class being erased, and confirm SSL stays *above* the better of the two baselines from step 1 (it does, and that delta is the whole justification).

**Outcome.** FixMatch on 1% labels reaches ~89% test accuracy versus ~78% supervised-only and ~92% fully-supervised (all 500,000 labeled, hypothetically) — recovering roughly 80% of the gap to full supervision with no extra training labels. The rare flat-lay category goes from 0.55 to 0.83 F1 after the strong-augmentation fix. If the budget allows 500 more labels, an active-learning round on top (label the 500 lowest-confidence images, retrain) nudges it to ~91%, illustrating how SSL and active learning stack.

**Interview discussion points.** Why 1% labels demanded SSL rather than more supervised training; which assumptions justified FixMatch here; why the low-tau self-training run degraded the gold metric while its pseudo-label metric looked great; why the strong-augmentation asymmetry was the fix; how the OOD filter guarded against distribution mismatch; and where active learning and self-supervised pretraining slot into the same pipeline.

---

## See Also

- [active_learning_and_weak_supervision](active_learning_and_weak_supervision.md) — parent module; SSL complements active learning and weak supervision
- [graph_neural_networks](../graph_neural_networks/graph_neural_networks.md) — GNNs as learnable, feature-aware label propagation
- [computer_vision/self_supervised_vision](../computer_vision/self_supervised_vision.md) — the pretraining alternative to joint SSL
- [self_supervised_and_contrastive_learning](../self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md) — SimCLR/BYOL warm starts and the SSL-vs-self-supervised contrast
- [uncertainty_quantification_and_conformal_prediction](../uncertainty_quantification_and_conformal_prediction/uncertainty_quantification_and_conformal_prediction.md) — calibration for reliable confidence thresholds
- [transfer_learning_and_domain_adaptation](../transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md) — self-training under domain shift and test-time adaptation
