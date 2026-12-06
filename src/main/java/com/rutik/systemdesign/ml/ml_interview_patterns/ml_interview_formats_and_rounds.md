# ML Interview Formats and Rounds - Deep Dive

> Company interview facts below (the Meta AI-enabled coding pilot, the Google in-person round) were checked against press coverage on 2026-12-06. Loop details change often, so confirm the current format with your recruiter.

Parent module: [ML Interview Patterns and Preparation](ml_interview_patterns.md). The parent teaches the 6-step design framework, the debug checklist and the tradeoff templates. This file covers the rounds themselves: what each format measures, how the time is spent, and what a strong answer looks like in each one.

---

## 1. Concept Overview

An ML interview loop is a set of separate rounds. Each round collects one kind of evidence, and each interviewer writes feedback against one rubric. A candidate who prepares for "the ML interview" as one thing usually prepares well for one round and badly for the rest.

Most ML engineer and applied scientist loops use some mix of these formats:

| Round | Typical length | What the interviewer scores |
|-------|---------------|------------------------------|
| Recruiter screen | 20-30 min | Role fit, level, logistics |
| Technical phone screen | 45-60 min | One coding problem (DSA or ML coding), or rapid ML fundamentals |
| ML coding from scratch | 45-60 min | Implement an algorithm in NumPy or PyTorch with no library shortcut |
| ML breadth | 45-60 min | Many short questions across the field, correct and fast |
| ML depth / domain | 45-60 min | One area (ranking, NLP, vision, speech) to the level of a specialist |
| ML system design | 45-60 min | An end-to-end production design under stated constraints |
| Project deep dive | 45-60 min | Ownership, decisions and numbers from your own past work |
| Behavioral | 45-60 min | Conflict, influence, failure, scope |
| DSA coding | 45-60 min | General algorithms and data structures |
| Research talk / paper discussion | 45-60 min | Research taste and rigor (research scientist roles) |
| Take-home | 2-8 hours offline | A small working model or analysis, plus a write-up |
| AI-assisted coding | about 60 min | Problem solving with an AI assistant in the editor |

The parent module's 6-step framework is the tool for the system design round. This file gives the same treatment to the other rounds, with most space on the four ML-specific ones: **ML coding from scratch, ML breadth, ML system design and the project deep dive**.

---

## 2. Intuition

**One-line analogy:** a loop is a panel of specialist doctors. Each one runs a different test, and the hiring committee reads all the reports together. Passing the cardiology test with a top score does not cover a missed blood test.

**Mental model:** before each round, ask "what single question is this interviewer trying to answer about me?" The coding round asks "can this person turn math into correct code under time pressure?" The breadth round asks "are there holes in the fundamentals?" The design round asks "can this person make sensible decisions with no clear answer?" The deep dive asks "did this person really do the work they claim, and do they understand why it worked?"

**Why it matters:** feedback is written per round, and a debrief or hiring committee looks for a consistent picture. One strong round rarely rescues one clear "no hire", because the committee reads the "no hire" as a real gap.

**Key insight:** every round grades what you say out loud. A silent candidate who writes correct k-means code gives the interviewer less evidence than one who writes the same code and says "empty clusters are the edge case, so I reseed them". The code is equal. The evidence is not.

---

## 3. Core Principles

**One round, one rubric.** Each interviewer gets a focus area and a list of signals. A design interviewer does not score your NumPy fluency, and a coding interviewer does not care about your monitoring plan. Spend your minutes on the signal the round collects.

**Time is the hidden constraint.** A 45-minute round has about 35 minutes of real work after the opening and the closing questions. A plan that needs 50 minutes fails, even if each step is correct.

**Correct first, then fast, then elegant.** In a coding round, a working simple version beats a half-finished clever version. In a breadth round, a correct short answer beats a long one that wanders. In a design round, a complete simple pipeline beats a deep dive into one box with the rest missing.

**Say the edge case before the interviewer does.** Numerical overflow in a sigmoid, an empty cluster in k-means, ties in AUC, label leakage in a split. When you name the edge case first, you show that you know it. When the interviewer names it, they record that you missed it.

**Level changes the bar, not the format.** A senior and a staff candidate can get the same system design prompt. The senior candidate is expected to produce a sound design. The staff candidate is also expected to set the scope, to name what not to build, and to describe how the design changes as the team and data grow.

**Role changes the mix.** The common split:

| Role | Heavier on | Lighter on |
|------|-----------|------------|
| ML engineer (product) | ML system design, coding, deep dive | Research talk |
| Applied scientist | ML depth, breadth, ML coding | Large-scale infra design |
| Research scientist | Research talk, paper discussion, ML depth | Production design |
| ML infra / platform engineer | Distributed systems design, DSA coding | Modeling breadth |
| Data scientist (ML) | Statistics, experiment design, SQL | Low-level ML coding |

---

## 4. Types / Architectures / Strategies

### A. ML coding from scratch

The prompt is "implement X without scikit-learn", in NumPy or plain PyTorch tensors. The interviewer checks three things: the math is right, the code runs, and you handle the edge cases. Most prompts come from a short list:

