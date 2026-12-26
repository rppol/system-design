# Model Evaluation and Selection

## 1. Concept Overview

Model evaluation measures how well a trained model generalizes to unseen data. Model selection chooses among competing algorithms and hyperparameter configurations. Together they answer: "is this model good enough to deploy, and which version should we ship?"

Core topics:
- **Cross-validation**: estimate generalization error without using the test set; k-fold, stratified, time series, and group variants
- **Classification metrics**: accuracy, precision, recall, F1, AUC-ROC, AUC-PR — each optimizes for a different error cost
- **Regression metrics**: MAE, MSE, RMSE, MAPE, R^2 — sensitivity to outliers and interpretability vary
- **Calibration**: how well predicted probabilities reflect true likelihoods; critical for decision-making
- **Bias-variance tradeoff**: diagnosing underfitting vs overfitting
- **Hyperparameter tuning**: GridSearchCV, RandomizedSearchCV, Bayesian optimization (Optuna)
- **Statistical model comparison**: determining whether one model is significantly better than another

Turning these evaluations into release gates with versioned eval sets is covered in [Evaluation Gates and Eval Sets](../../mlops/evaluation_gates_and_eval_sets/evaluation_gates_and_eval_sets.md).

---

## 2. Intuition

One-line analogy: evaluating a model on training data is like grading yourself on a test you wrote — you already know the answers. Cross-validation is like taking five different exams from the same syllabus, written by others.

Mental model:
- CV score = estimate of what you will see in production (with uncertainty)
- AUC-ROC = "how well does the model rank positives above negatives?"
- Calibration = "when the model says 80% probability, does it happen 80% of the time?"
- Hyperparameter tuning = searching for the best regularization dial setting

Why it matters: a model evaluated carelessly produces inflated metrics that collapse in production. Metric choice shapes what behavior gets optimized — precision-focused model behavior differs dramatically from recall-focused, even with identical AUC.

Key insight: the test set must remain completely unseen until final evaluation. Any decision that uses the test set — including metric-based model selection — converts it into a validation set and requires a separate held-out set for unbiased final reporting.

---

## 3. Core Principles

1. **Train / validation / test split hierarchy**: train for learning, validation (CV) for model selection, test for final unbiased estimate. Never loop back from test to training decisions.
2. **Stratify for imbalanced classes**: random k-fold on an imbalanced dataset may produce folds with no positive examples. `StratifiedKFold` ensures each fold has the same class distribution as the original.
3. **Temporal data requires temporal splits**: random splits on time-series data allow future information to leak into training (a row from day 100 trains on features from day 200). Use `TimeSeriesSplit`.
4. **Metric must match the business objective**: a spam filter prioritizes recall (catch all spam) over precision (occasional false positives acceptable). A fraud block system may prioritize precision (blocking a legitimate transaction is costly).
5. **Probability calibration is separate from discrimination**: a model can rank examples perfectly (AUC-ROC = 0.95) but output poorly calibrated probabilities (model says 90% for events that actually happen 60% of the time). Both matter for decision thresholds.

**Principle 2 in numbers — how often a random fold has no positives.** Take 500 rows with 5 positives (1%) and plain 5-fold `KFold(shuffle=True)`, 100 rows per fold. A given fold misses every positive with the hypergeometric probability:

```
P(fold has 0 positives) = (400/500) x (399/499) x (398/498) x (397/497) x (396/496) = 0.326
P(at least one of the 5 folds has 0 positives) ~ 0.96   (Monte Carlo, 400,000 shuffles)
```

So on 96% of random splits at least one validation fold contains no positives, its ROC-AUC is undefined, and the other folds share the 5 positives among them, so per-fold recall moves in steps of 33 to 100 points. `StratifiedKFold` puts exactly one positive in each fold here; at this size the real fix is more positives or repeated stratified CV, because one positive per fold is still a noisy estimate.

---

## 4. Types / Architectures / Strategies

### Cross-Validation Variants

| Variant              | Use when                                        | Leakage risk |
|----------------------|-------------------------------------------------|--------------|
| K-Fold               | IID data, balanced classes                      | None         |
| Stratified K-Fold    | Imbalanced classes, classification              | None         |
| TimeSeriesSplit      | Temporal data (financial, sensor, clickstream)  | None         |
| Group K-Fold         | Groups must not span folds (patients, users)    | None         |
| Leave-One-Out (LOO)  | Very small n (< 200), expensive to compute      | None         |
| Purged K-Fold        | Finance: embargo period between train and val   | None         |
| Repeated K-Fold      | Reduce variance in CV estimate                  | None         |

### Classification Metrics

| Metric     | Formula                           | Best for                             |
|------------|-----------------------------------|--------------------------------------|
| Accuracy   | (TP+TN) / N                       | Balanced classes only                |
| Precision  | TP / (TP + FP)                    | Minimize false positives             |
| Recall     | TP / (TP + FN)                    | Minimize false negatives             |
| F1         | 2 * P * R / (P + R)               | Balance precision-recall             |
| F-beta     | (1+b^2) * P * R / (b^2*P + R)    | Weight recall b times over precision |
| AUC-ROC    | P(score(pos) > score(neg))        | Balanced to moderately imbalanced    |
| AUC-PR     | Area under precision-recall curve | Highly imbalanced (< 5% positives)   |
| MCC        | Matthews Correlation Coefficient  | Imbalanced, all 4 cells of CM matter |

**In plain terms.** "Precision asks *of everything I flagged, how much was actually right*; recall asks *of everything that was really out there, how much did I catch*; F1 is the one number that refuses to let you cheat at either."

The two questions look symmetric but have completely different denominators, and that is the whole source of confusion. Precision divides by what the **model** claimed; recall divides by what **reality** contained. You can max out either one alone — flag one certain case (precision 1.0) or flag everybody (recall 1.0) — which is why neither is ever reported by itself.

| Symbol | What it is |
|--------|------------|
| `TP` | True positive — model said yes, reality said yes. The hits |
| `FP` | False positive — model said yes, reality said no. The false alarms |
| `FN` | False negative — model said no, reality said yes. The misses |
| `TN` | True negative — both said no. Usually the overwhelming majority, and usually irrelevant |
| `TP + FP` | Everything the model flagged. Precision's denominator |
| `TP + FN` | Everything that was truly positive. Recall's denominator |
| `b` (beta) | How many times more you care about recall than precision. `b = 2` weights recall `b^2 = 4x` |

**Walk one example.** The cancer-screening model from Section 7 (recall 0.94, precision 0.61), applied to 10,000 screened patients of whom 200 genuinely have cancer:

```
                    predicted YES      predicted NO
  actually YES    TP =    188        FN =     12      200 real cancers
  actually NO     FP =    120        TN =   9680     9800 healthy people

  precision = TP / (TP + FP) = 188 / 308  = 0.6104
              "of the 308 people I sent for biopsy, 188 really had cancer"

  recall    = TP / (TP + FN) = 188 / 200  = 0.9400
              "of the 200 real cancers, I caught 188 and missed 12"

  F1 = 2 x P x R / (P + R)
     = 2 x 0.6104 x 0.9400 / (0.6104 + 0.9400) = 1.1476 / 1.5504 = 0.7402

  F2 = 5 x P x R / (4 x P + R)                 <- beta = 2, recall weighted 4x
     = 5 x 0.6104 x 0.9400 / (2.4416 + 0.9400) = 2.8689 / 3.3816 = 0.8484

  accuracy = (188 + 9680) / 10000 = 0.9868     <- looks superb, says nothing
```

Note what accuracy did: 0.9868, almost entirely earned by the 9,680 healthy people correctly left alone. A model that predicts "no cancer" for every single patient scores 0.9800. The real model's entire contribution is that 0.68-point gap — which is exactly the trap in Pitfall 3, and why F2 (0.8484, recall-weighted) is the CV objective the team actually optimized.

**Why F1 is a harmonic mean and not a plain average.** The harmonic mean is dragged down by the smaller of the two numbers instead of splitting the difference, so a model cannot buy a good F1 by being brilliant at one side and useless at the other:

```
                       precision   recall   arithmetic mean   F1 (harmonic)
  balanced model         0.7000    0.7000       0.7000           0.7000
  lopsided model         0.9000    0.1000       0.5000           0.1800
  screening model        0.6104    0.9400       0.7752           0.7402

  F1(0.90, 0.10) = 2 x 0.90 x 0.10 / (0.90 + 0.10) = 0.18 / 1.00 = 0.18
```

The lopsided model flags almost nothing but is right when it does — 90% precision, 10% recall. The arithmetic mean rewards it with a respectable-sounding 0.50. F1 answers 0.18, roughly "as good as a model that is 18% right at both", which is the honest reading. When precision and recall are equal the two means coincide (0.70 for both), so the harmonic mean only ever costs you something when the model is imbalanced — which is precisely when you want to be told.

### Regression Metrics

| Metric | Formula                    | Outlier sensitivity | Interpretable |
|--------|----------------------------|---------------------|---------------|
| MAE    | mean(|y - y_hat|)          | Low                 | Yes (same units as y) |
| MSE    | mean((y - y_hat)^2)        | High                | No (squared units) |
| RMSE   | sqrt(MSE)                  | High                | Yes (same units as y) |
| MAPE   | mean(|y - y_hat| / |y|)*100| Low                 | Yes (percentage) |
| R^2    | 1 - SS_res / SS_tot        | Moderate            | Relative (0–1 for well-fit) |

### Hyperparameter Tuning

| Method             | Strategy                            | When to use                        |
|--------------------|-------------------------------------|------------------------------------|
| GridSearchCV       | Exhaustive grid search              | Small param grid (< 30 combos)     |
| RandomizedSearchCV | Random sampling from distributions  | Larger grids; budget set by you     |
| Optuna (TPE)       | Bayesian / Tree-structured Parzen   | Large grids, expensive models      |
| Hyperopt           | Bayesian (TPE, ATPE)                | Similar to Optuna                  |
| BOHB               | Bandit + Bayesian                   | Very expensive models (neural)     |

