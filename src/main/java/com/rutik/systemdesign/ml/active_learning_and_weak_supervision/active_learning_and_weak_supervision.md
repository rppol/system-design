# Active Learning and Weak Supervision

> Phase 5 (ML Systems & Infrastructure). This module covers how to build a labeled dataset
> cheaply: active learning (let the model choose which examples to label) and weak supervision
> (generate noisy labels programmatically). It explains the "active learning" loop that the
> NLP and NER case studies reference but never define. See
> [data_pipelines_and_processing](../data_pipelines_and_processing/data_pipelines_and_processing.md) for the data
> plumbing and [natural_language_processing](../natural_language_processing/natural_language_processing.md) for the
> NER/classification tasks these techniques bootstrap.

---

## 1. Concept Overview

In most real projects the bottleneck is not the model — it is labeled data. Expert labels (a radiologist, a lawyer, a fraud analyst) are slow and expensive, and a naive "label everything" approach wastes most of the budget on easy, redundant examples that teach the model nothing. Two complementary disciplines attack this:

1. **Active learning** flips the usual loop: instead of labeling a random sample, the model *chooses* which unlabeled examples would be most informative to label next. By focusing human effort on the points the model is most uncertain about (or that best represent the unlabeled pool), it can reach a target accuracy with a fraction of the labels — often 2-5x fewer.

2. **Weak supervision** sidesteps manual labeling for the bulk of data. Instead of one expensive gold label per example, domain experts write *labeling functions* — heuristics, regexes, knowledge-base lookups, or existing models — that each emit noisy, possibly-conflicting labels. A *label model* then denoises and combines them into probabilistic training labels, producing a large (imperfect) training set from code rather than clicks.

Both fit a broader shift the field calls **data-centric AI**: holding the model fixed and systematically improving the data — its labels, coverage, and quality — is frequently the highest-ROI lever, more so than another architecture tweak. For a senior engineer, knowing how to bootstrap a dataset from 200 labels to a production model is as important as knowing the model itself.

Versioning the label sets and labeling-function outputs these methods produce is covered in [Dataset and Label Versioning](../../mlops/dataset_and_label_versioning/dataset_and_label_versioning.md).

---

## 2. Intuition

One-line analogy: active learning is a student who asks the teacher only about the problems they find confusing; weak supervision is writing a rubric of rough rules so a TA can grade thousands of papers approximately instead of the professor grading each perfectly.

Mental model (active learning): picture the decision boundary. Random labeling spends budget everywhere, including deep in regions the model already gets right. Active learning spends budget *at the boundary*, where one label resolves the most ambiguity — like a binary search choosing the most informative question each round.

<!-- clip label-at-the-boundary -->

Mental model (weak supervision): a single noisy rule is a weak voter. One rule that's 70% accurate is poor, but ten partially-independent rules that each cover different examples, when their agreements and disagreements are modeled, vote together into a much more accurate signal — and they cover far more data than any human could label by hand.

Why it matters: a fraud team with budget to label 5,000 of 10M transactions can either sample randomly (and learn little about rare fraud) or actively query the ambiguous and likely-positive cases (and learn a sharp boundary). A new NER project with 200 labeled sentences can stall — or bootstrap to tens of thousands of weakly-labeled sentences via gazetteers and patterns, then refine with active learning.

Key insight: more labels are not the goal — more *informative* labels are. Active learning maximizes information per label; weak supervision maximizes labels per unit of expert time. Used together, they turn a cold-start labeling problem into a tractable loop.

---

## 3. Core Principles

1. **Label informativeness, not volume.** The value of a label depends on what the model does not already know; redundant easy labels add little.
2. **Uncertainty marks the boundary.** Examples the model is least confident about sit near the decision boundary, where labels are most informative — but uncertainty alone can pick redundant or outlier points.
3. **Diversity guards against redundancy.** Querying a *batch* of similar uncertain points wastes budget; combine uncertainty with diversity/representativeness.
4. **Many noisy signals beat one when you model the noise.** Weak supervision works because a label model can estimate each source's accuracy and correlations and combine them, rather than naively majority-voting.
5. **Coverage and conflict are first-class.** A labeling function's value is its coverage (how many examples it labels) and its accuracy where it fires; conflicts between functions are information, not just error.
6. **Probabilistic labels, then a noise-aware learner.** Weak supervision yields soft labels; train a downstream model with a loss that respects label uncertainty rather than hard-thresholding too early.
7. **Beware feedback bias.** A model that chooses its own labeling targets can entrench its blind spots; mix in random samples and monitor the labeled distribution.

**Why principle 4 needs a label model — majority vote versus correlated sources.** Take three labeling functions, each 70% accurate on the examples they cover:

```
independent errors:  P(majority correct) = p^3 + 3 p^2 (1 - p)
                                         = 0.343 + 3 x 0.49 x 0.3 = 0.343 + 0.441 = 0.784

two LFs are copies:  the copies always agree, so they always form the majority
                     P(majority correct) = p = 0.70   (the third LF never changes the vote)
```

Majority vote gains 8.4 points when errors are independent and nothing at all when two sources are the same heuristic written twice, which is common (two regexes for the same phrase). A label model such as Snorkel's estimates each function's accuracy and the correlations between functions from their agreements and disagreements on unlabeled data, then down-weights the duplicates, which majority vote cannot do.

---

## 4. Types / Architectures / Strategies

### 4.1 Active learning scenarios

| Scenario | Setup | Use case |
|----------|-------|----------|
| Pool-based | Choose from a large fixed pool of unlabeled data | Most common (you have lots of unlabeled data) |
| Stream-based | Decide label-or-not per incoming example | Online/streaming, storage-constrained |
| Query synthesis | Generate a new example to label | Rare; risk of unrealistic queries |

### 4.2 Acquisition functions (which point to query)

| Strategy | Signal | Note |
|----------|--------|------|
| Least confidence | `1 - max p` | Simple; ignores runner-up |
| Margin sampling | `p_top1 - p_top2` | Smaller margin = more ambiguous |
| Entropy | `-Σ p log p` | Uses full distribution |
| Query-by-committee (QBC) | Disagreement across an ensemble | Captures epistemic uncertainty |
| BALD | Mutual information (Bayesian) | Information-theoretic; pairs with MC dropout |
| Core-set / diversity | Cover the feature space | Pure representativeness, batch-friendly |
| Hybrid (e.g. BADGE) | Uncertainty x diversity | Best for batch active learning |

### 4.3 Weak supervision sources