| Prompt family | Common prompts | The edge case that separates candidates |
|---------------|----------------|------------------------------------------|
| Linear models | Linear regression with gradient descent or the normal equation, logistic regression | Numerically stable log loss, feature scaling, convergence check |
| Clustering | k-means, k-means++ init | Empty clusters, convergence by assignment change, multiple restarts |
| Neighbours | KNN classifier, KNN regression | Vectorised distance with the `a^2 - 2ab + b^2` trick, ties in the vote |
| Trees | Best split by Gini or entropy, a small decision tree | Sorting once per feature, thresholds between distinct values only |
| Probabilistic | Gaussian or multinomial Naive Bayes | Log space to avoid underflow, Laplace smoothing |
| Neural basics | Softmax and cross-entropy, a two-layer MLP with manual backprop | Max-subtraction in softmax, gradient check with finite differences |
| Attention | Scaled dot-product attention, multi-head attention, causal mask | The `sqrt(d_k)` scale, masking with `-inf` before softmax |
| Vision | IoU, NMS, a 2D convolution with loops | Boxes with zero area, the order of suppression |
| Metrics | AUC-ROC from scratch, precision@k, NDCG | Ties in scores, an all-positive or all-negative label set |
| Sampling | Reservoir sampling, weighted sampling, top-k / top-p sampling | Stream of unknown length, probabilities that do not sum to 1 |

The structure that works in 45 minutes:

1. **Restate the interface** (2 minutes). Write the function signature with types and shapes: `def kmeans(X: np.ndarray, k: int) -> tuple[np.ndarray, np.ndarray]`, with `X` of shape `(n, d)`.
2. **Say the algorithm in four lines** (3 minutes). The interviewer can correct a wrong plan here, before you spend 20 minutes on it.
3. **Write the straight path** (15 minutes). Vectorised, no early optimisation.
4. **Run a tiny example by hand or in the editor** (5 minutes). Two clusters of three points each.
5. **Handle the edge cases** (5 minutes). Name each one, then fix it in code.
6. **State the complexity and the next step** (3 minutes). "This is `O(n k d)` per iteration. For 100M points I would use mini-batch k-means."

### B. ML breadth

The prompt is a fast series of questions: "What is the difference between L1 and L2 regularisation?", "Why does batch norm help?", "What does a high learning rate do to Adam?". The round tests that you have no large holes. Depth on any one answer earns little. A wrong or confused answer costs a lot.

A strong breadth answer has four parts and takes 30 to 60 seconds:

1. **Definition** in one sentence.
2. **Mechanism**: why it works.
3. **Failure case**: when it does not work.
4. **One number or example**: "dropout of 0.1 in transformers, 0.5 in older MLPs".

Topics that come up in almost every breadth round: bias-variance, regularisation, the loss functions and their gradients, optimisers (SGD, momentum, Adam, AdamW), batch norm and layer norm, overfitting signals, class imbalance, evaluation metrics (precision, recall, AUC-ROC, AUC-PR, NDCG), calibration, cross-validation and leakage, tree ensembles (bagging vs boosting), embeddings, attention and transformers, and A/B testing basics. The parent module's §12 and the [model selection guide](../model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md) cover most of this list.

### C. ML system design

The prompt is an open product problem: "design a feed ranker", "design fraud detection for a payments company", "design visual search". The parent module's [6-step framework](ml_interview_patterns.md) and the [ML system design framework](../ml_system_design/design_framework.md) cover the method. The format facts to remember:

- The interviewer wants **breadth first, then depth where they push**. Draw the full pipeline in the first 15 minutes, then go deep on the box the interviewer asks about.
- **Metrics come before models.** Name the offline metric, the online metric and the guardrail metric before you name an architecture.
- **Numbers make the design real.** QPS, latency budget, candidate count, feature count, data volume per day.
- **Close with monitoring and iteration.** A design that stops at training reads as junior.

### D. Project deep dive

The prompt is "tell me about an ML project you are proud of". The interviewer then drills down with "why" questions until they reach the edge of what you know. The round checks three things: you did the work, you understand why it worked, and you can measure your own impact.

A structure that survives the drill-down:

| Part | What to say | Time |
|------|------------|------|
| Context | The business problem, the metric it moved, the scale | 2 min |
| Your role | What you owned, not what the team did | 1 min |
| Baseline | What existed before and its number | 1 min |
| Key decisions | Two or three choices, each with the alternative you rejected and why | 5 min |
| Result | Offline and online numbers, with the experiment that proved them | 2 min |
| What broke | One real failure and the fix | 2 min |
| What you would change | A real limit of the design you shipped | 1 min |

Prepare for the follow-ups the interviewer will ask on every decision: "how did you choose that threshold?", "what was the variance of that A/B test?", "why not a simpler model?", "how did you know the labels were correct?". If you cannot answer the third "why" on a decision, choose a different project or a different decision.

### E. Behavioral

Behavioral rounds in ML loops use the same questions as other engineering loops: conflict, a failed project, influence without authority, a hard tradeoff. ML adds two common themes: a model that worked offline and failed online, and a disagreement with product about a metric. See [Behavioral Interview Systems](../../soft_skills/behavioral_interview_systems/behavioral_interview_systems.md) for the story bank method.

### F. Research talk and paper discussion

Research scientist loops often include a 45 to 60 minute talk on your past research, followed by questions, or a discussion of a paper the interviewer chooses. The interviewer scores research taste (why this problem), rigor (baselines, ablations, statistical significance) and honesty about limits. The most common failure is a talk that presents results without the ablation that shows which part of the method caused them.

### G. Take-home

A take-home gives a dataset and a task, with a time limit from a few hours to a few days. The reviewer reads the code and the write-up later. The strongest submissions are not the most accurate ones. They are the ones with a clean baseline, a leak-free split, a clear metric choice, error analysis and an honest "what I would do with more time" section. A take-home that tunes a complex model on a leaky split fails, even with a high score.

### H. AI-assisted coding

