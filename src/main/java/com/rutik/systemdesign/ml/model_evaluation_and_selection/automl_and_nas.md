# AutoML and Neural Architecture Search — Deep Dive

## 1. Concept Overview

AutoML automates the parts of the ML pipeline that a human normally hand-crafts: feature engineering, model/pipeline selection, hyperparameter optimization (HPO), and ensembling. The promise is that a non-expert (or a busy expert) hands over `(X, y)` and a time budget, and the system returns a deployable model that rivals a carefully tuned baseline. Frameworks span the maturity curve: Auto-sklearn (meta-learning + Bayesian search over sklearn pipelines — but see §11, it is no longer maintained), TPOT (genetic programming over pipelines), H2O AutoML (grid + stacked ensembles), AutoGluon (portfolio stacking), and managed services (Agent Platform AutoML on Google Cloud, formerly Vertex AI AutoML; Azure AutoML).

Neural Architecture Search (NAS) is the deep-learning-specific corner of AutoML: instead of tuning scalar hyperparameters of a fixed network, NAS *designs the network topology itself* — how many layers, which operations on each edge, how blocks connect. NAS is defined by three orthogonal axes: the **search space** (what architectures are reachable), the **search strategy** (how you explore it — RL, evolution, or gradient), and the **performance estimation strategy** (how you score a candidate cheaply — full training, weight-sharing supernet, or a proxy).

The single fact that dominates NAS engineering is cost. The 2017 RL-based NASNet search ran on 500 GPUs for 4 days = **2000 GPU-days**; the differentiable method DARTS reports **1.5 GPU-days (first-order) and 4 GPU-days (second-order)** on CIFAR-10 in its own Table 1 — a **500x to 1300x** reduction — by replacing "train thousands of networks from scratch" with "train one shared supernet once." Transfer accuracy is close but not equal: in the ImageNet mobile setting DARTS reports 26.7% top-1 error against NASNet-A's 26.0%. This module covers that landscape and the multi-fidelity HPO methods (Successive Halving → ASHA → Hyperband → BOHB) that make both AutoML and NAS affordable.

This sub-file **extends** the parent module ([../model_evaluation_and_selection/model_evaluation_and_selection.md](model_evaluation_and_selection.md), which covers Optuna/TPE, GridSearchCV, RandomizedSearchCV) and the Hyperband/BOHB treatment in [../experiment_tracking_and_versioning/experiment_tracking_and_versioning.md](../experiment_tracking_and_versioning/experiment_tracking_and_versioning.md). It does not repeat them — it cross-links and adds ASHA and NAS, which neither covers.

---

## 2. Intuition

One-line analogy: manual ML is a chef tasting and adjusting one dish; AutoML is a test kitchen running hundreds of recipes in parallel and shipping the best plate; NAS is designing the *stove* the recipe runs on.

Mental model:
- **Multi-fidelity HPO** = triage. Do not cook every dish to completion. Taste all of them after 1 minute, throw out the worst two-thirds, give the survivors 3 more minutes, repeat. Most bad configurations reveal themselves early.
- **NAS search strategy** = how you propose the next architecture: an RL controller *learns* a policy that emits good architectures; evolution *mutates* a population of good ones; DARTS *differentiates* through the choice so gradient descent walks toward a good one.
- **Performance estimation** = the cost-vs-fidelity dial. Full training is exact but ruinously expensive; a weight-sharing supernet is two-to-three orders of magnitude cheaper but its rankings are noisy.

Why it matters: the reason NAS papers went from 2000 GPU-days to a few GPU-days is entirely a performance-estimation trick (weight sharing), not a smarter search. In practice, *where you spend fidelity* is the whole game.

Key insight: **NAS meta-optimizes the validation set.** The search loop selects architectures by validation score across thousands of candidates, so the winning architecture is fit to the validation set exactly the way a single overfit model is fit to its training set. Without a truly held-out test set (or a separate search-validation split), the reported gain is largely search overfitting.

---

## 3. Core Principles

1. **Multi-fidelity is the free lunch.** Cheap, noisy evaluations (fewer epochs, less data, smaller resolution) are strongly rank-correlated with expensive ones for most bad configurations. Spend little on the many, a lot on the few.
2. **The three NAS axes are independent.** You can pair any search space with any search strategy and any estimation strategy. DARTS = (cell-based space) × (gradient strategy) × (weight-sharing estimation). NASNet = (cell-based space) × (RL strategy) × (full-training estimation).
3. **Search cost is dominated by estimation, not strategy.** Switching from RL to gradient descent saved little; switching from full-training to weight-sharing saved two-to-three orders of magnitude.
4. **Random search is a brutal baseline.** On NAS-Bench-201, plain random search (no weight sharing) lands within 0.2–1.0 percentage points of the strongest methods — 93.70% vs REA's 93.92% on CIFAR-10, 71.04% vs 71.84% on CIFAR-100, 44.57% vs 45.54% on ImageNet16-120. Always report it.
5. **The objective can be multi-term.** Hardware-aware NAS optimizes `accuracy − λ · latency`, so the winner is Pareto-optimal for a device, not just most accurate.
6. **Reproducibility is fragile.** NAS gains are dominated by the search space, training tricks (cutout, more epochs, cosine LR), and random seeds. Report seeds, GPU-days, and a random-search baseline or the result is not credible.

---

## 4. Types / Architectures / Strategies

### 4.1 The AutoML stack

| Layer | What it automates | Techniques |
|-------|-------------------|-----------|
| Feature engineering | encoding, imputation, interactions, selection | target encoding, Deep Feature Synthesis (featuretools), autofeat |
| Model selection | which algorithm | portfolio search, meta-learning |
| HPO | hyperparameters of the chosen model | random, TPE (Optuna), Hyperband, BOHB, ASHA |
| Ensembling | combine the best models | greedy ensemble selection, stacking, bagging |

### 4.2 AutoML frameworks

| Framework | Search method | Ensembling | Sweet spot |
|-----------|---------------|-----------|-----------|
| Auto-sklearn | meta-learning warm-start + Bayesian (SMAC) | greedy ensemble of top pipelines | tabular, sklearn ecosystem |
| TPOT | genetic programming over pipelines | pipeline is the output | tabular, interpretable pipeline export |
| H2O AutoML | random grid search over a fixed algorithm portfolio (no Bayesian model) | stacked ensembles (super learner) | tabular, enterprise/Java |
| AutoGluon | fixed portfolio, minimal HPO; 1.6 `extreme` preset (GPU) is led by tabular foundation models (Nori, TabICLv2, TabDPT-Turbo) plus a TabPrep LightGBM | multi-layer stacking + bagging | tabular/vision/text, fast strong baseline |
| Google Agent Platform AutoML (formerly Vertex AI AutoML) | proprietary search + HPO | managed | no-infra teams; tabular and image only since the Text/Video AutoML shutdowns in 2025 |

### 4.3 Multi-fidelity HPO family (the resource-allocation lineage)

| Method | Idea | Net-new here? |
|--------|------|---------------|
| Successive Halving (SHA) | run n configs at budget r, keep top 1/eta, ×eta budget, repeat | yes (foundation) |
| **ASHA** | asynchronous SHA: promote as soon as a finished config is in the top 1/eta, never idle a worker | **yes (net-new)** |
| Hyperband | run SHA over several brackets to hedge the n-vs-r tradeoff | cross-link `../experiment_tracking_and_versioning/` |
| BOHB | Hyperband's budget scheduling + TPE choosing *which* config to run | cross-link `../experiment_tracking_and_versioning/` |
| TPE / Optuna | Bayesian choice of *which* config, no budget scheduling | cross-link parent `../model_evaluation_and_selection/` |