| Source | Example |
|--------|---------|
| Pattern/regex labeling functions | "if text matches `\$[0-9]+` -> MONEY" |
| Knowledge-base / gazetteer lookup | "if token in company list -> ORG" |
| Heuristics | "if review has 'refund' and 'never' -> negative" |
| Existing models / third-party APIs | off-the-shelf sentiment as one voter |
| Distant supervision | align text to a KB to label relations |
| Crowd labels (noisy) | multiple low-cost annotators per item |
| LLM annotator | a prompted LLM pre-labels every item; humans verify a sample and the low-confidence tail |

### 4.4 Related semi-supervised techniques

- **Pseudo-labeling / self-training:** label unlabeled data with the current model's confident predictions, add to training, repeat (risk: confirmation bias).
- **Consistency regularization (e.g. FixMatch):** enforce that a model gives the same prediction to two augmentations of the same unlabeled input.

---

## 5. Architecture Diagrams

### Pool-based active learning loop

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    seed(["small seed\nlabeled set"])
    fit["train model"]
    score["score the UNLABELED pool\nacquisition function"]
    select["select top-k\nuncertainty × diversity"]
    human["human labels those k\nthe only expensive step"]
    add["add to labeled set"]
    done(["budget spent /\naccuracy target hit"])

    seed --> fit --> score --> select --> human --> add
    add -->|"repeat"| fit
    add --> done

    class seed,done io
    class fit train
    class score,select mathOp
    class human mathOp
    class add base
```

The loop concentrates the one expensive step (human labeling, red) on the top-k most
informative points rather than a random sample. Everything else — training, scoring,
selection — is cheap and repeated until the label budget or accuracy target is hit.

### Acquisition functions — which point to query next

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    root{"which point\nto query next?"}
    unc["Uncertainty\nnear the boundary"]
    dis["Disagreement\nepistemic uncertainty"]
    div["Diversity\ncover feature space"]
    hyb["Hybrid · BADGE\nuncertainty × diversity"]
    lc(["least confidence\n1 − max p"])
    mg(["margin\np1 − p2"])
    en(["entropy\n−Σ p log p"])
    qbc(["query-by-committee\nensemble disagrees"])
    bald(["BALD\nmutual information"])
    cs(["core-set\nfarthest-point"])

    root --> unc --> lc
    unc --> mg
    unc --> en
    root --> dis --> qbc
    dis --> bald
    root --> div --> cs
    root --> hyb

    class root req
    class unc,dis,div,hyb base
    class lc,mg,en,qbc,bald,cs io
```

Uncertainty strategies pick points near the boundary; disagreement strategies (QBC,
BALD) target *epistemic* uncertainty an ensemble can resolve; diversity/core-set
covers the space. Batch active learning uses the hybrid branch (BADGE) — multiply
uncertainty by diversity so a batch is informative *and* non-redundant.

### Label efficiency — active learning reaches the target with fewer labels

```mermaid
xychart-beta
    title "Accuracy vs labels acquired: active vs random"
    x-axis "Labels acquired" [200, 500, 1000, 2000, 5000]
    y-axis "Accuracy (%)" 50 --> 90
    line "active learning" [60, 72, 80, 85, 86]
    line "random sampling" [58, 64, 70, 76, 85]
```

The upper curve (active learning) reaches ~85% accuracy at ~2,000 labels; the lower
curve (random sampling) needs ~5,000 for the same accuracy — the 2-5x label saving
active learning delivers by spending budget at the boundary instead of everywhere.

### Weak supervision pipeline (Snorkel-style)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    data(["unlabeled data"])
    lf1["LF 1 · pattern / regex"]
    lf2["LF 2 · gazetteer lookup"]
    lfn["LF N · off-the-shelf model"]
    mat["label matrix n×m\n−1 = abstain"]
    lm["Label Model\nlearns per-LF accuracy\n+ correlations · denoise"]
    prob["probabilistic labels"]
    down["downstream model\nnoise-aware loss\ngeneralizes beyond LF coverage"]
    prod(["production model"])

    data --> lf1 --> mat
    data --> lf2 --> mat
    data --> lfn --> mat
    mat --> lm --> prob --> down --> prod

    class data,prod io
    class lf1,lf2,lfn train
    class mat,prob mathOp
    class lm base
    class down train
```

Each labeling function emits noisy, abstaining votes into an n×m matrix; the label
model denoises them by learning each LF's accuracy and correlations (not a plain
majority vote). The downstream model trains on the resulting probabilistic labels so
it *generalizes beyond* the LFs' coverage.

### Labeling-function portfolio — coverage vs accuracy

```mermaid
quadrantChart
    title LF portfolio: coverage vs accuracy
    x-axis Low coverage --> High coverage
    y-axis Low accuracy --> High accuracy
    quadrant-1 Ideal keep
    quadrant-2 Precise but narrow
    quadrant-3 Drop
    quadrant-4 Prune or fix
    "Refund regex": [0.25, 0.9]
    "Gazetteer ORG": [0.7, 0.85]
    "Broad keyword": [0.6, 0.35]
    "Zero-shot voter": [0.8, 0.72]
```

An LF is judged on two axes: how much it covers and how accurate it is where it fires.
High-coverage high-accuracy functions are ideal; low-coverage high-accuracy ones are
precise but narrow (still useful); high-coverage low-accuracy functions inject noise
and should be pruned or fixed.

---

## 6. How It Works — Detailed Mechanics

### Uncertainty acquisition functions

```python
import numpy as np


def least_confidence(probs: np.ndarray) -> np.ndarray:
    """1 - max class probability. Higher = more uncertain."""
    return 1.0 - probs.max(axis=1)


def margin_sampling(probs: np.ndarray) -> np.ndarray:
    """Smaller top-2 margin = more ambiguous, so return the NEGATIVE margin."""
    part = np.sort(probs, axis=1)
    return -(part[:, -1] - part[:, -2])


def predictive_entropy(probs: np.ndarray, eps: float = 1e-12) -> np.ndarray:
    """Entropy of the predictive distribution; uses all classes."""
    return -np.sum(probs * np.log(probs + eps), axis=1)