Some companies now run a coding round where the candidate uses an AI assistant in the editor. Meta started a pilot of this format in 2025 (see §7). The interviewer scores how you split the problem, what you ask the assistant for, how you check its output, and how fast you find its mistakes. The repo's [AI-assisted round playbook](../../cs_fundamentals/dsa_patterns/ai_assisted_round_playbook.md) covers this format in depth. For ML prompts, the same rule applies as in a normal coding round: you must explain every line the assistant writes, and you must test it on a small case you can check by hand.

---

## 5. Architecture Diagrams

### A typical onsite loop and where the decision is made

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef screen  fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef round   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef decide  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef out     fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold

    app(["Application"]) --> rec("Recruiter<br/>screen")
    rec --> phone("Technical<br/>phone screen")
    phone --> loop

    subgraph loop["Onsite loop"]
        direction TB
        code("ML coding")
        breadth("ML breadth<br/>or depth")
        design("ML system<br/>design")
        deep("Project<br/>deep dive")
        beh("Behavioral")
    end

    loop --> fb("Written feedback<br/>per round")
    fb --> hc("Debrief or<br/>hiring committee")
    hc --> offer(["Offer, level,<br/>or no hire"])

    class app io
    class rec,phone screen
    class code,breadth,design,deep,beh round
    class fb,hc decide
    class offer out
```

Each round produces its own written feedback. The committee reads all of it together, so one clear gap in one round counts against strong results elsewhere.

### Time budget for a 45-minute ML coding round

```mermaid
flowchart LR
    classDef talk  fill:#61afef,stroke:#2e86c1,color:#1a1a1a
    classDef build fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef check fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef close fill:#c678dd,stroke:#9b59b6,color:#fff

    a("Intro<br/>3 min") --> b("Interface<br/>and shapes<br/>2 min")
    b --> c("Plan in<br/>4 lines<br/>3 min")
    c --> d("Straight-path<br/>code<br/>15 min")
    d --> e("Tiny example<br/>run<br/>5 min")
    e --> f("Edge cases<br/>5 min")
    f --> g("Complexity,<br/>scale-up<br/>4 min")
    g --> h("Your questions<br/>8 min")

    class a,h close
    class b,c talk
    class d build
    class e,f,g check
```

The plan step is cheap insurance. If the plan is wrong, the interviewer corrects it in minute 6, not minute 30.

### How a project deep dive drills down

```mermaid
sequenceDiagram
    participant I as Interviewer
    participant C as Candidate
    C->>I: We moved fraud recall from 61% to 74% at the same precision
    I->>C: What did you change?
    C->>I: Added graph features from the device-account links
    I->>C: Why graph features and not more transaction features?
    C->>I: Error analysis showed most missed fraud came from shared devices
    I->>C: How did you build the error analysis set?
    C->>I: 500 missed cases, labeled by two analysts, kappa 0.82
    I->>C: How did you know the recall gain was real online?
    C->>I: Two-week A/B test, chargeback rate as the guardrail
    Note over I,C: Each answer opens the next why. The round ends where your knowledge ends.
```

The interviewer is looking for the depth at which your answers stop being specific. Prepare each key decision to at least three levels of "why".

### Prep effort by round, for an ML engineer loop

```mermaid
xychart-beta
    title "Suggested share of prep hours, ML engineer loop"
    x-axis ["ML sys design", "ML coding", "DSA coding", "Breadth", "Deep dive", "Behavioral"]
    y-axis "Percent of prep hours" 0 --> 35
    bar [28, 20, 18, 14, 12, 8]
```

This split is a starting point for a product ML engineer loop, not a rule. Move hours toward research talk and ML depth for a research scientist loop, and toward distributed systems for an ML infra loop.

---

## 6. How It Works - Detailed Mechanics

### 6.1 ML coding: k-means from scratch, interview-ready

This is the most common from-scratch prompt. The version below handles the three edge cases interviewers probe: k-means++ init, empty clusters and convergence.

```python
import numpy as np


def kmeans_pp_init(X: np.ndarray, k: int, rng: np.random.Generator) -> np.ndarray:
    """k-means++: pick each new centre with probability proportional to squared distance."""
    n = X.shape[0]
    centres = [X[rng.integers(n)]]
    for _ in range(1, k):
        d2 = np.min(((X[:, None, :] - np.array(centres)[None, :, :]) ** 2).sum(-1), axis=1)
        probs = d2 / d2.sum() if d2.sum() > 0 else np.full(n, 1.0 / n)
        centres.append(X[rng.choice(n, p=probs)])
    return np.array(centres)


def kmeans(
    X: np.ndarray, k: int, max_iter: int = 100, seed: int = 0
) -> tuple[np.ndarray, np.ndarray]:
    """Return (centres of shape (k, d), labels of shape (n,))."""
    if k > len(X):
        raise ValueError("k cannot exceed the number of points")
    rng = np.random.default_rng(seed)
    centres = kmeans_pp_init(X, k, rng)
    labels = np.full(len(X), -1)
    for _ in range(max_iter):
        # ||x - c||^2 = ||x||^2 - 2 x.c + ||c||^2, shape (n, k), no (n, k, d) tensor
        d2 = (X**2).sum(1)[:, None] - 2 * X @ centres.T + (centres**2).sum(1)[None, :]
        new_labels = d2.argmin(axis=1)
        if np.array_equal(new_labels, labels):
            break  # converged: no point changed cluster
        labels = new_labels
        for j in range(k):
            members = X[labels == j]
            if len(members) == 0:
                # empty cluster: reseed at the point farthest from its current centre
                far = d2[np.arange(len(X)), labels].argmax()
                centres[j] = X[far]
            else:
                centres[j] = members.mean(axis=0)
    return centres, labels