<!-- clip random-draws-try-more-values-than-a-grid -->

---

## 5. Architecture Diagrams

### Train / Validation / Test Hierarchy

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    D(["Full labeled dataset"]) --> TP["80% Training pool"]
    D --> TS["20% Test set\nLOCKED — touch once at the end"]
    TP --> CV["5-fold cross-validation\nrotate the validation fold"]
    CV --> MS["mean CV score\nmodel-selection criterion"]
    MS --> RT["Retrain best model\non the full 80%"]
    RT --> EV["Evaluate once\non the 20% test set"]
    TS -.->|"unlocked only here"| EV
    EV --> FM(["Final reported metric"])

    class D,FM io
    class TS frozen
    class TP,CV,RT train
    class MS mathOp
    class EV mathOp
```

The 20% test set (purple, locked) stays untouched until the single final evaluation; every model-selection decision runs off the mean CV score, so the test estimate remains unbiased.

```
5-fold rotation — each row validates on a different slice (T = train, V = validate):

  fold 1:  T  T  T  T  V     validate on slice 5, train on 1-4
  fold 2:  T  T  T  V  T     validate on slice 4, train on 1-3,5
  fold 3:  T  T  V  T  T
  fold 4:  T  V  T  T  T
  fold 5:  V  T  T  T  T     every fold uses a fresh validation slice
```

**The idea behind it.** "Do not trust one train/test split — split five different ways, score five times, and report both where the scores landed *and* how far apart they were."

The spread is the half of the result everyone forgets. `cross_val_score` returns five numbers and the code in Section 6 deliberately prints `mean +/- std`, because a mean without its standard deviation cannot tell you whether a 0.01 improvement over a baseline is a real gain or fold noise.

| Symbol | What it is |
|--------|------------|
| `k` | Number of folds. Every row above is one fold; `k = 5` means 5 fits and 5 scores |
| `s_i` | The score from fold `i` — the model trained on `k-1` slices, scored on the held-out one |
| `mean` | `(1/k) * sum(s_i)`. The point estimate you would quote as "the model's AUC" |
| `std` | Spread of the `s_i` around that mean. How much the answer depends on which rows you held out |
| `n_splits * 1 fit` | The cost: `k` full model trainings, which is why LOO (`k = n`) is unaffordable |

**Walk one example.** Two candidate models, both averaging about 0.80 AUC across 5 folds:

```
                    fold1   fold2   fold3   fold4   fold5    mean     std
  model A           0.83    0.79    0.85    0.71    0.82     0.800   0.0490
  model B           0.81    0.80    0.82    0.80    0.81     0.808   0.0075

  model A mean = (0.83 + 0.79 + 0.85 + 0.71 + 0.82) / 5 = 4.00 / 5 = 0.800
  model A std  = sqrt( mean of squared deviations )     = 0.0490

  roughly-95% band (mean +/- 2 std):
    model A -> 0.800 +/- 0.098  ->  [0.702, 0.898]    <- an 0.20-wide answer
    model B -> 0.808 +/- 0.015  ->  [0.793, 0.823]    <- an 0.03-wide answer
```

Report only the means and model B wins by 0.008 — a rounding error. Report the spreads and the picture inverts: model B is the trustworthy one not because it scored higher but because it scored *consistently*. Model A's fold 4 came in at 0.71 while fold 3 hit 0.85; that 0.14 swing means one unlucky slice of data can move the headline number more than most modelling improvements ever will.

**What a wide std is actually telling you.** It is a warning that the point estimate is fragile, and it usually has a diagnosable cause: too few rows (each fold's validation slice is tiny, so scores bounce), a heavily imbalanced target where one fold caught few positives (fix with `StratifiedKFold`), or genuine heterogeneity — a group, region, or time period that behaves differently and lands wholly inside one fold (fix with `GroupKFold` or `TimeSeriesSplit`). If the std stays wide after stratification, use `RepeatedStratifiedKFold`: 5 folds x 3 repeats gives 15 scores whose mean is a far steadier estimate, at 3x the compute. And never declare a winner on a gap smaller than the folds' own spread — that is what the paired t-test in Section 6 formalizes.

### k-Fold and Nested Cross-Validation

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    IN(["Training data"]) --> OUT{"Outer loop\nk_outer folds"}
    OUT --> OTr["Outer-train\nk-1 folds"]
    OUT --> OTe["Outer-test\n1 fold — held out"]
    OTr --> INN{"Inner loop\nk_inner folds"}
    INN --> HP["Search hyperparameters\nGrid / Optuna"]
    HP --> BP["Best params\nby inner CV score"]
    BP --> RF["Refit on the\nfull outer-train"]
    RF --> SC["Score once on\nthe outer-test"]
    OTe -.->|"revealed once per outer fold"| SC
    SC --> AGG(["Mean outer score\nunbiased generalization estimate"])

    class IN,AGG io
    class OUT,INN req
    class OTr,HP,RF train
    class OTe frozen
    class BP mathOp
    class SC mathOp
```

Nested CV separates tuning from evaluation: the inner loop picks hyperparameters while the outer test fold is scored exactly once, so the reported number is not inflated by reusing the selection data — the trap behind Pitfall 2.

### TimeSeriesSplit (No Future Leakage)

```
Time:  t1 --- t2 --- t3 --- t4 --- t5 --- t6 --- t7 --- t8

TimeSeriesSplit(n_splits=3) on 8 rows -> test_size = 8 // (3+1) = 2:

Split 1:  [Train: t1-t2]           [Val: t3-t4]
Split 2:  [Train: t1-t4]           [Val: t5-t6]
Split 3:  [Train: t1-t6]           [Val: t7-t8]
          train grows, validation stays a fixed-size block just after it

With gap=1 (gap counts SAMPLES, not days/seconds):

Split 3:  [Train: t1-t5]  [skip t6]  [Val: t7-t8]

NEVER: [Train: t1, t3, t5, t7]  [Val: t2, t4, t6, t8]  <-- future data in train
```

Random k-fold leaks future rows into training; TimeSeriesSplit always trains on the past and validates on the future, which is why the financial example's CV AUC falls from an optimistic 0.79 to a realistic 0.61 (live was 0.59).

### ROC and Precision-Recall Curves

```mermaid
xychart-beta
    title "ROC Curve — TPR vs FPR"
    x-axis "False Positive Rate" 0 --> 1
    y-axis "True Positive Rate" 0 --> 1
    line "model" [0, 0.45, 0.65, 0.78, 0.86, 0.91, 0.94, 0.96, 0.98, 0.99, 1.0]
    line "random baseline" [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
```

The upper curve is the model; the straight diagonal is the random baseline (AUC-ROC = 0.5). AUC-ROC is the area under the model curve — the probability it ranks a random positive above a random negative — and the curve bowing toward the top-left is what a high AUC looks like.

```mermaid
xychart-beta
    title "Precision-Recall Curve (5% positive prevalence)"
    x-axis "Recall" 0 --> 1
    y-axis "Precision" 0 --> 1
    line "model" [1.0, 0.97, 0.93, 0.88, 0.82, 0.75, 0.66, 0.55, 0.42, 0.25, 0.05]
    line "prevalence baseline" [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05]
```

Precision starts near 1.0 and decays toward the positive prevalence (the flat line at 0.05). The model curve staying high as recall grows is exactly what a large AUC-PR measures — the reason AUC-PR is preferred over AUC-ROC below 5% positives.

**What this actually says.** "AUC-ROC is the probability that, if you pick one random positive and one random negative, the model scores the positive higher. AUC-PR is the fraction of what the model flags that is actually positive, averaged across every recall level you might operate at."

That first sentence is the definition worth memorizing — `P(score(pos) > score(neg))` in the metrics table is literally a probability about a ranking contest, not an abstract area (with tied scores contributing 0.5 each). AUC-PR is *not* a probability: it is a recall-weighted mean of precisions. It also explains both numbers' baselines: coin-flip ranking wins half its contests, so random AUC-ROC = 0.50, while a random flagger is right at the base rate, so random AUC-PR = prevalence.

| Symbol | What it is |
|--------|------------|
| `TPR` (recall) | `TP / (TP + FN)`. Of the real positives, the fraction caught. ROC's y-axis |
| `FPR` | `FP / (FP + TN)`. Of the real negatives, the fraction falsely flagged. ROC's x-axis |
| `precision` | `TP / (TP + FP)`. Of what was flagged, the fraction that was right. PR's y-axis |
| `AUC-ROC` | Area under TPR-vs-FPR. Equals `P(pos > neg) + 0.5 * P(pos = neg)` — ties split the credit |
| `AUC-PR` | Summarizes precision-vs-recall. sklearn's `average_precision_score` = `sum (R_n - R_{n-1}) * P_n`, a step-wise weighted mean of precisions — not the trapezoidal area `auc(recall, precision)`, which interpolates optimistically |
| baseline `0.5` | A coin flip wins half its ranking contests, so random AUC-ROC is always 0.50 |
| baseline `prevalence` | Random flagging is right at the base rate, so random AUC-PR is the positive rate |

**Walk one example.** A deliberately imbalanced set — 1,000 negatives and 10 positives (prevalence 0.99%) — scored by a model that genuinely does rank positives higher, then read both ways:

```
  setup (one numpy draw, scored with sklearn; with only 10 positives the
  sampled AUC swings widely around its 0.82 population value):
    negatives ~ Normal(0.0, 1), n = 1000
    positives ~ Normal(1.3, 1), n =   10
    roc_auc_score          -> 0.9076        <- "impressive"
    average_precision_score-> 0.1029        <- dismal
    AUC-PR random baseline  = 10 / 1010 = 0.0099

  the same model read at four operating points:

    recall    TP    FP     precision = TP/(TP+FP)    FPR = FP/1000
    0.30       3     23        0.1154                   0.023
    0.50       5     41        0.1087                   0.041
    0.80       8     45        0.1509                   0.045
    0.90       9    205        0.0421                   0.205
    1.00      10    466        0.0210                   0.466
```

