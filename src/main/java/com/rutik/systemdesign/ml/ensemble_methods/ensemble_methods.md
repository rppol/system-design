# Ensemble Methods

## Deep Dive Sub-Files

| File | Topic |
|------|-------|
| [random_forests.md](random_forests.md) | Bootstrap aggregation, OOB error, feature importance, proximity matrix |
| [gradient_boosting.md](gradient_boosting.md) | Additive models, residual fitting, shrinkage, stochastic GB |
| [xgboost_lightgbm.md](xgboost_lightgbm.md) | XGBoost regularization, LightGBM GOSS/EFB, CatBoost ordered boosting |
| [stacking_and_blending.md](stacking_and_blending.md) | Out-of-fold stacking, blending, meta-learners, Kaggle patterns |

---

## 1. Concept Overview

Ensemble methods combine multiple machine learning models to produce a single, more accurate predictor than any individual model. The core motivation comes from the bias-variance decomposition: individual models make errors from bias (wrong assumptions), variance (sensitivity to training data), and irreducible noise. Ensembles exploit the fact that combining diverse models reduces the overall expected error.

Three fundamental strategies dominate:

- **Bagging** (Bootstrap Aggregating): trains many models in parallel on random subsets of data, reduces variance
- **Boosting**: trains models sequentially, each correcting the errors of the previous, reduces bias
- **Stacking**: trains a meta-learner on the predictions of base models, captures complementary strengths

---

## 2. Intuition

One-line analogy: an ensemble is a panel of doctors — each with different training and specialties — who vote on a diagnosis; their collective judgment outperforms any single doctor.

Mental model: suppose you have 100 classifiers, each with 70% accuracy, but whose errors are independent. The probability that a majority vote is wrong is the probability that more than 50 of them err — by the binomial distribution this is about 0.0009% (9.0e-6). Independence of errors is the key assumption; diversity is how you achieve it in practice.

**What this actually says.** "If every model beats a coin flip and their mistakes are unrelated, the majority vote is almost never wrong — and it gets there far faster than intuition suggests."

The counting object is a binomial: with `n` models each right with probability `p`, the number that get a given example right is `Binomial(n, p)`, and the ensemble is correct whenever more than half of them are.

```
P(majority correct) = P(X > n/2),  where X ~ Binomial(n, p)

  P(X = j) = C(n, j) x p^j x (1-p)^(n-j)   <- chance exactly j of n models are right
```

| Symbol | What it is |
|--------|------------|
| `n` | How many models vote. Odd `n` avoids ties |
| `p` | Accuracy of one model, assumed the same for all. Here `0.70` |
| `X` | How many of the `n` models get this example right — a `Binomial(n, p)` count |
| `P(X > n/2)` | Probability the majority is correct. This *is* the ensemble's accuracy |
| "errors independent" | The load-bearing assumption: model A being wrong tells you nothing about model B |

**Walk one example.** Fix `p = 0.70` and sweep the number of voters:

```
  p = 0.70 per model, errors independent, plain majority vote

     n     P(majority correct)     P(majority wrong)
     1          0.700000               0.300000
     5          0.836920               0.163080
    11          0.921775               0.078225
    25          0.982530               0.017470
    51          0.998636               0.001364
   101          0.999987               0.000013

  going 1 -> 101 voters shrinks the error 0.300000 / 0.000013 = ~23,000x
```

Nothing about any individual model improved — every one of the 101 is still a mediocre 70% classifier. The entire gain came from counting votes, which is why the rest of this module is really about one question: how do you keep the errors uncorrelated? Drop independence and this table is fiction; at correlation 1.0 the 101-model ensemble is exactly 70% accurate again.

Why it matters: on structured/tabular data, gradient boosting ensembles (XGBoost, LightGBM) are the dominant approach in industry and competitions. Proper ensembling of 3-5 diverse models typically yields 0.5-2% AUC improvement over the best single model at the cost of training and serving complexity.

Key insight: **bias-variance tradeoff governs which ensemble strategy to choose**. High-variance models (deep trees, neural nets) benefit from bagging. High-bias models (stumps, linear models) benefit from boosting. Stacking is algorithm-agnostic and exploits model diversity regardless of bias/variance profile.

---

## 3. Core Principles

### Bias-Variance Decomposition

For a regression model, expected MSE decomposes as:

```
E[(y - f(x))^2] = Bias[f(x)]^2 + Var[f(x)] + σ^2(irreducible noise)
```

- **Bias**: error from wrong assumptions (underfitting)
- **Variance**: error from sensitivity to training set fluctuations (overfitting)
- Ensembles do not reduce irreducible noise

**Read it like this.** "Your total error is three separate bills: what your model is structurally too simple to capture, how much it wobbles when the training data changes, and the noise nobody can ever remove."

The reason this decomposition is the organising idea of the whole module is that each ensemble family attacks a *different* one of the three terms — and none of them can touch the third.

| Symbol | What it is |
|--------|------------|
| `y` | The true label |
| `f(x)` | Your model's prediction for input `x`, refit on a fresh training set each time |
| `E[(y - f(x))^2]` | Expected squared error, averaged over both test points and training sets |
| `Bias[f(x)]` | How far your *average* prediction sits from the truth. Wrong-shaped model |
| `Var[f(x)]` | How much `f(x)` jumps around as the training set changes. Twitchy model |
| `σ^2` | Irreducible noise. Label errors, missing features, genuine randomness. A hard floor |

**Walk one example.** One deep tree versus 100 bagged deep trees on the same data:

```
                          bias^2     variance     noise      total MSE
  single deep tree         0.090       0.400       0.100        0.590
  bagged, B=100, rho=0.2   0.090       0.083       0.100        0.273
                             |           |           |
                     unchanged      cut ~5x     unchanged

  bagged variance = 0.2 x 0.400 + 0.8 x 0.400 / 100 = 0.080 + 0.0032 = 0.0832
  total MSE falls 0.590 -> 0.273, a 53.7% reduction -- all of it from one term
```

Notice what bagging did *not* do: bias stayed at `0.090` and noise stayed at `0.100`. That is the whole diagnostic. If your model underfits, bias dominates the bill and averaging 500 copies of an underfit model gets you an underfit model. Also note the floor: even with infinite trees, total MSE cannot drop below `0.090 + 0.080 + 0.100 = 0.270`.

### How Each Method Addresses the Decomposition

```
Bagging:    Reduces Variance        | Does NOT reduce Bias
Boosting:   Reduces Bias            | Can increase Variance (overfitting)
Stacking:   Reduces Both (indirectly) via diversity
```

**The idea behind it.** "Bagging takes models that are already smart but jumpy and steadies them; boosting takes models that are steady but dumb and makes them smarter. You pick the one that matches which bill you are actually paying."

| Symbol | What it is |
|--------|------------|
| "Reduces Variance" | Averaging `B` independent predictions shrinks their spread; the mean is unmoved |
| "Does NOT reduce Bias" | The average of `B` equally wrong-shaped models is still wrong-shaped |
| "Reduces Bias" | Each boosting round fits what the running ensemble still gets wrong |
| "Can increase Variance" | Past the optimal round, the residuals being fitted *are* noise |
| "Reduces Both (indirectly)" | The meta-learner can lean on whichever base model is right in each region |

**Walk one example.** Same dataset, same three-term bill, two different starting models:

```
                                  bias^2   variance   noise    total
  BAGGING route
    one deep tree (low bias)       0.090     0.400     0.100    0.590
    -> 100 bagged trees            0.090     0.083     0.100    0.273   variance term moved

  BOOSTING route
    one stump (high bias)          0.360     0.050     0.100    0.510
    -> 300 boosted stumps          0.014     0.180     0.100    0.294   bias term moved

  Bagging a stump  : 0.360 + 0.050/100 + 0.100 = 0.4605  <- barely helps, bias untouched
  Boosting a deep tree: variance 0.400 already high, extra rounds push it higher
```

The last two lines are the practical warning. Bagging 100 stumps leaves you at `0.4605` — far worse than the `0.294` that *boosting* those same stumps reaches — because you spent 100x the compute shrinking a term that was only `0.050` to begin with while the `0.360` bias bill went untouched. Match the method to the dominant term, not to whichever library you like.