if __name__ == "__main__":
    rng = np.random.default_rng(1)
    X = np.vstack([rng.normal(0, 0.3, (50, 2)), rng.normal(5, 0.3, (50, 2))])
    c, y = kmeans(X, k=2)
    assert len(set(y[:50])) == 1 and len(set(y[50:])) == 1 and y[0] != y[50]
    print(np.round(np.sort(c[:, 0])).astype(int))  # [0 5]
```

What to say while you write it: "I use the expanded distance form so memory is `O(n k)`, not `O(n k d)`. I stop when no label changes, which is exact, instead of a tolerance on centre movement. An empty cluster would give a NaN mean, so I reseed it at the farthest point."

### 6.2 ML coding: logistic regression with a stable loss and a gradient check

```python
import numpy as np


def log_loss(w: np.ndarray, X: np.ndarray, y: np.ndarray, l2: float = 0.0) -> float:
    z = X @ w
    # log(1 + e^z) - y z, computed with logaddexp so large |z| never overflows
    return float(np.mean(np.logaddexp(0.0, z) - y * z) + 0.5 * l2 * w @ w)


def grad(w: np.ndarray, X: np.ndarray, y: np.ndarray, l2: float = 0.0) -> np.ndarray:
    p = 0.5 * (1.0 + np.tanh(0.5 * (X @ w)))  # sigmoid without overflow
    return X.T @ (p - y) / len(y) + l2 * w


def fit(X: np.ndarray, y: np.ndarray, lr: float = 0.5, steps: int = 2000, l2: float = 1e-3) -> np.ndarray:
    Xb = np.hstack([X, np.ones((len(X), 1))])  # bias column
    w = np.zeros(Xb.shape[1])
    for _ in range(steps):
        w -= lr * grad(w, Xb, y, l2)
    return w


def grad_check(X: np.ndarray, y: np.ndarray, eps: float = 1e-6) -> float:
    w = np.random.default_rng(0).normal(size=X.shape[1])
    num = np.array([
        (log_loss(w + eps * e, X, y) - log_loss(w - eps * e, X, y)) / (2 * eps)
        for e in np.eye(len(w))
    ])
    return float(np.max(np.abs(num - grad(w, X, y))))


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    X = rng.normal(size=(400, 3))
    y = (X @ np.array([2.0, -1.0, 0.5]) + 0.3 > 0).astype(float)
    assert grad_check(X, y) < 1e-6
    w = fit(X, y)
    acc = ((np.hstack([X, np.ones((400, 1))]) @ w > 0) == y).mean()
    print(f"train accuracy {acc:.2f}")  # close to 1.00 on separable data
```

The gradient check is worth the 2 minutes it costs. It proves the gradient is right in front of the interviewer, and the interviewer sees that you test math the same way you test code.

### 6.3 ML coding: AUC-ROC from scratch with ties

AUC is the probability that a random positive scores higher than a random negative, with a tie counted as one half. The rank form computes it in `O(n log n)`:

```python
import numpy as np


def auc_roc(y: np.ndarray, s: np.ndarray) -> float:
    pos, neg = int(y.sum()), int(len(y) - y.sum())
    if pos == 0 or neg == 0:
        raise ValueError("AUC is undefined with one class")
    order = np.argsort(s, kind="mergesort")
    s_sorted = s[order]
    ranks = np.empty(len(s))
    i = 0
    while i < len(s):  # average ranks over runs of tied scores
        j = i
        while j + 1 < len(s) and s_sorted[j + 1] == s_sorted[i]:
            j += 1
        ranks[order[i : j + 1]] = (i + j) / 2 + 1
        i = j + 1
    return float((ranks[y == 1].sum() - pos * (pos + 1) / 2) / (pos * neg))


if __name__ == "__main__":
    y = np.array([0, 0, 1, 1])
    assert auc_roc(y, np.array([0.1, 0.4, 0.35, 0.8])) == 0.75
    assert auc_roc(y, np.array([0.5, 0.5, 0.5, 0.5])) == 0.5  # all ties
    print("ok")
```

### 6.4 ML coding: scaled dot-product attention with a causal mask

```python
import numpy as np


def attention(q: np.ndarray, k: np.ndarray, v: np.ndarray, causal: bool = False) -> np.ndarray:
    """q, k, v: (T, d). Returns (T, d)."""
    d = q.shape[-1]
    scores = q @ k.T / np.sqrt(d)  # without the scale, softmax saturates as d grows
    if causal:
        T = scores.shape[0]
        scores = np.where(np.triu(np.ones((T, T), dtype=bool), k=1), -np.inf, scores)
    scores -= scores.max(axis=-1, keepdims=True)  # stable softmax
    w = np.exp(scores)
    w /= w.sum(axis=-1, keepdims=True)
    return w @ v


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    q = k = v = rng.normal(size=(4, 8))
    out = attention(q, k, v, causal=True)
    assert np.allclose(out[0], v[0])  # token 0 can only see itself
    print(out.shape)
