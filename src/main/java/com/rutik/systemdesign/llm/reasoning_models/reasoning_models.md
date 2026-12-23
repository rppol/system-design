# Reasoning Models

## Deep Dive Files

| File | Topic |
|------|-------|
| [latent_and_looped_reasoning.md](latent_and_looped_reasoning.md) | Reasoning in depth instead of tokens: looped and recurrent-depth transformers (Huginn, Ouro), Coconut, pause and filler tokens, Quiet-STaR, implicit CoT, HRM and TRM, KV-cache and batching effects, monitorability |

---

## 1. Concept Overview

Reasoning models are LLMs that spend significantly more computation at inference time by generating extended internal "thinking" before producing a final answer. Unlike standard LLMs that generate the next token as fast as possible, reasoning models simulate deliberate, step-by-step thinking — exploring multiple approaches, self-correcting errors, and verifying answers before committing.

The key insight: **more test-time compute = better answers**, at least for tasks with verifiable solutions (math, code, logic). OpenAI's o1 demonstrated that spending 10-100× more tokens on "thinking" could solve problems that GPT-4 routinely failed on. This sparked a new scaling paradigm — not just training more, but thinking more at inference time.

---

## 2. Intuition

> **One-line analogy**: Reasoning models are like a student who thinks through a problem carefully before answering, versus one who blurts out the first thing that comes to mind.

**Mental model**: Standard LLMs generate tokens as fast as possible — the next token is predicted from the current context. Reasoning models (o1, DeepSeek-R1) generate a long "thinking" sequence first, exploring multiple approaches, backtracking when something doesn't work, verifying intermediate steps. This extended thinking is like scratch paper — the model works through the problem before committing to an answer. More thinking tokens = better answers on hard problems.

**Why it matters**: Reasoning models solved problems that stumped standard LLMs — olympiad math, complex code, multi-step logic. They represent a new scaling axis: instead of training bigger models, spend more compute at inference time. This shifts costs from training to inference, and enables dynamic compute allocation (spend more thinking time on harder problems).

**Key insight**: Test-time compute scaling ("thinking more") is a fundamentally different and complementary axis to pre-training scale ("training more") — both improve performance, but in different regimes and on different problem types.

---

## 3. Core Principles

- **Test-time compute scaling**: Performance scales with inference-time compute (thinking tokens), analogous to how training-time scaling improves base models.
- **Chains of thought are emergent but trainable**: Base models exhibit CoT; reasoning models are explicitly trained to use extended CoT as a first-class capability.
- **Process reward models (PRM)**: Score intermediate reasoning steps, not just final answers — enables training models to reason correctly, not just reach correct conclusions by any path.
- **Reinforcement learning on verifiable tasks**: Math and code provide ground truth for RL training — the model can be trained to reason without human labeling of the thinking process.
- **Exploration vs. exploitation**: During training, models explore diverse reasoning paths; during inference, they search for high-reward paths.

---

## 4. Types / Strategies

### 4.1 OpenAI GPT-6 and GPT-5.6 Reasoning Series

OpenAI's reasoning line is the GPT-6 family: `gpt-6-astra` (2026-09-03, $10/$50 per 1M), `gpt-6-sol` and `gpt-6-luna` (2026-09-22; $2/$10 and $0.10/$0.50), and `gpt-6.1-sol` (2026-09-29, $2/$10). The GPT-5.6 series is still served: `gpt-5.6-sol` ($4/$20, a promotional price through at least 2026-11-21), `gpt-5.6-terra` ($2/$12) and `gpt-5.6-luna` ($0.20/$1.20). Each runs a hidden "thinking" phase before responding, and you set depth with `reasoning.effort` rather than a raw token budget. GPT-6 models take `low`, `medium`, `high`, `xhigh` and `max`; `gpt-6-sol` and `gpt-6-luna` also take `none` (their default is `medium`), and `gpt-6-astra` does not, so every Astra call pays for some reasoning. `gpt-6-astra` adds three controls for long-running work: effort can change mid-conversation while the cached prompt prefix survives, async tool calling lets the model keep working while your application runs a tool, and mid-turn steering accepts extra instructions over WebSockets while a response is in progress. The benchmark figures quoted below and in Section 7 come from the o1/o3 generation that first demonstrated test-time-compute scaling; they are the published record of that result, while the tiers above are what you build on. The o-series itself is leaving the API: `o1` and `o3-mini` shut down on 2026-10-23, and `o3` and `o3-pro` shut down on 2026-12-11, with `gpt-6.1-sol` as the named replacement.

```
User: Prove that √2 is irrational.

[Thinking - internal, not shown to user]:
  I'll use proof by contradiction.
  Assume √2 = p/q where p, q are coprime integers.
  Then 2 = p²/q², so p² = 2q².
  This means p² is even, therefore p is even.
  Let p = 2k. Then 4k² = 2q², so q² = 2k².
  This means q² is even, therefore q is even.
  But p and q can't both be even if they're coprime. Contradiction!
  [The thinking continues, exploring edge cases, verifying each step]

Response: We can prove √2 is irrational by contradiction...
```

**Key properties:**
- Thinking tokens consume context window but are hidden from user
- Thinking can be "extended" — allocate more compute for harder problems
- Performs dramatically better on competition math (AIME), PhD-level science (GPQA), competitive programming

**o1 vs o3 performance (AIME 2024):**

```mermaid
xychart-beta
    title "AIME 2024 accuracy"
    x-axis ["GPT-4o", "o1", "o3"]
    y-axis "Accuracy (%)" 0 --> 100
    bar [12, 74, 96.7]
```

Read the split and scaffold before the number. GPT-4o's 12% and o1's 74% are both **single-sample pass@1** on AIME 2024, from OpenAI's "Learning to Reason with LLMs" (Sept 2024) — the same post reports o1 at 83% with consensus over 64 samples and 93% when re-ranking 1,000 samples, so "o1 scores 74 or 83 or 93" are three different scaffolds, not three measurements. o3's 96.7% is from the December 2024 *preview* announcement; the o3 that actually shipped in April 2025 scored **91.6% on AIME 2024 without tools**. The jump from GPT-4o comes from test-time thinking rather than model scale, but no public figure exists for "expert human competitors" on AIME as a percentage, so do not quote one.

### 4.2 DeepSeek-R1

Open-weights reasoning model (2025). Two artefacts, and conflating them is the
most common error in write-ups of this paper:

```
DeepSeek-R1-Zero — the pure-RL one, no SFT at all:
  GRPO (Group Relative Policy Optimization) with rule-based rewards only:
    - Accuracy reward: is the final answer correct (math answer / code tests)
    - Format reward: was the <think>...</think><answer>...</answer> structure used
  The paper does not publish numeric reward magnitudes for these terms.
  No human-labeled reasoning data, no reward model, no MCTS.

What emerged in R1-Zero:
  - Model spontaneously developed "aha moments" (self-correction)
  - Extended chain-of-thought
  - Reflection and verification behaviors
  Also emerged: poor readability and language mixing — the reason R1 exists.

DeepSeek-R1 — the shipped model, a FOUR-stage pipeline, not pure RL:
  1. Cold-start SFT on a few thousand curated, readable CoT examples
  2. Reasoning-oriented RL (GRPO; accuracy + format + language-consistency reward)
  3. Rejection sampling from that checkpoint (~600k reasoning samples kept)
     mixed with non-reasoning data (~800k total) -> SFT again
  4. All-scenario RL: rule-based rewards for reasoning plus model-based
     preference rewards for helpfulness and harmlessness
```

DeepSeek-R1 performance: comparable to o1 on many benchmarks.
Impact: R1-Zero proved that reasoning behaviours can emerge from pure RL with no
supervised reasoning data; R1 showed that a small SFT cold start plus more RL
stages is what makes that usable.
For PPO vs GRPO fundamentals and reward-model training, see [Alignment & RLHF](../alignment_and_rlhf/alignment_and_rlhf.md).

### 4.3 Process Reward Models (PRM)

Score each reasoning step rather than just the final answer:

```
Standard reward (ORM — Outcome Reward Model):
  Full solution → correct/incorrect → reward

Process reward (PRM):
  Step 1: Assume p/q is rational... → reward +0.3
  Step 2: p² = 2q²... → reward +0.4
  Step 3: Therefore p is even... → reward +0.4
  Step 4: [wrong step] → reward -0.2
  ...
  Final score: sum of step rewards

Benefits:
  - Trains model to reason correctly, not just reach right answer by luck
  - Enables MCTS (Monte Carlo Tree Search) over reasoning steps
  - Filters high-quality reasoning chains for training data
```

**The idea behind it.** "An ORM asks *did you land on the right answer*; a PRM asks *was every step you took a good one* — and then you have to decide how to squash those step scores into one number."

That last decision is the load-bearing one and it is almost never stated. The same PRM, with the same step scores, will rank candidate chains in a *different order* depending on whether you aggregate by sum, mean, min, product, or last step. Picking the aggregator is picking what you believe about reasoning.

| Symbol | What it is |
|--------|------------|
| `s_t` | The PRM's score for reasoning step `t`. Here: `+0.3, +0.4, +0.4, -0.2` |
| `T` | How many steps the chain has. Four, in the block above |
| `sum(s_t)` | Total credit. Long good chains beat short good chains |
| `mean(s_t)` | Average step quality. Length-neutral |
| `min(s_t)` | The weakest link. One bad step condemns the chain |
| `prod(p_t)` | Chance *every* step is right, if steps are independent |
| `s_T` | The last step's score only. Cheapest to compute, blindest |

**Walk one example.** Chain A is the four-step proof scored in the block above; chain B is a duller chain that never blunders:

```
                    step 1   step 2   step 3   step 4    sum    mean     min    last
  chain A            +0.30    +0.40    +0.40    -0.20   0.90   0.225   -0.20   -0.20
  chain B            +0.20    +0.20    +0.25    +0.20   0.85   0.213   +0.20   +0.20

  sum:    0.90 > 0.85   -> picks A
  mean:  0.225 > 0.213  -> picks A
  min:   -0.20 < +0.20  -> picks B
  last:  -0.20 < +0.20  -> picks B
```

Same PRM, same two chains, and the aggregator flips the winner. Chain A does better *work* for three steps and then breaks; chain B plods but never breaks. `sum` and `mean` forgive the break because three good steps outvote one bad one. `min` and `last` refuse to.

**Why `min` and `product` exist.** In math and code a proof is only as good as its worst step — a single invalid inference makes the whole chain worthless no matter how elegant the other steps were. Averaging destroys exactly that information, so a mean-aggregated PRM happily promotes a chain with one fatal error over a chain with none. `product` says the same thing in probability form: if the PRM's step scores are read as per-step correctness probabilities, then

```
  4 steps at p = 0.90 each  ->  0.90^4 = 0.6561    <- chain-level correctness
  4 steps at p = 0.95 each  ->  0.95^4 = 0.8145
  3 steps at 0.95, 1 at 0.50 ->  0.95^3 x 0.50 = 0.4287   <- one weak step dominates
```

The 0.4287 row is the point: the product collapses toward the weakest factor, which is the behaviour you want from a verifier. Drop `min`/`product` in favour of `mean` and you get the classic PRM failure mode — best-of-N reranking that confidently selects chains containing one silent invalid step, precisely the chains an ORM would have caught.

**Where the step labels come from.** Everything above assumes you *have* a PRM. Training one is the
harder half, because a PRM needs a label per reasoning step and nothing in a normal dataset carries
one. There are two established routes, and they fail in opposite directions.

