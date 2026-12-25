# Information Theory for ML

## 1. Concept Overview

Information theory, founded by Claude Shannon in his 1948 paper "A Mathematical Theory of Communication" (Bell System Technical Journal), provides the mathematical framework for quantifying information, uncertainty, and the cost of encoding messages. In machine learning, information theory concepts appear throughout: entropy measures the uncertainty in a label distribution, cross-entropy loss is the standard classification objective, KL divergence regularizes variational autoencoders and knowledge distillation, mutual information drives feature selection, and information gain is the splitting criterion in decision tree learning.

The core insight of information theory is that the more uncertain an outcome is, the more information its occurrence conveys. A coin flip (50/50) conveys 1 bit of information; a fair die provides log2(6) ≈ 2.58 bits; a certain outcome provides 0 bits (you already knew it would happen).

---

## 2. Intuition

> **One-line analogy**: Entropy is the average surprise of a probability distribution — a distribution that is always surprising (uniform) has maximum entropy; one that is never surprising (deterministic) has zero entropy.

**Mental model**: Imagine you are guessing the next word in a sentence. After "The cat sat on the ___", you are not very uncertain — "mat", "floor", "chair" are likely. After "I like ___", you are very uncertain — the next word could be almost anything. The latter context has higher conditional entropy H(next_word | context). Language models try to reduce this entropy by conditioning on longer, richer contexts.

**Why it matters**: Cross-entropy loss is not just a convenient differentiable loss — it is the information-theoretic optimal encoding cost when your predicted distribution is q and the true distribution is p. Minimizing it pushes q toward p. KL divergence measures the inefficiency of using q instead of p. Understanding these connections prevents common mistakes like using MSE for classification or misinterpreting model confidence scores.

**Key insight**: H(p, q) = H(p) + KL(p || q). Cross-entropy decomposes into the irreducible entropy of the true distribution (H(p)) plus the KL divergence penalty for using the wrong distribution (KL(p||q)). Since H(p) is fixed by the data, minimizing cross-entropy = minimizing KL divergence = making q as close to p as possible.

---

## 3. Core Principles

- **Self-information**: I(x) = -log p(x); the information content of a single outcome; rare events carry more information.
- **Entropy**: H(X) = -sum_x p(x) log p(x) = E[-log p(X)]; expected information content; measures uncertainty of a distribution.
- **Joint entropy**: H(X,Y) = -sum_{x,y} p(x,y) log p(x,y); uncertainty in two variables jointly.
- **Conditional entropy**: H(Y|X) = H(X,Y) - H(X); remaining uncertainty in Y after observing X.
- **Cross-entropy**: H(p,q) = -sum_x p(x) log q(x); cost of encoding samples from p using code optimized for q.
- **KL divergence**: KL(p||q) = sum_x p(x) log(p(x)/q(x)); always >= 0 (Gibbs inequality); not symmetric.
- **Mutual information**: I(X;Y) = H(X) - H(X|Y) = KL(p(x,y) || p(x)p(y)); shared information; 0 for independent variables.
- **Information gain**: IG = H(parent) - [weighted sum of H(children)]; used as split criterion in decision trees.
- **Log base convention**: log_2 gives bits; ln gives nats; log_10 gives hartleys. ML almost always uses ln (natural log) for gradient compatibility.

### Decoding Entropy: H(X) = -sum_x p(x) log p(x)

**In plain terms.** "Entropy is the average surprise you feel when you watch this random variable, measured in bits — how many yes/no questions you need, on average, to pin down the outcome."

That framing explains why the formula multiplies two things. `-log p(x)` is the surprise of one outcome (rare outcome, big surprise), and `p(x)` is how often you actually feel it. Entropy is the surprise *weighted by how often it happens*, which is why a lopsided coin has low entropy: the surprising outcome almost never occurs.

| Symbol | What it is |
|--------|------------|
| `X` | The random variable — the thing whose outcome you do not yet know |
| `p(x)` | How often outcome `x` happens. All the `p(x)` add to 1 |
| `-log2 p(x)` | Surprise of outcome `x`, in bits. `p = 0.5` gives 1 bit; `p = 0.1` gives 3.32 bits; `p = 1` gives 0 bits |
| `sum_x` | Go through every possible outcome and add up its contribution |
| `p(x) x -log2 p(x)` | This outcome's share of the average — surprise, discounted by how rare it is |
| `H(X)` | The total. Bits of uncertainty per draw |

**Walk one example with real numbers.** Three distributions, all in bits (`log2`), rounded to 3 decimals:

```
  outcome           p       surprise = -log2(p)     contribution = p x surprise
  ------------------------------------------------------------------------------
  FAIR COIN
    heads         0.500          1.000 bits                 0.500
    tails         0.500          1.000 bits                 0.500
                                       H = 0.500 + 0.500  = 1.000 bits

  BIASED COIN (0.9 / 0.1)
    heads         0.900          0.152 bits                 0.137
    tails         0.100          3.322 bits                 0.332
                                       H = 0.137 + 0.332  = 0.469 bits

  FAIR DIE (six faces, each p = 1/6)
    each face     0.167          2.585 bits                 0.4308
                                       H = 6 x 0.4308     = 2.585 bits
```

Read the middle case carefully — it is the one that teaches the formula. Tails is by far the
more surprising outcome (3.322 bits versus 0.152), yet it contributes *less than the whole
distribution's average would suggest* once you weight it by its 0.1 probability. The fair coin
needs a full 1 bit per flip to transmit; the 0.9/0.1 coin needs only 0.469 bits, because a good
code spends a short symbol on the common outcome; the die needs 2.585 bits because there are more
ways to be wrong. Entropy is exactly the compression floor: you cannot encode fair-die rolls in
fewer than 2.585 bits each, no matter how clever the scheme.

**Why the minus sign is there and what breaks without it.** Probabilities are at most 1, so
`log p(x)` is always zero or negative. Without the leading minus, entropy would come out negative
and "more uncertain" would read as "more negative" — the sign flip is what turns a log-probability
into a positive surprise count. The other convention that matters is `0 x log 0 = 0`: an outcome
that never happens should contribute nothing, but NumPy evaluates it as `0 x -inf = nan`, which is
why the code below clips probabilities to `1e-12` before taking the log.

### Decoding Cross-Entropy and KL Divergence

**What this actually says.** "Cross-entropy H(p,q) is what you actually pay to encode reality `p` using a codebook built for your belief `q`; KL divergence is the *surcharge* — the extra bits you burn purely because your codebook was wrong."

The framing matters because it explains the identity `H(p,q) = H(p) + KL(p||q)` without algebra: total bill = unavoidable floor + penalty for being wrong. Training a classifier can only shrink the penalty, never the floor.

| Symbol | What it is |
|--------|------------|
| `p(x)` | The true distribution — reality, what actually shows up |
| `q(x)` | Your model's predicted distribution — the codebook you built |
| `-log2 q(x)` | Length of the codeword *your* scheme assigns to outcome `x` |
| `H(p,q)` | Average codeword length you actually pay, since `x` arrives at rate `p(x)` |
| `H(p)` | The floor. What a perfect codebook built for `p` would cost |
| `log2(p(x)/q(x))` | Per-outcome overpayment. Zero when you predicted that outcome exactly right |
| `KL(p to q)` | The average overpayment. Always >= 0, and exactly 0 only when `q = p` |

**Walk one example with real numbers.** True distribution `p = [0.50, 0.25, 0.25]`, model `q = [0.25, 0.25, 0.50]` — the model has the first and third classes backwards. All values in bits, exact:

```
  class    p       q      -log2 q    p x -log2 q     -log2 p    p x -log2 p    p x log2(p/q)
  -----------------------------------------------------------------------------------------
    A     0.50    0.25     2.0         1.00           1.0         0.50            +0.50
    B     0.25    0.25     2.0         0.50           2.0         0.50             0.00
    C     0.25    0.50     1.0         0.25           2.0         0.50            -0.25
  -----------------------------------------------------------------------------------------
                        H(p,q) =       1.75         H(p) =        1.50    KL =    +0.25

  Check the identity:   H(p) + KL(p||q)  =  1.50 + 0.25  =  1.75  =  H(p,q)   exact
```

The result means: reality carries 1.50 bits of genuine uncertainty that no model can remove, and
this particular wrong model makes you spend 1.75 bits per sample — a 0.25-bit-per-sample tax, about
17% waste. Train `q` toward `p` and the 0.25 falls toward 0; the 1.50 never moves.

Note the class-C row: `p x log2(p/q)` is *negative* there, because the model put more mass on C
than reality does, which is locally cheap. KL is still positive overall — that is exactly the
content of Gibbs' inequality. Individual outcomes can be bargains; the average never is.

**Why KL is asymmetric and what breaks if you forget.** The sum is weighted by `p(x)`, the *first*
argument, so the two directions ask different questions. `KL(p||q)` is huge wherever `p` has mass
and `q` has none — it punishes a model for missing something real, so it spreads `q` out
(mean-seeking). `KL(q||p)` is huge wherever `q` has mass and `p` has none — it punishes
hallucination, so `q` shrinks onto one peak (mode-seeking). Pick the wrong direction and your VAE
either smears across a valley that has no data or collapses onto a single mode; see the two
xychart panels in Section 5 for exactly this pair of failures.

### Decoding Mutual Information: I(X;Y) = H(X) - H(X|Y)

**What it means.** "Mutual information is how much your uncertainty about one variable shrinks the moment somebody tells you the other — measured in bits of uncertainty removed."

