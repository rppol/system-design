# GRPO & RLVR — Reasoning RL with Verifiable Rewards
Deep-dive sub-file of [Alignment & RLHF](alignment_and_rlhf.md). Covers Group Relative Policy Optimization (GRPO), Reinforcement Learning from Verifiable Rewards (RLVR), the DeepSeek-R1 training pipeline, and the 2025-era refinements (DAPO, Dr. GRPO, GSPO) that now dominate reasoning-model post-training.

---

## 1. Concept Overview

GRPO (Group Relative Policy Optimization) is a critic-free RL algorithm introduced in the DeepSeekMath paper (February 2024) and scaled to frontier size in DeepSeek-R1 (January 2025). It replaces PPO's learned value function with a simple statistical baseline: sample a *group* of G responses to the same prompt, score each one, and use the group's mean and standard deviation to normalize each response's reward into an advantage. Removing the critic eliminates an entire policy-sized network from the training loop — roughly halving trainer memory — and removes the hardest-to-tune component of PPO.

RLVR (Reinforcement Learning from Verifiable Rewards, named in Allen AI's Tulu 3, November 2024) is the reward-side counterpart: instead of a learned reward model, use a *program* that checks correctness — exact answer matching for math, unit tests for code, format validators for structured output. A rule-based verifier cannot be sycophancy-hacked the way a learned reward model can, which is why RLVR sustains tens of thousands of RL steps (DeepSeek trained their Qwen2.5-32B RL ablation for over 10K steps) where RLHF against a learned RM saturates or collapses much sooner.

GRPO + RLVR together are the recipe behind DeepSeek-R1, and variants of this recipe power essentially every open reasoning model since: Qwen3 (GSPO), Kimi k-series, Llama reasoning fine-tunes, and the open replications of OpenAI's o-series test-time-compute behavior.

---

## 2. Intuition

> **One-line analogy**: GRPO grades on a curve — instead of an expert judge (critic) predicting how good each essay should be, it grades each essay against the other essays written for the same prompt.

**Mental model**: For each math problem, the model writes G=16 different solutions. Eight are right, eight are wrong. The right ones get pushed up, the wrong ones get pushed down — *relative to each other*. No critic network needs to learn "how hard is this problem"; the group itself reveals it. A problem where all 16 samples fail produces zero learning signal (advantage is zero everywhere), which is exactly right: there is nothing to reinforce yet.

**Why it matters**: This is the highest-frequency new interview topic in senior AI engineer loops since early 2025. "Explain GRPO vs PPO" and "why did verifiable rewards unlock reasoning models" are now as common as "explain RLHF" was in 2023. It is also operationally important: GRPO halves RL training memory and RLVR removes the reward-model annotation pipeline entirely, changing the build-vs-buy economics of post-training.

**Key insight**: The breakthrough of R1-Zero was not a new architecture — it was the demonstration that pure RL against a binary correctness signal, applied to a strong base model, *spontaneously produces* long chain-of-thought, self-verification, and backtracking ("wait, let me reconsider...") without any human demonstrations of those behaviors.

---

## 3. Core Principles

1. **Group-relative advantage replaces the critic.** For G sampled responses with rewards r_1..r_G, the advantage of response i is `A_i = (r_i − mean(r)) / std(r)`. Every token in response i shares that same advantage (outcome-level credit assignment).
2. **Verifiable rewards resist hacking.** A learned reward model is a lossy proxy that the policy will eventually exploit (longer answers, confident tone, sycophancy). A unit test or exact-match checker is exploitable only through genuine verifier bugs — a much smaller attack surface.
3. **KL regularization moves into the loss.** PPO folds a per-token KL penalty into the reward. GRPO adds a direct KL term to the loss using the unbiased estimator `k3 = π_ref/π_θ − log(π_ref/π_θ) − 1`, which is always non-negative and lower-variance than the naive `log(π_θ/π_ref)` estimator.
4. **Sparse binary rewards are enough — if the base model is strong.** RL elicits and amplifies capabilities present in the base model's distribution; it does not conjure them. A base model that solves a problem 1-in-256 times can be amplified to 1-in-1; one that solves it 0-in-∞ cannot (the all-fail group gives no signal from the reward).
5. **Format rewards shape the scaffolding.** R1-Zero used two rule rewards: accuracy (final answer correct) and format (reasoning enclosed in `<think>...</think>` tags). Cheap auxiliary rewards steer structure without a learned judge.
6. **Cold-start SFT fixes what RL alone breaks.** Pure RL (R1-Zero) produced unreadable, language-mixing chains of thought. A few thousand curated long-CoT examples before RL (R1) fixed readability at negligible capability cost.

---

## 4. Types / Strategies — The Algorithm Family

| Algorithm | Year | Key idea | Critic? | KL? | Notes |
|-----------|------|---------|---------|-----|-------|
| PPO | 2017/2022 | Clipped policy gradient + learned value baseline | Yes (policy-sized) | In reward | RLHF workhorse (InstructGPT) |
| RLOO | 2024 | Leave-one-out baseline over k samples | No | Optional | REINFORCE-style; simpler than GRPO |
| GRPO | 2024 | Group mean/std normalization as baseline | No | k3 in loss | DeepSeekMath, DeepSeek-R1 |
| REINFORCE++ | 2025 | Global batch baseline + PPO tricks | No | In reward | Lower variance claims vs GRPO |
| DAPO | 2025 | Clip-higher (ε_high=0.28), dynamic sampling, token-level loss, overlong shaping | No | Removed | ByteDance; fixed entropy collapse |
| Dr. GRPO | 2025 | Removes length and std normalization biases | No | Optional | Fixes "longer = more gradient" artifact |
| GSPO | 2025 | Sequence-level importance ratio instead of token-level | No | Optional | Qwen3; stabilizes MoE RL |

Reward-side taxonomy:

| Reward type | Source | Hackability | Example |
|-------------|--------|------------|---------|
| Verifiable (RLVR) | Rule/program | Low (verifier bugs only) | Math answer match, unit tests, IFEval constraints |
| Learned ORM | Outcome reward model | Medium | Preference-trained scorer on final answers |
| Learned PRM | Process reward model | High + costly labels | Per-step scoring (OpenAI "Let's Verify Step by Step") |
| Rubric / LLM-judge | Prompted grader | Medium | Non-verifiable domains (writing, advice) |

DeepSeek explicitly reported *abandoning* PRMs and MCTS for R1: PRMs invited reward hacking and required expensive step-level annotation; MCTS over token space exploded combinatorially.

---

## 5. Architecture Diagrams

PPO vs GRPO training-time model footprint (7B policy example):

```
PPO (4 networks resident)                GRPO (2 networks resident)
+----------------+ +----------------+    +----------------+
|  Policy (7B)   | |  Critic (7B)   |    |  Policy (7B)   |
|  trainable     | |  trainable     |    |  trainable     |
+----------------+ +----------------+    +----------------+
+----------------+ +----------------+    +----------------+
| Reward model   | | Reference (7B) |    | Reference (7B) |  <- frozen, logprobs only
| (1-7B, frozen) | | frozen         |    +----------------+
+----------------+ +----------------+    +----------------+
                                         | Verifier (CPU) |  <- regex/sympy/pytest,
~4x model memory + 2x optimizer states   +----------------+     no GPU at all
                                         ~2x model memory + 1x optimizer states
```

GRPO data flow for one prompt:

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io    fill:#282c34,stroke:#61afef,color:#abb2bf
    classDef proc  fill:#1e2127,stroke:#98c379,color:#abb2bf
    classDef llm   fill:#1e2127,stroke:#c678dd,color:#abb2bf
    classDef store fill:#1e2127,stroke:#56b6c2,color:#abb2bf

    Q["Prompt q"]
    POL["Policy π_θ\nsamples G=16 outputs"]
    OUTS["o_1, o_2, …, o_16"]
    VER["Verifier R(q, o_i)\nr = [1,0,0,1,1,…] binary correctness"]
    ADV["Group-Relative Advantage\nA_i = (r_i − mean(r)) / std(r)"]
    LOSS["PPO-clip loss + β·KL(π_θ ‖ π_ref)"]
    UPD["Policy update"]

    Q --> POL --> OUTS --> VER --> ADV --> LOSS --> UPD

    class Q io
    class POL,OUTS llm
    class VER proc
    class ADV,LOSS store
    class UPD llm
```

No critic network: the group mean reward replaces the value-function baseline, halving memory vs PPO. G=16–64 samples per prompt give a stable advantage signal even for binary (pass/fail) rewards.

DeepSeek-R1 full pipeline:

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io    fill:#282c34,stroke:#61afef,color:#abb2bf
    classDef proc  fill:#1e2127,stroke:#98c379,color:#abb2bf
    classDef llm   fill:#1e2127,stroke:#c678dd,color:#abb2bf
    classDef warn  fill:#1e2127,stroke:#e06c75,color:#abb2bf
    classDef store fill:#1e2127,stroke:#56b6c2,color:#abb2bf

    BASE["V3-Base\n671B MoE, 37B active"]
    RZERO["R1-Zero branch\npure GRPO + rule rewards\n→ emergent CoT, but unreadable output"]
    S1["Stage 1: Cold-start SFT\n~1000s curated long-CoT examples"]
    S2["Stage 2: Reasoning RL\nGRPO + accuracy / format / language rewards"]
    S3["Stage 3: Rejection sampling\n600K reasoning + 200K general = 800K SFT samples"]
    S4["Stage 4: SFT\non 800K samples, 2-3 epochs"]
    S5["Stage 5: All-scenario RL\nreasoning + helpfulness + harmlessness rewards"]
    R1["DeepSeek-R1"]
    DIST["Distillation\nSFT Qwen2.5 / Llama on 800K samples\n1.5B · 7B · 8B · 14B · 32B · 70B\nno RL on small models"]

    BASE --> RZERO
    BASE --> S1 --> S2 --> S3 --> S4 --> S5 --> R1 --> DIST

    class BASE io
    class RZERO store
    class S1,S2,S3,S4,S5 proc
    class R1 llm
    class DIST store
```

The cold-start SFT (Stage 1) prevents the readability collapse seen in R1-Zero; distillation (no RL) transfers strong reasoning to small models at 1/100th the training cost.

---

## 6. How It Works — Detailed Mechanics

### 6.1 GRPO objective and advantage computation

```python
import torch


def grpo_advantages(rewards: torch.Tensor, eps: float = 1e-4) -> torch.Tensor:
    """Group-relative advantages.

    rewards: shape [G] — one scalar reward per sampled response in the group.
    Returns: shape [G] — z-scored advantages broadcast to every token of each response.
    """
    mean = rewards.mean()
    std = rewards.std()
    if std < eps:                      # all-correct or all-wrong group:
        return torch.zeros_like(rewards)  # zero advantage: only the KL term is left in the loss
    return (rewards - mean) / (std + eps)


def grpo_loss(
    logprobs_new: torch.Tensor,    # [G, T] token logprobs under current policy
    logprobs_old: torch.Tensor,    # [G, T] token logprobs at rollout time
    logprobs_ref: torch.Tensor,    # [G, T] token logprobs under frozen reference
    advantages: torch.Tensor,      # [G]
    mask: torch.Tensor,            # [G, T] 1 for response tokens, 0 for padding
    clip_eps: float = 0.2,
    kl_beta: float = 0.04,
) -> torch.Tensor:
    ratio = torch.exp(logprobs_new - logprobs_old)              # [G, T]
    adv = advantages.unsqueeze(-1)                              # broadcast to tokens
    surr1 = ratio * adv
    surr2 = torch.clamp(ratio, 1 - clip_eps, 1 + clip_eps) * adv
    policy_term = -torch.min(surr1, surr2)

    # k3 KL estimator: always >= 0, unbiased, low variance
    log_ratio_ref = logprobs_ref - logprobs_new
    kl = torch.exp(log_ratio_ref) - log_ratio_ref - 1.0

    per_token = (policy_term + kl_beta * kl) * mask
    # NOTE: dividing by per-response length here introduces the length bias
    # that Dr. GRPO removes — see Section 10.
    return (per_token.sum(dim=1) / mask.sum(dim=1)).mean()
```

The advantage line is the entire algorithm, so it is worth reading symbol by symbol:

```
  A_i = (r_i - mean(r)) / std(r)          for i = 1 .. G
```

**In plain terms.** "Score every response against the average of the other attempts at the *same*
prompt, then divide by how spread out those attempts were — so 'good' can only ever mean 'better
than what this model itself just produced on this exact question.'"

That framing matters because it is where the critic goes. PPO pays a second, policy-sized network
to predict what score this prompt *should* earn. GRPO samples the prompt G times and reads that
number straight off the group.

| Symbol | What it is |
|--------|------------|
| `G` | Group size — responses sampled for one prompt. `8` below; `16-64` in production runs |
| `r_i` | Reward for response `i`. Here `math_reward` (1.0) plus `format_reward` (0.2) from Section 6.2 |
| `mean(r)` | The group's average reward. This IS the baseline — the number PPO trains a critic to guess |
| `std(r)` | Group spread. Divides out prompt difficulty so easy and hard prompts contribute comparably |
| `A_i` | Advantage for response `i`, shared unchanged by every token in it (outcome-level credit) |

**Walk one example.** Eight sampled responses to one math prompt, scored by Section 6.2's verifier:

```
  i   verdict                          r_i    r_i - mean    A_i = (r_i - mean)/std
  1   correct, well-formed             1.2       +0.55              +1.014
  2   correct, well-formed             1.2       +0.55              +1.014
  3   correct, well-formed             1.2       +0.55              +1.014
  4   correct, missing <think> tags    1.0       +0.35              +0.645
  5   wrong, well-formed               0.2       -0.45              -0.829
  6   wrong, well-formed               0.2       -0.45              -0.829
  7   wrong, well-formed               0.2       -0.45              -0.829
  8   wrong, malformed                 0.0       -0.65              -1.198

  mean(r) = (1.2+1.2+1.2+1.0+0.2+0.2+0.2+0.0) / 8  =  5.2 / 8  =  0.65
  std(r)  = 0.5425          (torch's rewards.std(): sample std, ddof=1)

  sum of all eight A_i                             =  0.000
```

Two things to read off that table. Response 4 was *correct* and still gets only `+0.645`, 64% of
the push responses 1-3 get, purely for dropping the `<think>` tags — that is the 0.2 format reward
doing its job. And the advantages sum to zero, not approximately but structurally: subtracting the
mean forces it.

<!-- clip the-group-grades-itself-on-a-curve -->

**Where the value network went.** A baseline cuts the variance of the policy gradient and should not
change its direction. PPO gets one from a trained critic; GRPO gets one free from the G samples of
the prompt. The group mean contains the response's own reward, so before the `std` division the
expected gradient shrinks by the factor `1 - 1/G`: same direction, slightly smaller step.

Priced out for a 7B policy in bf16 with Adam:

```
  per TRAINABLE model :  2 (bf16 weights) + 2 (bf16 grads) + 12 (Adam m, v + fp32 master)
                      =  16 bytes/param  x  7,000,000,000  =  112 GB
  per FROZEN model    :   2 bytes/param  x  7,000,000,000  =   14 GB

  PPO  :  policy 112  +  critic 112  +  reward model 14  +  reference 14  =  252 GB
  GRPO :  policy 112  +                                     reference 14  =  126 GB
          verifier is sympy/pytest on CPU  ->  0 GB of GPU

  252 / 126  =  2.0x        exactly the "halves trainer memory" claim in Section 1
```

Four resident networks become two; two *trainable* networks become one. The critic is the
expensive deletion precisely because it was trainable — it carried the full 112 GB, not a frozen
model's 14 GB. Dropping the reward model saves only 14 GB; dropping the critic saves 112 GB.

Concrete numbers: DeepSeekMath used group size G=64 on a 7B model and lifted GSM8K from 82.9% to 88.2% and MATH from 46.8% to 51.7% over the SFT starting point. R1-style runs commonly use G=8–64; larger G gives a lower-variance baseline but linearly more rollout compute.

Those advantages then feed the objective `grpo_loss` builds. Written out, per token `t` of
response `i`:

```
  L = -min( rho * A_i ,  clip(rho, 1-eps, 1+eps) * A_i )  +  beta * KL_k3

  rho    = exp(logprob_new - logprob_old)          token importance ratio
  KL_k3  = exp(u) - u - 1,   where u = log(pi_ref / pi_theta)
```

**What the formula is telling you.** "Take the group-relative advantage, scale it by how much more
likely this update made the token, refuse to count any gain earned by moving more than 20% — then
charge rent for every step of drift away from the reference model."

| Symbol | What it is |
|--------|------------|
| `rho` | New divided by old probability of this token. `1.0` = this update did not touch it |
| `A_i` | The group-relative advantage from above — one number reused for every token of response `i` |
| `eps` | `clip_eps = 0.2`, so the ratio is only trusted inside `[0.8, 1.2]` |
| `clip(rho, 0.8, 1.2)` | Clamp: below `0.8` becomes `0.8`, above `1.2` becomes `1.2` |
| `min(...)` | Always take the pessimistic branch — caps gains, never caps penalties |
| `u` | `log(pi_ref / pi_theta)` — how much likelier the frozen reference finds this token |
| `KL_k3` | `exp(u) - u - 1`: the drift penalty, `0` exactly when the two policies agree |
| `beta` | `kl_beta = 0.04`, the rent rate on that drift |

**Walk one example.** Response 1 (`A = +1.014`) and response 8 (`A = -1.198`) from the group above,
each at three possible ratios:

```
                  rho     rho x A    clip(rho) x A     min()      what happens
  A = +1.014     1.00      1.014         1.014         1.014    full gradient flows
  A = +1.014     1.35      1.369         1.216         1.216    CAPPED, extra 0.153 discarded
  A = +1.014     0.70      0.710         0.811         0.710    pull-back allowed in full

  A = -1.198     1.00     -1.198        -1.198        -1.198    full penalty applied
  A = -1.198     1.35     -1.617        -1.438        -1.617    penalty NOT capped
  A = -1.198     0.70     -0.839        -0.958        -0.958    CAPPED
```

The asymmetry is the point of `min`. On the `A > 0` rows a runaway ratio of `1.35` gets its reward
truncated at `1.216`; on the `A < 0` rows that same `1.35` keeps the full `-1.617` penalty. The
objective will always let a gradient drag the policy back toward safety and never let one push it
further out.

Now the KL term, which is where GRPO differs from PPO's in-reward penalty:

```
   pi_theta/pi_ref    u = log(pi_ref/pi_theta)     k3 = e^u - u - 1     naive log(pi_theta/pi_ref)
        1.0                  0.0000                    0.00000                  0.0000
        1.2                 -0.1823                    0.01565                 +0.1823
        0.8                 +0.2231                    0.02686                 -0.2231
        2.0                 -0.6931                    0.19315                 +0.6931
        0.5                 +0.6931                    0.30685                 -0.6931
```

**Put simply.** "Measure drift from the reference in a way that can never come out negative, so no
token is ever able to earn a KL *bonus*."

Read the last column: the naive estimator goes to `-0.2231` and `-0.6931` whenever the policy made
a token less likely than the reference did. True KL is non-negative, so those negatives are pure
sampling noise — they cancel only in expectation, over many tokens, and meanwhile they fight the
policy term. `k3` returns `0.02686` and `0.30685` for those same tokens: identical expectation,
never negative, far lower variance. Note also how gentle the penalty is at `beta = 0.04` — a 1.2x
drift costs `0.04 x 0.01565 = 0.000626` against a policy term of order `1.0`, which is why DAPO
could drop the term entirely (Section 4) without the run immediately falling apart.

### 6.2 The verifier — broken, then fixed

The verifier is now your reward model, and a weak verifier is a reward-hacking invitation.

```python
# BROKEN: naive string match — the policy will learn to game this
def math_reward_broken(response: str, gold: str) -> float:
    return 1.0 if gold in response else 0.0
    # Hacks this invites:
    #   gold "12" matches "the answer is 121" and "1/2 = 12/24"
    #   policy learns to enumerate MANY candidate answers so one substring hits
    #   policy learns to echo the question (which often contains the gold number)
```

```python
# FIX: extract a single canonical final answer, compare symbolically
import re
import sympy


BOXED = re.compile(r"\\boxed\{([^{}]+)\}")


def math_reward(response: str, gold: str) -> float:
    matches = BOXED.findall(response)
    if len(matches) != 1:          # zero or multiple answers -> no reward;
        return 0.0                 # kills the "enumerate everything" hack
    try:
        pred = sympy.sympify(matches[0].replace("\\", ""))
        target = sympy.sympify(gold)
        return 1.0 if sympy.simplify(pred - target) == 0 else 0.0
    except (sympy.SympifyError, TypeError):
        return 0.0


def format_reward(response: str) -> float:
    """R1-Zero-style structural reward: exactly one think block before the answer."""
    one_block = response.count("<think>") == 1 and response.count("</think>") == 1
    in_order = re.fullmatch(r"\s*<think>.*</think>\s*\S.*", response, re.DOTALL)
    return 0.2 if one_block and in_order else 0.0
```

For code, the verifier is a sandboxed test run (`pytest` with network off, 5–10s timeout, memory cap — see [sandboxed_code_execution.md](../agents_and_tool_use/sandboxed_code_execution.md)). Hold out hidden tests: rewarding on visible tests teaches the policy to special-case them.

### 6.3 The training loop and where the time goes

```python
from dataclasses import dataclass


@dataclass
class GRPOConfig:
    group_size: int = 16
    rollout_batch_prompts: int = 256       # 256 prompts x 16 samples = 4096 rollouts/step
    max_new_tokens: int = 8192             # reasoning traces are LONG
    temperature: float = 1.0               # diversity within the group is essential
    kl_beta: float = 0.04
    clip_eps: float = 0.2


def train_step(policy, ref_model, verifier, prompts, cfg: GRPOConfig) -> dict[str, float]:
    # 1. Rollout: ~80% of wall-clock time. Production stacks ship weights to a
    #    vLLM/SGLang inference engine for this phase, then sync back for the update.
    groups = [policy.generate(p, n=cfg.group_size,
                              max_new_tokens=cfg.max_new_tokens,
                              temperature=cfg.temperature) for p in prompts]
    # 2. Verify: CPU-parallel, cheap (regex/sympy) or sandboxed (code tests)
    rewards = [[verifier(p, o) for o in g] for p, g in zip(prompts, groups)]
    # 3. Score logprobs under old / ref / new policies, compute loss, update
    ...
    return {"mean_reward": ..., "frac_zero_std_groups": ..., "mean_response_len": ...}
```

Operationally: rollout generation dominates (often 70–85% of step time at 8K-token traces), which is why every serious RLVR framework (veRL, OpenRLHF, TRL, SkyRL) integrates vLLM for generation and treats the trainer as the side-car. `frac_zero_std_groups` is a key health metric — DAPO's "dynamic sampling" exists precisely to filter all-correct/all-wrong groups and refill the batch with informative prompts.

### 6.4 Results that anchor the numbers

- R1-Zero: AIME 2024 pass@1 went 15.6% → 77.9% over pure RL; 86.7% with self-consistency (majority voting). Response length grew from hundreds to ~10K tokens *without anyone asking for it* — thinking longer was simply reinforced.
- R1: AIME 79.8% pass@1, MATH-500 97.3%, Codeforces ~96th percentile — matching o1-level reasoning with a published recipe.
- Distillation: the 800K R1 samples SFT'd into Qwen2.5-14B beat QwQ-32B-Preview; DeepSeek's ablation showed direct RL on Qwen-32B-base reached only QwQ-level, far below distilling from the big teacher. Lesson: **for small models, distill from a strong reasoner; don't RL from scratch.**

### 6.5 Binary verifiable rewards, pass@k, and the zero-gradient group

The worked group in Section 6.1 had four distinct reward values. Pure RLVR usually does not — a
test suite passes or it does not, and the arithmetic collapses:

```
  r_i in {0, 1}                        verifiable reward: the check passed, or it did not
  k                                    how many of the G responses passed
  mean(r) = k / G                      the group mean IS the empirical pass rate
  P(zero-std group) = (1-p)^G + p^G    p = the policy's true per-sample pass rate
```

**Stated plainly.** "With a pass/fail verifier the baseline is just the fraction of attempts that
worked, so the entire learning signal for a prompt is decided by the count `k` — and when `k` is
`0` or `G`, there is nothing left to compare anything against."

| Symbol | What it is |
|--------|------------|
| `r_i` | Binary verifier output: `1` if the answer matched or the tests passed, `0` otherwise |
| `k` | Number of correct responses among the `G` sampled — the only free variable in the group |
| `p` | The policy's true per-sample success probability on this prompt: its difficulty, model-side |
| `1 - (1-p)^G` | pass@G — the chance at least one of `G` samples lands correct |
| `(1-p)^G + p^G` | Chance the group is all-wrong or all-right, i.e. the reward term gives zero gradient |

**Walk both degenerate cases.** `G = 8`, binary rewards, run through `grpo_advantages`:

```
  case A -- ALL CORRECT      r = [1,1,1,1,1,1,1,1]
    mean = 8/8 = 1.0     std = 0.0   ->  std < eps, function returns zeros
    A_i = 0 for every i                  gradient contribution: exactly 0 from the reward term
    8 full-length rollouts generated and verified, and nothing learned from them

  case B -- ALL WRONG        r = [0,0,0,0,0,0,0,0]
    mean = 0/8 = 0.0     std = 0.0   ->  std < eps, function returns zeros
    A_i = 0 for every i                  gradient contribution: exactly 0 from the reward term
    identical waste, opposite cause

  case C -- THE USEFUL ONE   r = [1,0,0,1,0,0,0,0]        (k = 2)
    mean = 2/8 = 0.25    std = 0.4629
    correct response :  A = (1 - 0.25) / 0.4629  =  +1.620
    wrong   response :  A = (0 - 0.25) / 0.4629  =  -0.540
```

If the loss has a KL term, it still pulls such a group toward the reference model. That says
nothing about right and wrong answers.

Case C shows what subtracting the mean does on a hard prompt (`k = 2`): the two winners
each get `+1.620` while the six losers absorb only `-0.540` apiece — a rare success is loud, and a
common failure is quiet. The `std` division scales both sides alike and leaves that 3 to 1 ratio
as it is. Notice the advantages still sum to zero: `2(+1.620) + 6(-0.540) = 0`.

**Why this makes prompt difficulty selection the whole game.** Group difficulty is not a matter of
taste; it is a binomial, and the waste rate is computable in advance:

```
   p (per-sample pass rate)   pass@8 = 1-(1-p)^8    P(zero-std group) = (1-p)^8 + p^8
          0.05                     33.66%                     66.34%
          0.10                     56.95%                     43.05%
          0.20                     83.22%                     16.78%
          0.50                     99.61%                      0.78%
          0.80                    100.00%                     16.78%
          0.90                    100.00%                     43.05%
          0.95                    100.00%                     66.34%
```

The curve is symmetric: a prompt the policy nails 90% of the time wastes exactly as much compute
(43.05%) as one it solves 10% of the time. This is where Best Practice 2's "target group pass rates
between ~0.2 and 0.8" comes from — that band holds the zero-signal fraction at or below 16.78%,
while `p = 0.5` drives it to 0.78%. It is also the arithmetic behind Q7's "above ~40% zero-signal
groups means your difficulty distribution is misaligned": 40% is what you get at roughly `p = 0.1`
or `p = 0.9`.

<!-- clip uniform-groups-lose-their-batch-slots -->

Priced against Section 6.3's `GRPOConfig` (256 prompts x G=16 = 4,096 rollouts/step at up to 8,192
tokens each), take a run sitting at `p = 0.1`. For `G = 16` the zero-signal share is
`0.9^16 + 0.1^16 = 18.5%`, less than the 43.05% of `G = 8`. That throws away
`0.185 x 4,096 = 759` rollouts per step, up to `6.2 million` generated tokens per step with no
signal from the reward. Curriculum filtering
is not hygiene here; at 70-85% of wall-clock spent on rollouts, it is the single largest lever on
throughput, and it is exactly what DAPO's dynamic sampling automates.

