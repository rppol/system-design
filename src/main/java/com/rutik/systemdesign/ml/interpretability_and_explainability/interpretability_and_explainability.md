# Model Interpretability and Explainability

> Phase 7 (Advanced Topics). This module is the consolidated home for post-hoc
> and intrinsic interpretability of classical and deep models: Shapley/SHAP, LIME,
> permutation importance, PDP/ICE, Integrated Gradients, Grad-CAM, and
> counterfactuals. It unifies methods that are scattered across the repo and adds
> net-new depth on the gradient-based image methods (Grad-CAM, Integrated Gradients).
>
> This is *not* LLM mechanistic interpretability. Attention analysis, circuits, and
> probing of transformers are a different beast and live in
> [`../../llm/mechanistic_interpretability/mechanistic_interpretability.md`](../../llm/mechanistic_interpretability/mechanistic_interpretability.md).
> The tabular fairness/explainability governance angle lives in
> [`../case_studies/cross_cutting/responsible_ai_fairness_and_explainability.md`](../case_studies/cross_cutting/responsible_ai_fairness_and_explainability.md);
> this module goes deeper on the *methods* themselves.

---

## 1. Concept Overview

Interpretability is the degree to which a human can understand *why* a model made a specific decision, or *how* it behaves in general. Explainability is the practice of producing those understandable accounts — through intrinsic (self-explaining) models or post-hoc explanation methods layered onto a black box.

The distinction matters because production ML increasingly runs into three walls that raw accuracy cannot clear:

1. **Regulatory** — the US Equal Credit Opportunity Act (ECOA / Regulation B, 12 CFR 1002.9) requires an *adverse-action notice* stating the specific principal reasons a loan was denied; GDPR Article 22 gives the right not to be subject to a decision based *solely* on automated processing that produces legal or similarly significant effects, plus safeguards (human intervention, expressing a view, contesting the decision) — the phrase "right to explanation" appears only in the non-binding Recital 71, while Articles 13–15 mandate "meaningful information about the logic involved"; the EU AI Act classifies creditworthiness evaluation (Annex III, 5(b), excluding fraud detection) and employment/recruitment (Annex III, 4) as high-risk, and Article 86 does grant affected persons a right to "clear and meaningful explanations" of Annex III decisions. The Digital Omnibus on AI (adopted by Parliament on 2026-06-16 and by the Council on 2026-06-29) moved the application date of Annex III high-risk obligations from 2026-08-02 to 2027-12-02, so these duties are not yet enforceable for credit-scoring or hiring models; build the explanation pipeline now, but do not cite the AI Act as a live obligation before that date.
2. **Debugging** — a model with 0.92 AUC that keys on a leaked timestamp column is worthless in production; explanations surface leakage, spurious correlations, and shortcut learning that metrics hide.
3. **Trust** — a radiologist will not act on a "malignant, p=0.87" score without seeing *where* the model looked; a Grad-CAM heatmap over the actual lesion (not the scanner watermark) earns adoption.

The core taxonomy runs along three axes: **intrinsic vs post-hoc** (is the model self-explaining, or do we explain it after the fact?), **global vs local** (do we explain overall behavior or a single prediction?), and **model-specific vs model-agnostic** (does the method exploit model internals, or treat it as a black box?). Almost every method in this module is a point in that 3-axis space, and choosing well means matching the axis to your model type and your audience.

---

## 2. Intuition

**One-line analogy:** an explanation is a *receipt* for a prediction — it itemizes which features were charged and by how much, so the total (the score) is auditable.

**Mental model:** picture the model as an opaque machine with dials (features) and a readout (score). A *local* method wiggles the dials around one input and watches the readout, attributing the score to each dial's push. A *global* method aggregates those local attributions over the whole dataset to describe the machine's typical behavior. SHAP is the unifying framework that says: the *fair* way to split credit among the dials is the Shapley value from cooperative game theory — the only attribution satisfying a short list of common-sense axioms.

**Why it matters:** two models with identical AUC can be night and day. Model A keys on income, debt ratio, and payment history — defensible, monotone, auditable. Model B achieves the same AUC by keying on ZIP code (a proxy for race) and a data-leak column. You cannot tell them apart from a confusion matrix; you can tell them apart in five minutes with a SHAP summary plot. Interpretability is how you find out which model you actually trained.

**Key insight:** interpretability methods do not tell you *causation* — they tell you what the *model* used, which is only as trustworthy as the model. A large SHAP value for a feature means the model relies on it, not that the feature causes the outcome. Confusing "the model uses X" with "X causes Y" is the single most expensive mistake in this whole area.

---

## 3. Core Principles

1. **Attribution must be additive and complete.** A trustworthy local explanation decomposes the prediction into per-feature contributions that sum to (prediction − baseline). SHAP and Integrated Gradients both enforce this *completeness/efficiency* axiom; ad-hoc importances (raw gradients, single-feature ablation) do not, and their numbers do not reconcile to the score.
2. **Faithfulness beats plausibility.** An explanation that looks reasonable but does not reflect what the model actually computed is worse than none — it manufactures false confidence. Always prefer methods with theoretical faithfulness guarantees (Shapley axioms, completeness) over pretty-but-unverified saliency.
3. **Local and global are different questions.** "Why *this* denial?" (local) and "What drives denials in general?" (global) need different tools. Do not answer one with the other; a global feature ranking cannot justify a single adverse-action notice.
4. **Match the method to the model.** For trees, use exact TreeSHAP (polynomial time); for differentiable nets, use gradient methods (Integrated Gradients, Grad-CAM); for true black boxes, fall back to model-agnostic KernelSHAP or LIME and pay the sampling cost.
5. **Correlated features break naive importance.** Permutation importance, PDP, and KernelSHAP all assume you can perturb one feature independently. When features are correlated, they evaluate the model off the data manifold and produce misleading numbers.
6. **Explanations are part of the product, not an afterthought.** Reason codes, model cards, and audit logs are deliverables with SLAs; budget compute and latency for them (TreeSHAP on every scored applicant is cheap; KernelSHAP is not).

---

## 4. Types / Architectures / Strategies

### 4.1 The three-axis taxonomy

| Axis | Left pole | Right pole | Example |
|------|-----------|------------|---------|
| Origin | Intrinsic (glass-box) | Post-hoc (explain after training) | Linear model / decision stump vs SHAP-on-XGBoost |
| Scope | Global (whole model) | Local (one prediction) | Permutation importance vs a single SHAP force plot |
| Access | Model-specific | Model-agnostic | TreeSHAP / Grad-CAM vs KernelSHAP / LIME |

**Intrinsic** models are interpretable by construction: linear/logistic regression (coefficients), decision trees of small depth (readable paths), GAMs and Explainable Boosting Machines (EBM, shape functions per feature), rule lists. You trade some accuracy for transparency and often get it back with EBMs on tabular data.

**Post-hoc** methods explain an already-trained black box and are the bulk of this module.

### 4.2 Method catalog

| Method | Scope | Access | Model types | Output | Cost |
|--------|-------|--------|-------------|--------|------|
| Linear coefficients | Global+Local | Specific | Linear/logistic | Weight per feature | Free |
| Impurity (Gini/gain) importance | Global | Specific | Trees | Importance per feature | Free (biased) |
| Permutation importance | Global | Agnostic | Any | Drop in metric per feature | O(features × passes) |
| PDP / ICE | Global / Local | Agnostic | Any | Marginal effect curve | O(grid × N) |
| LIME | Local | Agnostic | Any | Local linear weights | O(samples) per instance |
| KernelSHAP | Local (+global) | Agnostic | Any | Shapley attributions | O(2^n) → sampled |
| TreeSHAP | Local (+global) | Specific | Trees/GBDT | Exact Shapley attributions | O(T·L·D^2) |
| Integrated Gradients | Local | Specific | Differentiable | Attribution per input dim | O(steps) forward+backward |
| Grad-CAM | Local | Specific | CNNs | Class-activation heatmap | 1 forward + 1 backward |
| Counterfactuals (DiCE) | Local | Agnostic/gradient | Any | Minimal input change to flip | Optimization per instance |
| Anchors | Local | Agnostic | Any | IF-THEN rule with precision | Search per instance |

### 4.3 Strategy by audience

- **Regulators / adverse-action** — need *reason codes* per decision: SHAP local values ranked, or DiCE counterfactuals ("increase income by \$8k OR reduce revolving balance by \$3k to flip").
- **Data scientists / debugging** — need *global* structure: SHAP summary/beeswarm, PDP/ICE, permutation importance to catch leakage and spurious features.
- **Domain experts (clinicians, underwriters)** — need *visual, spatial* grounding: Grad-CAM overlays, ICE curves, monotonicity checks.
- **End users** — need *one sentence*: a single counterfactual or the top-1 reason, not a beeswarm plot.

---

## 5. Architecture Diagrams

### 5.1 The interpretability method landscape