### Diversity Requirement

For ensemble improvements to materialise, base models must make **uncorrelated errors**. Diversity sources:

1. Different training subsets (bagging, boosting uses all data)
2. Different feature subsets (random forests)
3. Different algorithms (stacking: RF + GBT + SVM + neural net)
4. Different hyperparameter settings
5. Different random seeds

### Law of Condorcet (theoretical grounding)

If each voter (model) has accuracy > 0.5 and votes are independent, majority vote accuracy approaches 1.0 as the number of voters grows. Real models are not independent — diversity management is the engineering problem.

**Stated plainly.** "0.5 is a knife edge. Above it, adding voters drives you to certainty; below it, adding voters drives you to certainty about the *wrong* answer."

| Symbol | What it is |
|--------|------------|
| `p > 0.5` | Each voter is better than chance. The precondition for the whole theorem |
| `p = 0.5` | Exactly a coin flip. The ensemble stays at 0.5 no matter how many voters |
| `p < 0.5` | Each voter is worse than chance. Majority accuracy *decreases* toward 0 |
| "approaches 1.0" | The limit as `n -> infinity`, not a promise about `n = 5` |
| "votes are independent" | The assumption that never holds exactly in ML. Everything hinges here |

**Walk one example.** Three voter qualities, same sweep of `n`:

```
  majority-vote accuracy

     n        p = 0.55     p = 0.50     p = 0.45
     1          0.5500       0.5000       0.4500
    25          0.6937       0.5000       0.3063
   101          0.8438       0.5000       0.1562
  1001          0.9992       0.5000       0.0008

  p = 0.55 -> climbs to near-certainty, but needs ~1000 voters to get there
  p = 0.50 -> pinned forever; a coin flip committee is still a coin flip
  p = 0.45 -> collapses; 1001 weak-and-wrong voters are worse than one of them
```

Two things fall out of this table that matter in practice. First, the `p = 0.55` column shows why weak learners need *many* rounds — a barely-better-than-chance stump is useful, but only in bulk. Second, the `p = 0.45` column is the reason you never add a base model to an ensemble without first checking it beats chance on its own: a systematically wrong member does not average out, it actively drags the vote.

Real base models also violate independence, so treat every number here as an optimistic ceiling. The correlation-adjusted version of exactly this effect is worked through numerically in Section 6.

---

## 4. Types / Architectures / Strategies

### 4.1 Bagging Family

| Method | Key Mechanism | Typical Model |
|--------|--------------|---------------|
| Bagging | Bootstrap samples, average | Any model |
| Random Forest | Bootstrap + random feature subsets | Decision trees |
| Extra Trees | Random splits (extremely randomised) | Decision trees |
| Pasting | Subsampling without replacement | Any model |

### 4.2 Boosting Family

| Method | Update Mechanism | Loss Functions |
|--------|-----------------|----------------|
| AdaBoost | Re-weight misclassified samples | Exponential |
| Gradient Boosting (GBDT) | Fit negative gradient (pseudo-residuals) | Any differentiable |
| XGBoost | 2nd-order Taylor expansion, L1+L2 regularization | Any differentiable |
| LightGBM | GOSS sampling + EFB + leaf-wise growth | Any differentiable |
| CatBoost | Ordered boosting, native categoricals | Any differentiable |
| HistGradientBoosting | Histogram-based binning (sklearn) | Any differentiable |

### 4.3 Stacking / Blending

| Method | Data Split | Speed | Data Efficiency |
|--------|-----------|-------|-----------------|
| K-Fold Stacking | K-fold OOF | Slow (K×base) | High |
| Holdout Blending | Single holdout (20-30%) | Fast | Low |
| Multi-level Stacking | Nested folds | Very slow | Medium |

### 4.4 Voting

| Type | Mechanism | Use Case |
|------|-----------|----------|
| Hard Voting | Majority class label | When models are well-calibrated |
| Soft Voting | Average predicted probabilities | Better calibration, usually preferred |
| Weighted Voting | Weighted average of probabilities | When model quality varies significantly |

---

## 5. Architecture Diagrams

### Ensemble Taxonomy

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    root["Ensemble Methods"]
    root --> bag["Bagging\nreduce variance"]
    root --> boost["Boosting\nreduce bias"]
    root --> stack["Stacking\nlearn the combination"]
    bag --> rf["Random Forest"]
    bag --> et["Extra Trees"]
    boost --> ada["AdaBoost"]
    boost --> gbdt["GBDT"]
    gbdt --> xgb["XGBoost"]
    gbdt --> lgb["LightGBM"]
    gbdt --> cat["CatBoost"]
    stack --> kf["K-Fold Stacking"]
    stack --> bl["Blending"]

    class root base
    class bag,boost,stack mathOp
    class rf,et,ada,gbdt,xgb,lgb,cat,kf,bl train
```

The three families split by what they attack in the bias-variance decomposition: bagging (Random Forest, Extra Trees) drives down variance, boosting (AdaBoost, then the GBDT line — XGBoost, LightGBM, CatBoost) drives down bias, and stacking learns a meta-model over heterogeneous base learners.

### Bagging Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    D([Training Data D]) --> s1["Bootstrap sample 1"]
    D --> s2["Bootstrap sample 2"]
    D --> s3["Bootstrap sample B"]
    s1 --> m1["Model 1"]
    s2 --> m2["Model 2"]
    s3 --> m3["Model B"]
    m1 --> agg(("average / majority vote"))
    m2 --> agg
    m3 --> agg
    agg --> out([Final Prediction])

    class D,out io
    class s1,s2,s3 req
    class m1,m2,m3 train
    class agg mathOp
```

Each model trains on its own bootstrap sample (n rows drawn with replacement), so the models differ, but any two samples share many rows and the models share some of their mistakes. Averaging cancels only the errors that each model makes alone; it reduces variance without touching bias.

### Boosting Architecture (Sequential)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    D([Training Data D]) --> m1["Model 1"]
    m1 --> r1["residuals r1"]
    r1 --> m2["Model 2"]
    m2 --> r2["residuals r2"]
    r2 --> m3["Model 3"]
    m3 --> dots["..."]
    dots --> mM["Model M"]
    mM --> f["F(x) = lr·h1 + lr·h2 + ... + lr·hM"]

    class D io
    class m1,m2,m3,mM train
    class r1,r2 mathOp
    class dots frozen
    class f mathOp
```

Boosting is sequential: each model fits the residual errors left by the running ensemble, so every round shaves off more bias. The shrinkage factor lr (learning rate) scales each tree's contribution; too many rounds without early stopping eventually fit noise and raise variance.

**Put simply.** `F(x) = lr*h1 + lr*h2 + ... + lr*hM` says: "the ensemble is a running total, and every new tree is allowed to nudge that total only a little bit toward whatever is still wrong."

Written one round at a time it is `F_m(x) = F_{m-1}(x) + lr * h_m(x)`, where `h_m` was trained to predict the residual `y - F_{m-1}(x)`.

| Symbol | What it is |
|--------|------------|
| `F_{m-1}(x)` | The ensemble's prediction *before* this round. The running total |
| `r_m = y - F_{m-1}(x)` | What the ensemble still gets wrong. This is `h_m`'s training target |
| `h_m(x)` | The new tree, fit to those residuals — a correction, not a prediction of `y` |
| `lr` | Shrinkage, typically 0.01–0.3. How much of the correction you actually apply |
| `F_M(x)` | The final prediction: the initial guess plus every shrunk correction |

**Walk one example.** One row with true label `y = 10`, initial guess `F_0 = 6` (the mean), `lr = 0.1`, and a tree that fits its residual target perfectly:

```
   m    residual r = y - F_{m-1}    lr * r     F_m
   1           4.0000               0.4000    6.4000
   2           3.6000               0.3600    6.7600
   3           3.2400               0.3240    7.0840
   4           2.9160               0.2916    7.3756
   5           2.6244               0.2624    7.6380
  ...
  10                                          8.6053
  50                                          9.9794

  each round closes exactly 10% of the remaining gap: F_m = 10 - 4 x 0.9^m