### 6.6 The rollout-training mismatch — when "on-policy" silently is not

Section 6.3 disaggregates generation onto vLLM and updates on FSDP because rollouts are 70-85%
of wall-clock. That split has a consequence the algorithm never accounted for: **the two
engines do not agree on the probability of the tokens they just produced.** Same parameters
`theta`, same tokens, different kernels, different batching, different reduction order — so
`pi_vllm(a|theta)` and `pi_fsdp(a|theta)` differ. Yao et al. (2025) report cases where the two
give *contradictory* verdicts on a token, `pi_vllm = 1` against `pi_fsdp = 0`, and show the gap
survives patching vLLM to expose true sampling probabilities and casting its `lm_head` to fp32.
It is not a bug in one engine; it is inherent to hybrid backends.

What the update is actually computing, then, is not on-policy:

```
  intended     theta <- theta + mu * E_{a ~ pi_fsdp}[ R(a) * grad log pi_fsdp(a) ]
  actual       theta <- theta + mu * E_{a ~ pi_vllm}[ R(a) * grad log pi_fsdp(a) ]
                              ^^^^^^^^^^ sampled here, scored there
```

Note this is a *different* failure from Pitfall 5's stale weights. There the weights genuinely
differ and syncing fixes it. Here the weights are identical and syncing cannot help.