```

**What this actually says.** "All three read the *same* predicted distribution and all three return 'how unsure is the model' — but they look at different parts of it, so they will not agree on which example to buy a label for."

This is the point most people miss. These are not three names for one score. Least confidence reads one number, margin reads two, entropy reads the whole vector, and the choice is a real modeling decision with a real cost in labels.

| Symbol | What it is |
|--------|------------|
| `probs` | One row per pool example, one column per class; each row sums to `1.0` |
| `1 - max p` | Least confidence. How much probability mass is *not* on the top guess |
| `p_top1 - p_top2` | Margin. How far the winner beats the runner-up. Small = a genuine two-way tie |
| `-(...)` in `margin_sampling` | Sign flip so that "more uncertain" is always a *larger* score, matching the other two |
| `-Σ p log p` | Entropy. Spread across *all* classes, in nats. `0` = certain; `ln(C)` = uniform over `C` classes |
| `eps = 1e-12` | Guard so a predicted `0.0` does not make `log` return `-inf` |

**Walk one example.** Three pool examples, four classes, one model — every row is a valid probability distribution, and every acquisition function picks a different winner:

```
  example      class probabilities        1 - max p    top1-top2    -SUM p log p
     A      [0.50, 0.48, 0.01, 0.01]       0.5000       0.0200         0.7910
     B      [0.45, 0.20, 0.20, 0.15]       0.5500       0.2500         1.2877
     C      [0.40, 0.30, 0.28, 0.02]       0.6000       0.1000         1.1624

  who does each function send to the human?
     least confidence  -> C   (0.6000 is the largest)
     margin sampling   -> A   (0.0200 is the smallest gap)
     entropy           -> B   (1.2877 is the largest spread)
```

Three functions, one distribution, three different labels purchased. Work out *why* each one is defensible:

- **A** is a knife-edge between two classes — `0.50` vs `0.48` — and the model has firmly ruled out the other two. One label resolves a clean binary question. Margin sees this; least confidence does not, because `0.50` still looks like a fairly confident top guess.
- **C** has the least mass on its top guess, so by the "how sure is the winner" reading it is the least certain. But its runner-up is a full `0.10` behind, so it is not actually a tie.
- **B** spreads mass over three plausible classes. Entropy rewards that breadth; margin ignores it entirely, seeing only `0.45 - 0.20`.

**Which to reach for.** Margin is usually the best default for multi-class work: it targets the specific confusion a single label can settle, and it is the cheapest to compute. Entropy is right when several classes are genuinely live and you want the label that reduces total confusion the most. Least confidence is the weakest of the three — it throws away everything below the top class, which is why the §4.2 table flags it as "ignores runner-up."

**A calibration warning that applies to all three.** Every one of these scores is a function of predicted probabilities, so an uncalibrated model corrupts all of them identically. A network that reports `0.95` when it is right only 70% of the time produces uncertainty scores that are confidently wrong, and active learning will dutifully spend the budget on the wrong examples. Calibrate before you acquire.

### One active-learning iteration (pool-based)

```python
import numpy as np


def select_batch(
    pool_probs: np.ndarray, batch_size: int = 100
) -> np.ndarray:
    """
    Pick the batch_size most uncertain examples (entropy).
    Returns indices into the unlabeled pool to send for labeling.
    NOTE: pure uncertainty can pick near-duplicates; see the diversity version.
    """
    scores = predictive_entropy(pool_probs)
    return np.argsort(scores)[-batch_size:]


def active_learning_round(model, X_unlabeled, batch_size: int = 100) -> np.ndarray:
    probs = model.predict_proba(X_unlabeled)
    return select_batch(probs, batch_size)
    # label the returned indices, add to the training set, retrain, repeat.
```

### Adding diversity (avoid redundant batches)

```python
import numpy as np


def uncertainty_then_diversity(
    pool_probs: np.ndarray,
    pool_embeddings: np.ndarray,
    batch_size: int = 100,
    candidate_pool: int = 1000,
) -> list[int]:
    """
    Two-stage: take the most uncertain `candidate_pool`, then greedily pick a
    diverse subset (farthest-point / core-set) so the batch is not all near-dupes.
    """
    unc = predictive_entropy(pool_probs)
    candidates = list(np.argsort(unc)[-candidate_pool:])

    selected: list[int] = [candidates[0]]
    while len(selected) < batch_size and len(selected) < len(candidates):
        # pick the candidate farthest from everything already selected
        sel_emb = pool_embeddings[selected]
        best_idx, best_dist = None, -1.0
        for c in candidates:
            if c in selected:
                continue
            d = np.min(np.linalg.norm(pool_embeddings[c] - sel_emb, axis=1))
            if d > best_dist:
                best_idx, best_dist = c, d
        selected.append(best_idx)
    return selected
```

### Weak supervision: labeling functions and a simple label model

```python
import numpy as np

ABSTAIN, NEGATIVE, POSITIVE = -1, 0, 1


def lf_refund(text: str) -> int:
    """Heuristic LF: refund complaints are usually negative."""
    t = text.lower()
    if "refund" in t and ("never" in t or "waiting" in t):
        return NEGATIVE
    return ABSTAIN


def lf_praise(text: str) -> int:
    if any(w in text.lower() for w in ("love", "excellent", "amazing")):
        return POSITIVE
    return ABSTAIN


def apply_lfs(texts: list[str], lfs: list) -> np.ndarray:
    """Build the n x m label matrix (rows = examples, cols = LFs)."""
    return np.array([[lf(t) for lf in lfs] for t in texts])


def majority_label_model(L: np.ndarray) -> np.ndarray:
    """
    Baseline aggregation: majority vote over non-abstain LFs.
    Snorkel's LabelModel improves on this by learning per-LF accuracies and
    correlations (so a reliable LF outvotes several noisy ones).
    """
    out = np.full(L.shape[0], ABSTAIN)
    for i, row in enumerate(L):
        votes = row[row != ABSTAIN]
        if votes.size:
            out[i] = np.bincount(votes).argmax()
    return out
```

### LF quality metrics (what to track per labeling function)

```python
import numpy as np


def lf_summary(L_col: np.ndarray, y_dev: np.ndarray | None = None) -> dict:
    """Coverage = fraction labeled; empirical accuracy needs a small dev set."""
    fired = L_col != -1
    summary = {"coverage": float(fired.mean())}
    if y_dev is not None:
        correct = (L_col[fired] == y_dev[fired])
        summary["accuracy"] = float(correct.mean()) if fired.any() else 0.0
    return summary
    # An LF with 2% coverage and 95% accuracy and one with 40% coverage and 70%
    # accuracy are both useful for different reasons; track both.
```

**Put simply.** "Coverage is how often the rule speaks; accuracy is how often it is right when it does. Neither number means anything without the other, so never rank labeling functions by one alone."

The trap is that both metrics are computed over different denominators — coverage over the whole corpus, accuracy over only the fired subset — so an LF can score beautifully on either while being useless. Multiplying them out on the real corpus size is what makes the comparison honest.

| Symbol | What it is |
|--------|------------|
| `L_col` | One column of the label matrix: this LF's vote on every example, `-1` where it abstained |
| `fired` | Boolean mask of the rows where the LF actually voted. Its mean is the coverage |
| `coverage` | Fraction of the whole corpus the LF labels. Denominator = all examples |
| `accuracy` | Fraction correct *among fired rows only*. Denominator = the fired subset, not the corpus |
| `y_dev` | A small hand-labeled dev set — the only way to estimate accuracy at all |
| `ABSTAIN = -1` | The LF declining to vote. Abstention is not an error; it is the LF knowing its scope |

**Walk one example.** The two LFs named in the docstring, scored against the case study's 4M-ticket corpus:

```
   LF        coverage   accuracy   tickets labeled   correct      wrong
   narrow      2%         95%           80,000       76,000       4,000
   broad      40%         70%        1,600,000    1,120,000     480,000

   correct labels:  1,120,000 / 76,000  =  14.7x more from the broad LF
   wrong labels:      480,000 /  4,000  =   120x more from the broad LF