```

### 6.5 The breadth answer template, applied

**Question:** "Why does batch norm help training?"

| Part | Answer |
|------|--------|
| Definition | Batch norm normalises each feature over the mini-batch to zero mean and unit variance, then applies a learned scale and shift. |
| Mechanism | It smooths the loss surface, which allows a higher learning rate and makes training less sensitive to initialisation. |
| Failure case | Small batches give noisy statistics, and the train and eval behaviour differ, so forgetting `model.eval()` breaks inference. |
| Number | The Group Norm paper shows batch norm error rising sharply at 2 to 4 images per GPU, where group norm holds steady. |

This takes about 40 seconds to say. Stop there and let the interviewer choose whether to go deeper.

### 6.6 How interviewers score: the rubric behind the round

| Signal | Strong | Weak |
|--------|--------|------|
| Problem framing | Restates the problem, asks one or two sharp questions | Starts coding or drawing at once |
| Correctness | Code runs, math is right, edge cases named and fixed | Works on the happy path only |
| Communication | Thinks out loud, explains each decision | Long silences, then a finished answer |
| Tradeoffs | Names the alternative and why it lost | Gives one option as if it were the only one |
| Numbers | Gives sizes, latencies, metric values | Uses "large", "fast", "better" |
| Ownership (deep dive) | Says "I" for own work, "we" for team work, and keeps them separate | "We" for everything, or "I" for everything |
| Coachability | Uses a hint at once and builds on it | Argues with a hint or ignores it |

---

## 7. Real-World Examples

**Meta, AI-enabled coding interviews (2025).** 404 Media reported in July 2025 that Meta would let some job candidates use an AI assistant during coding interviews, and Meta confirmed the plan to Business Insider. Meta described the format as closer to how its engineers work and less open to LLM-based cheating. The rollout is an invite-only pilot. Secondary coverage describes a 60-minute round in a CoderPad environment with a built-in assistant that replaces one of the onsite coding rounds. Treat those details as reported, not official.

**Google, a required in-person round (2025).** Sundar Pichai said on the Lex Fridman Podcast in June 2025 that Google would bring back at least one round of in-person interviews, to make sure candidates have the fundamentals. Press coverage tied the change to AI-assisted cheating in virtual interviews. For ML candidates, the practical effect is that at least one round must be passed with no tools at all.

**Chip Huyen, *Introduction to Machine Learning Interviews*.** The free online book splits the process into an interview pipeline, behavioral questions and a bank of over 200 knowledge questions labelled by difficulty. It reports that almost every company the author spoke to asks at least one ML system design question, and that candidates often find these the hardest. This repo summarises the companion book on design in [ML System Design Interview](../../book/machine_learning_system_design_interview/machine_learning_system_design_interview.md).

---

## 8. Tradeoffs

### Formats from the hiring side

| Format | Signal quality | Candidate cost | Cheating risk | Common use |
|--------|---------------|----------------|---------------|------------|
| Live ML coding | High for implementation skill | 1 hour | Medium when remote | Most MLE loops |
| Take-home | High for end-to-end judgment | 2-8 hours | High | Startups, some applied science roles |
| ML breadth | Medium, finds holes fast | 1 hour | Medium when remote | Phone screens, applied science |
| ML system design | High for senior and above | 1 hour | Low, open-ended | Almost every MLE loop |
| Project deep dive | High for ownership and depth | 1 hour | Low, follow-ups expose rehearsed stories | Senior and above |
| AI-assisted coding | High for tool-era working style | 1 hour | Low, AI use is allowed | Pilots at some large companies |
| Research talk | High for research taste | Prep of days | Low | Research scientist loops |

### Candidate choices inside a round

| Choice | Option A | Option B | Pick A when | Pick B when |
|--------|----------|----------|-------------|-------------|
| Code style | Loops, then vectorise | Vectorised from the start | You are unsure of the shapes | You know the broadcast rules well |
| Design depth | Full pipeline first | Deep on modeling first | Always, in the first 15 minutes | Only when the interviewer asks |
| Deep dive project | Biggest impact | Clearest personal ownership | You owned the key decisions | The big project was a team effort |
| Breadth answer | Short and exact | Long and complete | Default | The interviewer asks "go deeper" |
| Take-home scope | Strong baseline plus error analysis | Many models tuned | Default | The prompt asks for a leaderboard score |

---

## 9. When to Use / When NOT to Use

**Use the from-scratch structure (interface, plan, code, test, edge cases) when** the prompt says "implement" or "without a library". It also helps in a take-home when you must explain a custom metric.

**Do not write from scratch when** the prompt is a design or applied modeling question. Saying "I would use LightGBM with these features" is correct in a design round. Writing gradient boosting by hand there wastes the round.

**Use the four-part breadth answer when** the question is a single concept. **Do not use it when** the question is a scenario ("your model's AUC dropped overnight, what do you do?"). A scenario needs the debug checklist from the parent module, not a definition.

**Use the full deep dive template when** you have 45 minutes on one project. **Use a 2-minute version when** a design or behavioral interviewer asks "have you done something like this?". Give the context, your decision and the number, then stop.

**Ask for the round format in advance when** the recruiter has not given it. "Is the ML coding round in NumPy or PyTorch, and can I run code?" is a normal question, and the answer changes how you prepare.

**Do not prepare one round type at the expense of the others when** the loop has five rounds. One "no hire" in a round you skipped can decide the outcome.

---

## 10. Common Pitfalls

**Pitfall 1: the naive sigmoid in a from-scratch logistic regression.** The candidate writes `np.log(1 / (1 + np.exp(-z)))`. It passes the toy example, then the interviewer asks "what if a feature is not scaled?" and `z = -800` gives `exp(800) = inf`, a loss of `-inf`, and NaN gradients. The interviewer records a numerical stability gap.

```python
# BROKEN
import numpy as np

