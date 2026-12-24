# Design a Multi-Touch Attribution System
## Intuition

> "Attribution is like dividing credit for a team goal — the question is whether you use a rule (the scorer gets 100%) or a model (everyone who touched the ball gets partial credit proportional to their causal contribution)."

**Key insight:** All rule-based attribution models (first-touch, last-touch, linear, time-decay) are wrong by construction — they assign credit deterministically without estimating what would have happened without each channel. The only valid attribution framework is counterfactual: "how much did this channel *cause* conversions that would not have happened otherwise?" Getting this right is worth tens of millions in annual media budget reallocation.

Mental model: A customer sees a display ad (day 1), searches organically (day 5), clicks a retargeting ad (day 7), and converts on day 9. Last-touch gives 100% credit to retargeting. But was the retargeting ad *causal* — would the customer have converted without it? Maybe the organic search was the decisive moment, and retargeting merely coincided with an inevitable conversion. Data-driven attribution tries to answer this counterfactual question using the distribution of conversion paths across all customers.

Why this system exists: Marketing teams allocate budgets across channels (paid search, paid social, display, email, organic, affiliate) based on attributed revenue. A 10% shift in attribution credit can justify $50M reallocation of annual media spend at a large e-commerce company.

**The uncomfortable core: path data cannot see the counterfactual.** Retargeting is shown to people who already looked at a product, so they convert more whether or not they see the ad. Every path-level model — Markov, Shapley, an LSTM — learns from who converted, and selection bias looks exactly like causal effect in that data. §4.5 shows a subtler failure on top of that: a Shapley implementation whose characteristic function only counts converting paths is mathematically identical to linear attribution, however many permutations it samples. §4.6 then does the only thing that fixes selection: it measures incrementality with a randomized holdout and calibrates the model's credit to it.

**Mental model for the whole system: three instruments, one truth.** Path-level attribution is high-resolution but biased (campaign- and creative-level, daily). Media mix modelling is low-resolution but sees offline channels and saturation (channel-level, weekly). Randomized holdouts are unbiased but expensive and slow (one channel per quarter). A principal design uses all three and lets the experiment set the scale for the other two (§5 Decision 6).

**What this study is not.** Running the experiments themselves — assignment, exposure logging, sequential testing — is [Design an Experimentation Platform](design_experimentation_platform.md). Predicting whether an impression will be clicked, which consumes attribution-derived conversion values as labels, is [Design an Ads Click Prediction System](design_ads_click_prediction.md). Valuing the customer the conversion produced is [Design a Customer LTV Prediction System](design_customer_ltv_prediction.md).

**Vocabulary used throughout:**

| Term | Meaning |
|---|---|
| Touchpoint | One marketing interaction on a user's path (impression, click, email open) |
| Characteristic function `v(S)` | In Shapley attribution, the value produced by a coalition `S` of channels |
| Removal effect | Markov: share of conversion probability lost when a channel's node is deleted |
| Incrementality | Conversions that would not have happened without the channel; measured by a holdout |
| Calibration factor | Holdout-measured incremental conversions divided by model-attributed conversions, per channel |
| MMM | Media mix model: regression of aggregate outcomes on spend with adstock and saturation |
| View-through | Credit for an ad impression that was not clicked |
| Lookback window | How far before the conversion touchpoints are still counted |

---

## 1. Requirements Clarification

**Functional requirements:**
- Assign fractional attribution credit to each marketing touchpoint on a conversion path.
- Support multiple conversion goals: purchase, lead submission, app install, subscription upgrade.
- Report attributed conversions and attributed revenue by channel, campaign, creative, and date range.
- Provide both rule-based baselines (for stakeholder comparison) and data-driven (Markov, Shapley) attribution.
- Export attribution data to BI tools and feed into bidding platforms for automated bid optimization.