SHA/ASHA/Hyperband decide **how much budget** each config gets; TPE decides **which config** to try. BOHB does both. This is the clean mental split.

```
survivors = n / eta
next_r    = r x eta
```

**Stated plainly.** "Give everybody a tiny amount of compute, throw away the worst fraction, and give the survivors that same total amount of compute again — repeat until one is left."

The whole family rests on one bet: a config that is bad after 1 epoch is probably still bad after 81, so paying for those 80 extra epochs is waste. That bet is usually right and occasionally wrong (slow-starting configs with warmup or low learning rates get killed unfairly), which is the single failure mode to remember.

| Symbol | What it is |
|--------|------------|
| `n` | How many configurations enter the rung |
| `r` | Budget each surviving config gets at this rung — epochs, data fraction, or wall-clock |
| `eta` | Reduction factor. Keep the top `1/eta`, multiply the budget by `eta`. Typically 3 or 4 |
| `1/eta` | The survival rate. `eta = 3` means the top third advances and two-thirds die |
| rung | One round of the above. Rung 0 is the cheapest and widest; the last rung is one config at full budget |
| bracket | A full ladder of rungs. Hyperband runs several brackets with different starting `n` |

**Walk one example.** The `eta = 3` ladder plotted in 5.3 below, starting from 81 configs at 1 epoch each:

```
  rung    n (configs)   r (epochs each)   cost = n x r
    0          81              1              81
    1          27              3              81       81 / 3 = 27 survive, r x 3
    2           9              9              81
    3           3             27              81
    4           1             81              81
                                            -----
                              total          405 epoch-units

  naive alternative: train all 81 configs to the full 81 epochs
                              total     81 x 81 = 6561 epoch-units

  saving = 6561 / 405 = 16.2x, and the winner still received the full 81 epochs
```

The striking part is the middle column: every rung costs exactly the same 81 epoch-units. That is not a coincidence — it is the design. Because `n` shrinks by `eta` exactly as `r` grows by `eta`, `n x r` is invariant, so a ladder of `k` rungs costs `k` times one rung. Total cost is therefore linear in the number of rungs, while the budget the finalist receives grows *exponentially* — that trade is the entire reason multi-fidelity HPO works.

**Why `eta` is the knob that sets your risk.** Raise `eta` and you cull harder: fewer rungs, cheaper search, but a higher chance of killing a late-blooming config on almost no evidence. Lower it and the search is fairer but costs more — the same ladder at `eta = 2` starting from 64 configs runs 7 rungs for 448 epoch-units against 4096 for full training, only a 9.1x saving versus 16.2x. `eta = 3` is the common default because it is roughly where the saving curve starts flattening while the culling is still evidence-based. This is also exactly what `reduction_factor=3` sets in the Ray Tune ASHA snippet in 6.3.

### 4.4 The three NAS axes

**Search space:**
- *Cell-based* (NASNet, DARTS): search one small "cell", then stack the discovered cell N times. DARTS's cell is a DAG of 7 nodes over 8 candidate operations (separable 3×3/5×5 conv, dilated 3×3/5×5 conv, max/avg pool 3×3, skip, zero); NASNet's is B=5 blocks over a 13-operation pool. Small space, transfers across depths and datasets.
- *Macro / whole-network*: search the entire network graph. Huge space, more expressive, far harder to search.

**Search strategy:**
- *RL controller* (NASNet, ENAS): an RNN emits an architecture token-by-token; the validation accuracy is the reward; REINFORCE updates the controller.
- *Evolutionary* (AmoebaNet, regularized evolution): maintain a population, mutate the best (add/remove op, rewire), tournament-select. Robust on discrete/non-differentiable spaces.
- *Gradient-based* (DARTS): relax the discrete op choice into a softmax and differentiate through it.

**Performance estimation strategy** (the cost lever):
- *Full training*: train each candidate to convergence. Exact, ~2000 GPU-days for RL-NAS.
- *Weight-sharing / one-shot supernet* (ENAS, DARTS, Once-for-All): one over-parameterized network; every sub-architecture inherits shared weights, scored without per-candidate training. Two-to-three orders of magnitude cheaper; introduces rank noise.
- *Proxy / low-fidelity*: fewer epochs, downscaled images, subset of data, or a learned accuracy predictor. Fast, biased.

---

## 5. Architecture Diagrams

### 5.1 AutoML pipeline

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    D([Raw dataset X, y]) --> FE["Automated feature\nengineering"]
    ML["Meta-learning\nwarm-start"] --> MS
    FE --> MS["Model & pipeline\nsearch"]
    MS --> HPO["Multi-fidelity HPO\n(ASHA / Hyperband)"]
    HPO --> EV{"CV score\nimproved?"}
    EV -->|yes| MS
    EV -->|no, budget spent| ENS["Ensemble / stacking\ntop-K pipelines"]
    ENS --> OUT([Deployable model])

    class D,OUT io
    class ML frozen
    class FE,MS train
    class HPO mathOp
    class EV mathOp
    class ENS base
```

The AutoML loop is a budget-bounded cycle: search proposes pipelines, multi-fidelity HPO scores them cheaply, and when the time budget is spent the top-K survivors are stacked rather than a single winner returned — ensembling is where most of the final accuracy comes from.

### 5.2 The NAS loop

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    SS([Search space\ncell or macro]) --> SAMP["Sample\narchitecture a"]
    SAMP --> EST["Estimate performance\nsupernet or proxy"]
    EST --> REW["Validation reward R(a)"]
    REW --> UPD["Update strategy\nRL / evo / gradient"]
    UPD --> SAMP
    REW --> BEST([Best architecture])

    class SS,BEST io
    class SAMP train
    class EST mathOp
    class REW train
    class UPD frozen
```

Every NAS method is this same loop; the three axes are exactly the three interior nodes — the search space (left), the estimation node (how `R(a)` is computed), and the update node (the strategy that turns rewards into the next sample).

### 5.3 Successive Halving resource allocation (eta = 3)

```mermaid
xychart-beta
    title "Successive Halving (eta=3): configs surviving per rung"
    x-axis ["Rung 0 (r=1)", "Rung 1 (r=3)", "Rung 2 (r=9)", "Rung 3 (r=27)", "Rung 4 (r=81)"]
    y-axis "Configurations still alive" 0 --> 90
    bar [81, 27, 9, 3, 1]
```

With reduction factor eta=3, each rung keeps the top 1/3 and triples the per-config budget: 81 configs get 1 epoch, the best 27 get 3, then 9 get 9, 3 get 27, and 1 finalist gets 81. Total cost is ~5×81 = 405 epoch-units instead of 81×81 = 6561 for training all to the max budget — a ~16x saving.

### 5.4 Sample efficiency: random vs Bayesian vs Hyperband

```mermaid
xychart-beta
    title "Best validation error vs total budget (lower and left is better)"
    x-axis "Total budget (full-train equivalents)" [10, 20, 40, 80, 160]
    y-axis "Best validation error (%)" 5 --> 25
    line "random search" [22, 18, 15, 13, 12]
    line "Bayesian (TPE)" [20, 14, 11, 9, 8]
    line "Hyperband/BOHB" [16, 11, 9, 8, 7]
```

Top line = random search, middle = Bayesian (TPE), bottom = Hyperband/BOHB. Bayesian beats random by choosing *which* config to try; Hyperband beats both early by killing weak configs at low fidelity, so it reaches a strong error with a fraction of the budget.