```
Human step annotation  ——  Lightman et al. 2023, "Let's Verify Step by Step"
  Annotators label every step of a model-generated solution as
  positive / negative / neutral. Released as PRM800K: ~800k step
  labels over MATH problems.
  Finding: process supervision beats outcome supervision on MATH,
  even holding the generator fixed.
  Cost: human hours per step. Does not scale past one dataset.

Monte-Carlo auto-annotation  ——  Math-Shepherd (Wang et al., arXiv 2312.08935)
  No annotators at all. A "completer" policy takes the question plus
  the first t steps as a prefix, samples k independent rollouts from
  that point, and compares each rollout's final answer to the gold one.
  Step t's label = the fraction of those k rollouts that landed correct.
  Quality check: 160 auto-labels hand-graded at 86% agreement.
  Result: Mistral-7B  GSM8K 77.9% -> 84.1%,  MATH 28.6% -> 33.0%,
  beating PPO trained against an ORM on the same setup.
```

**The gotcha that decides whether you can use MC labels at all.** A Monte-Carlo label is a *value
estimate* — "how often does this prefix reach the right answer" — not a *correctness judgement*.
Those come apart in both directions. A step that is logically invalid but easy to recover from
scores high, because the completer routes around it. A step that is perfectly valid but leads into
a genuinely hard remainder scores low, because the completer fails downstream for reasons that have
nothing to do with step t. So an MC-trained PRM learns *promise*, and a human-trained PRM learns
*validity*. If your downstream use is search guidance (MCTS, beam pruning) promise is exactly what
you want; if it is verification — proving a chain contains no invalid inference — promise is the
wrong signal and the `min` aggregator above will not save you.

MC annotation also requires a **verifiable gold answer**, which is why every PRM result in the
literature is on math and code and almost none on open-ended reasoning.

**Budget the annotation before you commit to it.** The rollout cost is multiplicative:

```
  k rollouts/step  x  T steps/solution  x  N problems  =  total completer generations

  k=8, T=6, N=50,000   ->  2,400,000 generations
  k=4, T=6, N=50,000   ->  1,200,000 generations   <- halving k halves the bill
```