def log_loss_broken(z: np.ndarray, y: np.ndarray) -> float:
    p = 1 / (1 + np.exp(-z))                 # exp(800) overflows to inf, p becomes 0
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))  # log(0) = -inf

print(log_loss_broken(np.array([-800.0]), np.array([1.0])))  # inf, plus a RuntimeWarning
```

```python
# FIX
import numpy as np

def log_loss(z: np.ndarray, y: np.ndarray) -> float:
    # -[y log p + (1-y) log(1-p)] with p = sigmoid(z) simplifies to log(1 + e^z) - y z
    return float(np.mean(np.logaddexp(0.0, z) - y * z))

print(log_loss(np.array([-800.0]), np.array([1.0])))  # 800.0, the correct finite loss
```

The broken version is correct algebra and wrong arithmetic. It fails only for large `|z|`, which the small example never reaches, so it looks fine until the interviewer asks the one question that tests it.

**Pitfall 2: the design round with no numbers.** The candidate draws a clean two-tower retrieval and ranking pipeline and never says how many candidates, how many QPS or what latency. The interviewer cannot tell whether the design fits, and the feedback says "high level, no depth". Fix: write five numbers in the corner of the board in the first 5 minutes and refer to them.

**Pitfall 3: a rehearsed deep dive that breaks at the second "why".** The candidate tells a smooth story about a 12% lift, then cannot say how the A/B test was sized or what the confidence interval was. The interviewer concludes the candidate was near the work, not in it. Fix: for every number in your story, prepare where it came from and how you know it is real.

**Pitfall 4: "we" for everything.** In a deep dive, "we built", "we decided", "we shipped" gives the interviewer nothing to credit to you. Fix: use "I" for the decisions you made and "the team" for the rest. Interviewers respect a clear line more than a large claim.

**Pitfall 5: breadth answers that turn into lectures.** A 4-minute answer on batch norm uses time the interviewer had planned for 5 more questions. The interviewer then has fewer data points and notes "verbose". Fix: stop after the four parts and let the interviewer pull more.

**Pitfall 6: the take-home with a leaky split.** The candidate gets 0.97 AUC on a churn take-home, with a random split on a dataset that has several rows per user. The reviewer finds the leak in 2 minutes and rejects the submission, even though the modeling code is good. Fix: split by user or by time, say so in the write-up, and report the honest number. See [Imbalanced Data and Leakage Traps](../imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md).

**Pitfall 7: trusting the AI assistant in an AI-assisted round.** The assistant writes a plausible NMS function that sorts scores in ascending order. The candidate pastes it and moves on. The interviewer added the bug check to see whether the candidate reads the code. Fix: run every generated function on a case where you know the answer before you build on it.

---

## 11. Technologies & Tools

| Tool | Where it shows up | Note |
|------|-------------------|------|
| CoderPad / HackerRank / CodeSignal | Live coding rounds | Ask whether you can run code. Some rounds disable execution |
| NumPy | ML coding from scratch | Know broadcasting, `argsort`, `einsum`, `np.logaddexp` |
| PyTorch | ML coding for deep learning roles | Some rounds allow `torch` but not `torch.nn` |
| Jupyter / Colab | Take-homes | Submit a clean notebook plus a script that reproduces the result |
| scikit-learn | Take-homes, design discussions | Fine to use unless the prompt says "from scratch" |
| Excalidraw / Miro | System design over video | Whiteboard tools, or a shared doc. Practice drawing a pipeline fast in the tool the company uses |

- In AI-assisted rounds you get an AI assistant in the editor. Practice reviewing generated code under time pressure.

---

## 12. Interview Questions with Answers

**Q: In an ML coding round, why do interviewers care so much about numerical stability in softmax and log loss?**
**Short:** Naive exp and log overflow or hit log(0) for large logits, giving inf or NaN, and production models see large logits all the time.
`np.exp(800)` overflows to `inf`, and `log(sigmoid(z))` becomes `log(0)` for very negative `z`. The fixes are standard and short: subtract the row max before softmax, and compute log loss as `logaddexp(0, z) - y z`. Interviewers use this as a quick test of whether you have trained real models, because real models hit these values on unscaled features or at the end of training. Name the issue before the interviewer asks.

**Q: How do you handle an empty cluster when you implement k-means from scratch?**
**Short:** Reseed the empty centre, usually at the point farthest from its current centre, because the mean of zero points is NaN.
If no point is assigned to a centre, `members.mean(axis=0)` returns NaN and the NaN spreads to every later distance. Common fixes are to reseed at the point with the largest distance to its centre, to reseed at a random point, or to split the largest cluster. Say which one you chose and why. Also mention k-means++ init, which makes empty clusters rarer in the first place.

**Q: What is the difference between an ML breadth round and an ML depth round?**
**Short:** Breadth checks many fundamentals quickly for holes, while depth takes one area to specialist level with long follow-up chains.
A breadth round asks 15 to 30 short questions across the field and scores correctness and speed. A wrong answer costs more than a short answer. A depth round picks your area (ranking, NLP, vision) and asks why, then why again, until you reach the edge of your knowledge. Prepare breadth with a broad question bank, and prepare depth by reading the key papers in your area and being able to derive their main equations.

**Q: How should you structure the first 15 minutes of an ML system design round?**
**Short:** Clarify goals and constraints, define offline and online metrics, then draw the full pipeline end to end before going deep anywhere.
Spend about 5 minutes on requirements and scale, 3 minutes on the ML task and metrics, and the rest on a complete box diagram: data, features, candidate generation, ranking, serving, monitoring. The full pipeline shows the interviewer that you can see the whole system, and it lets them choose where to push. Candidates who spend 25 minutes on model architecture and never reach serving or monitoring are rated junior.

**Q: What does an interviewer try to learn in a project deep dive?**
**Short:** Whether you did the work you claim, understood why it worked, and can measure your own impact with real numbers.
The interviewer asks follow-up "why" questions on each decision until your answers stop being specific. They check the metric you moved, how you proved the change was real, what you rejected, and what broke. They also listen for ownership: what you decided versus what the team decided. Prepare each key decision to three levels of "why", with the numbers behind it.

**Q: How do you pick which project to present in a deep dive?**
**Short:** Pick the project where you owned the key decisions and can defend every number, even if another project had a bigger headline.
Impact matters, but ownership and depth matter more, because the drill-down tests what you personally know. A team project with a huge result where you owned one small part gives a weak round. A smaller project you drove from problem framing to A/B test gives a strong one. Prefer a project with a real failure you fixed, because "what went wrong?" is a near-certain question.

**Q: Why do take-home submissions with the highest accuracy often fail?**
**Short:** Reviewers score judgment, not leaderboard rank, so a leaky split, no baseline, or no error analysis fails even with a high score.
The reviewer reads the code and the write-up to see how you work when nobody is watching. Common failures are a random split on grouped or time-ordered data, a complex model with no simple baseline, tuning on the test set, and no discussion of errors. A clean logistic regression baseline, a correct split, a clear metric choice and an honest limits section usually beat a tuned ensemble with a 0.97 AUC from a leak.

**Q: How should you compute AUC-ROC from scratch, and what edge cases matter?**
**Short:** Use ranks: AUC equals the rank sum of positives minus pos(pos+1)/2, divided by pos times neg, with tied scores given average ranks.
This is the Mann-Whitney U form and runs in `O(n log n)` after a sort. Ties must get the average of their ranks, or the AUC moves with the sort order. AUC is undefined when all labels are one class, so raise an error there. Check your code on all-tied scores, which must give exactly 0.5.

**Q: How should you use an AI assistant in an AI-assisted coding round?**
**Short:** Split the problem yourself, ask the assistant for small checkable pieces, and test each piece on a case you can verify by hand.
The interviewer scores your judgment, not the assistant's output. Strong candidates write the interface and the plan themselves, ask for one function at a time, read every line, and run a small test before building on it. Weak candidates paste the whole prompt in and accept the first answer. Assume the interviewer chose a problem where the first generated answer has a subtle bug.

**Q: What does a strong 45-second answer to a breadth question contain?**
**Short:** A one-sentence definition, the mechanism, a failure case, and one concrete number or example, then stop talking.
For example, for dropout: it zeroes random activations during training; it reduces co-adaptation and acts like an ensemble; it hurts when used with batch norm in some orders and must be off at eval time; transformers often use 0.1. This shape shows understanding and fits the pace of the round. Let the interviewer ask for more depth.

**Q: How does the bar for a system design round differ between senior and staff candidates?**
**Short:** Seniors must produce a sound end-to-end design, while staff candidates must also set scope, name what not to build, and plan evolution.
Both levels get similar prompts. The senior bar is a correct, complete design with sensible metrics and tradeoffs. The staff bar adds problem shaping: which part of the problem to solve first, which parts to buy or skip, how the design changes at ten times the scale, and how several teams would own it. A staff candidate who gives only a correct senior answer is often levelled down.

**Q: When is it correct to use a library in an ML coding round?**
**Short:** Use NumPy or tensor operations freely, but write the algorithm itself unless the interviewer says a library call is fine.
The prompt "implement logistic regression" means you write the loss, the gradient and the update. Calling `sklearn.linear_model.LogisticRegression` answers nothing. Matrix products, `argsort` and `logaddexp` are fine, because they are the building blocks, not the algorithm. If you are unsure, ask: "can I use NumPy for linear algebra?" The answer is almost always yes.

**Q: How do you prepare the numbers for a project deep dive?**
**Short:** For every number in the story, know its source, the experiment that produced it, its uncertainty, and the baseline it compares to.
"Recall went from 61% to 74%" invites four questions: on what data, at what precision, compared with what, and how confident are you. Prepare the evaluation set, the A/B test length and size, the confidence interval or p-value, and the guardrail metrics. If you no longer have the exact figures, say the approximate value and say that it is approximate. A made-up exact number that collapses under follow-up is worse than an honest range.

**Q: What should you do when you get stuck in an ML coding round?**
**Short:** Say where you are stuck, solve a smaller version or a loop version first, and use any hint the interviewer gives at once.
Silence gives the interviewer no evidence. Saying "I am unsure how to vectorise the distance, so I will write the double loop first and fix it later" keeps the round moving and shows judgment. Interviewers often give hints, and how fast you use one is part of the score. A working loop version with a stated vectorisation plan beats an unfinished vectorised one.

**Q: How do research scientist loops differ from ML engineer loops?**
**Short:** Research loops add a research talk and paper discussion and weigh depth and rigor, while MLE loops weigh production design and coding.
A research scientist loop usually includes a talk on your past work, deep questions in your area and a paper discussion. Interviewers score problem choice, baselines, ablations and honesty about limits. An ML engineer loop puts more weight on ML system design, coding and production judgment. Many applied scientist loops sit in between, with ML coding, depth and a lighter design round.

**Q: Why do some companies require at least one in-person round for ML roles?**
**Short:** An in-person round removes hidden AI help, so the company can check fundamentals that remote rounds can no longer measure reliably.
Google said in 2025 that it would bring back at least one in-person round for this reason. Other companies move the other way and allow AI in a controlled format. For a candidate, both trends mean the same thing: you need one set of skills that works with no tools at all, and a second set for working well with an assistant.

**Q: How do you recover after a weak round in the middle of a loop?**
**Short:** Reset for the next round, because each interviewer scores only their own round and usually does not know how the others went.
Interviewers write feedback on their own round, often before they talk to each other. Carrying a bad mood into the next round can turn one weak signal into two. If you realise a mistake from an earlier round, you can mention the fix to the recruiter at the end, briefly. Do not spend the next round's time on it.

---

## 13. Best Practices

1. **Ask the recruiter for the round list and the format of each round** (language, code execution, whiteboard tool). Prepare to that list.
2. **Keep a from-scratch bank of 15 implementations** (the table in §4A) and write each one at least twice under a 30-minute timer.
3. **Run every from-scratch implementation on a case you can check by hand**, in the interview and in practice.
4. **Write five numbers on the board early in every design round**: users, QPS, latency budget, candidate count, data per day.
5. **Prepare two deep dive projects**, each with three key decisions, each decision to three levels of "why", and the source of every number.
6. **Practice breadth answers out loud with a timer**, and stop at 60 seconds.
7. **Separate "I" and "the team" in every story.**
8. **In a take-home, write the baseline first, the split second, and the model last.** Put the limits section in the write-up.
9. **Practice one AI-assisted session per week** if the loop has that format, and focus on finding the assistant's bugs.
10. **Do mock rounds with a peer who interrupts.** Real interviewers interrupt, and an uninterrupted rehearsal hides gaps.

---

## 14. Case Study

**Problem.** A candidate with four years of experience on a recommendations team has a senior ML engineer onsite in three weeks. The recruiter lists five rounds: ML coding (NumPy, code runs), ML system design, project deep dive, DSA coding and behavioral. The candidate has about 40 hours to prepare.

**Plan.** Using the split from §5, the candidate spends about 11 hours on ML system design (six timed mocks on feed ranking, ads CTR, search, notification ranking, fraud and visual search), 8 hours on ML coding, 7 on DSA, 6 on the deep dive, 5 on breadth to cover gaps that design mocks exposed, and 3 on behavioral stories.

**ML coding prep.** The candidate writes the ten most common prompts from §4A twice each. The second pass is under a 30-minute timer, and each one ends with a hand-checkable test. One test exposes a real bug.

**BROKEN -> FIX: AUC that changed with the input order.** The candidate's first AUC function sorted by score and counted, for each positive, the negatives ranked below it. On a practice set where a model output many identical scores (a tree model with few leaves), the result changed when the rows were shuffled.

```python
# BROKEN
import numpy as np