### 5.5 NAS search-strategy tradeoff space

```mermaid
quadrantChart
    title NAS search-strategy tradeoff (cost vs final quality)
    x-axis "Low search cost" --> "High search cost"
    y-axis "Lower final quality" --> "Higher final quality"
    quadrant-1 "Worth it at scale"
    quadrant-2 "Cheap and strong"
    quadrant-3 "Fast baselines"
    quadrant-4 "Avoid: costly, weak"
    "RL controller (NASNet)": [0.92, 0.85]
    "Evolutionary (AmoebaNet)": [0.85, 0.88]
    "Once-for-All supernet": [0.60, 0.90]
    "DARTS (gradient)": [0.20, 0.72]
    "Weight-sharing (ENAS)": [0.28, 0.66]
    "Random search": [0.12, 0.48]
```

The frontier that matters is the top-left: DARTS and ENAS deliver most of the quality at a tiny fraction of RL/evolutionary cost, while Once-for-All buys back the top-right quality by amortizing one expensive supernet over many deployment targets.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Auto-sklearn — meta-learning + Bayesian search

```python
from __future__ import annotations

import numpy as np
import autosklearn.classification
import autosklearn.metrics


def run_auto_sklearn(X_train: np.ndarray, y_train: np.ndarray) -> object:
    """
    Auto-sklearn = SMAC Bayesian optimization over sklearn pipelines,
    warm-started by meta-learning (38 meta-features, k=25 nearest of 140 OpenML
    datasets by L1 distance), then a greedy post-hoc ensemble of the best runs.

    STATUS CHECK BEFORE USING: auto-sklearn's last release is 0.15.0 (Feb 2023)
    and it is effectively unmaintained; it does not install against current
    scikit-learn or Python. Treat it as a research baseline, not a production
    default — AutoGluon or H2O are the maintained tabular options.
    """
    automl = autosklearn.classification.AutoSklearnClassifier(
        time_left_for_this_task=3600,     # total wall-clock budget (seconds)
        per_run_time_limit=300,           # kill any single pipeline after 5 min
        ensemble_kwargs={"ensemble_size": 50},   # ensemble the 50 best models
        metric=autosklearn.metrics.roc_auc,
        resampling_strategy="cv",
        resampling_strategy_arguments={"folds": 5},
        n_jobs=-1,
        seed=42,
    )
    automl.fit(X_train, y_train)          # meta-learning skips the cold start
    print(automl.leaderboard())           # top pipelines + ensemble weights
    return automl
```

### 6.2 AutoGluon — portfolio stacking (little HPO)

```python
from autogluon.tabular import TabularPredictor
import pandas as pd


def run_autogluon(train_df: pd.DataFrame) -> TabularPredictor:
    """
    AutoGluon largely skips per-model HPO. It trains a fixed portfolio
    (LightGBM, CatBoost, XGBoost, RF, NN) and multi-layer-STACKS + bags them.
    Stacking a diverse portfolio is more sample-efficient than tuning one model.
    """
    return TabularPredictor(label="target", eval_metric="roc_auc").fit(
        train_df,
        presets="best_quality",   # enables multi-layer stacking + bagging
        time_limit=3600,
    )
```

### 6.3 ASHA with Ray Tune (net-new: async multi-fidelity)

```python
from ray import tune
from ray.tune.schedulers import ASHAScheduler


def train_fn(config: dict) -> None:
    """Report an intermediate metric each epoch so ASHA can promote/stop."""
    model = build_model(config)
    for epoch in range(config["max_epochs"]):
        val_acc = train_one_epoch(model, config)
        # tune.report(metrics: dict, *, checkpoint=None)
        tune.report({"val_acc": val_acc})   # value at this rung's budget


def search() -> "tune.ResultGrid":
    scheduler = ASHAScheduler(
        metric="val_acc", mode="max",
        max_t=81,             # max resource (epochs) the best config reaches
        grace_period=1,       # min epochs before any config can be stopped (rung 0)
        reduction_factor=3,   # eta: keep the top 1/3 at each rung
    )
    tuner = tune.Tuner(
        train_fn,
        tune_config=tune.TuneConfig(scheduler=scheduler, num_samples=81),
        param_space={
            "lr": tune.loguniform(1e-4, 1e-1),
            "weight_decay": tune.loguniform(1e-6, 1e-2),
            "max_epochs": 81,
        },
    )
    return tuner.fit()
```

ASHA differs from synchronous SHA in one decisive way: it never blocks. Synchronous SHA must wait for *all* configs in rung k to finish before promoting the top 1/eta, so a single straggler idles the whole cluster. ASHA promotes a config to rung k+1 the moment rung k has at least eta finished trials with that config in the top 1/eta seen so far — keeping every worker busy and scaling near-linearly to hundreds of workers.

<!-- clip worker-promotes-without-waiting-for-the-rung -->

### 6.4 Optuna with a Hyperband pruner (cross-link, not repeat)

The parent module ([../model_evaluation_and_selection/model_evaluation_and_selection.md](model_evaluation_and_selection.md)) covers TPE and the `MedianPruner` in depth. The only net addition here is that Optuna can use a multi-fidelity pruner directly, giving Hyperband-style early stopping inside a TPE search:

```python
import optuna

study = optuna.create_study(
    direction="maximize",
    sampler=optuna.samplers.TPESampler(seed=42),   # which config (Bayesian)
    pruner=optuna.pruners.HyperbandPruner(          # how much budget (multi-fidelity)
        min_resource=1, max_resource=81, reduction_factor=3
    ),
)
# study.optimize(objective, n_trials=200)  -> this is essentially BOHB
```

Since Optuna 5.0 (September 2026), the default `TPESampler` is multivariate with constant liar for single-objective studies, so the sampler models parameter interactions, and parallel workers treat running trials as provisionally bad instead of sampling next to them. TPESampler + HyperbandPruner is, conceptually, BOHB. See [../experiment_tracking_and_versioning/experiment_tracking_and_versioning.md](../experiment_tracking_and_versioning/experiment_tracking_and_versioning.md) for the Hyperband/BOHB scheduling internals.

### 6.5 DARTS — differentiable NAS (torch sketch)

```python
import torch
import torch.nn as nn
import torch.nn.functional as F


class MixedOp(nn.Module):
    """One DARTS edge: a softmax-weighted sum over candidate operations."""

    def __init__(self, ops: list[nn.Module]) -> None:
        super().__init__()
        self._ops = nn.ModuleList(ops)   # e.g. conv3x3, conv5x5, maxpool, skip, zero

    def forward(self, x: torch.Tensor, alpha: torch.Tensor) -> torch.Tensor:
        # alpha: architecture logits for this edge, shape [num_ops]
        weights = F.softmax(alpha, dim=-1)         # continuous relaxation of the choice
        return sum(w * op(x) for w, op in zip(weights, self._ops))
```

DARTS relaxes the discrete "pick one operation per edge" into a differentiable softmax over all operations, then solves a **bilevel** problem — inner: train shared weights `w` on the training split; outer: update architecture logits `alpha` on the *validation* split:

```python
# alpha = architecture parameters (one logit vector per edge, ~few thousand params)
# w     = supernet weights (shared across all candidate ops, the expensive part)
arch_opt = torch.optim.Adam([alpha], lr=3e-4, weight_decay=1e-3)
w_opt = torch.optim.SGD(supernet.parameters(), lr=0.025, momentum=0.9)

for x_tr, y_tr, x_val, y_val in loader:
    # Step 1 (inner): update weights w on the TRAIN split
    w_opt.zero_grad()
    F.cross_entropy(supernet(x_tr, alpha), y_tr).backward()
    w_opt.step()

    # Step 2 (outer): update architecture alpha on the VALIDATION split
    arch_opt.zero_grad()
    F.cross_entropy(supernet(x_val, alpha), y_val).backward()
    arch_opt.step()

# Discretize: on each edge keep argmax(alpha), retrain the pruned net from scratch
final = {edge: ops[a.argmax()] for edge, a in arch_logits.items()}
```

Because there is one supernet and search is ordinary gradient descent, DARTS finishes in 1.5 GPU-days (first-order) or 4 GPU-days (second-order) on CIFAR-10, against ~2000 for RL-NAS. The catch: alpha is optimized on the val split, so the search *is* fitting the validation set — see the broken-then-fix below.

**What it means.** "Instead of choosing one operation per edge, run *all* of them and blend their outputs with learnable weights — then the choice becomes a set of numbers you can differentiate, and gradient descent picks the architecture for you."

The trick is that "which of these 5 operations" is a discrete question with no gradient, so DARTS answers a nearby continuous question instead — "what mixture of these 5 operations" — solves that with ordinary backprop, and only at the very end snaps the mixture back to a single winner. Everything good and everything broken about DARTS follows from that substitution.

| Symbol | What it is |
|--------|------------|
| `alpha` | Architecture logits — one raw score per candidate operation on one edge. A few thousand numbers total |
| `w` | Supernet weights — the actual conv kernels shared by every candidate. Millions of numbers, the expensive part |
| `softmax(alpha)` | Turns the raw logits into mixture weights that are positive and sum to 1 |
| `sum(w_i * op_i(x))` | The mixed edge output: every operation runs, weighted by its share |
| bilevel | Two nested optimizations: inner updates `w` on train, outer updates `alpha` on validation |
| `argmax(alpha)` | The discretization step — keep only the highest-weighted op per edge, then retrain from scratch |

**Walk one example.** One edge with the 5 candidate operations from the `MixedOp` docstring, after some search steps:

```
  operation      alpha (logit)   exp(alpha - max)   softmax weight
  conv3x3            2.1             1.0000            0.5931
  conv5x5            0.4             0.1827            0.1083
  maxpool            0.3             0.1653            0.0980
  zero              -1.2             0.0369            0.0219
  skip               0.9             0.3012            0.1786
                                    ------            ------
                                     1.6861            1.0000

  edge output = 0.5931*conv3x3(x) + 0.1083*conv5x5(x) + 0.0980*maxpool(x)
              + 0.0219*zero(x)    + 0.1786*skip(x)

  discretize: argmax -> conv3x3 (0.5931), drop the other four, retrain the pruned net
```

Two things to read off this. First, the forward pass costs the sum of all five operations, not one — that is why the supernet is memory-hungry and why the search space must stay small (a cell of ~7 nodes, not a whole macro network). Second, `conv3x3` wins with only 0.59 of the mass, so the discretized network is meaningfully different from the mixture that was actually validated. That gap between "the blend we measured" and "the single op we ship" is why the final net must be **retrained from scratch** and why weight-sharing rank disorder (Best Practice 7) is real.

**Why `skip` and `zero` in the candidate set cause the famous collapse.** Both are parameter-free, so they train instantly while the convs are still warming up — early in the search they look better, their alpha grows, and a rich-get-richer loop can drive a cell to nearly all skip-connects. The model looks like it converged; it actually degenerated into an identity function. That is Best Practice 6's warning: skip-heavy output means switch to DARTS+/P-DARTS or add a skip-connect regularizer, not "the search found a simple architecture."

### 6.6 Broken → Fix — AutoML data leakage through CV

The most common way an AutoML score comes out 2–4 AUC points too high is fitting preprocessing on the full dataset *before* cross-validation, so every validation fold has already leaked into the scaler/imputer/target-encoder.

```python
import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.model_selection import cross_val_score
from sklearn.ensemble import GradientBoostingClassifier

X: np.ndarray
y: np.ndarray
model = GradientBoostingClassifier(random_state=42)

# BROKEN: scaler/imputer fit on the FULL X before CV -> validation rows leak in.
# The scaler's mean/std (and any target encoding) already saw the val folds.
scaler = StandardScaler().fit(X)                 # sees every row, including val
X_scaled = scaler.transform(X)
leaky = cross_val_score(model, X_scaled, y, cv=5, scoring="roc_auc")
# reported ~0.88, but production ~0.85 — the ~0.03 gap is pure leakage

# FIXED: put every fit-transform step INSIDE the CV loop via a Pipeline,
# so the scaler/imputer are re-fit on each training fold only.
pipe = Pipeline([
    ("impute", SimpleImputer(strategy="median")),
    ("scale", StandardScaler()),
    ("clf", model),
])
honest = cross_val_score(pipe, X, y, cv=5, scoring="roc_auc")
# reported ~0.85 — matches production
```

The same trap sinks NAS: if `alpha` (DARTS) or the controller (ENAS) is selected on a split you *also* report, the number is search-overfit. Always reserve a test set the search never touches.

---

## 7. Real-World Examples

**NASNet (Google, 2017):** an RNN controller trained with REINFORCE searched a cell on CIFAR-10 (500 GPUs x 4 days = 2000 GPU-days), then transferred the cell to ImageNet — NASNet-A (6 @ 4032) reached 82.7% top-1 / 96.2% top-5, and 74.0% top-1 in the mobile setting. It proved NAS could beat hand-designed nets but at a cost only a hyperscaler could pay.

**DARTS (2018):** differentiable search cut that to 1.5 GPU-days (first-order) / 4 GPU-days (second-order) on CIFAR-10, at 26.7% ImageNet mobile top-1 error against NASNet-A's 26.0% — making NAS reproducible on a single GPU and triggering the whole one-shot NAS literature.

**EfficientNet (Google, 2019):** NAS found the `EfficientNet-B0` base cell using the MnasNet search space and its multi-objective reward `ACC(m) x [FLOPS(m)/T]^w` — note this targeted **FLOPS, not device latency**, so unlike MnasNet it was *not* hardware-aware. Compound scaling then grew B0 (77.1% top-1, 0.39B FLOPs) to B1–B7; B7 reaches 84.3% ImageNet top-1 while being **8.4x smaller in parameters and 6.1x faster at inference** than GPipe (not "8x fewer FLOPs").

**MnasNet / MobileNetV3 (Google, on-device):** hardware-aware NAS put *measured* latency — big CPU core of a Pixel 1 phone, batch size 1 — into a multiplicative reward `ACC(m) x [LAT(m)/T]^w` with w = -0.07, producing models tuned to real device kernels rather than FLOPs; MobileNetV3 mixed NAS with NetAdapt fine-tuning of layer widths.

**Once-for-All (MIT, 2020):** trained one elastic supernet for ~1200 V100-hours, then extracted specialized sub-networks for phones/FPGAs/CPUs with *no retraining* (an extra ~40 GPU-hours builds the accuracy predictor) — search cost amortized across all deployment targets, a fit for on-device vision (see §14).

**Auto-sklearn / AutoGluon on tabular:** the AutoGluon-Tabular paper reports that in two popular Kaggle competitions AutoGluon beat 99% of participating data scientists after 4 hours of training, and that it outperformed TPOT, H2O, AutoWEKA, auto-sklearn and Google AutoML Tables across 50 tasks. Both consistently beat non-expert manual baselines — though rarely a *strong* expert-tuned XGBoost on a single well-understood dataset.