Look at the 0.90-recall row. To catch 9 of the 10 positives the model drags in **205 false alarms** — a queue that is 95.8% junk. FPR barely notices: 205 / 1000 = 0.205, still deep in the good region of the ROC curve, because ROC divides those 205 errors by the 1,000 negatives it has in abundance. Precision divides the same 205 by the 214 things flagged, and collapses to 0.0421.

**Why the denominators decide everything.** ROC-AUC's x-axis has `TN` in its denominator, and under imbalance `TN` is enormous. Adding 200 false positives to a pool of 1,000 negatives moves FPR by 0.20; adding them to a pool of 100,000 negatives moves it by 0.002 — invisible on the curve, while the human reviewing the alert queue drowns. Precision never touches `TN` at all, so it feels every false positive at full weight. That is the entire argument in one line:

```
  AUC-ROC = 0.9076   vs random 0.5000   ->  1.8x better than chance
  AUC-PR  = 0.1029   vs random 0.0099   -> 10.4x better than chance

  Same model, same scores. ROC flatters it; PR shows the alert queue you must staff.
```

Both readings are mathematically correct — the model really does win 91% of its ranking contests. But 89.7% of what it flags at useful recall is wrong, and only AUC-PR says so. This is exactly the fraud case in Section 7, where Model A and Model B looked 0.02 apart on AUC-ROC (0.96 vs 0.94) and 0.31 apart on AUC-PR (0.72 vs 0.41), and the AUC-PR ranking was the one that held up in production.

<!-- clip false-alarms-crush-precision-barely-move-roc -->

### Precision / Recall vs Decision Threshold

```mermaid
xychart-beta
    title "Precision and Recall vs Decision Threshold"
    x-axis "Decision threshold" 0 --> 1
    y-axis "Precision / Recall" 0 --> 1
    line "precision" [0.10, 0.20, 0.34, 0.48, 0.60, 0.71, 0.80, 0.87, 0.93, 0.97, 1.0]
    line "recall" [1.0, 0.99, 0.97, 0.93, 0.88, 0.80, 0.68, 0.53, 0.36, 0.18, 0.0]
```

The rising line is precision, the falling line is recall: raising the threshold trades recall away for precision. To meet the case study's regulatory 90%-recall constraint you slide left to a low threshold and read off the precision there — exactly how the loan-default operating point is chosen.

<!-- clip alert-bar-moves-precision-recall -->

### Bias-Variance Tradeoff

```mermaid
xychart-beta
    title "Bias-Variance Tradeoff — Error vs Model Complexity"
    x-axis "Model complexity: simple to complex" 1 --> 10
    y-axis "Error" 0 --> 1
    line "bias" [0.80, 0.55, 0.38, 0.26, 0.18, 0.13, 0.10, 0.08, 0.07, 0.06]
    line "variance" [0.05, 0.07, 0.10, 0.14, 0.20, 0.28, 0.38, 0.50, 0.64, 0.80]
    line "total error" [0.90, 0.67, 0.53, 0.45, 0.43, 0.46, 0.53, 0.63, 0.76, 0.91]
```

Bias (the falling line) shrinks and variance (the rising line) grows with complexity, so total error (the U-shaped line) bottoms out at moderate complexity. A low training and low CV score together sit on the left (underfit, high bias); a high training but low CV score sits on the right (overfit, high variance).

**Read it like this.** "Your total error is three things added together: how wrong your model's *shape* is, how much your answer *wobbles* depending on which data you trained on, and noise nobody can ever remove — and only the first two respond to complexity, in opposite directions."

The decomposition is `total error = bias^2 + variance + irreducible noise`. It matters because it turns "the model is bad" into a diagnosis with two different prescriptions: high bias needs a *more* expressive model, high variance needs *less*, and doing the wrong one makes things worse.

| Symbol | What it is |
|--------|------------|
| `bias^2` | Error from the model being too simple to represent the truth. A straight line fitting a curve |
| `variance` | Error from sensitivity to the training sample. Retrain on different rows, get a different model |
| `irreducible noise` | Error nothing can fix — label noise, missing causal features, genuine randomness |
| `total error` | The sum. The only one you can actually measure, via a held-out set or CV |
| complexity | Tree depth, polynomial degree, `n_estimators`, layer count — whatever knob adds capacity |

**Walk one example.** The three curves plotted above, at every complexity setting from 1 (a constant) to 10 (an unpruned deep model):

```
  complexity   bias^2   variance   noise   total = bias^2 + variance + noise
       1        0.80      0.05      0.05    0.90     underfit -- model too rigid
       2        0.55      0.07      0.05    0.67
       3        0.38      0.10      0.05    0.53
       4        0.26      0.14      0.05    0.45
       5        0.18      0.20      0.05    0.43   <- MINIMUM: the sweet spot
       6        0.13      0.28      0.05    0.46
       7        0.10      0.38      0.05    0.53
       8        0.08      0.50      0.05    0.63
       9        0.07      0.64      0.05    0.76
      10        0.06      0.80      0.05    0.91     overfit -- memorizing noise

  check at complexity 5:  0.18 + 0.20 + 0.05 = 0.43
  check at complexity 10: 0.06 + 0.80 + 0.05 = 0.91
```

Complexity 1 and complexity 10 score almost identically (0.90 vs 0.91) for opposite reasons — one is too dumb to fit, the other has memorized the training rows. A single error number cannot tell them apart, which is why you compare *training* score against *CV* score: both low means you are at complexity 1, training-high-but-CV-low means complexity 10.

<!-- clip refit-on-new-samples-and-the-curves-wobble -->

**Why the irreducible term exists and why it is the useful one.** It never moves — 0.05 in every row — so it sets a floor no amount of modelling can cross. Going from complexity 5 to complexity 10 bought a bias^2 reduction of 0.12 and paid 0.60 in variance, a terrible trade; and even a perfect model would still score 0.05. Knowing that floor is what stops a team burning a quarter chasing an error target that the data itself forbids. Practically, you estimate it as the residual error of your best-ever model or of a human annotator, and the gap between your current error and that floor is the only headroom actually on the table.

### Reliability Diagram (Calibration)

```mermaid
xychart-beta
    title "Reliability Diagram — Calibration"
    x-axis "Mean predicted probability" 0 --> 1
    y-axis "Observed frequency" 0 --> 1
    line "perfect calibration" [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
    line "overconfident model" [0.03, 0.11, 0.19, 0.27, 0.35, 0.43, 0.50, 0.55, 0.58, 0.60, 0.62]
```

The diagonal is perfect calibration; the lower curve is an overconfident model — where it predicts 0.9 the event actually occurs only ~0.6 of the time (the churn-model failure in Pitfall 4). The vertical gap between the two lines is the calibration error that Platt scaling or isotonic regression removes.

**Put simply.** "Round up every case where the model said 70% and check: did roughly 70 out of every 100 of them actually happen? Calibration is that check, repeated at every confidence level."

A reliability diagram is nothing more than that check drawn as a plot — bucket the predictions, put the bucket's average prediction on the x-axis and the bucket's observed positive rate on the y-axis. Perfect honesty is the diagonal. Below it means overconfident, above means underconfident. Note this is entirely separate from ranking skill: a model can have AUC-ROC 0.95 and still be wildly overconfident, because AUC only cares about order and calibration only cares about the numbers.

| Symbol | What it is |
|--------|------------|
| `bin b` | A bucket of predictions, e.g. everything the model scored between 0.8 and 1.0 |
| `p_b` | Mean predicted probability inside bin `b` — the model's claimed confidence. The x-axis |
| `o_b` | Observed fraction that were actually positive inside bin `b` — reality. The y-axis |
| `n_b` | How many predictions fell in bin `b`. The weight; a huge gap in a tiny bin barely matters |
| `\|p_b - o_b\|` | The vertical gap in the diagram. Per-bin calibration error |
| `ECE` | Expected Calibration Error = `sum over bins of (n_b / N) * \|p_b - o_b\|`. Size-weighted average gap |
| `Brier` | `mean((p_i - y_i)^2)` over individual rows, `y_i` in {0,1}. 0 = perfect, 0.25 = always guessing 0.5 |

**Walk one example.** The churn model from Pitfall 4, on a 10,000-row held-out set, bucketed into five bins:

```
  bin   p_b     o_b     n_b     |p_b - o_b|    weight n_b/N    contribution
  0.1   0.10    0.11    4000        0.01          0.40           0.00400
  0.3   0.30    0.27    2500        0.03          0.25           0.00750
  0.5   0.50    0.43    1800        0.07          0.18           0.01260
  0.7   0.70    0.55    1200        0.15          0.12           0.01800
  0.9   0.90    0.60     500        0.30          0.05           0.01500
                       ------                                   -------
                        10000                            ECE  =  0.0571

  Brier = sum over bins of n_b * [ o_b*(1 - p_b)^2 + (1 - o_b)*p_b^2 ] / N
        = 0.1826

  Murphy decomposition:  Brier = reliability - resolution + uncertainty
    reliability  = sum n_b*(p_b - o_b)^2 / N                      = 0.00835
    base rate    = sum n_b*o_b / N = 2849 / 10000                 = 0.28490
    uncertainty  = base*(1 - base) = 0.2849 * 0.7151              = 0.20373
    resolution   = sum n_b*(o_b - base)^2 / N                     = 0.02948
    check: 0.00835 - 0.02948 + 0.20373 = 0.18260                  <- matches

  Brier of the SAME model after perfect recalibration (predict o_b in bin b)
    = sum n_b * o_b*(1 - o_b) / N = 0.1743   <- Brier minus the reliability term
```