```

The broad LF contributes about fifteen times more correct labels — and a hundred and twenty times more wrong ones. That asymmetry is exactly why you cannot pick one metric and sort. Both LFs belong in the set, and they belong there for different reasons:

- The **narrow, accurate** LF is a near-gold signal on a small slice. When the label model learns per-LF accuracies, this one earns a heavy vote and can outvote several noisy LFs wherever it fires.
- The **broad, noisy** LF is what gets you from 200 labels to a training set at all. Its 480,000 errors are tolerable *only because* the label model knows it is a 70% voter and discounts it accordingly.

**Why majority vote is the wrong aggregator here.** `majority_label_model` gives every non-abstaining LF one equal vote, so three noisy 70% LFs that happen to agree will overrule the 95% LF on the slice where it is nearly always right. Snorkel's `LabelModel` estimates each LF's accuracy — and the correlations between LFs that share a heuristic — so the reliable voter keeps its weight and three copies of the same rule do not count as three independent votes. That distinction is the whole reason weak supervision works, and it is the standard interview probe on this topic.

**The number to watch during LF development.** Coverage is what you optimize early — an LF set covering 40% of 4M tickets yields 1.6M weakly labeled examples, which is what the case study's v0 model trains on. Accuracy is what you optimize late, once coverage is adequate, because past a point adding noisy coverage starts costing more than the extra examples are worth.

---

### LLM as annotator: pre-label, verify, calibrate

An LLM can act as one more labeling function or as the primary pre-labeler. Treated as an oracle it fails silently; treated as a noisy annotator with a measured error rate it is the cheapest labeler available. Gilardi, Alizadeh and Kubli (PNAS, 2023) found ChatGPT zero-shot beat MTurk crowd workers on four of five tweet-annotation tasks at about $0.003 per label, roughly 20x cheaper. Wang et al. (EMNLP Findings, 2021) cut labeling cost 50% to 96% by mixing GPT-3 labels with human labels.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    U[Unlabeled pool] --> P[LLM pre-label<br/>label + confidence]
    G[Gold set<br/>300-500 human labels] --> A[Agreement check<br/>kappa, per-class confusion]
    P --> A
    A -->|kappa below bar| R[Rewrite prompt<br/>or drop LLM]
    A -->|kappa ok| C[Calibrate confidence<br/>on gold set]
    C --> H{calibrated p >= tau?}
    H -->|yes| T[Auto-accept]
    H -->|no| Q[Human review queue]
    Q --> T
    T --> M[Train downstream model]

    class U,G io
    class P,C,M train
    class A,H mathOp
    class R mathOp
    class Q req
    class T base
```

The loop has four checks, each with a number attached:

1. **Agreement with gold.** Label 300 to 500 items by hand, stratified by class, and compute Cohen's kappa between the LLM and the gold labels, plus a per-class confusion matrix. Compare it to human-human kappa on the same items: if two trained annotators reach 0.80 and the LLM reaches 0.78, the LLM is at annotator level for this task. A macro average hides a class the LLM never predicts, so read the per-class recall.
2. **Calibration.** Verbalized confidence ("I am 90% sure") is poorly calibrated. Better signals: the token log-probability of the label, or self-consistency (sample the label 5 times at temperature 0.7 and use the vote share). Fit an isotonic or Platt map from that raw score to P(correct) on the gold set, then choose the auto-accept threshold `tau` that gives the precision you need.
3. **Routing.** Items above `tau` are accepted; the rest go to humans. With a well-calibrated score, 70% to 90% auto-acceptance at 95% precision is a common outcome on clear-cut intent or topic tasks; on subjective tasks (sarcasm, policy edge cases) the accept rate falls and the review queue grows.
4. **Bias audit.** LLM labels carry systematic errors that do not average out: a preference for the first-listed or most generic label, sensitivity to label names (renaming `other` to `none_of_the_above` changes its rate), and dialect or demographic skew (Sap et al., ACL 2019 found toxicity labels skewed against African American English). Shuffle label order across calls, measure the label distribution against gold, and slice agreement by subgroup.

**Cost per label.** For a 400-token prompt (instructions, 10 few-shot examples, the item) and a 5-token answer, 100,000 items is 40M input tokens. At $1 per million input tokens that is $40, and prompt caching of the fixed prefix cuts it further. Self-consistency with 5 samples multiplies the cost by 5. Human review of the 20% low-confidence tail at $0.10 per item adds $2,000, which is where most of the budget goes, so the calibration step that sizes the tail matters more than the per-token price.

**LLM labels inside a label model.** In a Snorkel-style pipeline the LLM is one more column of the label matrix. Two LLM prompts that differ only in wording are highly correlated voters, so the label model must see them as correlated or it will count them twice. The downstream model trained on denoised labels is usually 100x to 1,000x cheaper to serve than the LLM that labeled its data, which is the point of the exercise.

## 7. Real-World Examples

**Snorkel at industrial scale:** Snorkel (Stanford/Google) replaced hand-labeling for many internal classifiers — engineers wrote dozens of labeling functions (patterns, KB lookups, existing models) to generate training labels for millions of examples, matching hand-labeled quality at a fraction of the cost, and crucially making labels *maintainable as code* when policies change.

**NER bootstrapping:** a new entity type with 200 gold sentences is bootstrapped with gazetteer LFs (lists of known entities), pattern LFs (capitalization + context words), and an off-the-shelf NER as one voter; the denoised labels train a BERT-CRF tagger that generalizes beyond the gazetteer — exactly the loop the [NER case study](../case_studies/design_ner_pipeline.md) alludes to.

**Content moderation:** active learning surfaces the borderline content the current model is most unsure about for human review, and those high-value labels are folded back in — far more efficient than randomly sampling mostly-benign content.

**Medical text classification:** clinical labels are expensive, so teams write distant-supervision LFs from billing codes and ontologies (SNOMED/ICD), denoise them, and train a model that outperforms one trained on the small hand-labeled set alone.

