# Design a Notification Ranking System (Push, Email and In-App Volume Optimization)

## Intuition

> "Every notification spends a little of the user's attention, and the account is shared by every team in the company. The system's job is to spend it only where a send changes what the user does, and to stop before the user closes the account by turning notifications off."

**Key insight:** Notification ranking looks like feed ranking, but the decision is different. A feed ranks items the user came to see. A notification system decides whether to interrupt a user who did not ask, and the main cost of a bad send arrives weeks later as a disabled push permission or an unsubscribe, which removes the channel for every future send. Two consequences follow. First, the model must estimate **uplift**, the change in the user's behavior caused by the send, not the response rate: a daily user opens the app with or without a push, so a high predicted open rate on that user is wasted budget. Second, volume is a decision of its own. The system sets a per-user budget from randomized volume experiments and prices the long-term harm of each send, because short-term metrics always say "send more".

Mental model: three decisions in series for each candidate notification. **Which** candidates are worth anything (rank by expected incremental value). **Whether** to send at all (compare the value against a priced harm and the user's remaining budget). **When and where** to send it (delivery time, channel, and aggregation with other pending notifications). The first decision is a ranking problem. The second is a constrained optimization problem. The third is a scheduling problem.

Why this system exists: every large consumer product runs one, and each has published evidence that the naive version hurts. LinkedIn's email experiment in 2016 found that members who received every generated email had 45% more negative responses (unsubscribes and spam reports) than members who received about half, while the half group lost only 2.6% of page views. Pinterest, LinkedIn, Twitter and Duolingo each built a volume model and report gains from sending less, or from sending the same volume to different people. This case study is asked at Meta, LinkedIn, Pinterest, Snap, Uber, Airbnb and Duolingo for senior and staff ML roles, often phrased as "design the push notification system for app X".

This study is distinct from two neighbors:
- [Content Feed Ranking](design_content_feed_ranking.md) ranks items for a session the user already started. The cost of a weak item there is one scroll. Here the cost of a weak send can be the channel.
- [Real-Time Personalization](design_real_time_personalization.md) shares the streaming feature skeleton. This study adds the send-or-not decision, the per-user budget and the delayed harm label.

Four shared primitives carry most of the risk, and each has a cross-cutting reference: the randomized holdout and long-horizon A/B design ([Experimentation and Online Evaluation](cross_cutting/experimentation_and_online_evaluation.md)), point-in-time fatigue features ([Feature Store and Point-in-Time Correctness](cross_cutting/feature_store_and_point_in_time_correctness.md)), calibration of the heads that the send rule multiplies by a price ([Model Calibration and Thresholding](cross_cutting/model_calibration_and_thresholding.md)), and the weekly retrain with its drift gates ([Drift Monitoring and Retraining](cross_cutting/drift_monitoring_and_retraining.md)).

**Vocabulary used throughout:**

| Term | Meaning in this study |
|---|---|
| Candidate | One notification a producer team wants to send to one user (a like, a job alert, a reminder) |
| Producer | A team or service that emits candidates; the system arbitrates between producers |
| Uplift | P(outcome \| send) minus P(outcome \| no send) for one candidate; the value of the send itself |
| Organic rate | The chance the user does the outcome anyway, with no send |
| Harm | The chance a send leads to a disable, unsubscribe or spam report, which removes the channel |
| Dual price (lambda) | The exchange rate between expected gain and expected harm in the send rule (§4.2) |
| Budget | The per-user cap on sends per week for one channel, set from volume experiments (§4.3) |
| Reachability | The share of users who can still receive a channel (push enabled, not unsubscribed) |
| Global holdout | A small random user group that gets no ML-ranked notifications or a fixed baseline policy, kept for months |

---

## 1. Requirements Clarification

**Functional requirements:**
- Accept candidates from many producers: social activity (likes, comments, mentions), recommendations (a post or job you may like), reminders (streaks, unfinished carts), and transactional messages (security codes, receipts).
- For each candidate decide: send now, send later, fold into a digest, or drop.
- Choose the channel: mobile push, email, in-app inbox badge, or SMS where the product uses it.
- Enforce a per-user, per-channel volume budget and global guardrails (complaint rate, disable rate).
- Aggregate related candidates ("Priya and 4 others liked your post") and drop stale ones (the post was deleted, the user already saw the comment in the app).
- Respect user settings and law: per-category opt-outs, quiet hours in the user's local time, and unsubscribe links in every marketing email.
- Transactional messages bypass the ranker. A login code must never wait for a budget.

**Non-functional requirements:**
- Decision latency: an urgent notification (a direct message, a live event starting) must reach the device within 60 s p95 of the event. An activity notification ("your friend commented") has 5 minutes p95, because it first waits in the aggregation window (§4.5).
- Throughput: 400k candidates/s at peak (sized in §2).
- Exactly-once delivery from the user's point of view: a duplicate push is a visible defect and a disable trigger.
- Availability 99.9% for the decision path. On failure, fall back to a conservative rule (send transactional only, hold the rest) rather than to send-all.
- Auditability: for every send and every drop, log the scores, the price, the budget state and the model version, so a complaint can be traced.

**Clarify these with the interviewer (they change the design):**
- What is the business outcome? Daily active users, sessions, or a task such as a lesson completed? This defines the uplift label.
- Is there an existing randomized holdout? Without one, uplift cannot be estimated and the first project is to create it.
- Who owns volume today? If each producer has its own cap, the arbitration layer is the main project, not the model.
- Push only, or push plus email? Email has a lower cost per send but an unsubscribe is permanent and legally binding.

**Out of scope:** the APNs and FCM gateway internals, email deliverability (SPF, DKIM, sender reputation), and the content of each producer's candidate generator.

---

## 2. Scale Estimation

**Users and candidates (assumptions for this exercise):**
- 500M daily active users, 300M of them reachable by push.
- Producers emit about 40 candidates per reachable user per day: 300M x 40 = **12B candidates/day**, about 140k/s average and **400k/s peak** (evening peaks and live events run at about 3x average).
- Sends: about 3 pushes per reachable user per day after ranking, so 900M pushes/day, about 10k/s average and 50k/s at peak. The ranker drops about 92% of candidates. That ratio is normal and is the point of the system.

**Per-candidate work:**
- Feature fetch: user state (fatigue counters, last open time, budget used, local time zone) plus candidate features (producer, actor affinity, content age). About 2 KB per user in a key-value store.
- Scoring: a gradient-boosted model or a small multi-head MLP on CPU. At about 20 microseconds per candidate on one core, 400k/s needs 8 cores of pure scoring. Feature fetch and serialization cost 10x more than the model, so plan about 200 cores for the decision service.

**User state store:**
- 500M users x 2 KB = 1 TB, sharded and replicated (Redis Cluster, Cassandra or a managed equivalent). Reads: 400k/s. Writes: one per send, open and dismiss, about 100k/s.

**Logs and labels:**
- Decision log: 12B rows/day x 150 B = 1.8 TB/day. Keep 30 days hot for training, sample the drops (keep all sends, 5% of drops) to cut that to about 250 GB/day.
- Short labels: open within 2 h, session within 2 h. Long labels: push disabled or email unsubscribed within 28 days of the send. The long label is the expensive one, because it ties the model to a 4-week-old snapshot.

**Label windows (each one is a design choice with a cost):**

| Label | Window | Matures after | Used by |
|---|---|---|---|
| Opened | 2 h after delivery | 2 h | Response head, diagnostics only |
| Session started | 2 h after delivery | 2 h | Gain head (uplift) |
| Task done (lesson, apply, purchase) | 24 h | 24 h | Gain head for task products |
| Push disabled or email unsubscribed | 28 days | 28 days | Harm head |
| Weekly active | 7 days, per cohort | 1 to 26 weeks | Volume curve (§4.3), holdout readouts |

A short window under-credits sends whose effect comes later. A long window credits sessions the user would have had anyway. Duolingo's choice of two hours for "lesson completed after a reminder" is an explicit tradeoff of this kind (§6).

**Training:**
- Daily retrain of the short-label heads on 7 days of sends (6B rows, down-sampled to 500M). Weekly retrain of the harm head on 8 weeks of matured labels.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    prod(["Producers<br/>social · recs · reminders"])
    tx(["Transactional<br/>codes · receipts"])
    kafka@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>candidate stream", pos: "b", h: 44 }
    agg("Dedup + aggregate<br/>per user, 2-5 min window")
    elig("Eligibility<br/>opt-outs · quiet hours · stale")
    score("Scorer<br/>uplift · harm heads")
    decide("Send rule<br/>gain - lambda x harm<br/>+ weekly budget")
    sched("Scheduler<br/>send time · channel · digest")
    gw(["APNs · FCM · email"])

    prod --> kafka --> agg --> elig --> score --> decide --> sched --> gw
    tx -->|"bypass"| gw

    class prod,tx io
    class agg,elig base
    class score train
    class decide mathOp
    class sched req
    class gw io
```

Online path: producers write candidates to a stream. A keyed window merges duplicates and builds aggregates, eligibility rules drop what the user forbade or what is stale, the scorer estimates the gain and the harm, and the send rule compares them with the user's remaining budget. The scheduler then picks the delivery time and channel. Transactional messages go straight to the gateway.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ev(["Delivered · opened<br/>dismissed · disabled"])
    flink@{ icon: "simple-icons:apacheflink", form: "square", label: "Flink<br/>fatigue counters", pos: "b", h: 44 }
    state@{ icon: "logos:redis", form: "square", label: "User state<br/>budget · decay counts", pos: "b", h: 44 }
    lake("Decision log<br/>+ matured labels")
    hold("Holdout cells<br/>random no-send · volume arms")
    tr("Retrain<br/>daily gain · weekly harm")
    lam("Dual price solve<br/>hit harm budget")
    serve(["Decision service"])

    ev --> flink --> state
    ev --> lake
    hold --> lake
    lake --> tr --> serve
    lake --> lam --> serve
    state -.->|"seconds"| serve

    class ev io
    class flink,state req
    class lake base
    class hold req
    class tr train
    class lam mathOp
    class serve io
```

Async path: every outcome event updates the user's fatigue counters within seconds and lands in the decision log. Randomized holdout cells feed the uplift model, matured harm labels feed the weekly harm retrain, and a daily job re-solves the dual price so total predicted harm stays inside the budget.

```mermaid
sequenceDiagram
    participant P as Producer
    participant A as Aggregator
    participant D as Decision service
    participant S as User state
    participant G as Gateway
    P->>A: candidate (user 42, comment by Priya)
    A->>A: wait 3 min, merge 2 more comments
    A->>D: one aggregated candidate
    D->>S: read budget, fatigue, local time
    S-->>D: 4 of 9 weekly pushes used, 21:40 local
    D->>D: gain 0.031, harm 0.0011, lambda 6.4, send
    D->>S: reserve one budget unit (idempotency key)
    D->>G: push with collapse id
    G-->>D: delivered
```

**Component inventory:**
- Aggregator: a keyed stream job (Flink or Kafka Streams) keyed by user and thread, with a short window.
- Decision service: stateless, horizontally scaled, reads user state, runs the model, applies the send rule.
- User state store: budget used this week, decayed send and ignore counters, last open, template history.
- Holdout manager: assigns users to the global holdout and to randomized volume and no-send cells, by hashing a stable user id.
- Offline: label join, daily and weekly retrains, dual price solver, release gates.

---

## 4. Component Deep Dives

### 4.1 The objective: uplift, not response

The first model every team builds predicts P(open | sent) and sends the top candidates. It looks correct offline and wastes most of the budget. Daily users have the highest open rate and the lowest uplift, because they open the app anyway. Lapsing users have lower open rates and the most to gain. A response model also cannot tell a notification that caused a session from one that arrived just before a session that was going to happen.

The fix needs data that shows the organic rate: a randomized cell in which a share of eligible candidates is not sent. With it, a **T-learner** fits one model on sent candidates and one on held-out candidates and scores the difference. The simulation below gives each user an organic visit rate and a separate lift, logs a production stream with a 10% random holdout, then compares both scoring rules under the same send budget.

```python
from __future__ import annotations

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier


def gbdt() -> HistGradientBoostingClassifier:
    return HistGradientBoostingClassifier(max_iter=200, random_state=0)


def simulate_users(n: int, seed: int = 0) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Each user has an organic visit rate and a separate lift from one push."""
    rng = np.random.default_rng(seed)
    activity = rng.uniform(0.0, 1.0, size=n)            # 0 = dormant, 1 = daily user
    affinity = rng.uniform(0.0, 1.0, size=n)            # interest in this candidate's topic
    x = np.column_stack([activity, affinity])
    p_organic = 0.05 + 0.85 * activity                  # visits today with no push
    lift = 0.25 * affinity * (1.0 - activity)           # a push helps lapsing users most
    return x, p_organic, lift


def log_sends(x: np.ndarray, p_organic: np.ndarray, lift: np.ndarray,
              holdout: float, rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    """Production log: a random `holdout` share of candidates is never sent."""
    sent = rng.uniform(size=len(x)) >= holdout
    p_visit = np.clip(p_organic + sent * lift, 0.0, 1.0)
    visited = rng.uniform(size=len(x)) < p_visit
    return sent, visited


# BROKEN: rank by P(visit | sent). The model learns who visits, and daily
# users visit anyway, so the budget goes to people the push does not move.
def score_response(x: np.ndarray, sent: np.ndarray, visited: np.ndarray,
                   x_new: np.ndarray) -> np.ndarray:
    model = gbdt().fit(x[sent], visited[sent])
    return model.predict_proba(x_new)[:, 1]


# FIX: rank by uplift, P(visit | sent) - P(visit | not sent), with a T-learner
# fit on the randomized holdout. Only the holdout shows the organic rate.
def score_uplift(x: np.ndarray, sent: np.ndarray, visited: np.ndarray,
                 x_new: np.ndarray) -> np.ndarray:
    treated = gbdt().fit(x[sent], visited[sent])
    control = gbdt().fit(x[~sent], visited[~sent])
    return treated.predict_proba(x_new)[:, 1] - control.predict_proba(x_new)[:, 1]


def incremental_visits(scores: np.ndarray, lift: np.ndarray, budget: int) -> float:
    chosen = np.argsort(-scores)[:budget]
    return float(lift[chosen].sum())


if __name__ == "__main__":
    rng = np.random.default_rng(1)
    x, p_org, lift = simulate_users(400_000)
    sent, visited = log_sends(x, p_org, lift, holdout=0.10, rng=rng)
    x_new, _, lift_new = simulate_users(100_000, seed=2)
    budget = 20_000                                      # send to 20% of candidates
    oracle = incremental_visits(lift_new, lift_new, budget)
    for name, fn in [("response", score_response), ("uplift", score_uplift)]:
        got = incremental_visits(fn(x, sent, visited, x_new), lift_new, budget)
        print(f"{name:>8}: {got:7.0f} incremental visits ({got / oracle:.0%} of oracle)")
    print(f"  random: {incremental_visits(rng.uniform(size=len(x_new)), lift_new, budget):7.0f}")
```

Output on this simulation: the response model earns 280 incremental visits (9% of the oracle), the uplift model earns 2,941 (96% of the oracle), and a random choice earns 1,237. The response model is worse than random, because it actively selects the users with the least to gain. Nothing in its offline metrics shows this: its AUC for predicting visits is high, since activity predicts visits well. Only an evaluation on incremental outcomes, which needs the holdout, exposes it. The next clip shows the same effect with customers who may leave and a few offers to give.

<!-- clip riskiest-are-not-the-movable -->

Three practical notes. The holdout must be randomized per candidate or per user-day, never chosen by a rule, or the control model learns the rule. A 10% holdout costs about 10% of the gain on that traffic, so many teams keep it at 1% to 5% and pool many days. And T-learners are noisy when the uplift is small relative to the organic rate; an X-learner, a DR-learner or a single model with a treatment-interaction feature reduces the variance. [Causal Inference and ML](../causal_inference_and_ml/causal_inference_and_ml.md) covers the estimators.

### 4.2 The send rule: price the harm with one dual variable

Uplift tells you the gain of a send. Each send also carries a harm: a small chance that the user disables push or unsubscribes, which costs every future send on that channel. LinkedIn's email volume work (2016) writes this as a linear program: maximize expected sessions, subject to a global session floor (a fraction close to 1 of the maximum achievable sessions, they report trying about 0.99) and a global complaint ceiling. They solve it through its dual, which gives a per-email rule: send when the expected positive outcome beats the weighted expected negative outcome by a threshold.

The useful property of the dual is that one number, lambda, the price of one unit of harm, turns a global constraint into a local decision. Each candidate is scored independently, and a daily batch job re-solves lambda so the predicted total harm fits the budget.

<!-- clip price-line-turns-until-harm-fits -->

```python
from __future__ import annotations

import numpy as np


def send_mask(gain: np.ndarray, harm: np.ndarray, lam: float) -> np.ndarray:
    """Send when expected gain beats the priced harm. One lambda for all users."""
    return gain - lam * harm > 0.0


def solve_lambda(gain: np.ndarray, harm: np.ndarray, harm_budget: float,
                 iters: int = 60) -> float:
    """Bisection on the dual price: the smallest lambda whose sends fit the budget.
    Total harm of the sent set falls as lambda rises, so the search is monotone."""
    lo, hi = 0.0, 1e6
    for _ in range(iters):
        mid = (lo + hi) / 2.0
        if harm[send_mask(gain, harm, mid)].sum() > harm_budget:
            lo = mid
        else:
            hi = mid
    return hi


if __name__ == "__main__":
    rng = np.random.default_rng(3)
    n = 1_000_000
    gain = rng.beta(1.2, 30.0, size=n)                   # uplift in P(session), mean ~4%
    harm = rng.beta(1.0, 400.0, size=n) * (1 + 4 * (gain < 0.01))  # P(disable push)
    budget = 0.3 * harm.sum()                            # allow 30% of send-all harm

    lam = solve_lambda(gain, harm, budget)
    s = send_mask(gain, harm, lam)
    print(f"lambda={lam:.2f} sends={s.mean():.1%} gain={gain[s].sum():,.0f} "
          f"harm={harm[s].sum():,.0f} (budget {budget:,.0f})")

    k = int(s.sum())                                      # same volume, rank by gain only
    top = np.argsort(-gain)[:k]
    print(f"gain-only, same volume: gain={gain[top].sum():,.0f} harm={harm[top].sum():,.0f}")
```

On this data the priced rule sends to 70% of candidates and stays exactly on the harm budget. A gain-only ranking at the same volume earns 3% more gain and 35% more harm. The harm in the simulation is concentrated on low-gain candidates, which is the realistic case: the notifications that annoy people are mostly the ones they did not want.

Two details decide whether the rule works. First, gain and harm must be **calibrated probabilities**, not ranking scores, because the rule subtracts one from the other at a price. A harm head that over-predicts by 2x silently doubles lambda's effect. Use the reliability checks in [Model Calibration and Thresholding](cross_cutting/model_calibration_and_thresholding.md) per channel and per producer. Second, lambda needs a floor and a ceiling and a limit on daily movement (for example 20%), because a bad label day can swing the solve and change the volume for every user at once.

### 4.3 Per-user volume budgets from randomized volume cells

The send rule prices each candidate, but harm is not linear in volume. The fifth push of the day costs more goodwill than the first. A budget caps the sends per user per week, and the right cap differs by user.

Pinterest's system (Zhao et al., KDD 2018; deployed in mid-2017) sets each user's weekly push volume from a model of long-term engagement. Pinterest's 2020 engineering post describes it as two steps: estimate the probability of a weekly action at each volume, then choose the volume with the greatest incremental utility as the user's weekly budget. To get unbiased data for the curve, Pinterest assigned weekly volumes at random to a group of users. The same post reports that the system cut volume to low-engagement users without hurting overall push open rates.

```python
from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class VolumeCurve:
    """Fitted per user from randomized-volume cohorts.
    p_active(v) = base + reach * (1 - exp(-v / scale)) : diminishing return per push
    p_lost(v)   = hazard * v                            : weekly P(disable or unsubscribe)"""
    base: float
    reach: float
    scale: float
    hazard: float

    def p_active(self, v: np.ndarray) -> np.ndarray:
        return self.base + self.reach * (1.0 - np.exp(-v / self.scale))

    def p_lost(self, v: np.ndarray) -> np.ndarray:
        return np.minimum(self.hazard * v, 1.0)


def weekly_budget(c: VolumeCurve, weeks_of_value: float, v_max: int = 35) -> int:
    """Pick the volume with the highest utility. A lost channel forfeits the
    `reach` it would have earned each week for `weeks_of_value` weeks."""
    v = np.arange(v_max + 1, dtype=float)
    lift = c.p_active(v) - c.p_active(np.zeros(1))
    utility = lift - c.p_lost(v) * weeks_of_value * c.reach
    return int(v[np.argmax(utility)])


if __name__ == "__main__":
    users = {
        "daily user": VolumeCurve(base=0.95, reach=0.04, scale=3.0, hazard=0.0020),
        "lapsing user": VolumeCurve(base=0.40, reach=0.35, scale=6.0, hazard=0.0010),
        "dormant user": VolumeCurve(base=0.03, reach=0.06, scale=4.0, hazard=0.0030),
    }
    for name, curve in users.items():
        print(f"{name:>13}: {weekly_budget(curve, weeks_of_value=26):2d} pushes/week")
```

Output: daily user 6, lapsing user 11, dormant user 5 pushes per week. The lapsing user gets the largest budget because the push moves them the most. The daily user gets a small one because they come back anyway. The dormant user gets a small one because each push has a high chance of ending the channel for little gain. A single global cap treats all three the same, and it is wrong for each of them.

In production the curve parameters come from a model, not per-user fits: features of the user (tenure, recent activity, past disable behavior, device) predict `base`, `reach`, `scale` and `hazard`, trained on the randomized volume cells. Twitter's 2022 engineering post describes a hybrid: a hidden Markov model groups users into latent activity states, and each state gets its own push cap tuned by online tests. Per-state caps are easier to explain and to roll back than a per-user regression, at some cost in precision.

### 4.4 Fatigue features and template novelty

The scorer needs features that describe the user's recent notification history, computed at decision time with no future leakage:

- Decayed send count (half-life 24 h) and decayed ignore count (half-life 7 days): how many recent pushes, and how many went unopened.
- Time since the last open of any notification, and time since the last session.
- Per-producer and per-template recency: when this user last saw this kind of message.

Exponential decay keeps each counter to one float and one timestamp per user, so the state store stays small and the update is O(1) per event. Duolingo's reminder system (Yancey and Settles, KDD 2020) adds a **recovering-arm penalty**: a template's score drops right after the user sees it and recovers as the memory fades, with the form `s* = s - gamma * 0.5 ** (d / h)`, where `d` is the time since the user last saw that template and `h` is a half-life. The motivation in the paper is that new templates won A/B tests from novelty and then lost their effect, so the system must keep the selection varied for each user.

```python
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo


@dataclass
class DecayedCounter:
    """Exponentially decayed count, O(1) per event with no window buffer.
    half_life_h = 24 means a push sent yesterday counts as 0.5 today."""
    half_life_h: float
    value: float = 0.0
    last: datetime | None = None

    def _decay_to(self, now: datetime) -> None:
        if self.last is not None:
            dt_h = (now - self.last).total_seconds() / 3600.0
            self.value *= 0.5 ** (dt_h / self.half_life_h)
        self.last = now

    def add(self, now: datetime, amount: float = 1.0) -> None:
        self._decay_to(now)
        self.value += amount

    def read(self, now: datetime) -> float:
        self._decay_to(now)
        return self.value


@dataclass
class UserFatigue:
    sends_24h: DecayedCounter = field(default_factory=lambda: DecayedCounter(24.0))
    ignored_7d: DecayedCounter = field(default_factory=lambda: DecayedCounter(168.0))
    last_template: dict[str, datetime] = field(default_factory=dict)


def recency_penalized(score: float, template: str, now: datetime, u: UserFatigue,
                      gamma: float = 0.02, half_life_days: float = 3.0) -> float:
    """Recovering-arm form: s* = s - gamma * 0.5 ** (d / h), where d is the days
    since this user last saw this template. A template never seen pays nothing."""
    seen = u.last_template.get(template)
    if seen is None:
        return score
    d = (now - seen).total_seconds() / 86_400.0
    return score - gamma * 0.5 ** (d / half_life_days)


# BROKEN: quiet hours checked against the server clock. A 22:00-08:00 window in
# UTC is 03:30-13:30 in Mumbai and 14:00-00:00 in Los Angeles in December.
def in_quiet_hours_broken(now_utc: datetime) -> bool:
    return now_utc.time() >= time(22) or now_utc.time() < time(8)


# FIX: convert to the user's own zone first. zoneinfo also applies DST shifts,
# which a stored fixed UTC offset gets wrong for half the year.
def in_quiet_hours(now_utc: datetime, user_tz: str,
                   start: time = time(22), end: time = time(8)) -> bool:
    local = now_utc.astimezone(ZoneInfo(user_tz)).time()
    return local >= start or local < end


if __name__ == "__main__":
    t0 = datetime(2026, 12, 6, 9, 0, tzinfo=timezone.utc)
    u = UserFatigue()
    for h in (0, 2, 5):
        u.sends_24h.add(t0 + timedelta(hours=h))
    print(f"decayed sends at t0+24h: {u.sends_24h.read(t0 + timedelta(hours=24)):.2f}")

    u.last_template["streak_saver"] = t0
    for days in (0, 3, 9):
        s = recency_penalized(0.05, "streak_saver", t0 + timedelta(days=days), u)
        print(f"streak_saver score {days} days after last use: {s:.4f}")

    now = datetime(2026, 12, 6, 20, 0, tzinfo=timezone.utc)
    for tz in ("Asia/Kolkata", "America/Los_Angeles", "Europe/London"):
        print(f"{tz:>20}: broken={in_quiet_hours_broken(now)} fixed={in_quiet_hours(now, tz)}")
```

Three pushes in the first 5 hours read as 1.61 a day later. The template score goes from 0.030 right after a send to 0.040 after 3 days and 0.0475 after 9 days, so the system rotates to other templates in between. The quiet-hours check at 20:00 UTC shows the bug: the broken check allows a send to a user in Kolkata at 01:30 local time, and the fixed check blocks it. A bug of this kind passes every offline metric, because the model never sees the clock rule. The first signal is a rise in disables in one region.

All of these features must be read **as of the decision time** when the training set is built. A decayed counter read at training time from the live store includes the sends that happened after the decision, which leaks the outcome (a user who opened gets fewer follow-up sends). The as-of join pattern is in [Feature Store and Point-in-Time Correctness](cross_cutting/feature_store_and_point_in_time_correctness.md).

<!-- clip join-looks-only-backward -->

### 4.5 Timing, channel and aggregation

**Send time.** For non-urgent candidates (a recommendation, a weekly digest), the scheduler holds the candidate and delivers at the hour the user is most likely to engage. A simple and strong baseline is a per-user histogram of past session start hours, smoothed toward the cohort's histogram when the user has little history. A learned model scores P(open | hour) for the next 24 hours and picks the best slot that is not in quiet hours. Urgent candidates (a direct message, a live event starting) skip the hold.

**Channel.** A candidate can go to push, email, the in-app inbox, or nowhere. Each channel has its own budget and its own harm head: a push disable and an email unsubscribe are different events with different costs. A common rule is cascade by cost: try the in-app inbox first if the user is active in the app right now, push if the candidate is time-sensitive, and email for digestible content. LinkedIn's KDD 2018 system for activity notifications makes the multi-channel send decision in near-real-time inside a stream processing system, with the same constrained-optimization frame as §4.2.

**Aggregation.** Ten likes on one post should be one notification, not ten. The aggregator holds candidates keyed by (user, object) for a short window (2 to 5 minutes for social activity) and emits one candidate with a count. The window is a latency tradeoff: a longer window merges more and arrives later. The mobile platforms help on the device side: APNs and FCM both support a collapse identifier, so a newer notification with the same id replaces the older one on the device instead of stacking.

**Staleness.** Before delivery, recheck that the candidate is still valid: the comment exists, the user has not already seen it in the app, the item is still in stock. A notification about something the user already saw is pure harm.

**Digests.** Candidates that lose to the price or the budget are not always lost. A daily or weekly digest email collects the best of them into one send, which costs one unit of email budget instead of many. The digest ranker is a small listwise problem: pick the top 5 to 10 items for one message, with diversity across producers so one producer does not fill it.

### 4.6 Long-horizon evaluation and holdouts

Short-term metrics favor more volume. The extra sends produce extra opens this week, and the cost (disables, ignored notifications, lower trust in the channel) builds slowly. An A/B test that runs one week and reads opens or sessions will approve almost any volume increase.

The simulation below holds randomized cohorts at fixed weekly volumes. Each push adds engagement with diminishing returns and carries a small chance that the user disables push for good.

```python
from __future__ import annotations

import numpy as np


def cohort_weekly_active(volume: int, weeks: int, n: int = 200_000,
                         seed: int = 0) -> np.ndarray:
    """One randomized cohort held at a fixed weekly push volume.
    Each week a reachable user is active with base + lift(volume); each push
    carries a small chance that the user disables push for good."""
    rng = np.random.default_rng(seed + volume)
    reachable = np.ones(n, dtype=bool)
    base, reach, scale, hazard = 0.30, 0.30, 5.0, 0.004
    out = np.empty(weeks)
    for w in range(weeks):
        lift = reach * (1.0 - np.exp(-volume / scale))
        p = base + reachable * lift
        out[w] = (rng.uniform(size=n) < p).mean()
        p_disable = 1.0 - (1.0 - hazard) ** volume
        reachable &= rng.uniform(size=n) >= p_disable
    return out


if __name__ == "__main__":
    volumes = [2, 5, 10, 20, 35]
    curves = {v: cohort_weekly_active(v, weeks=26) for v in volumes}
    for week in (1, 4, 12, 26):
        best = max(volumes, key=lambda v: curves[v][week - 1])
        row = "  ".join(f"v={v}:{curves[v][week - 1]:.3f}" for v in volumes)
        print(f"week {week:2d}  best v={best:2d}  {row}")
```

| Read at | Best weekly volume | Weekly active, v=35 | Weekly active, v=5 |
|---|---|---|---|
| Week 1 | 35 | 0.601 | 0.490 |
| Week 4 | 20 | 0.497 | 0.479 |
| Week 12 | 10 | 0.364 | 0.451 |
| Week 26 | 5 | 0.308 | 0.416 |

```mermaid
xychart-beta
    title "Weekly active share by cohort volume (simulation)"
    x-axis ["week 1", "week 4", "week 12", "week 26"]
    y-axis "weekly active share" 0.25 --> 0.65
    line "35 pushes/week" [0.601, 0.497, 0.364, 0.308]
    line "10 pushes/week" [0.560, 0.532, 0.467, 0.395]
    line "5 pushes/week" [0.490, 0.479, 0.451, 0.416]
```

The 35-per-week line starts highest and ends lowest. The 5-per-week line falls more slowly, because it loses users slowly: about 59% of them can still be reached after 26 weeks, against about 3% at 35 per week.

<!-- clip big-volume-wins-week-one-loses-later -->

A week-1 readout picks the highest volume. By week 26 that cohort is the worst of the five, because about 97% of its users can no longer be reached. The parameters are made up, but the shape is the general one, and it is why every published volume system uses long-horizon labels or long tests.

Three mechanisms make this measurable in production:
- **Global holdout.** 1% of users (hashed by user id, stable for 6 to 12 months) get a fixed baseline policy, for example a heuristic cap, and never see the ML system. Comparing the treated population against it gives the cumulative effect of every launch, which a sum of one-week A/B results overstates.
- **Randomized volume cells.** A small share of users is assigned a random weekly volume (§4.3), which gives the volume curve and its long-term shape without confounding by user activity.
- **Long harm labels.** The harm head trains on "disabled or unsubscribed within 28 days of the send", and the launch criteria include reachability, not only sessions.

The full design of holdouts, ramp schedules and long-running tests is in [Experimentation and Online Evaluation](cross_cutting/experimentation_and_online_evaluation.md). LinkedIn and Twitter have both published reinforcement learning formulations that model the effect of today's send on future states directly (§6). They still rely on randomized exploration data for offline policy evaluation.

### 4.7 Delivery correctness: idempotency, pacing and the fallback

A duplicate push looks like a bug to the user and is a common cause of disables. Duplicates come from retries: the decision service times out after the gateway accepted the push, and the caller retries. The fix is an idempotency key per (user, candidate id) stored with a TTL in the user state, written with a compare-and-set before the gateway call, plus the collapse id on the device as a second layer.

**Pacing.** A producer that fires a campaign at 09:00 sends a burst of millions of candidates in seconds. Without pacing the gateway queues spike and APNs or FCM throttle the sender. A token bucket per producer and a global send-rate ceiling spread the burst. Time-zone-aware scheduling already spreads most campaigns across the day.

**Fallback.** When the model or the state store is down, the safe default is to send transactional messages and hold everything else, not to send everything. A send-all fallback during a 30-minute outage at peak sends about 6x the normal volume for that window and produces a burst of disables that later shows up as a drop in reachability.

### 4.8 Offline evaluation: the uplift curve and importance-weighted policy value

Two offline numbers decide whether a new model gets an online test. The **Qini curve** asks whether the model ranks candidates by uplift: walk down the ranking and count incremental outcomes (treated hits minus control hits scaled to the treated count) at each cut. A model that ranks by uplift rises above the straight line from a random ranking; a response model falls below it. It needs a randomized cell, because the treated and control rows at each cut must be comparable.

The **policy value** asks what a new send rule would have earned on traffic that the old rule produced. Self-normalized importance sampling (SNIPS) reweights each logged row by 1 / P(logged action) where the new policy agrees with the logged action. Duolingo evaluated its template policies offline with weighted importance sampling, and LinkedIn's RL work uses a state-marginalized variant. Both need one thing from the serving path: **the probability of the action taken, logged at decision time.** A deterministic threshold rule logs probability 1 for every send and 0 for every drop, and no reweighting can recover the value of a policy that would have sent a dropped candidate.

```python
from __future__ import annotations

import numpy as np


def qini_area(scores: np.ndarray, sent: np.ndarray, outcome: np.ndarray,
              bins: int = 20) -> float:
    """Area between the Qini curve and the random-ranking line, per row.
    Positive means the score ranks by uplift. Needs randomized `sent`."""
    order = np.argsort(-scores)
    s, y = sent[order], outcome[order]
    total_inc = y[s].sum() - y[~s].sum() * s.sum() / (~s).sum()
    area = 0.0
    for c in np.linspace(0, len(order), bins + 1, dtype=int)[1:]:
        nt, nc = s[:c].sum(), (~s[:c]).sum()
        if nc == 0:
            continue
        inc = y[:c][s[:c]].sum() - y[:c][~s[:c]].sum() * nt / nc
        area += (inc - total_inc * c / len(order)) / len(order)
    return area / bins


def snips_value(target_send: np.ndarray, logged_send: np.ndarray,
                p_logged: np.ndarray, reward: np.ndarray) -> float:
    """Self-normalized importance sampling: the value the target policy would
    have earned on logged traffic. p_logged is the logging policy's probability
    of the action it took, recorded at decision time."""
    w = (target_send == logged_send) / p_logged
    return float((w * reward).sum() / w.sum())


if __name__ == "__main__":
    rng = np.random.default_rng(5)
    n = 300_000
    activity = rng.uniform(size=n)
    lift = 0.25 * (1.0 - activity) * rng.uniform(size=n)

    rand_sent = rng.uniform(size=n) < 0.9                 # uniform 10% holdout cell
    rand_reward = rng.uniform(size=n) < 0.05 + 0.85 * activity + rand_sent * lift
    for name, score in [("uplift-like", 1.0 - activity), ("response-like", activity)]:
        print(f"qini {name:>13}: {qini_area(score, rand_sent, rand_reward):+.4f}")

    p_send = np.where(activity > 0.5, 0.9, 0.6)           # logging policy, randomized
    sent = rng.uniform(size=n) < p_send
    reward = rng.uniform(size=n) < 0.05 + 0.85 * activity + sent * lift
    p_logged = np.where(sent, p_send, 1.0 - p_send)
    for name, policy in [("send all", np.ones(n, bool)),
                         ("send if activity < 0.5", activity < 0.5),
                         ("send if activity > 0.5", activity > 0.5)]:
        v = snips_value(policy, sent, p_logged, reward)
        print(f"{name:>24}: value {v:.4f}  sends {policy.mean():.0%}")
```

The uplift-like score has a Qini area of +0.0104 and the response-like score -0.0104: the same data, opposite signs. The SNIPS estimates are 0.538 for send-all, 0.523 for sending only to the less active half, and 0.493 for sending only to the more active half. The true values in this simulation are 0.5375, 0.522 and 0.491, so the estimator recovers them from logs of a different policy. Sending to the less active half keeps about three quarters of the total lift with half the sends. That is the kind of result that justifies an online test, and the online test then measures what the simulation cannot: the harm.

---

## 5. Design Decisions & Tradeoffs

**Decision 1: Response model vs uplift model vs reinforcement learning.**

| Approach | Learns | Pro | Con |
|---|---|---|---|
| Response, P(open \| sent) | Who opens | Simple, no holdout needed | Sends to users who come anyway (§4.1) |
| Uplift, T/X/DR-learner | Change caused by the send | Spends the budget where it moves behavior | Needs a randomized holdout, noisy for small effects |
| Offline RL (DQN, CQL) | Long-term value of a send sequence | Models fatigue and future state directly | Needs exploration data, hard to evaluate and debug |

Start with uplift on a holdout. Move to RL when the team has stable exploration data and an offline evaluation method it trusts.

**Decision 2: Per-candidate threshold vs per-user budget vs both.**
A threshold alone lets a heavy-activity user receive 40 pushes in a day if each one clears the bar. A budget alone sends the top candidates even when all of them are weak. Use both: the dual-price rule decides whether a candidate is worth anything, and the budget caps the count. The budget also makes volume a parameter that a product owner can reason about.

**Decision 3: Single global lambda vs per-segment prices.**
One lambda is simple and gives a clean dual interpretation. Per-channel prices are necessary (email and push harms differ). Per-segment prices (by country or tenure) can improve the solution, but they also let the system send more to a segment just because its harm labels are sparse. Keep per-channel prices and add segments only when the harm head is calibrated per segment.

**Decision 4: Batch daily budgets vs near-real-time decisions.**
Daily batch is enough for digests and recommendation pushes. Activity notifications lose value within minutes, so they need a streaming decision. Most systems run both: a nightly batch sets budgets and lambda, and the streaming path makes the per-candidate decision against them.

**Decision 5: Per-user regression vs latent-state cohorts for volume.**
A per-user volume model uses all features and fits each user. Cohort caps (Twitter's HMM states) are coarser but explainable, easy to test one cohort at a time, and stable across retrains. A practical path is cohorts first, then a per-user adjustment inside each cohort's range.

**Decision 6: Who arbitrates between producers.**

| Model | How it works | Failure mode |
|---|---|---|
| Per-producer caps | Each team owns a quota | Every team spends its full quota, total volume rises with team count |
| Central ranker, shared budget | All candidates compete on one score | Producers with weak labels lose all traffic, teams lobby for weight |
| Central ranker plus minimums | Shared budget, small guaranteed slots for new producers | Minimums grow over time and become caps again |

The central ranker with a shared budget is the design that keeps total volume under control. Give new producers a time-boxed exploration slot instead of a permanent minimum.

**Decision 7: Which outcome is the gain label.**

| Label | Pro | Con |
|---|---|---|
| Open | Fast, dense, unambiguous | Measures curiosity, not value; rewards clickbait copy |
| Session within 2 h | Close to the business metric, still fast | Credits organic sessions unless measured as uplift |
| Product task (lesson, apply, reply) | Matches what the product exists for | Sparser, needs a producer-specific definition |
| Weekly active | The metric leadership tracks | Too slow and too noisy for a per-send label |

Use the session or task label as the uplift target, the open label only for diagnostics, and weekly active only at the cohort and holdout level.

---

## 6. Real-World Implementations

**LinkedIn email volume optimization (engineering blog, June 2016; KDD 2016 paper "Email Volume Optimization at LinkedIn").** A one-week experiment compared members who received every generated email with members who received about half, dropped at random. The random-drop group had 2.6% fewer page views, and the send-all group had 45% more negative responses (unsubscribes and spam reports). The production formulation is a linear program that maximizes downstream sessions while minimizing sends and complaints, with a global session constraint (they report trying values near 0.99 of the maximum), a global complaint constraint, and local constraints for a few important email types. It is solved through its dual, so each email gets a send rule from per-type coefficients. This is the source of §4.2.

**LinkedIn activity notifications (Gao et al., "Near Real-time Optimization of Activity-based Notifications", KDD 2018).** Extends the constrained optimization to push and in-app notifications triggered by network activity. The paper balances engagement against send volume and runs the solution in a stream computing system that makes multi-channel send decisions in near-real-time, so the notification is still fresh when it arrives.

**LinkedIn reinforcement learning for notifications (Yuan et al., arXiv 2022; Prabhakar et al., KDD 2022).** Frames sequential notification decisions as a Markov decision process. The first paper trains an offline Double DQN on data from online exploration in production and evaluates policies offline with state-marginalized importance sampling. The second adds Conservative Q-learning to limit distribution shift and Q-value overestimation, puts multiple objectives in the reward, and reports a fully deployed system. An earlier LinkedIn paper (Yuan et al., WSDM 2019) models badging notifications with a survival model on a Weibull distribution and reports better prediction accuracy than logistic regression.

**Pinterest (Zhao, Narita, Orten and Egan, "Notification Volume Control and Optimization System at Pinterest", KDD 2018).** Sets each user's notification volume to optimize long-term engagement. Deployed in mid-2017; the abstract reports that it reduced notification volume and improved notification click-through rate and site engagement compared with the previous ML approach. A 2020 Pinterest engineering post describes the budgeting as estimating the probability of a weekly action at each volume and picking the volume with the greatest incremental utility, and reports reduced volume to low-engagement users without hurting push open rates. This is the source of §4.3.

**Twitter (engineering blog, 2022, "A hybrid approach to personalize notification volume").** Replaced a single push cap for everyone with caps per latent user state, where a hidden Markov model derives the states. The post reports +0.62% daily active users on iOS and +0.39% on Android, with insignificant reachability loss in both. A separate paper by Twitter authors (O'Brien et al., arXiv 2022, "Should I send this notification?") argues that optimizing immediate response always says "send", and uses model-based RL that models the effect of a notification on user behavior over several days. In an A/B test on a major social network it sent fewer notifications with a higher open rate than a heuristic baseline, at the same engagement.

**Duolingo (Yancey and Settles, "A Sleeping, Recovering Bandit Algorithm for Optimizing Recurring Notifications", KDD 2020).** Chooses one template per daily practice reminder from a pool of hand-written templates. The reward is 1 if the user completes a lesson within two hours of the reminder, which limits credit for organic lessons. "Sleeping" handles templates whose eligibility rules make them unavailable to some users, and "recovering" applies the decaying recency penalty from §4.4. Policies were evaluated offline with weighted importance sampling. The paper reports a 0.5% increase in total daily active users and a 2% increase in new-user retention over a strong baseline.

| Company | What this study borrows | Primary source |
|---|---|---|
| LinkedIn | LP with session floor and complaint ceiling, dual send rule (§4.2) | Engineering blog 2016, KDD 2016 |
| LinkedIn | Near-real-time multi-channel decisions (§4.5) | Gao et al., KDD 2018 |
| LinkedIn | Offline RL with CQL for sequential sends (Decision 1) | Prabhakar et al., KDD 2022 |
| Pinterest | Per-user weekly budget from randomized volume (§4.3) | Zhao et al., KDD 2018; engineering blog 2020 |
| Twitter | Latent-state cohorts with per-cohort caps (Decision 5) | Engineering blog 2022 |
| Duolingo | Recovering-arm template penalty, 2-hour reward window (§4.4) | Yancey and Settles, KDD 2020 |

---

## 7. Technologies & Tools

| Tool | Use case | Advantage | Limitation |
|------|----------|-----------|------------|
| Kafka | Candidate stream and outcome events | Durable, replayable, partitioned by user id | Ordering only within a partition |
| Apache Flink or Kafka Streams | Aggregation windows, decayed fatigue counters | Event-time windows, keyed state | State size grows with window length and user count |
| Redis Cluster or Cassandra | User state: budget, counters, idempotency keys | Sub-millisecond reads, TTL on keys | Hot keys for celebrity accounts on the producer side |
| LightGBM or XGBoost | Gain and harm heads on tabular features | Fast CPU inference, strong on mixed features | Separate models per head, no shared representation |
| PyTorch multi-head MLP | Shared trunk for open, session and harm heads | One model, shared features, easy to add heads | Needs GPU training, harder to calibrate per head |
| causalml or EconML | Uplift estimators (T, X, DR learners) | Tested implementations with evaluation helpers | Offline only, serving needs a re-implementation |
| APNs and FCM | Push delivery to iOS and Android | Collapse identifiers, priority levels | Platform throttling, delivery receipts are partial |
| Airflow | Daily lambda solve, retrains, release gates | Dependency tracking, backfills | Not for the streaming path |

---

## 8. Operational Playbook

### Eval pipeline
- **Uplift heads:** Qini curve and area under the uplift curve on the randomized holdout, by producer and by user segment. AUC on opens is a sanity check only (§4.1).
- **Harm head:** calibration of predicted versus observed 28-day disable rate per decile, per channel.
- **Policy:** offline policy evaluation with importance weighting on the exploration traffic before any online test.
- **Online:** daily active users and sessions at 1, 4 and 8 weeks, reachability (push-enabled share, email-subscribed share), complaint rate, sends per user, and open rate per send. Volume alone is never a success metric.

### Observability
- Distribution of sends per user per day: p50, p99 and max. A rising p99 with a flat mean means a few users are getting flooded.
- Disable and unsubscribe rate per producer and per template, with a 7-day trend.
- Drop reasons: budget exhausted, below price, quiet hours, stale, opted out. A sudden shift in the mix points at an upstream change.
- Lambda value per channel per day, with its change from the previous day.
- End-to-end latency from producer event to gateway accept, p50 and p95, for activity notifications.

### Incident runbooks
1. **Send storm (sends per user p99 jumps):** check for a producer emitting duplicate candidates with new ids, which bypasses the idempotency key. Rate-limit the producer, then fix its id scheme.
2. **Disable spike in one region:** check the quiet-hours and time-zone path first (§4.4), then any producer launch in that region.
3. **Lambda jumps more than 20%:** a harm-label job probably failed or doubled. Freeze lambda at yesterday's value, then inspect the label row counts.
4. **Duplicate pushes reported:** check gateway retry logs and the idempotency key TTL. A TTL shorter than the retry window lets a retry through.
5. **Open rate up, sessions flat:** the model drifted toward users who open anyway. Compare the uplift curve on the holdout with last month's.
6. **Holdout readout moves toward zero with no launch:** some send path is reaching holdout users. Count sends to holdout users by producer and gateway, and block the path at the gateway (Pitfall 9).
7. **Email complaint rate crosses the provider threshold:** mailbox providers filter senders whose spam-report rate rises. Pause marketing email, keep transactional email on a separate sending domain, and lower the email harm budget before resuming.

### Release gates for the gain and harm models
- **Data gate:** label row counts, holdout share and feature null rates against the trailing 14 days, with PSI checks on fatigue features, following [Drift Monitoring and Retraining](cross_cutting/drift_monitoring_and_retraining.md).
- **Offline gate:** uplift-curve area within 2% of the current model, harm calibration within 0.9 to 1.1 per decile per channel.
- **Fairness and wellbeing gate:** sends per user and predicted harm by country, age band and tenure, compared with the current model. Notification volume aimed at young or vulnerable users is a product-safety issue, and the review steps are in [Responsible AI, Fairness and Explainability](cross_cutting/responsible_ai_fairness_and_explainability.md).
- **Online gate:** 1% ramp for 7 days with reachability as a guardrail, then a 4-week A/B test with the global holdout as the long-term reference.

---

## 9. Common Pitfalls & War Stories

**Pitfall 1: Ranking by open rate.** (Illustrative composite; the mechanism is the §4.1 simulation.) A team ships a P(open) model and open rate per send rises 18%. Daily active users do not move. The model moved the budget to daily users, who open notifications because they are already in the app. The holdout analysis, run three months later, shows that the incremental sessions per send fell by about half. Fix: uplift heads trained on the randomized holdout, with uplift-curve area as the offline metric. Lesson: a higher open rate can mean the system found the people it did not need to notify.

**Pitfall 2: The one-week test that approved a volume increase.** (Illustrative composite; the shape is the §4.6 simulation.) A producer raises its weekly push volume from 5 to 10 per user. A one-week test shows +1.8% sessions and it ships. Eight weeks later the push-enabled share in the treated group is 3.5 points lower than in the global holdout, and sessions are 0.9% below it. Fix: launch criteria with reachability as a guardrail and a 4- to 8-week readout for any volume change. Lesson: the benefit of a send is immediate and the cost is delayed, so a short test is biased toward more volume.

**Pitfall 3: Send-all fallback during an outage.** (Illustrative composite.) The state store had a 25-minute outage at 19:00 local time. The decision service fell back to "send everything", and 6x the normal volume went out in that window, including 40 pushes to some heavy users. Disables that evening were 11x the daily baseline, and 0.3% of the affected users turned push off. Fix: the fallback sends transactional messages only and holds the rest for re-evaluation. Lesson: the failure mode of a volume control system must be "send less".

**Pitfall 4: Fatigue counters read from the live store at training time.** (Illustrative composite.) The training job joined each decision to the user's current fatigue counters rather than the counters as of the decision. Users who opened a push received fewer follow-ups, so their counters at training time were lower, and the model learned "low counter means high open". Offline AUC rose by 0.04. Online, the model sent more to already-fatigued users and disables rose 12%. Fix: an as-of join on decision timestamps. Lesson: any feature the system itself changes after the decision is a leakage risk.

**Pitfall 5: The time-zone bug.** (Illustrative composite; the mechanism is the §4.4 code.) Quiet hours were checked against UTC. Users in India received recommendation pushes between 22:00 and 03:30 local time for 9 days before a support ticket surfaced it, because 22:00 UTC, the start of the check, is 03:30 in India. The region's disable rate was 2.7x its baseline in that period. Fix: per-user IANA time zone from the device, `zoneinfo` conversion at decision time, and a regional disable-rate alert. Lesson: a rule bug in the eligibility layer shows up only in a per-region harm metric.

**Pitfall 6: Producer arbitration by quota.** (Illustrative composite.) Each of 14 producer teams owned a weekly quota. Every team spent its full quota, and total volume rose 30% in a year as teams were added. Reachability fell 4 points over the same year. Fix: a central ranker with one shared budget per user and a time-boxed exploration slot for new producers. Lesson: per-team quotas make total volume a function of the org chart.

**Pitfall 7: An uncalibrated harm head that moved lambda.** (Illustrative composite.) A retrain changed the harm head's base rate by 2x on Android after a label pipeline change, while AUC was unchanged. The dual solve then raised lambda to bring the doubled predictions back under the budget, and Android push volume fell 22% in one day with a matching drop in sessions. Fix: calibration gates per channel and platform, and a 20% daily limit on lambda movement. Lesson: when a score is multiplied by a price, its scale is part of the product.

**Pitfall 8: Stale notifications.** (Illustrative composite.) A "your friend commented" push was held for the best send time and delivered 6 hours later, after the user had already replied in the app. Stale pushes were 7% of activity sends and had a 3x higher dismiss rate. Fix: a validity recheck right before delivery and no send-time hold for activity notifications. Lesson: a notification about something the user already saw is all cost.

**Pitfall 9: A holdout that was not held out.** (Illustrative composite.) A new producer sent reminder emails through its own service, which did not read the holdout assignment. The global holdout received 2 emails per week from it, so the holdout readout of the ML system's long-term effect was biased toward zero for 5 months. Fix: the holdout check lives in the gateway layer, which every send passes through, not in the decision service. Lesson: a holdout is only as good as the narrowest path that can reach the user.

**Pitfall 10: Re-engagement sends to accounts that asked to be forgotten.** (Illustrative composite.) A win-back campaign selected "users inactive for 90 days" from a warehouse table that still held accounts with pending deletion requests. About 0.1% of the sends went to those accounts and produced formal complaints. Fix: eligibility reads the live account and consent state at send time, never a warehouse snapshot. Lesson: legal state is an eligibility rule, and it must be read fresh.

---

## 10. Capacity Planning

```
Target: 400k candidates/s peak, event-to-device p95 of 60 s for urgent notifications
(no window) and 5 min for activity notifications (3 min of it in the window)

Decision service (CPU):
  Model inference: ~20 us/candidate/core for a 300-tree GBDT on ~150 features
    400k/s x 20 us = 8 cores of pure scoring
  Feature fetch, deserialization, logging: ~10x the model cost
    -> ~90 cores, x2 for headroom and zone failure -> ~200 cores
  Measure your own model: trees x depth x batch size set the real number

User state store:
  500M users x 2 KB = 1 TB, 3 replicas = 3 TB
  Reads: 400k/s (one per candidate, batched per user where possible)
  Writes: sends 50k/s peak + opens/dismisses ~50k/s = ~100k/s
  Idempotency keys: 900M sends/day x 24 h TTL = 9e8 keys x 40 B = ~36 GB

Aggregation window (Little's law, L = lambda x W):
  Activity candidates: ~60% of 400k/s = 240k/s
  Window W = 180 s -> L = 240k x 180 = 4.3e7 open windows
  ~200 B each -> ~9 GB of keyed state before replication
  Doubling the window doubles the state and adds 3 min of latency

Decision log:
  12B candidates/day x 150 B = 1.8 TB/day raw
  Keep all sends (900M) + 5% of drops (555M) -> ~220 GB/day
  30 days hot -> ~6.5 TB

Training:
  Gain heads: 7 days of sends down-sampled to 500M rows, daily
  Harm head: 8 weeks of sends with matured 28-day labels, weekly
  Holdout cells: 5% no-send on eligible candidates -> 600M rows/day of control data
```

**Holdout size and the smallest effect it can see:**

```
Weekly active share p ~ 0.6 per user, standard deviation sqrt(p(1-p)) ~ 0.49
Monthly users ~ 800M

1% global holdout = 8M users:
  SE of difference = 0.49 x sqrt(1/8e6 + 1/792e6) = 1.7e-4
  80% power, two-sided alpha 0.05: MDE = 2.8 x SE = 4.9e-4 absolute = 0.08% relative
0.1% holdout = 800k users:
  SE = 0.49 x sqrt(1/8e5) = 5.5e-4, MDE = 1.5e-3 absolute = 0.26% relative

Published lifts in this field are 0.4% to 0.6% of DAU (§6). A 0.1% holdout can
barely see one of those. A 1% holdout sees one launch-sized change clearly, and
costs 1% of users a weaker product for the life of the holdout.
```

**Peak shape.** Candidate volume follows the evening peak in each time zone, and live events (a sports final, an election) can push one producer to 5x its normal rate for an hour. The aggregator absorbs much of it: during a live event, most candidates are activity on the same few objects, so the merge ratio rises from about 3:1 to more than 10:1.

**Send pacing.** The gateway layer is sized to sends, not candidates: 50k/s peak with a token bucket per producer. A campaign of 100M pushes at 50k/s takes about 33 minutes, which is acceptable once it is spread across time zones and unacceptable if the campaign needs to land at one moment.

---

## 11. Interview Discussion Points

**Q: Why not rank notifications by predicted open rate?**
**Short:** Open rate is highest for users who would open the app anyway, so it spends the budget where the send changes nothing; rank by uplift from a randomized holdout instead.
Because the users with the highest open rate are the ones least moved by a send. A daily user opens the app with or without the push, so P(open) is high and the incremental effect is near zero. Ranking by response moves the budget to those users; in the §4.1 simulation it does worse than random. Rank by uplift, P(outcome | send) minus P(outcome | no send), estimated from a randomized holdout with a T-learner or a lower-variance estimator, and evaluate with an uplift curve rather than AUC.

**Q: How do you estimate uplift if you have never held out any notifications?**
**Short:** You cannot do it reliably from logged sends alone, so the first step is a small randomized no-send cell on eligible candidates, then train uplift models on it.
Logged data from a deterministic policy has no control group: every candidate that scored high was sent. Observational corrections (propensity weighting) need some randomness in the policy, which a threshold rule does not have. So the first engineering step is to add a randomized no-send cell, 1% to 5% of eligible candidates, hashed by user and day. After a few weeks there is enough control data to fit the control model. Some teams also add epsilon-greedy exploration on the send threshold to support offline policy evaluation later.

**Q: What is the harm side of a notification and how do you price it?**
**Short:** Harm is the chance a send causes a push disable, unsubscribe or spam report; a dual price lambda converts it to gain units and is re-solved daily to keep total harm in budget.
The harm is the probability that a send leads to the user removing the channel: disabling push, unsubscribing, or reporting spam. Losing the channel costs every future send, so harm is priced higher than its raw probability suggests. The send rule is `gain - lambda * harm > 0`, and lambda is the dual variable of a global harm constraint, solved daily by bisection so predicted total harm fits the budget. LinkedIn's 2016 email system uses this LP and dual approach with a session floor and a complaint ceiling.

**Q: Why do you need a per-user budget if you already have a send threshold?**
**Short:** A threshold scores each candidate alone, so a heavy user can get dozens of sends; the budget caps count per user, and it differs by user because the volume response curve differs.
A threshold judges each candidate independently, so a user with many candidates can receive many sends in a day even if each is individually worth it. Harm grows faster than linearly with volume. The budget caps the count and is set per user from randomized volume cells: estimate the engagement curve at each volume and pick the volume with the largest incremental utility, as Pinterest describes. Lapsing users get the largest budgets, daily and dormant users smaller ones.

**Q: Why does a one-week A/B test overestimate the value of sending more?**
**Short:** The gain from extra sends is immediate while disables, ignored pushes and channel loss build over weeks, so a short test sees the benefit and misses most of the cost.
The extra opens appear in the first week. The cost appears later: disables accumulate, unopened pushes train the user to ignore the channel, and a disabled user is lost for all future sends. In the §4.6 simulation, the best volume at week 1 is 35 per week and the best at week 26 is 5. So volume changes need long readouts (4 to 8 weeks), reachability as a guardrail metric, and a global holdout to measure the cumulative effect of all launches.

**Q: What is a global holdout and why keep it for months?**
**Short:** A small stable random user group on a baseline policy; it measures the cumulative long-term effect of all launches, which summed short A/B results overstate.
A global holdout is 1% or so of users, hashed by a stable id, who stay on a fixed baseline policy for 6 to 12 months. Each A/B test measures one change over a few weeks, and the sum of those effects overstates the real cumulative effect because of novelty and interaction between launches. Comparing the treated population with the holdout on daily active users and reachability shows the true long-run effect. The cost is that the holdout users get a worse product, so keep it small and rotate it yearly.

**Q: How do you handle notification fatigue in the features?**
**Short:** Keep decayed per-user counters of sends and ignores, time since last open, and per-template recency, all read as of decision time, plus a recovering penalty on recently seen templates.
Use exponentially decayed counters (sends with a 24 h half-life, ignored sends with a 7-day half-life) so state is one float and one timestamp per counter, plus time since the last open and the last session. For template selection, Duolingo's recovering-arm penalty `s - gamma * 0.5 ** (d / h)` lowers a template's score right after a user sees it and lets it recover, which keeps novelty. Build training rows with an as-of join, because counters read after the decision leak the outcome.

**Q: How do you choose between push, email and in-app for a candidate?**
**Short:** Each channel has its own gain and harm heads and budget; pick the channel with the best priced value, with in-app first for active users and push only for time-sensitive content.
Each channel has a different cost: push interrupts and its disable is hard to reverse, email is cheaper per send but an unsubscribe is permanent and legally binding, and the in-app inbox costs almost nothing but only reaches active users. Give each channel its own gain head, harm head, price and budget, and choose the channel with the highest `gain - lambda_c * harm_c`. LinkedIn's KDD 2018 system makes this multi-channel decision in near-real-time in a stream processor.

**Q: How do you aggregate "10 people liked your post" without delaying everything?**
**Short:** Hold activity candidates in a short keyed window per user and object, emit one counted notification, and use a platform collapse id so later updates replace the earlier one.
A keyed stream window, keyed by (user, object), holds candidates for 2 to 5 minutes and emits one aggregated candidate with a count. The window is a direct latency-versus-merge tradeoff, and its state is sized with Little's law (§10). On the device, APNs and FCM collapse identifiers let a newer notification replace an older one with the same id. Urgent types such as direct messages skip the window.

**Q: What should the system do when the model or state store is down?**
**Short:** Send transactional messages and hold the rest; a send-all fallback floods users at peak and causes a disable burst that lowers reachability for months.
The safe default for a volume control system is to send less. Transactional messages (login codes, receipts) go through because they bypass ranking anyway. Everything else is held and re-evaluated when the system recovers, and candidates that become stale are dropped. A send-all fallback during a 30-minute peak outage sends several times the normal volume, some users receive dozens of pushes, and the resulting disables reduce reachability long after the outage ends.

**Q: How is the system kept from favoring one producer team?**
**Short:** A central ranker scores all candidates on one calibrated scale against one shared per-user budget, with a time-boxed exploration slot for new producers instead of permanent quotas.
Per-producer quotas make total volume grow with the number of teams, because each team spends its full quota. A central ranker scores every candidate with calibrated gain and harm, so a like notification and a job alert compete on the same scale, under one per-user budget. New producers have little label data and would lose every comparison, so give them a small exploration slot for a fixed time and then let them compete. Calibration per producer is a release gate, since a mis-scaled producer would take or lose traffic for no real reason.

**Q: When would you move from uplift models to reinforcement learning?**
**Short:** When send decisions clearly affect future states and you have randomized exploration data and a trusted offline evaluator; LinkedIn and Twitter both deploy RL for notifications.
Uplift models score each send in isolation, with fatigue only as a feature. RL models the sequence: today's send changes tomorrow's state and value. LinkedIn trains an offline Double DQN with Conservative Q-learning on production exploration data and evaluates policies with importance sampling, and Twitter authors use model-based RL over a multi-day horizon. The prerequisites are exploration traffic, an offline evaluation method that agrees with online tests, and a team that can debug a policy rather than a classifier. Without those, uplift plus budgets is more reliable.

**Q: How do you measure the long-term effect of volume without waiting months for every decision?**
**Short:** Run randomized volume cells continuously, train a harm head on 28-day disable labels, and use the cells to learn the volume curve so each new decision reuses the long-term evidence.
Keep a small set of users in randomized weekly volume cells all the time, so the long-term volume curve is always being measured without confounding. Train the harm head on matured 28-day labels so each send carries a long-term cost estimate at decision time. Then a new model needs a 4-week test, not a 6-month one, because the long-run cost is already priced into its decisions, and the global holdout checks that the pricing is right.

**Q: Why must the serving path log the probability of each send decision?**
**Short:** Offline policy evaluation reweights logged rows by one over the logged action probability; a deterministic rule logs 0 or 1 and leaves no data on what other policies would earn.
Importance-sampling estimators such as SNIPS reweight each logged row by 1 / P(action taken) wherever the new policy agrees with the log (§4.8). A deterministic threshold never sends a candidate below the bar, so there is no logged outcome for a policy that would send it, and no weighting can create one. Add randomization to the policy (a holdout cell, epsilon exploration near the threshold) and write the action probability into the decision log at serving time, not later from a model replay. Duolingo and LinkedIn both evaluate notification policies this way before online tests.

**Q: How large should the global holdout be?**
**Short:** Large enough that its minimum detectable effect is below a typical launch effect; at 800M users, 1% detects about 0.08% relative change in weekly active share, 0.1% only about 0.26%.
Size it from the minimum detectable effect. With weekly active share near 0.6, a 1% holdout of 800M users gives a standard error of about 1.7e-4 on the difference and a minimum detectable effect of about 0.08% relative at 80% power. A 0.1% holdout only reaches about 0.26%, which is close to the size of the published notification wins of 0.4% to 0.6% of DAU. Larger holdouts cost more users a weaker product, so pick the smallest size whose MDE is clearly below the effects you need to see.

**Q: Which outcome should the gain model predict?**
**Short:** The session or product task within a short window, measured as uplift; opens reward clickbait copy and weekly activity is too slow and noisy for a per-send label.
Open is fast and dense but measures curiosity, so optimizing it rewards clickbait copy. Weekly active is the metric leadership tracks but is too slow and noisy for each send. A session or a product task (a lesson, an application, a reply) within a short window sits between them; Duolingo counts a lesson within two hours of the reminder. Use it as the uplift target, keep opens for diagnostics, and use weekly active at the cohort and holdout level.

**Q: How would you size the decision service and state for 400k candidates/s?**
**Short:** About 8 cores of GBDT scoring, about 200 cores with feature fetch and headroom, a 1 TB user state store, and about 9 GB of aggregation state for a 3-minute window.
Model inference at about 20 microseconds per candidate needs 8 cores; feature fetch and serialization cost about 10x more, so about 200 cores with zone headroom. User state is 500M users at 2 KB, 1 TB before replication, with 400k reads/s and 100k writes/s. The aggregation window holds 240k activity candidates/s for 180 s, about 4.3e7 windows or 9 GB (§10). The scoring is cheap; the state reads and the window state set the bill.

**Q: A launch raised open rate by 15% but daily active users are flat. What happened?**
**Short:** The model probably shifted sends to users who open anyway, raising response but not incremental visits; check the uplift curve on the holdout and the sends-by-activity mix.
Open rate measures response, not effect. The likely cause is that the new model moved sends toward highly active users, whose open rate is high and whose uplift is near zero. Check the share of sends by user activity decile, then the uplift curve on the randomized holdout, compared with the old model. If incremental sessions per send fell, roll back or retrain on uplift labels. Add incremental sessions per send to the launch criteria so the next launch is judged on effect.

**Q: What privacy and wellbeing rules apply to notifications?**
**Short:** Honor category opt-outs and quiet hours in local time, never use notifications for manipulative urgency, cap volume for minors, and keep unsubscribe and settings one tap away.
Respect explicit settings first: category opt-outs, quiet hours in the user's local time, and email unsubscribe rules, which are legal requirements in many countries. Avoid sends that create false urgency or exploit compulsive behavior, and apply tighter caps for minors and other vulnerable groups. Track sends and harm by age band and country as a release gate. A notification system that maximizes sessions with no such limits will find manipulative patterns on its own, because they work in the short term.