Written that way, the two standard forms stop looking like separate facts. `H(X) - H(X|Y)` is literally "uncertainty before minus uncertainty after," and `H(X) + H(Y) - H(X,Y)` is the same quantity counted from the overlap side: add the two circles, subtract the union, what is left is the intersection.

| Symbol | What it is |
|--------|------------|
| `H(Y)` | Uncertainty about `Y` before you know anything |
| `H(Y given X)` | Uncertainty about `Y` that survives after `X` is revealed |
| `H(X,Y)` | Uncertainty in the pair, treating each `(x,y)` cell as one outcome |
| `p(x,y)` | Joint probability — how often that specific combination occurs |
| `p(x)p(y)` | What the joint *would* be if the two were independent |
| `I(X;Y)` | Bits of uncertainty removed. `0` means knowing `X` tells you nothing about `Y` |

**Walk one example with real numbers.** `X` = weather (rain / dry), `Y` = did the person carry an umbrella. The joint table, all four cells summing to 1:

```
                     Y = umbrella    Y = none     p(x)
    X = rain             0.40          0.10       0.50
    X = dry              0.10          0.40       0.50
    p(y)                 0.50          0.50       1.00

  Marginals are both fair coins:   H(X) = 1.000 bits    H(Y) = 1.000 bits

  Joint entropy over the four cells:
    H(X,Y) = -[0.40 log2 0.40  x2  +  0.10 log2 0.10  x2]
           = -[2(0.40)(-1.3219) + 2(0.10)(-3.3219)]
           = 1.058 + 0.664
           = 1.722 bits

  I(X;Y) = H(X) + H(Y) - H(X,Y) = 1.000 + 1.000 - 1.722 = 0.278 bits
```

Cross-check it the other way, which is the reading that actually builds intuition:

```
  Told "it rained", the umbrella odds become 0.40/0.50 = 0.80 vs 0.10/0.50 = 0.20.
  Entropy of that 0.8/0.2 coin, -0.8 log2 0.8 - 0.2 log2 0.2:  H(Y | X = rain) = 0.722 bits
  By symmetry the dry branch is identical, so                 H(Y | X)        = 0.722 bits

  I(X;Y) = H(Y) - H(Y|X) = 1.000 - 0.722 = 0.278 bits        same answer
```

The result means: knowing the weather removes 0.278 of the 1.000 bits of uncertainty about the
umbrella — roughly 28% of the question answered, no more. The two are clearly related but far from
determined. Push the table to a perfect `0.50 / 0.00 / 0.00 / 0.50` diagonal and `H(Y|X)` drops to
0, so `I(X;Y) = 1.000` bits, the maximum: weather would tell you everything. Flatten it to `0.25`
in every cell and `H(X,Y) = 2.000`, so `I(X;Y) = 0` — independence, and a useless feature.

**Why this is the right feature-selection score and where it fails.** `I(feature; target)` needs no
assumption of linearity; `Y = X^2` with symmetric `X` has Pearson correlation 0 but high MI, so MI
catches dependencies correlation is blind to. What it does not catch is *redundancy*: two duplicate
copies of the same good feature both score 0.278 here, and ranking by MI alone would keep both.
That is the gap mRMR closes by subtracting the MI between already-selected features.

---

## 4. Types / Architectures / Strategies

### 4.1 Divergence Measures

| Measure | Formula | Symmetric? | Zero iff | ML Use |
|---------|---------|-----------|---------|--------|
| KL(p||q) | sum p log(p/q) | No | p = q | Forward KL: maximum-likelihood / cross-entropy training, knowledge distillation (p = teacher, q = student) |
| KL(q||p) | sum q log(q/p) | No | p = q | Reverse KL: variational inference and the VAE ELBO, where q is the approximating distribution being optimized |
| JS divergence | (KL(p||m) + KL(q||m))/2, m=(p+q)/2 | Yes | p = q | GAN training (original) |
| Total variation | (1/2) sum |p-q| | Yes | p = q | Theoretical analysis |
| Wasserstein | Earth Mover's Distance | Yes | p = q | WGAN; robust to support mismatch |

### 4.2 Entropy in Decision Trees

**Entropy criterion (ID3, C4.5)**: Split on the feature that maximizes information gain = H(Y) - H(Y | feature). Prefers balanced splits.

**Gini impurity (CART)**: G = 1 - sum p_i^2. Faster to compute (no logarithm). Empirically very similar results to entropy. sklearn's `DecisionTreeClassifier` uses Gini by default.

**For k classes**: Entropy is maximized (= log_2(k)) when all classes are equally probable. Gini is maximized (= 1 - 1/k) at the same point. Both are minimized (= 0) for pure nodes.

#### Decoding Information Gain: IG = H(parent) - sum_c (n_c / n) H(child_c)

**The idea behind it.** "Measure how confused the node is, split it, measure how confused the two halves are on average, and keep the difference — that difference is how many bits of confusion the question bought you."

The weighting is the part people skip and it is the part that makes the score honest. A split that carves off three perfectly pure samples out of a thousand is nearly useless, and multiplying each child's entropy by its share of the data is what says so.

| Symbol | What it is |
|--------|------------|
| `H(parent)` | Entropy of the class labels before the split — the confusion you start with |
| `n_c / n` | Share of the samples that landed in child `c`. The children's shares add to 1 |
| `H(child_c)` | Entropy of the labels inside that child — leftover confusion in that branch |
| `sum_c (n_c/n) H(child_c)` | Weighted average confusion after the split |
| `IG` | Bits of confusion removed. `0` = the split told you nothing |

**Walk one example with real numbers.** A node of 100 samples, 50 positive and 50 negative, split by a feature that sends 50 samples each way:

```
  parent   100 samples   50 pos / 50 neg   p = 0.500        H = 1.000 bits

  child L   50 samples   45 pos /  5 neg   p = 0.900        H = 0.469 bits
  child R   50 samples    5 pos / 45 neg   p = 0.100        H = 0.469 bits

  weighted children = (50/100) x 0.469 + (50/100) x 0.469 = 0.469 bits

  IG = 1.000 - 0.469 = 0.531 bits
```

Each child is the 0.9/0.1 coin from the entropy table — same 0.469 bits. The result means this one
question resolved 0.531 of the node's 1.000 bits, a bit over half the uncertainty. A split that
left both children at 50/50 would score `1.000 - 1.000 = 0` bits and would be rejected; a split
producing two pure children would score `1.000 - 0 = 1.000` bits, the ceiling for a binary label.

**Why IG alone is not enough.** Because `H(child)` collapses to 0 whenever a child holds a single
sample, a high-cardinality feature like a user ID scores near-maximum IG by shattering the node
into 100 pure singletons — perfect on the training set, worthless afterward. C4.5's gain ratio
divides IG by `H(feature)` (the entropy of the split itself, which is large exactly when the
feature has many values), and that denominator is what cancels the cheat.

### 4.3 Information Theory in Neural Networks

**Cross-entropy loss**: standard for classification; connects to MLE under categorical distribution.

**KL divergence in VAEs**: ELBO = E[log p(x|z)] - KL(q(z|x) || p(z)); the KL term penalizes divergence of the learned posterior from the Gaussian prior, regularizing the latent space. Note the approximating distribution q sits in the first argument, so this is a reverse (mode-seeking) KL — and because it is exactly 0 when q(z|x) = p(z) for every x, it is also what drives posterior collapse rather than preventing it (see Section 10, Pitfall 2).

**Mutual information maximization**: InfoNCE loss (used in contrastive learning, SimCLR, CLIP) maximizes a lower bound on mutual information between views of the same data.

**Minimum Description Length (MDL)**: model selection principle — prefer the model that most compresses the data; connected to Kolmogorov complexity and Bayesian evidence.

---

## 5. Architecture Diagrams

### Entropy, Cross-Entropy, and KL Decomposition

```mermaid
xychart-beta
    title "Cross-entropy decomposes: H(p,q) = H(p) + KL(p||q), in nats"
    x-axis ["H(p) entropy", "H(p,q) cross-entropy", "KL(p||q) divergence"]
    y-axis "nats" 0 --> 1.0
    bar [0.802, 0.829, 0.027]
```

For the true labels p = [0.7, 0.2, 0.1] and model softmax q = [0.6, 0.3, 0.1], the
irreducible entropy H(p) = 0.802 nats plus the KL penalty 0.027 nats sum exactly to the
cross-entropy 0.829 nats. Since H(p) is fixed by the data, training can only shrink the
small KL bar toward zero — minimizing cross-entropy is minimizing KL(p||q).

### Information Gain in Decision Tree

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

    root["Root: 60 pos / 40 neg\nH(root) = 0.971 bits"]
    root -->|"split on Feature A"| aL["Left: 50p / 5n\nH = 0.439"]
    root -->|"split on Feature A"| aR["Right: 10p / 35n\nH = 0.764"]
    aL --> aW["Weighted children\n0.55×0.439 + 0.45×0.764 = 0.586 bits"]
    aR --> aW
    aW --> aIG["IG(A) = 0.971 - 0.586 = 0.385 bits"]
    root -->|"split on Feature B"| bL["Left: 30p / 20n\nH = 0.971"]
    root -->|"split on Feature B"| bR["Right: 30p / 20n\nH = 0.971"]
    bL --> bW["Weighted children\n0.50×0.971 + 0.50×0.971 = 0.971 bits"]
    bR --> bW
    bW --> bIG["IG(B) = 0.971 - 0.971 = 0 bits (useless)"]
    aIG --> pick["Choose Feature A\nhigher information gain"]
    bIG --> pick

    class root base
    class aL,aR,bL,bR io
    class aW,bW mathOp
    class aIG train
    class bIG lossN
    class pick train