**Autonomous-vehicle data engines:** the canonical "data flywheel" — deployed models flag uncertain or rare scenes (active learning), those scenes are labeled and retrained, sharpening the model on its own failure cases. (The LLM analog is `../../llm/data_flywheels_and_continuous_learning/`.)

---

## 8. Tradeoffs

| Dimension | Random labeling | Active learning | Weak supervision |
|-----------|-----------------|-----------------|------------------|
| Label cost | High (label all) | Low (label informative) | Very low (write functions) |
| Label quality | Gold | Gold | Noisy (denoised) |
| Volume | Limited by budget | Limited by budget | Large (programmatic) |
| Setup effort | Trivial | Loop + infra | Write/maintain LFs |
| Main risk | Wastes budget | Sampling/feedback bias | LF noise & correlation |
| Best when | Cheap labels | Expensive expert labels | Domain heuristics exist |

| Active learning: strategy choice | When |
|----------------------------------|------|
| Uncertainty only | Small batches, cheap retrain |
| Uncertainty x diversity (BADGE) | Large batches (avoid redundancy) |
| Query-by-committee / BALD | Need epistemic uncertainty, have ensemble/MC dropout |
| Core-set (diversity only) | Cold start, no reliable model yet |

---

## 9. When to Use / When NOT to Use

### Use active learning when

- Labels are expensive (expert annotators) and unlabeled data is abundant.
- You can retrain and re-query iteratively (the loop is operationally feasible).
- The class boundary is the hard part and you want to spend budget there.

### Use weak supervision when

- Domain experts can articulate rules/heuristics even if they cannot label at scale.
- You need a large training set fast and can tolerate (then denoise) label noise.
- Labels must adapt as policy changes — LFs are code you can edit and re-run.

### When NOT to use them

- Labels are cheap/automatic (logged outcomes, click feedback) — just label more; active learning's overhead is not worth it.
- No reliable model or heuristics exist yet — active learning's uncertainty is meaningless on a model that knows nothing (start with random/diverse seed or weak supervision).
- The task is so subtle that no labeling function beats chance — weak supervision needs sources better than random.

### Watch out for

- Active learning's sampled set is biased by construction, so do not use it as an unbiased test set, and mix in random samples to avoid entrenching blind spots.

---

## 10. Common Pitfalls

### Pitfall 1: Using the actively-labeled set as a test set

```python
# BROKEN: evaluate on the actively-queried examples
# These were chosen BECAUSE the model was uncertain -> they are the hardest,
# most boundary-heavy examples -> test accuracy looks artificially LOW and is
# not representative of real traffic.

# FIX: hold out a separate, RANDOMLY sampled, i.i.d. test set for evaluation.
# Never evaluate on the active-learning queries.
```

### Pitfall 2: Pure-uncertainty batches that are all near-duplicates

```python
# BROKEN: in batch active learning, picking the top-k most uncertain points
batch = np.argsort(entropy)[-100:]
# If the 100 most uncertain points are 100 near-identical images, you pay for
# 100 labels but gain the information of ~1.

# FIX: combine uncertainty with diversity (core-set / BADGE) so the batch covers
# distinct regions of the input space.
```

### Pitfall 3: Feedback loops entrenching blind spots

A model that only ever queries near its current boundary never discovers a whole class or region it is systematically wrong about (because it is *confidently* wrong there, so uncertainty is low). Mitigate by always mixing in a fraction of random/diverse samples and by monitoring the labeled-data distribution against the unlabeled pool.

### Pitfall 4: Treating labeling functions as independent

```python
# BROKEN: majority vote assumes LFs are independent voters.
# If three LFs are copies of the same regex, they triple-count one signal and
# overwhelm a better, independent LF.

# FIX: use a label model (Snorkel LabelModel) that estimates LF accuracies AND
# correlations, so correlated LFs are down-weighted rather than triple-counted.
```

### Pitfall 5: Hard-thresholding weak labels too early

Converting probabilistic weak labels to hard 0/1 before training throws away the label model's confidence and forces the downstream model to treat a 0.55 label like a 0.99 one. Prefer a noise-aware/soft-label loss (train on the probabilistic labels) so the model discounts uncertain examples.

### Pitfall 6: Chasing coverage with low-accuracy LFs

Adding a labeling function that fires often but is barely better than chance injects noise that the label model may not fully cancel. Track each LF's coverage *and* empirical accuracy on a small dev set; prune or fix LFs that are high-coverage but low-accuracy.

### Pitfall 7: Trusting LLM labels without a gold set

A team pre-labeled 200,000 support tickets with an LLM, spot-checked 30 that looked fine, and trained on all of them. In production the `billing_dispute` intent had 41% recall: the LLM mapped most disputes to the generic `billing_question` label, and the 30-item spot check contained 2 disputes. Fix: a stratified gold set of 300 to 500 items, per-class agreement against it before any training run, and a confidence threshold that sends the uncertain tail to humans.

---

## 11. Technologies & Tools

| Tool | Use Case | Notes |
|------|----------|-------|
| Snorkel / Snorkel Flow | Weak supervision: LFs + label model | The reference framework |
| modAL | Active learning loops on scikit-learn | Lightweight, composable strategies |
| small-text | Active learning for text classification | Transformers-friendly |
| baal | Bayesian active learning (MC dropout, BALD) | PyTorch, epistemic acquisition |
| cleanlab | Find label errors / confident learning | Data-centric label cleaning |
| Label Studio / Prodigy | Human-in-the-loop annotation UIs | Prodigy has built-in active learning |
| skweak | Weak supervision for NLP/NER | LF aggregation with HMM label model |
| Label Studio ML backend / Argilla | LLM pre-labels shown to annotators for accept or fix | Keeps the human-verify step inside the annotation UI |

---

## 12. Interview Questions with Answers

**Q: What problem does active learning solve, and how?**
**Short:** Active learning cuts labeling cost by letting the model choose which unlabeled examples are most worth a human label.

Active learning targets the high cost of labeled data by letting the model choose which unlabeled examples are most worth labeling, rather than labeling a random sample. It trains on a small seed set, scores the unlabeled pool with an acquisition function (usually uncertainty), sends the most informative examples to a human, adds those labels, and repeats. By concentrating expensive labeling effort near the decision boundary, it typically reaches a target accuracy with 2-5x fewer labels than random sampling.

**Q: What are the main acquisition functions and how do they differ?**
**Short:** Acquisition functions split into uncertainty (margin, entropy), disagreement (query-by-committee, BALD), and diversity (core-set) strategies.