```

<!-- clip each-tree-closes-a-tenth-of-the-gap -->

The gap never reaches zero, it decays geometrically — which is precisely the point of shrinkage. With `lr = 0.5` the same row lands at `9.875` after only 5 rounds, but each tree is then carrying 5x the influence, so a single tree that fit noise instead of signal moves the prediction 5x as far. Low `lr` plus many rounds plus early stopping is the standard trade: you buy generalisation with training time.

**Why the residual target is what makes this "boosting" and not "bagging."** Each `h_m` is trained on a target that only exists *because* of the previous trees. Remove tree 3 from a boosted ensemble and trees 4 onward are fitting the wrong thing — they are not interchangeable. In bagging, every tree is fit to the same target `y` independently, so you can delete or reorder any of them freely. That structural difference is the reason boosting cuts bias and needs early stopping, while bagging cuts variance and does not.

### K-Fold Stacking Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    tr([Training Data · N rows]) --> split["split into K folds"]
    split --> loop["for each fold k:\ntrain base models on the other K-1 folds\npredict the held-out fold k"]
    loop --> oof["out-of-fold predictions · N rows\n(new meta-features)"]
    oof --> meta["train meta-learner on\nOOF predictions + labels"]
    te([Test Data]) --> allbase["base models refit on ALL train\n→ averaged test predictions"]
    allbase --> meta
    meta --> final([Final Predictions])

    class tr,te,final io
    class split,loop frozen
    class oof mathOp
    class meta,allbase train
```

K-fold stacking generates leak-free meta-features: every training row is scored only by base models that never saw it, so the meta-learner learns from honest, generalization-quality predictions. At test time the base models (refit on all training data) score the test set and the meta-learner combines them.

<!-- clip held-out-fold-fills-the-score-column -->

### Training Time Comparison (100K rows, 100 features, binary classification)

```mermaid
xychart-beta
    title "Training time on CPU — 100K rows, 100 features"
    x-axis ["RF 500T", "XGBoost", "LightGBM", "CatBoost", "sklearn GBDT"]
    y-axis "seconds (CPU)" 0 --> 120
    bar [15, 10, 3, 8, 120]
```

In this rough comparison LightGBM (~3s) trains ~3x faster than XGBoost (~10s) and ~40x faster than sklearn's own GBDT (~120s). The gap to XGBoost depends on the data and the machine: LightGBM's own benchmark measured 1.3x to 2.2x over XGBoost `hist`. On GPU, XGBoost and LightGBM both collapse to ~0.3s; peak memory ranges from ~0.3GB (LightGBM, sklearn GBDT) to ~2GB (Random Forest).

---

## 6. How It Works — Detailed Mechanics

### Bias-Variance of Averaging (Bagging)

If base models each have variance σ^2 and pairwise correlation ρ:

```
Variance(average) = ρ*σ^2 + (1-ρ)*σ^2/B
```

As B → ∞, variance approaches ρ*σ^2. Reducing correlation (diversity) reduces the floor; more trees reduce variance toward that floor.

```mermaid
xychart-beta
    title "Bagging variance vs number of models B (rho=0.2, sigma^2=1)"
    x-axis "number of base models B" [1, 2, 5, 10, 25, 50, 100, 300]
    y-axis "ensemble variance" 0 --> 1.0
    line [1.0, 0.6, 0.36, 0.28, 0.232, 0.216, 0.208, 0.203]
```

Ensemble variance ρσ² + (1-ρ)σ²/B falls steeply over the first few models, then flattens onto the correlation floor ρσ² = 0.2. Past ~50 models more trees barely help — only cutting pairwise correlation ρ (feature/data subsampling, algorithm diversity) lowers the floor itself. This is the mathematical root of the diminishing-returns effect discussed in §8.

**In plain terms.** "Averaging `B` models splits their variance into a part you can wash out by adding models and a part you can never wash out, and correlation decides how big that second part is."

The naive story everyone learns first is `Var = σ^2/B` — average `B` things, cut the variance by `B`. That is the `ρ = 0` special case, and it is a lie for real ensembles: two trees grown on 63% overlapping bootstrap samples of the same data make many of the same mistakes.

| Symbol | What it is |
|--------|------------|
| `σ^2` | Variance of ONE base model's prediction, across training sets |
| `B` | How many models you average |
| `ρ` | Average pairwise correlation between base model predictions. `0` = fully diverse, `1` = clones |
| `ρ*σ^2` | The floor. Shared error that survives any amount of averaging |
| `(1-ρ)*σ^2/B` | The washable part. Independent error, shrinking as `1/B` |

**Walk one example.** Fix `σ^2 = 1.0` and sweep `B` at three correlation levels:

```
  Variance(average) = rho*sigma^2 + (1-rho)*sigma^2/B      with sigma^2 = 1.0

      B        rho = 0.0     rho = 0.05     rho = 0.2      rho = 0.5
      1          1.0000        1.0000        1.0000         1.0000
      2          0.5000        0.5250        0.6000         0.7500
      5          0.2000        0.2400        0.3600         0.6000
     10          0.1000        0.1450        0.2800         0.5500
     25          0.0400        0.0880        0.2320         0.5200
     50          0.0200        0.0690        0.2160         0.5100
    100          0.0100        0.0595        0.2080         0.5050
    300          0.0033        0.0532        0.2027         0.5017
   1000          0.0010        0.0510        0.2008         0.5005

  floor         -> 0.0000      -> 0.0500     -> 0.2000      -> 0.5000
```

**The plateau is the whole lesson.** Read the `rho = 0.0` column downward: variance keeps falling, heading to zero, exactly as `σ^2/B` promises. Now read any other column. At `ρ = 0.2` the variance has already reached `0.2080` by `B = 100`, and going all the way to `B = 1000` — ten times the trees, ten times the training cost, ten times the serving cost — buys you `0.2080 -> 0.2008`, an improvement of `0.0072`. The curve flattened onto `ρ*σ^2 = 0.2` and no amount of compute lifts it off.

<!-- clip shared-mistakes-survive-the-vote -->

Put in terms of budget: correlation caps your benefit at `1/ρ`. At `ρ = 0.2` averaging can never do better than a 5x variance cut no matter how many models you buy; at `ρ = 0.5` the ceiling is 2x, which is why five XGBoost models with jiggled hyperparameters (Pitfall 3, §10) return almost nothing.

```
  Where the money goes: rho = 0.2, going from B = 100 to B = 1000

    training cost      10x
    serving latency    10x (or 10x the hardware to keep it parallel)
    variance gained    0.0072   (3.5% of the variance you still have)

  Same budget spent on cutting rho from 0.2 to 0.05, at B = 100:

    variance           0.2080 -> 0.0595   (a 3.5x cut)
```

That comparison is why every real bagging algorithm is a correlation-reduction device rather than a model-count device. Bootstrap sampling, `max_features="sqrt"`, Extra Trees' random split thresholds, and stacking heterogeneous algorithms all exist for one reason: they lower `ρ`, which is the only term in the formula that moves the floor. `B` only decides how quickly you arrive at a floor that `ρ` already fixed.

**What breaks without the `ρ*σ^2` term.** If you believe the `σ^2/B` version, you conclude that a 5000-tree Random Forest is meaningfully better than a 500-tree one and you size your serving cluster accordingly. The correlated form tells you the truth: past a few hundred trees you are paying linearly for a benefit that has already asymptoted, and the engineering effort belongs in feature subsampling and algorithm diversity instead.

### Quick comparison with sklearn

```python
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.datasets import make_classification
from sklearn.ensemble import (
    RandomForestClassifier,
    GradientBoostingClassifier,
    VotingClassifier,
    StackingClassifier,
)
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score, StratifiedKFold
from sklearn.metrics import roc_auc_score
import xgboost as xgb
import lightgbm as lgb

X, y = make_classification(
    n_samples=50_000,
    n_features=30,
    n_informative=20,
    n_redundant=5,
    random_state=42,
)

cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

models: dict[str, object] = {
    "Random Forest": RandomForestClassifier(
        n_estimators=300,     # default 100 is too low for production
        max_features="sqrt",
        n_jobs=-1,
        random_state=42,
    ),
    "XGBoost": xgb.XGBClassifier(
        n_estimators=500,
        learning_rate=0.05,
        max_depth=6,
        subsample=0.8,
        colsample_bytree=0.8,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    ),
    "LightGBM": lgb.LGBMClassifier(
        n_estimators=500,
        learning_rate=0.05,
        num_leaves=63,
        subsample=0.8,
        subsample_freq=1,   # REQUIRED: subsample_freq defaults to 0 = bagging OFF
        colsample_bytree=0.8,
        random_state=42,
        n_jobs=-1,
        verbose=-1,
    ),
}

for name, model in models.items():
    scores = cross_val_score(model, X, y, cv=cv, scoring="roc_auc", n_jobs=-1)
    print(f"{name:20s}  AUC={scores.mean():.4f} ± {scores.std():.4f}")
```