Read the 0.5 row against Pitfall 4: marketing set the retention-offer threshold at 0.5, and of the 1,800 customers the model scored there, only 43% actually churned. Read the 0.9 row for the worst damage: the model claims 90% certainty and reality delivers 60%, a 0.30 gap — but that bin holds only 500 rows, so it contributes 0.015 of the 0.0571 ECE, less than the 0.7 bin's 0.018. The size weighting is the point: a spectacular miscalibration on 5% of traffic is a smaller business problem than a moderate one on 12%.

**Why Brier and ECE are not redundant.** Brier is a *proper scoring rule* — it scores both ranking and calibration at once, so it drops if you either separate the classes better or state your confidence more honestly. That makes it a good single-number monitor but a bad diagnostic: of the 0.1826 above, only the 0.0083 reliability term is miscalibration; recalibrating this model perfectly would still leave 0.1743, which is the problem's own difficulty (uncertainty minus resolution). ECE isolates the dishonesty alone. Track Brier to know if the model got worse; read the reliability diagram and ECE to know *why*. And note the insurance example in Section 7 has the same shape — Brier 0.18 at AUC-ROC 0.87, fixed to 0.12 by Platt scaling on a 10,000-row held-out set *without changing AUC*, because Platt scaling is a **strictly** monotonic sigmoid and strict monotonicity cannot change any ranking. Isotonic regression is only *non-decreasing*: its flat steps map distinct scores onto the same value, and those new ties can move AUC slightly (sklearn's calibration guide says so explicitly), so use `method="sigmoid"` when AUC must be preserved exactly.

---

## 6. How It Works — Detailed Mechanics

```python
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.datasets import make_classification
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.frozen import FrozenEstimator
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    classification_report,
    f1_score,
    make_scorer,
    matthews_corrcoef,
    mean_absolute_error,
    mean_squared_error,
    precision_recall_curve,
    r2_score,
    roc_auc_score,
)
from sklearn.model_selection import (
    GridSearchCV,
    GroupKFold,
    RandomizedSearchCV,
    RepeatedStratifiedKFold,
    StratifiedKFold,
    TimeSeriesSplit,
    cross_val_score,
    cross_validate,
)
from scipy import stats
from typing import Any


# ── Cross-validation ──────────────────────────────────────────────────────────

def evaluate_model_cv(
    model: Any,
    X: np.ndarray,
    y: np.ndarray,
    cv_strategy: str = "stratified",
    n_splits: int = 5,
    scoring: str = "roc_auc",
) -> dict[str, float]:
    """
    Returns mean and std of CV scores.
    cv_strategy:
      "stratified" -- StratifiedKFold (default for classification)
      "timeseries" -- TimeSeriesSplit (temporal data)
      "repeated"   -- RepeatedStratifiedKFold (lower variance estimate)
    """
    if cv_strategy == "stratified":
        cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
    elif cv_strategy == "timeseries":
        cv = TimeSeriesSplit(n_splits=n_splits)
    elif cv_strategy == "repeated":
        cv = RepeatedStratifiedKFold(n_splits=n_splits, n_repeats=3, random_state=42)
    else:
        raise ValueError(f"Unknown cv_strategy: {cv_strategy}")

    scores = cross_val_score(model, X, y, cv=cv, scoring=scoring, n_jobs=-1)
    result = {"mean": float(scores.mean()), "std": float(scores.std())}
    print(f"CV {scoring}: {result['mean']:.4f} +/- {result['std']:.4f}")
    return result


# ── Classification metrics ────────────────────────────────────────────────────

def evaluate_classifier(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    y_prob: np.ndarray | None = None,
) -> dict[str, float]:
    """
    Comprehensive classification evaluation.
    y_prob: predicted probabilities for positive class (needed for AUC metrics).
    """
    metrics: dict[str, float] = {}

    # Threshold-dependent metrics
    metrics["f1"] = f1_score(y_true, y_pred, average="binary")
    metrics["mcc"] = matthews_corrcoef(y_true, y_pred)
    print(classification_report(y_true, y_pred))

    if y_prob is not None:
        # AUC-ROC: probability that model ranks a random positive above a random negative
        # Invariant to class threshold; baseline random = 0.5
        metrics["auc_roc"] = roc_auc_score(y_true, y_prob)

        # AUC-PR: better for imbalanced; area under precision-recall curve
        # Baseline = prevalence (e.g., 0.05 for 5% positive rate)
        metrics["auc_pr"] = average_precision_score(y_true, y_prob)

        # Brier score: mean squared error of probability predictions; 0 = perfect; 1 = worst
        metrics["brier_score"] = brier_score_loss(y_true, y_prob)

        print(f"AUC-ROC:     {metrics['auc_roc']:.4f}  (random baseline: 0.5)")
        print(f"AUC-PR:      {metrics['auc_pr']:.4f}  (random baseline: {y_true.mean():.3f})")
        print(f"Brier score: {metrics['brier_score']:.4f}  (perfect: 0.0)")

    return metrics


# ── Imbalanced class: prefer AUC-PR over AUC-ROC ─────────────────────────────

def demonstrate_auc_pr_importance(
    y_true: np.ndarray,
    y_prob_good: np.ndarray,
    y_prob_bad: np.ndarray,
) -> None:
    """
    On heavily imbalanced data (1% positives), AUC-ROC can be misleadingly high
    for a model that does poorly on the minority class.
    AUC-PR directly measures minority class retrieval quality.
    """
    print("Model A (good at minority):")
    print(f"  AUC-ROC: {roc_auc_score(y_true, y_prob_good):.4f}")
    print(f"  AUC-PR:  {average_precision_score(y_true, y_prob_good):.4f}")

    print("Model B (poor at minority):")
    print(f"  AUC-ROC: {roc_auc_score(y_true, y_prob_bad):.4f}")
    print(f"  AUC-PR:  {average_precision_score(y_true, y_prob_bad):.4f}")
    # Observation: AUC-ROC gap may be small (e.g., 0.96 vs 0.94)
    # AUC-PR gap will be large (e.g., 0.72 vs 0.41) — AUC-PR is more diagnostic


# ── Regression metrics ────────────────────────────────────────────────────────

def evaluate_regressor(
    y_true: np.ndarray,
    y_pred: np.ndarray,
) -> dict[str, float]:
    mae = mean_absolute_error(y_true, y_pred)
    mse = mean_squared_error(y_true, y_pred)
    rmse = float(np.sqrt(mse))
    r2 = r2_score(y_true, y_pred)
    # MAPE: undefined for y_true == 0; guard with mask
    nonzero_mask = y_true != 0
    mape = float(np.mean(np.abs((y_true[nonzero_mask] - y_pred[nonzero_mask]) /
                                 y_true[nonzero_mask])) * 100)
    print(f"MAE:  {mae:.4f}  (same units as y, outlier-robust)")
    print(f"RMSE: {rmse:.4f}  (penalizes large errors, same units as y)")
    print(f"MAPE: {mape:.2f}%  (percentage error, undefined when y=0)")
    print(f"R^2:  {r2:.4f}  (fraction of variance explained; 1.0 = perfect)")
    return {"mae": mae, "rmse": rmse, "mape": mape, "r2": r2}


# ── Probability calibration ───────────────────────────────────────────────────

def calibrate_model(
    model: Any,
    X_train: np.ndarray,
    y_train: np.ndarray,
    X_val: np.ndarray,
    y_val: np.ndarray,
    method: str = "isotonic",
) -> CalibratedClassifierCV:
    """
    Calibration corrects probability outputs so that predicted P(y=1) = 0.7
    corresponds to 70% actual positive rate.

    method="sigmoid"  (Platt scaling): few calibration samples (< 1,000), fast.
      Strictly monotonic, so it preserves the ranking and leaves AUC unchanged.
    method="isotonic": more samples (> 1,000), flexible non-parametric fit.
      Only NON-decreasing, not strictly increasing: its flat steps collapse
      distinct scores into ties, and those ties can change AUC slightly. Pick
      "sigmoid" if AUC must be preserved exactly (sklearn calibration guide).
    method="temperature": temperature scaling, added in recent sklearn; single
      parameter, natively multiclass. Also strictly monotonic.

    Brier score: mean squared error of probabilities. Lower = better calibrated.
    Expected calibration error (ECE): average abs difference between confidence
      and accuracy across probability bins.
    """
    # Wrap the already-fitted estimator in FrozenEstimator so .fit() trains only
    # the calibrator. Keep model-fitting and calibration data disjoint.
    calibrated = CalibratedClassifierCV(FrozenEstimator(model), method=method)
    calibrated.fit(X_val, y_val)  # fit calibrator on held-out validation set

    y_prob_raw = model.predict_proba(X_val)[:, 1]
    y_prob_cal = calibrated.predict_proba(X_val)[:, 1]

    print(f"Brier score before calibration: {brier_score_loss(y_val, y_prob_raw):.4f}")
    print(f"Brier score after  calibration: {brier_score_loss(y_val, y_prob_cal):.4f}")

    # Reliability curve: compare fraction of positives vs predicted probability
    frac_pos_raw, mean_pred_raw = calibration_curve(y_val, y_prob_raw, n_bins=10)
    frac_pos_cal, mean_pred_cal = calibration_curve(y_val, y_prob_cal, n_bins=10)
    print("\nCalibration curve (before | after):")
    for mp, fp, mp2, fp2 in zip(mean_pred_raw, frac_pos_raw, mean_pred_cal, frac_pos_cal):
        print(f"  pred={mp:.2f} actual={fp:.2f}  |  pred={mp2:.2f} actual={fp2:.2f}")

    return calibrated


# ── Hyperparameter tuning with Optuna ─────────────────────────────────────────

def tune_with_optuna(
    X_train: np.ndarray,
    y_train: np.ndarray,
    n_trials: int = 100,
) -> dict[str, Any]:
    """
    Optuna: Bayesian optimization using TPE (Tree-structured Parzen Estimator).
    TPE models p(x|y) separately for good and bad trials, sampling from the
    ratio to guide the next suggestion. Since Optuna 5.0, single-objective
    TPESampler is multivariate (models parameter interactions) and uses
    constant_liar by default, so parallel workers avoid sampling next to
    trials that are still running.

    MedianPruner: stops unpromising trials early if intermediate value
      is below the median of completed trials at that step (similar to early stopping).
      Pruning only fires if the objective reports intermediate values via
      trial.report(value, step) and checks trial.should_prune(); the fold-averaged
      objective below is a single-shot score, so add per-fold reporting to use it.
    """
    try:
        import optuna
        optuna.logging.set_verbosity(optuna.logging.WARNING)

        def objective(trial: "optuna.Trial") -> float:
            params = {
                "n_estimators": trial.suggest_int("n_estimators", 100, 1000, step=100),
                "max_depth": trial.suggest_int("max_depth", 3, 10),
                "learning_rate": trial.suggest_float("learning_rate", 1e-3, 0.3, log=True),
                "min_samples_leaf": trial.suggest_int("min_samples_leaf", 5, 100),
                "subsample": trial.suggest_float("subsample", 0.5, 1.0),
            }
            model = GradientBoostingClassifier(**params, random_state=42)
            cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
            scores = cross_val_score(model, X_train, y_train, cv=cv, scoring="roc_auc", n_jobs=-1)
            return float(scores.mean())

        sampler = optuna.samplers.TPESampler(seed=42)
        pruner = optuna.pruners.MedianPruner(n_startup_trials=10, n_warmup_steps=5)
        study = optuna.create_study(
            direction="maximize", sampler=sampler, pruner=pruner
        )
        study.optimize(objective, n_trials=n_trials, n_jobs=1)

        print(f"Best AUC-ROC: {study.best_value:.4f}")
        print(f"Best params: {study.best_params}")
        return study.best_params

    except ImportError:
        raise ImportError("Install optuna: pip install optuna")


# ── Statistical model comparison ──────────────────────────────────────────────

def compare_models_ttest(
    model_a: Any,
    model_b: Any,
    X: np.ndarray,
    y: np.ndarray,
    n_splits: int = 10,
    scoring: str = "roc_auc",
    alpha: float = 0.05,
) -> None:
    """
    Paired t-test on CV scores.
    Each fold gives one score for model A and one for model B on the same data.
    Paired test accounts for fold-level correlation.
    Limitation: CV scores are not truly independent (overlapping training sets),
      so p-values are optimistic — treat as directional evidence, not definitive proof.
    """
    cv = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=42)
    scores_a = cross_val_score(model_a, X, y, cv=cv, scoring=scoring, n_jobs=-1)
    scores_b = cross_val_score(model_b, X, y, cv=cv, scoring=scoring, n_jobs=-1)

    t_stat, p_value = stats.ttest_rel(scores_a, scores_b)
    print(f"Model A: {scores_a.mean():.4f} +/- {scores_a.std():.4f}")
    print(f"Model B: {scores_b.mean():.4f} +/- {scores_b.std():.4f}")
    print(f"Paired t-test: t={t_stat:.4f}, p={p_value:.4f}")
    if p_value < alpha:
        better = "A" if scores_a.mean() > scores_b.mean() else "B"
        print(f"Model {better} is significantly better at alpha={alpha}")
    else:
        print(f"No significant difference detected at alpha={alpha}")


def compare_models_mcnemar(
    y_true: np.ndarray,
    pred_a: np.ndarray,
    pred_b: np.ndarray,
) -> None:
    """
    McNemar's test: compares two classifiers on the same test set.
    Tests whether the off-diagonal counts (A correct + B wrong, vs A wrong + B correct)
    differ significantly.
    More appropriate than t-test when you have a single fixed test set.
    """
    from statsmodels.stats.contingency_tables import mcnemar
    # Contingency table
    correct_a = (pred_a == y_true)
    correct_b = (pred_b == y_true)
    table = np.array([
        [(correct_a & correct_b).sum(), (correct_a & ~correct_b).sum()],
        [(~correct_a & correct_b).sum(), (~correct_a & ~correct_b).sum()],
    ])
    result = mcnemar(table, exact=True)
    print(f"McNemar test: statistic={result.statistic:.4f}, p={result.pvalue:.4f}")
```