Small `k` makes each label noisy (with `k=4` a step's label can only take five distinct values);
large `k` makes the dataset unaffordable. The usual compromise is a small `k` over many problems
rather than a large `k` over few, because PRM training tolerates label noise better than it
tolerates narrow coverage.

### 4.4 Self-Consistency

Generate multiple reasoning chains and vote:

```
Problem: "Train A leaves at 9am at 60mph. Train B leaves at 10am at 80mph.
         When do they meet (same starting point, toward each other, 200 miles apart)?"

Generate N=10 chains with temperature=0.8:
  Chain 1: 10:30am ✓
  Chain 2: 10:15am ✗
  Chain 3: 10:30am ✓
  Chain 4: 10:30am ✓
  Chain 5: 10:45am ✗
  ...
  Majority: 10:30am (7/10)

Final answer: 10:30am

Improves accuracy by 5-15% on reasoning tasks
Useful when you can't afford a full reasoning model but need better reliability
```

**Stated plainly.** "If the model is right more often than it is wrong in any *one* particular way, then sampling it many times and taking the most common answer is right more often than any single sample."

The condition hidden in that sentence is everything. Voting does not make the model smarter — it only cancels *noise*. It cancels nothing at all when the model is wrong the same way every time, and it actively hurts when the model is wrong more often than it is right.

| Symbol | What it is |
|--------|------------|
| `p` | Single-chain accuracy. The chance one sampled chain lands on the right answer |
| `N` | How many chains you sample. The block above uses `N = 10` |
| `k` | How many of those `N` chains happened to be correct |
| `C(N,k)` | The number of ways to pick which `k` of the `N` chains were the correct ones |
| `p^k` | Chance those `k` specific chains are all correct |
| `(1-p)^(N-k)` | Chance the other `N-k` chains are all wrong |
| `P(vote)` | `sum over k > N/2 of C(N,k) x p^k x (1-p)^(N-k)` — chance the majority is correct |

**Walk one example.** The block above shows 7 of 10 chains agreeing. With `p = 0.60` and `N = 10`, the majority is correct whenever at least 6 chains are correct:

```
  k     C(10,k)    p^k        (1-p)^(10-k)     term
  6         210    0.046656       0.025600    0.2508
  7         120    0.027994       0.064000    0.2150
  8          45    0.016796       0.160000    0.1209
  9          10    0.010078       0.400000    0.0403
 10           1    0.006047       1.000000    0.0060
                                             ------
                              P(vote correct) 0.6331
```

So `0.600 -> 0.633` — a 3.3-point gain, not a miracle. Now sweep `p` and `N` and the shape of the whole technique falls out:

```
    p      N       P(vote)     delta        what is happening
  0.40    10        0.166      -23.4   voting AMPLIFIES the error; below 50% it hurts
  0.60    10        0.633       +3.3   real but small; the module's low end
  0.80    10        0.967      +16.7   the sweet spot the 5-15% claim comes from
  0.60    40        0.870      +27.0   more chains buy a lot while p is mid-range
  0.80    40        0.99998    +20.0   saturated; N=10 already captured the gain
```

**Where it saturates, and why.** Each extra chain shrinks the error, but it shrinks a quantity that is already small — going `N = 10 -> 40` at `p = 0.80` moves accuracy from 96.7% to 99.998%, buying 3.3 points for 4x the cost, while the same jump at `p = 0.60` buys 23.7 points. The cost is linear in `N`; the benefit decays exponentially. That is the whole reason the rule of thumb is "worth it between 40% and 80% single-chain accuracy" — above it there is nothing left to win, and below 50% the majority is voting for the *wrong* answer.

**Why the `p < 0.5` row is worse than useless.** With `p = 0.40` a single sample is right 40% of the time, but the majority of ten samples is right only 16.6% of the time. Voting is a *sharpening* operator: it drives the outcome toward whatever the model believes most often, so when the model's favourite answer is wrong, voting removes the lucky correct samples that would otherwise have shown up. In production this is the trap — self-consistency reports look great on easy benchmarks and silently degrade the hardest slice of traffic, the exact slice you deployed it for.

**One caveat that makes real numbers better than these.** The table assumes every wrong chain agrees on the *same* wrong answer, which is the pessimistic case. In practice wrong chains scatter across many different wrong answers (10:15am, 10:45am, ... in the block above), so the correct answer only needs a *plurality*, not a majority — the effective threshold drops well below `N/2` and observed gains beat this arithmetic. The table is the floor, not the forecast.

### 4.5 Tree of Thought (ToT)

Explicitly maintain a tree of reasoning paths; evaluate and prune:

```
Problem: Design a system that handles 1M requests/sec

Tree:
  Root: Initial approaches
  |-- Branch 1: Horizontal scaling
  |   |-- Leaf 1a: Auto-scaling groups → Evaluate: feasible but needs LB
  |   |-- Leaf 1b: Kubernetes + HPA → Evaluate: good, continue
  |-- Branch 2: Caching
  |   |-- Leaf 2a: Redis cache → Evaluate: reduces DB load
  |   |-- Leaf 2b: CDN for static → Evaluate: only helps for static
  |-- Branch 3: Event-driven
      |-- Leaf 3a: Kafka queuing → Evaluate: adds latency

BFS/DFS + LLM-as-evaluator to score and prune branches
Best branch: 1b + 2a combination
```

Useful for: planning, design problems, creative tasks with combinatorial space. Full search mechanics (BFS/DFS/beam/MCTS, cost accounting, broken→fix code): [Tree of Thoughts for Agents](../agents_and_tool_use/tree_of_thoughts_for_agents.md).

### 4.6 MCTS (Monte Carlo Tree Search) for Reasoning

Apply MCTS to LLM reasoning:

```
  Root (problem statement)
    /        |         \
  Step 1a  Step 1b   Step 1c
  /    \       |
Step 2a Step 2b Step 2c
   |
 Final answer → reward signal

Rollout: complete a reasoning chain from a node → get reward
UCB selection: balance exploration vs exploitation
Backprop: update node values with rollout rewards

Used in: AlphaProof (DeepMind) — a pre-trained LM coupled to the AlphaZero RL
  algorithm, searching over proof steps in Lean
Not MCTS: AlphaCode 2 is often miscited here. It samples up to ~1M C++ programs
  per problem with Gemini Pro, then prunes to 10 submissions by test-based
  filtering, behavioural clustering and a fine-tuned scoring model — massive
  sampling plus reranking, with no tree search
Limitation: slow — requires many forward passes (10-1000× base inference)
```

The "UCB selection" line above is one formula doing all the work. Written out, the UCT rule that MCTS uses to pick which child node to descend into is:

```
                         Q(child)             /  ln N(parent)  \
  UCT(child)  =  ------------------  +  c x  / ----------------  \
                       n(child)             \/     n(child)     /

                 \______________/            \__________________/
                  exploitation                    exploration
                  "how good has this            "how little do I still
                   branch looked so far"         know about this branch"
```

**What the formula is telling you.** "Descend into the child with the best combination of *proven track record* and *unexplored potential* — and let the potential term fade automatically as you gather evidence."

The reason it is a *sum of two terms* rather than a rule with an if-statement is that the two pressures are never resolved once and for all. Early in the search the second term dominates and MCTS behaves like breadth-first sampling; late in the search the second term has decayed to near-nothing and MCTS behaves like greedy best-first descent. Nobody schedules that transition — it falls out of the arithmetic.

| Symbol | What it is |
|--------|------------|
| `Q(child)` | Total reward accumulated by every rollout that passed through this child |
| `n(child)` | How many rollouts have passed through this child |
| `Q/n` | Mean reward. The **exploitation** term: this branch's observed win rate, 0 to 1 |
| `N(parent)` | How many rollouts have passed through the parent. The total evidence budget spent here |
| `ln N(parent)` | Grows *slowly* with total search. Doubling the search adds only 0.69 |
| `ln N / n` | Ignorance ratio: much search done overall, little of it here, so look here |
| `sqrt(...)` | Softens the ratio so a barely-visited node is attractive, not overwhelming |
| `c` | How much you value curiosity over track record. Typical `sqrt(2) = 1.41` |

**Walk two candidate nodes.** The parent has been visited 100 times. `c = 1.41`. Two children compete:

```
                     Q      n     exploitation      exploration                 UCT
                                    Q / n         c x sqrt(ln N / n)
  node A           24.0     30     24/30 = 0.800   1.41 x sqrt(4.605/30)      1.352
                                                 = 1.41 x sqrt(0.15350)
                                                 = 1.41 x 0.3918  = 0.552

  node B            3.0      5      3/5  = 0.600   1.41 x sqrt(4.605/5)       1.953
                                                 = 1.41 x sqrt(0.92100)
                                                 = 1.41 x 0.9597  = 1.353

  ln N(parent) = ln 100 = 4.605

  MCTS picks node B  (1.953 > 1.352)
```

**Node B wins despite being the worse-looking branch.** On raw value A is far ahead — 0.800 versus 0.600 — but A's opinion rests on 30 rollouts while B's rests on 5. The exploration term prices that gap: B's bonus is 1.353 against A's 0.552, more than covering the 0.200 value deficit. MCTS is saying "your evidence that B is worse is too thin to act on."

Now spend 25 more rollouts on B, which confirm B really is a 0.600 branch. The parent is now at 125:

```
                     Q      n     exploitation      exploration                 UCT
  node A           24.0     30       0.800          1.41 x sqrt(4.828/30)     1.366
                                                  = 1.41 x 0.4012  = 0.566
  node B           18.0     30       0.600          1.41 x sqrt(4.828/30)     1.166
                                                  = 1.41 x 0.4012  = 0.566

  ln N(parent) = ln 125 = 4.828

  MCTS now picks node A  (1.366 > 1.166)
```

Once the two children have equal visit counts their bonuses are identical and cancel exactly, so the decision collapses to pure value — and A wins on merit. The exploration term did its whole job and then got out of the way. This self-cancelling property is why MCTS converges: every child's bonus shrinks as `1/sqrt(n)` while `ln N(parent)` grows only logarithmically, so the bonus is guaranteed to lose to the value term eventually, for every node, no matter how the search started.

**Why `c` is the only knob that matters.** Set `c = 0` and the exploration term vanishes: MCTS commits to whichever branch got a lucky first rollout and never revisits the decision — this is the failure mode where a reasoning tree locks onto a wrong first step and burns all 100 rollouts elaborating it. Set `c` too high and the bonus never loses to the value term within your rollout budget, so MCTS spreads rollouts evenly across every branch and behaves like uniform sampling, which is strictly worse than best-of-N at the same cost because you paid for tree bookkeeping and got nothing for it. On top of that, `Q/n` is only meaningful if the reward signal is trustworthy — with a noisy PRM the exploitation term is measuring noise, which is the deeper reason MCTS needs a reliable verifier before it beats simpler methods.

**Why `ln` and not `N` itself.** If the numerator were `N(parent)` instead of `ln N(parent)`, the exploration bonus would grow as fast as the search itself and never decay relative to it — the search would keep re-opening settled questions forever. The logarithm makes total search cheap to accumulate but expensive to convert into curiosity: going from 100 to 1,000 parent visits raises `ln N` only from 4.605 to 6.908, a 50% increase, while `n(child)` in the denominator can grow 10x. Value wins in the long run by construction.

### 4.7 Reward Hacking and Mitigation

Reward hacking occurs when the model discovers unintended shortcuts to maximize reward without actually solving the problem:

```
Types of reward hacking in reasoning training:

1. Format gaming
   Model outputs <think>...</think><answer>42</answer> with trivial or absent
   reasoning in the thinking block — earns format reward without real thinking

2. Length hacking
   Generate very long, repetitive chains to maximize format or verbosity reward
   without additional correctness; "padding" the thinking with restatements

3. Pattern memorization
   Model has seen problem types in pre-training data — retrieves memorized
   answers without actually reasoning; passes ORM but fails on novel variants

4. Confidence calibration drift
   Model learns to output high-confidence final answers regardless of actual
   certainty — catastrophic for high-stakes deployments

Documented example: DeepSeek-R1-Zero, trained with pure RL and rule-based
rewards, developed poor readability and mixed languages mid-chain. That is
what the R1 paper actually reports, and it is why R1 adds a cold-start SFT
stage and a language-consistency reward. "Verbosity hacking" is a plausible
sibling failure but is not a published finding of that paper — treat it as an
illustrative pattern, not a citation.
```

**Mitigations:**
```
1. Process Reward Model (PRM): score intermediate steps, not just final format
   — makes it hard to game with empty thinking blocks

2. Held-out test cases for code: model cannot see the verifier's test suite
   — prevents memorizing expected outputs

3. Anti-gaming rewards: penalize thinking-block length without corresponding
   correctness gain; reward concise correct reasoning over verbose wrong reasoning

4. Diverse reward signals: combine correctness + reasoning quality + conciseness
   — harder to game multiple signals simultaneously than a single one

5. Human spot-checks: sample reasoning traces for human review to catch
   qualitative hacking patterns that automated rewards miss
```

### 4.8 Overthinking and Budget Control

Reasoning models sometimes generate unnecessarily long thinking chains on simple problems, wasting compute:

```
Observed pattern:
  Simple question: "What is 15% of 200?"
  Overthinking trace: 3,000 tokens of self-checking, alternative approaches,
                      verification steps — for a 2-second mental calculation

  Hard question: "Prove the Riemann hypothesis connection to prime gaps"
  Underthinking: 200 tokens, then "This is complex, I'm not sure" — stops early

The model's thinking budget allocation is poorly calibrated without intervention.
```

**s1 paper "Wait" token technique (Muennighoff et al., 2025, arXiv 2501.19393):**
```
"Budget forcing" is a DECODING-time intervention, not a training one. When the
model tries to end its thinking early, suppress the end-of-thinking token and
append "Wait" to force continuation:

  Model: "...so the answer is 42. </think>"
  Intervention: suppress </think>, append "Wait"
  Model continues: "Actually, I should check by substituting back..."

The same knob truncates in the other direction: force </think> to cap the budget.

Note what s1 did NOT use: there is no RL in the paper. s1-32B was produced by
plain SFT on s1K — 1,000 questions with reasoning traces, selected for
difficulty, diversity and quality. Budget forcing then lifted AIME24 from
50% to 57% at inference time, on the already-trained model.
```

**Budget forcing at inference:**
```
max_thinking_tokens parameter controls how long the model can think:
  Easy problems:   max_thinking_tokens = 500   (cheap, fast)
  Medium problems: max_thinking_tokens = 2000
  Hard problems:   max_thinking_tokens = 16000 (expensive but necessary)

Cost model:
  Reasoning token cost = thinking_tokens × price_per_token
  Reasoning tokens are NOT returned to you, but they ARE billed as output tokens.
  OpenAI reasoning line: gpt-6-astra $10/$50, gpt-6-sol and gpt-6.1-sol $2/$10,
    gpt-6-luna $0.10/$0.50, gpt-5.6-sol $4/$20, gpt-5.6-terra $2/$12 per 1M;
    thinking bills at the output rate.
    A 10,000-token thinking chain on gpt-5.6-sol costs 10,000 × $20/1M = $0.20,
    50-100× a standard 100-200 token response at the same rate
  Budget 3-5× the expected VISIBLE output when sizing max_completion_tokens.

Routing strategy to control cost:
  Use difficulty classifier (fast, cheap LLM call) to estimate query difficulty
  → Easy: route to a non-reasoning model or minimal reasoning effort, ~80% of queries
  → Hard: route to a full reasoning model with a thinking budget, ~20% of queries
  This architecture serves 80% of traffic cheaply, reserves reasoning for hard cases
```

This difficulty-based routing pattern is covered in depth in [LLM Routing & Model Selection](../llm_routing_and_model_selection/llm_routing_and_model_selection.md).

**Overthinking vs underthinking tradeoff:**
```
Underthinking (budget too small):
  Model reaches ceiling before finding correct answer
  Quality: wrong answer, low confidence
  Fix: increase max_thinking_tokens

Overthinking (budget too large):
  Model reaches correct answer at token 500, then spends 9,500 more tokens
  re-deriving and re-checking unnecessarily
  Quality: correct answer, wasted compute, higher latency
  Fix: train early-stopping signal; use difficulty routing

Break-even heuristic: stop extending budget when accuracy gain per
additional 1,000 tokens drops below a domain-specific threshold
```

### 4.9 Hybrid Thinking, Parallel Thinking and Open-Weight Reasoners

**Hybrid thinking: one checkpoint, two modes.** A hybrid model serves both a fast non-thinking
answer and a long reasoning trace from the same weights. The switch is in the prompt, not in the
weights: the chat template either opens a thinking block for the model to fill or emits an already
closed, empty one so the model goes straight to the answer.

| Model | Release | Switch |
|-------|---------|--------|
| Claude 3.7 Sonnet | February 24, 2025 | Extended thinking on or off per request, with a token budget |
| Qwen3 (hybrid) | April 29, 2025 | `enable_thinking` in the chat template, plus `/think` and `/no_think` soft switches in a user turn |
| Gemini 2.5 Flash | April 2025 | Thinking budget 0 to 24,576 tokens; 0 turns thinking off |
| DeepSeek V3.1 | August 21, 2025 | Template prefix; the API exposes it as `deepseek-chat` (non-thinking) and `deepseek-reasoner` (thinking), 128K context for both |
| DeepSeek V3.2 | December 1, 2025 | Same two modes, and tool calls inside the thinking phase |

The design is not settled. Qwen's July 2025 refresh shipped separate checkpoints:
Qwen3-235B-A22B-Instruct-2507 "supports only non-thinking mode", and the Thinking-2507 sibling
"supports only thinking mode", with the template forcing an opening `<think>`. One checkpoint
halves the serving fleet and lets a router change depth without changing models. Two checkpoints
let each RL run optimize one behavior without trading the other. Measure both modes of a hybrid
model on your own eval before assuming its non-thinking mode matches a dedicated instruct model.

**Parallel thinking.** A standard reasoning model follows one chain. Parallel thinking runs several
chains at once and combines them before the final answer. Google's Gemini Deep Think uses this, and it
differs from self-consistency (§4.4) in the merge step: self-consistency votes on final answers, while
parallel thinking lets the model read the partial chains and write a combined solution, which is what
an open-ended proof needs.

```
Single chain                      Parallel thinking (Deep Think style)

prompt                            prompt
  |                                 |-- chain A: induction ......
  v                                 |-- chain B: extremal arg ...
think ---> answer                   |-- chain C: invariant ......
                                    v
cost: T tokens                    model reads A, B, C partial work
                                    v
                                  combined proof ---> answer

                                  cost: about N x T tokens, latency
                                  near T if chains run in parallel
```

The diagram shows why parallel thinking is a serving decision as much as a model decision: tokens
scale with the number of chains, wall-clock latency does not, so it needs batch capacity, not a
longer timeout.

**Open-weight reasoners.** Self-hosting a reasoner no longer means a distilled 7B model.

| Model | Size | License | Reasoning control |
|-------|------|---------|-------------------|
| gpt-oss-120b (OpenAI, August 2025) | 117B total, 5.1B active (MoE) | Apache 2.0 | `Reasoning: low` / `medium` / `high` in the system prompt |
| gpt-oss-20b | about 21B total, 3.6B active | Apache 2.0 | Same three levels |
| DeepSeek V3.1 / V3.2 | about 671B total, 37B active (MoE) | MIT | Hybrid thinking via template |
| Qwen3 Thinking-2507 | up to 235B total, 22B active | Apache 2.0 | Thinking-only checkpoint |

gpt-oss ships with MXFP4 MoE weights, so the 120b model fits one 80 GB GPU and the 20b model runs in
about 16 GB. It must be prompted in the harmony response format; plain `model.generate` without it
produces broken output. Both gpt-oss and the DeepSeek models return the full raw chain of thought,
which the OpenAI, Anthropic and Google APIs do not, so a self-hosted reasoner is the only option when you need to audit or
monitor the raw trace. Treat that trace as debugging output, not as text to show end users.

---

## 5. Architecture Diagrams

### Test-Time Compute Scaling Curve
```
Accuracy
  ^
  |                                    ○ o3
  |                              ○ o1-high
  |                       ○ o1
  |              ○ GPT-4o
  |
  +---+-------+--------+---------+----> Inference compute (tokens)
      1×      5×       20×       100×

Key insight: accuracy scales log-linearly with test-time compute
  (up to some task-specific ceiling)
```

**What this actually says.** "Every time you *multiply* the thinking compute by ten, accuracy goes up by a *fixed number of points* — not by a fixed percentage, and not by ten times anything."

Log-linear is a much weaker promise than it sounds, and reading the curve correctly is the difference between a sane inference budget and an unbounded one. The x-axis of the plot above is `1x, 5x, 20x, 100x` — those are equal *visual* spacings for wildly unequal *cost* jumps, which is exactly what "log-linear" encodes.

| Symbol | What it is |
|--------|------------|
| `C` | Compute multiplier at inference. The `1x / 5x / 20x / 100x` on the axis |
| `log10(C)` | How many *tenfold* jumps of compute you have bought. `100x` is 2 |
| `b` | Points of accuracy per tenfold jump. The slope of the straight line |
| `a` | Accuracy at `C = 1x`. Where the line starts, i.e. the base model |
| `acc(C)` | `a + b x log10(C)`, until the task ceiling clamps it |

**Walk one example.** Take a base model at 50% and a slope of 12 points per tenfold jump, and read off the four points the chart plots:

```
    C        log10(C)     a + b x log10(C)        accuracy    cost vs previous
   1x          0.000     50.0 + 12 x 0.000          50.0%          -
   5x          0.699     50.0 + 12 x 0.699          58.4%          5x
  20x          1.301     50.0 + 12 x 1.301          65.6%          4x
 100x          2.000     50.0 + 12 x 2.000          74.0%          5x

  first 8.4 points of accuracy cost   4 extra units of compute
  last  8.4 points of accuracy cost  80 extra units of compute   <- 20x worse deal
```

Both jumps buy the same 8.4 points. The second one costs twenty times more. Every step right along that axis is a worse deal than the step before it, forever — which is the entire economic argument for difficulty routing, and the reason the break-even heuristic is phrased as "accuracy gain per additional 1,000 tokens."

**Where the ceiling comes from — best-of-N and the verifier.** The clean way to see why the line flattens instead of continuing is to price the *best possible* use of `N` samples. If a single attempt succeeds with probability `p` and you had a perfect verifier that always recognises a correct answer when one is present, then at least one of `N` attempts succeeds with probability `1 - (1-p)^N`:

```
    N     (1-p)^N with p=0.50     pass@N (perfect verifier)     with a 0.85-accurate verifier
    1        0.500000                     50.0%                            42.5%
    5        0.031250                     96.9%                            82.3%
   20        0.00000095                   99.999%                          85.0%
  100        ~0                          100.000%                          85.0%
```

The middle column explodes toward 100% almost immediately — so if compute alone drove accuracy, the curve would be a steep exponential, not a gentle line. The right column is what actually happens: your selector is a majority vote or a PRM, not an oracle, so accuracy converges to *the selector's own reliability* (85% here) and then stops dead. Generating a 21st candidate cannot help, because the bottleneck stopped being "is a correct answer in the pool" at around `N = 5` and became "can we tell which one it is."

**Why that reframes the whole scaling story.** The task-specific ceiling in the caption above is usually not a reasoning ceiling — it is a *verification* ceiling. This is why competition math scales furthest (answers are checkable), why code with held-out tests scales next (tests are a near-oracle verifier), and why open-ended QA plateaus early (no verifier exists). It is also the sharpest argument for PRMs: improving the verifier raises the asymptote, while spending more thinking tokens only walks you along a line toward an asymptote you have already nearly reached.

### GRPO Training Loop (DeepSeek-R1 style)

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PROMPT["Prompt (math / code problem)"]
    GEN["Policy LLM\ngenerate G responses (group)"]
    REW["Reward Function\nr_i = 1 if answer == ground truth, else 0\n+ format bonus if think…/think used"]
    ADV["Advantage Computation\nA_i =
(r_i − mean(r)) / std(r)\n(no value function needed)"]
    LOSS["GRPO Loss\nmaximise Σ_i A_i × log π_θ(response_i)\nKL(π_θ ‖ π_ref) < ε"]
    UPD["Updated Policy"]

    PROMPT --> GEN --> REW --> ADV --> LOSS --> UPD

    class PROMPT io
    class GEN,UPD train
    class REW,ADV mathOp
    class LOSS mathOp
```

---

## 6. How It Works — Detailed Mechanics

### Reward Modeling for Math/Code

Math and code have ground truth → enables RL without human labels:

```
Math reward:
  Correct numerical answer: +1
  Correct symbolic form: +1
  Partially correct (right approach, arithmetic error): configurable
  Wrong: 0

Code reward:
  All test cases pass: +1
  Partial pass rate: fractional reward
  Compilation error: 0
  Style/efficiency bonus: optional

These signals are cheap, scalable, and accurate
→ Reason why math and code are the primary domains for reasoning model training
```

### Budget Forcing / Test-Time Compute Allocation

Allocate more or less thinking compute based on problem difficulty:

```
s1 paper (Muennighoff et al., 2025): "Wait" token
  At DECODING time, force the model to think longer by suppressing the
  end-of-thinking token and appending "Wait"
  This extends the reasoning chain even when the model wants to conclude early
  (the model itself was trained by SFT on 1,000 examples; no RL involved)

Budget allocation:
  Easy problems: 100-500 thinking tokens
  Medium problems: 500-2000 thinking tokens
  Hard problems: 2000-20000 thinking tokens

Dynamic allocation:
  Model generates a difficulty estimate first
  Allocate thinking budget based on estimate
```

### Verification and Self-Correction

Reasoning models exhibit "aha moments" — spontaneous self-correction:

```
[Thinking excerpt from R1]:
  "...wait, that doesn't seem right. If x=3 then f(3) = 9-6 = 3, not 0.
  Let me reconsider. I should check my formula derivation again...
  Actually the issue is I forgot to account for the quadratic term.
  Let me restart with f(x) = x² - 3x + c..."

This self-correction behavior was NOT explicitly trained —
  it emerged from RL on correctness rewards
```

### Reasoning State Across Turns and Tool Calls

Everything above treats thinking as *output* that gets billed. In any agent — including the incident responder in Section 14 — it is also **state**, and whether you carry it between requests changes both quality and cost. This is the single most common way a working reasoning agent quietly gets worse when it is ported between APIs.

**OpenAI.** Chat Completions discards reasoning tokens after each turn: input and output tokens carry forward, the reasoning does not. The Responses API preserves them as *reasoning items*, which you pass back either with `previous_response_id` or by adding the item explicitly to `input`. OpenAI's cookbook reports that including reasoning items gave roughly a **3% improvement on SWE-bench** for the same prompt and setup, and that switching from Completions to Responses raised **cache utilization from 40% to 80%** — the reasoning item is part of the prefix, so preserving it also preserves the cache hit. Zero-data-retention organizations are forced to `store=false`; they set `reasoning.encrypted_content`, which the API decrypts in memory, uses, and discards without writing to disk.

**Anthropic.** During a tool-use loop you must echo the assistant `content` array back **verbatim** — thinking blocks travelling with the `tool_use` block they preceded. Each thinking block carries a `signature`; rebuilding the message, editing the block, or filtering out a `redacted_thinking` block returns a 400. Interleaved thinking lets the model think *after* each tool result rather than only once at the start of the turn:

```
  without interleaving        with interleaving
  --------------------        -----------------
  [thinking][tool_use]        [thinking][tool_use]
    -> tool result              -> tool result
  [tool_use]   <- no think    [thinking][tool_use]   <- reasons about the result
    -> tool result              -> tool result
  [text]       <- no think    [thinking][text]
```

Whether prior *turns'* thinking survives is model-dependent: newer models keep earlier thinking blocks in context and bill them as input tokens, while several older ones strip them. Check the per-model table before you budget a long conversation, because "thinking is free after the turn ends" is true on one set of models and false on the other.

**A top-level thinking change restarts the cache.** On Claude the thinking configuration and the effort level are rendered into the prompt, so changing `budget_tokens`, the thinking type or the top-level `output_config.effort` mid-conversation invalidates cache breakpoints and re-pays the full write. Two exceptions let you vary effort per turn and keep the cached prefix: Claude's per-message effort (beta), a `role: "system"` message carrying `output_config.effort`, on Fable 5.1, Mythos 5.1, Opus 5.5, Opus 5, Sonnet 5.5 and Haiku 5.5; and OpenAI's mid-conversation effort change on `gpt-6-astra`. On those models a per-turn policy (high for the hard step, low for routine follow-ups) costs no cache write; everywhere else, pick a level per conversation and hold it. The operational rule that follows from all of this: treat the reasoning state as an **opaque blob you carry**, never something you summarize, truncate or reconstruct; the summarizing you would do to save tokens is precisely what destroys the signature, the cache hit, and the 3%.

---

## 7. Real-World Examples

### OpenAI o1/o3 Achievements

Every number below is a *preview-announcement* figure from December 2024 unless
marked otherwise — quote them with their split and scaffold or they mislead.

- AIME 2024: o3 **96.7%** (Dec 2024 preview, "missed one question"); the o3 that
  shipped April 2025 scored **91.6% without tools**. o1 pass@1 74%; GPT-4o 12%
- GPQA Diamond (graduate science, 198 questions): o3 **87.7%** preview / **83.3%**
  as shipped, against OpenAI's own recruited PhD-expert baseline of **69.7%**
- SWE-bench Verified (software engineering): o3 **71.7%** preview / **69.1%** as
  shipped — an agentic scaffold score, not a single-shot one. The 69.1% is
  OpenAI's own figure from the *Introducing o3 and o4-mini* launch page
  (April 2025), whose chart reads "SWE-Bench Verified (n=477)" and puts o4-mini
  at 68.1, o3-mini at 49.3 and o1 at 48.9. Note the split: OpenAI runs a fixed
  **477-task subset**, not the full 500, and at a 256k context length — so the
  number is not directly comparable to a leaderboard entry scored on all 500
- FrontierMath: o3 solves **25.2%**. The "<2%" often quoted next to it is the
  ceiling of *other models* at the time, not a human score — FrontierMath is
  designed so that expert mathematicians need hours per problem

### DeepSeek-R1 Impact
- First open-weights model to match o1 on published reasoning benchmarks
- Released weights: R1-Zero and R1 (671B MoE) plus six distilled checkpoints —
  1.5B, 7B, 14B, 32B (Qwen 2.5 bases) and 8B, 70B (Llama bases)
- Reasoning traces are visible (unlike o1 which hides thinking)
- The distills punch above their size class on math/code, but "7B beats 70B" is
  benchmark-specific, not a general capability claim

### AlphaProof (Google DeepMind, 2024)
- Couples a pre-trained language model to the AlphaZero RL algorithm, searching
  over proof steps in Lean
- **AlphaProof solved 3 of 6** 2024 IMO problems (two algebra, one number
  theory); **AlphaGeometry 2** solved the geometry problem. The two systems
  together reached 4/6 and **28/42 points — silver-medal standard**
  (the gold cutoff that year was 29). Neither system solved the two combinatorics
  problems

### IMO 2025: Natural-Language Gold
- Google DeepMind's advanced Gemini Deep Think (announced July 21, 2025) scored **35/42**,
  solving 5 of 6 problems perfectly: gold-medal standard, graded by IMO coordinators
- It worked end to end in natural language from the official problem statements, inside the
  4.5-hour competition limit. The 2024 system needed experts to translate problems into Lean
  and ran for two to three days
- Training used RL on multi-step reasoning and theorem-proving data, a curated corpus of
  high-quality solutions, and general IMO hints in the instructions; inference used parallel
  thinking (§4.9)
- OpenAI announced an experimental general reasoning model at the same 35/42, also in natural
  language. DeepSeek reported gold-level IMO 2025 results for the open DeepSeek-V3.2-Speciale
  (December 1, 2025)
- What changed from 2024: a formal verifier is no longer required to reach gold, which moves
  the hard problem from search over Lean tactics to grading a natural-language proof. A
  natural-language proof has no compiler, so its correctness rests on human graders

---

## 8. Tradeoffs

Cost column is a **rough multiple of a non-reasoning baseline call on the same
prompt**, not a vendor-published ratio; latency bands are order-of-magnitude.

| Approach | Accuracy | Latency | Cost | Best For |
|----------|---------|---------|------|---------|
| Non-reasoning chat model | Good | 2-5s | 1× | General tasks |
| CoT prompting | Better | 3-8s | 1.5× | Medium reasoning |
| Reasoning model, low effort / small budget | Very good | 5-20s | 3× | Code, math |
| Reasoning model, medium effort | Excellent | 10-60s | 10× | Hard reasoning |
| Reasoning model, high/max effort | SOTA | 30-300s | 50× | Expert-level problems |
| Self-consistency (N=10) | Better | 10× | 10× | High-stakes |

---

## 9. When to Use / When NOT to Use

### Use Reasoning Models When:
- Multi-step math, logic proofs, formal verification
- Complex coding tasks (algorithm design, debugging hard bugs)
- Scientific reasoning, medical diagnosis support
- Any task where "thinking more" plausibly helps
- Accuracy is paramount and latency/cost is acceptable

### Use Standard LLM When:
- Conversational tasks (chat, summarization, translation)
- Latency < 2 seconds required
- Simple factual Q&A (RAG is better anyway)
- Cost is primary constraint
- Creative tasks (stories, marketing copy) — thinking doesn't help creativity

---

## 10. Common Pitfalls

1. **Using reasoning models for everything**: They're 10-50× more expensive. Reserve for tasks that benefit.
2. **Benchmarking on contaminated tasks**: AMC/AIME problems may appear in training data. Use held-out problems.
3. **Hiding thinking from users**: Reasoning traces are valuable for debugging and trust. Consider exposing them.
4. **Reasoning ≠ factual accuracy**: Reasoning models can reason flawlessly to a wrong conclusion if the premise is wrong. RAG + reasoning is better than reasoning alone for fact-intensive tasks.
5. **Assuming RL-trained models generalize**: RL on math/code improves math/code; may not transfer to unrelated domains.

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| **OpenAI GPT-6 family** (`gpt-6-astra` / `gpt-6.1-sol` / `gpt-6-sol` / `gpt-6-luna`) | Top-tier reasoning | OpenAI's reasoning line; `reasoning.effort` takes `low`, `medium`, `high`, `xhigh` and `max` (`gpt-6-sol` and `gpt-6-luna` also `none`; `gpt-6-astra` adds mid-conversation effort changes, async tool calling and mid-turn steering). GPT-5.6 `sol` / `terra` / `luna` are still served |
| **DeepSeek-R1** | Open-weights reasoning | Matched o1 on published benchmarks; free to self-host |
| **DeepSeek V3.2** | Open-weights hybrid reasoner | One checkpoint, thinking and non-thinking modes; thinking during tool calls |
| **gpt-oss-120b / gpt-oss-20b** | Open-weights reasoning (Apache 2.0) | `Reasoning: low/medium/high` in the system prompt; harmony format required; 120b fits one 80 GB GPU |
| **Qwen3** | Open reasoning | Qwen3-30B-A3B beats QwQ-32B with ~1/10 the active parameters. Instruct and Thinking ship as separately trained checkpoints |
| **Gemini 3.x** (3.1 / 3.5 / 3.6) | Google reasoning | Depth is set with the `thinking_level` enum (`minimal`…`high`) |
| **Claude** (adaptive / extended thinking) | Anthropic reasoning | Thinking tokens billed as output; on Claude 5.x the thinking text is omitted unless you set `display: "summarized"`. Adaptive thinking (`thinking.type: "adaptive"` plus `output_config.effort`) is on by default on every Claude 5.x model: Fable 5.1 and Opus 5.5 reject `disabled`, Sonnet 5.5 turns off up-front thinking only with `between_tools`, and Haiku 5.5 accepts `disabled` at `high` effort or below. Default effort is `high` on Fable 5.1 and Sonnet 5.5, `medium` on Opus 5.5 and Haiku 5.5. Extended thinking (`thinking.budget_tokens`) is deprecated on Opus 4.6 and Sonnet 4.6, returns 400 on Opus 4.7 and later, and is the only mode on Haiku 4.5 |
| **Math-Shepherd** | PRM for math | Step-level reward signals |
| **Lean 4** | Formal verification | Used by AlphaProof |
| **OpenR** | MCTS for LLMs | Open-source MCTS implementation |

---

## 12. Interview Questions with Answers

**Q: What is test-time compute scaling and why is it significant?**
**Short:** Test-time compute scaling means spending more inference compute like thinking tokens predictably improves accuracy, adding a second axis alongside training compute.
A: Test-time compute scaling means inference performance improves predictably with more compute spent on generation — more thinking tokens, more rollouts, or tree search. Before o1, the primary scaling axis was training compute (bigger model, more data). Now there are two independent axes: (1) train more → smarter base model; (2) think more at inference → better answer from the same model. This is significant because it provides an immediate path to better performance on hard tasks without retraining, and it enables dynamic compute allocation — spend 100 tokens on a simple query, 10,000 on a hard one.

**Q: What is chain-of-thought prompting and how does it differ from a reasoning model like o1?**
**Short:** CoT prompting elicits visible step-by-step reasoning with no training change, while a reasoning model is RL-trained to explore, self-correct, and verify internally.
A: Chain-of-thought prompting elicits step-by-step reasoning by adding "think step by step" to the prompt — the base model produces visible reasoning with no architectural or training change. Reasoning models (o1, DeepSeek-R1) are explicitly trained via RL to generate extended internal thinking: they explore multiple paths, self-correct, and verify before answering. CoT prompting improves accuracy 5-15% on medium reasoning tasks. Reasoning models improve several-fold on hard tasks — AIME 2024 pass@1: GPT-4o 12% vs o1 74%. The key difference: CoT is a prompting technique applied to any model; reasoning models have internalized the ability to allocate arbitrary compute to hard problems through training.

**Q: What is GRPO and why did DeepSeek-R1 use it instead of PPO?**
**Short:** GRPO normalizes reward advantages within a group of sampled responses instead of using a learned critic, cutting GPU memory roughly in half versus PPO.
A: GRPO (Group Relative Policy Optimization) generates G responses for each prompt, computes a reward for each, and normalizes advantages within the group: A_i = (r_i - mean(r)) / std(r). PPO requires a separate critic (value function) model to estimate a baseline reward for each state. GRPO eliminates the critic — the group mean serves as the baseline. Benefits for LLM training: roughly half the GPU memory (no critic model to train and store), simpler training pipeline, and a stable training signal because the normalization is within-group. DeepSeek-R1-Zero used GRPO with only two rule-based rewards (accuracy + format), demonstrating that complex reasoning can emerge without a learned value function; the shipped R1 keeps GRPO but wraps it in a four-stage SFT/RL pipeline.

**Q: What is the difference between outcome reward models (ORM) and process reward models (PRM)?**
**Short:** An ORM scores only the final answer while a PRM scores each intermediate reasoning step, catching a right answer reached via flawed reasoning that ORM would reward.
A: An ORM scores only the final answer — correct (+1) or wrong (0). A PRM scores each intermediate reasoning step independently. PRM advantages: (1) provides denser training signal — many step scores vs. one final score; (2) identifies where reasoning went wrong, not just that it did; (3) enables MCTS by scoring partial paths before they complete; (4) catches models that reach the right answer via wrong reasoning (which ORM rewards but PRM penalizes). PRM disadvantage: requires labeled reasoning step quality, which is expensive — either human annotation or a learned step-verifier model. In production, PRMs enable best-of-N reranking: generate N reasoning chains with sampling, then pick the one with the highest average step reward.

**Q: How was DeepSeek-R1-Zero trained without supervised reasoning data?**
**Short:** DeepSeek-R1-Zero trained purely with GRPO on two rule-based rewards, accuracy and format, and self-correction behavior emerged without any human-annotated reasoning data.
A: DeepSeek-R1-Zero used GRPO with only two rule-based rewards: an accuracy reward for the final answer and a format reward for using `<think>...</think><answer>...</answer>` tags. No human annotation of reasoning chains was required. Note the distinction the paper draws and most summaries drop: R1-Zero is the pure-RL model; the shipped DeepSeek-R1 adds a cold-start SFT stage, a second SFT round from rejection-sampled data, and a final all-scenario RL stage — four stages, not pure RL. The model spontaneously developed extended chain-of-thought, self-correction, and reflection behaviors purely from the RL training signal. This demonstrated that reasoning behaviors are instrumentally useful for maximizing correctness — they emerge from incentivizing correct outcomes rather than from imitating human reasoning. A crucial insight: the RL training signal (correctness on math/code problems) is cheap and scalable because these domains have ground truth verifiers.

**Q: In a tool-using agent, do you have to send a reasoning model's own thinking back to it on the next call?**
**Short:** Yes, dropping a reasoning model's prior thinking on the next tool-call turn is a silent quality regression, since both major APIs measure real accuracy and cache-hit gains from preserving it.
A: Yes on both major APIs, and dropping it is a silent quality regression rather than an error. On OpenAI, Chat Completions discards reasoning tokens after each turn, while the Responses API preserves them as reasoning items you pass back via `previous_response_id` or explicitly in `input`; the cookbook measures roughly a 3% SWE-bench improvement from including them and a jump in cache utilization from 40% to 80%, since the reasoning item is part of the cached prefix. Zero-data-retention organizations run with `store=false` and carry `reasoning.encrypted_content` instead, which is decrypted in memory and never written to disk. On Anthropic, a tool-use loop is one assistant turn and the assistant `content` array must be echoed back verbatim — the thinking block travels with the `tool_use` block it preceded, carries a `signature`, and rebuilding the message, editing the block or filtering out `redacted_thinking` returns a 400. Interleaved thinking additionally lets the model think after each tool result rather than only at the start of the turn. Two operational consequences: whether prior turns' thinking is retained and billed as input is model-dependent, so check the per-model table before budgeting a long conversation; and because the thinking configuration is rendered into the prompt, changing the budget or effort level mid-conversation invalidates cache breakpoints.

**Q: What failure modes do reasoning models exhibit and how do you mitigate them?**
**Short:** Reasoning models exhibit reward hacking, overthinking simple problems, confidently reasoning from a wrong premise, and failing to transfer RL gains outside math and code.
A: Four main failure modes: (1) Reward hacking — model finds shortcuts to maximize reward without correct reasoning, e.g., outputting the right format with empty thinking blocks. Mitigation: PRM, diverse reward signals, held-out test cases. (2) Overthinking — generating thousands of unnecessary tokens on simple problems. Mitigation: difficulty routing, budget forcing with max_thinking_tokens. (3) Premise errors — reasoning flawlessly from an incorrect assumption. Mitigation: RAG + reasoning (facts from retrieval, logic from reasoning model). (4) Domain transfer failure — RL on math/code improves math/code but may not generalize to other domains. Mitigation: domain-specific RL fine-tuning or standard SFT for non-math/code tasks.

**Q: What is a hybrid thinking model, and should you serve one checkpoint for both modes or two?**
**Short:** A hybrid thinking model switches between a direct answer and a long reasoning trace from one set of weights via the chat template, trading a smaller fleet against per-mode quality.
A hybrid thinking model serves both modes from the same weights, and the switch lives in the prompt: the chat template either opens a thinking block or emits an already closed, empty one. Claude 3.7 Sonnet (February 2025) toggled extended thinking per request, Qwen3 (April 2025) used `enable_thinking` and `/think` / `/no_think` soft switches, Gemini 2.5 Flash turns thinking off with a budget of 0, and DeepSeek V3.1 (August 2025) exposes the two modes of one checkpoint as `deepseek-chat` and `deepseek-reasoner`. The case for one checkpoint is operational: one fleet, one cache, and a router that changes depth per request without switching models. The case against: Qwen's July 2025 refresh went back to separate Instruct-2507 (non-thinking only) and Thinking-2507 (thinking only) checkpoints, because a single RL run has to trade one behavior against the other. The gotcha is assuming the non-thinking mode of a hybrid equals a dedicated instruct model; measure both modes on your own eval before routing traffic, and remember the mode flag is part of the prompt prefix, so flipping it misses the prefix cache.

**Q: How would you design a system that uses reasoning models cost-effectively in production?**
**Short:** Cost-effective reasoning routes queries by a difficulty classifier, sending most traffic to a cheap non-reasoning model and reserving the full tier for the hardest fraction.
A: Route by difficulty. Use a small, fast classifier to categorize queries as easy/medium/hard. Route easy queries (conversational, simple factual) to a non-reasoning chat model — low cost, low latency. Route medium queries (single-step math, moderate debugging) to a mid-tier reasoning model at low effort. Route hard queries (multi-step proof, complex algorithmic design) to the top reasoning tier with an explicit thinking budget. Cache reasoning traces for repeated similar problems. Set hard token budget limits to prevent runaway costs, and price them at the OUTPUT rate — reasoning tokens are never returned to you but are billed as output, so a 50,000-token thinking chain on a $30/1M-output model costs $1.50 per query, not the input-rate figure people usually reach for. Result: 80-90% of queries served cheaply, 10-20% get full reasoning power.

**Q: What is self-consistency and when does it fail?**
**Short:** Self-consistency's majority vote fails below roughly 50% single-chain accuracy, since voting then sharpens toward the model's most common wrong answer instead.
A: Self-consistency generates N reasoning chains (N=10-40) with temperature > 0 and takes majority vote. It improves accuracy 5-15% on reasoning tasks with definitive correct answers. It fails when: (1) the model consistently makes the same error across all chains — systematic failure is not correctable by voting (N chains all wrong, majority is still wrong); (2) the task is creative or open-ended with no single correct answer — majority vote has no meaning; (3) the model accuracy on a problem is below 50% — below that point voting actively makes things worse, not merely useless, because it sharpens toward the model's favourite answer, which is the wrong one (p=0.40, N=10 votes correctly only 16.6% of the time). Above 50% voting does raise accuracy above single-chain accuracy (p=0.60, N=10 gives 63.3%), but it is bounded by the pool: it can only pick an answer some chain already produced. For problems where even the best reasoning models are near random, MCTS or higher-quality models are needed.

**Q: Explain the test-time compute scaling curve. Does it scale indefinitely?**
**Short:** Test-time compute accuracy scales roughly log-linearly with thinking tokens up to a task-specific ceiling, beyond which more tokens can't add facts the model lacks.
A: Accuracy scales approximately log-linearly with test-time compute (thinking tokens) up to a task-specific ceiling. The ceiling varies: competition math (AIME 2024) is the furthest anyone has pushed it publicly, at 96.7% for o3 in OpenAI's December 2024 preview announcement and 91.6% for the o3 that shipped; general QA has a lower ceiling; formal verification with symbolic solvers can scale furthest. The ceiling is hit when the task difficulty exceeds the model's knowledge or reasoning capacity — you cannot think your way to facts you don't know, and you cannot reason through a problem whose structure exceeds your learned capabilities. In practice: easy problems reach their ceiling at 100-500 thinking tokens; olympiad math benefits from 5,000-20,000+ tokens. Beyond the task ceiling, additional thinking tokens produce diminishing or zero improvement.

**Q: How was DeepSeek-R1 trained to produce visible reasoning traces, while hosted APIs hide their thinking?**
**Short:** DeepSeek-R1 earned a format reward for wrapping reasoning in visible think tags, while hosted APIs run thinking server-side and return at most a summary.
A: DeepSeek-R1 used a format reward: the model earned a small bonus if it structured its response as `<think>...</think><answer>...</answer>`. The `<think>` content is part of the model's visible output, so users and developers can inspect the reasoning. Hosted reasoning APIs (OpenAI's GPT-6 family, Anthropic's adaptive thinking) run the thinking sequence server-side and return the answer plus, at most, a summary. R1's approach is more transparent (users can debug reasoning errors, verify thought process) but raises concerns about reasoning being performative rather than functional. Both approaches produce similar accuracy improvements on benchmarks; the tradeoff is transparency and debuggability (R1) vs. IP protection and reduced prompt-injection risk via thinking manipulation (hosted).

**Q: What is MCTS applied to LLM reasoning and what are its practical limitations?**
**Short:** MCTS scores partial reasoning paths with a reward model and backpropagates values across rollouts, but each rollout is a full forward pass costing 100x base inference at 100 rollouts.
A: MCTS treats each reasoning step as a node in a tree. UCB (Upper Confidence Bound) balances exploration of new branches vs. exploitation of promising ones. Each rollout runs a complete reasoning chain from a node and scores it with a reward model (PRM or outcome checker). Node values are backpropagated: if a partial path leads to correct answers in 7 of 10 rollouts, that path gets a high value. Practical limitations: (1) each rollout is a full LLM forward pass — MCTS with 100 rollouts costs 100× base inference; (2) requires a reliable reward or verification signal — without a PRM or test-case checker, node values are noisy; (3) high implementation complexity. Used in AlphaProof, which pairs a language model with AlphaZero-style RL and proof search in Lean and contributed 3 of the 4 problems DeepMind solved at IMO 2024, but not in general-purpose commercial APIs because the compute cost is prohibitive at scale. AlphaCode 2 is frequently miscited as an MCTS system; it is massive sampling plus filtering, clustering and a learned scorer, with no tree search.

**Q: What changed between the IMO 2024 silver and the IMO 2025 gold results?**
**Short:** In 2024 AlphaProof needed problems hand-translated into Lean and days of search for silver; in 2025 Gemini Deep Think wrote natural-language proofs within 4.5 hours for gold.
The 2024 result was formal; the 2025 result was natural language. In 2024, AlphaProof and AlphaGeometry 2 reached 28/42, silver, after experts translated the problems into Lean and other domain languages and the systems ran for two to three days, with the Lean checker guaranteeing every accepted proof. In July 2025, an advanced Gemini Deep Think scored 35/42, gold, working end to end in natural language from the official statements within the 4.5-hour limit, and OpenAI announced an experimental reasoning model at the same score; DeepSeek later reported gold-level IMO 2025 results for the open DeepSeek-V3.2-Speciale. The ingredients were RL on multi-step reasoning and theorem-proving data, curated solutions, and parallel thinking at inference. The engineering consequence is that the verifier moved: with Lean, correctness is mechanical; with natural-language proofs, correctness rests on human graders, so for production math or code reasoning keep a mechanical check (tests, a proof assistant, a solver) wherever one exists.

**Q: You're building a coding assistant that needs to solve hard algorithmic problems. How do you choose between reasoning models, self-consistency, and standard LLM + CoT?**
**Short:** Choosing among reasoning approaches for a coding assistant should scale with difficulty: standard CoT for known patterns, self-consistency for medium, a top tier only for hard problems.
A: Use a tiered approach based on difficulty and latency budget. For well-known algorithm patterns (sorting, BFS, standard DP): standard LLM with CoT is sufficient, fast (<2s), and cheap. For medium problems (graph algorithms, moderately complex DP): self-consistency with N=5 chains provides a meaningful accuracy boost at 5× cost — the problem space is navigable by the base model but benefits from aggregation. For hard competitive programming (novel algorithms, correctness proofs): a top reasoning tier (OpenAI's GPT-5.6 line at high effort, or DeepSeek-R1 self-hosted) is necessary — these problems have a combinatorial reasoning space that requires extended exploration. Always add programmatic verification: run test cases against the generated code and use the result as a second filter. The verification step is cheap and eliminates 10-20% of errors that even reasoning models make on hard problems.

**Q: What is the "aha moment" phenomenon in DeepSeek-R1 training?**
**Short:** DeepSeek-R1's aha moment is the model spontaneously learning to backtrack and self-correct mid-reasoning purely from a correctness reward, with no explicit training signal for it.
A: During pure RL training with no supervised reasoning data, DeepSeek-R1 spontaneously developed self-correction behavior: mid-reasoning phrases like "wait, that doesn't seem right, let me reconsider" followed by backtracking to a different and correct approach. This was not explicitly trained — no reward was given for self-correction specifically; only the correctness of the final answer was rewarded. This reveals that reasoning behaviors (exploration, verification, backtracking) are instrumentally useful for maximizing correctness rewards and emerge naturally from RL incentives. It suggests that human-like reasoning patterns may be achievable by incentivizing correct outcomes rather than by imitating human reasoning processes step by step.

**Q: What is self-consistency and when is it worth the cost?**
**Short:** Self-consistency's majority vote gives its biggest gains when single-chain accuracy sits between roughly 50-80%, with almost nothing left to win above 85%.
A: Self-consistency generates N reasoning chains (N=10-40) and takes the majority vote. It improves accuracy by 5-15% on reasoning tasks. Worth the cost when: (1) the task has a single correct answer (math, factual); (2) accuracy is more important than latency; (3) you cannot afford a full reasoning model but need better reliability. Not worth it for: creative tasks, very hard problems where models consistently fail (all chains wrong, so majority is wrong), or latency-sensitive applications. Rule of thumb: if single-chain accuracy on your task is between 50-80%, self-consistency gives meaningful gains; above ~85% there is almost nothing left to win, and below 50% voting is worse than a single sample rather than merely marginal.

**Q: How does parallel thinking, as in Gemini Deep Think, differ from self-consistency?**
**Short:** Parallel thinking runs several reasoning chains at once and has the model read and merge their partial work into one answer, while self-consistency only votes on finished answers.
Both sample several reasoning chains, but they differ in the merge. Self-consistency runs N chains to completion and takes a majority vote on the final answer, which only works when answers are short and comparable, such as a number. Parallel thinking, the mechanism behind Gemini Deep Think, explores several approaches at the same time and lets the model combine the partial chains before it writes one answer, so it works for open-ended outputs like a proof, where two chains may each hold half of the argument and no vote is possible. Deep Think used it to reach 35/42 at IMO 2025 in natural language. Cost scales with the number of chains, about N times the tokens of one chain, while wall-clock latency stays near one chain if the chains run concurrently, so capacity planning is about batch slots, not timeouts. Use self-consistency when you have a checkable final answer and no access to the model internals; use a parallel-thinking tier when the output is a long argument or design that has to be assembled.

**Q: How do process reward models enable best-of-N reranking, and how is that different from self-consistency?**
**Short:** PRM reranking scores each chain's reasoning steps to pick the best process rather than just the most common answer, and can prune partial chains early unlike voting.
A: Best-of-N with PRM reranking: generate N reasoning chains (N=10-50) with temperature > 0, then score each chain using a PRM that evaluates each intermediate step. Select the chain with the highest average step score, or the highest minimum step score (weakest-link selection). This is more powerful than self-consistency majority voting because: (1) it can distinguish between chains that all reach the same answer — it picks the one with the best reasoning process; (2) it can identify when a chain reaches the right answer via a flawed shortcut; (3) PRM reranking scales better — the PRM is a forward pass only (no generation), so scoring 50 candidates is cheap. Self-consistency requires all chains to generate until EOS; PRM reranking can score partial chains early and prune. Practical tradeoff: PRM reranking requires a trained PRM model; self-consistency works with any generation.

**Q: How do you get step-level labels to train a process reward model?**
**Short:** Either humans annotate each step, as in PRM800K, or a completer policy samples k rollouts from each prefix and labels the step by how often they reach the gold answer.
A: There are two routes, and they produce different signals. Human step annotation is what OpenAI did for "Let's Verify Step by Step" (Lightman et al., 2023), releasing PRM800K — roughly 800,000 step labels over MATH problems, each step marked positive, negative or neutral; the paper's headline result is that process supervision beats outcome supervision even with the generator held fixed. Monte-Carlo auto-annotation, introduced by Math-Shepherd (Wang et al., arXiv 2312.08935), removes annotators entirely: a "completer" policy takes the question plus the first t steps as a prefix, samples k independent rollouts from that point, and labels step t with the fraction of rollouts whose final answer matches the gold one. Hand-grading 160 of those auto-labels showed 86% agreement, and training on them lifted Mistral-7B from 77.9% to 84.1% on GSM8K and from 28.6% to 33.0% on MATH, beating PPO against an outcome reward model on the same setup. The cost is multiplicative — k rollouts per step times T steps per solution times N problems, so k=8, T=6, N=50,000 is 2.4 million completer generations. Budget with a small k over many problems rather than a large k over few, since PRM training tolerates label noise better than narrow coverage, and note that MC annotation needs a verifiable gold answer, which is why nearly every published PRM is a math or code PRM.

**Q: Why can a Monte-Carlo-trained PRM be the wrong verifier even when its labels are accurate?**
**Short:** A Monte-Carlo label measures how often a prefix reaches the right answer, so it scores promise rather than validity and rewards invalid-but-recoverable steps.
A: Because a Monte-Carlo label is a value estimate, not a correctness judgement — it answers "how often does this prefix reach the right answer", which is a different question from "is this step valid". The two come apart in both directions: a logically invalid step that is easy to recover from scores high, because the completer simply routes around it, while a perfectly valid step that leads into a hard remainder scores low, because the completer fails downstream for reasons unrelated to that step. So an MC-trained PRM learns promise and a human-annotated PRM learns validity. That distinction determines the use: for search guidance — MCTS node scoring, beam pruning, deciding which branch to expand — promise is exactly the right signal and MC labels are both cheaper and better matched. For verification, where the claim is that a chain contains no invalid inference, promise is the wrong signal, and switching the aggregator to `min` does not rescue it because the underlying per-step score was never measuring validity. Pick the labelling method from the downstream use, and if you need both, train two models rather than one.

---

## 13. Best Practices

1. **Use reasoning models selectively** — profile which queries benefit from extended thinking, route only those to the reasoning tier.
2. **Expose reasoning traces** — for trust and debugging, show users the thinking process. Hosted APIs return only a summarized trace; open-weights models such as DeepSeek-R1 emit the full `<think>` block, which is the more transparent option when you control the serving stack.
3. **Combine with RAG for fact-intensive tasks** — reasoning solves logic; RAG provides facts; combining gives best accuracy.
4. **Set budget limits** — reasoning models can use arbitrarily many tokens; set max_tokens to avoid runaway costs.
5. **Use self-consistency for high-stakes decisions** — voting across 5-10 generations is cheap insurance for critical queries.

---


## 14. Case Study

**Scenario:** A DevOps platform company serves 5,000 engineering teams. Their SRE assistant must automatically diagnose production incidents: given a stack trace, logs, and recent git diff, it must identify root cause, generate a fix, and write a regression test. Their current non-reasoning chat model solves 38% of incidents correctly on first attempt. SLA: correct root cause within 90 seconds for p90 of incidents, cost under $0.50/incident. Every number in this case study is an illustrative figure for this fictional deployment, not a published vendor or company benchmark.

**Architecture:**

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    TRIGGER("Incident triggered<br/>PagerDuty alert")
    TRIAGE["Incident Triage Agent<br/>Collects stack trace, last 500 log lines,<br/>git diff of last 3 commits, deployment metadata<br/>Classifies severity: P1 / P2 / P3"]
    ROUTER["Model Router<br/>P3 low: claude-sonnet-5, effort=low<br/>P2 medium: gpt-5.6-terra, effort=medium<br/>P1 critical: gpt-5.6-sol, effort=high<br/>Timeout: P1 60s, P2 30s, P3 15s"]
    REASON["Reasoning Model - GPT-5.6 or Claude<br/>Parses stack trace, correlates logs,<br/>inspects git diff, generates root cause,<br/>fix patch, and regression test<br/>Output: structured JSON"]
    VALID["Validation Sandbox<br/>Apply patch to isolated container<br/>Run test suite - pytest, 120s timeout<br/>Pass: propose PR via GitHub API<br/>Fail: retry with self-correction, max 2x"]

    TRIGGER --> TRIAGE -- "structured incident context" --> ROUTER --> REASON --> VALID

    class TRIGGER req
    class TRIAGE io
    class ROUTER mathOp
    class REASON train
    class VALID base
```

```
Test-Time Compute Scaling — reasoning-budget effect (ILLUSTRATIVE figures for
this scenario, not vendor-published benchmarks). Note the knob differs by vendor:
Anthropic takes an effort level (output_config.effort) alongside adaptive thinking;
OpenAI takes reasoning.effort plus a max_completion_tokens ceiling. There is no
portable integer token budget.

  effort=low    / ~500 reasoning tokens:   gpt-5.6-terra — 12s, 65% solve rate
  effort=medium / ~2,000 reasoning tokens: gpt-5.6-terra — 28s, 78% solve rate
  effort=high   / ~10,000 reasoning tokens: gpt-5.6-sol  — 58s, 91% solve rate
  PRM reranking N=4:  gpt-5.6-terra x 4 + PRM — 35s, 84% solve rate (cheaper than sol)
```

**Key implementation — 3 Python code blocks:**

Block 1 — Reasoning model invocation with structured output:

```python
from __future__ import annotations
import json
import time
from dataclasses import dataclass
from typing import Any, Literal

import anthropic
import openai


@dataclass
class IncidentContext:
    incident_id: str
    stack_trace: str
    log_lines: str          # last 500 lines
    git_diff: str           # last 3 commits
    deployment_meta: str    # recent deploy info


@dataclass
class DiagnosisResult:
    root_cause: str
    confidence: float       # 0.0 - 1.0
    fix_patch: str          # unified diff format
    regression_test: str    # pytest test function
    thinking_tokens_used: int
    latency_seconds: float
    model_used: str


Severity = Literal["P1", "P2", "P3"]


async def diagnose_incident(
    ctx: IncidentContext,
    severity: Severity,
) -> DiagnosisResult:
    """Route to appropriate reasoning model based on severity."""

    prompt = _build_prompt(ctx)

    if severity == "P3":
        return await _diagnose_sonnet(prompt, ctx.incident_id)
    elif severity == "P2":
        return await _diagnose_terra(prompt, ctx.incident_id, budget=2000)
    else:  # P1
        return await _diagnose_sol(prompt, ctx.incident_id, budget=10000)


def _build_prompt(ctx: IncidentContext) -> str:
    return f"""You are an expert SRE diagnosing a production incident.

## Stack Trace
{ctx.stack_trace}

## Recent Logs (last 500 lines)
{ctx.log_lines}

## Git Diff (last 3 commits)
{ctx.git_diff}

## Deployment Metadata
{ctx.deployment_meta}

Analyze this incident and return a JSON object with exactly these fields:
{{
  "root_cause": "one-paragraph description of the root cause",
  "confidence": 0.0-1.0,
  "fix_patch": "unified diff format patch to fix the issue",
  "regression_test": "complete pytest test function that would catch this bug"
}}

Think step by step: (1) parse the stack trace to find the failing frame,
(2) correlate with log events to find the causal sequence,
(3) inspect the git diff for the introduced regression,
(4) formulate the root cause hypothesis,
(5) design the minimal fix,
(6) write a test that would have caught it."""


async def _diagnose_sonnet(prompt: str, incident_id: str) -> DiagnosisResult:
    """Claude Sonnet 5 with adaptive thinking at low effort, for P3."""
    client = anthropic.AsyncAnthropic()
    t0 = time.monotonic()
    response = await client.messages.create(
        model="claude-sonnet-5",
        max_tokens=8096,
        thinking={"type": "adaptive"},
        output_config={"effort": "low"},
        messages=[{"role": "user", "content": prompt}],
    )
    latency = time.monotonic() - t0
    text = next(
        (b.text for b in response.content if hasattr(b, "text")), ""
    )
    thinking_tokens = sum(
        getattr(b, "thinking", "").count(" ")
        for b in response.content
        if hasattr(b, "thinking")
    )
    parsed = _parse_json_output(text)
    return DiagnosisResult(
        **parsed,
        thinking_tokens_used=thinking_tokens,
        latency_seconds=latency,
        model_used="claude-sonnet-5",
    )


async def _diagnose_terra(
    prompt: str, incident_id: str, budget: int
) -> DiagnosisResult:
    """OpenAI gpt-5.6-terra with reasoning effort budget."""
    client = openai.AsyncOpenAI()
    t0 = time.monotonic()
    response = await client.chat.completions.create(
        model="gpt-5.6-terra",
        max_completion_tokens=budget + 2048,
        reasoning_effort="medium",
        messages=[{"role": "user", "content": prompt}],
        response_format={"type": "json_object"},
    )
    latency = time.monotonic() - t0
    text = response.choices[0].message.content or ""
    reasoning_tokens = getattr(
        response.usage, "completion_tokens_details", None
    )
    parsed = _parse_json_output(text)
    return DiagnosisResult(
        **parsed,
        thinking_tokens_used=getattr(reasoning_tokens, "reasoning_tokens", 0),
        latency_seconds=latency,
        model_used="gpt-5.6-terra",
    )


async def _diagnose_sol(
    prompt: str, incident_id: str, budget: int
) -> DiagnosisResult:
    client = openai.AsyncOpenAI()
    t0 = time.monotonic()
    response = await client.chat.completions.create(
        model="gpt-5.6-sol",
        max_completion_tokens=budget + 4096,
        reasoning_effort="high",
        messages=[{"role": "user", "content": prompt}],
        response_format={"type": "json_object"},
    )
    latency = time.monotonic() - t0
    text = response.choices[0].message.content or ""
    parsed = _parse_json_output(text)
    return DiagnosisResult(
        **parsed,
        thinking_tokens_used=0,
        latency_seconds=latency,
        model_used="gpt-5.6-sol",
    )


def _parse_json_output(text: str) -> dict[str, Any]:
    try:
        data = json.loads(text)
        return {
            "root_cause": data.get("root_cause", ""),
            "confidence": float(data.get("confidence", 0.0)),
            "fix_patch": data.get("fix_patch", ""),
            "regression_test": data.get("regression_test", ""),
        }
    except json.JSONDecodeError:
        return {
            "root_cause": text[:500],
            "confidence": 0.3,
            "fix_patch": "",
            "regression_test": "",
        }
```

Block 2 — PRM reranking for cost-quality optimization (production concern):

```python
from __future__ import annotations
import asyncio
from dataclasses import dataclass


@dataclass
class RankedDiagnosis:
    diagnosis: DiagnosisResult
    prm_score: float          # 0.0 - 1.0 from Process Reward Model
    rank: int


async def prm_reranked_diagnosis(
    ctx: IncidentContext,
    n_candidates: int = 4,
    model: str = "gpt-5.6-terra",
    budget_per_candidate: int = 1500,
) -> RankedDiagnosis:
    """
    Generate N candidate diagnoses, score each with a PRM,
    return the highest-scoring candidate.
    Cost: N × gpt-5.6-terra << 1 × gpt-5.6-sol, similar quality for P2 incidents.
    PRM is a smaller Claude Haiku model prompted to evaluate step correctness.
    """
    tasks = [
        _diagnose_terra(
            _build_prompt(ctx), ctx.incident_id, budget=budget_per_candidate
        )
        for _ in range(n_candidates)
    ]
    candidates = await asyncio.gather(*tasks)

    scored = await asyncio.gather(
        *[_score_with_prm(c, ctx) for c in candidates]
    )

    ranked = sorted(
        zip(candidates, scored), key=lambda x: x[1], reverse=True
    )
    best, best_score = ranked[0]
    return RankedDiagnosis(diagnosis=best, prm_score=best_score, rank=1)


async def _score_with_prm(
    diagnosis: DiagnosisResult, ctx: IncidentContext
) -> float:
    """
    Use Claude Haiku as a Process Reward Model.
    Scores the reasoning quality of the diagnosis (0.0-1.0).
    """
    import anthropic
    client = anthropic.AsyncAnthropic()
    prompt = f"""Rate the quality of this incident diagnosis (0.0-1.0).

Stack trace context: {ctx.stack_trace[:500]}

Diagnosis: {diagnosis.root_cause}
Fix patch: {diagnosis.fix_patch[:300]}

Score based on:
- Does the root cause correctly identify the failing frame?
- Is the fix targeted and minimal?
- Would the regression test catch this bug?

Return only a number between 0.0 and 1.0."""

    response = await client.messages.create(
        model="claude-haiku-5-5",
        max_tokens=1024,                   # headroom: adaptive thinking shares this budget
        output_config={"effort": "low"},   # a scoring call needs little reasoning
        messages=[{"role": "user", "content": prompt}],
    )
    try:
        # thinking blocks can come first, so pick the text block by type
        text = next(b.text for b in response.content if b.type == "text")
        return float(text.strip())
    except (ValueError, StopIteration):
        return 0.5
```

Block 3 — BROKEN -> FIX: ignoring thinking token budget and timeout:

```python
from __future__ import annotations
import asyncio


# BROKEN: No timeout on reasoning model call.
# gpt-5.6-sol with high reasoning effort can run for 5+ minutes on complex incidents.
# P1 incident needs answer in <60s — model overshoots budget.
async def broken_sol_call(prompt: str) -> str:
    import openai
    client = openai.AsyncOpenAI()
    response = await client.chat.completions.create(
        model="gpt-5.6-sol",
        max_completion_tokens=32768,   # no budget limit — model thinks indefinitely
        messages=[{"role": "user", "content": prompt}],
    )
    return response.choices[0].message.content or ""


# FIX: Set reasoning budget and apply asyncio timeout.
# If model exceeds timeout, fall back to cheaper faster model.
async def fixed_sol_with_timeout(prompt: str, timeout_s: float = 60.0) -> str:
    import openai
    client = openai.AsyncOpenAI()
    try:
        response = await asyncio.wait_for(
            client.chat.completions.create(
                model="gpt-5.6-sol",
                max_completion_tokens=12000,   # ~10000 reasoning + 2000 output
                reasoning_effort="high",
                messages=[{"role": "user", "content": prompt}],
            ),
            timeout=timeout_s,
        )
        return response.choices[0].message.content or ""
    except asyncio.TimeoutError:
        # Fallback to faster model — better partial answer than timeout
        return await fixed_terra_fallback(prompt)


async def fixed_terra_fallback(prompt: str) -> str:
    import openai
    client = openai.AsyncOpenAI()
    response = await client.chat.completions.create(
        model="gpt-5.6-terra",
        max_completion_tokens=4000,
        reasoning_effort="low",
        messages=[{"role": "user", "content": prompt}],
    )
    return response.choices[0].message.content or ""
```

**Pitfall 1 — Feeding entire log file to reasoning model wastes tokens:**

```python
# BROKEN: Pass 10,000 log lines to gpt-5.6-sol.
# Most log lines are unrelated — reasoning model must wade through noise.
# Token cost: ~30,000 tokens input; p99 latency 4 min.
def broken_build_context(logs: list[str]) -> str:
    return "\n".join(logs)  # all 10,000 lines

# FIX: Pre-filter logs to error-level lines ±30 lines of context around
# each error. Reduces input to 500-800 lines; 10x token reduction.
def fixed_build_context(logs: list[str]) -> str:
    error_indices = [i for i, l in enumerate(logs) if "ERROR" in l or "FATAL" in l]
    included = set()
    for idx in error_indices:
        for j in range(max(0, idx - 30), min(len(logs), idx + 30)):
            included.add(j)
    return "\n".join(logs[i] for i in sorted(included))
```

**Pitfall 2 — Treating reasoning model output as infallible:**

```python
# BROKEN: Auto-apply generated fix patch without validation.
# Reasoning models hallucinate plausible-looking but incorrect patches at a non-trivial rate.
async def broken_apply_fix(patch: str) -> None:
    import subprocess
    subprocess.run(["git", "apply", "-"], input=patch.encode(), check=True)
    # No test run — patch applied directly to production branch

# FIX: Always validate in isolated sandbox before proposing PR.
async def fixed_validate_and_propose(patch: str, test_code: str) -> dict[str, str]:
    import subprocess, tempfile, os
    with tempfile.TemporaryDirectory() as tmpdir:
        # Clone repo into tmpdir, apply patch, run tests
        subprocess.run(["git", "clone", "--depth=1", ".", tmpdir], check=True)
        result = subprocess.run(
            ["git", "apply", "-"], input=patch.encode(), cwd=tmpdir,
            capture_output=True,   # without this, result.stderr is None -> AttributeError
        )
        if result.returncode != 0:
            return {"status": "patch_failed", "error": result.stderr.decode()}
        test_result = subprocess.run(
            ["python", "-m", "pytest", "--timeout=120", "-x", "-q"],
            cwd=tmpdir, capture_output=True, timeout=150,
        )
        if test_result.returncode == 0:
            return {"status": "validated", "action": "open_pr"}
        return {"status": "test_failed", "output": test_result.stdout.decode()[:2000]}
```

**Pitfall 3 — Using high reasoning effort for all incidents wastes budget:**

```python
# BROKEN: Always use gpt-5.6-sol with max budget regardless of incident severity.
# P3 "CSS layout broke" incident costs $2.10 with gpt-5.6-sol; costs $0.04 with Sonnet 5
# (the same per-incident figures as the metrics table below — a ~50x overspend).
async def broken_always_sol(prompt: str) -> str: ...

# FIX: Tiered routing. Only P1 critical incidents use gpt-5.6-sol.
# P2: gpt-5.6-terra with budget=2000 or PRM reranking of 4 × gpt-5.6-terra.
# P3: claude-sonnet-5 with adaptive thinking at low effort.
# Cost per incident: P3=$0.04, P2=$0.18, P1=$2.10 avg.
```

**Metrics:**

All figures below are illustrative for this scenario.

| Metric | Non-reasoning baseline | Sonnet 5 (P3) | gpt-5.6-terra (P2) | gpt-5.6-sol (P1) |
|--------|-----------------|-----------------|--------------|---------|
| First-attempt solve rate | 38% | 61% | 79% | 91% |
| p50 latency | 8s | 14s | 28s | 52s |
| p99 latency | 22s | 35s | 68s | 88s |
| Cost per incident | $0.12 | $0.04 | $0.18 | $2.10 |
| Patch validation pass rate | 81% | 88% | 93% | 96% |
| False escalation rate | 31% | 19% | 8% | 4% |
| PRM rerank (4×gpt-5.6-terra) | — | — | 84%/35s/$0.72 | — |

**Interview Q&As:**

**Q: What is test-time compute scaling and how does it improve reasoning quality?**
Test-time compute scaling dedicates more compute at inference time (not training time) to improve answer quality. Rather than making a single pass, the model generates extended "thinking" traces — step-by-step chains of reasoning — before producing the final answer. A larger reasoning budget allows more exploration of alternative approaches and self-correction. Reasoning models demonstrate that a smaller model with 10x more reasoning compute outperforms a larger model with 1x compute on tasks requiring multi-step logic, math, or debugging.

**Q: When should you use PRM reranking instead of a single gpt-5.6-sol call?**
PRM reranking (generate N candidates with a cheaper model, score each, take the best) is cost-effective when N × cheaper_model_cost < single expensive_model_cost and when the task benefits from diverse reasoning paths. For P2 incidents: 4 × gpt-5.6-terra ($0.18 each) = $0.72 vs 1 × gpt-5.6-sol ($2.10) — PRM achieves 84% solve rate vs 91% for gpt-5.6-sol, at one-third the cost. PRM is less useful when candidates are too similar (low diversity) or when the PRM scorer itself is unreliable for the domain.

**Q: How do reasoning models differ from chain-of-thought prompting?**
Chain-of-thought prompting adds "think step by step" to the user prompt; the reasoning is visible in the output and uses standard output tokens (billed at output rate). Reasoning models (the OpenAI GPT-5.6 line, Claude with adaptive thinking) perform internal reasoning in a separate "thinking" phase before generating the final response; this thinking may be partially or fully hidden and uses a separate token budget, but it is NOT cheaper — reasoning tokens are not returned to you and are billed at the full output rate, which is why a hidden 50k-token chain can cost more than the answer you actually see. Reasoning model chains tend to be more self-consistent and self-correcting than CoT-prompted standard models because the model is specifically trained to reason before answering.

**Q: Why is a validation sandbox essential after a reasoning model generates a code fix?**
Reasoning models still emit syntactically plausible but semantically incorrect patches at a non-trivial rate — the reasoning process increases confidence but does not eliminate hallucination. A patch that looks correct may fail to compile, break unrelated tests, or introduce a subtle new bug. Running the fix in an isolated container with the test suite catches these cases before a PR is opened. The sandbox also provides ground-truth feedback for a retry loop: if the first fix fails validation, the agent can pass the test failure output back to the model for self-correction.

**Q: How do you choose the reasoning budget for a model in production?**
The reasoning budget controls how much the model may spend thinking before it produces the final answer. The knob is vendor-specific: Anthropic takes an `output_config.effort` level alongside adaptive thinking, OpenAI takes a `reasoning.effort` level plus a `max_completion_tokens` ceiling, and Gemini 3.x takes a `thinking_level` enum. More budget = better accuracy but higher cost and latency. Calibrate by running your eval set with exponentially increasing budgets (500, 1000, 2000, 4000, 8000) and plotting solve rate vs cost. The curve typically shows diminishing returns after a threshold — often 2000-4000 tokens for code debugging. Set the production budget at the knee of that curve. Apply higher budgets only for the highest-severity incidents where cost is less important than correctness.

**Q: What makes code debugging particularly well-suited for reasoning models versus standard LLMs?**
Code debugging requires multi-step logical deduction: (1) parse the stack trace to identify the fault, (2) trace backwards through the call chain, (3) correlate with external state (logs, recent changes), (4) form a causal hypothesis, (5) design a minimal fix, (6) verify the fix is consistent with all constraints. Standard LLMs tend to pattern-match to the most common bug for the given error type without thoroughly checking all evidence. Reasoning models systematically work through each step and self-correct when they detect contradictions — exactly the process an expert SRE uses, just codified as internal reasoning chains.