### Soft Voting Ensemble

```python
from sklearn.calibration import CalibratedClassifierCV

# Voting combines diverse models via probability averaging
voting_clf = VotingClassifier(
    estimators=[
        ("rf", RandomForestClassifier(n_estimators=300, n_jobs=-1, random_state=42)),
        ("xgb", xgb.XGBClassifier(n_estimators=300, learning_rate=0.05, random_state=42)),
        ("lgb", lgb.LGBMClassifier(n_estimators=300, learning_rate=0.05, random_state=42, verbose=-1)),
    ],
    voting="soft",       # use predicted probabilities, not hard votes
    n_jobs=-1,
)

scores = cross_val_score(voting_clf, X, y, cv=cv, scoring="roc_auc")
print(f"Soft Voting  AUC={scores.mean():.4f}")
# Typical: 0.5-1.5% AUC improvement over best single model
```

---

## 7. Real-World Examples

### Kaggle Competitions

The winning pattern for structured/tabular competitions since 2014:

1. Feature engineering (domain-specific transforms, aggregations)
2. Train 3-5 diverse base models: RF, XGBoost, LightGBM, CatBoost, neural network
3. Stack with 5-fold OOF predictions as meta-features
4. Meta-learner: LogisticRegression or simple LightGBM with low n_estimators

The 2014 ATLAS Higgs Boson Machine Learning Challenge (1,785 teams) was won by Gábor Melis with a *bag* of 70 dropout neural networks — plain averaging over one model family, not multi-level stacking, and scored on AMS rather than AUC. It is the cleanest public demonstration that ensembling alone, with no algorithm diversity at all, can win a major competition.

### Credit Scoring (Production)

- Base models: LightGBM (primary), Logistic Regression (interpretable), small neural net (embeddings for categoricals)
- Ensemble type: soft voting with learned weights optimized on a holdout
- Monitoring: each base model's AUC tracked separately; model is alerted if any base model degrades >0.5% AUC
- Serving: predictions from all models run in parallel; ~20ms p99 latency on CPU

### Fraud Detection

- Random Forest for speed and OOB-based anomaly scores (proximity matrix)
- XGBoost for high-precision classification
- Hard rule engine (velocity checks) as a fourth "model"
- Ensemble vote: fraud if RF > 0.6 AND XGBoost > 0.7, OR rule fires

---

## 8. Tradeoffs

### AUC Improvement from Ensembling (typical tabular data)

| Strategy | AUC Gain over Best Single Model | Training Cost |
|----------|--------------------------------|---------------|
| Bagging (RF 300 trees) | Baseline | 1x |
| XGBoost/LightGBM | +0.5-1.5% | 0.5-1x |
| Soft Voting (RF+XGB+LGB) | +0.5-1.0% | 3x |
| 5-Fold Stacking (3 base models) | +0.5-2.0% | 15x |
| 3-Level Stacking | +0.1-0.5% marginal | 50x+ |

Diminishing returns are steep beyond 3-5 base models and 2 stacking levels.

### Serving Complexity

| Ensemble Type | Serving Latency | Model Count | Maintenance |
|---------------|----------------|-------------|-------------|
| Single model | 1x | 1 | Low |
| Voting (3 models) | ~3x | 3 | Medium |
| Stacking | ~3x + meta | 4+ | High |
| Multi-level stacking | ~5x+ | 7+ | Very High |

### Interpretability

```
Most interpretable         Least interpretable
|                                             |
Logistic  Decision  Random  GBM   Stacking   |
Regression  Tree    Forest                   |
```

SHAP values work on tree ensembles (RF, XGBoost, LightGBM) efficiently via TreeSHAP (O(TLD^2) where T=trees, L=leaves, D=depth). Stacking adds another layer of opacity.

```
TreeSHAP   = T x L x D^2
KernelSHAP = 2^M
```

**What it means.** `O(TLD^2)` says: "explaining one prediction costs you a walk over every leaf of every tree, with a small squared-depth penalty — which is polynomial, and therefore tractable, on ensembles of the size you actually deploy."

The reason anyone quotes this complexity is the contrast: model-agnostic KernelSHAP is exponential in the number of features, `O(2^M)`, because exact Shapley values require every subset of features. TreeSHAP exploits tree structure to get the same exact values in polynomial time.

| Symbol | What it is |
|--------|------------|
| `T` | Number of trees in the ensemble |
| `L` | Maximum leaves per tree. For a depth-`D` tree, at most `2^D` |
| `D` | Maximum tree depth |
| `D^2` | Cost of tracking every subset of features on the path from root to leaf |
| `O(2^M)` | KernelSHAP's exact cost, `M` = number of features. The thing being avoided |

**Walk one example.** A production LightGBM model: 500 trees, depth 6 (so up to 64 leaves), 30 features:

```
  TreeSHAP    : T x L x D^2 = 500 x 64 x 36  =        1,152,000 operations
  KernelSHAP  : 2^M         = 2^30           =    1,073,741,824 subsets

  ratio ~ 932x fewer operations, for the SAME exact Shapley values
```

The practical consequence is that TreeSHAP is cheap enough to run on every scored row in production, which is what makes per-prediction explanations and SHAP-based drift monitoring feasible on tree ensembles and nowhere else. Note the `D^2` term: doubling depth from 6 to 12 raises `L` from 64 to 4096 *and* `D^2` from 36 to 144, a 256x cost increase — deep trees are where TreeSHAP stops being free.

---

## 9. When to Use / When NOT to Use

### When to Use

- **Random Forest**: tabular data, fast baseline, need OOB error estimate, outlier detection via proximity matrix, features have high cardinality
- **XGBoost/LightGBM**: tabular competitions and production, imbalanced classes (scale_pos_weight), missing values natively handled
- **Stacking**: you have compute budget, diverse base models, competition setting, AUC gain of 0.5%+ justified by business value
- **Voting**: simple production setup, interpretability matters per-model, serving latency budget is tight (parallel scoring)

### When NOT to Use

- **Small data (< 1K samples)**: ensembles overfit; use cross-validated single model with regularisation
- **Image/text with deep learning**: a single large neural net typically beats tree ensembles on these modalities
- **Real-time latency < 5ms**: serving 3-5 large tree models is expensive; single quantised model preferred
- **Regulatory interpretability required**: single LogisticRegression or single decision tree with depth limit
- **Concept drift environment**: more models = more monitoring surface; a single well-monitored model is easier to retrain

---

## 10. Common Pitfalls

### Pitfall 1: n_estimators Too Low

Default `n_estimators=100` for Random Forest is frequently insufficient. At 100 trees the OOB error has not stabilised; typical production uses 300-500.

```python
# BROKEN: underfit, OOB unstable
rf = RandomForestClassifier(n_estimators=100)

# FIXED
rf = RandomForestClassifier(n_estimators=500, n_jobs=-1, oob_score=True)
rf.fit(X, y)                       # oob_score_ only exists after fit
print(f"OOB accuracy: {rf.oob_score_:.4f}")   # oob_score_ is accuracy, not AUC
# OOB error is approximately equal to 3-fold CV error
```

### Pitfall 2: Data Leakage in Stacking

The most common and damaging mistake: training base models on all training data, then using their predictions as features to train the meta-learner on the same data. The meta-learner sees "perfect" predictions from overfit base models and learns garbage.