---

## 7. Real-World Examples

*The five scenarios below are illustrative composites of recurring industry patterns, not reports of specific published incidents; the numbers are representative teaching figures chosen to be internally consistent, not audited results.*

**Medical diagnosis (recall vs precision):** A cancer screening model must maximize recall (catch all true positives) because a missed cancer (FN) is far more costly than an unnecessary biopsy (FP). Team uses F2-score (beta=2, weighting recall twice over precision) as the CV objective. Final model achieves recall=0.94, precision=0.61, AUC-PR=0.82. A precision-tuned model at the same AUC-ROC (0.91) had recall=0.78 — 16 percentage points lower recall, which on the 200-cancer cohort below means 44 missed cases instead of 12.

**Fraud detection (AUC-PR over AUC-ROC):** Payment fraud rate = 0.3% (severely imbalanced). Model A had AUC-ROC=0.96, AUC-PR=0.72. Model B had AUC-ROC=0.94, AUC-PR=0.41. Team initially chose Model B (higher simplicity). After switching metric to AUC-PR, Model A was selected. At identical 0.1% false positive rate, Model A caught 2.1x more fraud.

**Insurance pricing (calibration):** Gradient boosted model scored AUC-ROC=0.87 but Brier score=0.18 (vs logistic regression Brier=0.11 at AUC-ROC=0.82). Insurance premiums are set as `P(claim) * E[claim_amount]` — poorly calibrated probabilities meant premiums were systematically mispriced. Platt scaling on a 10,000-row held-out set reduced Brier score from 0.18 to 0.12 without changing AUC.

**Financial time series (TimeSeriesSplit):** A team used random 5-fold CV on daily stock features. Validation AUC-ROC was 0.79. After switching to `TimeSeriesSplit(n_splits=5)` (always train on past, validate on future), CV AUC dropped to 0.61 — closer to actual live performance of 0.59. The gap was entirely caused by future data leaking into training folds.

**Optuna hyperparameter search:** GBM model with GridSearchCV over 4 hyperparameters (5 values each = 625 fits * 5 CV = 3,125 model fits, ~4 hours). Optuna TPE with 200 trials found the same best AUC-ROC (0.8312 vs grid 0.8309) in 200 * 5 = 1,000 fits (~80 minutes). Pruner stopped 43 of 200 trials early after the first fold, saving a further ~17% of fit time (43 trials x 4 skipped folds out of 1,000 fits).

---

## 8. Tradeoffs

### Metric Selection for Imbalanced Classification

| Metric   | Insensitive to imbalance | Reflects minority recall | Use when |
|----------|--------------------------|--------------------------|----------|
| Accuracy | No (90% negative = 90% acc) | No                     | Balanced only |
| AUC-ROC  | Mostly yes               | Partially               | Moderately imbalanced (> 5% positive) |
| AUC-PR   | No (random score = positive rate) | Yes            | Highly imbalanced (< 5% positive) |
| F1       | No                       | Yes (at threshold)       | Single operating point matters |
| MCC      | No, but a majority-only guess scores 0 | Yes       | Imbalanced, both FP and FN costly |

### CV Strategy Comparison

| Strategy          | Data assumption | Fold independence | Cost |
|-------------------|-----------------|-------------------|------|
| K-Fold            | IID             | Moderate — train sets share `(k-2)/(k-1)` of the rows | n_splits * 1 fit |
| Stratified K-Fold | IID, imbalanced | Moderate — same overlap as K-Fold | n_splits * 1 fit |
| TimeSeriesSplit   | Temporal        | Low — train sets are nested and strictly growing | n_splits * 1 fit, growing train size |
| Repeated Stratified| IID, low n     | Low — the same rows are reused in every repeat | n_splits * n_repeats fits |
| LOO               | Small n         | Lowest — consecutive train sets differ by one row | n fits |

### Tuning Strategy Comparison

| Method             | Trials needed to find good params | Handles conditional params | Parallelizable |
|--------------------|-----------------------------------|----------------------------|----------------|
| GridSearchCV       | Exponential in param count        | No                         | Yes            |
| RandomizedSearchCV | 60 trials -> `1 - 0.95^60` = 95.4% chance of landing in a region worth 5% of the space. This is a plain binomial fact, NOT a result stated in Bergstra & Bengio 2012 — that paper's simulation used a 1%-volume target, `1 - 0.99^T` | No | Yes |
| Optuna TPE         | 50–200 for most problems          | Yes                        | Yes (async)    |

---

## 9. When to Use / When NOT to Use

**StratifiedKFold — always use for classification** unless class distribution is naturally uniform (very rare). Never use plain `KFold` on imbalanced data — folds may have no positive examples.

**TimeSeriesSplit — must use for temporal data** (financial, sensor, clickstream, demand forecasting). Random splits create future-to-past leakage that produces wildly optimistic metrics. Purge a gap between train and validation (e.g., skip 1 week) to prevent feature autocorrelation from leaking across the boundary.

**AUC-ROC — use when:** class imbalance is moderate (> 5% positives), you need a threshold-agnostic metric, or you are comparing models for ranking quality.
**AUC-PR — use when:** positives are rare (< 5%), false positives are cheap but false negatives are costly (fraud, disease detection).

**Calibration — must do when:** model output is used as a probability estimate to drive decisions (insurance pricing, medical risk, auction bid pricing). Not needed if you only care about ranking (recommendation systems, information retrieval).

**Optuna / Bayesian tuning — use when:** each model fit is expensive (> 30 seconds), the parameter space is large (> 4 parameters), or you have conditional parameters (depth only matters if n_estimators > 500). Use GridSearchCV for small grids (< 30 combinations) — overhead is not justified.