```mermaid
quadrantChart
    title Interpretability methods by scope and model access
    x-axis "Model-specific" --> "Model-agnostic"
    y-axis "Local (one prediction)" --> "Global (whole model)"
    quadrant-1 "Agnostic + global"
    quadrant-2 "Specific + global"
    quadrant-3 "Specific + local"
    quadrant-4 "Agnostic + local"
    "TreeSHAP local": [0.15, 0.28]
    "Grad-CAM": [0.10, 0.20]
    "Integrated Gradients": [0.18, 0.24]
    "Impurity importance": [0.22, 0.80]
    "Linear coefficients": [0.20, 0.70]
    "Permutation importance": [0.72, 0.82]
    "PDP": [0.78, 0.74]
    "SHAP summary (global)": [0.40, 0.66]
    "KernelSHAP": [0.70, 0.30]
    "LIME": [0.80, 0.22]
    "Counterfactuals (DiCE)": [0.85, 0.15]
    "ICE": [0.75, 0.35]
```

Caption: gradient methods (Grad-CAM, IG, TreeSHAP) sit bottom-left — model-specific and local. KernelSHAP/LIME/DiCE sit bottom-right — model-agnostic and local. Aggregating any local method upward (mean absolute SHAP) yields a global view.

### 5.2 Additive feature attribution — the unifying frame

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    x(["instance x"]) --> route{"model type?"}
    route -->|"tree/GBDT"| tree["TreeSHAP\nexact, polynomial"]
    route -->|"any black box"| kern["KernelSHAP\nweighted local\nlinear regression"]
    route -->|"differentiable"| ig["Integrated Gradients\npath integral"]
    tree --> phi["per-feature\nShapley values"]
    kern --> phi
    ig --> phi
    base(["baseline\nmean f(x)"]) --> sum(("sum"))
    phi --> sum
    sum --> pred(["f(x) = base + Σ φ_i\n(completeness)"])

    class x,pred io
    class route mathOp
    class tree,ig frozen
    class kern train
    class phi req
    class base base
    class sum mathOp
```

Caption: every additive attribution method produces per-feature contributions φ_i that, added to the baseline E[f(x)], must reconstruct the actual prediction. TreeSHAP computes them exactly for trees; KernelSHAP approximates by sampling; IG integrates gradients along a path.

### 5.3 Grad-CAM pipeline (net-new depth)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    img(["input image"]) --> conv["CNN\n(frozen)"]
    conv --> maps["feature maps\nA_k, last conv"]
    maps --> weighted
    maps --> logit["class score\ny_c"]
    logit -.->|"grad"| grads["gradients\ndy_c / dA_k"]
    grads --> gap["average pool\nalpha_k = mean grad"]
    gap --> weighted["ReLU\nof Σ alpha_k · A_k"]
    weighted --> up["activation map\nupsampled, overlaid\non the image"]

    class img io
    class conv,maps frozen
    class logit mathOp
    class grads,gap mathOp
    class weighted mathOp
    class up req
```

Caption: Grad-CAM weights each last-conv feature map by the average gradient of the target class score flowing into it, sums the maps, and ReLUs to keep only positive evidence. The result is coarse (H×W of the last conv layer, e.g. 7×7 for ResNet) then upsampled.

### 5.4 Integrated Gradients — completeness by path integration

```mermaid
xychart-beta
    title "Integrated Gradients: cumulative attribution along the baseline to input path"
    x-axis "interpolation step alpha (0 = baseline, 1 = input)" 0 --> 1
    y-axis "cumulative attribution (Riemann sum)" 0 --> 1
    line [0.0, 0.08, 0.19, 0.31, 0.44, 0.57, 0.68, 0.78, 0.86, 0.94, 1.0]
```

Caption: IG accumulates the gradient of the output with respect to the input along the straight-line path from baseline to input. By the completeness axiom the final sum (alpha=1) equals f(input) − f(baseline), here normalized to 1.0. Too few steps (coarse Riemann sum) undershoots the true integral — use 50–300 steps.

### 5.5 Choosing a method by model type and audience

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    q(["need to explain a model"]) --> t{"model type?"}
    t -->|"tree / GBDT"| tree["TreeSHAP\n(exact, fast)"]
    t -->|"CNN image"| cnn["Grad-CAM\n+ pixel IG"]
    t -->|"other deep net"| deep["Integrated Gradients\n(captum)"]
    t -->|"true black box\nor tiny budget"| bb{"how many\ninstances?"}
    bb -->|"few, need rules"| anch["Anchors / LIME"]
    bb -->|"need exact credit"| kern["KernelSHAP\n(sample)"]
    subgraph W["Uses the model internals"]
        tree
        cnn
        deep
    end
    W --> a{"audience?"}
    anch --> a
    kern --> a
    a -->|"regulator / user"| cf["+ DiCE counterfactual\n(actionable reason)"]
    a -->|"data scientist"| glob["+ SHAP summary\nPDP / ICE"]

    class q io
    class t,bb,a mathOp
    class tree,cnn,deep frozen
    class anch,kern train
    class cf,glob req
```

Caption: pick the attribution engine by *model type* (exploit internals when you can), then layer an audience-appropriate presentation — counterfactuals for humans who must act, global plots for engineers who must debug.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Shapley values — the foundation

For a prediction on instance x with features N = {1..n}, the Shapley value of feature i is its average marginal contribution across all orderings of the features:

```
phi_i = sum over S subset of N\{i}  of
        [ |S|! (n-|S|-1)! / n! ] * ( f(S union {i}) - f(S) )
```

Here f(S) is the model's expected output using only the features in coalition S (the rest marginalized out). The Shapley value is the *unique* attribution satisfying four axioms:

- **Efficiency (completeness):** the phi_i sum to f(x) − E[f(x)].
- **Symmetry:** two features contributing identically get equal credit.
- **Dummy/null:** a feature that never changes the output gets zero.
- **Additivity/linearity:** attributions for an ensemble equal the sum of per-model attributions (this is what makes TreeSHAP composable over boosted trees).

The catch is the sum over all 2^n coalitions — intractable beyond ~20 features. SHAP provides two escapes: sampling (KernelSHAP) and an exact polynomial algorithm for trees (TreeSHAP).

**Read it like this.** "Line the features up in every possible order, pay each one exactly what it added to the prediction when it walked in the door, then average that payout over all the orders."

The averaging-over-orderings is the whole point. Any single ordering gives one feature an unfair advantage — whoever goes first collects all the credit for a signal two features share. Averaging over every ordering is the only way to split shared credit symmetrically, and that fairness requirement is what makes the answer *unique* rather than one attribution among many.

| Symbol | What it is |
|--------|------------|
| `phi_i` | The payout to feature `i` — how much of the prediction it is credited with |
| `N`, `n` | The full feature set, and how many features there are |
| `S` | A coalition: some subset of the *other* features that are already "known" |
| `f(S)` | Model output when only `S` is known; everything else marginalized out over background data |
| `f(S union {i}) - f(S)` | The marginal contribution — what changed the moment feature `i` joined `S` |
| `|S|! (n-|S|-1)! / n!` | Fraction of all `n!` orderings in which `i` arrives exactly after `S`. The weights sum to 1 |
| `E[f(x)]` | The base value: average prediction with nothing known. `phi_i` are measured relative to it |

**Walk one example.** Three features, so `2^3 = 8` coalitions and `3! = 6` orderings — small enough to enumerate by hand:

```
  Three features: I = income, D = debt_ratio, A = age.  f(S) = model output knowing only S.

    f({})      = 0.20      <- base value, nothing known
    f({I})     = 0.50        f({D})   = 0.30        f({A})   = 0.25
    f({I,D})   = 0.70        f({I,A}) = 0.55        f({D,A}) = 0.35
    f({I,D,A}) = 0.80      <- the actual prediction

  All 6 orderings. Each feature is paid what it added at the moment it walked in:

    order        I          D          A
    I D A      +0.30      +0.20      +0.10
    I A D      +0.30      +0.25      +0.05
    D I A      +0.40      +0.10      +0.10
    D A I      +0.45      +0.10      +0.05
    A I D      +0.30      +0.25      +0.05
    A D I      +0.45      +0.10      +0.05
    ---------------------------------------
    total      +2.20      +1.00      +0.40
    / 6        +0.3667    +0.1667    +0.0667    <- phi_I, phi_D, phi_A

  Efficiency check: 0.3667 + 0.1667 + 0.0667 = 0.60 = f({I,D,A}) - f({}) = 0.80 - 0.20
```

<!-- clip pay-each-feature-as-it-walks-in -->

Notice income is worth `+0.30` when it arrives first but `+0.45` when it arrives last: here the features reinforce each other, so income moves the prediction more once debt is known. When two features carry the same signal the effect is the opposite, and the later one adds less. That spread is exactly what the averaging smooths out. The weighted-coalition form in the formula is the same computation, reorganized so you sum over 4 coalitions instead of 6 orderings:

```
  phi_I via the weighted-coalition form, n = 3:

    S        weight = |S|!(n-|S|-1)!/n!    f(S u {I}) - f(S)      product
    {}       1 x 2 / 6 = 0.3333            0.50 - 0.20 = 0.30     0.1000
    {D}      1 x 1 / 6 = 0.1667            0.70 - 0.30 = 0.40     0.0667
    {A}      1 x 1 / 6 = 0.1667            0.55 - 0.25 = 0.30     0.0500
    {D,A}    2 x 1 / 6 = 0.3333            0.80 - 0.35 = 0.45     0.1500
    ---------------------------------------------------------------------
    weights sum to 1.0                                    phi_I = 0.3667