```python
# BROKEN: data leakage
rf.fit(X_train, y_train)
xgb_model.fit(X_train, y_train)
# Using train predictions to train meta-learner -- LEAKAGE
meta_features_train = np.column_stack([
    rf.predict_proba(X_train)[:, 1],
    xgb_model.predict_proba(X_train)[:, 1],
])
meta_learner.fit(meta_features_train, y_train)

# FIXED: out-of-fold predictions
from sklearn.model_selection import cross_val_predict
oof_rf = cross_val_predict(rf, X_train, y_train, cv=5, method="predict_proba")[:, 1]
oof_xgb = cross_val_predict(xgb_model, X_train, y_train, cv=5, method="predict_proba")[:, 1]
meta_features_train = np.column_stack([oof_rf, oof_xgb])
meta_learner.fit(meta_features_train, y_train)
```

### Pitfall 3: Correlated Base Models

Using five XGBoost models with slightly different hyperparameters produces highly correlated errors — you get the cost of ensembling with almost none of the variance reduction benefit.

### Pitfall 4: Ensemble Without Early Stopping

XGBoost/LightGBM with 1000 rounds and no early stopping will overfit, then the ensemble amplifies the overfit pattern.

### Pitfall 5: Not Monitoring Individual Base Models

In production, base model drift can be masked by the ensemble's average. Track each base model's AUC and alert on per-model degradation, not just ensemble AUC.

---

## 11. Technologies & Tools

| Tool | Version | Role |
|------|---------|------|
| scikit-learn | 1.4+ | RandomForest, ExtraTrees, VotingClassifier, StackingClassifier, GradientBoostingClassifier |
| XGBoost | 3.0+ | Gradient boosting, GPU support, DART, monotone constraints |
| LightGBM | 4.0+ | Fast GBDT, GOSS, EFB, categorical support |
| CatBoost | 1.2+ | Ordered boosting, native categoricals, symmetric trees |
| SHAP | 0.44+ | TreeSHAP for feature importance explanation across all tree ensembles |
| Optuna | 5.0+ | Hyperparameter optimisation for ensemble members |
| MLflow | 3.0+ | Tracking ensemble experiments, registering models |
| BentoML / Seldon | latest | Serving multiple models with ensemble logic |

Every default value quoted in this module and its sub-files was checked against **scikit-learn 1.9, XGBoost 3.4.1, LightGBM 4.7** (checked August 2026). Defaults in these libraries do move: sklearn's `RandomForestClassifier.max_features` went `"auto"` → `"sqrt"` in 1.1 and `"auto"` was later removed; XGBoost dropped `use_label_encoder` and moved `early_stopping_rounds` from `fit()` to the constructor; LightGBM moved GOSS from `boosting_type` to `data_sample_strategy`. Re-check against your pinned versions before copying a config.

---

## 12. Interview Questions with Answers

**Q: What is the bias-variance tradeoff and how do bagging and boosting each address it?**
**Short:** Bagging averages low-bias high-variance models to cut variance via (1-rho)/B, while boosting sequentially reduces bias by correcting prior errors, risking higher variance if run too long.
Expected MSE decomposes into bias^2 + variance + irreducible noise. Bagging averages many high-variance, low-bias models (deep trees), which reduces variance proportional to (1-ρ)/B where ρ is pairwise correlation and B is the number of models; bias is unchanged. Boosting trains shallow (high-bias, low-variance) models sequentially, each correcting the previous model's errors, which reduces bias; it can increase variance if run too long (overfitting). Practical guidance: when your model underfits, try boosting; when it overfits, try bagging.

**Q: You raise n_estimators from 500 to 2,000 on both a Random Forest and a GBM. Validation loss improves for one and worsens for the other. How do you set the tree count for each?**
**Short:** For a Random Forest, add trees until the validation curve flattens, since more trees only lower variance; for a GBM, let early stopping on held-out data pick the round, because extra rounds fit noise.
The two knobs mean different things. In a Random Forest the trees are independent and averaged, so the ensemble variance term (1-ρ)σ²/B only shrinks as B grows; going from 500 to 2,000 trees costs 4x the inference time for a small, flattening gain, so pick the smallest B at which the out-of-bag or validation curve has levelled off. In a GBM each tree corrects the running ensemble, so past the best round the model starts fitting noise and validation loss climbs. Set n_estimators high (say 5,000) with `early_stopping_rounds=50` on a held-out set (time-based for temporal data), keep the best iteration, and re-run it whenever you change the learning rate, because halving the learning rate roughly doubles the rounds needed. The mechanism behind the difference is covered in [Gradient Boosting](gradient_boosting.md).

**Q: How do noisy labels and outliers affect bagging versus boosting differently?**
**Short:** Boosting up-weights and can chase mislabeled points every round, especially under AdaBoost's exponential loss, while bagging dilutes any single noisy point's influence by averaging many trees.
Boosting is far more sensitive: it up-weights hard or mislabeled examples every round and can chase them, while bagging averages many trees and dilutes the influence of any single noisy point. AdaBoost's exponential loss is the worst offender — a mislabeled point gets exponentially growing weight and can dominate later rounds. Gradient boosting with a robust loss (Huber, or a capped/quantile loss) mitigates this. Practical guidance: on noisy-label data, prefer Random Forest or heavily regularized gradient boosting with subsampling and a robust loss, and clean obvious label errors before boosting.

**Q: Why are raw probabilities from tree ensembles often miscalibrated, and how do you fix it?**
**Short:** Tree ensembles optimize impurity or ranking rather than probability accuracy, so scores need Platt scaling or isotonic regression via CalibratedClassifierCV before being used as probabilities.
Tree ensembles optimize impurity or ranking, not probability accuracy, so their scores are often miscalibrated and should be corrected with Platt scaling or isotonic regression before you threshold or soft-vote. Random Forest averages 0/1 leaf votes and is pulled toward the middle (rarely outputs near 0 or 1); boosting tends to push scores toward the extremes. Use `CalibratedClassifierCV` (method="isotonic" for large data, "sigmoid" for small) fit on a held-out set. Calibration matters most when a downstream decision uses a probability threshold or when you soft-vote across model families.

**Q: Why is sqrt(n_features) the classification rule of thumb while regression uses more features per split?**
**Short:** Classification uses sqrt(p) candidate features per split because a categorical target needs few candidates, while regression needs more numeric candidates to find good split points, as in Breiman's p/3 rule.
Both choices de-correlate the trees by limiting which features each tree can split on at any node, which is the core mechanism for variance reduction. Classification uses sqrt(p) because a categorical target gives a strong signal from few candidates, so heavy restriction costs little per tree and buys a lot of diversity. Regression needs more candidates to find good numeric split points, which is why Breiman recommended p/3 — the default in R's `randomForest`. Note that sklearn does NOT use p/3: `RandomForestRegressor` defaults to `max_features=1.0` (all features, i.e. plain bagged trees), so if you want Breiman's rule you must set it explicitly. Treat all of these as starting points and tune via OOB error or cross-validation.

**Q: What is OOB (Out-Of-Bag) error and why is it approximately equivalent to 3-fold CV?**
**Short:** OOB error scores each sample only with the roughly 36.8% of trees that never saw it during bootstrapping, giving a free generalization estimate close to 3-fold cross-validation.
Each bootstrap sample leaves out approximately 36.8% of training examples (probability of not being selected in N draws with replacement = (1-1/N)^N → 1/e ≈ 0.368). OOB error is computed by predicting each training sample only with trees that did not see it. This naturally provides an unbiased estimate of generalisation error. It approximates 3-fold CV because ~37% holdout is close to the 33% holdout of 3-fold; the estimate is slightly noisier because OOB sets overlap, but it is computed for free with no additional training.