**LOO-CV — avoid for large n**: O(n) fits; 100,000 rows = 100,000 model trains. Use only when n < 200 and you need the lowest-bias estimate possible (medical studies, rare event research).

---

## 10. Common Pitfalls

**Pitfall 1: Evaluating on training data.**
A junior engineer reported model accuracy of 99.7% on the training set. Actual test accuracy was 74%. The model had memorized training data (decision tree with no depth limit). Fix: always report metrics on a held-out set or via cross-validation.

**Pitfall 2: Using the test set for model selection.**
Team ran 20 experiments, evaluated each on the test set, chose the best, and reported that test score. The reported metric is now optimistically biased — you have effectively used the test set as a validation set 20 times. Fix: use cross-validation scores for model selection; evaluate on the test set exactly once for final reporting.

**Pitfall 3: Choosing accuracy on imbalanced data.**
Fraud detection dataset with 0.5% fraud rate. Classifier that always predicts "not fraud": accuracy = 99.5%, AUC-PR = 0.005, recall = 0. Team shipped the model because "99.5% accuracy" sounded good. Fix: define the right metric (AUC-PR or recall@fixed FPR) before training begins.

**Pitfall 4: Not calibrating probabilities for decision-making.**
A churn prediction model output P(churn) = 0.8 for many customers. Marketing set the retention offer threshold at 0.5 (above = offer). Post-launch: only 43% of flagged customers actually churned (actual rate should have been ~80% per the model). Brier score analysis showed severe overconfidence. Fix: fit Platt scaling or isotonic calibration on a held-out validation set.

**Pitfall 5: Random split on time-series data.**
A demand forecasting model for a retail chain used a random 20% test split. Test R^2 was 0.86 (AUC is undefined here — this is a regression target, and quoting a classification metric for it is its own red flag). After deployment, live MAE was 3x higher than test MAE. Random split selected test rows from all months; training data included December rows when the model predicted November. TimeSeriesSplit on the same data gave a test MAE matching production within 8%.

**Pitfall 6: Misinterpreting MAPE with near-zero actuals.**
MAPE = |actual - predicted| / |actual|. When actual sales = 1 unit (common for long-tail SKUs), a prediction of 2 gives MAPE = 100%. A prediction of 1.1 gives MAPE = 10%. MAPE becomes numerically unstable and misleading. Fix: use MASE (mean absolute scaled error) or RMSSE for intermittent demand data.

```python
# BROKEN — MAPE blows up for small actuals
mape = np.mean(np.abs((y_true - y_pred) / y_true)) * 100

# FIXED — guard against near-zero
epsilon = 1.0  # domain-specific floor
mape_safe = np.mean(np.abs((y_true - y_pred) / np.maximum(np.abs(y_true), epsilon))) * 100
```

---

## 11. Technologies & Tools

| Tool                  | Purpose                                      | Notes |
|-----------------------|----------------------------------------------|-------|
| scikit-learn          | CV, metrics, calibration, GridSearchCV       | Production standard |
| Optuna                | Bayesian hyperparameter tuning               | 5.0 (Sep 2026): TPE is the multi-objective default (replaces NSGA-II); constraints via `trial.set_constraint()` (sampler `constraints_func` deprecated); PED-ANOVA is the default `get_param_importances` evaluator; `GPSampler` is stable; `optuna.multi_objective` removed |
| Hyperopt              | Alternative Bayesian tuning (TPE, ATPE)      | Compatible with XGBoost; was dormant for years (0.2.7 was the stable release from Nov 2021), then shipped 0.3.0 in July 2026 |
| Ray Tune              | Distributed hyperparameter search            | Works with PyTorch, sklearn |
| MLflow                | Experiment tracking, metric logging          | Log CV scores per trial |
| Weights & Biases      | Experiment tracking + hyperparameter sweeps  | Sweep = distributed random/Bayesian |
| statsmodels           | McNemar's test, likelihood ratio tests       | pip install statsmodels |
| imbalanced-learn      | SMOTE, ADASYN, class-weighted CV             | Imbalanced dataset tools |
| scikit-plots          | AUC curves, confusion matrix visualization   | Quick EDA; use the maintained `scikit-plots` fork — the original `scikit-plot` stopped at 0.3.7 in 2018 |
| SHAP                  | Model explanation alongside evaluation       | Feature importance at evaluation time |

---

## 12. Interview Questions with Answers

**Q: What is the difference between AUC-ROC and AUC-PR, and when do you prefer each?**
**Short:** AUC-ROC is threshold-agnostic ranking quality, while AUC-PR is preferred on imbalanced data since AUC-ROC is misleadingly optimistic there.
AUC-ROC measures the probability that the model scores a random positive higher than a random negative; it is threshold-agnostic and runs 0 to 1, with 0.5 meaning random ranking. AUC-PR measures the area under the precision-recall curve; its baseline equals the positive class prevalence (e.g., 0.05 for 5% positives). For heavily imbalanced datasets (< 5% positives), AUC-ROC is misleadingly optimistic because the huge pool of true negatives sits in the FPR denominator, so hundreds of false alarms barely move the x-axis (TPR is unaffected — it never touches TN). AUC-PR directly measures how well the model retrieves the minority class. Use AUC-PR for fraud detection, rare disease prediction, and any setting where the minority class is the primary concern.

**Q: Why must you use StratifiedKFold instead of KFold for classification with imbalanced classes?**
**Short:** Plain KFold can produce folds with zero positives on rare classes, while StratifiedKFold preserves the positive rate in every fold.
Plain KFold assigns rows to folds randomly; with 1% positive rate and 1,000 rows, some folds may contain zero positive examples, making AUC computation undefined and giving wildly variable estimates. StratifiedKFold ensures each fold has approximately the same positive rate as the full dataset (here 10 positives in total, so ~2 per fold at k=5). This produces stable, unbiased cross-validation estimates. Always use StratifiedKFold as the default for classification.

**Q: Explain the bias-variance tradeoff and how you diagnose each.**
**Short:** High bias shows as low, similar train and validation scores, while high variance shows as a large gap between a high train score and a low validation score.
Bias is systematic error from a model too simple to capture the true relationship (underfitting); variance is error from a model too sensitive to training data fluctuations (overfitting). Diagnose: if training score is low and CV score is similar (both ~65%), the model underfits — add features, use more complex model. If training score is high (95%) but CV score is low (70%), the model overfits — regularize, reduce complexity, add more data. Learning curves (train/val score vs training set size) visualize this: high variance = large gap that closes as n increases; high bias = gap is small but both scores are low.

**Q: What is probability calibration and why does it matter?**
**Short:** Calibration means a predicted probability of 0.7 is correct about 70% of the time, which matters whenever probabilities drive expected-value decisions.
Calibration means that when a model predicts P(y=1) = 0.7, approximately 70% of such predictions are actually positive. Many models (GBMs, SVMs, random forests) produce probabilities that are not well-calibrated — GBMs tend to be overconfident (probabilities cluster near 0 or 1). Calibration matters when probabilities drive decisions: insurance pricing uses P(claim) * E[amount]; a medical decision tool uses P(disease) to trigger further tests; an auction system uses P(click) * bid value. Fix with Platt scaling (sigmoid fit, needs ~1,000 samples) or isotonic regression (non-parametric, needs > 1,000 samples); always fit the calibrator on a separate held-out set.

**Q: When should you use TimeSeriesSplit and what is the purge gap?**
**Short:** Use TimeSeriesSplit for temporally dependent data, with a purge gap between train and validation to stop autocorrelated features leaking across it.
Use TimeSeriesSplit whenever rows are temporally dependent — financial data, time-based user events, sensor readings, demand forecasting. The core rule: training data must always be earlier in time than validation data. A purge gap is a buffer period between the training end and validation start. For example, if you train up to day 100 and validate on day 107, you skip days 101–106. This prevents autocorrelated features (e.g., 7-day rolling average) from leaking information across the boundary. Without a purge gap, day-100 training features and day-101 validation features share the same underlying values.

**Q: How does Optuna's TPE sampler work and why is it better than random search?**
**Short:** TPE models good and bad hyperparameter regions separately and samples from their ratio, focusing search where random search would waste trials.
TPE (Tree-structured Parzen Estimator) maintains two models: `l(x)` (distribution of hyperparameter configurations associated with good results) and `g(x)` (associated with poor results). It samples the next candidate from the ratio `l(x)/g(x)`, meaning it prioritizes regions that historically produce good results while maintaining some exploration. After 50–100 trials, TPE focuses search in the most promising parameter regions, whereas random search samples uniformly throughout. Since Optuna 5.0 the default TPESampler for single-objective studies is multivariate (one joint density over all parameters, so it captures interactions such as learning rate vs number of trees) and uses the constant-liar strategy, which treats running trials as provisionally bad so parallel workers spread out instead of piling onto one point. Published benchmarks commonly show TPE reaching a comparable score in noticeably fewer trials than random search, but the margin is problem-dependent and random search remains a strong baseline on low-dimensional spaces — quote a speedup only if you measured it on your own task.

**Q: What is the Brier score and how does it relate to calibration?**
**Short:** The Brier score is the mean squared error of probability predictions, decomposing into reliability, resolution, and an irreducible uncertainty term.
The Brier score is the mean squared error of probability predictions: `mean((y_true - y_prob)^2)`. Range for binary targets: 0 (perfect) to 1 (worst), with 0.25 for a model that always says 0.5. A perfectly calibrated model does not guarantee a low Brier score — discrimination (ranking ability) also contributes. Murphy's decomposition is `Brier = reliability - resolution + uncertainty`: reliability is the size-weighted squared calibration gap (lower is better), resolution rewards spreading predictions away from the base rate (it is *subtracted*, so higher is better), and uncertainty `= base_rate * (1 - base_rate)` is fixed by the data and cannot be improved. Note the sign — "calibration + resolution + uncertainty" is the common misstatement. Reduce Brier score by: (1) improving discrimination, which raises resolution, (2) calibrating probabilities, which shrinks reliability.