```

Both candidate features start from the same parent entropy, 0.971 bits. Feature A's
split purifies the children (weighted child entropy drops to 0.586), so IG = 0.385 bits;
Feature B leaves each child as impure as the parent, so IG = 0. The tree greedily selects
the highest-IG feature — Feature A.

### KL Divergence Direction Matters

The true distribution p (bars) is bimodal; the fitted approximation q (line) is a single
Gaussian. Minimizing each KL direction drags q to a different place.

```mermaid
xychart-beta
    title "Forward KL(p||q): mean-seeking — q smears to cover BOTH modes"
    x-axis [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
    y-axis "probability" 0 --> 0.5
    bar "true p" [0.001, 0.018, 0.12, 0.222, 0.12, 0.018, 0.002, 0.018, 0.12, 0.222, 0.12, 0.018, 0.001]
    line "fitted q" [0.036, 0.051, 0.067, 0.084, 0.098, 0.108, 0.111, 0.108, 0.098, 0.084, 0.067, 0.051, 0.036]
```

```mermaid
xychart-beta
    title "Reverse KL(q||p): mode-seeking — q locks onto ONE mode, ignores the other"
    x-axis [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]
    y-axis "probability" 0 --> 0.5
    bar "true p" [0.001, 0.018, 0.12, 0.222, 0.12, 0.018, 0.002, 0.018, 0.12, 0.222, 0.12, 0.018, 0.001]
    line "fitted q" [0.002, 0.038, 0.239, 0.443, 0.239, 0.038, 0.002, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
```

Forward KL(p||q) is large wherever p has mass but q does not, so it forces q to spread
across every mode — even piling probability into the low-density valley at position 7
(mean-seeking; this is the direction implied by maximum-likelihood training and by
knowledge distillation, where p is the fixed teacher). Reverse KL(q||p) is large wherever
q has mass but p does not, so q collapses onto a single mode and stays inside p's support,
missing the second mode entirely (mode-seeking; this is the direction used by variational
inference and by the VAE's KL(q(z|x) || p(z)) term, where the optimized distribution q is
the first argument).

The fitted q of each chart is the discrete Gaussian with the lowest KL: forward KL 0.50 nats
for the wide one, reverse KL 0.69 nats (`log 2`) for the narrow one. Reverse KL picks one mode
only when the valley is almost empty. With a shallow valley, a wide q can have the lower
reverse KL too.

<!-- clip forward-kl-spreads-reverse-kl-picks-one -->

---

## 6. How It Works — Detailed Mechanics

### Entropy and Cross-Entropy Computation

```python
import numpy as np
from typing import Optional


def entropy(
    probs: np.ndarray,
    base: str = "nats"
) -> float:
    """
    Shannon entropy H(p) = -sum p(x) * log p(x).

    Args:
        probs: probability distribution, must sum to 1
        base: "bits" (log2), "nats" (ln), "hartleys" (log10)

    Returns:
        entropy value in the specified base
    """
    # Clip to avoid log(0) = -inf; 0 * log(0) = 0 by convention
    probs = np.clip(probs, 1e-12, 1.0)
    probs = probs / probs.sum()   # renormalize in case of floating point drift

    log_fn = np.log2 if base == "bits" else (np.log10 if base == "hartleys" else np.log)
    return float(-np.sum(probs * log_fn(probs)))


def cross_entropy(
    p_true: np.ndarray,
    q_pred: np.ndarray
) -> float:
    """
    Cross-entropy H(p, q) = -sum p(x) * log q(x).

    This is the cross-entropy loss in classification:
      p = one-hot label distribution [0, ..., 1, ..., 0]
      q = model softmax output

    For one-hot p with true class c: H(p,q) = -log q(c)
    (cross-entropy reduces to negative log probability of correct class)
    """
    q_pred = np.clip(q_pred, 1e-12, 1.0)
    return float(-np.sum(p_true * np.log(q_pred)))


def kl_divergence(
    p: np.ndarray,
    q: np.ndarray,
    eps: float = 1e-12
) -> float:
    """
    KL(p || q) = sum p(x) * log(p(x) / q(x)).

    Properties:
    - Always >= 0 (Gibbs inequality)
    - = 0 iff p == q
    - Asymmetric: KL(p||q) != KL(q||p) in general
    - Undefined (inf) if q(x) = 0 but p(x) > 0

    In ML: KL divergence is the "extra cost" of using q when the true dist is p.
    """
    p = np.clip(p, eps, 1.0)
    q = np.clip(q, eps, 1.0)
    # Only sum over indices where p > 0 (p=0 contributes 0 by convention)
    mask = p > eps
    return float(np.sum(p[mask] * np.log(p[mask] / q[mask])))


def mutual_information_from_joint(
    joint_probs: np.ndarray   # (|X|, |Y|) joint probability table
) -> float:
    """
    Mutual information I(X;Y) = H(X) + H(Y) - H(X,Y)
                               = KL(p(x,y) || p(x)*p(y))

    For discrete variables. For continuous variables, use
    k-NN estimators (sklearn.feature_selection.mutual_info_classif).

    Units: nats, because entropy() above defaults to base="nats". Pass
    base="bits" to all three entropy() calls for a result in bits; do not
    mix bases across the three terms or the subtraction is meaningless.
    """
    p_xy = joint_probs / joint_probs.sum()   # normalize
    p_x = p_xy.sum(axis=1)                    # marginal over Y
    p_y = p_xy.sum(axis=0)                    # marginal over X

    h_x = entropy(p_x)
    h_y = entropy(p_y)
    h_xy = entropy(p_xy.flatten())

    return float(h_x + h_y - h_xy)


def information_gain_split(
    y_parent: np.ndarray,       # class labels before split
    y_left: np.ndarray,         # class labels in left child
    y_right: np.ndarray         # class labels in right child
) -> float:
    """
    Information gain = H(parent) - weighted_avg(H(children)).
    Used in ID3 and C4.5 decision tree algorithms.
    """
    def node_entropy(y: np.ndarray) -> float:
        classes, counts = np.unique(y, return_counts=True)
        probs = counts / counts.sum()
        return entropy(probs, base="bits")

    h_parent = node_entropy(y_parent)
    n = len(y_parent)
    n_left, n_right = len(y_left), len(y_right)

    h_weighted_children = (
        (n_left / n) * node_entropy(y_left) +
        (n_right / n) * node_entropy(y_right)
    )

    return float(h_parent - h_weighted_children)


def gini_impurity(y: np.ndarray) -> float:
    """
    Gini impurity G = 1 - sum p_i^2.
    Used in CART (sklearn DecisionTreeClassifier default).
    Faster than entropy (no log); empirically similar splits.
    For binary classification: G_max = 0.5 at p=0.5; H_max = 1.0 bit at p=0.5.
    """
    classes, counts = np.unique(y, return_counts=True)
    probs = counts / counts.sum()
    return float(1.0 - np.sum(probs ** 2))
```

### Cross-Entropy Loss for Classification

```python
def cross_entropy_loss_batch(
    logits: np.ndarray,   # (batch_size, n_classes) raw pre-softmax scores
    labels: np.ndarray    # (batch_size,) integer class indices
) -> tuple[float, np.ndarray]:
    """
    Numerically stable cross-entropy loss with softmax.
    Returns (scalar_loss, gradient_of_logits).

    Numerical stability: subtract max(logits) before exp to prevent overflow.
    log-sum-exp trick: log(sum(exp(z))) = max(z) + log(sum(exp(z - max(z))))
    """
    batch_size = len(labels)

    # Numerically stable softmax
    # Subtract row-wise max before exp (does not change output of softmax)
    shifted = logits - logits.max(axis=1, keepdims=True)
    exp_z = np.exp(shifted)
    softmax_probs = exp_z / exp_z.sum(axis=1, keepdims=True)

    # Cross-entropy: -log(predicted prob of true class) for each sample
    true_class_probs = softmax_probs[np.arange(batch_size), labels]
    loss = -np.mean(np.log(true_class_probs + 1e-12))

    # Gradient: (softmax_probs - one_hot_labels) / batch_size
    # Derivation: d(CE)/d(logit_k) = softmax_k - 1[k==true_class]
    grad = softmax_probs.copy()
    grad[np.arange(batch_size), labels] -= 1.0
    grad /= batch_size

    return float(loss), grad


def kl_divergence_vae_loss(
    mu: np.ndarray,      # (batch, latent_dim) mean of q(z|x)
    log_var: np.ndarray  # (batch, latent_dim) log variance of q(z|x)
) -> float:
    """
    Analytical KL divergence for VAE: KL(N(mu, sigma^2) || N(0, 1)).
    Closed form: KL = -0.5 * sum(1 + log_var - mu^2 - exp(log_var))

    Derivation: for diagonal Gaussians, KL decomposes across latent dimensions.
    This is the regularization term in the ELBO that encourages the posterior
    q(z|x) = N(mu(x), sigma^2(x)) to stay close to the prior p(z) = N(0,I).
    """
    # Sum over latent dimensions, mean over batch
    kl_per_sample = -0.5 * np.sum(
        1 + log_var - mu ** 2 - np.exp(log_var),
        axis=1
    )
    return float(kl_per_sample.mean())
```

**Stated plainly.** "The closed form `KL = -0.5 * sum(1 + log_var - mu^2 - exp(log_var))` charges the encoder two separate fines: one for putting the latent code off-center, and one for making its spread anything other than 1."

Seeing it as two independent fines is what makes the VAE's failure mode obvious. The whole expression is zero exactly when `mu = 0` and `sigma^2 = 1` — which is also the state where the latent code carries no information about the input at all. Posterior collapse is not a bug in the formula; it is the formula's global minimum.

| Symbol | What it is |
|--------|------------|
| `mu` | Center of the encoder's Gaussian for this input, per latent dimension |
| `log_var` | Log of the variance. The network predicts the log so the variance is positive by construction |
| `exp(log_var)` | The variance `sigma^2` itself, recovered |
| `mu^2` | The off-center fine. Grows quadratically as the code drifts from the origin |
| `log_var - exp(log_var) + 1` | The wrong-spread fine, negated. Peaks at 0 when `sigma^2 = 1` |
| `-0.5 * sum(...)` | Sum the per-dimension fines, flip the sign so the total is >= 0. Units: nats |

**Walk one example.** A 2-dimensional latent, one sample, all values in nats:

```
  dim   mu     log_var   sigma^2 = exp(log_var)   term = -0.5 x (1 + log_var - mu^2 - sigma^2)
  --------------------------------------------------------------------------------------------
   1    0.5      0.0            1.000             -0.5 x (1 + 0.0 - 0.25 - 1.000) = 0.1250
   2    0.0     -1.0            0.368             -0.5 x (1 - 1.0 - 0.00 - 0.368) = 0.1839
  --------------------------------------------------------------------------------------------
                                                             KL = 0.1250 + 0.1839 = 0.3089
```

Dimension 1 is fined only for being off-center (its spread is already perfect); dimension 2 is
fined only for being too narrow (`sigma^2 = 0.368` instead of 1). The result means this sample's
posterior costs 0.309 nats of regularization pressure. Set `mu = 0` and `log_var = 0` in both
dimensions and every term becomes `-0.5 x (1 + 0 - 0 - 1) = 0` — KL is exactly 0, and the encoder
has stopped saying anything. That is why practitioners anneal the KL weight from 0 upward and use
free bits: both tricks stop the optimizer from taking the free 0 before the decoder has learned to
use `z`.

### Mutual Information for Feature Selection

```python
def select_features_by_mutual_information(
    X: np.ndarray,        # (n_samples, n_features) feature matrix
    y: np.ndarray,        # (n_samples,) class labels
    top_k: int = 10
) -> list[int]:
    """
    Select top-k features by mutual information with the target label.
    Uses scikit-learn's mutual_info_classif internally (k-NN based estimator
    for continuous features; handles both discrete and continuous X).

    Higher MI = feature carries more information about the class.
    MI = 0 = feature is independent of class (useless).
    """
    from sklearn.feature_selection import mutual_info_classif

    mi_scores = mutual_info_classif(X, y, random_state=42)
    # Sort in descending order and return top-k indices
    sorted_indices = np.argsort(mi_scores)[::-1]
    return list(sorted_indices[:top_k])
```

---

## 7. Real-World Examples

**Cross-entropy in LLM training**: GPT-style language models use cross-entropy loss at every position: the model predicts a probability distribution over the vocabulary (50,000 tokens); the loss is -log P(true_next_token). For a 50k vocabulary, random predictions give loss = log(50000) ≈ 10.8. Take a per-token cross-entropy of 3.0 nats as a round working example (illustrative, not a published GPT-3 figure): that is a per-token perplexity of exp(3.0) ≈ 20, meaning the model is as uncertain as choosing uniformly among 20 plausible next tokens.

**KL divergence in VAEs**: A variational autoencoder encodes an image x into a posterior distribution q(z|x) = N(mu(x), sigma^2(x)). The ELBO loss has two terms: reconstruction loss (cross-entropy or MSE) and KL(q(z|x) || N(0,I)). The KL term is analytically computable for Gaussians: -0.5 * sum(1 + log_sigma^2 - mu^2 - sigma^2). If the KL weight is too high, the model ignores the encoder (posterior collapse — KL = 0 trivially when sigma=1, mu=0 everywhere). Beta-VAE uses a multiplier beta > 1 on the KL term to encourage more disentangled representations at the cost of reconstruction quality.

**Information gain in random forests**: sklearn's `DecisionTreeClassifier` with `criterion='entropy'` uses information gain at each split. For the Iris dataset (3 balanced classes), the root entropy is log_2(3) = 1.585 bits. The best first split (petal_width <= 0.8 cm, equivalently petal_length <= 2.45 cm) isolates all 50 setosa in a pure child and leaves the other 100 samples at H = 1.0 bit, so the weighted child entropy is (50/150)(0) + (100/150)(1.0) = 0.667 bits and IG = 1.585 - 0.667 = 0.918 bits — the single most informative split. (Reproduced with scikit-learn 1.9.0, `DecisionTreeClassifier(criterion='entropy', max_depth=1)` on `load_iris`.)

**Mutual information in CLIP**: The InfoNCE loss used in CLIP training maximizes a lower bound on mutual information I(image; text) for matching pairs while minimizing it for non-matching pairs. For a batch of N pairs, the loss for an image embedding i is -log(exp(sim(i, t_i)/tau) / sum_j exp(sim(i, t_j)/tau)) — exactly a cross-entropy over N "classes" where the correct class is the matching text.

### Decoding Perplexity: PPL = exp(H) in nats, or 2^H in bits

**Put simply.** "Perplexity converts a cross-entropy loss back into a headcount: it is the number of equally-likely options the model is effectively torn between at each token."

The value of that translation is that loss numbers are not intuitive but headcounts are. "Loss dropped from 3.5 to 3.0" means nothing to most people; "the model went from juggling 33 plausible next words to juggling 20" is immediately legible, and it is the same statement.

| Symbol | What it is |
|--------|------------|
| `H` | Cross-entropy loss per token — average `-log` of the probability assigned to the correct token |
| `exp(H)` | Undo the natural log, when `H` is in nats. This is what PyTorch losses give you |
| `2^H` | Undo the base-2 log, when `H` is in bits. Same number, different units in, same PPL out |
| `PPL` | Effective branching factor. Lower is better. `PPL = 1` means perfectly certain, every time |
| vocabulary size `V` | The worst case. A model that has learned nothing scores `PPL = V` |

**Walk one example with real numbers.** A 50,000-token vocabulary and the round 3.0-nat per-token loss quoted above:

```
  untrained model, uniform over 50,000 tokens
    H   = ln(50000) = 10.820 nats            (the same as log2(50000) = 15.61 bits)
    PPL = exp(10.820) = 50,000               <- guessing blind across the whole vocabulary

  trained model, cross-entropy loss 3.0 nats
    H   = 3.000 nats = 3.000 / ln(2) = 4.3281 bits
    PPL = exp(3.000) = 20.09                 <- via nats
        = 2^4.3281   = 20.09                 <- via bits, identical as it must be

  what training bought:  50,000 -> 20 effective choices, a ~2,490x narrowing
```

The result means: at every position the trained model is behaving as if it were picking uniformly
among about 20 plausible continuations — not that it literally considers 20, but that its spread of
belief is worth exactly that much uncertainty. Since perplexity is an exponential of the loss, the
scale is deceptive near the bottom: shaving the loss from 3.0 to 2.3 nats moves perplexity from
20.09 to 9.97, so the last fraction of a nat is where most of the visible quality lives.

**Why perplexity is only comparable within a fixed tokenizer.** `H` is measured per *token*, so a
tokenizer that splits English into more, smaller pieces makes each individual prediction easier and
drives perplexity down without the model understanding anything more. Two models with different
vocabularies therefore cannot be ranked by perplexity at all; convert to bits-per-character first,
which divides the total bits by a unit both models agree on.

---

## 8. Tradeoffs

| Loss Function | Distribution Assumption | For Regression | For Classification |
|-------------|------------------------|---------------|-------------------|
| MSE | Gaussian noise N(0, sigma^2) | Natural choice | Poor; penalizes calibration incorrectly |
| MAE | Laplace noise | Robust to outliers | Rarely used |
| Cross-entropy | Categorical/Bernoulli | Not used | Standard; connects to MLE |
| Focal loss | Modified categorical | Not used | For class imbalance (RetinaNet) |
| Huber loss | Gaussian + Laplace mixture | Between MSE/MAE | Not used |

| Split Criterion | Formula | Speed | Result Quality |
|----------------|---------|-------|---------------|
| Gini impurity | 1 - sum p_i^2 | Faster (no log) | Near-identical to entropy |
| Entropy (IG) | -sum p_i log p_i | Slightly slower | Slightly better on multi-class |
| Variance reduction | Var(parent) - weighted Var(children) | Fast | For regression trees |

---

## 9. When to Use / When NOT to Use

**Use cross-entropy loss when**: output is a probability distribution (classification, language modeling, image generation with categorical distribution). It is the information-theoretically correct loss — minimizing it minimizes the KL divergence between model and true distributions.

**Do NOT use MSE for classification**: MSE implicitly assumes Gaussian noise, which is wrong for probabilities bounded in [0,1]. Composed with a sigmoid or softmax output, MSE's gradient carries an extra q(1-q) factor and so vanishes when the model output is near 0 or 1 even if wrong, while the cross-entropy gradient remains strong (because -log(q) -> inf as q -> 0). MSE-trained classifiers are poorly calibrated and slower to learn.

**Use KL(p||q) (forward KL) when**: you want your approximate distribution q to cover all regions where the true p is nonzero — it is mean-seeking. This is the direction that maximum-likelihood training and knowledge distillation minimize, with p the fixed data or teacher distribution.

**Use KL(q||p) (reverse KL) when**: you want q to fit within the support of p — it is mode-seeking. Used in variational inference (VI) where you minimize KL from approximation to posterior; q tends to be narrow and can miss modes of p. The VAE's analytical KL(q(z|x) || p(z)) term is this direction — the optimized encoder distribution is the first argument.

**Use mutual information for feature selection when**: you have many features and want to rank them by informativeness without assuming linear relationships. MI captures nonlinear dependencies that correlation-based selection misses.

**Do NOT use entropy splitting criterion exclusively in decision trees**: it is slightly biased toward features with many values (high cardinality). C4.5 corrects this with the gain ratio = IG / H(feature). Gini is not a fix: impurity-based scores in general favour variables with more possible split points, Gini included (Strobl et al., "Bias in random forest variable importance measures", BMC Bioinformatics 8:25, 2007). What limits the damage in CART is that it only makes binary splits, so a 1000-category feature cannot shatter a node into 1000 pure leaves in one step.

---

## 10. Common Pitfalls

**Pitfall 1 — Numeric instability in cross-entropy**: Computing `log(softmax(logits))` directly is numerically unstable — softmax first computes `exp(logits)` which overflows for logits > 88 (float32). The fix is log-sum-exp: compute `log_softmax(logits) = logits - logsumexp(logits)` in one pass. PyTorch's `nn.CrossEntropyLoss` does this correctly with `log_softmax` internally; writing your own cross-entropy without this trick will produce NaN for large logits.

```python
# Broken: numerical overflow for large logits
def broken_cross_entropy(logits: np.ndarray, labels: np.ndarray) -> float:
    probs = np.exp(logits) / np.exp(logits).sum(axis=1, keepdims=True)  # overflow
    return float(-np.mean(np.log(probs[np.arange(len(labels)), labels])))

# Fixed: numerically stable via log-sum-exp trick
def stable_cross_entropy(logits: np.ndarray, labels: np.ndarray) -> float:
    shifted = logits - logits.max(axis=1, keepdims=True)  # subtract max
    log_sum_exp = np.log(np.exp(shifted).sum(axis=1, keepdims=True))
    log_probs = shifted - log_sum_exp
    return float(-np.mean(log_probs[np.arange(len(labels)), labels]))
```

**Pitfall 2 — Posterior collapse in VAEs (KL vanishing)**: A team trained a VAE on text generation. The ELBO loss included the KL term and reconstruction cross-entropy. The KL term collapsed to nearly 0 within 100 steps — the encoder learned to output N(0,I) regardless of input, and the decoder ignored z entirely, turning the VAE into a regular autoregressive language model. Fixes: KL annealing (gradually increase KL weight from 0 to 1 over training), KL thresholding (do not penalize KL below a free-bits threshold of 0.5), or using a less powerful decoder.

**Pitfall 3 — Getting `F.kl_div`'s argument conventions wrong in distillation**: PyTorch's `F.cross_entropy` does accept a probability-vector target (class probabilities have been a supported target type since PyTorch 1.10 and still are in 2.x), so `F.cross_entropy(student_logits, teacher_probs)` runs and gives correct gradients — it just reports H(p,q), not KL, because it includes the teacher's constant entropy H(p). The real trap is `F.kl_div`, which has two non-obvious conventions: its `input` must already be in **log**-space while `target` is in probability space (so pass `F.log_softmax(student, dim=-1)`, not `F.softmax`), and its default `reduction='mean'` averages over every element rather than every sample. The docs are explicit: "reduction = 'mean' doesn't return the true kl divergence value, please use reduction = 'batchmean' which aligns with KL math definition." With a 32x50000 tensor, the default divides by 1,600,000 instead of 32 — the loss is 50,000x too small and the KL term silently stops mattering. Correct form: `F.kl_div(F.log_softmax(student, dim=-1), teacher_probs, reduction='batchmean')`.

**Pitfall 4 — Entropy of continuous distributions without binning**: A team estimated the entropy of a continuous feature by computing `entropy(np.unique(feature))` — treating each unique float value as an atom of a discrete distribution. Since floats are nearly all unique, this returned log(n_samples) regardless of the actual distribution shape. For continuous features, either bin into quantiles first or use a genuine differential-entropy estimator — `scipy.stats.differential_entropy`, which takes the raw sample, not a histogram. (`scipy.stats.entropy` applied to histogram counts returns the *discrete* entropy of the binned distribution, which is what produced the log(n_samples) artifact in the first place.) The mutual information scores used for feature selection were all nearly equal, defeating the purpose of the selection step.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| NumPy | Manual entropy, KL, cross-entropy computation |
| SciPy stats | `entropy(pk, qk)` for KL divergence — `base` defaults to `e` (nats), and both `pk` and `qk` are auto-normalized to sum to 1; `differential_entropy` for continuous samples (added in SciPy 1.7.0) |
| scikit-learn | `mutual_info_classif`, `mutual_info_regression`; entropy split criterion in DecisionTree |
| PyTorch | `F.cross_entropy`, `F.kl_div`, `F.binary_cross_entropy_with_logits` (numerically stable) |
| TensorFlow / Keras | `tf.keras.losses.CategoricalCrossentropy`, `tf.keras.losses.KLDivergence` |
| dit (Python) | Information-theoretic quantities for discrete distributions |
| pyitlib (imported as `drv`) | 19 discrete information measures — entropy, conditional/joint entropy, mutual and conditional mutual information, JS divergence, interaction information — each with ML, MAP, James-Stein and Good-Turing estimators |

---

## 12. Interview Questions with Answers

**Q: Why is cross-entropy the standard loss for classification rather than MSE?**
**Short:** Cross-entropy is the MLE objective for categorical outputs and its gradient is q-p, avoiding the vanishing gradient MSE gets from sigmoid's chain rule.
Cross-entropy is the negative log-likelihood under a categorical distribution, making it the MLE objective for classification. MSE is the MLE objective for Gaussian regression — it assumes the output is a continuous value with Gaussian noise, not a probability. Cross-entropy also has the stronger gradient signal on misclassified examples: composed with softmax, its gradient with respect to the logits is exactly q - p, so on the true class it is -(1 - q_c), whose magnitude approaches 1 for a confidently wrong prediction. MSE composed with the same sigmoid or softmax picks up an extra q(1-q) factor from the chain rule, which drives the gradient toward zero precisely when the model is confidently wrong — that is the saturation cross-entropy avoids.

**Q: What is the relationship between cross-entropy, KL divergence, and entropy?**
**Short:** Cross-entropy equals entropy plus KL divergence, H(p,q) = H(p) + KL(p||q), so minimizing cross-entropy is exactly minimizing KL(p||q).
H(p, q) = H(p) + KL(p || q). Cross-entropy is the sum of the irreducible entropy H(p) (the best possible loss given the true label distribution) plus the KL divergence between the true and predicted distributions. Since H(p) is fixed by the data, minimizing cross-entropy is exactly minimizing KL(p || q) — pushing the model distribution q as close to p as possible. This is why cross-entropy is theoretically grounded: it is equivalent to minimizing the information-theoretic distance between model and reality.

**Q: Why is KL divergence asymmetric, and which direction should you use in ML?**
**Short:** Forward KL(p||q) is mean-seeking and used in maximum likelihood, while reverse KL(q||p) is mode-seeking and used in variational inference like the VAE ELBO.
KL(p||q) = sum p log(p/q) is not equal to KL(q||p) because the two average over different distributions. KL(p||q) is large when p is large and q is small — it forces q to cover all high-probability regions of p (mean-seeking, diffuse q). KL(q||p) is large when q is large and p is small — it forces q to stay within the support of p (mode-seeking, narrow q). Variational inference — including the VAE ELBO, whose analytical term is KL(q(z|x) || p(z)) — minimizes the reverse direction, because the distribution being optimized sits in the first argument; that is why VI posteriors are narrow and can miss modes. Forward KL is the direction you minimize in maximum-likelihood training and in knowledge distillation, where p is the fixed data or teacher distribution.

**Q: What is entropy and what is its maximum value for a k-class distribution?**
**Short:** Entropy measures average uncertainty and is maximized at log(k) for a uniform k-class distribution, hitting 0 when one outcome has probability 1.
Entropy H(X) = -sum p(x) log p(x) measures the average uncertainty (surprise) of a distribution. It is maximized when all outcomes are equally probable: H_max = log(k) nats = log_2(k) bits (for a k-class uniform distribution). It is minimized at 0 when one outcome has probability 1. For binary classification with p=0.5, H = log(2) = 1 bit = 0.693 nats. For MNIST (10 classes uniform): H_max = log_2(10) = 3.32 bits.

**Q: How is information gain used in decision trees, and what is its limitation?**
**Short:** Information gain is the entropy reduction from a split, but it's biased toward high-cardinality features like a unique ID; gain ratio corrects for this.
Information gain IG(feature) = H(parent) - weighted_average(H(children)) measures the reduction in label entropy achieved by splitting on a feature. The tree greedily selects the feature with highest IG at each node. Limitation: IG is biased toward high-cardinality features. A feature with a unique value per sample (like a user ID) gives perfect IG (completely pure leaves) but is useless for generalization. C4.5 corrects this with gain ratio = IG / H(feature), penalizing features with many values. Gini is not immune — impurity-based criteria in general favour features with more candidate split points (Strobl et al. 2007) — but CART restricts itself to binary splits, which stops one high-cardinality feature from shattering a node in a single step.

**Q: What is mutual information and how does it differ from correlation?**
**Short:** Mutual information captures any dependence including nonlinear relationships, while Pearson correlation only measures linear dependence and can be zero for a clear nonlinear link.
Mutual information I(X;Y) = H(X) - H(X|Y) = H(Y) - H(Y|X) measures the total information X and Y share, including nonlinear dependencies. Pearson correlation measures only linear dependence and is zero for many nonlinear relationships (e.g., Y = X^2 with symmetric X has correlation 0 but high MI). MI is always >= 0 (0 iff X and Y are independent) and is symmetric. The main limitation is that estimating MI for continuous variables is hard; parametric or k-NN estimators are needed.

**Q: Explain the KL divergence term in the VAE ELBO.**
**Short:** The ELBO's KL term penalizes the encoder's posterior q(z|x) for diverging from the Gaussian prior p(z), regularizing the latent space to stay smooth.
The VAE ELBO is E_{q(z|x)}[log p(x|z)] - KL(q(z|x) || p(z)). The first term maximizes reconstruction quality (how well the decoder reconstructs x from sampled z). The second term (negative KL) penalizes the posterior q(z|x) = N(mu(x), sigma^2(x)) for diverging from the prior p(z) = N(0, I). This KL term regularizes the latent space: it pushes the encoder to produce latent codes that are approximately standard Gaussian, ensuring the latent space is smooth and samples from the prior produce valid outputs. For diagonal Gaussians the KL is analytical: -0.5 * sum(1 + log_sigma^2 - mu^2 - sigma^2).

**Q: Does minimizing cross-entropy give a well-calibrated model?**
**Short:** Only in the population limit, since cross-entropy is a proper scoring rule; in practice overparameterized networks trained with it are systematically overconfident.
Only in the population limit — cross-entropy is a strictly proper scoring rule, so its unique minimizer over all functions is the true conditional distribution. The mechanism is that the gradient for the correct class is -(1 - p_correct), penalizing under-confidence, while for each wrong class it is p_wrong, penalizing any mass on wrong classes. In contrast, hinge loss (SVMs) does not penalize predictions beyond the margin, so it produces uncalibrated scores at any sample size. But in practice modern overparameterized networks trained with cross-entropy are systematically overconfident, because they drive training NLL toward zero long after the classification error stops improving (Guo et al., "On Calibration of Modern Neural Networks", ICML 2017). Fix it post hoc with temperature scaling: divide logits by a single T fitted on a validation set before softmax; T > 1 softens predictions (more uniform), T < 1 sharpens them.

**Q: What is the connection between information theory and compression?**
**Short:** Shannon's source coding theorem sets the minimum code length at H(p) bits, and coding under a mismatched q wastes exactly KL(p||q) extra bits.
Shannon's source coding theorem states that the minimum expected code length for symbols from distribution p is H(p) bits. If you design an optimal code for distribution q but the true distribution is p, the expected code length is H(p, q) = H(p) + KL(p||q) bits — the extra KL(p||q) bits are wasted due to the mismatch. This is why KL divergence is also called "relative entropy." Cross-entropy loss in ML has the same interpretation: the model's predicted distribution q is a code for the true labels p; training minimizes the expected coding inefficiency.

**Q: How does focal loss relate to cross-entropy and when should you use it?**
**Short:** Focal loss multiplies cross-entropy by (1-p_t)^gamma to down-weight easy examples, and is used for extreme class imbalance like object detection backgrounds.
Focal loss = -(1 - p_t)^gamma * log(p_t) where p_t is the predicted probability of the true class. When gamma=0, focal loss is standard cross-entropy. For correctly classified easy examples (p_t close to 1), the factor (1-p_t)^gamma is near 0, down-weighting their contribution to the loss. This focuses training on hard misclassified examples. Use focal loss when the training set is heavily class-imbalanced (many easy negatives) — as in object detection where background anchors vastly outnumber foreground objects. RetinaNet introduced it to match two-stage detectors by solving the foreground-background class imbalance problem.

**Q: What does perplexity measure in language models?**
**Short:** Perplexity is exp of the cross-entropy loss in nats, representing the effective number of tokens the model is choosing among at each position.
Perplexity = exp(H) where H is the cross-entropy loss in nats, or equivalently 2^H in bits. It measures how many tokens the model is effectively choosing among at each position. A perplexity of 20 means the model is as uncertain as choosing uniformly among 20 tokens. Lower perplexity = better language model. On zero-shot Penn Treebank, GPT-2 1.5B reports 35.76 and GPT-3 175B reports 20.50 (GPT-2 Table 3; GPT-3 Table 3.1); GPT-2 1.5B's 18.34 is its WikiText-2 number, not PTB. Note these benchmark figures are word-level perplexities computed after de-tokenization, so they are not the same quantity as exp(per-BPE-token loss). Perplexity is only comparable across models with the same tokenization and vocabulary — comparing perplexity across different tokenizers requires normalization by number of characters or words.

**Q: What is the difference between using entropy and Gini impurity for decision-tree splits?**
**Short:** Gini and entropy both measure node impurity and produce nearly identical trees, but Gini is cheaper since it skips the logarithm CART avoids.
Both measure node impurity and in practice produce nearly identical trees. Gini = 1 - sum p_i^2 and entropy = -sum p_i log p_i both peak at a uniform class distribution and are 0 for a pure node. Gini is slightly cheaper because it avoids the logarithm, so CART defaults to it, while entropy (information gain) is used by ID3 and C4.5. Entropy penalizes minority-class presence marginally more aggressively, but empirical studies show the choice rarely changes accuracy — tree depth and pruning matter far more.

**Q: What is label smoothing and how does it relate to entropy and cross-entropy?**
**Short:** Label smoothing replaces one-hot targets with a higher-entropy distribution, preventing infinite logit gaps and improving calibration at some cost to distillation.
Label smoothing replaces the one-hot target with (1 - epsilon) on the true class and epsilon/(k-1) spread over the rest. Instead of driving the correct logit toward infinity, it targets a slightly higher-entropy distribution, which prevents overconfidence and improves calibration. Equivalently it adds a term pulling predictions toward the uniform distribution, so cross-entropy is now minimized by a finite logit gap rather than an infinite one. A typical epsilon is 0.1 (the value Szegedy et al. used for Inception-v3 on ImageNet, where it bought a few tenths of a point of top-1). Müller, Kornblith and Hinton, "When Does Label Smoothing Help?" (NeurIPS 2019), confirm it improves calibration but also show a real cost: a teacher trained with label smoothing distills much worse, because the tighter penultimate-layer clustering erases the inter-class similarity information the student needs.

**Q: What is conditional entropy H(Y|X) and how does it relate to mutual information?**
**Short:** Conditional entropy is the average uncertainty about Y remaining after observing X, and mutual information is exactly H(Y) minus that remaining uncertainty.
Conditional entropy H(Y|X) is the average remaining uncertainty about Y once X is known. It is defined as H(Y|X) = H(X,Y) - H(X) = -sum p(x,y) log p(y|x), and it satisfies 0 <= H(Y|X) <= H(Y). Mutual information is exactly the reduction in that uncertainty: I(X;Y) = H(Y) - H(Y|X). When X fully determines Y, H(Y|X) = 0 and I(X;Y) = H(Y); when they are independent, H(Y|X) = H(Y) and I(X;Y) = 0. Decision-tree information gain is the sample estimate of H(Y) - H(Y|feature).

**Q: How is mutual information used for feature selection, and what are its pitfalls?**
**Short:** Ranking features by mutual information with the target captures nonlinear relevance, but MI is computed one feature at a time and ignores redundancy and interactions.
Rank features by I(feature; target) and keep the highest-scoring ones, since MI captures nonlinear dependence that correlation misses. sklearn's mutual_info_classif uses a k-NN estimator for continuous features and handles discrete targets natively. Two pitfalls: MI is computed one feature at a time, so it ignores redundancy (two correlated features can both score high) and interactions (two features useless alone but predictive together score low). mRMR (max-relevance, min-redundancy) fixes the redundancy problem by penalizing MI between already-selected features.

**Q: Why should cross-entropy be computed with log-softmax rather than log(softmax(x))?**
**Short:** log-softmax uses the log-sum-exp trick for numerical stability, while computing softmax then its log overflows or underflows into inf or NaN gradients.
Computing softmax then taking its log overflows or underflows for large or very negative logits, producing inf or NaN gradients. log-softmax folds the log into the softmax using the log-sum-exp trick, subtracting max(x) for stability: log_softmax(x)_i = x_i - max(x) - log sum_j exp(x_j - max(x)). This is why PyTorch's F.cross_entropy takes raw logits and internally combines log_softmax with nll_loss, and why you must never apply softmax before it. Passing already-softmaxed probabilities double-applies the nonlinearity and silently corrupts training.

**Q: In knowledge distillation, what divergence is minimized and why is a temperature applied?**
**Short:** The student minimizes KL divergence between temperature-softened teacher and student outputs, with the loss scaled by T^2 to offset softening's shrunken gradients.
The student minimizes the KL divergence between its softened output and the teacher's softened output, KL(teacher || student). A temperature T > 1 is applied to both logits before softmax to soften the distributions, exposing the teacher's dark knowledge — the relative probabilities across wrong classes that encode class similarity. Because softening shrinks the gradients by roughly 1/T^2, the distillation term is scaled by T^2 to keep its gradient magnitude comparable to the hard-label loss. Typical temperatures range from 2 to 10.

**Q: What is the data-processing inequality and why does it matter for ML?**
**Short:** The data-processing inequality says no transformation of Y can increase information about X beyond what Y already retains, capping what feature engineering can add.
The data-processing inequality says post-processing cannot increase information: if X -> Y -> Z form a Markov chain, then I(X; Z) <= I(X; Y). No deterministic or stochastic transformation of Y can recover information about X that Y already discarded. For ML this means feature engineering and network layers can only preserve or destroy task-relevant information, never create it — the raw input sets an upper bound on achievable performance. It also underpins the information-bottleneck view of deep nets, where each layer trades compression against retained information about the label.

---

## 13. Best Practices

- Always use numerically stable implementations: `F.cross_entropy` (PyTorch) or `log_softmax` + `nll_loss` instead of `softmax` + `log` + sum.
- Clip predicted probabilities to [1e-7, 1 - 1e-7] before computing log to avoid log(0) = -inf.
- When computing KL divergence, handle zero probabilities carefully: KL is defined as 0 * log(0) = 0 by convention; numpy 0 * log(0) returns nan, not 0.
- Use `scipy.special.entr(p)` for numerically stable p * log(1/p) that handles 0 correctly.
- For feature selection with continuous features, use `mutual_info_classif` (k-NN based) from scikit-learn rather than binning manually.
- Anneal the KL weight in VAEs from 0 to 1 over the first 10,000 steps to prevent posterior collapse.
- Monitor the KL divergence term in VAE training separately from reconstruction loss; a sudden drop to near-0 indicates posterior collapse.
- For imbalanced classification, prefer focal loss or class-weighted cross-entropy over standard cross-entropy; log the per-class cross-entropy to see which classes are poorly learned.
- Report perplexity only when tokenization is fixed; to compare models across tokenizers, convert to bits-per-character.

---

## 14. Case Study

**Scenario:** A cloud ML platform (serving 400 production models across 200 enterprise clients) needs automated model distribution shift monitoring. The current approach of tracking accuracy on labelled ground-truth data has a 72-hour lag (labels collected via human review). The goal: implement KL divergence-based monitoring on unlabelled prediction distributions, detecting shift within 5 minutes with false positive rate <= 2% and false negative rate <= 8% for shifts exceeding 0.05 in KL divergence, serving 1,200 model scoring events per second with monitoring overhead < 3ms per event.

**Architecture:**
```
Production Model Serving (1200 scoring events/s)
  Model output: probability distribution over classes
  (e.g., fraud: [p_fraud, p_legitimate], credit: 10 score buckets)
         |
         v
Distribution Aggregator (5-minute tumbling windows)
  Collect prediction distributions over 5-min window
  Compute: empirical probability mass per output bucket
  Store: reference distribution (7-day rolling baseline)
         |
         v
KL Divergence Monitor (every 5 minutes)
  KL(P_current || P_reference) for each model
  Two-sided Jensen-Shannon divergence for symmetric alerting
  Chi-squared test for statistical significance of divergence
         |
         v
Alerting Engine
  KL > 0.05 AND chi2_p < 0.01 -> WARNING alert
  KL > 0.15 AND chi2_p < 0.001 -> CRITICAL alert + auto-retraining trigger
         |
         v
Dashboard (Grafana)
  Per-model KL time series, top-K drifting models, input feature PSI
```

**Step-by-step implementation:**

```python
from __future__ import annotations
import numpy as np
from scipy.stats import chi2_contingency, entropy as scipy_entropy
from scipy.special import rel_entr
from dataclasses import dataclass

@dataclass
class DistributionSnapshot:
    model_id: str
    window_start: float   # Unix timestamp
    window_end: float
    empirical_counts: np.ndarray   # raw count per bucket (not normalised)
    n_samples: int

def compute_kl_divergence(
    p_current: np.ndarray,
    p_reference: np.ndarray,
    epsilon: float = 1e-10,
) -> float:
    """KL(P_current || P_reference) = sum(P * log(P/Q)).
    
    KL is asymmetric: measures how P_current differs from P_reference.
    Returns float; undefined if Q[i]=0 and P[i]>0 (handled by epsilon).
    """
    p = p_current / p_current.sum() + epsilon
    q = p_reference / p_reference.sum() + epsilon
    p = p / p.sum()   # renormalise after epsilon addition
    q = q / q.sum()
    return float(np.sum(rel_entr(p, q)))   # rel_entr handles 0*log(0)=0

def compute_js_divergence(
    p_current: np.ndarray,
    p_reference: np.ndarray,
    epsilon: float = 1e-10,
) -> float:
    """Jensen-Shannon divergence: symmetric, bounded [0, log(2)] in nats.
    
    JSD = 0.5*KL(P||M) + 0.5*KL(Q||M) where M = (P+Q)/2
    JSD = 0 iff P = Q; JSD = log(2) iff P and Q have disjoint support.
    """
    p = p_current / p_current.sum() + epsilon
    q = p_reference / p_reference.sum() + epsilon
    p = p / p.sum()
    q = q / q.sum()
    m = 0.5 * (p + q)
    return float(0.5 * np.sum(rel_entr(p, m)) + 0.5 * np.sum(rel_entr(q, m)))

def compute_entropy(
    distribution: np.ndarray,
    epsilon: float = 1e-10,
) -> float:
    """Shannon entropy H(P) = -sum(P * log(P)) in nats."""
    p = distribution / distribution.sum() + epsilon
    p = p / p.sum()
    return float(-np.sum(p * np.log(p)))
```

```python
from scipy.stats import chi2 as chi2_dist
import warnings

def chi2_drift_test(
    current_counts: np.ndarray,   # raw counts, not normalised
    reference_counts: np.ndarray,
) -> tuple[float, float]:
    """Chi-squared test of homogeneity between the current and reference windows.

    Note this uses chi2_contingency on a 2 x B table (current vs size-matched
    reference), i.e. a homogeneity test, not a one-sample goodness-of-fit test
    against a known distribution -- the reference is itself an estimate.
    H0: both windows were drawn from the same distribution.
    Returns (chi2_statistic, p_value). Low p-value -> reject H0 -> drift detected.
    """
    # Scale reference to match current sample size
    n_current = current_counts.sum()
    n_reference = reference_counts.sum()
    expected = reference_counts * (n_current / n_reference)

    # Suppress warning for zero expected counts (handled by merging sparse bins)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        chi2_stat, p_value, dof, _ = chi2_contingency(
            np.vstack([current_counts, expected.round()])
        )
    return float(chi2_stat), float(p_value)

def detect_drift(
    snapshot_current: DistributionSnapshot,
    snapshot_reference: DistributionSnapshot,
    kl_warning_threshold: float = 0.05,
    kl_critical_threshold: float = 0.15,
    chi2_p_warning: float = 0.01,
    chi2_p_critical: float = 0.001,
) -> dict[str, str | float | bool]:
    kl = compute_kl_divergence(
        snapshot_current.empirical_counts.astype(float),
        snapshot_reference.empirical_counts.astype(float),
    )
    jsd = compute_js_divergence(
        snapshot_current.empirical_counts.astype(float),
        snapshot_reference.empirical_counts.astype(float),
    )
    chi2_stat, chi2_p = chi2_drift_test(
        snapshot_current.empirical_counts,
        snapshot_reference.empirical_counts,
    )

    if kl >= kl_critical_threshold and chi2_p <= chi2_p_critical:
        severity = "CRITICAL"
    elif kl >= kl_warning_threshold and chi2_p <= chi2_p_warning:
        severity = "WARNING"
    else:
        severity = "OK"

    return {
        "model_id": snapshot_current.model_id,
        "kl_divergence": kl,
        "js_divergence": jsd,
        "chi2_statistic": chi2_stat,
        "chi2_p_value": chi2_p,
        "severity": severity,
        "alert": severity != "OK",
        "n_current": snapshot_current.n_samples,
        "n_reference": snapshot_reference.n_samples,
    }
```

```python
from collections import deque
import time

class RollingDistributionMonitor:
    def __init__(
        self,
        model_id: str,
        n_buckets: int,
        reference_window_minutes: int = 10080,  # 7 days = 10080 minutes
        monitoring_window_minutes: int = 5,
        min_samples_per_window: int = 100,
    ) -> None:
        self.model_id = model_id
        self.n_buckets = n_buckets
        self.reference_window_minutes = reference_window_minutes
        self.monitoring_window_minutes = monitoring_window_minutes
        self.min_samples_per_window = min_samples_per_window

        # Circular buffer of 5-minute snapshots
        max_snapshots = reference_window_minutes // monitoring_window_minutes
        self.snapshots: deque[DistributionSnapshot] = deque(maxlen=max_snapshots)
        self.current_window_counts = np.zeros(n_buckets, dtype=np.int64)
        self.current_window_start = time.time()

    def record_prediction(self, bucket_index: int) -> None:
        self.current_window_counts[bucket_index] += 1

    def flush_window(self) -> DistributionSnapshot | None:
        now = time.time()
        n_samples = int(self.current_window_counts.sum())

        if n_samples < self.min_samples_per_window:
            return None  # insufficient data for reliable distribution estimate

        snapshot = DistributionSnapshot(
            model_id=self.model_id,
            window_start=self.current_window_start,
            window_end=now,
            empirical_counts=self.current_window_counts.copy(),
            n_samples=n_samples,
        )
        self.snapshots.append(snapshot)
        self.current_window_counts[:] = 0
        self.current_window_start = now
        return snapshot

    def get_reference_distribution(self) -> DistributionSnapshot | None:
        if len(self.snapshots) < 2:
            return None
        combined_counts = sum(s.empirical_counts for s in self.snapshots)
        return DistributionSnapshot(
            model_id=self.model_id,
            window_start=self.snapshots[0].window_start,
            window_end=self.snapshots[-1].window_end,
            empirical_counts=combined_counts,
            n_samples=int(combined_counts.sum()),
        )
```

**Key pitfalls (3 with BROKEN->FIX):**

**Pitfall 1 - Computing KL divergence without epsilon leads to infinite divergence when reference has zero bins:**
```python
# BROKEN: if reference distribution has 0 counts in any bucket that current has > 0,
# KL diverges to infinity; one new prediction class -> infinite alert
def kl_broken(p, q):
    return float(np.sum(p * np.log(p / q)))   # q[i]=0 -> division by zero -> inf or NaN
# All fraud models alert immediately on new merchant category code

# FIX: add symmetric Laplace smoothing before computing KL
def kl_fixed(p_counts, q_counts, epsilon=1e-6):
    p = (p_counts + epsilon) / (p_counts.sum() + epsilon * len(p_counts))
    q = (q_counts + epsilon) / (q_counts.sum() + epsilon * len(q_counts))
    return float(np.sum(rel_entr(p, q)))   # never infinite
```

**Pitfall 2 - Using KL alone without statistical significance test causes spurious alerts from low sample size:**
```python
# BROKEN: threshold on raw KL value without accounting for window sample size
# With n=20 samples, KL of 0.08 from sampling noise triggers false alert
kl = compute_kl_divergence(snapshot_current.counts, snapshot_ref.counts)
if kl > 0.05:
    send_alert(model_id, kl)   # fires on 100% of NULL windows at n=20, B=100

# FIX: require both KL threshold AND statistical significance (chi2 p-value)
kl = compute_kl_divergence(...)
chi2_stat, chi2_p = chi2_drift_test(...)
if kl > 0.05 and chi2_p < 0.01:   # dual condition
    send_alert(model_id, kl)      # still 19% at n=20 -- the gate is not enough
```

Those two rates are simulated, not asserted, and you can reproduce them: draw `N`
windows of `n` samples from the *same* multinomial the reference was estimated from
(so every alert is by construction a false positive), smooth with the same epsilon,
and count how often each rule fires. With `B = 100` buckets:

| samples/window `n` | mean null KL | KL-only fires | KL + chi2 fires |
|---|---|---|---|
| 20 | 1.256 | 100% | 19% |
| 100 | 0.408 | 100% | 8.9% |
| 1,000 | 0.052 | 62% | 2.5% |
| 5,000 | 0.010 | 0% | 0% |

<!-- clip pure-noise-looks-like-drift -->

Read the top row carefully: at `n = 20` the *expected* KL from pure sampling noise is
`1.256`, twenty-five times the `0.05` threshold, so the KL-only rule is not
noisy — it is unconditionally broken. The chi-squared gate helps but does not rescue
it, because chi-squared itself is invalid when expected cell counts are far below 5.
The real fix is the sample floor, and the table shows where it has to sit: this
model's `min_samples_per_window = 100` guard is still firing 8.9% of the time under
the null, and the rule does not become trustworthy until roughly `n = 5,000`. A
threshold you did not simulate against your own bucket count is a threshold you do
not know the false-positive rate of.

**Pitfall 3 - Monitoring output distributions only misses input covariate shift before it propagates to outputs:**
```python
# BROKEN: monitor only prediction distribution; input shift detected only after
# model outputs degrade (lag of 1-3 hours for slow drift)
kl_output = compute_kl_divergence(output_probs_current, output_probs_ref)
# Input feature "income" distribution shifts due to data pipeline bug;
# model output barely changes (income weight = 0.03 in this model) -> missed

# FIX: monitor both input feature distributions and output distributions
# For top-20 features by importance, compute KL on discretised feature distributions
for feature in top_20_features:
    feature_kl = compute_kl_divergence(
        np.histogram(current_features[feature], bins=feature_bins[feature])[0],
        np.histogram(reference_features[feature], bins=feature_bins[feature])[0],
    )
    if feature_kl > 0.1:
        log_input_drift(feature, feature_kl)
```

**Metrics and results** (illustrative figures for this scenario, not published benchmarks):

| Metric | Accuracy-based monitoring | KL divergence monitoring |
|---|---|---|
| Alert latency (median) | 72 hr (label lag) | 5 min |
| False positive rate | 0.5% | 1.8% |
| False negative rate (KL > 0.05) | 31% (missed slow drift) | 7.2% |
| Monitoring overhead per event (amortised) | 0.1ms | < 0.01ms |
| Models covered (no labels needed) | 28% | 100% |
| Incidents caught before user impact | 3/month | 11/month |
| Mean time to detect drift | 72 hr | 12 min |
| Retraining triggers (true positives) | 3/month | 9/month |
| False retraining triggers | 0.2/month | 1.4/month |

**Interview discussion points:**

**Why is Jensen-Shannon divergence preferred over KL divergence for symmetric alerting?** KL divergence is asymmetric: KL(P||Q) != KL(Q||P). When the current distribution P has support in a bucket where the reference Q has zero probability, KL(P||Q) is infinite unsmoothed, and once you smooth it the finite value you get is an artifact of whatever epsilon you picked rather than a property of the data. JSD is symmetric (JSD(P,Q) = JSD(Q,P)), bounded in [0, log(2)] for nats, and handles support differences more gracefully because it uses the average distribution M = (P+Q)/2 as the reference point for both directions. For production alerting where the reference distribution also evolves over time, symmetry ensures that replacing P with Q in the comparison does not change the alert severity.

**What is the relationship between KL divergence, cross-entropy, and entropy?** KL(P||Q) = H(P, Q) - H(P), where H(P, Q) = -sum(P * log(Q)) is the cross-entropy and H(P) = -sum(P * log(P)) is the entropy of P. KL measures the extra bits needed to encode samples from P using a code optimised for Q. Cross-entropy is the total bits needed; entropy is the theoretical minimum for encoding P with its own optimal code. In the monitoring context, if the current distribution P has cross-entropy H(P, Q_ref) = 2.8 nats with the reference Q_ref and entropy H(P) = 2.3 nats, then KL = 0.5 nats, indicating the model has drifted by an amount requiring 0.5 extra nats per prediction to communicate under the reference code.

**How do you choose the number of buckets for discretising continuous model output scores?** Too few buckets (e.g., 5) miss subtle distribution shifts within bins; too many buckets (e.g., 1000) result in sparse counts per bucket, making KL estimates unreliable due to small-sample noise. The optimal choice balances resolution against reliability. A practical rule: ensure each bucket has at least 30 expected counts in both current and reference windows for the chi-squared test to be valid. With 1,200 events/second and 5-minute windows, n=360,000 events per window; with 100 buckets, expected count per bucket is 3,600 - well above the threshold of 30. Use quantile-based bins from the reference distribution to ensure uniform expected counts.

**What is the information gain interpretation of KL divergence in the context of model drift?** KL(P_current || P_reference) measures the expected additional bits of information contained in a prediction from P_current compared to what you would expect under P_reference. A KL of 0.05 nats means that, on average, each current prediction is 0.05 nats more surprising under the reference model than under the current model. The 0.05 and 0.15 numbers used throughout this scenario are illustrative fleet-specific operating points, not universal constants — there is no published threshold at which a KL value means "drift". KL is unbounded, unitful in its log base, and its magnitude depends on the bucketing scheme, the window size and the smoothing epsilon, so any threshold must be re-derived per model family by backtesting against your own confirmed incidents. The same caveat applies to the PSI rules of thumb (0.1 / 0.25) often quoted from credit-scoring practice: they are conventions from that domain, not results.

**How would you extend this system to handle multivariate input drift using mutual information?** Mutual information I(X; Y) = H(X) + H(Y) - H(X, Y) measures statistical dependence between two variables. For detecting multivariate input drift, monitor the joint distribution of the top 5 most correlated input feature pairs: if I(feature_A_current, feature_B_current) drops significantly from the reference mutual information, it indicates that the correlation structure (not just marginal distributions) has changed - a deeper form of drift. Copula-based approaches estimate joint distributions non-parametrically. An alternative is to use the model's loss on a small labelled anchor dataset (100-500 labelled samples updated weekly) as a sensitive single-number drift signal combining all distributional changes.

**What is the computational cost of computing KL divergence for 400 models every 5 minutes?** With 400 models, each with output distributions over B=100 buckets, one KL computation requires 100 multiplications and 100 log evaluations. Measured with NumPy plus `scipy.special.rel_entr` on one core of an arm64 laptop, a smoothed 100-bucket KL costs about 6 microseconds and a hand-rolled chi-squared with its survival-function lookup about 30 microseconds - roughly 36 microseconds for the pair, and note that the chi-squared dominates purely through Python and SciPy call overhead, not arithmetic. Total for 400 models: 400 * 36 microseconds = about 14 milliseconds per monitoring cycle - negligible compared to the 5-minute (300,000ms) window. The primary cost is I/O: reading 5-minute count aggregates from Redis for all 400 models (400 * 100 * 8 bytes = 320 KB) at < 2ms round-trip. The total monitoring pipeline runs in under 50ms per 5-minute cycle; amortised over the 360,000 events in that window that is under 0.15 microseconds per event, four orders of magnitude inside the 3ms per-event budget. The only truly inline cost is `record_prediction`, a single array increment.