**Q: What is the difference between feature importance via Mean Decrease in Impurity (MDI) and permutation importance?**
**Short:** MDI sums training-time impurity decrease and is biased toward high-cardinality features, while permutation importance measures the test-set metric drop from shuffling a feature and is unbiased but costlier.
MDI (sklearn's default) sums the weighted impurity decrease from splits on each feature across all trees. It is computed during training and is fast, but it is biased toward high-cardinality features (many unique values create many split opportunities) and continuous features. Permutation importance shuffles each feature's values in the test set and measures the resulting AUC drop; it is unbiased, works on any metric, but requires a separate evaluation pass per feature and is sensitive to correlated features. For production feature selection, always use permutation importance on a held-out set.

**Q: Under-forecasts cost you three times as much as over-forecasts. How does gradient boosting's negative-gradient view let you train directly on that loss?**
**Short:** Each new tree fits the negative gradient of the loss, so an asymmetric loss only changes the pseudo-residuals; supply its gradient and Hessian as a custom objective and the same algorithm optimizes it.
Gradient boosting is gradient descent in function space: each tree is fitted to the negative gradient of the loss with respect to the current predictions. For squared error that gradient is the plain residual y - F(x), which is why boosting is often described as "fitting residuals"; for any other differentiable loss the pseudo-residual is a different quantity. Take a weighted squared loss L = w(y - F)² with w = 3 when y > F (an under-forecast) and w = 1 otherwise. Its negative gradient is 2w(y - F), so under-forecast rows pull three times harder on the next tree. In XGBoost or LightGBM you pass it as a custom objective that returns grad = -2w(y - F) and hess = 2w for each row. If what you want is a quantile rather than a weighted mean, use the built-in quantile objective instead: alpha = 0.75 matches a 3:1 cost ratio. The general derivation is in [Gradient Boosting](gradient_boosting.md).

**Q: What is shrinkage (learning rate) in gradient boosting and what tradeoff does it introduce?**
**Short:** Shrinkage scales each new tree's contribution by a small learning rate so more trees are needed but generalization improves, trading training time for accuracy.
Shrinkage scales each tree's contribution by a factor η (typically 0.01–0.3): F_m(x) = F_{m-1}(x) + η * h_m(x). A small learning rate means each tree makes a tiny correction, requiring more trees for the same training loss but achieving better generalisation because no single tree dominates. The tradeoff is training time: η=0.01 with 5000 trees trains 50× slower than η=0.5 with 100 trees. In production use η=0.05 with early stopping rather than fixing both η and n_estimators; let early stopping find the right number of trees.

**Q: Your data has 40% missing values in key features and you need a custom loss. Which XGBoost mechanisms make that workable without imputation or a new algorithm?**
**Short:** Sparsity-aware splits learn a default branch for missing values, and the second-order objective accepts any loss with a gradient and Hessian, with L1/L2 leaf penalties to limit overfitting.
Four mechanisms cover it. (1) Missing values: sparsity-aware split finding learns, at every split, which branch rows with a missing value should take, so you can pass NaN directly; imputing a constant usually throws away the signal that "missing" itself carries. (2) Custom loss: the training objective is a second-order Taylor approximation of the loss, so any loss for which you can return a per-row gradient and Hessian trains with the same split-gain formula. (3) Overfitting: L1 (alpha) and L2 (lambda) penalties on leaf weights are part of that objective, so regularisation needs no extra machinery. (4) Speed on wide data: pre-sorted, compressed column blocks (and the histogram method) make split search cache-efficient and parallel. The full comparison with LightGBM and CatBoost is in [XGBoost and LightGBM](xgboost_lightgbm.md).

**Q: What is GOSS in LightGBM and how much of its speed advantage over XGBoost does it actually explain?**
**Short:** GOSS keeps all large-gradient samples and subsamples small-gradient ones to scan fewer rows per round, but it is not LightGBM's default sampling strategy out of the box.
GOSS (Gradient-based One-Side Sampling) keeps every large-gradient sample and randomly subsamples the small-gradient ones, so each round scans far fewer rows. It keeps the top `a` fraction by |gradient| (`top_rate`, default 0.2) and randomly draws `b*N` more from the rest (`other_rate`, default 0.1), amplifying those survivors' weight by `(1-a)/b` so the gain statistics stay unbiased — roughly 30% of rows scanned per round. The critical caveat interviewers probe: **GOSS is not on by default.** LightGBM's default is `data_sample_strategy="bagging"`, so an out-of-the-box LGBMClassifier uses none of it, and the ~3s-vs-~10s CPU gap in the chart in section 5 has other causes. Binning and histogram subtraction are not among them, because XGBoost's `hist` method does both. Exclusive Feature Bundling cuts the work on sparse columns only. Leaf-wise growth needs fewer trees for the same loss, but it does not make a tree cheaper to build, so on dense columns the gap depends on the implementation, the settings and the machine. Enable GOSS explicitly with `data_sample_strategy="goss"` if you want it.

**Q: Your stacked model scores 0.95 AUC in cross-validation but 0.86 in production. What is the most likely bug, and how do you fix the pipeline?**
**Short:** The meta-learner was trained on base-model predictions for rows those models had already seen; generate out-of-fold predictions so every meta-feature comes from a model that never trained on that row.
The usual cause is in-sample meta-features. If the base models are trained on all training rows and then predict those same rows, high-capacity models return near-perfect, memorised predictions, and the meta-learner learns to trust signals that do not exist at test time, so cross-validation looks excellent and production does not. The fix is out-of-fold (OOF) prediction: split the training set into K folds, train each base model K times on K-1 folds, and predict only the held-out fold, so every row's meta-feature comes from a model that never saw it. At test time, use base models refitted on all training data (or average the K fold models). Then run the whole stack, OOF generation included, inside the outer cross-validation loop; tuning the meta-learner on the same folds that produced its features leaks again. Details are in [Stacking and Blending](stacking_and_blending.md).

**Q: When does soft voting outperform hard voting?**
**Short:** Soft voting averages predicted class probabilities before taking the argmax and beats hard voting's majority-vote rule whenever base models produce well-calibrated confidence scores.
Soft voting averages predicted class probabilities then takes the argmax; hard voting takes the majority class. Soft voting outperforms hard voting when models produce well-calibrated probabilities that convey confidence. If model A predicts class 1 with probability 0.99 while models B and C each predict class 0 with probability 0.51 (i.e. class 1 at 0.49), hard voting picks class 0 by 2 votes to 1, but soft voting averages the class-1 probabilities — (0.99 + 0.49 + 0.49)/3 = 0.657 > 0.5 — and picks class 1. Soft voting fails when models are poorly calibrated (e.g., naive Bayes with extreme probability estimates); in that case calibration (Platt scaling, isotonic regression) should precede soft voting.

**Q: What are the diminishing returns of adding more models to an ensemble?**
**Short:** Ensemble variance reduction follows rho*sigma^2 + (1-rho)*sigma^2/B, so most of the gain comes from the first 3-5 diverse models, with a correlated-error floor that more models cannot remove.
The variance reduction from averaging B models is σ^2*(ρ + (1-ρ)/B). Adding models reduces the second term but the floor ρ*σ^2 (from correlated errors) is not reducible. In practice: going from 1 to 3 diverse models yields most of the gain; 3 to 5 models gives modest additional gain; beyond 5 models with similar algorithms, improvement is marginal (typically < 0.1% AUC) while serving cost and maintenance complexity scale linearly. For stacking, the meta-learner's gains also plateau — a second stacking level typically adds 0.1-0.5% over the first; a third level is almost never worth it in production.

**Q: What is the difference between Random Forest and Extra Trees, and when is Extra Trees preferable?**
**Short:** Extra Trees picks split thresholds randomly instead of searching for the best one, trading a bit of bias for faster training and lower variance versus Random Forest.
Extra Trees (Extremely Randomized Trees) picks split thresholds at random instead of searching for the best one, which adds a little bias, further reduces variance, and trains faster than Random Forest. It also uses the whole dataset per tree by default rather than bootstrap samples. The extra randomness de-correlates the trees more aggressively, so Extra Trees can outperform RF on noisy, high-variance problems and trains faster because it skips the exhaustive threshold search. Prefer it when RF is overfitting or training too slowly; prefer RF when you need the best single-split quality per node.

**Q: What is the difference between bagging and pasting?**
**Short:** Bagging resamples training subsets with replacement, giving a free roughly 36.8% out-of-bag holdout, while pasting samples without replacement and has no automatic held-out fraction.
Bagging draws each model's training subset with replacement (bootstrap), while pasting samples without replacement. Bagging's bootstrap means each subset has ~63.2% unique rows plus duplicates, leaving ~36.8% out-of-bag for free validation, and crucially that 36.8% falls out automatically at any subset size. Pasting can also leave rows out — sample 70% without replacement and 30% is unseen — but the held-out fraction is now a knob you chose rather than a property of the resampling, and sklearn declines to compute it: `BaggingClassifier` raises "Out of bag estimation only available if bootstrap=True". Bagging generally gives slightly more diverse (less correlated) models due to resampling variety, so it is the more common default; pasting is used when data is plentiful and you want each model to see distinct rows.

**Q: What is the tradeoff between LightGBM's leaf-wise growth and XGBoost's level-wise growth?**
**Short:** LightGBM's leaf-wise growth splits the leaf with the highest gain and needs fewer trees but can overfit small data, while XGBoost's level-wise growth expands a full depth at a time for more balanced trees.
Leaf-wise growth (LightGBM) splits the leaf with the highest gain, reaching lower loss in fewer trees but overfitting small data; level-wise growth (XGBoost) expands a whole depth at once, which is more balanced. Leaf-wise can produce deep, unbalanced trees, so LightGBM controls complexity primarily with `num_leaves` and `min_child_samples` rather than `max_depth`. On large datasets leaf-wise usually reaches the same loss with fewer trees, although each tree is not cheaper to build; on small or noisy datasets cap `num_leaves` (e.g. 15–31) or it will overfit.

**Q: What is DART in XGBoost and when does it help?**
**Short:** DART randomly drops already-built trees when growing each new tree to prevent late trees from over-specializing on a narrow slice of residuals.
DART (Dropouts meet Multiple Additive Regression Trees) randomly drops a subset of already-built trees when computing each new tree, preventing later trees from over-specializing to the residuals of a few early trees. Standard GBDT suffers from "over-specialization" where trees added late in training only affect a handful of instances; DART's dropout spreads contribution more evenly across the ensemble. It can improve accuracy on some problems at the cost of slower convergence and an extra hyperparameter (`rate_drop`). Use it when a well-tuned GBDT plateaus and you suspect late trees are overfitting a narrow slice of the data.

**Q: A fraud model with 0.1% positives predicts all-negative. You set scale_pos_weight to 999 and now precision collapses. What went wrong, and how do you tune it?**
**Short:** Reweighting to the class ratio also inflates scores, so the default 0.5 threshold over-flags; tune the weight on PR-AUC, pick the threshold on validation data, and recalibrate if you need probabilities.
Setting scale_pos_weight to the negative-to-positive ratio (about 999 at a 0.1% positive rate) makes the minority class count as much as the majority in the gradient, which fixes the all-negative model but also shifts every predicted score upward. Left at the default 0.5 threshold, many legitimate rows now cross it, so precision falls. Treat the weight as a hyperparameter (the full ratio, its square root of about 32, or 1 with threshold tuning alone) and select on PR-AUC / average precision, not accuracy. Then choose the decision threshold on a validation set for the precision or recall the business needs, and recalibrate (isotonic or Platt) if downstream code reads the scores as probabilities. In sklearn ensembles the equivalent knob is `class_weight="balanced"` (or `"balanced_subsample"` for Random Forest). Do not stack full-strength reweighting on top of SMOTE resampling; that corrects the imbalance twice.

---

## 13. Best Practices

1. Always start with a strong single model (LightGBM with tuned hyperparameters) before building an ensemble — ensembling a weak baseline is wasteful.
2. Use OOB error for Random Forest validation instead of a separate hold-out when data is small.
3. Always use early stopping with XGBoost and LightGBM; never fix n_estimators without it.
4. For stacking, use LogisticRegression or Ridge as the meta-learner first — complex meta-learners overfit the meta-feature space.
5. Ensure base models use different algorithms, not just different hyperparameters, to maximise error diversity.
6. Track each base model's performance independently in production alongside the ensemble.
7. Use SHAP TreeSHAP for feature importance — it is model-agnostic across tree ensembles and consistent.
8. Calibrate probabilities before soft voting if models come from different families (XGBoost + SVM + naive Bayes).
9. Set n_estimators >= 300 for Random Forest in production; 100 is a documentation default, not a production recommendation.
10. In competitions, generate OOF predictions early (after your first solid base model) so you accumulate meta-features throughout the competition.

---

## 14. Case Study

**Scenario: Card-fraud detection with a stacked ensemble.** A payments processor scores 10M transactions/day, fraud rate ~0.1% (10k positives/day). A single model misses subtle fraud patterns, so three base learners trained on different feature views are stacked and combined by a logistic-regression meta-learner. The system must score each transaction in under 5ms inline with authorization.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    tx([Transaction features · 300+]) --> fa["Feature view A<br/>velocity / amount"]
    tx --> fb["Feature view B<br/>device / geo"]
    tx --> fc["Feature view C<br/>merchant / MCC"]
    fa --> xgbm["XGBoost"]
    fb --> lgbm["LightGBM"]
    fc --> rfm["Random Forest"]
    xgbm --> oof["Out-of-fold scores"]
    lgbm --> oof
    rfm --> oof
    oof --> meta["Meta-learner<br/>LogReg"]
    meta --> cal["Calibrated p(fraud)"]
    cal --> thr{{"Threshold @ 99% recall<br/>decline / step-up / approve"}}

    class tx,thr io
    class fa,fb,fc req
    class xgbm,lgbm,rfm train
    class oof mathOp
    class meta,cal base
```

AUC-ROC = 0.987, precision@99%recall = 0.43 (i.e. to catch 99% of fraud, 57% of flagged transactions are false positives, routed to step-up auth rather than hard decline). End-to-end inference < 5ms because trees are shallow (max_depth 6-8) and the meta-learner is a 3-feature dot product.

**What the formula is telling you.** `precision@99%recall = 0.43` says: "pick the threshold low enough to catch 99 out of every 100 frauds, and at that threshold fewer than half of everything you flag is actually fraud."

Precision and recall are two ratios over the same confusion matrix, and pinning one of them is what turns an abstract AUC into an operational decision.

| Symbol | What it is |
|--------|------------|
| recall = `TP / (TP + FN)` | Of all real fraud, what fraction did we catch. Pinned here at `0.99` |
| precision = `TP / (TP + FP)` | Of everything we flagged, what fraction was really fraud. Here `0.43` |
| `@99%recall` | "Slide the threshold until recall hits 0.99, then report precision there" |
| `TP` / `FP` / `FN` | Caught fraud / false alarms / missed fraud |
| AUC-ROC `0.987` | Averages over *all* thresholds. Says nothing about the one you ship |

**Walk one example.** One day of traffic: 10M transactions, 0.1% fraud rate:

```
  total transactions       10,000,000
  real fraud (0.1%)            10,000
  legitimate               9,990,000

  threshold set for 99% recall:
    TP = 0.99 x 10,000                     =    9,900   fraud caught
    FN = 10,000 - 9,900                    =      100   fraud missed
    flagged total = TP / precision
                  = 9,900 / 0.43           =   23,023   alerts raised
    FP = 23,023 - 9,900                    =   13,123   false alarms

  false-alarm share = 1 - 0.43 = 57% of every alert
  alert volume      = 23,023 / 10,000,000 = 0.23% of all traffic
```

The `23,023` is the number that actually decides the design. It is why the playbook routes flagged transactions to step-up auth instead of a hard decline: hard-declining 13,123 legitimate customers a day would cost far more than the 100 frauds you still miss. It also sizes the ops team — no human queue absorbs 23,023 items/day, so the step-up must be automated.

**Why `scale_pos_weight ≈ 1000` and not some tuned constant.** It is just the class ratio: `9,990,000 / 10,000 = 999`. Setting it there makes one fraud row contribute as much gradient as 999 legitimate rows, so the loss stops being dominated by the majority class. Leave it at the default `1` and the model discovers that predicting "not fraud" everywhere scores 99.9% accuracy — the exact failure shown in Pitfall 2 below.

**Out-of-fold stacking (the correct way to generate meta-features):**

```python
import numpy as np
from sklearn.model_selection import StratifiedKFold
from sklearn.base import clone

def oof_predictions(model, X: np.ndarray, y: np.ndarray,
                    n_splits: int = 5) -> np.ndarray:
    """Generate leak-free meta-features: each row scored by a model that
    never saw it during training."""
    oof = np.zeros(len(X))
    skf = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=0)
    for train_idx, val_idx in skf.split(X, y):
        m = clone(model)
        m.fit(X[train_idx], y[train_idx])
        oof[val_idx] = m.predict_proba(X[val_idx])[:, 1]
    return oof