**Q: When is it appropriate to use the paired t-test for model comparison?**
**Short:** A paired t-test on CV fold scores suits correlated per-fold comparisons, though k-fold's shared rows make it anti-conservative without a variance correction.
The paired t-test on CV fold scores is appropriate when you have multiple evaluation folds on the same data (each fold gives one observation per model) and you want to test whether mean CV performance differs. "Paired" accounts for fold-level correlation — fold 3 tends to be hard for all models, so comparing models on the same folds is more efficient than unpaired. Its assumptions are that the per-fold differences are independent and roughly normal; the independence assumption is **violated by construction**, because k-fold training sets share `(k-2)/(k-1)` of their rows, so the test underestimates the variance of the mean difference and is anti-conservative (rejects H0 too easily). The principled fix is Nadeau & Bengio's corrected resampled t-test, which scales the variance of the fold differences by `(1/(k*r) + n_test/n_train)` instead of `1/(k*r)`, where `r` is the number of CV repetitions; scikit-learn documents exactly this correction in its "Statistical comparison of models" example. Failing that, treat results as directional evidence and require p < 0.01 rather than p < 0.05.

**Q: What is McNemar's test and when do you use it instead of the t-test?**
**Short:** McNemar's test compares two classifiers on a single fixed test set using their discordant correct/incorrect disagreements, not continuous CV scores.
McNemar's test compares two classifiers on a fixed held-out test set based on the discordant pairs: cases where model A is correct and B is wrong (b), versus B correct and A wrong (c). The uncorrected statistic is `(b - c)^2 / (b + c)`, referred to a chi-squared distribution with 1 degree of freedom; the concordant cells are deliberately ignored. Its assumption is that the chi-squared approximation to the binomial is adequate, which fails when the discordant count is small — the usual rule is `b + c >= 25`, below which you must use the exact binomial test (`statsmodels`' `mcnemar(table, exact=True)`, as in the Section 6 code), and Edwards' continuity correction `(|b - c| - 1)^2 / (b + c)` is common in between. Use McNemar's when you have a single test set (not CV) and binary correct/incorrect outcomes; it measures disagreement directly rather than comparing continuous score differences. Note what it does *not* do: it tests only the given train/test split, so it captures test-set sampling noise but not variability from the choice of training set.

**Q: Explain the problem with using test set for both model selection and reporting.**
**Short:** Selecting the best of many models by test-set score and reporting that same score is selection bias that overestimates true performance.
If you use the test set to compare 20 models and report the best, you have introduced selection bias. The reported metric is the maximum of 20 noisy estimates rather than an unbiased estimate of the winner's true performance — it overestimates true performance by an amount proportional to the number of models compared and the noise in the estimate. Fix: use cross-validation on the training set for all model comparison decisions; reserve the test set for a single final evaluation after all decisions are made.

**Q: How do you choose the number of folds k in k-fold cross-validation?**
**Short:** Standard choice is k=5 or k=10, trading lower bias at higher k against higher variance, with LOO-CV for very small datasets.
Standard choice is k=5 or k=10. Higher k (10) gives a lower-bias estimate (each validation fold is smaller, training set is larger and closer to full data size) but higher variance (more folds, each noisier). Lower k (5) is faster and still gives reasonable estimates for n > 1,000. For small n (< 200), use LOO-CV (which is exactly k = n). For very large n (> 1M), k=3 is often sufficient — the estimate variance is dominated by the model's own noise, not fold size. Time-series splits: k = number of years or quarters depending on forecast horizon.

**Q: What is MAPE and what are its limitations for regression evaluation?**
**Short:** MAPE is mean absolute percentage error, but it is undefined at zero actuals, asymmetric, and overly harsh on small actual values.
MAPE (Mean Absolute Percentage Error) = `mean(|actual - predicted| / |actual|) * 100`. Limitations: (1) undefined when actual = 0 (division by zero), (2) asymmetric — over-prediction and under-prediction of the same magnitude give different errors, (3) heavy penalty for small actuals (predicting 2 when actual is 1 gives 100% error). Better alternatives: sMAPE (symmetric MAPE), MASE (mean absolute scaled error, relative to naïve forecast), RMSSE. Use MAPE only when actuals are reliably > 0 and interpretability in percentage terms is required.

**Q: Why can accuracy be dangerously misleading on imbalanced datasets?**
**Short:** Accuracy is dominated by the majority class, so predicting the majority for everyone yields high accuracy while ignoring the class that matters.
On imbalanced data, accuracy is dominated by the majority class: predicting all-negative on 1% positives yields 99% accuracy with zero recall. This is the accuracy paradox — the metric rewards ignoring the minority class, which is usually the class you actually care about (fraud, disease, churn). Use precision, recall, F1, AUC-PR, or balanced accuracy instead, and always inspect the confusion matrix so majority-class dominance is visible. Set the decision threshold from the precision-recall tradeoff rather than the default 0.5.

**Q: What is the difference between macro, micro, and weighted F1?**
**Short:** Macro-F1 weights every class equally, micro-F1 is dominated by frequent classes, and weighted-F1 weights each class's F1 by its support.
Macro-F1 averages per-class F1 equally, micro-F1 pools all TP/FP/FN globally, and weighted-F1 averages per-class F1 weighted by each class's support. Macro-F1 treats every class as equally important, so rare classes count as much as frequent ones — use it when minority-class performance matters. Micro-F1 aggregates counts across classes, so it is dominated by frequent classes and equals accuracy in single-label multiclass problems. Weighted-F1 is a compromise that weights each class's F1 by its number of true instances. For imbalanced multiclass problems where the rare classes matter, report macro-F1; if you only care about overall correctness, micro-F1 suffices.

**Q: What is the difference between calibration and discrimination?**
**Short:** Discrimination is ranking ability measured by AUC, while calibration is whether predicted probabilities match observed frequencies, and a model can have one without the other.
Discrimination is the ability to rank positives above negatives (measured by AUC); calibration is whether predicted probabilities match observed frequencies. A model can discriminate perfectly yet be badly calibrated: multiplying every well-ranked score by 0.5 leaves AUC unchanged but makes probabilities systematically too low. Conversely a calibrated model can have poor discrimination — predicting the base rate for everyone is perfectly calibrated but useless for ranking. AUC and ranking metrics measure discrimination; reliability diagrams, ECE, and the Brier score's calibration term measure calibration. You need both whenever probabilities drive expected-value decisions.

**Q: What is nested cross-validation and when is it necessary?**
**Short:** Nested CV tunes hyperparameters in an inner loop and scores only on an untouched outer fold, avoiding the optimism of single-level tuning.
Nested CV wraps hyperparameter tuning in an inner loop inside an outer CV loop, so the reported score is never computed on data used to pick hyperparameters. Single-level CV that both tunes hyperparameters and reports the winning score is optimistically biased — the same folds chose the config and graded it. The inner loop (e.g., 5-fold) selects hyperparameters on each outer training split, then the untouched outer test fold evaluates it; the outer scores estimate generalization of the whole tuning procedure. It is necessary when the model space is large or n is small, where tuning bias is significant. Cost is `k_outer × k_inner × (number of candidate configurations)` fits plus `k_outer` refits — with 5×5 folds and a 100-point grid that is 5×5×100 + 5 = 2,505 fits — so reserve it for final unbiased estimates, not routine iteration.

**Q: When must you use GroupKFold instead of StratifiedKFold?**
**Short:** Use GroupKFold whenever rows share a group identity like patient or user that must not split across train and validation folds.
Use GroupKFold when rows share a group identity (same patient, user, or device) that must not appear in both the train and validation folds. If multiple rows come from the same entity and that entity lands in both splits, the model can memorize entity-specific signal and leak it, inflating CV scores that then collapse in production on unseen entities. GroupKFold guarantees all rows of a group stay together in one fold. Common cases: multiple visits per patient, multiple sessions per user, augmented copies of the same image. Use StratifiedGroupKFold when the label is also imbalanced and you need both grouping and stratification.

**Q: How do you build a bootstrap confidence interval for a metric, and why bother?**
**Short:** Resample the test set with replacement many times and take the percentile range of the recomputed metric to quantify its sampling noise.
Resample the test set with replacement many times (say 1,000), recompute the metric each time, and take the 2.5th and 97.5th percentiles as a 95% interval. A single point estimate like AUC 0.84 hides sampling noise; the bootstrap CI quantifies how much that number would move on a different test sample of the same size. It is non-parametric and works for any metric (AUC, F1, calibration error) without distributional assumptions. Narrow intervals justify claiming one model beats another; overlapping intervals mean the difference may be noise. For paired model comparison, bootstrap the difference in metrics on the same resampled indices to respect the correlation.

---

## 13. Best Practices

1. Fix the metric before writing any code — let the business objective define whether you optimize for precision, recall, AUC-ROC, AUC-PR, MAE, or MAPE.
2. Use `StratifiedKFold` as the default CV for all classification tasks; switch to `TimeSeriesSplit` immediately for temporal data.
3. Keep the test set locked in a separate file or database partition; do not load it until the very end of the project.
4. On imbalanced datasets (< 10% positives), always report AUC-PR alongside AUC-ROC; report both precision and recall at the chosen operating threshold.
5. Calibrate any model whose probability outputs drive financial or medical decisions; use Platt scaling for small validation sets (< 1,000), isotonic regression for larger.
6. Use Optuna or Hyperopt for hyperparameter tuning when each model fit takes > 30 seconds; plain GridSearchCV for fast models with < 30 parameter combinations.
7. Log all experiment results (hyperparameters, CV scores, metric values, training time) with MLflow or Weights & Biases — reproducibility requires this.
8. Run learning curves (train/val score vs training set size) when CV score is disappointing — they diagnose whether more data or more complexity is needed.
9. When comparing two models, use a paired t-test on CV scores (set p < 0.01 threshold) or McNemar's test on a fixed test set — never eyeball mean differences.
10. Report uncertainty: always include standard deviation of CV scores alongside the mean. A model with mean AUC 0.84 ± 0.02 is not clearly better than 0.83 ± 0.04.