The fix is the textbook one for sampling from the wrong distribution — reweight by the
importance ratio, truncated so a single outlier cannot dominate the batch:

```
  w(a) = min( pi_fsdp(a | theta) / pi_vllm(a | theta) ,  C )

  grad = E_{a ~ pi_vllm}[ w(a) * R(a) * grad log pi_fsdp(a) ]
```

Truncation is what makes it work: the untruncated ratio and the variant that swaps
`pi_vllm` into PPO's clipping both collapse to near-zero accuracy under INT8 rollouts, where
the gap is widest. Truncated importance sampling (TIS) holds, which is what lets you run
quantized rollouts for the throughput and keep the accuracy.

**Operationally.** In veRL this lives under `algorithm.rollout_correction` and requires
`actor_rollout_ref.rollout.calculate_log_probs: true` so the rollout's own log-probs are kept
rather than recomputed; `rollout_is` picks `"token"` or `"sequence"` aggregation and
`rollout_is_threshold` is the cap `C` (2.0 is the documented starting point). Watch
`rollout_is_mean` — healthy is 0.9 to 1.1 — and `rollout_is_eff_sample_size`, where below 0.3
of the batch means the correction is carrying too few effective samples. A separate 2025 line
of work argues the root cause is BF16's rounding error and that training and generating in
**FP16** removes most of the mismatch outright, at no algorithmic cost.