```

**Why the factorial weight exists.** Without it you would simply average over the `2^n` coalitions, which double-counts: there are many more mid-sized coalitions than empty or full ones, so mid-sized contexts would dominate. The `|S|!(n-|S|-1)!/n!` term re-weights each coalition by how many orderings produce it, restoring one vote per ordering. Drop it and Efficiency breaks — the attributions no longer sum to `f(x) − E[f(x)]`, and the force plot stops reconciling with the prediction.

Scale this to the module's 12-feature dataset and the enumeration goes from 6 orderings to `12! = 479,001,600`, or `2^12 = 4,096` coalitions — which is why TreeSHAP's polynomial algorithm and KernelSHAP's sampling both exist.

### 6.2 KernelSHAP vs TreeSHAP

KernelSHAP reframes Shapley estimation as a *weighted local linear regression*. It samples coalitions z' (binary masks of present features), evaluates the model with absent features replaced by background samples, and fits a linear model whose weights are the Shapley values — using the SHAP kernel weight so the linear regression's solution provably equals the Shapley values.

```python
from __future__ import annotations

import numpy as np
import pandas as pd
import shap
import xgboost as xgb
from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split

X, y = make_classification(n_samples=20_000, n_features=12, n_informative=6, random_state=0)
cols = [f"f{i}" for i in range(X.shape[1])]
Xdf = pd.DataFrame(X, columns=cols)
X_tr, X_te, y_tr, y_te = train_test_split(Xdf, y, test_size=0.2, random_state=0)

gbm = xgb.XGBClassifier(n_estimators=300, max_depth=5, learning_rate=0.05,
                        tree_method="hist", random_state=0)
gbm.fit(X_tr, y_tr)

# TreeSHAP: exact Shapley values in O(T * L * D^2), NOT O(2^n).
tree_expl = shap.TreeExplainer(gbm)
sv = tree_expl.shap_values(X_te)            # shape (n_samples, n_features)

# Completeness check: base value + sum(shap) == model margin (log-odds)
margin = gbm.predict(X_te, output_margin=True)
recon = tree_expl.expected_value + sv.sum(axis=1)
# Use a RELATIVE tolerance, as shap's own check_additivity does: XGBoost margins are
# float32 and can be large, so a fixed atol=1e-3 is too tight for some models.
assert np.allclose(recon, margin, rtol=1e-3, atol=1e-3), "TreeSHAP must satisfy completeness"

# Global importance = mean(|SHAP|) per feature (a proper global view built from local)
global_imp = pd.Series(np.abs(sv).mean(axis=0), index=cols).sort_values(ascending=False)
print(global_imp.head(5))

# KernelSHAP on a black box (LogisticRegression here, but works on ANY predict fn).
lr = LogisticRegression(max_iter=1000).fit(X_tr, y_tr)
background = shap.sample(X_tr, 100, random_state=0)          # background = "absent" distribution
kern_expl = shap.KernelExplainer(lr.predict_proba, background)
sv_kernel = kern_expl.shap_values(X_te.iloc[:20], nsamples=200)   # SAMPLED, not exact
```

TreeSHAP is exact and runs in `O(T · L · D^2)` — `T` trees, `L` the maximum leaves in any tree, `D` the maximum depth — milliseconds for a whole batch. That bound, and the fact that it is an *exponential* improvement over the `O(T·L·M·2^M)` cost of previous exact tree-Shapley methods (`M` = number of features), are stated in Lundberg et al., "From local explanations to global understanding with explainable AI for trees," *Nature Machine Intelligence* 2(1):56–67 (2020). KernelSHAP is model-agnostic but pays for it: the exact version is `O(2^n)`; the sampled version with `nsamples=m` costs `m` model evaluations *per explained instance*, and its standard error shrinks only as `1/sqrt(m)` (variance as `1/m`). Rule of thumb: never KernelSHAP a tree model — you would throw away a polynomial-time exact answer for a slow noisy one.

### 6.3 LIME — local surrogate and its instability

LIME fits an interpretable surrogate (sparse linear model) on perturbations of a single instance, weighted by proximity to the original:

```python
import numpy as np
from lime.lime_tabular import LimeTabularExplainer

def make_explainer(seed: int) -> LimeTabularExplainer:
    return LimeTabularExplainer(
        training_data=X_tr.values,
        feature_names=cols,
        class_names=["neg", "pos"],
        discretize_continuous=True,
        random_state=seed,
    )

def explain_once(seed: int) -> dict[str, float]:
    # The seed must actually be threaded into the explainer. Reusing one explainer
    # advances a single RandomState, which is re-sampling, not seed sensitivity.
    exp = make_explainer(seed).explain_instance(
        X_te.values[0], gbm.predict_proba, num_features=6, num_samples=5000,
    )
    return dict(exp.as_list())

# BROKEN reasoning: "LIME gave income the top weight, so income is the top driver."
# Re-run LIME with a different perturbation seed and the ranking can flip.
runs = [explain_once(s) for s in range(5)]
# The top feature is often NOT stable across runs -> do not trust a single LIME run.

# FIX: aggregate multiple LIME runs (or raise num_samples) and report the mean +/- std,
# or prefer KernelSHAP which has a theoretical convergence guarantee.
import collections
agg: dict[str, list[float]] = collections.defaultdict(list)
for r in runs:
    for feat, w in r.items():
        agg[feat].append(w)
stable = {f: (float(np.mean(v)), float(np.std(v))) for f, v in agg.items()}
```

**What the formula is telling you.** The "weighted by proximity" step is a Gaussian falloff, `pi_x(z) = exp(-D(x, z)^2 / sigma^2)`: "a perturbed point counts fully if it sits on top of the instance you are explaining, and its vote decays fast — squared-distance fast — as it drifts away."

That single line is where "local" in *Local* Interpretable Model-agnostic Explanations comes from. The surrogate is a plain linear model; nothing about it is local except these sample weights.

| Symbol | What it is |
|--------|------------|
| `x` | The one instance being explained |
| `z` | A perturbed sample drawn near `x` — the surrogate's training data |
| `D(x, z)` | Distance between them (Euclidean on scaled tabular features; cosine for text) |
| `sigma` | Kernel width, the bandwidth. Small = a tight neighborhood; large = nearly global |
| `pi_x(z)` | The weight this sample carries in the surrogate's weighted least-squares fit, in `(0, 1]` |

**Walk one example.** Weights at five distances, with `sigma = 0.75` versus the `lime` package's own default `kernel_width = sqrt(n_features) * 0.75 = sqrt(12) * 0.75 = 2.598` for this module's 12-feature data (set in `lime_tabular.py`). The table evaluates the *paper's* kernel `exp(-D^2/sigma^2)`; note that the shipped `lime` code computes `sqrt(exp(-D^2/w^2))`, so its actual weights are the square roots of these — a gentler falloff, same qualitative conclusion:

```
                    sigma = 0.75            sigma = 2.598
    D(x,z)   D^2    (sigma^2 = 0.5625)      (sigma^2 = 6.75)
    ------   -----  --------------------    --------------------
     0.10     0.01        0.9824                  0.9985
     0.50     0.25        0.6412                  0.9636
     1.00     1.00        0.1690                  0.8623
     2.00     4.00        0.0008                  0.5529
     4.00    16.00        0.0000                  0.0934

    Narrow kernel: the point at D = 2.00 contributes 0.0008 -- effectively deleted.
    Wide kernel:   the same point contributes 0.5529 -- over half a vote.
```

A sample 2.0 away is worth about **678x more** under the wide kernel than the narrow one (`0.55289 / 0.000816` at full precision; under `lime`'s square-rooted kernel the same ratio is `sqrt(678) ≈ 26x`). Nothing about the model changed; only `sigma` did — yet the surrogate is now fit to a completely different cloud of points and can easily rank a different feature first. This is the concrete mechanism behind LIME's reputation for instability, and it is why a single LIME run is a hypothesis rather than a fact.

<!-- clip wider-circle-draws-another-line -->

**Why the squaring matters.** Squaring the distance before the exponential makes the falloff *superlinear*: doubling the distance quadruples the exponent, so the weight falls by a power of four rather than a factor of two. At `sigma = 0.75`, moving from `D = 0.5` to `D = 1.0` drops the weight from `0.6412` to `0.1690` — a 3.79x cut for a 2x move. Without the square (a plain `exp(-D/sigma)`) the tail is much heavier and distant, off-manifold points keep meaningful influence, which is exactly the failure mode LIME is trying to avoid.

LIME's instability comes from three choices with no principled default: the *kernel width* (proximity bandwidth), the *number of perturbations*, and the *random seed*. Small changes flip the sign or ranking of features. It also perturbs features independently, so for correlated data it queries the model off-manifold. Treat a single LIME run as a hypothesis, not a fact.

### 6.4 Permutation importance vs impurity importance

```python
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance

rf = RandomForestClassifier(n_estimators=300, random_state=0, n_jobs=-1).fit(X_tr, y_tr)

# Impurity (Gini) importance: FREE but BIASED toward high-cardinality / continuous features.
gini_imp = pd.Series(rf.feature_importances_, index=cols)

# Permutation importance: shuffle one column, measure the drop in a held-out metric.
perm = permutation_importance(rf, X_te, y_te, scoring="roc_auc",
                              n_repeats=10, random_state=0, n_jobs=-1)
perm_imp = pd.Series(perm.importances_mean, index=cols)
```

Impurity importance counts how often and how much each feature reduced node impurity during training — it is free (already computed) but systematically inflates high-cardinality and continuous features, which get more split opportunities, and it is a *training-set* quantity that can reward overfitting. Permutation importance measures the metric drop on held-out data when a feature is shuffled — model-agnostic and honest about generalization — but has a well-known trap:

**In plain terms.** Permutation importance is one subtraction, `imp_j = metric(model, X) - mean over R repeats of metric(model, X with column j shuffled)`: "break one column on purpose, see how much worse the model gets, and call that number the column's importance."

Shuffling rather than deleting the column is the design choice that makes this work on any fitted model. Dropping a column would require retraining; shuffling keeps the column's marginal distribution intact while destroying its relationship to the label, so the same fitted model can be scored twice.

| Symbol | What it is |
|--------|------------|
| `metric(model, X)` | The baseline held-out score — `roc_auc` in the code above |
| `X with column j shuffled` | Same data, but feature `j`'s values randomly reordered across rows |
| `R` | `n_repeats` (10 above). Each repeat is a different shuffle, so the estimate is an average |
| `imp_j` | The drop. Large = the model leaned on `j`; near zero = it did not, *or* a correlated twin covered |
| Held-out `X` | Must be held-out. On training data this measures memorization, not generalization |

**Walk one example.** Baseline held-out AUC is `0.910`; each row is the mean shuffled AUC over `R = 10` repeats:

```
    feature        baseline    shuffled     imp_j = drop
    -----------    --------    ---------    ------------
    debt_ratio      0.910       0.842          +0.068     model relies on it heavily
    income          0.910       0.869          +0.041     real but smaller contribution
    age             0.910       0.907          +0.003     barely used
    zip_hash        0.910       0.911          -0.001     NEGATIVE -- see below

    Ranking: debt_ratio > income > age > zip_hash
```

A **negative** importance is not a bug and not noise to be clipped at zero: it means the model scored *better* with the feature destroyed, i.e. it was fitting noise in that column. `zip_hash` at `-0.001` is within shuffle noise, but a clearly negative value (say `-0.02`) is a live signal that the feature is hurting generalization and is a candidate for removal.

**Why `n_repeats` exists.** A single shuffle is one random draw; with a weak feature the drop can land on either side of zero purely by luck. Averaging `R = 10` shuffles shrinks the *variance* of the estimate by `10x` and its standard error by `sqrt(10) = 3.16x`, which is what separates `age`'s real `+0.003` from `zip_hash`'s noise-level `-0.001`. Set `n_repeats=1` and you cannot tell those two apart at all — always report the spread (`perm.importances_std`) alongside the mean.

**The correlated-feature trap.** If features A and B are highly correlated, shuffling A alone hurts the model less because B still carries the signal, so *both* look less important than they are and a weaker feature can rank above them. With many near copies, every drop can fall to almost zero, which hides a driver the model actually relies on.

<!-- clip twin-column-covers-the-shuffled-one -->

Fix: cluster correlated features (e.g. hierarchical clustering on Spearman correlation) and permute whole clusters, or use conditional/grouped permutation. Never conclude "the model doesn't use X" from a low permutation importance without checking X's correlations.

### 6.5 PDP and ICE

```python
from sklearn.inspection import PartialDependenceDisplay