---

## 8. Tradeoffs

### NAS search-strategy comparison

| Strategy | Typical search cost | Final quality | Stability / reproducibility | Best when |
|----------|---------------------|---------------|-----------------------------|-----------|
| RL controller (NASNet) | 2000 GPU-days (full-train) | very high | low (seed-sensitive) | you have hyperscaler compute |
| Evolutionary (AmoebaNet) | 3150 GPU-days (full-train) | very high | medium; robust on discrete spaces | non-differentiable search space |
| Gradient / DARTS | 1.5 GPU-days first-order, 4 second-order (weight-share) | high | low — can collapse to all skip-connects | differentiable cell space, tight budget |
| ENAS (RL + weight-share) | 0.5 GPU-day | medium-high | medium | cheap search, tolerant of rank noise |
| Once-for-All | ~1200 V100-hours once, then ~free per target | high across targets | high | many hardware targets to serve |
| Random search | 4 GPU-days (DARTS's own random baseline) | surprisingly competitive | high (the baseline to beat) | always run it first |

Costs in this table are the figures reported side by side in DARTS Table 1 (CIFAR-10 search), which is the only place they are measured on a common footing.

### Multi-fidelity HPO comparison

| Method | Chooses which config | Chooses budget per config | Parallelism |
|--------|----------------------|---------------------------|-------------|
| Random | no (uniform) | fixed | embarrassingly parallel |
| TPE / Optuna | yes (Bayesian) | fixed | async |
| Successive Halving | no | yes (rungs) | synchronous (stragglers idle workers) |
| ASHA | no | yes (rungs) | **async, near-linear to 100s of workers** |
| Hyperband | no | yes (multiple brackets) | synchronous per bracket |
| BOHB | yes (TPE) | yes (Hyperband) | async |

### AutoML vs strong manual baseline

| Dimension | AutoML/NAS | Strong manual baseline |
|-----------|-----------|------------------------|
| Time-to-first-model | hours, hands-off | days, expert-driven |
| Peak accuracy on one task | ties or slightly below expert | often best |
| Many similar tasks | wins (amortized) | expensive to repeat |
| Reproducibility | fragile (NAS), good (tabular AutoML) | good with discipline |
| Compute cost | high (NAS) to moderate (tabular) | low |
| Interpretability of choices | low | high |

---

## 9. When to Use / When NOT to Use

**Use AutoML when:**
- You have many similar tabular problems (dozens of churn/propensity models) — the search amortizes.
- You need a strong baseline fast and lack a tuning expert.
- You want an ensemble you would not hand-build (AutoGluon stacking).

**Use NAS when:**
- You ship to a fixed hardware target with a hard latency/energy budget (on-device vision, edge) — hardware-aware NAS earns its cost (§14).
- You serve *many* targets and can amortize one supernet (Once-for-All).
- A known-good backbone (ResNet, EfficientNet) does not exist for your modality/constraint.

**Do NOT use AutoML/NAS when:**
- A well-understood strong baseline exists — a tuned XGBoost or an off-the-shelf EfficientNet usually matches NAS on a single task at ~0 search cost.
- Compute is scarce — a 2000-GPU-day RL search is indefensible when transfer learning is an option.
- You cannot hold out a clean test set the search never sees — you will report search-overfit numbers.
- The bottleneck is data quality or label noise, not architecture — no search fixes bad labels.

---

## 10. Common Pitfalls

**Pitfall 1 — Reporting the search-validation score as the final metric.**
A team ran DARTS, optimized `alpha` on a val split, and reported that same split's accuracy as the result — a 2.1% "gain" that vanished on a truly held-out test set. NAS meta-optimizes the val set across thousands of candidates; the search-selection split and the final-report split must be different. Always keep a locked test set.

**Pitfall 2 — DARTS collapsing to all skip-connections.**
Vanilla DARTS often degenerates: as the supernet trains, `softmax(alpha)` concentrates on parameter-free skip-connect ops (they reduce training loss fastest early), yielding a shallow, weak final net. Fixes: DARTS+ (early stopping on skip count), P-DARTS (progressive depth), or a regularizer penalizing skip dominance. If your searched cell is mostly skips, you hit this.

**Pitfall 3 — Weight-sharing rank disorder.**
One-shot supernets score sub-architectures with shared weights, but the supernet ranking can correlate poorly with true stand-alone accuracy. Reported Kendall tau spans nearly the whole range depending on the supernet and search space — FairNAS notes that a method based on incomplete training reaches an average tau of only 0.474 while FairNAS itself reports 0.9487, and other work finds many one-shot supernets near zero. Do not assume any particular value; measure it on your own space. The "best" supernet architecture may not be the best when trained from scratch. Mitigate with a sampling scheme that trains candidates more evenly (uniform single-path sampling in SPOS, strict fairness sampling in FairNAS), or retrain the top-k candidates standalone before choosing.

**Pitfall 4 — AutoML CV leakage (see §6.6).**
Fitting scalers, imputers, or target encoders on the full dataset before CV inflates scores 2–4 points. Every fit-transform must live inside the CV fold via a Pipeline. This is the number-one reason an AutoML leaderboard score does not reproduce in production.

**Pitfall 5 — Not running the random-search baseline.**
On NAS-Bench-201, plain random search lands 0.2–1.0 percentage points behind the strongest methods on all three datasets (93.70/71.04/44.57 vs REA's 93.92/71.84/45.54). Teams have burned thousands of GPU-hours on elaborate searches that never beat random. Note the same table also shows random search *with parameter sharing* (RSPS) collapsing to 87.66/58.33/31.14 — the weight sharing, not the random sampling, is what destroys it. Report random search or the result is not credible.

**Pitfall 6 — Optimizing FLOPs as a latency proxy.**
FLOPs correlate poorly with real device latency — memory-bound depthwise convs and non-fused ops can be slow at low FLOPs. Hardware-aware NAS must use *measured* latency (or a latency LUT/predictor for the actual device), not FLOPs, or the "efficient" model is slow in production.

**Pitfall 7 — Unbounded per-trial budget in a search.**
Running an AutoML search without `per_run_time_limit` lets one pathological pipeline (a giant SVM on 500k rows) consume the entire budget. Always cap per-trial wall-clock and use a multi-fidelity scheduler (ASHA/Hyperband) so weak configs die early.

**Pitfall 1 as code: the best trial's validation score reported as the result.**

```python
# BROKEN: the maximum of 200 noisy validation scores is reported as accuracy
study.optimize(objective, n_trials=200)          # objective scores each config on X_val
print("accuracy:", study.best_value)
```

```python
# FIX: refit the chosen config on train + validation, score once on an untouched test set
import numpy as np

best = make_model(**study.best_params).fit(np.vstack([X_tr, X_val]), np.concatenate([y_tr, y_val]))
print("accuracy:", best.score(X_test, y_test))
```

Each validation score is an estimate with noise, and the search picks the configuration whose noise happened to be most favourable. The more trials, the more optimistic `best_value` becomes, even if every trial is genuinely the same model. Report the number from data the search never saw, and expect it to be lower.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|------|------|-------|
| Auto-sklearn | tabular AutoML | meta-learning warm-start + SMAC Bayesian + ensemble. **Effectively unmaintained** — last release 0.15.0, Feb 2023; will not install against current sklearn |
| AutoGluon | tabular/vision/text AutoML | portfolio stacking; 1.6.3 (2026-09-18). `presets="best_quality"` on CPU; with a GPU, `presets="extreme"` (rebuilt in 1.6 around TabICLv2, Nori and TabDPT-Turbo) is the recommended preset; the 1.6 release reports 27x faster training than 1.5 `extreme`. `presets="noncommercial"` adds TabPFN-3, which needs a Prior Labs licence for commercial use. `fit(validation_structure=...)` keeps internal validation splits grouped or temporal. Models from older versions must be retrained. Tabular-FM caveats: [model selection §4.2](../model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md) |
| TPOT | tabular AutoML | genetic programming; exports a sklearn pipeline. Rewritten from scratch — TPOT2 was merged back in as TPOT v1.x, and the API changed, so pre-1.0 snippets do not carry over |
| H2O AutoML | tabular AutoML | stacked ensembles, Java/enterprise |
| Google Agent Platform AutoML (formerly Vertex AI AutoML) | managed AutoML | tabular and image only. The standalone "Cloud AutoML" products were shut down in 2024; Vertex AI AutoML **Text** shut down 2025-06-15 and AutoML **Video** 2025-07-31, both redirected to Gemini tuning |
| Ray Tune | distributed HPO | `ASHAScheduler`, `HyperBandScheduler`, PBT |
| Optuna | HPO | TPE sampler + `HyperbandPruner` (≈ BOHB), see parent module. 5.0: multivariate TPE with constant liar by default, TPE is the multi-objective default, `optuna.multi_objective` removed |
| Microsoft NNI | NAS + HPO toolkit | DARTS, ENAS, ASHA, PBT under one API — **repository archived by Microsoft on 2024-09-18, read-only**; last release 3.0 (Sept 2023). Do not start new work on it |
| DARTS / PyTorch | differentiable NAS | continuous relaxation, bilevel opt |
| Once-for-All | supernet NAS | one supernet, per-target sub-nets, no retrain |
| NAS-Bench-201 / NATS-Bench | NAS benchmarks | tabular lookup of architectures for fair comparison |

Cross-links: [../gpu_and_hardware_optimization/gpu_and_hardware_optimization.md](../gpu_and_hardware_optimization/gpu_and_hardware_optimization.md) (profiling, tensor cores — where the GPU-days go), [../distributed_training/distributed_training.md](../distributed_training/distributed_training.md) (DDP/FSDP to parallelize supernet training), [../model_compression_and_efficiency/model_compression_and_efficiency.md](../model_compression_and_efficiency/model_compression_and_efficiency.md) (quantization/pruning/distillation that pair with hardware-aware NAS).

---

## 12. Interview Questions with Answers

**Q: When is AutoML or NAS actually worth it over a strong manual baseline?**
**Short:** AutoML or NAS pays off only when its search cost is amortized across many similar problems or a fixed hardware latency target.
It is worth it when you have many similar problems to solve or a fixed hardware target to optimize for, and rarely worth it for a single one-off task where a tuned baseline exists. AutoML amortizes across dozens of tabular models and NAS earns its cost when a device latency budget makes an off-the-shelf backbone unusable; on a single well-understood dataset a tuned XGBoost or a stock EfficientNet usually matches NAS at ~0 search cost. Decide by whether the search cost is amortized.

**Q: What are the three axes that define any NAS method?**
**Short:** Every NAS method is defined by its search space, its search strategy, and its performance-estimation strategy.
Every NAS method is defined by its search space, its search strategy, and its performance-estimation strategy. The search space fixes which architectures are reachable (cell-based vs macro); the strategy explores it (RL controller, evolution, or gradient descent); estimation scores a candidate cheaply (full training, a weight-sharing supernet, or a low-fidelity proxy). These are independent — DARTS is (cell space) × (gradient) × (weight-sharing).

**Q: Why did early RL-based NAS cost ~2000 GPU-days while DARTS costs a few GPU-days?**
**Short:** DARTS trains one shared supernet once instead of thousands of candidates from scratch, cutting cost by roughly 500 to 1300x.
Because RL-NAS trained thousands of candidate networks from scratch, while DARTS trains one shared supernet a single time and turns search into ordinary gradient descent. NASNet ran 500 GPUs for 4 days (2000 GPU-days); DARTS reports 1.5 GPU-days first-order and 4 second-order, a 500x to 1300x saving. That saving comes almost entirely from the performance-estimation axis (weight sharing), not from a smarter search strategy. This is the core lesson: in NAS, where you spend fidelity dominates cost.

**Q: How does Successive Halving work and what does the reduction factor eta control?**
**Short:** Successive Halving keeps the top 1/eta of configs at each rung and multiplies their budget by eta, with eta controlling pruning aggressiveness.
Successive Halving runs many configs at a small budget, keeps the top 1/eta, multiplies the survivors' budget by eta, and repeats until one remains. Eta is the aggressiveness dial: eta=3 keeps a third each rung (81→27→9→3→1), eta=4 keeps a quarter and prunes faster. Larger eta saves more compute but risks killing a slow-starting config that would have won at full budget.

**Q: What makes ASHA different from synchronous Successive Halving?**
**Short:** ASHA promotes configurations asynchronously as soon as a rung has enough finished trials, avoiding the straggler bottleneck of synchronous SHA.
ASHA promotes configurations asynchronously as soon as a rung has enough finished trials, instead of waiting for every trial in a rung to complete. Synchronous SHA blocks on the slowest trial in a rung, so a single straggler idles the whole cluster; ASHA keeps every worker busy and scales near-linearly to hundreds of workers. This makes it the default multi-fidelity scheduler for large parallel HPO in Ray Tune.

**Q: What problem does Hyperband solve that plain Successive Halving does not?**
**Short:** Hyperband runs Successive Halving at multiple bracket sizes to hedge the unknown tradeoff between many cheap trials and few expensive ones.
Hyperband hedges the unknown tradeoff between trying many configs at low budget versus few configs at high budget by running Successive Halving at several bracket sizes. Pure SHA must guess n (number of configs) and r (starting budget); if it starts too aggressive it kills good slow-starters, too conservative it wastes compute. Hyperband runs a spectrum of brackets so at least one is well-matched to the problem. BOHB then adds TPE to pick *which* configs rather than sampling randomly.

**Q: What is the single most dangerous failure mode of NAS and how do you prevent it?**
**Short:** NAS overfits its chosen architecture to the validation set, so a truly held-out test set the search never touches is mandatory.
NAS overfits the architecture to the validation set, because the search selects among thousands of candidates by their validation score. The winning architecture is fit to that split exactly like an overfit model is fit to its training data, so a truly held-out test set the search never touches is mandatory. Report the test-set number, not the search-selection score, or the "gain" is search overfitting.

**Q: What is a weight-sharing one-shot supernet and what bias does it introduce?**
**Short:** A one-shot supernet scores candidates without training them from scratch, but its ranking can correlate poorly with true standalone accuracy.
A one-shot supernet is a single over-parameterized network whose sub-architectures share weights, so any candidate is scored without training it from scratch. This is what makes ENAS/DARTS two-to-three orders of magnitude cheaper than full-training NAS, but it introduces rank disorder: supernet accuracy can correlate poorly with true stand-alone accuracy, and published Kendall tau values range from near zero to 0.95 depending on the supernet and search space, so no single number can be quoted. Measure the correlation on your own space and mitigate by retraining the top-k candidates standalone before final selection.

**Q: Explain DARTS continuous relaxation and its bilevel optimization.**
**Short:** DARTS relaxes discrete operation choices into a softmax and alternates updating shared weights and architecture logits on separate splits.
DARTS replaces the discrete choice of one operation per edge with a softmax over all candidate operations, making the architecture differentiable. It then solves a bilevel problem: update shared weights `w` on the training split (inner) and architecture logits `alpha` on the validation split (outer), alternating each step. After search, each edge keeps its argmax operation and the pruned network is retrained from scratch.

**Q: What is hardware-aware NAS and how is latency put into the objective?**
**Short:** Hardware-aware NAS adds a measured device-latency term to the search objective instead of relying on a poor FLOPs proxy.
Hardware-aware NAS adds a measured or predicted device-latency term to the search objective. That term is either an additive penalty `accuracy − λ · latency` or MnasNet's multiplicative form `ACC(m) × [LAT(m)/T]^w` with a target latency T. It uses a latency lookup table or predictor for the *actual* target device rather than FLOPs, because FLOPs correlate poorly with real latency (depthwise convs are FLOP-cheap but memory-bound). MnasNet measured latency on the big CPU core of a Pixel 1 phone at batch size 1 and put it straight into the reward; MobileNetV3 inherited that and added NetAdapt. EfficientNet is the counterexample often miscited here: it reused MnasNet's search space but optimized FLOPS, not device latency, so it is not hardware-aware.

**Q: How does auto-sklearn use meta-learning to speed up search?**
**Short:** Auto-sklearn warm-starts Bayesian optimization with pipelines that performed well on past datasets with similar meta-features.
Auto-sklearn warm-starts its Bayesian optimization with configurations that performed well on similar past datasets, ranked by dataset meta-features. It computes 38 meta-features (rows, columns, class ratio, skew, target entropy) of the new dataset, ranks 140 stored OpenML datasets by L1 distance in meta-feature space, and seeds the search with the best-known pipelines of the k = 25 nearest — skipping the cold start. It then runs SMAC Bayesian search and post-hoc greedy-ensembles the best runs.

**Q: How does AutoGluon reach strong accuracy without heavy hyperparameter search?**
**Short:** AutoGluon multi-layer-stacks and bags a fixed portfolio of strong models instead of exhaustively tuning any single one.
AutoGluon largely skips per-model HPO and instead multi-layer-stacks and bags a fixed portfolio of strong models (LightGBM, CatBoost, XGBoost, RF, NN). Stacking a diverse portfolio is more sample-efficient than exhaustively tuning any single model, so it reaches strong accuracy within a time budget where an HPO-heavy approach is still tuning. `presets="best_quality"` turns on the full stacking/bagging stack.

**Q: How does AutoML leak data through cross-validation and how do you stop it?**
**Short:** AutoML leaks when preprocessing is fit on the full dataset before splitting, fixed by placing every transform inside the CV pipeline.
AutoML leaks when preprocessing — scaling, imputation, target encoding — is fit on the full dataset before the CV split, so validation folds influence the transforms and scores inflate 2–4 AUC points. The fix is to put every fit-transform step inside a scikit-learn Pipeline that is evaluated within each fold, so the scaler and imputer see only the training fold. This is the top reason an AutoML leaderboard score fails to reproduce in production.

**Q: DARTS versus ENAS — what is the difference?**
**Short:** ENAS samples discrete architectures via an RL controller, while DARTS relaxes the choice into a differentiable softmax and never samples.
ENAS uses an RL controller to sample discrete architectures from a shared-weight supernet, while DARTS makes the whole supernet differentiable and optimizes architecture weights by gradient descent. Both use weight sharing for cheap estimation, but ENAS still samples discrete graphs and updates the controller with REINFORCE, whereas DARTS never samples — it relaxes the choice into a softmax and back-propagates through it. DARTS is faster to converge but prone to skip-connect collapse.

**Q: What is Once-for-All and why is it efficient across hardware targets?**
**Short:** Once-for-All trains one elastic supernet and extracts specialized sub-networks per latency budget with no per-device retraining.
Once-for-All trains a single elastic supernet once, then extracts specialized sub-networks for different latency budgets with no retraining. Instead of running a fresh NAS per device, the expensive supernet training (~1200 GPU-hours) is amortized across all deployment targets, and a small predictor picks the best sub-net for each device's latency budget. This is the method of choice when you must serve phones, FPGAs, and CPUs from one model family.

**Q: Why are NAS results notoriously hard to reproduce and what should a paper report?**
**Short:** NAS gains are fragile since seeds and training tricks often matter more than the algorithm, so results need multiple seeds and a baseline.
NAS gains are fragile because random seeds, the exact search space, and training tricks (cutout, cosine LR, extra epochs) often contribute more than the search algorithm itself. A credible NAS result must report multiple seeds with variance, the search cost in GPU-days, and a random-search-with-early-stopping baseline. NAS benchmarks like NAS-Bench-201 exist precisely to make comparisons fair by tabulating stand-alone accuracies.

**Q: When would you choose evolutionary NAS over gradient-based DARTS?**
**Short:** Choose evolutionary NAS for discrete or non-differentiable search spaces where no smooth relaxation like DARTS's softmax exists.
Choose evolutionary NAS when the search space is discrete or non-differentiable — quantization bit-widths, hardware-specific ops, or mixed structural choices where no smooth relaxation exists. Evolution (mutate the best, tournament-select) is also more robust than DARTS, which can collapse to all-skip-connect architectures. The cost is many more evaluations, so it fits settings with a cheap estimator (weight sharing or a benchmark lookup) or hyperscaler compute.

**Q: How is Bayesian optimization (TPE) related to and different from Hyperband/ASHA?**
**Short:** TPE chooses which configuration to try next while Hyperband and ASHA decide how much budget each gets, and BOHB combines both.
TPE decides *which* configuration to try next from past results, while Hyperband and ASHA decide *how much* budget to give each configuration; BOHB combines both. TPE alone runs every config at full budget but picks configs intelligently; ASHA/Hyperband run configs at escalating budgets but (in their base form) pick them randomly. Combining a TPE sampler with a Hyperband pruner in Optuna is essentially BOHB — smart selection plus smart budgeting.

---

## 13. Best Practices

1. Run **random search with early stopping first** — it is the baseline every AutoML/NAS method must beat, and often gets within ~1%.
2. Use a **multi-fidelity scheduler** (ASHA in Ray Tune, or Optuna's HyperbandPruner) for any search where trials have an epoch loop — 40–60% of trials die cheaply at low budget.
3. Keep a **locked test set the search never touches**; report on it, never on the search-selection split. NAS meta-optimizes the val set.
4. Put **every preprocessing step inside the CV Pipeline** so scalers/encoders re-fit per fold — the number-one AutoML leakage bug.
5. For on-device NAS, put **measured device latency** (LUT/predictor), not FLOPs, in the objective.
6. When DARTS produces a skip-heavy cell, switch to **DARTS+/P-DARTS** or add a skip-connect regularizer — it is collapsing, not converging.
7. **Retrain the top-k weight-sharing candidates standalone** before final selection to correct supernet rank disorder.
8. Cap **per-trial wall-clock** and total budget; one pathological pipeline can eat the whole search otherwise.
9. Log every trial (config, budget, score, seed, GPU-hours) with MLflow/W&B — see [../experiment_tracking_and_versioning/experiment_tracking_and_versioning.md](../experiment_tracking_and_versioning/experiment_tracking_and_versioning.md); NAS is un-reproducible without it.
10. Prefer **transfer learning or a known backbone** before committing GPU-months to NAS — most single-task problems do not need a bespoke architecture.

---

## 14. Case Study

**Problem:** design an on-device image classifier for a mid-range Android phone. Constraints: **≤ 30 ms** inference latency on the target SoC, **≤ 5 MB** model, ImageNet-style 10-class task, and it must run in the app's existing INT8 TFLite runtime. A stock EfficientNet-B0 hits the accuracy target but runs at ~55 ms on the device — over budget. Retraining a hand-shrunk MobileNet by trial and error had taken the team three weeks and still missed either accuracy or latency.

**Why hardware-aware NAS:** the bottleneck is a *device latency budget*, exactly where NAS beats a manual baseline. FLOPs are a poor proxy here (depthwise convs are FLOP-cheap but memory-bound on this SoC), so latency must be measured on-device and put into the objective.

**Approach:**

1. **Search space** — a MobileNetV3-style macro space: per-block choices of expansion ratio, kernel size (3/5/7), squeeze-excite on/off, and depth. Reachable models span ~10–55 ms.
2. **Latency model** — build a lookup table by benchmarking each candidate operation on the actual SoC, so total latency ≈ sum of per-op LUT entries (predicted within ~8% of measured).
3. **Objective** — maximize `val_accuracy − λ · max(0, latency − 30ms)`, a hard-ish latency penalty (λ tuned so the search respects the 30 ms wall).

**In plain terms.** "Score every candidate on accuracy alone, and charge it a fine for each millisecond it runs over 30 — a fine so steep that no amount of extra accuracy is worth blowing the budget."

The `max(0, ...)` is what makes this a *budget* rather than a tradeoff. Below 30 ms the penalty is exactly zero, so the search is free to chase accuracy without being nudged toward pointlessly fast models; the moment a candidate crosses the wall the fine switches on and grows linearly.

| Symbol | What it is |
|--------|------------|
| `val_accuracy` | Validation accuracy of the candidate sub-net, as a fraction (0.926, not 92.6) |
| `latency` | Predicted on-device milliseconds from the LUT — measured on the real SoC, never FLOPs |
| `30ms` | The hard product budget. The point where the penalty starts biting |
| `max(0, latency - 30)` | Milliseconds *over* budget. Zero for any model already fast enough |
| `lambda` | Price per millisecond of overrun, in accuracy-fraction units. Sets how hard the wall is |

**Walk one example.** The three models from the results table, priced at `lambda = 0.002` per millisecond (2 accuracy points per 10 ms over):

```
  model                    val_acc   latency   overrun   penalty        score
  EfficientNet-B0 (INT8)    0.931     55 ms     25 ms    0.002x25=0.050  0.881
  Manual MobileNet          0.904     28 ms      0 ms    max(0,-2)=0.000 0.904
  Hardware-aware NAS        0.926     27 ms      0 ms    max(0,-3)=0.000 0.926
                                                                        -----
                                                          search picks:  NAS
```

EfficientNet-B0 has the highest raw accuracy and still finishes last, because 25 ms of overrun costs it 0.050 — ten times the 0.005 accuracy edge it holds over the NAS model. That inversion is the objective doing its job: it converts "fastest model that is accurate enough" into a single number the search can maximize. Set `lambda` too low (say 0.0001, a fine of 0.0025) and EfficientNet wins at 0.9285 and ships over budget; set it too high and the search stampedes toward trivially fast, inaccurate nets. Tuning `lambda` until the winner sits just under the wall is the practical recipe.

**Why the latency term is a lookup table and not FLOPs.** Total latency is approximated as the sum of per-operation LUT entries measured on the actual SoC:

```
  block       measured on-device (ms)
  stem                  6.2
  stage 1               4.8
  stage 2               7.1
  stage 3               3.9
  head                  3.0
                      ------
  predicted            25.0   vs 27.0 actually measured end-to-end
  error = |25.0 - 27.0| / 27.0 = 7.4%          (inside the stated ~8% band)
```

A FLOP count would have ranked these blocks completely differently — depthwise convolutions are FLOP-cheap but memory-bandwidth-bound, so on this SoC they cost far more wall-clock than their arithmetic suggests. Putting measured milliseconds in the objective is what let the search find a 27 ms model when three weeks of FLOP-guided hand-tuning could not clear both budgets at once.

4. **Estimation** — a Once-for-All-style elastic supernet trained once (~1200 GPU-hours across 8 GPUs via DDP — see [../distributed_training/distributed_training.md](../distributed_training/distributed_training.md)), then sub-nets extracted per latency budget with no retraining.
5. **Search** — ASHA over sub-net candidates ranked by the supernet, top-10 retrained standalone to correct weight-sharing rank disorder.
6. **Compression** — the chosen sub-net is INT8 quantization-aware-trained and pruned per [../model_compression_and_efficiency/model_compression_and_efficiency.md](../model_compression_and_efficiency/model_compression_and_efficiency.md), landing under both budgets.

**Results:**

```
                       Accuracy   Device latency   Size    Search/design cost
EfficientNet-B0 (INT8)   93.1%        55 ms         5.3 MB   0 (off-the-shelf)
Manual MobileNet (3 wks) 90.4%        28 ms         4.1 MB   3 engineer-weeks
Hardware-aware NAS       92.6%        27 ms         3.8 MB   ~1200 GPU-hours (once)
```

The NAS model met the 30 ms and 5 MB budgets while giving up only 0.5% accuracy vs the too-slow EfficientNet, and beat the hand-tuned MobileNet by 2.2% at the same latency. Because the supernet was trained once, extracting a second sub-net for a *faster* low-end phone (≤ 18 ms) later cost near-zero — the amortization that justified the up-front GPU-hours.

**What made it work — and the trap avoided:** the team reported accuracy on a **held-out test set the search never saw**, not the search-selection split. An earlier internal run had reported the search-val accuracy (94.0%) and it dropped to 92.6% on real held-out data — a textbook case of NAS overfitting the validation set. The lesson matches §10 Pitfall 1: the split you select architectures on and the split you report must be different, or the headline number is search overfitting.

**BROKEN → FIX: reporting the accuracy of the split that chose the winner.** The 94.0% versus 92.6% story above, as code.

```python
from collections.abc import Callable, Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class Candidate:
    arch: str
    search_val_acc: float   # accuracy on the split the search ranked candidates by


# BROKEN: the max over many noisy estimates, reported as if it were one estimate
def report_broken(cands: Sequence[Candidate]) -> tuple[str, float]:
    best = max(cands, key=lambda c: c.search_val_acc)
    return best.arch, best.search_val_acc       # 94.0%: selection bias, not model quality
```

```python
# FIX: shortlist on search-val, choose on a standalone retrain, read the test split exactly once
def report_fixed(cands: Sequence[Candidate],
                 retrain_val_acc: Callable[[str], float],
                 test_acc: Callable[[str], float],
                 top_k: int = 10) -> tuple[str, float]:
    shortlist = sorted(cands, key=lambda c: c.search_val_acc, reverse=True)[:top_k]
    winner = max(shortlist, key=lambda c: retrain_val_acc(c.arch))   # fixes supernet rank disorder
    return winner.arch, test_acc(winner.arch)                          # 92.6%: the honest number
```

Taking the maximum of thousands of validation scores selects for candidates whose score was lucky as well as good, so the winner's search-val accuracy is biased upward by an amount that grows with the number of candidates. The test split must never feed a decision, including the top-10 retrain choice, or it turns into a second validation set with the same bias.