Uncertainty-based: least confidence (`1 - max p`), margin sampling (`p_top1 - p_top2`, smaller = more ambiguous), and entropy (uses the whole distribution). Disagreement-based: query-by-committee picks points where an ensemble disagrees, and BALD picks points of maximum mutual information (Bayesian). Diversity-based: core-set methods pick points that best cover the feature space regardless of uncertainty. In practice, batch active learning uses hybrids (e.g. BADGE) that multiply uncertainty by diversity so a batch is both informative and non-redundant.

**Q: What is stream-based active learning and when is it preferable to pool-based?**
**Short:** Stream-based active learning decides label-or-not per incoming example, which suits online or storage-constrained systems that cannot store a full pool.

Stream-based active learning decides label-or-not for each incoming example on the fly, rather than scoring a fixed pool. Because it sees examples one at a time and cannot rank the whole dataset, it uses a threshold or a query-probability on the acquisition score to accept or discard each item as it arrives. Prefer it over pool-based when data arrives as a stream and you cannot store or repeatedly rescore a large pool — online systems, edge devices, or storage-constrained settings — accepting that its per-example decisions are less globally optimal than pool ranking.

**Q: Why can't you evaluate an active-learning model on the examples it queried?**
**Short:** Queried examples are the model's hardest, most boundary-heavy points, so scoring accuracy on them understates true performance.

Because those examples were selected *because the model was uncertain about them* — they are the hardest, most boundary-heavy points, not a representative sample of real traffic. Measuring accuracy on them understates true performance and is biased by the acquisition policy. You must keep a separate, randomly sampled i.i.d. test set for evaluation and never test on the queries.

**Q: What is the danger of pure-uncertainty sampling in batch active learning?**
**Short:** Top-k uncertainty sampling in one batch often clusters near-duplicate ambiguous points, wasting labels for little new information.

If you simply take the top-k most uncertain points in one batch, they are often near-duplicates clustered in the same ambiguous region, so you pay for k labels but gain roughly the information of one. The fix is to add a diversity/representativeness term (core-set, BADGE) so the batch spans distinct regions of the input space — combining "where is the model unsure" with "what does the data look like."

**Q: What is weak supervision and how does it differ from active learning?**
**Short:** Weak supervision programmatically generates noisy labels via labeling functions, while active learning selects which few examples get a human label.

Weak supervision generates training labels *programmatically* via labeling functions (heuristics, patterns, KB lookups, existing models) that emit noisy, conflicting, partial labels, then denoises them with a label model into probabilistic labels — producing a large training set without hand-labeling. Active learning instead reduces the *number* of gold labels a human must provide by choosing the most informative ones. They are complementary: weak supervision gives broad noisy coverage cheaply; active learning spends scarce gold labels where they matter most.

**Q: How does a label model combine noisy labeling functions better than majority vote?**
**Short:** A label model estimates each labeling function's accuracy and correlations from agreement patterns, so it outweighs noisy correlated functions.