```

**Building the stack with class imbalance handled:**

```python
import xgboost as xgb
import lightgbm as lgb
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
import numpy as np

def build_stack(X: np.ndarray, y: np.ndarray,
                views: dict[str, list[int]]) -> dict:
    """views maps each base learner to the column indices of its feature view."""
    pos_weight = (y == 0).sum() / (y == 1).sum()   # ~1000 for 0.1% fraud
    bases = {
        "xgb": xgb.XGBClassifier(max_depth=6, n_estimators=400,
                                 scale_pos_weight=pos_weight, eval_metric="aucpr"),
        "lgb": lgb.LGBMClassifier(num_leaves=63, n_estimators=400,
                                  class_weight="balanced"),
        "rf":  RandomForestClassifier(n_estimators=300, max_depth=12,
                                      class_weight="balanced_subsample", n_jobs=-1),
    }
    # leak-free meta-features
    meta_X = np.column_stack([oof_predictions(m, X[:, views[name]], y)
                              for name, m in bases.items()])
    # no class weights here: log loss at the true base rate maps the inflated
    # base scores back to a calibrated p(fraud)
    meta = LogisticRegression().fit(meta_X, y)
    # refit base models on ALL data for inference
    for name, m in bases.items():
        m.fit(X[:, views[name]], y)
    return {"bases": bases, "meta": meta, "views": views}