**Non-functional requirements:**
- Attribution refresh cadence: daily batch (previous day's conversions attributed by 8 AM).
- Lookback window: 30-day default (configurable to 7 / 14 / 30 / 90 days per channel).
- Path data retention: 13 months (sufficient for seasonal comparison).
- Latency on ad-hoc queries: < 5 seconds for single-campaign attribution report.
- Accuracy: calibrated credit within 15% of the holdout measurement for any channel (§8).

**Out of scope:**
- Media mix modeling (MMM) — separate system operating at aggregate spend/revenue level, not user-path level.
- Offline touchpoints (TV, radio, out-of-home) — cannot be tied to individual customer paths.
- Real-time attribution (fraud detection requires real-time signal but attribution is a post-hoc analysis).

**Clarifying questions that change the design:**

| Question | If the answer is... | Design consequence |
|---|---|---|
| What decision will the credit drive, and how often? | Daily bid changes inside paid search | Path-level MTA at campaign granularity, calibrated (§4.6) |
| | Quarterly TV vs digital split | MMM, not MTA (§5 Decision 6) |
| Can we randomize exposure for any channel? | User-level holdouts on Meta and Google | Calibration factors per channel each quarter |
| What share of users are logged in? | 40% | Unstitched cross-device paths are a first-class reported bucket (Decision 4) |
| Which consent regimes apply (ATT, GDPR, ePrivacy)? | EU and iOS traffic is large | Consent state in every event; modelled vs observed conversions reported separately (§8) |
| Does finance reconcile attributed revenue to booked revenue? | Yes, monthly | Attributed totals must sum to booked revenue within 1% (runbook 2 dedup) |

---

## 2. Scale Estimation

**Traffic volume:**
- 5M daily active users (DAU); 2% daily conversion rate = 100k conversions/day.
- Average path length: 4.3 touchpoints per converter; 12% of paths have > 10 touchpoints.
- Non-converting paths with touchpoints: 10× converters = 1M users per day (a subset of the 5M DAU, not additional to it).
- Daily event volume: all 5M DAU emit trackable events at ~4.3 events each ≈ 21.5M touch events/day; only the 1.1M users with marketing touchpoints (100k converters + 1M non-converters) become attribution paths.

**Storage:**
- Touch event: user_id, timestamp, channel, campaign, creative, session_id, device, cost = ~200 bytes.
- 21.5M events/day × 200 bytes = 4.3 GB/day → 1.57 TB/year.
- 13-month retention: ~1.7 TB (compressed Parquet in S3 ~510 GB).

**Computation:**
- Markov chain transition matrix: O(C²) where C = distinct channel states. With 50 channels: 2,500 transitions; instantaneous.
- Shapley values: exponential in number of channels (2^50 is infeasible). Use truncated Monte Carlo approximation: 1,000 permutations × 50 channels × 1.1M paths ≈ 55B characteristic-function operations/day; ~45 minutes on 4 cores (see §10).
- Daily batch: process 1.1M paths (100k converters + 1M non-converters for path completion probability) in 25 minutes on Spark (10 executors).

**Infrastructure cost** (us-east-1 on-demand, 730 hr/month):
- Spark cluster (10 × m5.xlarge at $0.192/hr + $0.048/hr EMR uplift, 2 hr/day): $4.80/day ≈ $145/month.
- S3 storage (510 GB at $0.023/GB-month): $12/month.
- Attribution API (2 × t3.medium at $0.0416/hr for BI tool queries): $61/month.
- Total: ~$218/month.

---

## 3. High-Level Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    EVT([Event Collection\nImpressions · Clicks · Site · Conversions]) --> IDR["Identity Resolution\ndeterministic + probabilistic device graph"]
    IDR --> PATH["Path Construction\nSpark daily · lookback · dedup · label"]
    PATH --> RULE["Rule-Based\nfirst / last / linear / time-decay"]
    PATH --> MARK["Markov Chain\ntransition matrix + removal effects"]
    PATH --> SHAP["Shapley Value\nMonte Carlo approx"]
    RULE --> STORE["Attribution Store\nParquet / BigQuery"]
    MARK --> STORE
    SHAP --> STORE
    STORE --> BI([BI / Tableau])
    STORE --> BID([Bid Optimization])
    STORE --> INC([Incrementality Testing])

    class EVT,BI,BID,INC io
    class IDR,PATH base
    class RULE frozen
    class MARK,SHAP mathOp
    class STORE req
```

Stitched customer journeys fan out to three attribution models in parallel — rule-based baselines plus data-driven Markov and Shapley — whose outputs land in a shared store feeding BI dashboards, automated bid optimization, and geo-holdout incrementality validation.

**Component inventory:**
- Event collection: pixel-based impression tracking + UTM parameter parsing for clicks.
- Identity resolution: deterministic (logged-in user ID) → probabilistic device graph stitching.
- Path construction: Spark job producing one row per customer × conversion event with ordered touchpoint array.
- Markov chain model: computes channel transition probabilities + removal effects.
- Shapley value approximation: Monte Carlo permutation sampling.
- Attribution store: daily Parquet partitions in S3; BigQuery external table for ad-hoc queries.
- Incrementality testing: geo-holdout experiments to validate attribution accuracy. See [experimentation_and_online_evaluation.md](cross_cutting/experimentation_and_online_evaluation.md).

---

## 4. Component Deep Dives

### 4.1 Path Construction

```python
from dataclasses import dataclass, field
from datetime import datetime, timedelta
import pandas as pd
from typing import Optional

@dataclass
class TouchPoint:
    channel: str
    campaign: str
    timestamp: datetime
    cost: float
    position_in_path: int

@dataclass
class ConversionPath:
    user_id: str
    touchpoints: list[TouchPoint]
    converted: bool
    conversion_value: float
    conversion_timestamp: Optional[datetime]


def build_conversion_paths(
    events: pd.DataFrame,
    conversions: pd.DataFrame,
    lookback_days: int = 30,
) -> list[ConversionPath]:
    """
    For each conversion, collect all touchpoints within lookback window.
    For non-converters, use the 30-day path up to the last touch.

    Critical: impressions within the same channel within 1 hour are deduplicated
    (same ad shown twice in quick succession should not double-count).
    """
    paths = []
    conversion_times = dict(zip(conversions["user_id"], conversions["converted_at"]))

    for user_id, user_events in events.groupby("user_id"):
        user_events = user_events.sort_values("timestamp")
        converted = user_id in conversion_times
        cutoff = conversion_times.get(user_id, user_events["timestamp"].max())

        window_start = cutoff - timedelta(days=lookback_days)
        path_events = user_events[
            (user_events["timestamp"] >= window_start)
            & (user_events["timestamp"] <= cutoff)
        ]

        # Deduplicate: drop a touch that follows the last touch of the same channel
        # by less than 1 hour, so a run of repeats counts once
        gap = path_events.groupby("channel")["timestamp"].diff()
        path_events = path_events[~(gap < timedelta(hours=1))]

        touches = [
            TouchPoint(
                channel=row["channel"],
                campaign=row["campaign"],
                timestamp=row["timestamp"],
                cost=row.get("cost", 0.0),
                position_in_path=i,
            )
            for i, (_, row) in enumerate(path_events.iterrows())
        ]

        paths.append(ConversionPath(
            user_id=user_id,
            touchpoints=touches,
            converted=converted,
            conversion_value=conversions.loc[conversions["user_id"] == user_id, "revenue"].sum() if converted else 0.0,
            conversion_timestamp=conversion_times.get(user_id),
        ))

    return paths
```

**Path-construction rules that silently move credit.** Each rule below is a one-line choice in `build_conversion_paths`, and each changes channel credit more than switching from Markov to Shapley does:

| Rule | Choice in this design | What goes wrong with the other choice |
|---|---|---|
| Multiple conversions per user | One path per conversion; touches after conversion N start path N+1 | `dict(zip(user_id, converted_at))` keeps only the last conversion, so earlier purchases lose their paths and every touch is credited to the final one |
| Post-conversion events | Excluded (receipts, order-status emails) | Pitfall 3: the company's own confirmation emails get credit |
| Same-channel repeats | Dedup within 1 hour | Frequency-capped display looks like 10 touches and dominates Markov transitions |
| Non-converter cutoff | Last touch, censored at the lookback window | Using "today" as the cutoff for everyone lengthens non-converting paths and inflates removal effects for upper-funnel channels |
| Organic and direct visits | Kept as states, never credited as paid | Dropping them makes paid channels absorb credit for users who came back on their own |

The first row is a real bug in the simplified code above: `conversion_times` holds one timestamp per user. Production path construction keys on `conversion_id`, not `user_id`.

### 4.2 Markov Chain Attribution

The Markov model computes a transition probability matrix over channel states, then estimates each channel's contribution using the *removal effect*: what fraction of conversions would be lost if this channel were removed from all paths?

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START([Start]) --> DISP["Display"]
    START --> SRCH["Paid Search"]
    DISP --> SRCH
    DISP --> RETG["Retargeting"]
    SRCH --> RETG
    SRCH ==> CONV([Conversion])
    RETG ==> CONV
    RETG -.-> NULL([Null · no conversion])
    DISP -.-> NULL

    class START,CONV io
    class DISP,SRCH,RETG req
    class NULL frozen
```

The Markov model treats channels as states on the walk from Start to Conversion or Null; a channel's removal effect is the drop in reachable Conversion probability when its node is deleted and its inflow is redirected to Null. Thick arrows end in a conversion, and dotted arrows end in Null.

<!-- clip remove-a-channel-and-count-the-loss -->

```python
import numpy as np
from collections import defaultdict
from typing import NamedTuple

class MarkovAttribution(NamedTuple):
    channel: str
    removal_effect: float      # fractional loss in conversions if channel removed
    attributed_conversions: float
    attributed_revenue: float


def compute_markov_attribution(
    paths: list[ConversionPath],
) -> list[MarkovAttribution]:
    """
    Step 1: Build transition matrix from channel states.
    States: "start", channel names, "conversion", "null" (no conversion).

    Step 2: For each channel c, compute P(conversion | path excludes c)
    using the modified transition matrix where c is removed.

    Step 3: removal_effect(c) = 1 - P(conversion without c) / P(conversion with c).
    """
    # Count transitions
    transition_counts: dict[tuple[str, str], int] = defaultdict(int)

    for path in paths:
        states = ["start"] + [t.channel for t in path.touchpoints]
        terminal = "conversion" if path.converted else "null"
        states.append(terminal)

        for from_state, to_state in zip(states[:-1], states[1:]):
            transition_counts[(from_state, to_state)] += 1

    # Normalize to probabilities
    channels = set(t.channel for p in paths for t in p.touchpoints)
    all_states = {"start", "conversion", "null"} | channels

    transition_probs: dict[tuple[str, str], float] = {}
    for from_state in all_states - {"conversion", "null"}:
        total = sum(
            transition_counts[(from_state, to)]
            for to in all_states
            if (from_state, to) in transition_counts
        )
        if total == 0:
            continue
        for to_state in all_states:
            count = transition_counts.get((from_state, to_state), 0)
            if count > 0:
                transition_probs[(from_state, to_state)] = count / total

    baseline_conv_rate = _compute_conversion_rate(transition_probs, channels)

    attributions = []
    total_conversions = sum(1 for p in paths if p.converted)
    total_revenue = sum(p.conversion_value for p in paths if p.converted)

    for channel in channels:
        # Remove channel from transition matrix: redistribute its outgoing mass to "null"
        modified = {
            (f, t): v
            for (f, t), v in transition_probs.items()
            if f != channel
        }
        # Paths entering channel now go to null
        for (f, t), v in list(transition_probs.items()):
            if t == channel:
                modified[(f, "null")] = modified.get((f, "null"), 0) + v

        removed_conv_rate = _compute_conversion_rate(modified, channels - {channel})
        removal_effect = 1.0 - removed_conv_rate / max(baseline_conv_rate, 1e-10)

        attributions.append(MarkovAttribution(
            channel=channel,
            removal_effect=max(removal_effect, 0.0),
            attributed_conversions=removal_effect * total_conversions,
            attributed_revenue=removal_effect * total_revenue,
        ))

    # Normalize so attributions sum to total conversions
    total_re = sum(a.removal_effect for a in attributions)
    return [
        MarkovAttribution(
            channel=a.channel,
            removal_effect=a.removal_effect / total_re,
            attributed_conversions=a.removal_effect / total_re * total_conversions,
            attributed_revenue=a.removal_effect / total_re * total_revenue,
        )
        for a in attributions
    ]


def _compute_conversion_rate(
    transition_probs: dict[tuple[str, str], float],
    channels: set[str],
    max_steps: int = 20,
) -> float:
    """Simulate conversion probability from 'start' via random walk."""
    state_probs = {"start": 1.0}
    conv_prob = 0.0

    for _ in range(max_steps):
        new_state_probs: dict[str, float] = defaultdict(float)
        for state, prob in state_probs.items():
            if state in {"conversion", "null"}:
                continue
            for to_state in channels | {"conversion", "null"}:
                tp = transition_probs.get((state, to_state), 0.0)
                if tp > 0:
                    if to_state == "conversion":
                        conv_prob += prob * tp
                    else:
                        new_state_probs[to_state] += prob * tp
        state_probs = dict(new_state_probs)
        if sum(state_probs.values()) < 1e-6:
            break

    return conv_prob
```

### 4.3 Shapley Value Approximation

**Broken approach — naively evaluating all channel subsets:**

```python
# WRONG: exponential in number of channels — 2^50 subsets is computationally infeasible
from itertools import combinations
from math import factorial

def shapley_exact(channels, conversion_fn):
    n = len(channels)
    shapley = {}
    for channel in channels:
        others = [c for c in channels if c != channel]
        value = 0.0
        for k in range(len(others) + 1):
            # Correct Shapley coefficient for a coalition S of size k:
            #   |S|! (n - |S| - 1)! / n!
            weight = factorial(k) * factorial(n - k - 1) / factorial(n)
            for subset in combinations(others, k):  # BUG: 2^50 iterations for 50 channels
                marginal = conversion_fn(set(subset) | {channel}) - conversion_fn(set(subset))
                value += weight * marginal
        shapley[channel] = value
    return shapley  # never returns for > 20 channels
```

**Correct approach — Monte Carlo permutation sampling:**

```python
import random
from collections import defaultdict

def shapley_monte_carlo(
    paths: list[ConversionPath],
    n_samples: int = 1000,
) -> dict[str, float]:
    """
    Approximate Shapley values via random permutation sampling.
    For each sample: draw random ordering of channels; compute marginal
    contribution of adding each channel to the coalition before it.
    Converges to true Shapley with ~1000 samples for typical channel counts (< 60).
    """
    channels = list({t.channel for p in paths for t in p.touchpoints})
    conversion_value_fn = _build_conversion_value_fn(paths)

    shapley_accum: dict[str, float] = defaultdict(float)

    for _ in range(n_samples):
        perm = random.sample(channels, len(channels))
        coalition: set[str] = set()

        v_without = conversion_value_fn(frozenset())
        for channel in perm:
            coalition.add(channel)
            v_with = conversion_value_fn(frozenset(coalition))
            shapley_accum[channel] += v_with - v_without
            v_without = v_with

    # Average over samples
    return {c: v / n_samples for c, v in shapley_accum.items()}


def _build_conversion_value_fn(paths: list[ConversionPath]):
    """
    v(S) = total conversion value of paths that contain at least one channel in S.
    This is the characteristic function for marketing attribution.
    """
    def conversion_value(coalition: frozenset[str]) -> float:
        if not coalition:
            return 0.0
        total = 0.0
        for path in paths:
            path_channels = {t.channel for t in path.touchpoints}
            if path.converted and path_channels & coalition:
                total += path.conversion_value
        return total

    return conversion_value
```

### 4.4 Incrementality Validation

Attribution models are inherently observational. The ground truth requires a geo-holdout experiment: turn off a channel in a random holdout of geographies and measure the actual conversion lift.

```python
from scipy.stats import ttest_ind
import numpy as np
import pandas as pd

def run_geo_holdout_validation(
    holdout_geos: list[str],
    control_geos: list[str],
    pre_period_days: int = 14,
    test_period_days: int = 14,
    channel_to_test: str = "retargeting",
) -> dict:
    """
    Measure true incremental conversions when `channel_to_test` is turned off
    in holdout_geos. Compare conversion rate change vs control_geos.

    Expected output: incrementality = change_control - change_holdout, positive
    when the channel works, because the holdout has lost it.
    Compare this to Markov attribution prediction.
    """
    # Load conversion rates per geo per period
    pre_holdout = _get_conversion_rate(holdout_geos, days=-pre_period_days)
    post_holdout = _get_conversion_rate(holdout_geos, days=test_period_days)
    pre_control = _get_conversion_rate(control_geos, days=-pre_period_days)
    post_control = _get_conversion_rate(control_geos, days=test_period_days)

    # Difference-in-differences estimate (per-geo arrays → scalar effect)
    change_holdout = post_holdout - pre_holdout
    change_control = post_control - pre_control
    did = float(np.mean(change_control) - np.mean(change_holdout))

    # Test the same quantity: the per-geo changes, not the post-period levels
    _, p_value = ttest_ind(change_control, change_holdout)

    return {
        "channel": channel_to_test,
        "true_incrementality": did,
        "p_value": float(p_value),
        "confidence": "high" if p_value < 0.05 else "low",
    }


def _get_conversion_rate(geos: list[str], days: int) -> np.ndarray:
    # Placeholder: in practice, query the analytics database.
    # Must return an array (not a list) so the DiD subtraction is element-wise.
    return np.array([0.02 + 0.001 * (hash(g) % 10) for g in geos])
```

### 4.5 The Shapley Characteristic Function — the bug that turns Shapley into linear attribution

Shapley attribution is only as good as `v(S)`, the value a coalition of channels produces. The `_build_conversion_value_fn` in §4.3 defines `v(S)` as "total value of converting paths that touch at least one channel in `S`". That function is a sum of one "OR game" per converting path, and the Shapley value of an OR game splits its value equally among the channels on the path. So the Monte Carlo sampler in §4.3 converges, very expensively, to **linear attribution**. Non-converting paths never enter it, so it cannot tell a channel that raises conversion probability from one that merely appears on converting paths.

<!-- clip coverage-shapley-is-an-equal-split -->

The runnable simulation below has a known ground truth. Display, search and email have real causal lifts; retargeting has **zero** effect but is aimed at high-intent users, the selection pattern of real retargeting.

```python
from __future__ import annotations

from math import factorial

import numpy as np

CHANNELS = ["display", "search", "email", "retargeting"]
TRUE_LIFT = np.array([0.020, 0.030, 0.010, 0.0])        # causal lift in conversion probability
rng = np.random.default_rng(1)
N = 200_000

intent = rng.random(N) < 0.20                           # unobserved
exposed = np.column_stack([
    rng.random(N) < 0.50,                               # display: untargeted
    rng.random(N) < np.where(intent, 0.60, 0.20),       # search: intent-driven
    rng.random(N) < 0.30,                               # email: untargeted
    rng.random(N) < np.where(intent, 0.70, 0.05),       # retargeting: aimed at intent
])
p_convert = 0.005 + 0.04 * intent + exposed @ TRUE_LIFT
converted = rng.random(N) < p_convert
bits = (exposed * (1 << np.arange(4))).sum(axis=1)      # touched channel set as a bitmask
K = len(CHANNELS)


def shapley(v: dict[int, float], n: int = K) -> np.ndarray:
    """Exact Shapley values; fine for a handful of channels (2^n coalitions)."""
    phi = np.zeros(n)
    for i in range(n):
        for s in range(1 << n):
            if s & (1 << i):
                continue
            k = bin(s).count("1")
            weight = factorial(k) * factorial(n - k - 1) / factorial(n)
            phi[i] += weight * (v[s | (1 << i)] - v[s])
    return phi


# BROKEN: v(S) = converters whose path touches any channel in S (the §4.3 definition).
v_coverage = {s: float(np.sum(converted & ((bits & s) != 0))) for s in range(1 << K)}


def linear_attribution() -> np.ndarray:
    credit = np.zeros(K)
    for b in bits[converted]:
        members = [i for i in range(K) if b >> i & 1]
        for i in members:
            credit[i] += 1.0 / len(members)
    return credit


# FIX: v(S) = expected conversions if every user kept only the channels in S that they saw,
# using conversion rates estimated from converting AND non-converting users.
rate_by_set = np.array([converted[bits == s].mean() for s in range(1 << K)])
v_probability = {s: float(rate_by_set[bits & s].sum()) for s in range(1 << K)}

true_incremental = TRUE_LIFT * exposed.sum(axis=0)
for name, credit in (
    ("ground truth", true_incremental),
    ("broken Shapley", shapley(v_coverage)),
    ("linear split", linear_attribution()),
    ("probability Shapley", shapley(v_probability)),
):
    print(f"{name:>20}:", dict(zip(CHANNELS, credit.round(0))))
```

What the four rows show:

- **Ground truth** is computable by hand: display `0.02 x 100,000 = 2,000`, search `0.03 x 56,000 = 1,680` (search reaches 60% of the 40,000 high-intent and 20% of the 160,000 others), email `0.01 x 60,000 = 600`, retargeting `0`.
- **Broken Shapley equals the linear split** to the last decimal, which is the identity above made visible. It hands retargeting a large share, because retargeting sits on many converting paths.
- **Probability Shapley** uses non-converters, so untargeted channels (display, email) land near their true lifts. It still credits retargeting and over-credits search, because users who saw them convert more for a reason the data cannot see (intent). That is not a bug in the code; it is the limit of observational data, and the reason §4.6 exists. Google's legacy GA360 data-driven attribution documentation describes the same structure: conversion-probability models fitted on converting and non-converting paths, then Shapley values over them (§6).

### 4.6 Calibrating Attribution to Incrementality

Only randomization separates "retargeting causes conversions" from "retargeting is shown to people who convert". Withhold the channel from a random half of the users it would have reached, compare conversion rates, and rescale the model's credit to the measured effect.

<!-- clip ad-follows-the-buyers-anyway -->

```python
# Randomized holdout for retargeting, continuing the simulation in §4.5.
eligible = exposed[:, 3]                                # users retargeting would reach
withheld = eligible & (rng.random(N) < 0.5)
served = eligible & ~withheld
p_experiment = p_convert - TRUE_LIFT[3] * withheld      # withheld users lose the true effect
conv_experiment = rng.random(N) < p_experiment

rate_served, rate_withheld = conv_experiment[served].mean(), conv_experiment[withheld].mean()
lift = rate_served - rate_withheld
std_err = np.sqrt(
    rate_served * (1 - rate_served) / served.sum() + rate_withheld * (1 - rate_withheld) / withheld.sum()
)
measured_incremental = lift * eligible.sum()
model_credit = shapley(v_probability)[3]
calibration_factor = max(measured_incremental, 0.0) / model_credit

print(f"lift {lift:.4f} +/- {1.96 * std_err:.4f} (95% CI)")
print(f"incremental conversions {measured_incremental:.0f} vs model credit {model_credit:.0f}")
print(f"calibration factor for retargeting: {calibration_factor:.2f}")
```

About 36,000 users are eligible (`0.2 x 0.7 + 0.8 x 0.05 = 18%` of 200,000), so each arm has ~18,000 users and the 95% interval on the lift is roughly +/-0.5 percentage points. The measured lift is indistinguishable from zero, and the calibration factor collapses retargeting's credit toward 0, while the path model alone kept insisting on a large share. Production applies the same arithmetic per channel:

| Step | Rule |
|---|---|
| Measure | One randomized holdout (user-level where the platform supports it, geo-level otherwise) per major channel per quarter |
| Factor | `calibration_factor = holdout incremental conversions / model-attributed conversions`, clipped to [0, 2] |
| Apply | Daily path-level credit x the channel's latest factor; untested channels keep factor 1.0 and are flagged "uncalibrated" in every report |
| Expire | A factor older than 2 quarters reverts to "uncalibrated"; creative, targeting and auction conditions drift |

The experiment design (power, geo matching, pre-period difference-in-differences) is in [Experimentation and Online Evaluation](cross_cutting/experimentation_and_online_evaluation.md). The calibration step is the same idea as rescaling a classifier's scores to observed frequencies, applied to channel credit instead of probabilities; [Model Calibration and Thresholding](cross_cutting/model_calibration_and_thresholding.md) covers the general method and its failure modes, including the one that matters most here: a factor fitted on one quarter's conditions applied to a very different quarter.

### 4.7 Path State for Bidding — point-in-time, not end-of-day

The bid integration in §11 looks up a user's current path (channels seen, recency, days since first touch) at bid time and asks the model for the incremental conversion probability of one more touch. Two constraints come from the feature-store world:

- **Training rows must use the path as it was at the decision time.** If the daily batch path (which includes touches *after* the bid) is joined to historical bid requests, the model learns from the future: a bid placed on day 3 sees the day-7 retargeting click. Build training data by replaying events up to each bid's timestamp, the point-in-time join described in [Feature Store and Point-in-Time Correctness](cross_cutting/feature_store_and_point_in_time_correctness.md).
- **The online path state must be updated on the same event stream the batch uses**, with the same 1-hour same-channel dedup rule as §4.1. A streaming path that dedups differently from the training path is training/serving skew with a direct budget consequence.

<!-- clip join-looks-only-backward -->

---

## 5. Design Decisions & Tradeoffs

**Decision 1: Markov chain vs Shapley vs data-driven regression**

Accuracy-vs-holdout figures below are illustrative of the ordering seen in practice, not published
benchmarks — the gap depends entirely on your channel mix and holdout design, so measure it on your
own geo tests before quoting a number to stakeholders.

| Model | Accuracy vs geo holdout | Interpretability | Compute cost | Channel interaction handling |
|-------|------------------------|-----------------|-------------|------------------------------|
| Last-touch | Poor (overattributes bottom-funnel) | High | Negligible | None |
| Linear | Poor (equal credit is rarely correct) | High | Negligible | None |
| Markov chain | Better (still too high for targeted channels until calibrated) | Medium | Low (minutes) | Partial (transition probabilities) |
| Shapley (Monte Carlo) | Better (same limit as Markov) | Low | Medium (hours for >30M paths) | Full (any coalition interaction) |
| LSTM conversion prediction | Best on paper | Very low | High | Full |

Use Markov chain as the primary production model (fast, stable), with calibration (§4.6). Use Shapley for quarterly strategic allocation decisions where computation budget is available. See [model_selection_and_algorithm_choice](../model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md).

**Decision 2: Lookback window**

30-day default is appropriate for most e-commerce. However:
- Considered-purchase categories (furniture, cars, electronics) warrant 60–90 day windows because awareness-to-conversion cycles are long.
- Impulse categories (food delivery, gaming) warrant 7-day windows.
- Configuring per-channel: paid search should use a shorter window (7 days) because searchers are already in purchase mode; display awareness channels warrant longer (60 days).
Key tradeoff: longer lookback dilutes the signal from recent high-intent touches by including many low-intent impressions from weeks earlier.

**Decision 3: How to handle SUTVA violations**

Standard attribution models assume independence: seeing an ad in one channel does not affect response to another. In practice, this assumption fails (SUTVA violation): display ads increase brand search volume, which inflates organic/paid search attribution. Pure path-level models cannot detect this. Solution: run channel-level geo holdout tests quarterly to calibrate absolute incrementality, then scale Markov attributions to sum to the holdout-validated total. See [experimentation_and_online_evaluation.md](cross_cutting/experimentation_and_online_evaluation.md).

**Decision 4: Cross-device stitching**

Without identity resolution, a customer who sees an ad on mobile and converts on desktop creates two separate paths. The mobile path ends without a conversion and gets nothing, and the desktop path takes all the credit. This systematically underattributes mobile channels. Use deterministic stitching where possible (logged-in user ID), probabilistic graph for anonymous sessions. Accept that ~20% of paths remain unstitched — report separately rather than forcing all paths into the model.

**Decision 5: View-through vs click-through attribution**

Including ad impressions (view-through) in paths dramatically inflates display/video attribution because almost every internet user sees display ads. Standard industry practice: count impressions with 1-day or 7-day view-through window (configurable), apply a view-weighting factor of 0.1–0.2× the click weight. Validate against holdout tests.

**Decision 6: Which instrument answers which question — MTA, MMM, or experiments?**

| Question | Best instrument | Why the others fail |
|---|---|---|
| Which creative or keyword inside paid search should get more budget tomorrow? | Path-level MTA, calibrated | MMM cannot resolve below channel; experiments are too slow for daily decisions |
| How much to spend on TV vs digital next quarter? | MMM (e.g. Robyn, `pymc-marketing`) calibrated with experiments | MTA cannot see TV; per-channel holdouts cannot measure saturation curves |
| Does retargeting cause any conversions at all? | Randomized holdout | Both MTA and MMM confuse retargeting's targeting with its effect |
| Is the attribution model still right? | Holdout vs calibrated MTA, quarterly | Comparing two observational models only measures their agreement |

The rule this design follows: experiments set the level, MMM sets the channel-level allocation and saturation, MTA distributes credit *within* a channel. When MTA and a recent holdout disagree, the holdout wins and the calibration factor changes (§4.6), never the other way round.

**Decision 7: Exact Shapley over channels vs Monte Carlo over channel-positions**

With the conversion-probability characteristic function (§4.5) and 10-15 channels, exact Shapley needs `2^15 = 32,768` coalitions, each a lookup in a precomputed rate table: seconds, not hours. Monte Carlo (§4.3) is only needed when the "players" are channel x position or campaign-level units (hundreds of players). Choose the player granularity first; it decides the algorithm, and most teams that "need" Monte Carlo actually need fewer, better-defined players.

---

## 6. Real-World Implementations

**Google (Data-Driven Attribution / DDA):** Google documents DDA as "an algorithm based on a concept from cooperative game theory called the Shapley Value," fitted on path data from both converting and non-converting users. Key engineering advantage: because Google observes clicks and conversions inside its own ad ecosystem, its path data is unusually complete. Limitation: it only attributes credit within Google-observable channels — external channels (Meta, email) are invisible to the model, so Google's view systematically overvalues Google's own channels. See [Google Analytics Help: MCF Data-Driven Attribution methodology](https://support.google.com/analytics/answer/3191594). The same (now legacy, Universal Analytics / Analytics 360) methodology page spells out the two halves this file separates in §4.5: first, conversion-probability models built from "data from both converting *and* non-converting users"; second, Shapley values computed over those probabilities, comparing "the conversion probability of similar users who were exposed to these touchpoints, to the probability when one of the touchpoints does not occur in the path". Its worked example: Organic Search, Display and Email together give a 3% conversion probability, removing Display gives 2%, and that 50% relative increase is the basis of Display's credit. The page also notes that order matters in its model — Display before Paid Search is modelled separately from Paid Search before Display.

**Meta (Robyn):** Meta Marketing Science open-sourced Robyn (public on GitHub since 2020, `facebookexperimental/Robyn`), a media mix modeling package for R that complements path-level attribution. Robyn fits ridge regression on aggregate spend with adstock and saturation (Hill) curves and calibrates against experiments, providing budget-level attribution without path-level selection bias — which matters because path-level attribution overattributes retargeting (it targets users already likely to convert and cannot observe the counterfactual).

**Airbnb:** Airbnb's marketing engineering posts (2019) describe moving off a SQL-based last-touch attribution model to a Java UDF framework, specifically so that individual attribution rules could be unit-tested and so that more complex rule-based or model-based attribution could be layered on later. The harder problem they call out is calibration: Airbnb's booking consideration cycle is highly variable (minutes for a weekend trip, months for an international vacation), so they use experiments to calibrate the multi-touch model rather than trusting the model's fractions directly. See [Growing Our Host Community with Online Marketing](https://medium.com/airbnb-engineering/growing-our-host-community-with-online-marketing-9b2302299324).

**Subscription services (illustrative pattern):** For subscriber acquisition, a useful design split is content-marketing attribution (a title drives a signup) versus paid channel attribution (display ads). Content attribution has to match content-exposed users to subscription events with a much looser time coupling — a title watched on Monday may drive a signup the following weekend — so it needs its own lookback window rather than the paid-channel default. Treat the specific window as a parameter to fit against holdout tests, not a constant to copy.

**Position-adjusted Shapley (academic):** For high-consideration purchases (a furniture buyer may browse for weeks across many sessions and channels before buying), plain Shapley ignores where in the journey a channel appeared. Singal, Besbes, Desir, Goyal and Iyengar ("Shapley Meets Uniform: An Axiomatic Framework for Attribution in Online Advertising," WWW 2019) formalize this: under a Markovian journey model where ad actions have different impact at different funnel stages, the counterfactual-adjusted Shapley value reduces to an efficiently computable "unique-uniform" scheme — a correction to plain uniform attribution rather than a full 2^n coalition sweep.

**Sources, condensed:**

| Company / paper | What this file borrows | Reference |
|---|---|---|
| Google (MCF Data-Driven Attribution, legacy UA/360) | Conversion-probability models on converters and non-converters, Shapley over them (§4.5) | Google Analytics Help, article 3191594 |
| Meta (Robyn) | MMM with adstock, saturation and experiment calibration (§5 Decision 6) | `facebookexperimental/Robyn` |
| Airbnb | Unit-tested attribution rules; experiments to calibrate multi-touch credit (§4.6) | Airbnb Engineering, 2019 |
| Singal, Besbes, Desir, Goyal, Iyengar | Position-aware, axiomatic Shapley variant | WWW 2019 |
| Apple ATT | Opt-in requirement for IDFA from iOS 14.5 (§9 Pitfall 2) | Apple, April 2021 |

---

## 7. Technologies & Tools

| Tool | Use case | Advantage | Limitation |
|------|----------|-----------|------------|
| `ChannelAttribution` (R and Python) | Markov chain attribution | Fast C++ backend, handles path deduplication; shipped on both CRAN and PyPI (`pip install ChannelAttribution`) | Markov and rule-based heuristics only — no Shapley or incrementality estimation |
| `pymc-marketing` (Python) | Bayesian MMM + attribution | Uncertainty quantification, calibration via holdout | Slow MCMC for large datasets |
| Google Ads DDA | In-platform attribution | No engineering overhead; uses Google data | Black box; Google-only channels |
| dbt + BigQuery | Path construction, aggregations | SQL-native; easy to audit; BI tool integration | Not suitable for Shapley computation (need Python UDFs) |
| Spark | Large-scale path construction | Scales to billions of events | Overkill for < 100M events/day |
| Amplitude / Mixpanel | Event collection, basic attribution | Out-of-box funnel analysis | Limited custom model support |

---

## 8. Operational Playbook

### Eval Pipeline
- **Holdout validation (quarterly):** Run geo-holdout experiments turning off one channel per quarter. Compare true incrementality to the calibrated Markov credit. Model passes if relative error < 15%.
- **Baseline comparison check:** Before each production model update, compare Markov output to last-touch for the same period. If they agree within 5%, something is wrong (Markov should diverge from last-touch for multi-touch journeys). Flag and investigate.
- **Path sanity check:** Fraction of single-touch conversion paths should be stable (±5% week-over-week). A spike in single-touch paths suggests identity resolution failures or UTM parameter loss.

### Observability
- Monitor daily path count per channel. Drop > 20% suggests tracking pixel failure.
- Monitor conversion rate in holdout geos weekly — baseline for incrementality validation.
- Track PSI on path-length distribution and channel-mix distribution. See [drift_monitoring_and_retraining.md](cross_cutting/drift_monitoring_and_retraining.md).

### Incident Runbooks
1. **Attribution for a channel drops to zero:** Symptom: a channel shows 0 attributed conversions for 2+ days. Diagnosis: click-ID stripping (iOS 17 / macOS Sonoma Link Tracking Protection removes `fbclid`, `gclid` and similar user-identifying parameters from links opened in Mail, Messages and Safari Private Browsing — note it does *not* strip generic `utm_*` tags), UTM tags lost across a redirect chain, pixel fire failure, or identity resolution outage. Mitigation: fall back to last-touch attribution for that channel; notify paid media team to pause bid optimization. Resolution: audit pixel firing logs.
2. **Attribution fractions sum > 1:** Symptom: total attributed revenue exceeds actual revenue by >5%. Diagnosis: view-through window misconfiguration counting the same conversion multiple times across devices. Resolution: add deduplication on conversion_id in path construction.
3. **Holdout incrementality test shows large divergence from model:** Symptom: Markov assigns channel X 25% credit but geo holdout shows 8% true incrementality. Diagnosis: channel X touchpoints are concentrated late in funnel (retargeting bias — reaching users who would convert anyway). Resolution: apply counterfactual regularization: downweight channels where P(conversion | path without this channel) is already high.
4. **Staleness from identity resolution failures:** Symptom: cross-device stitch rate drops from 45% to 20%. Diagnosis: browser cookie deprecation or login rate decline. Mitigation: increase reliance on email-based deterministic stitching; re-calibrate probabilistic graph.
5. **Calibration factor for a channel jumps from 0.5 to 1.6 in one quarter:** Symptom: the new holdout says the channel is three times more incremental than last quarter. Diagnosis: check the experiment before the model — holdout contamination (withheld users still reached via a second ad account), a geo mismatch in the pre-period, or a real change (new creative, a competitor leaving the auction). Resolution: re-run with a fresh randomization if the pre-period difference-in-differences is not flat; never apply a factor outside [0, 2] without a second confirming test.

### Consent, Privacy and Explainability

- **Consent is a data-contract field, not a filter applied later.** Every touch event carries the user's consent state at collection time; path construction drops non-consented identifiers before stitching, and the share of paths lost to consent is reported per channel and platform. A channel whose consented share falls (the iOS 14.5 pattern in Pitfall 2) must not be read as a channel whose performance fell.
- **Modelled conversions are labelled as modelled.** When unconsented conversions are estimated rather than observed, reports show observed and modelled conversions as separate columns, so a budget decision can see how much of a channel's credit is inference.
- **Explain credit the way finance can audit it.** For each channel, publish: model credit, calibration factor and its test date, calibrated credit, and the share of paths that were unstitched or unconsented. Attribution changes budgets owned by different teams, so the explanation is part of the product; the documentation patterns are in [Responsible AI: Fairness and Explainability](cross_cutting/responsible_ai_fairness_and_explainability.md).

---

## 9. Common Pitfalls & War Stories

**Pitfall 1: Retargeting attribution inflation.** A retail company's last-touch model attributed 42% of revenue to retargeting. They ran a geo holdout test and found retargeting's true incrementality was 9%. Root cause: retargeting pixels fire after a user views a product (already high intent), so retargeting gets "credit" for conversions that were inevitable. The Markov model reduced retargeting attribution to 18%, but the true value was 9%. The company reallocated $4M annually from retargeting to upper-funnel channels, improving blended ROAS by 31%.

```mermaid
xychart-beta
    title "Retargeting Credit: Attribution Method vs Truth"
    x-axis ["Last-touch", "Markov", "True incrementality"]
    y-axis "Share of conversions (%)" 0 --> 45
    bar [42, 18, 9]
```

Last-touch hands retargeting 42% of conversions and Markov 18%, but the geo-holdout measures only 9% true incrementality — the bottom-funnel over-attribution that drove the $4M reallocation in the war story above.

**Pitfall 2: Tracking loss after iOS 14.5.** Apple's App Tracking Transparency (ATT) framework, enforced from iOS 14.5 in April 2021, requires an explicit opt-in prompt before an app may access the IDFA; most users decline, so apps without a first-party login lost the majority of their deterministic cross-app attribution signal. A gaming company's attribution system reported a 35% decrease in conversions from paid social overnight — in reality, conversions were flat, but the tracking coverage changed. They failed to adjust their Markov model for the changed path coverage, causing systematic under-attribution of iOS channels for 3 months before the root cause was identified.

**Pitfall 3: Confusing correlation with causation in path models.** An e-commerce company's Markov model showed email as having high attribution. Further investigation revealed that email was nearly always the last touchpoint before high-LTV customer purchases — but only because the company sent order confirmation emails, which appeared in the path as a "touchpoint." The company was crediting their own order confirmation emails with causing conversions. Fix: exclude post-purchase communications from path construction.

**Pitfall 4: Lookback window mismatch creating phantom upper-funnel credit.** A travel company using a 90-day lookback discovered that 15% of conversion paths started with a display ad impression from a campaign that had ended 60 days earlier. The brand awareness created by that past campaign was real, but attributing credit to a paused campaign distorted current budget decisions. Fix: apply a decaying weight function (exponential decay with 14-day half-life) to older touchpoints.

**Pitfall 5: SUTVA violation causing underfitting of synergy effects.** A CPG company's attribution model assigned independent credits to TV and digital. Holdout tests showed that geographies with both TV and digital outperformed the sum of individual channel incrementalities by 40%. Path-level models fundamentally cannot capture this synergy because they operate on individual journeys, not portfolio effects. Solution: layer a media mix model on top of path attribution, and use the MMM synergy coefficients to adjust path-level attributions upward for channels that show positive synergy effects.

**Pitfall 6: A Shapley model that was linear attribution all along.** A subscription business replaced linear attribution with a "data-driven Shapley model" running 2,000 Monte Carlo permutations nightly on a 40-node Spark cluster. Channel credits moved by less than 1% versus the old linear report, which the team read as validation. The characteristic function counted only converting paths that touched the coalition (§4.5), which makes Shapley identical to linear attribution. Impact (illustrative): about $9k a month of compute for 14 months (~$126k) to reproduce a report that a SQL query already produced, and a year of budget decisions made on an unvalidated equal split. Fix: a conversion-probability characteristic function fitted on converters and non-converters, exact Shapley over 12 channels (seconds on one core), and a unit test that asserts the model's output differs from the linear split on a synthetic dataset with known lifts.

**Impact summary:**

| Pitfall | Mechanism | Measured or illustrative impact | Guard |
|---|---|---|---|
| 1 Retargeting inflation | Selection: shown to high-intent users | 42% last-touch credit vs 9% holdout; $4M reallocated, +31% blended ROAS | Holdout calibration (§4.6) |
| 2 iOS 14.5 tracking loss | Coverage change read as performance change | 35% apparent drop in paid social for 3 months | Per-platform consented-path share |
| 3 Order-confirmation emails in paths | Post-conversion touch counted | Email over-credited | Exclude post-purchase events |
| 4 90-day lookback | Ended campaigns keep credit | 15% of paths started with a dead campaign | 14-day half-life decay |
| 5 Synergy invisible to paths | Portfolio effects | TV + digital 40% above sum of parts | MMM layer |
| 6 Coverage characteristic function | Shapley collapses to linear | ~$126k compute, 14 months of unvalidated credit | §4.5 fix and a synthetic-data unit test |

---

## 10. Capacity Planning

**Primary bottleneck:** Markov chain computation on large path datasets.

```
Daily path count: 1.1M paths × 4.3 avg touchpoints = 4.7M edges in transition graph
Transition matrix computation: O(E) = ~1 second on single core

Shapley Monte Carlo (n_samples=1000):
  - Per sample: evaluate conversion_value() for each channel in random order
  - conversion_value() scans all paths O(P × C) = 1.1M × 50 = 55M ops per permutation
  - 1,000 permutations = 55B operations → ~45 minutes on 4 cores

Optimization options:
  1. Vectorize conversion_value() with pre-built channel-to-path index: 45min → 8min
  2. Run Shapley only on sampled 10% of paths: 8min → 1min (±3% accuracy tradeoff)
  3. Run weekly instead of daily: reduces compute by 7×
```

**Scaling to 10× path volume (11M paths/day):**
- Markov: linear scale, still completes in < 30 seconds.
- Shapley: 10× more paths → 10× slower → move to Spark-distributed Shapley or reduce n_samples to 200.
- Storage: 43 GB/day → 15.7 TB/year. Migrate older data to Glacier after 90 days.
- Spark cluster for path construction: scale from 10 to 30 m5.xlarge executors.

**Exact Shapley on the probability table (§4.5, Decision 7):**

```
Channels (players)                 = 12
Coalitions                         = 2^12 = 4,096
Rate table cells (exact touched sets) = up to 4,096; cells with < 200 users borrow from
                                     their nearest superset/subset (or a logistic model)
v(S) for all S                      = 4,096 x (one vectorised pass over 1.1M bitmasks) ~ 4.5e9 ops
Shapley sums                        = 12 x 2,048 marginal terms = 24,576 -> negligible
Wall clock                          = minutes on one core, vs ~45 min on 4 cores for §4.3 Monte Carlo
```

Grouping users by bitmask first (at most 4,096 distinct values) makes `v(S)` a 4,096 x 4,096 table operation instead of a pass over 1.1M paths, which brings the whole computation under a second.

**Holdout power budget:** to detect a 0.3 percentage-point lift on a 7% conversion rate at 80% power and 5% two-sided significance, each arm needs about `(1.96 + 0.84)^2 x 2 x 0.07 x 0.93 / 0.003^2 = ~113,000` users. A channel that reaches 36,000 eligible users a day fills both arms in about 6-7 days of a 50/50 split, or 4-5 weeks at a 10% holdout, which is why holdouts run one channel per quarter and why the smallest channels stay "uncalibrated".

---

## 11. Interview Discussion Points

**Q: Why is last-touch attribution wrong, and what is it measuring?**
**Short:** Last-touch measures which channel happened to come last, not which caused the sale, so it over-credits bottom-funnel channels that reach already-committed buyers.

Last-touch attribution is measuring which channel happened to be the final touchpoint before conversion, not which channel *caused* the conversion. In multi-touch journeys, the last touch is often a low-funnel channel (retargeting, branded paid search) that reached users who were already committed to purchase. Last-touch systematically overattributes these bottom-funnel channels by 3–5× their true causal contribution, causing marketers to overinvest in retargeting and underinvest in awareness channels that generate demand in the first place.

**Q: Your new Shapley attribution reproduces the old linear report within 1% on every channel. Is that reassuring?**
**Short:** No, because a characteristic function that only counts converting paths touching a coalition makes Shapley mathematically identical to linear attribution.

If `v(S)` is "value of converting paths that touch any channel in S", it is a sum of one OR-game per path, and the Shapley value of an OR-game splits the path's value equally among its channels. Monte Carlo sampling then converges to linear attribution at great expense, and non-converting paths never influence anything (§4.5). Define `v(S)` from conversion probabilities fitted on converting and non-converting users, as Google's legacy data-driven attribution documents, and add a unit test on synthetic data with known lifts that fails if the output equals the linear split.
**Q: What is a removal effect in Markov attribution, and why does it approximate causal impact?**
**Short:** It is the share of conversion probability lost when a channel's node is deleted from the transition graph; it approximates impact but still cannot see counterfactuals.

The removal effect measures: if channel C's node is deleted and everyone who would step onto it goes to Null, what fraction of the conversion probability is lost? Paths that never touch C stay as they are, so this is a change to the graph, not a deletion of users. It approximates causal impact because a channel that many converting walks must pass through costs a lot when it goes. The approximation is imperfect because it ignores counterfactuals — users who saw channel C and would have converted via a different path anyway. So Markov is usually closer to a holdout than last-touch, but it stays too high for channels aimed at likely buyers: 18% against a measured 9% for retargeting in §9 Pitfall 1.

**Q: How do you handle the cold-start problem when a new channel is added?**
**Short:** Give the new channel a prior from channels at the same funnel position and shrink toward observed transitions as data accumulates, about 100 pseudo-observations here.

A new channel has no path history, so the Markov transition matrix has no outgoing edges from it. Use a prior: new channels start with the average conversion rate of all other channels at the same funnel position (awareness/consideration/intent). After 7 days of observed data, blend the prior with observed transitions using a weighted average that shifts toward observed data as N increases: `p_channel = (N × observed + prior_N × prior) / (N + prior_N)` where `prior_N = 100` is a regularization hyperparameter equivalent to 100 pseudo-observations.

**Q: What are SUTVA violations in attribution, and how do you address them?**
**Short:** Channels affect each other's audiences, such as display lifting brand search; measure with channel-level geo holdouts and calibrate path credit to those totals.

SUTVA (Stable Unit Treatment Value Assumption) requires that one user's exposure to a channel does not affect another user's response. Attribution models violate SUTVA because channels interact: display ads increase brand search volume, which inflates paid search conversion rates even for users who never saw the display ad. Path-level models cannot capture cross-user effects. Address SUTVA by: (1) running channel-level geo holdouts to measure true incrementality including cross-channel spillover; (2) calibrating path-level Markov fractions to sum to holdout-validated totals; (3) using media mix modeling for channel interactions that path models cannot capture.

**Q: How do you validate an attribution model if you can't run an A/B test on attribution itself?**
**Short:** Run randomized holdouts that switch a channel off for some users or regions, compare the measured incremental conversions with the model's credit, and recalibrate on a gap.

Use geo-holdout incrementality tests: randomly assign geographies to control (all channels running) vs holdout (one channel turned off). The true incremental contribution of the removed channel = conversion rate difference between control and holdout, adjusted for pre-period differences. Compare this to the Markov model's attribution for the same channel. If they diverge by more than 15%, the pass limit of §8, recalibrate the model. Additionally, track the "sanity test" — if your Markov model attributes 35% credit to organic search but organic search is a pure function of branded awareness, the attribution is plausible if you recently invested heavily in brand advertising.

**Q: How do you handle cross-device attribution when users are not logged in?**
**Short:** Stitch deterministically on login where possible, probabilistically above a tuned match score otherwise, and report the 15-25% unstitched paths separately.

For anonymous users: probabilistic identity resolution using fingerprinting signals (IP address, browser type, screen resolution, timezone) combined with behavioral signals (session timing patterns). Assign probabilistic match scores between device pairs; stitch paths when match score > 0.85 (tune threshold based on false-positive tolerance). For logged-in users: deterministic matching via user ID. Accept 15–25% unstitched paths; report them separately rather than forcing them into the model, since forced stitching errors propagate into attribution fractions.

**Q: What is the difference between attribution and incrementality?**
**Short:** Attribution distributes credit for observed conversions; incrementality counts the conversions that would not have happened without the channel, which only an experiment measures.

Attribution answers: "which channel gets credit for observed conversions?" Incrementality answers: "which conversions would not have happened without this channel?" Attribution is observational; incrementality is causal. Attribution models (even Markov/Shapley) give biased estimates for channels that systematically target already-intent-to-convert users (retargeting, branded search). Incrementality testing (geo holdout, user holdout) provides unbiased causal estimates but is expensive and can only be run periodically. Best practice: use attribution for day-to-day budget optimization, calibrate with incrementality tests quarterly.

**Q: How do Shapley values handle channel interaction effects?**
**Short:** Shapley averages a channel's marginal contribution over every coalition it can join, so synergy and substitution between channels change its credit.

Shapley values by definition account for interaction effects: the marginal contribution of channel C in the coalition {A, B, C} is evaluated separately from C's marginal contribution in coalition {A, C} and {B, C}. If channels A and B have positive synergy (together they convert more than the sum of their individual effects), Shapley will assign higher values to both A and B compared to models that assume independence. This is Shapley's primary advantage over Markov: it correctly handles synergistic and substitutable channel pairs.

**Q: How do you communicate attribution model uncertainty to marketing stakeholders?**
**Short:** Give ranges, not points, show the latest holdout next to the model's number, and use the lower bound as the safe figure for reallocating budget.

Report confidence intervals on attribution fractions: "Retargeting accounts for 18% ± 4% of attributed conversions." Use plain-language framing: "We're confident retargeting contributed between 14% and 22% of conversions." For budget reallocation decisions, use the lower bound of the confidence interval as the "safe" estimate. Present the holdout validation comparison: "Our calibrated model says retargeting contributes 18%; our geo holdout measured 16%. That is inside our 15% limit." Avoid claiming the model is "more accurate" than last-touch without a specific holdout validation to back it up.

**Q: How do you integrate attribution data into automated bid optimization?**
**Short:** Keep each user's path state online, score the incremental conversion probability of one more touch at bid time, and bid that probability times order value over target ROAS.

The bid optimization system (Google Ads, Meta Ads Manager) needs to know: for each user, what is the predicted conversion value of a click in this channel, given their current path? Export real-time path state to a feature store (current path channels, recency of each touch, days since first touch). For each new ad impression/bid request, look up the user's path state and compute the Markov model's incremental conversion probability given adding this channel to their existing path. Set the max bid = incremental conversion probability × expected order value / target ROAS. This requires sub-100ms response time; use a simplified Markov model with pre-computed transition probabilities in Redis.

**Q: Even with non-converters in the model, retargeting still gets substantial credit while a holdout shows zero lift. Which is right, and what do you do?**
**Short:** The holdout is right: retargeting is aimed at high-intent users, and path data cannot separate that targeting from causal effect; rescale its credit with a calibration factor.

Every observational model learns that users who saw retargeting convert more, and they do, because they were selected for intent. Only randomizing who is withheld removes that selection. Compute `calibration_factor = holdout incremental conversions / model-attributed conversions` per channel, clip it to [0, 2], multiply daily path credit by it, and expire it after two quarters (§4.6). Report uncalibrated channels as such so nobody mistakes model credit for measured effect.

**Q: When do you use MMM instead of multi-touch attribution?**
**Short:** Use MMM for channel-level and offline budget allocation with saturation curves; use MTA to split credit within digital channels daily; calibrate both with experiments.

MTA works on individual paths, so it cannot see TV, radio or out-of-home, and it cannot measure diminishing returns from spend. MMM regresses aggregate outcomes on spend with adstock and saturation, so it covers every channel but only at weekly, channel-level resolution. Neither is causal on its own. A practical stack lets randomized holdouts set the level, MMM set cross-channel allocation and saturation, and MTA distribute credit across campaigns and creatives inside a channel (§5 Decision 6).

**Q: How large does a holdout need to be to measure a retargeting effect of 0.3 percentage points?**
**Short:** About 113,000 users per arm at a 7% base conversion rate, 80% power and 5% significance; small channels may need a 50/50 split or a longer test.

Per-arm sample size for a difference in proportions is about `(z_alpha/2 + z_beta)^2 x 2 x p(1-p) / delta^2 = 2.8^2 x 2 x 0.07 x 0.93 / 0.003^2 = ~113,000`. With 36,000 eligible users a day, a 50/50 split fills both arms in under a week, while a 10% holdout takes 4-5 weeks. Use user-level randomization where the ad platform supports it, geo-level with pre-period matching where it does not, and pre-register the minimum effect you care about before the test starts.