---

## 14. Case Study

**Scenario: Loan-default model selection under a 2% base rate.** A lender compares Logistic Regression, XGBoost, and a Neural Net to predict 12-month default. Default rate is 2%, and a regulator requires the model operate at >=90% recall (catch at least 90% of true defaults). Because the class is rare, AUC-ROC is misleading; PR-AUC and calibration drive the decision. Final choice: XGBoost, calibrated with isotonic regression, evaluated under 5-fold stratified CV with a time-based hold-out.

```
                 AUC-ROC    PR-AUC    Brier
LogReg            0.76       0.31     0.045
XGBoost           0.84       0.52     0.031   <- selected
Neural Net        0.83       0.49     0.038

selection path:
  AUC-ROC (optimistic on 2% base) -> PR-AUC (true ranking on positives)
        -> calibration (Brier + reliability) -> threshold @ 90% recall
        -> isotonic calibration -> final XGBoost
```

XGBoost wins on PR-AUC (0.52 vs 0.49/0.31), the metric that actually matters for a rare positive class. At the regulator's 90%-recall operating point its precision is the highest of the three, and isotonic calibration makes its scores usable as probabilities of default for pricing.

**PR-AUC and threshold-at-recall selection:**

```python
import numpy as np
from sklearn.metrics import average_precision_score, precision_recall_curve

def evaluate(y_true: np.ndarray, y_score: np.ndarray,
             target_recall: float = 0.90) -> dict[str, float]:
    pr_auc = average_precision_score(y_true, y_score)
    precision, recall, thresholds = precision_recall_curve(y_true, y_score)
    # pick the highest threshold that still achieves the required recall
    ok = recall[:-1] >= target_recall
    idx = np.where(ok)[0]
    chosen = thresholds[idx[-1]] if len(idx) else 0.0
    prec_at_recall = precision[idx[-1]] if len(idx) else 0.0
    return {"pr_auc": float(pr_auc),
            "threshold": float(chosen),
            "precision_at_recall": float(prec_at_recall)}
```

**Stratified CV plus isotonic calibration:**

```python
import numpy as np
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.calibration import CalibratedClassifierCV
import xgboost as xgb

def cv_pr_auc(model, X: np.ndarray, y: np.ndarray) -> float:
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
    oof = cross_val_predict(model, X, y, cv=skf, method="predict_proba")[:, 1]
    from sklearn.metrics import average_precision_score
    return float(average_precision_score(y, oof))

def calibrate(base, X_tr, y_tr):
    # isotonic fits a non-parametric monotonic map from raw score to P(default)
    cal = CalibratedClassifierCV(base, method="isotonic", cv=5)
    return cal.fit(X_tr, y_tr)
```

**Reliability check via Brier score:**

```python
import numpy as np
from sklearn.metrics import brier_score_loss

def reliability(y_true: np.ndarray, p_pred: np.ndarray,
                bins: int = 10) -> list[tuple[float, float]]:
    edges = np.linspace(0, 1, bins + 1)
    out: list[tuple[float, float]] = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (p_pred >= lo) & (p_pred < hi)
        if m.any():
            out.append((float(p_pred[m].mean()), float(y_true[m].mean())))
    return out   # (predicted, observed) pairs; should lie on the diagonal
```

**Pitfall 1 — Accuracy on a 2% positive rate.** A model that predicts "no default" for everyone is 98% accurate and 100% useless.

```python
# BROKEN: optimize/report accuracy -> all-negative model looks "great"
from sklearn.metrics import accuracy_score
acc = accuracy_score(y, model.predict(X))   # 0.98, recall on defaults = 0

# FIX: use PR-AUC (and recall at the regulatory operating point) which focus
# on the rare positive class.
pr_auc = average_precision_score(y, model.predict_proba(X)[:, 1])
```

**Pitfall 2 — Data leakage from future features.** A feature like "account closed" is only known after default, so including it inflates offline metrics but is unavailable at scoring time.

```python
# BROKEN: random split + a feature populated after the outcome -> leakage
X_train, X_test = train_test_split(X, shuffle=True)   # mixes future into past

# FIX: time-based split (train on past, test on later period) and audit each
# feature's availability timestamp against the prediction time.
cutoff = "2024-01-01"
X_train, X_test = X[X.asof < cutoff], X[X.asof >= cutoff]
```

**Pitfall 3 — Overfitting to the validation set.** Repeatedly tuning against the same validation fold makes the chosen model look better than it generalizes.

```python
# BROKEN: tune hyperparameters against val, then report val score as final
# -> the val set has effectively become training data.

# FIX: lock an untouched hold-out test set; tune only on CV/validation and
# evaluate the final model on the hold-out exactly once.
final_score = average_precision_score(y_holdout, final_model.predict_proba(X_holdout)[:, 1])
```

**Interview Q&A:**

**Why is AUC-ROC misleading for a 2% default rate, and what replaces it?** ROC uses the false-positive rate, whose denominator (the 98% negatives) is huge, so even many false positives barely move it; AUC-ROC looks high while precision is poor. PR-AUC uses precision and recall, both focused on the rare positives, so it reflects real performance on the class you care about. Here PR-AUC separates the models (0.52 vs 0.31) far more clearly than AUC-ROC.

**What is model calibration and why does the lender need it?** Calibration means the predicted probability matches the observed frequency, when the model says 5% default, about 5% actually default. The lender prices loans off these probabilities, so a miscalibrated model misprices risk even if its ranking (AUC) is perfect. Brier score and reliability diagrams measure it; isotonic or Platt scaling correct it.

**Why choose the operating threshold at 90% recall instead of maximizing F1?** The regulator mandates catching at least 90% of defaults, which is a hard recall constraint, not a balanced trade-off. So the threshold is fixed to meet that recall, and precision at that point becomes the metric to compare models. F1 would optimize a different, business-irrelevant balance.

**Why a time-based split rather than a random split for this problem?** Default is a temporal phenomenon and many features evolve over time. A random split leaks future information into training and produces optimistic estimates. Training on an earlier period and testing on a later one mirrors production, where you always predict the future from the past.

**What is the difference between Platt scaling and isotonic regression for calibration?** Platt scaling fits a logistic (sigmoid) map from score to probability, with few parameters, robust on small data but assumes a sigmoid shape. Isotonic regression fits a free monotonic step function, more flexible and accurate with enough data but prone to overfit on small sets. With ample data here, isotonic is chosen.

**How do you avoid overfitting during model selection itself?** Use nested cross-validation or a strict three-way split: train, validation (for tuning), and a hold-out test touched exactly once at the end. Track how many times the validation set has been queried; repeated tuning against it silently turns it into training data and inflates the reported metric.

**Pitfall — Optimizing for AUC-ROC when the business cost matrix is asymmetric.**

```python
# BROKEN: choosing threshold at 0.5 (default) maximizes accuracy but not business value
# Fraud detection: FN (missed fraud) costs $200; FP (false alarm) costs $2 (review cost)
# Daily volume: 155 true frauds. At threshold=0.5 the confusion matrix is
#   TP=110, FN=45, FP=120  ->  recall = 110/155 = 0.71, precision = 110/230 = 0.48
#   expected loss per true fraud = (1 - recall) × $200 = 0.29 × $200 = $58
from sklearn.metrics import roc_auc_score
auc = roc_auc_score(y_true, y_scores)   # 0.987 — looks great!
# But business metric: daily cost = FP_count × $2 + FN_count × $200
# At threshold=0.5, daily cost: 120 × $2 + 45 × $200 = $240 + $9,000 = $9,240

# FIX: optimize threshold on cost function directly
def business_cost(y_true, y_pred, fp_cost=2.0, fn_cost=200.0):
    fp = ((y_pred == 1) & (y_true == 0)).sum()
    fn = ((y_pred == 0) & (y_true == 1)).sum()
    return fp * fp_cost + fn * fn_cost

thresholds = np.linspace(0.01, 0.99, 99)
costs = [business_cost(y_true, (y_scores >= t).astype(int)) for t in thresholds]
best_threshold = thresholds[np.argmin(costs)]   # 0.17 — much lower threshold
# At threshold=0.17: TP=147, FN=8, FP=380 -> recall 0.95, precision 147/527 = 0.28
# Daily cost: 380 × $2 + 8 × $200 = $760 + $1,600 = $2,360 (74% reduction from $9,240)
```

**Why is stratified k-fold cross-validation essential for imbalanced datasets?** Random k-fold splits can create folds with 0 positive examples (especially with 1:1000 class imbalance). A fold with no positives cannot compute AUC-ROC and produces division-by-zero errors in precision/recall. Stratified k-fold maintains the positive class ratio in each fold, guaranteeing that every fold contains positive examples proportional to the overall rate. Use `StratifiedKFold(n_splits=5)` as the default for any binary or multi-class classification task.

**What is calibration and why does a highly accurate model still need it for probability outputs?** A model's raw output score (e.g., 0.85) should correspond to an 85% probability of the positive class — otherwise downstream systems (pricing, risk scoring) using the raw score as a probability make incorrect decisions. A model with AUC 0.98 can still output scores that are systematically biased: all outputs in the range [0.6, 0.8] while the true probability of positives is 0.2. Calibrate using Platt scaling (`sklearn.calibration.CalibratedClassifierCV(method='sigmoid')`) or isotonic regression (`method='isotonic'`). Visualize calibration with a reliability diagram (plot mean predicted probability vs. observed frequency per bin); a perfectly calibrated model lies on the diagonal.