```

**Pitfall 1 — Data leakage in stacking.** The classic bug: train base models on the full set, then train the meta-learner on predictions from those same models. The meta-features are then over-optimistic because each base model has memorized its own training rows.

```python
# BROKEN: base model scores its own training data -> leak, inflated CV
xgb_model.fit(X_train, y_train)
meta_X = xgb_model.predict_proba(X_train)[:, 1]   # same rows it trained on
meta.fit(meta_X, y_train)                          # learns from leaked signal

# FIX: out-of-fold predictions (each row scored by a fold that excluded it)
meta_X = oof_predictions(xgb_model, X_train, y_train)
meta.fit(meta_X, y_train)
```

**Pitfall 2 — Ignoring class imbalance.** Training base models without reweighting on a 0.1% positive rate produces a model that predicts "not fraud" for everything and still gets 99.9% accuracy.

```python
# BROKEN: default objective optimizes accuracy -> predicts all-negative
model = xgb.XGBClassifier()
model.fit(X, y)   # recall on fraud ~ 0

# FIX: scale_pos_weight (XGBoost), class_weight (sklearn), or SMOTE on train fold
model = xgb.XGBClassifier(scale_pos_weight=(y == 0).sum() / (y == 1).sum(),
                          eval_metric="aucpr")
```

**Pitfall 3 — Overfitting the ensemble to the validation set.** Repeatedly tuning base/meta hyperparameters against the same validation split makes the ensemble look better than it is in production.

```python
# BROKEN: select base-model weights by maximizing AUC on the SAME val set
#         used for early stopping -> optimistic, fails in production

# FIX: nested CV. Inner loop tunes hyperparameters, outer untouched fold
#      estimates honest generalization; final test set is touched once.
from sklearn.model_selection import cross_val_score
honest = cross_val_score(estimator, X, y, cv=outer_cv, scoring="average_precision")
```

**Interview Q&A:**

**Why stack diverse base models instead of one tuned XGBoost?** Diversity is the source of ensemble gains: errors that are uncorrelated across models cancel when combined. XGBoost, LightGBM, and Random Forest split features differently and trained on different views, so their mistakes differ. If all three made identical predictions, the meta-learner would add nothing.

**Why use out-of-fold predictions for the meta-learner?** To prevent leakage. If the meta-learner trains on base-model scores of rows those base models already saw, it learns from over-confident, memorized predictions that will not be available at inference time, so its weights are miscalibrated. OOF predictions simulate the inference condition where the base model has never seen the row.

**Why is precision@99%recall the chosen metric, not accuracy or plain AUC?** Fraud is a 0.1% positive problem where accuracy is meaningless (predict all-negative for 99.9%). The business cost is asymmetric: missing fraud is far worse than a false alarm, so the operating point is pinned at 99% recall and precision there measures the false-alarm burden the ops team must absorb.

**What is the difference between bagging, boosting, and stacking?** Bagging (Random Forest) trains independent models on bootstrap samples and averages to reduce variance. Boosting (XGBoost, LightGBM) trains models sequentially, each correcting the prior's residuals, reducing bias. Stacking trains a meta-model to learn the best combination of heterogeneous base learners. They are complementary and here all three appear.

**Why a simple logistic regression as the meta-learner rather than another boosted tree?** A linear meta-learner over a handful of base scores has low variance, is hard to overfit, is fully interpretable (the weights show each base model's contribution), and infers in microseconds. A complex meta-learner over only 3 inputs invites overfitting and adds latency for no accuracy gain.

**How would you keep the ensemble effective as fraud patterns evolve?** Monitor PR-AUC on labeled chargebacks (which arrive with weeks of lag), watch feature PSI for input drift, and retrain base models on a rolling window. Because fraudsters adapt, schedule frequent retraining and keep a champion/challenger setup so a new ensemble must beat the incumbent on held-out recent data before promotion.

**Pitfall — Feature importance from XGBoost used to prune features causes silent model degradation.**

```python
# BROKEN: pruning features with importance < 0.01 removes redundant-but-protective features
# Feature "account_age_days" has low split importance (rarely used in trees)
# but is a strong interaction term with "transaction_velocity"
import xgboost as xgb

booster = xgb.train(params, dtrain)
scores = booster.get_fscore()  # raw split COUNTS, not a normalised 0-1 score
total = sum(scores.values())
keep = [f for f, s in scores.items() if s / total >= 0.01]  # normalise before thresholding
# Removes account_age_days → model loses fraud-ring detection ability
# AUC drops from 0.987 → 0.961 silently (no error thrown)

# FIX: use SHAP values for feature importance — captures interaction effects
import shap
explainer = shap.TreeExplainer(booster)
shap_values = explainer.shap_values(X_val)
shap_importance = np.abs(shap_values).mean(0)  # mean |SHAP| per feature
# account_age_days: SHAP importance 0.082 → NOT pruned
```

**How does gradient boosting differ from bagging (Random Forest) in bias-variance trade-off?** Bagging (Random Forest) builds many independent high-variance, low-bias trees and averages them — reducing variance while keeping bias low. Each tree is trained on a bootstrap sample independently. Gradient boosting builds trees sequentially, each tree fitted to the residual error of the previous ensemble — reducing bias iteratively. Boosting can overfit if too many rounds are used; bagging is intrinsically regularized by averaging. In practice: gradient boosting (XGBoost/LightGBM) achieves lower test error on most tabular tasks; Random Forest is more robust to hyperparameter choices and rarely overfits.

**When does stacking outperform any individual base learner, and when does it fail?** Stacking (meta-learning) wins when base learners have diverse error patterns — one model excels on dense regions, another on sparse/tail regions. The meta-learner combines them optimally. Stacking fails when: (1) base learners are correlated (same architecture, similar hyperparameters — their errors coincide); (2) the meta-learner overfits (too few out-of-fold samples, too many base learners); (3) training set is too small (< 10k rows) to reliably learn the meta-learner. Best practice: out-of-fold predictions for training the meta-learner (never train and predict on the same fold) and use a simple meta-learner (linear regression, ridge) to prevent overfitting.

**How do you decide how many trees to use in a gradient-boosted ensemble?** Use early stopping: hold out 10-20% of training data as a validation set and monitor validation loss after each tree. Stop when validation loss stops improving for N consecutive rounds (n_rounds patience = 50 is common). The optimal number of trees is training-data-dependent — more data generally needs more trees to capture patterns. In LightGBM: `early_stopping_rounds=50` with `valid_sets=[val_data]` automates this. Never set `n_estimators` as a fixed value without early stopping — you risk underfitting (too few trees) or overfitting (too many, validation loss rises).