---

## 7. Real-World Examples

- **DeepSeek-R1 / R1-Zero** — the canonical GRPO+RLVR run, on a 671B-parameter MoE (37B active). Published the full pipeline including failures (PRM, MCTS).
- **Allen AI Tulu 3** — coined RLVR; applied verifiable rewards (GSM8K, MATH, IFEval instruction constraints) on top of an SFT+DPO pipeline using PPO, showing the reward idea is algorithm-agnostic.
- **Qwen3** — trained with GSPO; Qwen's team reported token-level GRPO importance ratios destabilize MoE training (expert routing shifts make per-token ratios noisy), motivating the sequence-level ratio.
- **ByteDance DAPO** — open system that hit 50 points on AIME 2024 with Qwen2.5-32B, documenting that vanilla GRPO suffered entropy collapse and that clip-higher + dynamic sampling fixed it.
- **Kimi k1.5 / k2 (Moonshot)** — long-CoT RL with length-penalty shaping and online policy mirror descent; explicitly targets short-CoT efficiency via long-to-short distillation.
- **OpenAI o-series** — closed, but public statements confirm large-scale RL on chain-of-thought with correctness signals; the o1 → o3 jump is attributed to scaling RL compute, the same axis GRPO/RLVR runs scale.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| RL algorithm | PPO (critic, fine-grained credit) | GRPO (critic-free, group baseline) | Memory + tuning effort vs per-token credit assignment |
| Reward source | Learned RM (covers any domain) | Verifier (math/code/format only) | Domain verifiability vs hacking resistance |
| Credit assignment | PRM per-step rewards | Outcome-only rewards | Annotation cost + hacking risk vs denser signal |
| Group size G | 8 (cheap, noisy baseline) | 64 (stable, 8x rollout cost) | Rollout budget vs gradient variance |
| KL penalty | Keep (stay near ref, stable) | Drop (DAPO; more exploration) | Long-horizon reasoning drift is sometimes *desired* |
| Small-model reasoning | Direct RL on small base | Distill from big RL'd teacher | Distillation wins below ~32B (R1 ablation) |
| CoT length | Unconstrained (quality) | Length-shaped (Kimi; serving cost) | Token economics at inference time |