def auc_broken(y: np.ndarray, s: np.ndarray) -> float:
    order = np.argsort(s)                 # ties keep an arbitrary order
    y_sorted = y[order]
    neg_seen, total = 0, 0
    for label in y_sorted:
        if label == 0:
            neg_seen += 1
        else:
            total += neg_seen             # a tied negative counts fully or not at all
    return total / (y.sum() * (len(y) - y.sum()))

y = np.array([1, 0, 1, 0]); s = np.array([0.5, 0.5, 0.5, 0.5])
print(auc_broken(y, s), auc_broken(y[::-1], s))  # 0.25 0.75, depending on row order
```

```python
# FIX
import numpy as np

def auc(y: np.ndarray, s: np.ndarray) -> float:
    pos, neg = y.sum(), len(y) - y.sum()
    # pairwise form: a tie counts as one half, so row order cannot matter
    diff = s[y == 1][:, None] - s[y == 0][None, :]
    return float(((diff > 0).sum() + 0.5 * (diff == 0).sum()) / (pos * neg))

y = np.array([1, 0, 1, 0]); s = np.array([0.5, 0.5, 0.5, 0.5])
print(auc(y, s), auc(y[::-1], s))  # 0.5 0.5
```

The broken version gave correct answers on every test with distinct scores, which is why it survived the first pass. Tied scores are common in real models (trees, calibrated buckets, rounded outputs), and interviewers like to ask about them. The pairwise fix is `O(pos x neg)` memory, which is fine for an interview. The candidate then wrote the rank form from §6.3 as the scalable answer and practised explaining both.

**Deep dive prep.** The candidate picks a project where they owned the move from a GBDT ranker to a two-tower retrieval stage. They write down three decisions: why two-tower and not a cross-encoder for retrieval, why in-batch negatives with a log-Q correction, and why they kept the GBDT ranker. For each, they prepare three levels of "why" and the evidence: recall@500 from 0.41 to 0.58 offline, a 2-week A/B test with a 1.9% lift in watch time and a confidence interval of plus or minus 0.6%, and a latency guardrail at p99 under 40 ms. A peer mock exposes one gap: the candidate cannot explain how the log-Q correction changes the softmax. They spend one hour on it.

**Result.** In the onsite, the coding prompt is "implement k-means and evaluate it". The candidate writes the §6.1 version, names the empty-cluster case before the interviewer does, and has 10 minutes left to discuss the silhouette score. The deep dive interviewer asks exactly the log-Q question. The design prompt is notification ranking, one of the six mocks. The feedback the recruiter later shares names "clear edge-case thinking" in coding and "specific, defensible numbers" in the deep dive.

**What the case shows.** The candidate did not study more ML than other candidates. They prepared per round, tested their own code the way an interviewer would, and fixed the one deep dive gap a mock found. A loop rewards that more than extra hours of reading.