# PDP: average model output as one feature varies (marginalizing the rest).
# ICE: one line per instance (before averaging) -> reveals heterogeneity a PDP hides.
disp = PartialDependenceDisplay.from_estimator(
    gbm, X_te, features=["f0", "f3"], kind="both",   # "both" = PDP curve + ICE lines
    subsample=200, random_state=0,
)
```

A PDP shows the marginal effect of a feature by fixing it to a grid of values, predicting for all rows, and averaging. **Caveat:** it marginalizes over the *marginal* distribution of the other features, so when features are correlated it evaluates the model on impossible combinations (e.g. `age=20, years_employed=40`) — the classic extrapolation/correlation caveat. It also hides interactions: opposing per-instance effects can average to a flat PDP. ICE curves fix this by drawing one line per instance; a fanned-out ICE bundle where a flat PDP sits means a strong interaction the PDP erased.

### 6.6 Integrated Gradients (captum)

Integrated Gradients attributes a differentiable model's output to its inputs by integrating gradients along the straight-line path from a baseline x' to the input x:

```
IG_i(x) = (x_i - x'_i) * integral_{alpha=0}^{1} [ d f(x' + alpha*(x - x')) / d x_i ] d alpha
```

```python
import torch
import torch.nn as nn
from captum.attr import IntegratedGradients

class Net(nn.Module):
    def __init__(self, d: int) -> None:
        super().__init__()
        self.net = nn.Sequential(nn.Linear(d, 64), nn.ReLU(),
                                 nn.Linear(64, 32), nn.ReLU(), nn.Linear(32, 2))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)

model = Net(X_tr.shape[1]).eval()
xb = torch.tensor(X_te.values[:16], dtype=torch.float32)
baseline = torch.zeros_like(xb)                 # baseline choice MATTERS (see below)

ig = IntegratedGradients(model)
attr, delta = ig.attribute(xb, baselines=baseline, target=1,
                           n_steps=100, return_convergence_delta=True)
# completeness: sum(attr) ~= f(x)[target] - f(baseline)[target]; |delta| should be tiny (<1e-2)
assert delta.abs().max() < 1e-2, "increase n_steps if the convergence delta is large"
```

**Baseline choice is the crux.** IG explains the input *relative to* the baseline, so a black-image (all-zeros) baseline means "attribution relative to nothing," which counterintuitively assigns *zero* attribution to any pixel that is itself zero. For images, common baselines are black, a blurred version of the input, or a mean image; the honest practice is to average IG over several baselines (Expected Gradients / DeepSHAP). The **completeness axiom** gives a built-in test: attributions must sum to `f(x) − f(baseline)`; captum returns the `convergence_delta` — if it is not near zero, raise `n_steps`.

### 6.7 Grad-CAM from scratch (net-new depth)

Grad-CAM produces a class-discriminative heatmap by weighting the last convolutional layer's feature maps by the gradient of the target class score, then ReLU-ing:

```python
import torch
import torch.nn.functional as F
from torchvision.models import resnet50, ResNet50_Weights

model = resnet50(weights=ResNet50_Weights.DEFAULT).eval()

# Hook the LAST conv block (layer4) to grab activations and gradients.
_acts: dict[str, torch.Tensor] = {}
_grads: dict[str, torch.Tensor] = {}

def fwd_hook(_m, _i, out: torch.Tensor) -> None:
    _acts["A"] = out.detach()                       # A_k: (1, C, H, W), e.g. (1, 2048, 7, 7)

def bwd_hook(_m, _gi, gout: tuple[torch.Tensor, ...]) -> None:
    _grads["A"] = gout[0].detach()                  # dy_c / dA_k

target_layer = model.layer4[-1]
target_layer.register_forward_hook(fwd_hook)
target_layer.register_full_backward_hook(bwd_hook)

def grad_cam(x: torch.Tensor, class_idx: int | None = None) -> torch.Tensor:
    logits = model(x)                               # 1 forward pass
    if class_idx is None:
        class_idx = int(logits.argmax(dim=1))
    model.zero_grad()
    logits[0, class_idx].backward()                 # 1 backward pass to the target class

    A = _acts["A"][0]                               # (C, H, W)
    grad = _grads["A"][0]                           # (C, H, W)
    alpha = grad.mean(dim=(1, 2))                   # GAP over spatial dims -> (C,) weights
    cam = F.relu((alpha[:, None, None] * A).sum(dim=0))   # weighted sum + ReLU -> (H, W)
    cam = cam / (cam.max() + 1e-8)                  # normalize to [0, 1]
    cam = F.interpolate(cam[None, None], size=x.shape[-2:],
                        mode="bilinear", align_corners=False)[0, 0]
    return cam                                       # upsampled heatmap to overlay
```

Why the *last* conv layer? It has the richest high-level semantics while still retaining spatial layout (deeper = more semantic, but fully-connected layers lose the spatial grid). Grad-CAM's resolution is therefore coarse — 7×7 for ResNet-50 — which is why it is upsampled and often combined with a fine-grained pixel method (Guided Grad-CAM, or Integrated Gradients) for sharp edges. The ReLU is essential: it keeps features with a *positive* influence on the target class and discards evidence for other classes.

### 6.8 Counterfactuals (DiCE) and Anchors

```python
import dice_ml
from dice_ml import Dice

d = dice_ml.Data(dataframe=pd.concat([X_tr, pd.Series(y_tr, name="label",
                 index=X_tr.index)], axis=1),
                 continuous_features=cols, outcome_name="label")
m = dice_ml.Model(model=gbm, backend="sklearn")
exp = Dice(d, m, method="random")
cf = exp.generate_counterfactuals(X_te.iloc[[0]], total_CFs=3, desired_class="opposite")
# Each CF is a minimally-changed input that flips the prediction:
# "if f3 were 1.8 (was 0.4) the decision flips" -> directly usable as an adverse-action reason.
```

A counterfactual answers "what is the smallest change that flips the decision?" — the most human-actionable explanation and a natural fit for adverse-action notices ("increase income by \$8k *or* pay down \$3k of revolving debt"). DiCE searches for diverse, feasible, minimal counterfactuals. **Anchors** (from the LIME authors) instead find a high-precision IF-THEN rule that "anchors" the prediction: e.g. "IF debt_ratio > 0.45 AND delinquencies >= 2 THEN deny (precision 0.97)" — a rule that holds for the instance and its neighborhood, more robust than LIME's linear fit.

---

## 7. Real-World Examples

### Google — Grad-CAM, Integrated Gradients, and the What-If Tool

Integrated Gradients originated at Google (Sundararajan, Taly, Yan, 2017) precisely to fix the axiom violations of raw gradients and DeconvNet-style saliency. Google then used Integrated Gradients — not Grad-CAM — as the explanation layer over its diabetic-retinopathy model: Sayres et al., *Ophthalmology* 126(4):552–564 (2019) had ten ophthalmologists grade 1,796 fundus images unassisted, with grades only, and with grades plus an IG heatmap, to test whether the model attended to actual lesions. Google's PAIR team also shipped the What-If Tool in TensorBoard for interactive partial-dependence and counterfactual exploration.

### Microsoft — InterpretML, EBM, and DiCE

Microsoft Research maintains InterpretML, whose Explainable Boosting Machine (EBM) is a glass-box GAM that reaches GBDT-competitive accuracy while remaining directly readable (one shape function per feature). DiCE (Diverse Counterfactual Explanations) is also a Microsoft project (Mothilal, Sharma & Tan, FAT* 2020), generating actionable "what would change the decision" explanations; lending and HR are the motivating examples in its own documentation, not a verified customer roster.

### LinkedIn — narrative explanations from SHAP, and a separate fairness toolkit

LinkedIn built **CrystalCandle** (Yang, Negoescu, Ahammad, arXiv 2105.12941), a user-facing model explainer that converts attributions into natural-language narratives. Its Model Interpreter plugs into SHAP, LIME and K-LIME; it runs on Spark and was deployed on the "Project Account Prioritizer" upsell/churn propensity models so *sales representatives* — not ML engineers — could act on the reasoning. Fairness measurement at LinkedIn is a separate stack: the LinkedIn Fairness Toolkit (**LiFT**, open-sourced August 2020, arXiv 2008.07433), a Scala/Spark library for demographic parity, equalized odds and permutation-based significance testing at dataset scale.

### Wells Fargo and FICO — reason codes for lending

US lenders must issue ECOA/Regulation B adverse-action notices. Wells Fargo's Corporate Model Risk group published a Shapley-decomposition methodology for exactly this problem (Nair et al., "Explaining Adverse Actions in Credit Decisions Using Shapley Decomposition," arXiv 2204.12365), arguing for Baseline Shapley because it is computationally tractable from plain function evaluations. FICO's 2018 Explainable ML Challenge released the HELOC dataset (10,459 applicants, 23 features) and required *both* local and global explanations plus monotonicity constraints on several variables — pushing the field toward monotone and intrinsically interpretable credit models (the winning entry was a rule-based interpretable model from IBM Research), with Shapley reason codes the common post-hoc alternative.

### Fiddler AI and Arize — explainability as a monitoring product

The mechanism comes from research, not marketing. Lundberg et al. (2020, *Nature Machine Intelligence*) introduced the **SHAP monitoring plot** — track each feature's attribution distribution over time instead of only the loss — and demonstrated it on a retrospective hospital deployment: a labelling error in one operating-room feature is invisible in the model's overall loss but shows up plainly in that feature's SHAP monitoring plot, and a separate spike traced back to a previously undiscovered temporary EMR configuration problem. That is the concrete case for attribution monitoring catching a data fault before aggregate accuracy moves. Fiddler AI and Arize sell production platforms that implement this idea — logging SHAP attributions per prediction and tracking their distribution over time (see [`../monitoring_and_drift_detection/monitoring_and_drift_detection.md`](../monitoring_and_drift_detection/monitoring_and_drift_detection.md)) — but neither vendor publishes a benchmark for how much earlier it fires, so treat "earlier than accuracy" as the demonstrated mechanism, not a quantified SLA.

---

## 8. Tradeoffs

### 8.1 Method comparison

| Method | Faithfulness | Speed | Correlated-feature safe | Best model | Audience |
|--------|--------------|-------|-------------------------|-----------|----------|
| TreeSHAP | Exact (axioms) | Fast (ms/batch) | Pick your poison — see note | Trees/GBDT | All |
| KernelSHAP | Approximate | Slow (m evals/inst) | No (independent perturb) | Any | Data scientist |
| LIME | Local, unstable | Medium | No | Any | Debug hypothesis |
| Integrated Gradients | Completeness | Medium (steps) | Baseline-dependent | Diff. nets | ML engineer |
| Grad-CAM | Class-discriminative | Very fast (1 fwd+bwd) | N/A (images) | CNN | Domain expert |
| Permutation importance | Global, honest | Medium | No (correlated trap) | Any | Data scientist |
| PDP | Marginal effect | Medium | No (extrapolation) | Any | Data scientist |
| ICE | Reveals interaction | Medium | Partially | Any | Data scientist |
| Counterfactual (DiCE) | Actionable | Slow (search) | Feasibility constraint | Any | End user / regulator |

**The TreeSHAP cell has no single answer, and an interviewer who knows the literature will
press on it.** Chen, Janizek, Lundberg and Lee frame the choice as *true to the model* vs
*true to the data* ("True to the Model or True to the Data?", arXiv 2006.16234). TreeSHAP's
`interventional` (Independent Tree SHAP) mode breaks feature dependencies, so a feature the
model never reads gets exactly zero credit — correct for a **model audit**, but it evaluates
the model off the data manifold on inputs that could not occur. The `tree_path_dependent`
mode respects the observed dependence structure, so it explains the **data-generating
process**, but it spreads credit onto correlated proxies the model never used, which is
precisely what you must not do in an adverse-action notice. Neither is "correlated-feature
safe". Choose by the question: auditing what the model does → interventional; understanding
what drives the outcome → path-dependent. Say which one you used, because the attributions
differ and the difference is not a bug.

### 8.2 SHAP vs LIME

| Dimension | SHAP | LIME |
|-----------|------|------|
| Theoretical guarantee | Shapley axioms (unique fair attribution) | None; local linear fit |
| Consistency across runs | Deterministic (TreeSHAP), converges (KernelSHAP) | Unstable; seed/kernel-width dependent |
| Global view | Yes (mean\|SHAP\|, dependence plots) | No; local only |
| Speed on trees | Exact polynomial (TreeSHAP) | Sampling per instance |
| Interpretability of output | Additive, sums to prediction | Sparse linear weights |
| When LIME still wins | — | Very fast, text/image super-pixels, quick sanity check |

### 8.3 Accuracy vs interpretability is not always a tradeoff

The folk wisdom "more accurate = less interpretable" is often false on tabular data: EBMs and monotone GBDTs frequently match black-box GBDT accuracy while remaining auditable. The real tradeoff is *engineering effort* — glass-box models and constrained training cost more to build than an unconstrained XGBoost plus post-hoc SHAP.

---

## 9. When to Use / When NOT to Use

### Use interpretability methods when

- The decision is **regulated** (credit, hiring, insurance, healthcare) and needs per-decision reason codes or an audit trail.
- You are **debugging** a model that scores well but you suspect leakage, shortcut learning, or spurious correlation.
- A **domain expert** must sign off (clinician, underwriter) and needs to see the model's evidence.
- You are **monitoring** production and want SHAP-distribution drift as an early-warning signal.

### Prefer an intrinsic model over post-hoc when

- The application demands *guaranteed* faithfulness (post-hoc explanations of a black box can be gamed or unfaithful).
- Regulators require the *actual* decision logic, not an approximation — use EBM, monotone GBDT, or a scorecard.

### When NOT to (over)use these methods

- **Do not treat SHAP/LIME as causal** — they explain the model, not the world; for causal questions use [`../causal_inference_and_ml/`](../causal_inference_and_ml/causal_inference_and_ml.md).
- **Do not KernelSHAP a tree** — use TreeSHAP; KernelSHAP throws away the exact polynomial solution.
- **Do not report a single LIME run** as ground truth — it is unstable; aggregate or switch to SHAP.
- **Do not trust permutation importance on correlated features** without grouping — the correlated-feature trap hides real drivers.
- **Do not read a flat PDP as "no effect"** — check ICE for canceling interactions.
- **Do not explain a fundamentally untrustworthy model** to make it deployable — an explanation of a leaky model just documents the leak nicely.

---

## 10. Common Pitfalls

### Pitfall 1: Using impurity importance to make deployment decisions

```python
# BROKEN: Gini importance ranks a high-cardinality ID-like column at the top.
# It is a TRAINING-set quantity biased toward features with many split points.
top = pd.Series(rf.feature_importances_, index=cols).sort_values(ascending=False)

# FIX: use permutation importance on held-out data (honest about generalization),
# and cross-check with mean(|TreeSHAP|).
perm = permutation_importance(rf, X_te, y_te, scoring="roc_auc",
                              n_repeats=10, random_state=0, n_jobs=-1)
honest = pd.Series(perm.importances_mean, index=cols).sort_values(ascending=False)
```

Impurity importance inflated a random-hash user-ID column to rank #1 in more than one production postmortem; the model had memorized IDs (leakage), and only permutation importance on a held-out set exposed that the "important" feature added nothing to generalization.

### Pitfall 2: The correlated-feature trap in permutation importance

Two collinear features (`total_debt` and `revolving_debt`) each show a low permutation importance because the other covers for it when shuffled, which leads a team to "safely" drop both and watch AUC collapse. Fix: hierarchical-cluster features on Spearman correlation and permute clusters together, or drop one representative per cluster and re-measure.

### Pitfall 3: A misleading Integrated Gradients baseline

An all-zeros (black) baseline for an image model assigns zero attribution to every black pixel — so a model that detects a dark tumor on a dark background gets *no* attribution on the tumor. Fix: use a blurred-input or mean baseline, or average IG over multiple baselines (Expected Gradients), and always check `convergence_delta`.

### Pitfall 4: Reading SHAP as causation in a stakeholder meeting

A large positive SHAP value for `num_credit_inquiries` does *not* mean inquiries *cause* default — it means the model uses them as a proxy for financial stress. Stating "reducing inquiries will lower your default risk" is a causal claim SHAP cannot support and can be actively wrong; frame SHAP as "what the model weighed," never "what will change the outcome."

### Pitfall 5: KernelSHAP background set too small or wrong

```python
# BROKEN: single-row background -> "absent" features imputed to one arbitrary point.
bg = X_tr.iloc[[0]]
expl = shap.KernelExplainer(lr.predict_proba, bg)   # attributions are noisy/biased

# FIX: a representative background (k-means summary or ~100 samples).
bg = shap.kmeans(X_tr, 50)                            # 50 weighted centroids
expl = shap.KernelExplainer(lr.predict_proba, bg)
```

KernelSHAP marginalizes absent features over the background distribution; a tiny or unrepresentative background biases every attribution. Use `shap.kmeans` or ~100 sampled rows. Since shap 0.53.0, `KernelExplainer` aligns DataFrame columns to the background by name and raises on duplicated column names, so a frame built with `pd.concat(axis=1)` that repeats a column name fails where it used to run.

### Pitfall 6: Explaining probabilities when the model reasons in log-odds

TreeSHAP defaults to `model_output="raw"`, which for XGBoost / LightGBM / CatBoost classifiers is the *margin* (log-odds); log-odds SHAP values are additive while probability-space values are not. Note that "raw" is model-specific: an sklearn `RandomForestClassifier` raw output is already class probabilities, so its SHAP values come back shaped `(n, n_features, 2)` with a length-2 `expected_value`. Mixing the two ("these SHAP values should sum to the 0.73 probability") produces contradictions. Decide up front whether you explain log-odds (additive, correct) or probabilities (use `model_output="probability"` and accept the interventional-perturbation cost) and label it in the report.

---

## 11. Technologies & Tools

| Tool | Version | Notes |
|------|---------|-------|
| shap | 0.54.1 (2026-10-16) | TreeSHAP (XGB/LGB/CatBoost/sklearn), KernelSHAP, DeepSHAP, plots (beeswarm, force, waterfall, dependence). Since 0.45 multi-output `shap_values` returns an ndarray, not a list. Since 0.53.0 KernelSHAP matches DataFrame columns to the background by name, and duplicated column names raise; numba and llvmlite are no longer required dependencies, which enables free-threaded Python. In 0.54.1, GPU support (`shap.GPUTreeExplainer`) lives in the separate `shap-cuda` package |
| lime | 0.2.0.1 | Tabular, text, image (super-pixels); unstable — aggregate runs. **No release since June 2020** — effectively unmaintained |
| captum | 0.9 (Apr 2026) | PyTorch: Integrated Gradients, DeepLIFT, GradientSHAP, Occlusion, LayerGradCam |
| pytorch-grad-cam (`grad-cam`) | 1.5.7 (2026-08-21) | Grad-CAM, Grad-CAM++, Score-CAM, Ablation-CAM for CNNs and ViTs |
| dice-ml | 0.12 | Diverse counterfactual explanations (random, genetic, gradient methods) |
| interpret (InterpretML) | 0.7.x | EBM glass-box GAM; unified explain API; dashboard |
| sklearn.inspection | 1.9 | permutation_importance, PartialDependenceDisplay (PDP + ICE) |
| alibi | 0.9.6 | Anchors, counterfactuals, ALE, integrated gradients (TF/Keras only). Last release April 2024 — check maintenance before adopting |
| shapash / explainerdashboard | latest | Turnkey explanation dashboards over SHAP for stakeholders |
| Fiddler / Arize | SaaS | Production explanation logging + SHAP-drift monitoring |

---

## 12. Interview Questions with Answers

**Q: Why prefer SHAP over a tree model's built-in feature_importances_?**
**Short:** TreeSHAP gives consistent additive attributions summing to the prediction, while impurity-based feature_importances_ is biased toward high-cardinality features.
SHAP gives consistent, additive attributions that sum to the prediction, while impurity-based feature_importances_ is biased toward high-cardinality features and is a training-set quantity that can reward overfitting. Built-in importance counts impurity reduction at split time, so continuous and many-valued features get more chances to look important; TreeSHAP instead computes exact Shapley values with the consistency guarantee that a feature the model relies on more never gets a smaller attribution. In practice, cross-check global mean-absolute-SHAP against permutation importance on held-out data before trusting any ranking.

**Q: Why is LIME unstable, and what do you do about it?**
**Short:** LIME's explanation depends on random perturbation sampling and kernel width with no principled default, so rerunning it can flip the top feature.
LIME is unstable because its explanation depends on the random perturbation sample, the kernel width, and the number of samples — none of which have a principled default. Rerun LIME with different seeds and the top feature can flip, since it fits a fresh local linear model each time on independently perturbed (often off-manifold) points. Mitigate by aggregating many runs and reporting mean ± std, raising num_samples, or switching to KernelSHAP, which has a convergence guarantee toward the Shapley values.

**Q: What is the correlated-feature trap in permutation importance?**
**Short:** Shuffling one of two correlated features hurts the model less, because its partner still carries the signal, so both look less important than they are.
When two features are correlated, shuffling one alone hurts the model less because the other still carries the signal, so both look less important than they are, and many near copies can all score almost zero. Permutation importance measures the metric drop when a single column is shuffled, and collinear partners substitute for each other under that shuffle. Fix by clustering features on Spearman correlation and permuting whole clusters, or use conditional permutation. Never conclude a feature is unused from low permutation importance without checking its correlations.

**Q: When would you use TreeSHAP versus KernelSHAP?**
**Short:** TreeSHAP is exact and polynomial-time for tree models, while KernelSHAP is a slower sampling approximation reserved for non-tree black boxes.
Use TreeSHAP for any tree-based model because it is exact and polynomial-time, and KernelSHAP only for non-tree black boxes where you have no internals to exploit. TreeSHAP runs in O(T·L·D^2) (Lundberg et al., Nature Machine Intelligence 2020) — milliseconds for a batch — while KernelSHAP costs many model evaluations per instance and only approximates the Shapley values, with standard error falling as 1/sqrt(m). Running KernelSHAP on an XGBoost model is a classic mistake: it is slower, noisier, and strictly worse than the exact TreeSHAP answer.

**Q: Does a large SHAP value mean the feature causes the outcome?**
**Short:** No, a large SHAP value means the model relies on that feature, which can be a proxy correlation the model exploited rather than a causal effect.
No — a large SHAP value means the model relies on that feature, not that the feature causes the target. SHAP explains the model's function, so if the model learned a proxy (ZIP code standing in for income), SHAP faithfully reports the model's reliance on the proxy, which is a correlation the model exploited, not a causal effect. For causal questions use causal inference methods; presenting SHAP as "change X to change the outcome" is a common and dangerous overreach.

**Q: What are the axioms that make Shapley values the unique attribution?**
**Short:** Efficiency, symmetry, dummy, and additivity together uniquely pin down the Shapley value as the one fair attribution function.
Shapley values are the unique attribution satisfying efficiency, symmetry, dummy, and additivity. Efficiency (completeness) means the per-feature values sum to prediction minus baseline; symmetry gives equal credit to features with identical marginal contributions; dummy assigns zero to a feature that never changes the output; additivity makes attributions of an ensemble equal the sum over its members. These four together pin down one and only one attribution function, which is why SHAP is called the "fair" allocation.

**Q: Why does the Integrated Gradients baseline matter, and how do you pick one?**
**Short:** IG measures attribution relative to a chosen baseline, so an all-zeros image baseline can hide dark but important pixels; a blurred or averaged baseline is safer.
The baseline defines the reference the attribution is measured against, so IG explains the input relative to it and a poor baseline distorts every attribution. An all-zeros image baseline assigns zero attribution to any pixel that is itself zero, which can hide dark but important regions; better choices are a blurred input, a mean image, or averaging over several baselines (Expected Gradients). Always verify the completeness axiom via captum's convergence_delta and increase n_steps if it is not near zero.

**Q: What is the completeness axiom and how do you check it holds?**
**Short:** Completeness means attributions sum exactly to f(input) minus f(baseline); check it via IG's convergence_delta and raise n_steps if it isn't near zero.
Completeness means the attributions sum exactly to f(input) minus f(baseline), so nothing about the prediction is left unexplained. Integrated Gradients and SHAP both guarantee it in theory, but IG approximates the path integral with a finite quadrature — a Riemann sum in the paper, Gauss-Legendre by default in captum — so too few steps under-integrate. Captum returns a convergence_delta; if its magnitude is not tiny (say > 1e-2), raise n_steps from its default of 50 toward 200–300 until the sum reconciles.

**Q: How does Grad-CAM work, and why the last convolutional layer?**
**Short:** Grad-CAM weights the last conv layer's feature maps by class-gradient averages and applies ReLU, since that layer keeps both spatial layout and high-level semantics.
Grad-CAM weights each last-conv feature map by the average gradient of the target class score, sums them, and applies ReLU to produce a class-discriminative heatmap. The last conv layer is chosen because it holds the richest high-level semantics while still preserving a spatial grid — deeper fully-connected layers lose spatial layout, and earlier conv layers carry only low-level edges. The result is coarse (7×7 for ResNet-50), so it is upsampled and often paired with a pixel-level method for sharp boundaries.

**Q: How is Grad-CAM different from a raw-gradient saliency map?**
**Short:** Grad-CAM is class-discriminative because it operates on weighted conv feature maps, while raw pixel-gradient saliency maps are noisy and often just highlight edges.
Grad-CAM is class-discriminative and localizes the object, whereas a raw-gradient saliency map is noisy and often highlights edges regardless of the class. Grad-CAM operates on last-layer feature maps weighted by gradients, so it answers "where is the evidence for *this class*," while pixel-space gradients suffer from saturation and gradient shattering. Guided Grad-CAM combines Grad-CAM's localization with guided-backprop's sharpness to get both class specificity and pixel detail.

**Q: Explain the difference between global and local explanations with an example.**
**Short:** Local explanations justify one prediction, like a single applicant's denial reasons, while global explanations summarize the model's overall behavior across all cases.
Local explanations justify a single prediction, while global explanations describe the model's overall behavior. As examples, a local reason is "this loan was denied because debt ratio and delinquencies dominated," while a global summary is "across all applicants, payment history is the top driver." A single SHAP force plot is local; the mean absolute SHAP across the dataset (beeswarm summary) is global. You cannot justify one applicant's adverse-action notice with a global ranking — regulators require the local, instance-specific reasons.

**Q: What is the extrapolation caveat with partial dependence plots?**
**Short:** A PDP marginalizes over other features' distribution, so it can evaluate the model on impossible feature combinations outside the true data manifold.
A PDP can evaluate the model on impossible feature combinations because it marginalizes over the marginal distribution of the other features, ignoring their correlation. Fixing age to 20 while the data has years_employed = 40 asks the model about a person who cannot exist, and the resulting curve is unreliable in those regions. Use accumulated local effects (ALE), which averages the model's *differences* inside small conditional windows and accumulates them so it never leaves the data manifold, or restrict the PDP to the observed support, and always inspect ICE curves for hidden interactions.

**Q: How do PDP and ICE relate, and when does ICE reveal something PDP hides?**
**Short:** ICE plots one line per instance while PDP averages them, so opposing subgroup effects that cancel into a flat PDP show up as a fanned-out ICE bundle.
ICE draws one line per instance and PDP is the average of those lines, so ICE exposes heterogeneity that averaging erases. When a feature increases the prediction for one subgroup and decreases it for another, the two effects cancel and the PDP looks flat even though the feature matters strongly. A fanned-out ICE bundle under a flat PDP is the signature of an interaction — that is when you reach for ICE or a two-way PDP.

**Q: What is a counterfactual explanation and when is it the right tool?**
**Short:** A counterfactual is the smallest input change that flips the model's decision, useful when the audience must act on the explanation, like a loan denial.
A counterfactual is the smallest change to the input that flips the model's decision, and it is the right tool when the audience must *act* on the explanation. For a loan denial, "increase income by \$8k or reduce revolving balance by \$3k" is directly actionable and maps cleanly onto an adverse-action notice, unlike a list of SHAP values. Tools like DiCE search for diverse, feasible, minimal counterfactuals subject to constraints such as immutable features (you cannot change age).

**Q: How do Anchors differ from LIME?**
**Short:** Anchors produce a high-precision IF-THEN rule with a stated coverage guarantee, while LIME's local linear weights can change sign just outside the sampled region.
Anchors produce a high-precision IF-THEN rule that holds for the instance and its neighborhood, whereas LIME fits a local linear approximation with no coverage guarantee. An anchor like "IF debt_ratio > 0.45 AND delinquencies >= 2 THEN deny (precision 0.97)" states exactly when the explanation applies, making it more robust than LIME's weights, which can change sign just outside the sampled region. Anchors trade off coverage for precision and are more stable, at the cost of a more expensive rule search.

**Q: How do you choose an interpretability method for a given model?**
**Short:** Pick by model type first, TreeSHAP for trees and Grad-CAM/Integrated Gradients for differentiable nets, reserving KernelSHAP or LIME for true black boxes.
Pick the attribution engine by model type first: TreeSHAP for trees, Grad-CAM and Integrated Gradients for CNNs and other differentiable nets, and KernelSHAP or LIME only for true black boxes. Exploiting internals gives exact or faithful results cheaply, whereas model-agnostic sampling is slow and approximate. Then layer an audience-appropriate presentation — counterfactuals or a single top reason for end users and regulators, and SHAP summary plus PDP/ICE for engineers debugging the model.

**Q: What does it mean to explain SHAP values in log-odds versus probability space?**
**Short:** Log-odds SHAP values are additive and sum to the model margin, while probability-space attributions cannot be summed due to the nonlinear logistic link.
TreeSHAP defaults to model_output="raw", which for XGBoost and LightGBM is the margin (log-odds) and is additive, whereas probability-space attributions cannot be summed to the predicted probability. Beware that "raw" is model-specific: an sklearn RandomForestClassifier emits probabilities as its raw output. If you report probability-space SHAP and claim the values sum to 0.73, you will contradict yourself because the logistic link is nonlinear. Choose the space explicitly — log-odds for additive correctness, or model_output="probability" with the interventional perturbation cost — and label it in the report.

**Q: Can you make a model both accurate and intrinsically interpretable?**
**Short:** Yes, Explainable Boosting Machines and monotone GBDTs often match black-box accuracy on tabular data while remaining directly auditable.
Yes — on tabular data, Explainable Boosting Machines and monotone GBDTs often match black-box accuracy while staying auditable, so the accuracy-interpretability tradeoff is frequently a myth. An EBM is a generalized additive model with one learned shape function per feature, readable directly, and monotone constraints encode domain rules (income only helps creditworthiness). The real cost is engineering effort, not accuracy, and for regulated domains a glass-box model avoids the risk of unfaithful post-hoc explanations entirely.

---

## 13. Best Practices

1. **Match method to model type**: TreeSHAP for GBDTs, Grad-CAM/Integrated Gradients for CNNs, KernelSHAP/LIME only for true black boxes. Never KernelSHAP a tree.
2. **Always validate completeness**: check that SHAP values plus base value reconstruct the model margin, and that IG's convergence_delta is near zero (raise n_steps if not).
3. **Report global importance from local attributions**: mean absolute SHAP over the dataset, cross-checked with held-out permutation importance — do not rely on impurity importance for decisions.
4. **Handle correlated features explicitly**: cluster on Spearman correlation and permute or drop by cluster; be skeptical of any single-feature importance under collinearity.
5. **Choose IG/KernelSHAP baselines deliberately**: representative background (shap.kmeans or ~100 rows) for KernelSHAP; blurred/mean or multi-baseline for IG.
6. **Present counterfactuals to humans, plots to engineers**: DiCE reason codes for regulators and end users; beeswarm/PDP/ICE for the data-science team.
7. **State the explanation space**: explicitly say whether SHAP is in log-odds or probability, and never let anyone sum probability-space values.
8. **Never present model explanations as causal claims**: SHAP tells you what the model used, not what will change the outcome.
9. **Log explanations in production**: store per-prediction SHAP and monitor their distribution as an early drift signal ([`../monitoring_and_drift_detection/monitoring_and_drift_detection.md`](../monitoring_and_drift_detection/monitoring_and_drift_detection.md)).
10. **Prefer glass-box where regulation demands faithfulness**: EBM or monotone GBDT beats explaining an unconstrained black box when the actual logic must be auditable.
11. **Use ICE to audit PDPs**: a flat PDP with fanned ICE lines means a hidden interaction, not "no effect."
12. **Reconcile methods**: when SHAP, permutation importance, and PDP disagree sharply, that disagreement is itself a finding — usually leakage or correlation — and worth investigating before shipping.

---

## 14. Case Study

### Problem: Explainable Credit-Risk Scoring for Regulatory Adverse-Action Notices

**Context.** A US consumer lender (think Capital One / LendingClub class) deploys a GBDT probability-of-default model on ~2M applications/year. Every denial must ship an ECOA/Regulation B adverse-action notice stating the specific principal reasons — the official commentary to 12 CFR 1002.9(b)(2) sets no fixed count but says "disclosure of more than four reasons is not likely to be helpful to the applicant," which is why lenders standardize on four — and the EU-facing arm must satisfy GDPR Article 22. Requirements: (1) per-decision reason codes at scoring time, p99 < 50ms including explanation; (2) monotone constraints for regulator defensibility (more income never lowers approval odds); (3) a global fairness/leakage audit before each model promotion; (4) an immutable audit log of every explanation. Design decisions link to the full pipeline in [`../case_studies/design_credit_risk_scoring.md`](../case_studies/design_credit_risk_scoring.md).

**Why this method stack.** The scoring model is a monotone LightGBM, so TreeSHAP gives *exact* Shapley values in a few milliseconds per applicant — no sampling, no latency risk. Reason codes come from the top-|SHAP| features mapped to human-readable factor descriptions. For the applicant-facing "how to improve" guidance, DiCE generates a feasible, minimal counterfactual. Global audits use mean-absolute-SHAP plus PDP/ICE to catch proxy features (ZIP as a race proxy) and monotonicity violations before promotion.

**Serving-time reason codes (exact, additive, log-odds):**

```python
from __future__ import annotations

import numpy as np
import pandas as pd
import shap
import lightgbm as lgb

REASON_CODE_MAP = {
    "revolving_utilization": "R01: High ratio of balance to credit limit",
    "num_delinquencies_24m":  "R02: Recent delinquencies on file",
    "num_credit_inquiries":   "R03: Number of recent credit inquiries",
    "debt_to_income":         "R04: Debt obligations high relative to income",
    "months_since_last_delinq": "R05: Recency of most recent delinquency",
    "annual_income":          "R06: Insufficient stated income",
}

def build_explainer(model: lgb.LGBMClassifier, background: pd.DataFrame) -> shap.TreeExplainer:
    # interventional perturbation + log-odds keeps additivity exact and stable.
    # A background dataset is REQUIRED for "interventional": passing the flag without
    # `data` gives only a FutureWarning and falls back to tree_path_dependent.
    # 100 to 1000 rows is the documented size.
    return shap.TreeExplainer(model, data=shap.sample(background, 200, random_state=0),
                              feature_perturbation="interventional")

def adverse_action_reasons(
    explainer: shap.TreeExplainer,
    x: pd.DataFrame,           # single applicant, one row
    feature_names: list[str],
    top_k: int = 4,
) -> list[str]:
    # shap >= 0.45 returns an ndarray (binary LightGBM: (n_rows, n_features),
    # log-odds); older versions returned a list per class.
    sv = explainer.shap_values(x)                      # log-odds space, additive
    contrib = np.asarray(sv[1] if isinstance(sv, list) else sv)[0]   # (n_features,)
    # A denial is driven by features PUSHING TOWARD default (positive contribution to risk).
    order = np.argsort(contrib)[::-1]                  # most risk-increasing first
    reasons: list[str] = []
    for idx in order:
        if contrib[idx] <= 0:                          # only cite risk-increasing factors
            break
        code = REASON_CODE_MAP.get(feature_names[idx])
        if code:
            reasons.append(code)
        if len(reasons) == top_k:
            break
    return reasons

# --- broken vs fixed: which direction is a "reason for denial"? ---
def reasons_BROKEN(contrib: np.ndarray, names: list[str]) -> list[str]:
    # WRONG: ranks by |SHAP|, so a strongly APPROVING feature (e.g. high income)
    # gets cited as a denial reason -> legally indefensible, confuses the applicant.
    order = np.argsort(np.abs(contrib))[::-1]
    return [names[i] for i in order[:4]]

def reasons_FIXED(contrib: np.ndarray, names: list[str]) -> list[str]:
    # RIGHT: cite only features that pushed the score TOWARD denial (positive risk contribution).
    order = np.argsort(contrib)[::-1]
    return [names[i] for i in order if contrib[i] > 0][:4]
```

**Actionable counterfactual for the applicant:**

```python
import dice_ml
from dice_ml import Dice

def improvement_paths(data_iface, model_iface, applicant: pd.DataFrame):
    exp = Dice(data_iface, model_iface, method="genetic")
    cf = exp.generate_counterfactuals(
        applicant, total_CFs=3, desired_class="opposite",
        features_to_vary=["revolving_utilization", "debt_to_income", "num_credit_inquiries"],
        # age, ethnicity, and other immutable/protected features are excluded from variation
    )
    return cf   # e.g. "reduce revolving_utilization from 0.82 to 0.35 to flip to approve"
```

**Global pre-promotion audit:**

```python
def promotion_audit(explainer: shap.TreeExplainer, X_val: pd.DataFrame,
                    protected_proxies: list[str], names: list[str]) -> dict[str, float]:
    sv = explainer.shap_values(X_val)
    sv = np.asarray(sv[1] if isinstance(sv, list) else sv)   # positive class, log-odds
    global_imp = pd.Series(np.abs(sv).mean(axis=0), index=names)
    # RED FLAG: a protected-proxy feature (zip_code, first_name_gender) in the top drivers.
    flags = {p: float(global_imp.get(p, 0.0)) for p in protected_proxies}
    return dict(sorted(flags.items(), key=lambda kv: -kv[1]))
```

**Design decisions and tradeoffs.**

- **TreeSHAP over KernelSHAP** (latencies below are illustrative of the gap, not measured on a named system): exact and single-digit ms/applicant vs hundreds of ms sampled — KernelSHAP would blow the 50 ms SLA and add nondeterminism a regulator would reject.
- **Log-odds, interventional perturbation**: additive and stable so reason codes reconcile to the margin; probability-space would break additivity in the audit. Note the interventional (Independent Tree SHAP) path costs `O(T·R·L)` for `R` background rows, so the background size is a latency knob.
- **Monotone constraints**: cost about 0.006 AUC in this illustrative setup (0.812 → 0.806, i.e. 0.6 AUC *points*, not 0.6 percent) but make every reason code defensible and eliminate the "higher income lowered my score" failure mode.
- **DiCE feature masking**: protected and immutable features are excluded from counterfactual variation, so guidance is legal and actionable.

**Outcome (illustrative).** Exact TreeSHAP reason codes replaced a legacy scorecard's coarse reason list; adverse-action complaint rate about "unclear reasons" dropped materially, and the pre-promotion SHAP audit caught a leaked `application_timestamp` feature and a `zip_code` proxy that a raw AUC gate had passed. The same per-prediction SHAP logs feed drift monitoring ([`../monitoring_and_drift_detection/monitoring_and_drift_detection.md`](../monitoring_and_drift_detection/monitoring_and_drift_detection.md)); a shift in the SHAP profile of `revolving_utilization` fired weeks before accuracy degraded, triggering a retrain. Governance and fairness framing for this stack live in [`../case_studies/cross_cutting/responsible_ai_fairness_and_explainability.md`](../case_studies/cross_cutting/responsible_ai_fairness_and_explainability.md); the GBDT internals and TreeSHAP complexity are in [`../ensemble_methods/xgboost_lightgbm.md`](../ensemble_methods/xgboost_lightgbm.md).