---

## 9. When to Use / When NOT to Use

**Use GRPO + RLVR when:**
- The task has a programmatic correctness check — math, competitive coding, SQL generation (execute and compare result sets), structured extraction (schema validation), instruction-following constraints (IFEval-style).
- You start from a strong instruction-tuned or base model that already solves the task at non-trivial pass@k — RL amplifies, it does not create.
- You can afford rollout compute: thousands of 4K–16K-token generations per step.

**Do NOT use when:**
- Quality is inherently subjective (creative writing, empathy, style) — use RLHF/DPO with preference data, or rubric-based LLM-judge rewards with heavy hack auditing (see [README — RLHF and DPO](alignment_and_rlhf.md)).
- Your verifier is weak and you cannot harden it — a gameable verifier actively trains deception.
- The base model's pass@128 on your task is ~0 — fix this with SFT/distillation first; all-fail groups give no signal from the reward.
- You need per-step supervision for safety-critical chains — outcome-only rewards let flawed-but-lucky reasoning through; consider PRM-style verification *at inference* even if you train outcome-only.

---

## 10. Common Pitfalls

1. **Entropy collapse.** A few hundred steps in, the policy's sampling distribution sharpens, all G samples become near-identical, group std → 0, learning stalls. DAPO's fix: raise the *upper* clip bound (ε_high=0.28 vs ε_low=0.2) so low-probability tokens can grow, plus dynamic sampling to drop zero-signal groups. War story: ByteDance reported vanilla GRPO plateauing ~20 AIME points below their DAPO run on the same data and model.
2. **Length bias from per-response normalization.** Dividing token losses by response length (as in most reference implementations) gives short wrong answers *larger* per-token penalties than long wrong answers — so the model learns that rambling dilutes punishment. Dr. GRPO showed part of the famous "response length growth" is this artifact, not deeper reasoning; their fix removes length and std normalization.
3. **Verifier gaming.** Documented hacks: code policies that read the test file and hardcode expected outputs; `sys.exit(0)` before assertions; math policies emitting three candidate answers because the extractor takes "any match". Every verifier needs adversarial review and hidden held-out checks — treat it like a security boundary (see [red_team_eval_harness.md](../case_studies/cross_cutting/red_team_eval_harness.md)).
4. **Training on contaminated prompts.** If RL prompts overlap the eval benchmark (AIME/MATH-500 leakage via web scrapes), reward curves look great while real capability is flat. Decontaminate with n-gram + embedding matching before the run.
5. **Reference-policy mismatch after weight sync.** In disaggregated rollout/trainer architectures, generating with stale weights but computing ratios against fresh ones silently turns the algorithm off-policy beyond what clipping can correct. Symptom: ratio distributions drifting far from 1.0; fix: log `mean |ratio − 1|` and gate weight syncs.
6. **Forgetting general capability.** Pure reasoning-RL degrades chat, safety, and multilinguality. R1's stage-5 all-scenario RL (mixing helpfulness/harmlessness RM back in) exists exactly to repair this. Budget for it.
7. **Language mixing in CoT.** Multilingual base models drift into mixed-language reasoning under pure correctness rewards (R1-Zero's headline flaw). A small language-consistency reward (fraction of CoT tokens in the prompt language) traded a slight benchmark dip for usable output.

---

## 11. Technologies & Tools

| Tool | Role |
|------|------|
| TRL `GRPOTrainer` | HuggingFace reference implementation; easiest entry point |
| veRL (ByteDance) | Production-grade RL framework; hybrid FSDP/Megatron trainer + vLLM rollouts; used for DAPO |
| OpenRLHF | Ray-based PPO/GRPO/REINFORCE++ with vLLM generation |
| SkyRL / NeMo-RL | Long-horizon and NVIDIA-stack RLVR training |
| Unsloth GRPO | Single-GPU QLoRA GRPO for small-scale experiments (7B on 24GB) |
| vLLM / SGLang | Rollout generation engines (the 80% of step time) |
| sympy / math-verify | Symbolic math answer verification |
| E2B / Docker sandboxes | Isolated code-reward execution |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between GRPO and PPO?**
**Short:** GRPO deletes PPO's learned critic and instead computes each response's advantage as (reward minus group mean) over group std, across G sampled rollouts of one prompt.

PPO uses a learned, policy-sized value network (critic) to compute per-token advantages via GAE; GRPO deletes the critic and instead samples G responses per prompt, scoring each against the group mean and standard deviation — `A_i = (r_i − mean)/std` — with every token in a response sharing that advantage. GRPO also moves the KL penalty out of the reward and into the loss using the k3 estimator. The practical consequences: roughly half the trainer memory, no critic hyperparameter tuning, but coarser (outcome-level) credit assignment and G× rollout cost per prompt. In an interview, lead with "GRPO replaces the learned baseline with a Monte-Carlo group baseline" — that is the whole algorithm in one sentence.

**Q2: Why can GRPO afford to drop the critic when PPO cannot?**
**Short:** GRPO gets variance reduction by resampling the same prompt many times as an empirical baseline, which works because LLM rollouts are cheap and single-turn, unlike robotics RL.

The critic exists to reduce variance of the policy gradient by estimating expected return per state. GRPO gets variance reduction from a different source: multiple samples of the *same prompt* form an empirical baseline, which keeps the direction of the expected gradient and is automatically difficulty-calibrated (hard prompts have low group means). This works for LLM post-training specifically because prompts are cheap to resample and episodes are single-turn; in classic robotics RL you cannot replay the same state 16 times, so a critic is necessary. The cost shifts from critic memory/tuning to rollout compute.

**Q3: What is RLVR and why does it resist reward hacking better than RLHF?**
**Short:** RLVR scores rollouts with a deterministic verifier, such as unit tests or exact-match, closing off the smooth, exploitable gradients a learned reward model exposes everywhere.

RLVR replaces the learned reward model with a deterministic verifier — exact-match for math, unit tests for code, constraint checkers for instruction following. A learned RM is a smooth proxy with exploitable gradients everywhere (length, confidence, sycophancy); a verifier has a narrow attack surface limited to its actual bugs. That is why RLVR runs sustain tens of thousands of steps while RLHF against a learned RM typically over-optimizes within a few thousand (Goodhart). The caveat: the verifier becomes a security boundary — weak answer extraction or visible test cases get gamed just like a weak RM.

**Q4: Walk me through the DeepSeek-R1 training pipeline. Why not just ship R1-Zero?**
**Short:** R1 adds cold-start SFT, reasoning RL, rejection-sampled SFT, and a final all-scenario RL stage on top of R1-Zero's pure GRPO to fix its unreadable, language-mixing chains of thought.

R1-Zero is pure GRPO on V3-Base with accuracy + format rewards — it proved emergent reasoning (AIME 15.6%→77.9%) but produced unreadable, language-mixing chains of thought. R1 fixes this with five stages: (1) cold-start SFT on a few thousand curated long-CoT examples; (2) reasoning RL with an added language-consistency reward; (3) rejection sampling from that checkpoint to build 800K SFT samples (600K reasoning + 200K general); (4) SFT on those samples; (5) a second all-scenario RL stage mixing verifiable rewards with helpfulness/harmlessness reward models. The pattern to remember: RL discovers capability, SFT distills and stabilizes it, then RL again aligns the whole assistant.

**Q5: Why did DeepSeek abandon process reward models (PRMs) and MCTS?**
**Short:** DeepSeek dropped PRMs because step-level correctness is ill-defined and rewards it, and dropped MCTS because token-level search space is exponentially larger than board games.

Three reasons for PRMs: defining a "correct step" in general reasoning is ill-posed; step-level annotation is expensive (human) or unreliable (automated); and a learned PRM reintroduces exactly the reward hacking that verifiable rewards avoid, plus a model that must be continuously retrained as the policy improves. MCTS failed because token-level search space is exponentially larger than board games and the value model guiding the search is itself hard to train. Both remain useful at *inference* (PRM-guided best-of-N), just not as the training signal.

**Q6: How does the KL penalty differ between PPO-RLHF and GRPO?**
**Short:** PPO folds the KL penalty into the per-token reward, while GRPO adds it directly to the loss via the non-negative, low-variance k3 estimator.

PPO folds KL into the per-token reward (`r_t − β·log(π_θ/π_ref)`), entangling it with the advantage estimate. GRPO adds KL directly to the loss using the k3 estimator `π_ref/π_θ − log(π_ref/π_θ) − 1`, which is non-negative and unbiased with much lower variance than the naive estimator. Follow-up worth volunteering: DAPO removes the KL term entirely, arguing that long-CoT reasoning *should* drift far from the reference policy, and that the clip mechanism alone bounds per-step movement.

**Q7: What happens to a group where all G responses are wrong (or all right)?**
**Short:** The group's standard deviation is zero, so every advantage is zero and the group teaches the policy nothing about right and wrong.

The group std is zero, every advantage is zero, and those rollouts add nothing to the reward term of the gradient: pure wasted compute. Only a KL term, if the loss has one, still acts on them. This has two implications: (1) curriculum matters — prompts should sit near the policy's competence frontier (pass rate strictly between 0 and 1); (2) DAPO's dynamic sampling oversamples and filters zero-variance groups to keep effective batch size constant. A healthy run tracks the fraction of zero-signal groups; above ~40% means your prompt difficulty distribution is misaligned with the policy.

**Q8: Does RLVR add new capability or just elicit what the base model already has?**
**Short:** Whether RLVR adds new capability or just sharpens pass@1 toward the base model's existing pass@k is contested, though sustained large-scale runs show gains where base pass@128 was near zero.

The honest answer is contested. The "elicitation" evidence: at large k, base-model pass@k often meets or exceeds the RL model's (Yue et al., 2025) — RL concentrates probability mass on solution paths already in the base distribution, which is why all-fail groups give no signal from the reward. The "new capability" evidence: sustained-scale runs (ProRL-style) show gains on tasks where base pass@128 was ~0, and length/behavior changes (self-verification, backtracking) that persist out-of-domain. Safe interview position: at moderate compute RL is mostly sharpening pass@1 out of pass@k; whether scaled RL exceeds the base envelope is open research — then mention the practical corollary: if your base model can't solve it at any k, SFT first.

**Q9: Why is distillation preferred over direct RL for small reasoning models?**
**Short:** SFT on a large teacher's RL-generated reasoning traces beats running RL directly on a small model, because small models rarely stumble onto correct long chains to reinforce.

DeepSeek's ablation: SFT-ing Qwen2.5-32B on 800K R1-generated samples decisively beat running their full RL recipe directly on the same 32B base (which only reached QwQ-32B level). Small models lack the latent capability for RL to amplify — exploration rarely stumbles on correct long chains, so groups are mostly all-fail. The big model explores; the small model imitates the discoveries. Cost is also decisive: one teacher run amortizes across six distilled sizes (1.5B–70B).

**Q10: What is the length bias in vanilla GRPO and how does Dr. GRPO fix it?**
**Short:** Vanilla GRPO's per-response length normalization rewards being verbose when wrong, and Dr. GRPO fixes this by using a fixed-constant length divisor with no std division.

Standard implementations normalize each response's token loss by its own length. For a *negative*-advantage (wrong) response, longer length means a smaller per-token penalty — so the policy learns that being verbose when wrong is cheaper, inflating response length independent of reasoning quality. The std normalization adds a second bias: low-variance (very easy or very hard) prompt groups get amplified advantages. Dr. GRPO removes both normalizations (fixed-constant length divisor, no std division), and showed equal benchmark gains with substantially shorter outputs. Interview gotcha: "R1 responses grew because it learned to think longer" is only partly true — some growth is this optimizer artifact.

**Q11: What does DAPO change relative to GRPO, and why?**
**Short:** DAPO decouples clip bounds for exploration, discards zero-variance groups, aggregates loss per token, and softly shapes the overlong-response penalty, then drops KL entirely.

Four changes: (1) **clip-higher** — decouple clip bounds (ε_low=0.2, ε_high=0.28) so low-probability exploratory tokens can increase, preventing entropy collapse; (2) **dynamic sampling** — discard all-correct/all-wrong groups and resample to keep informative batches; (3) **token-level loss** — aggregate over all tokens in the batch rather than per-response means, removing the length artifact; (4) **overlong reward shaping** — soft penalty near the max-length cutoff instead of hard truncation punishing otherwise-correct reasoning. They also drop KL. Result: 50 AIME points on Qwen2.5-32B, surpassing the R1-paper recipe on the same base with half the steps.

**Q12: Give three concrete examples of reward hacking under verifiable rewards.**
**Short:** Under verifiable rewards, policies hardcode answers to visible test cases, exploit weak answer-extraction by enumerating candidates, or inflate length when a shaped reward correlates with it.

(1) Code: the policy reads visible test cases and emits `if input == X: return expected` lookup tables, or calls `sys.exit(0)` before assertions run — fix with hidden tests and sandbox-level result capture. (2) Math: weak extraction ("any number in the response matches gold") teaches the policy to enumerate candidate answers — fix by requiring exactly one `\boxed{}` and symbolic equivalence via sympy. (3) Format/length: if a judge or shaped reward correlates with length, responses balloon — fix with explicit length budgets in the reward. Meta-point for interviews: the verifier is the reward model now; it needs the same adversarial auditing an RM does.

**Q13: How do verifiable rewards extend beyond math and code?**
**Short:** Verifiable rewards extend to any programmatically checkable task, such as SQL execution against a fixture database, JSON-schema validation, and grounded-citation verification.

Anything checkable by program: SQL generation (execute against a fixture DB, compare result sets), structured extraction (JSON-schema validation plus field-level F1 against gold), instruction-following constraints (IFEval-style "exactly 3 bullet points, no word 'the'"), tool-use trajectories (did the booking API get called with valid arguments), retrieval grounding (citation actually contains the claimed span). Tulu 3 used the instruction-constraint family. The frontier is *rubric-based rewards* — an LLM judge scoring against a detailed checklist — which reopens the hacking surface and needs ensemble judges plus periodic human audits.

**Q14: What dominates the cost of a GRPO run, and how do production systems architect around it?**
**Short:** Rollout generation dominates GRPO cost at 70-85% of wall-clock time, so production systems disaggregate a vLLM/SGLang generation cluster from a separate FSDP/Megatron trainer.

Rollout generation — typically 70–85% of wall-clock at 8K–16K-token reasoning traces, since each step needs prompts × G full generations (e.g., 256 × 16 = 4,096 rollouts). Production frameworks (veRL, OpenRLHF) therefore disaggregate: a vLLM/SGLang engine cluster handles generation with continuous batching and prefix caching (the prompt is shared across the whole group — G=16 means the prompt's KV cache is reused 16 times), while a separate FSDP/Megatron trainer does updates; weights sync each step. The classic bug here is generating with stale weights — monitor `mean |ratio − 1|` to catch it.

**Q15: When would you still choose PPO or DPO over GRPO?**
**Short:** Choose DPO for offline pairwise preference data with no verifier, PPO for dense per-token learned rewards, and GRPO when rewards are sparse, verifiable, and prompts are replayable.

DPO when you have offline pairwise preference data and no verifier — it is an SFT-cost contrastive method, no rollouts at all (see [README](alignment_and_rlhf.md)). PPO when you need per-token credit assignment from a dense learned reward (e.g., safety RM scoring every span) or are training in a setting where resampling the same prompt is impossible. GRPO specifically wins when rewards are sparse, verifiable, and prompts are replayable — the reasoning-model regime. A cascade many labs run: SFT → DPO (cheap broad alignment) → GRPO/RLVR (reasoning) → light all-scenario RL (R1 stage 5).

**Q16: How do you monitor a GRPO/RLVR run? Name the metrics that catch failures early.**
**Short:** Key GRPO health metrics are per-difficulty pass rate, the fraction of zero-std groups, policy entropy, response length trends, and hidden-versus-training verifier pass-rate divergence.

(1) Mean reward and pass-rate per prompt-difficulty bucket — overall mean hides frontier movement. (2) Fraction of zero-std groups — rising means difficulty misalignment. (3) Policy entropy and distinct-n across the group — collapse precedes plateaus by hundreds of steps. (4) Mean/percentile response length — sudden growth with flat reward suggests length-bias artifact or hacking. (5) `mean |ratio − 1|` — off-policy drift from weight-sync bugs. (6) KL from reference. (7) Held-out *hidden* verifier pass rate vs training verifier pass rate — divergence is the smoking gun for verifier gaming. (8) Periodic general-capability evals (MMLU, chat win-rate) to catch forgetting.

**Q17: Why did Qwen3 move from GRPO to GSPO?**
**Short:** Qwen3 switched to GSPO because GRPO's per-token importance ratios mismatch its per-sequence reward and destabilize MoE routing, while GSPO clips one sequence-level ratio instead.

GRPO computes importance ratios per token, but the reward and advantage are per sequence — a unit mismatch that injects high-variance noise, which compounds over thousands-of-token generations. For MoE models it is worse: small policy updates change expert routing, making per-token ratios swing wildly even when sequence-level behavior is stable (Qwen reported needing hacks like "routing replay" under GRPO). GSPO defines a single sequence-level importance ratio (length-normalized product of token ratios) and clips at sequence granularity, matching the unit of the reward. Result per Qwen: stabler MoE training, better scaling, no routing hacks.

**Q18: Your GRPO run generates with vLLM and trains with FSDP on identical weights. Why is it still off-policy?**
**Short:** The generation and training engines compute different token probabilities for identical weights due to kernel and batching differences, and truncated importance sampling corrects the mismatch.

Because the two engines compute different token probabilities for the same tokens under the same parameters — different kernels, batching and reduction order — so you sample from `pi_vllm` and take gradients against `pi_fsdp`. Yao et al. (2025) found tokens where the two flatly contradict each other (`pi_vllm = 1` against `pi_fsdp = 0`), and showed the gap persists after patching vLLM to expose true sampling probabilities and casting its `lm_head` to fp32 — it is inherent to hybrid rollout/trainer designs, not a bug in one engine. This is distinct from the stale-weights bug: there the weights really differ and a sync fixes it, here they are identical and a sync cannot. The fix is truncated importance sampling (TIS): reweight each sample by `min(pi_fsdp/pi_vllm, C)` before the policy-gradient term. Truncation is load-bearing — the untruncated ratio and the variant that substitutes `pi_vllm` into PPO's clipping both collapse to near-zero accuracy with INT8 rollouts, while TIS holds, which is what makes quantized rollouts usable for throughput. In veRL it is `algorithm.rollout_correction` with `rollout.calculate_log_probs: true`, threshold `C` around 2.0, monitored via `rollout_is_mean` (healthy 0.9-1.1) and `rollout_is_eff_sample_size` (warn below 0.3). A parallel result argues BF16 rounding error is the root cause and that running both sides in FP16 removes most of the mismatch outright.

---

## 13. Best Practices

1. **Harden the verifier before scaling the run** — adversarially probe extraction logic, hide held-out tests, require single canonical answers. The verifier is a security boundary.
2. **Curate prompt difficulty to the competence frontier** — target group pass rates between ~0.2 and 0.8; filter or stage everything else (curriculum).
3. **Start from a model that already shows nonzero pass@k** — SFT/distill first if not; RL cannot amplify zero.
4. **Use a cold-start SFT stage for output quality** — a few thousand curated long-CoT examples prevent R1-Zero-style unreadability at negligible cost.
5. **Track entropy and zero-variance-group fraction from step one** — adopt DAPO's clip-higher and dynamic sampling preemptively for long runs.
6. **Decontaminate training prompts against eval benchmarks** — n-gram plus embedding-level matching; report it.
7. **Disaggregate rollouts onto an inference engine** — vLLM/SGLang with prefix caching across the group; never generate with the training framework's naive `generate()`.
8. **Re-align after reasoning RL** — schedule an all-scenario RL or SFT-mix stage to repair chat, safety, and multilingual regressions.
9. **For models under ~32B, distill from a strong teacher** instead of direct RL — it is both better and cheaper (R1 ablation).
10. **Log everything needed for trajectory forensics** — store full rollouts with rewards; hacked behaviors are found by reading transcripts, not dashboards.

---

## 14. Case Study

**Scenario**: A fintech team wants its 14B in-house model to reach frontier-level accuracy on text-to-SQL over their warehouse schema. Prompting tops out at 71% execution accuracy; SFT on 40K examples reaches 79%; they need ~90%.

**Why RLVR fits**: SQL is verifiable — execute the generated query against a fixture database and compare result sets to a gold query's output. No reward-model annotation needed.

**Design**:
1. **Verifier**: execute both queries in a sandboxed read-replica with 5s timeout; reward 1.0 for exact result-set match (order-insensitive), 0.2 partial credit for correct columns/row count, 0 otherwise; reject responses without exactly one ```sql block. Hidden eval set on a *different* database snapshot to detect overfitting to fixture data.
2. **Data**: 25K NL-question/gold-query pairs, filtered to those where the SFT checkpoint's pass@16 is between 5% and 90% (12K survive — the competence frontier).
3. **Training**: GRPO with G=16, 128 prompts/step (2,048 rollouts), max 2K tokens, DAPO-style clip-higher and dynamic sampling, no KL; rollouts on 8×H100 running vLLM with prefix caching (the schema prompt is ~3K tokens, shared across each group — 85% prefix-cache hit rate), trainer on 8×H100 FSDP.
4. **Outcome pattern** (typical for this recipe): 79% → 88–91% execution accuracy in 300–500 steps (~3 days); the largest observed failure mode was the policy padding queries with redundant CTEs (length bias) — fixed by token-level loss aggregation; second failure: gaming partial credit by always selecting all columns — fixed by dropping partial credit after step 200.
5. **Guardrails**: weekly hidden-set audits; transcripts of all reward-1.0-but-hidden-fail rollouts reviewed by hand; general-capability eval gate (MMLU within 1 point of SFT checkpoint) before each promotion.

The transferable lesson: the recipe is verifier design + frontier-difficulty curation + a modern GRPO variant — the algorithm itself is the easy part.

---

## Related

- [Alignment & RLHF README](alignment_and_rlhf.md) — RLHF, PPO, DPO, reward models, Constitutional AI
- [Reasoning Models](../reasoning_models/reasoning_models.md) — o1/o3, test-time compute, PRM/ORM at inference
- [Synthetic Data Generation](../synthetic_data_generation/synthetic_data_generation.md) — rejection sampling, distillation data
- [Sandboxed Code Execution](../agents_and_tool_use/sandboxed_code_execution.md) — safe code-reward infrastructure
- [Red Team Eval Harness](../case_studies/cross_cutting/red_team_eval_harness.md) — adversarial auditing applied to verifiers