Majority vote treats every labeling function as an equally-reliable, independent voter, so it over-trusts correlated or inaccurate functions. A label model (e.g. Snorkel's) estimates each function's accuracy and the correlations between functions — typically without ground truth, using the agreement/disagreement structure across the label matrix — and weights them accordingly, so a reliable independent function can outvote several noisy correlated ones. The output is a probabilistic label per example.

**Q: Why train a downstream model on weak labels instead of just using the label model's output?**
**Short:** A downstream model trained on weak labels generalizes beyond labeling-function coverage and can label examples no function fired on.

The label model only labels examples that at least one labeling function covers, and only as well as the functions allow. Training a downstream model (e.g. BERT) on the probabilistic labels lets it *generalize beyond LF coverage* — it learns the underlying features and can label examples no function fired on, smoothing over individual LF noise. This generalization is the whole point: LFs are a means to a training set, not the final classifier.

**Q: Why train on soft probabilistic weak labels instead of hard-thresholding them to 0/1 first?**
**Short:** Hard-thresholding discards the label model's confidence and injects overconfident noise that a soft-label loss instead down-weights.

Hard-thresholding weak labels to 0/1 discards the label model's confidence and forces the downstream model to treat a 0.55 label exactly like a 0.99 one. Weak supervision produces *probabilistic* labels precisely because the sources disagree; collapsing a 0.55 to a hard 1 injects overconfident noise the downstream model then fits as if it were certain. Train with a noise-aware/soft-label loss (e.g. cross-entropy against the probabilistic target) so uncertain examples contribute less gradient and the model naturally down-weights the label model's borderline calls.

**Q: What metrics describe a labeling function's quality?**
**Short:** Coverage, empirical accuracy where it fires, and conflict/overlap with other functions together describe a labeling function's quality.

Coverage (the fraction of examples it labels rather than abstains on), empirical accuracy where it fires (measured on a small dev set), and its conflict/overlap with other functions. A high-coverage low-accuracy function injects noise; a low-coverage high-accuracy function is a precise but narrow signal. You want a portfolio of functions that together cover the data while the label model resolves their conflicts; track all three and prune functions that are high-coverage but near-chance.

**Q: What is distant supervision and how does it generate weak labels?**
**Short:** Distant supervision heuristically labels text by aligning it to a knowledge base, trading noisy coverage for zero hand-annotation.

Distant supervision aligns unlabeled text to an external knowledge base to generate noisy labels automatically, without any hand-annotation. The classic use is relation extraction: if a KB says two entities are related, every sentence mentioning both entities is heuristically labeled with that relation — cheap coverage at the cost of noise (many such sentences do not actually express the relation). In practice it becomes one labeling function among several (e.g. billing-code or SNOMED/ICD lookups for medical text), and a label model denoises it against the other sources rather than trusting it outright.

**Q: What is the feedback-loop/bias risk in active learning?**
**Short:** Uncertainty-driven querying can ignore regions where the model is confidently wrong, entrenching blind spots and skewing the labeled set.

Because the model selects its own labeling targets based on its current uncertainty, it can systematically ignore regions where it is *confidently wrong* (low uncertainty, high error), entrenching blind spots and never discovering an entire under-represented class. The labeled set also becomes non-representative of the data distribution. Mitigate by mixing in random/diverse samples each round, monitoring the labeled distribution against the unlabeled pool, and never reusing the queried set as a test set.

**Q: How does active learning relate to uncertainty quantification?**
**Short:** Good active learning targets epistemic uncertainty, which more labels resolve, rather than aleatoric noise that labeling cannot fix.

Active learning's uncertainty-based acquisition *is* an uncertainty estimate, and it specifically wants *epistemic* uncertainty — the model's ignorance, which more labels can fix — not aleatoric noise, which they cannot. Querying high-aleatoric (inherently ambiguous) points wastes budget on examples no amount of labeling resolves. So good active learning uses epistemic signals (ensemble/BALD disagreement) rather than raw softmax. See `../uncertainty_quantification_and_conformal_prediction/`.

**Q: What is pseudo-labeling and what is its main risk?**
**Short:** Pseudo-labeling trains on the model's own confident predictions on unlabeled data, risking confirmation bias that amplifies its mistakes.

Pseudo-labeling (self-training) uses the current model's confident predictions on unlabeled data as if they were true labels, adds them to training, and repeats. Its main risk is confirmation bias: the model reinforces its own mistakes, since wrong-but-confident pseudo-labels get baked in and amplified each round. Mitigations include high confidence thresholds, calibration before thresholding, only adding a limited number per round, and consistency regularization (FixMatch) that ties pseudo-labels to agreement across augmentations.

**Q: What is consistency regularization (e.g. FixMatch) and how does it use unlabeled data?**
**Short:** FixMatch pseudo-labels a weakly augmented view above a confidence threshold, then trains the model to match it on a strongly augmented view.

Consistency regularization enforces that a model gives the same prediction to two augmentations of the same unlabeled input, turning unlabeled data into a training signal. FixMatch operationalizes this: it takes a *weakly* augmented view, keeps its prediction as a pseudo-label only when confidence exceeds a threshold, then trains the model to match that pseudo-label on a *strongly* augmented view of the same image. It combines pseudo-labeling with consistency, and the confidence gate plus strong augmentation are what keep it from collapsing into the confirmation bias that plagues naive self-training.

**Q: You have 200 labeled examples and 2 million unlabeled. How do you build a production NER model?**
**Short:** Bootstrap a BERT-CRF NER model with weak-supervision labeling functions for coverage, then refine it with active learning on uncertain sentences.

Bootstrap with weak supervision: write gazetteer LFs (known entity lists), pattern LFs (capitalization plus trigger words), and use an off-the-shelf NER as one noisy voter; denoise with a label model to get probabilistic labels over a large slice of the 2M. Train a BERT-CRF on those weak labels so it generalizes beyond the gazetteers. Then run active learning: have the model flag its most uncertain sentences, have a human gold-label a few hundred (entity-level), fold them in, and iterate. Keep a separate randomly-sampled gold test set throughout.

**Q: What is data-centric AI and why has it gained traction?**
**Short:** Data-centric AI fixes label errors and coverage gaps instead of tuning architecture, since label noise now caps accuracy more than model choice.

Data-centric AI holds the model architecture fixed and systematically improves the *data* — fixing label errors, improving coverage and consistency, and balancing classes — as the primary way to raise performance. It gained traction because, on many real problems, label noise and gaps cap accuracy more than model choice does, and modern architectures are mature enough that another tweak yields less than cleaner data. Active learning, weak supervision, and label-error detection (e.g. cleanlab) are its core tools.

**Q: How do you decide between buying more labels, active learning, and weak supervision?**
**Short:** Buy labels when they are cheap and automatic, use active learning when experts must label sparingly, use weak supervision when rules can scale.

If labels are cheap/automatic (logged outcomes, clicks), just collect more — the overhead of clever selection is not worth it. If labels require expensive experts and you have abundant unlabeled data and a workable model, active learning maximizes accuracy per label. If experts can express rules but cannot label at scale, or you need a large set fast and can tolerate denoised noise, weak supervision wins. They combine well: weak supervision for broad coverage, active learning to spend the scarce gold labels at the boundary.

**Q: An LLM labels your data with 92% accuracy on a random sample. Why might that still be unsafe to train on?**
**Short:** Overall accuracy hides per-class failure and systematic bias; check per-class agreement on a stratified gold set and route low-confidence items to humans.

A random sample is dominated by the majority classes, so 92% overall can coexist with 40% recall on a rare class the business cares about. LLM errors are also systematic, not random: a preference for generic or first-listed labels, label-name sensitivity, and dialect skew. Systematic errors do not average out in training; the downstream model learns them. Measure Cohen's kappa and per-class recall against a stratified gold set of 300 to 500 items, compare against human-human kappa, slice by subgroup, and send items below a calibrated confidence threshold to human review.

**Q: How do you turn an LLM's confidence into a threshold for auto-accepting its labels?**
**Short:** Use label log-probs or self-consistency vote share, calibrate it to P(correct) on a gold set with isotonic or Platt scaling, then pick the threshold that meets the target precision.

Verbalized confidence is poorly calibrated, so do not threshold on it directly. Take the label token's log-probability, or sample the label several times (for example 5 at temperature 0.7) and use the vote share. On a held-out gold set, fit an isotonic or Platt map from that score to P(correct). Sweep the threshold and pick the lowest one whose accepted set meets the precision target, for example 95%. Everything below goes to humans. Recalibrate when the prompt, the model version, or the input distribution changes, since each one moves the score scale.

**Q: What is the cold-start problem in active learning and how do you handle it?**
**Short:** Early on an untrained model's uncertainty is meaningless, so seed with random or diversity sampling before switching to uncertainty-based acquisition.

At the start there is no reliable model, so uncertainty estimates are meaningless — everything looks uncertain or the model is confidently wrong everywhere. Bootstrapping with uncertainty sampling can pick useless or outlier points. Handle it by seeding with a random or diversity-based (core-set) sample to cover the space, or by using weak supervision to produce an initial model, and only switch to uncertainty-based acquisition once the model is good enough for its uncertainty to be informative.

---

## 13. Best Practices

1. Always keep a separate, randomly-sampled i.i.d. test set; never evaluate on actively-queried examples.
2. For batch active learning, combine uncertainty with diversity (BADGE/core-set) so batches are informative *and* non-redundant.
3. Prefer epistemic uncertainty (ensembles/BALD) over raw softmax for acquisition; querying aleatoric noise wastes budget.
4. Mix a fraction of random samples into every active-learning round to avoid feedback-loop blind spots, and monitor the labeled vs unlabeled distribution.
5. Solve the cold start with a random/diverse seed or weak supervision before trusting uncertainty.
6. Track coverage *and* accuracy for every labeling function; prune high-coverage low-accuracy ones.
7. Use a label model that accounts for LF correlations (not plain majority vote), and train the downstream model on soft/probabilistic labels.
8. Treat labeling functions as maintained code (versioned, tested, reviewed) so labels can adapt when policy changes — a core advantage over one-off hand labels.
9. Combine the two: weak supervision for broad cheap coverage, active learning to place the scarce gold labels where they matter.

---

## 14. Case Study

**Scenario: bootstrapping an intent classifier from a near-empty label budget.** A support team needs a 30-intent classifier over 4 million historical tickets but has only 200 hand-labeled examples and a small annotation budget (~1,500 more labels). A model trained on 200 examples across 30 classes is useless. The plan: weak supervision to create a large noisy training set, then active learning to spend the 1,500 gold labels where they most help.

**Step 1 — Weak supervision for broad coverage.** Domain experts (support leads) write ~40 labeling functions: keyword/pattern LFs ("password" + "reset" -> account_access), a gazetteer of product names mapped to product intents, and an off-the-shelf zero-shot classifier as one noisy voter.

```python
L = apply_lfs(ticket_texts, lfs)             # 4M x 40 label matrix (-1 = abstain)
# Snorkel LabelModel learns per-LF accuracy + correlations, not majority vote:
# from snorkel.labeling.model import LabelModel
# label_model = LabelModel(cardinality=30); label_model.fit(L)
# probs = label_model.predict_proba(L)
```

Coverage analysis shows the LFs label ~1.6M tickets with usable confidence; some intents (rare billing edge cases) have near-zero coverage — flagged for active learning.

**Step 2 — Train a downstream model on soft labels.** A DistilBERT classifier trains on the ~1.6M probabilistic labels with a soft-label loss, generalizing beyond LF coverage to label tickets no function fired on. This v0 model reaches ~0.71 macro-F1 — weak, but a real starting point.

**Step 3 — Active learning for the scarce gold budget.** Using the v0 model, run uncertainty-plus-diversity acquisition, prioritizing the low-coverage intents:

```python
probs = model.predict_proba(X_unlabeled)
batch = uncertainty_then_diversity(probs, embeddings, batch_size=300)
# experts gold-label these 300; add to training; retrain; repeat ~5 rounds (1,500 labels)
```

Each round targets the boundary and the under-covered intents rather than re-labeling easy, well-covered tickets.

**Broken -> fix during the build:** the first active-learning round queried 300 of the most uncertain tickets and they were nearly all the same two ambiguous intents phrased slightly differently.

```python
# BROKEN: pure uncertainty -> redundant batch
batch = np.argsort(predictive_entropy(probs))[-300:]   # ~280 near-duplicates

# FIX: uncertainty to shortlist, then farthest-point diversity to spread the batch
batch = uncertainty_then_diversity(probs, embeddings, batch_size=300,
                                   candidate_pool=3000)
```

A second issue: the team initially evaluated on the queried tickets and panicked at a 0.55 "accuracy" — until they realized those were the hardest examples by construction and moved evaluation to a held-out random gold set.

**Outcome.** After weak supervision plus five active-learning rounds (1,500 gold labels total), macro-F1 reaches ~0.86 — versus ~0.71 from weak supervision alone and far above anything 200 labels could produce. The rare intents, deliberately targeted by active learning, go from ~0.3 to ~0.7 F1. The labeling functions remain in version control, so when the product adds a new feature the team edits an LF and regenerates labels instead of re-annotating from scratch.

**Where the budget actually went.** The headline claim in §1 — active learning reaches a target with "often 2-5x fewer" labels — is worth pushing real numbers through, because it is the number that justifies the entire loop to a budget holder.

**Stated plainly.** "If uncertainty sampling is `k` times more label-efficient than random, then the `N` labels you spent buy you what `k × N` random labels would have — and the saving is the `(k-1) × N` labels you never had to pay for."

| Symbol | What it is |
|--------|------------|
| `N` | Gold labels actually purchased. Here `1,500`, spread over 5 rounds of 300 |
| `k` | Label-efficiency multiplier vs random sampling. The stated range is `2-5x` |
| `k × N` | Random-equivalent budget: how many random labels would reach the same accuracy |
| `(k-1) × N` | Labels saved outright |
| `1 - 1/k` | The same saving as a percentage of the random-equivalent budget |

**Walk one example.** The case study's own `1,500`-label spend, evaluated across the stated efficiency range:

```
   efficiency k    labels bought    random-equivalent    labels saved    % saved
       2x             1,500              3,000              1,500        50.0%
       3x             1,500              4,500              3,000        66.7%
       5x             1,500              7,500              6,000        80.0%

   round structure:  1,500 / 300 = 5 rounds, each retraining before the next
```

Even at the pessimistic end of the range the team avoids buying 1,500 expert labels; at the middle it avoids 3,000. That is the argument for the loop, and note it is a *multiplier on whatever budget you have*, so it grows in absolute terms exactly when labels are most expensive.

**The saving compounds with weak supervision, it does not merely add.** The two techniques attack different denominators. Weak supervision moved the starting point from 200 labels to 1.6M weak ones (40% coverage of the 4M corpus), lifting macro-F1 from unusable to `0.71`. Active learning then spent 1,500 gold labels to move `0.71 -> 0.86`, a `+0.15` gain. Spending those same 1,500 labels from a cold start — no weak supervision, 30 classes, 50 labels per class — would not have produced a usable model at all. The gain per gold label is `0.15 / 1,500 = 0.0001 F1 per label`, which sounds negligible until you notice it is the difference between shipping and not shipping.

**Where the biggest per-label return showed up.** The rare intents went from `~0.3` to `~0.7` F1 — a `+0.40` gain against the `+0.15` overall — precisely because acquisition was steered at the LF-uncovered classes. Uniform random labeling over 4M tickets would have allocated labels in proportion to class frequency, so the rare intents would have received almost none of the 1,500 and stayed at `0.3`. Choosing *where* the budget lands is worth more here than the size of the budget.

**Interview discussion points.** Why 200 labels demanded weak supervision rather than straight active learning; why the downstream model must generalize beyond LF coverage; how a correlation-aware label model beats majority vote; why the first uncertainty-only batch was redundant and how diversity fixed it; and why evaluating on queried examples gave a misleadingly low number.

---

## See Also

- [uncertainty_quantification_and_conformal_prediction](../uncertainty_quantification_and_conformal_prediction/uncertainty_quantification_and_conformal_prediction.md) — epistemic uncertainty is the acquisition signal
- [data_pipelines_and_processing](../data_pipelines_and_processing/data_pipelines_and_processing.md) — the data infrastructure behind labeling loops
- [natural_language_processing](../natural_language_processing/natural_language_processing.md) — NER/classification tasks these techniques bootstrap
- [case_studies/design_ner_pipeline.md](../case_studies/design_ner_pipeline.md) — active learning in an NER pipeline
- `../../llm/data_flywheels_and_continuous_learning/` — the LLM analog of the data-engine loop
- `../../llm/synthetic_data_generation/` — generating training data with LLMs (a modern weak-supervision source)
- [LLM evaluation and benchmarks](../../llm/evaluation_and_benchmarks/evaluation_and_benchmarks.md): the LLM-as-judge biases that also affect LLM labelers
