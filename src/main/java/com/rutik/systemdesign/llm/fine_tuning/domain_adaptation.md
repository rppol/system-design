# Domain Adaptation
## 1. Concept Overview

Domain adaptation is the process of making a general-purpose LLM perform significantly better on a specialized domain — medical, legal, financial, scientific, code — through targeted fine-tuning. The domain may have specialized vocabulary, reasoning patterns, stylistic conventions, or factual content that wasn't well-represented in the base model's pre-training data.

Two primary techniques: (1) continued pre-training (CPT) on a large domain corpus using the standard causal language modeling (CLM) objective — teaches the model domain vocabulary, entities, and knowledge structures; (2) domain-specific [instruction tuning](instruction_tuning.md) — teaches the model domain-specific task behavior and style. The most effective approach is the "domain-then-instruct" pipeline: CPT first (add domain knowledge), then instruction tuning (teach domain-specific behavior).

See also: [Continual Learning and Test-Time Memory](../data_flywheels_and_continuous_learning/continual_learning_and_test_time_memory.md) for measured forgetting effects and where new knowledge should live (weights, adapters, retrieval or memory).

---

## 2. Intuition

> **One-line analogy**: Domain adaptation is like sending an intelligent generalist to medical school — they already have reasoning and language skills; you're adding specialized knowledge on top.

**Mental model**: A general-purpose LLM trained on web data has seen some medical text, but it's a tiny fraction of the training corpus. Medical concepts, drug names, clinical abbreviations, ICD codes, and clinical reasoning patterns are underrepresented. Continued pre-training on 100B tokens of medical literature teaches the model to predict medical text with high accuracy — the model learns medical vocabulary, frequent co-occurrences, and medical knowledge structures. Then instruction tuning on medical Q&A teaches it to apply this knowledge in a clinician-helpful way.

**Why it matters**: General LLMs underperform domain-expert humans on specialized tasks not because they lack intelligence, but because they lack domain-specific knowledge and conventions. Domain adaptation bridges this gap at a fraction of the cost of training from scratch.

**Key insight**: Continued pre-training and instruction tuning are complementary — CPT adds knowledge capacity; instruction tuning teaches the model to express that knowledge correctly. Doing only one of the two is significantly less effective than the combination.

---

## 3. Core Principles

- **Continued pre-training teaches knowledge; instruction tuning teaches behavior**: CPT learns domain vocabulary, facts, and structures. Instruction tuning learns domain-specific response style, format, and task handling.
- **Catastrophic forgetting is the primary risk**: Fine-tuning on domain data can cause the model to lose general capabilities. Mitigation: low LR, PEFT, data mixing.
- **Domain data quality matters more than quantity**: A 10B token high-quality medical corpus (peer-reviewed literature, clinical notes) produces better domain adaptation than 100B tokens of scraped web text tagged as "medical."
- **Tokenizer alignment**: If the domain has high-frequency vocabulary not in the base tokenizer's vocabulary, every domain-specific term requires multiple tokens — creating inefficiency and subtle meaning representation issues.
- **Evaluation requires domain experts**: General LLM benchmarks don't capture domain-specific accuracy; domain-expert-designed evaluations are the ground truth.

---

## 4. Types / Architectures / Strategies

"Domain adaptation" names an outcome, not a method. There are six ways to reach it, and picking between them is the first and most expensive decision in the project — the gap between the cheapest and the dearest is several orders of magnitude in cost.

**The five approaches.**

| Approach | Domain knowledge | General capability | Cost | Applies when |
|----------|-----------------|--------------------|------|--------------|
| General model + prompting | Base level | Full | None | Domain is adjacent to general web text |
| [RAG](../rag_fundamentals/rag_fundamentals.md) | Retrieved at query time | Full | Low | Knowledge is lookupable and changes often |
| Instruction tuning only | Base + task format | Good | Low (10-100x cheaper than CPT) | Behavior and format are needed, not knowledge |
| CPT only | High | Moderate risk | High | Knowledge without a conversational surface |
| CPT + instruction tuning ("domain-then-instruct") | Excellent | Good, with mixing | High | Production domain assistant |
| Train from scratch | Optimal | Limited to training mix | Very high | Extreme specialization (BloombergGPT) |

CPT and instruction tuning are complementary, not alternatives: CPT adds knowledge capacity, instruction tuning teaches the model to express it. Doing only one is materially weaker than the pipeline.

**Within CPT, three sub-strategies then have to be chosen.**

*Weight strategy — how much of the model may move.*

| Strategy | Forgetting risk | Domain depth | Applies when |
|----------|-----------------|--------------|--------------|
| Full-weight CPT | High — needs active monitoring | Deepest representational change | Large vocabulary/structure shift; budget for eval infrastructure |
| LoRA CPT at r=64-128 | Near zero — base is frozen | Shallower; measurably behind full CPT | Forgetting is the dominant concern, or GPU memory is the binding constraint |

*Mix ratio — how much general data rides along with the domain corpus.* This is a Pareto dial, not a right answer: more general data buys less forgetting and less domain gain, monotonically. Conservative is 80% domain / 20% general; aggressive is 95% / 5%. Below ~5% the general gradient signal is overwhelmed entirely.

*Learning-rate schedule — the shape, not just the peak.*

| Schedule | Adaptation | Forgetting | Applies when |
|----------|------------|------------|--------------|
| Constant at the base run's final LR | Worst | Least | Never the right default — adaptation stalls |
| Re-warm to 0.5x eta_max, re-decay | Good | Low | Forgetting-sensitive runs |
| Re-warm to 1.0x eta_max, re-decay | Better | Moderate | The general-purpose choice |
| Re-warm to 2.0x eta_max, re-decay | Best | Most | Strong distribution shift, forgetting budget available |

Re-warm and re-decay are both load-bearing: skip the warm-up and steps are too small to move representations; skip the decay and the weights never settle.

**Forgetting mitigations, ranked by what practitioners actually use.**

| Mitigation | Effectiveness | Cost | Verdict |
|------------|---------------|------|---------|
| Data mixing (15-20% general) | Highest | ~10 lines of code | The default |
| Eval during training (MMLU/GSM8K per checkpoint) | Detection, not prevention | Eval harness + GPU time | Mandatory alongside mixing |
| Low learning rate (5e-5 vs 1e-4) | Moderate | Slower adaptation | Pair with the schedule choice above |
| PEFT / LoRA for CPT | Total (forgetting is impossible) | Less domain depth | When depth can be traded away |
| Replay buffer (5-10% original pre-training data) | Good | Original data often unavailable | Substitute C4 / The Pile |
| EWC (Fisher-weighted anchoring) | Comparable to mixing | ~48GB extra resident memory on an 8B model | Theoretically sound, practically skipped |

**Orthogonal: tokenizer adaptation.** Independent of every choice above, decide whether to extend the vocabulary. Measure fertility first — tokens emitted per source word — and extend only when it sits well above 1.1, because base tokenizers already cover most medical and legal vocabulary and a non-standard tokenizer costs deployment complexity for the rest of the model's life. when you do extend, initialize new embeddings from the average of their sub-token embeddings rather than randomly.

See also: [Transfer Learning and Domain Adaptation](../../ml/transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md) for the classical-ML view (covariate, label and concept shift, importance weighting, test-time adaptation).

---

## 5. Architecture Diagrams

### Domain-Then-Instruct Pipeline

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

    Base(["General-Purpose Base Model\n(LLaMA-3-8B, Mistral-7B)"]) --> CPT
    CPT["Phase 1: Continued Pre-Training\nDataset: 10B–100B domain tokens + 15% general\nObjective: next-token prediction (all tokens)\nLR: 5e-5 to 1e-4 | Duration: 1–5 days (8×A100, 13B)"] --> DomainBase
    DomainBase["Domain Knowledgeable Base Model\n– Rich domain vocabulary representations\n– Domain entity co-occurrence patterns\n– Domain knowledge in weights"] --> SFT
    SFT["Phase 2: Domain Instruction Tuning\nDataset: 10K–500K domain (instruction, response) pairs\nObjective: SFT with label masking\nLR: 1e-4 to 3e-4 (LoRA) or 1e-5 (full FT) | Duration: hours"] --> Assistant
    Assistant(["Domain Assistant Model\n– Expresses domain knowledge helpfully\n– Follows domain task conventions\n– Maintains epistemic humility"])

    class Base,DomainBase base
    class CPT,SFT train
    class Assistant io
```

Skipping Phase 1 (pure instruction tuning on a general base) risks the model hallucinating domain facts it never learned — Phase 1 first writes domain knowledge into weights, Phase 2 teaches the model how to express it helpfully.

### Forgetting Risk by Training Approach
```
Risk Level:
High   |  Pure domain full FT (no mixing)
       |
       |  Domain full FT with data mixing
       |
Medium |  Domain LoRA (r=64) without mixing
       |
       |  Domain LoRA (r=16) with mixing
       |
Low    |  Domain instruction tuning only (no CPT)
         ──────────────────────────────────────────→
                    Increasing Intervention
```

---

## 6. How It Works — Detailed Mechanics

### 6.1 Continued Pre-Training (CPT)

Standard next-token prediction on large domain corpora:

```python
from transformers import AutoModelForCausalLM, AutoTokenizer, TrainingArguments, Trainer
from datasets import load_dataset

# Load base model
model = AutoModelForCausalLM.from_pretrained("meta-llama/Meta-Llama-3-8B")
tokenizer = AutoTokenizer.from_pretrained("meta-llama/Meta-Llama-3-8B")

# Domain corpus (packed into sequences)
domain_dataset = load_dataset("path/to/medical_corpus")

def tokenize_and_pack(examples, block_size=2048):
    """Tokenize and pack into fixed-length sequences for efficient CPT."""
    tokenized = tokenizer("\n\n".join(examples["text"]))
    total = len(tokenized["input_ids"])
    result = {
        "input_ids": [tokenized["input_ids"][i:i+block_size]
                     for i in range(0, total - block_size + 1, block_size)]
    }
    result["labels"] = result["input_ids"].copy()  # CLM: labels = input_ids
    # No label masking — predict ALL tokens (this is pre-training, not SFT)
    return result

# CPT training arguments
training_args = TrainingArguments(
    output_dir="./medical-llama-cpt",
    per_device_train_batch_size=4,
    gradient_accumulation_steps=16,  # effective batch = 64
    learning_rate=1e-4,              # lower than initial pre-training; higher than SFT
    num_train_epochs=1,              # typically 1 epoch over large corpus
    lr_scheduler_type="cosine",
    warmup_ratio=0.01,
    bf16=True,
    save_steps=1000,
    logging_steps=100,
    # Data mixing: interleave domain data with general data
)
```

CPT learning rate selection:
```
Initial pre-training:    1e-3 to 3e-4 (high LR for learning from scratch)
Continued pre-training:  5e-5 to 1e-4 (moderate LR; don't disrupt existing weights too much)
Instruction tuning:      1e-4 to 3e-4 for LoRA (very fine adjustment)

Why CPT uses higher LR than SFT:
  CPT changes substantial domain knowledge representations
  SFT adjusts behavioral patterns with minimal knowledge changes
```

**What it means.** "CPT is just pre-training again, on a narrower diet — no masking, no instructions, every single token graded."

That one line in the code, `# No label masking — predict ALL tokens`, is the whole difference from SFT. It is also what makes CPT's progress measurable in a way SFT's is not: because the loss covers every token, `exp(loss)` is a directly interpretable perplexity on the domain corpus.

| Symbol | What it is |
|--------|------------|
| `labels = input_ids.copy()` | Every position is graded; no `-100` anywhere, unlike SFT |
| `block_size=2048` | Documents are concatenated and sliced into fixed 2048-token blocks |
| CLM loss | Mean negative log-likelihood per token, in nats, over the whole block |
| `exp(loss)` | Perplexity — the model's effective number of equally-likely next tokens |
| `1e-4` | CPT learning rate: above full-weight SFT's `1e-5`, below pre-training's `3e-4` (LoRA SFT runs higher, 1e-4 to 3e-4, because the adapter starts from zero) |
| effective batch | `per_device 4 × grad_accum 16 = 64` sequences per update |

**Walk one example.** Illustrative CLM losses on a held-out slice of the domain corpus, converted to perplexity:

```
  checkpoint              loss (nats/token)     perplexity = exp(loss)
  base model, pre-CPT           2.8              exp(2.8) = 16.44
  after CPT                     2.1              exp(2.1) =  8.17

  loss delta   2.8 - 2.1 = 0.7 nats
  ppl ratio    16.44 / 8.17 = exp(0.7) = 2.01     ->  perplexity halved
```

Perplexity is the more honest number to report because it is a *count*, not an abstract score: 16.44 means the model was effectively choosing among 16 plausible next tokens; 8.17 means 8. Note the leverage — a loss drop that looks small, 0.7 nats, is a 2.01× perplexity improvement, because the relationship is exponential. A 0.1-nat improvement is already `exp(0.1) = 1.105`, or 10.5%. Read CPT loss curves with that exponent in mind or you will badly under-read your own progress.

**Why the learning rate sits in the middle.** Initial pre-training starts from noise, so large steps are safe and necessary. SFT starts from a model that is already right and only needs its behaviour nudged, so steps must be tiny. CPT starts from a model that is right about English and wrong about the domain — it needs to move representations substantially without destroying them. `5e-5` to `1e-4` is that compromise, and the case study's forgetting incident is what happens at the aggressive end of it.

**The schedule shape matters as much as the peak.** The config above does not just pick a
learning rate, it picks a *shape*: linear warmup, then cosine decay. That is deliberate, and
Ibrahim et al. (TMLR 2024, [arXiv:2403.08763](https://arxiv.org/abs/2403.08763)) is the study
that measured why. Pre-training on 300B tokens of the Pile and continuing on SlimPajama (weak
shift) or German Common Crawl (strong shift), they compared holding the LR constant at the
base run's final value against **re-warming and re-decaying** it:

```
  base pre-training:  eta_max = 3e-4  ->  cosine  ->  eta_min = 3e-5

  CPT strategy                       adaptation to domain     forgetting
  ----------------------------------------------------------------------
  constant at eta_min (3e-5)              worst                least
  re-warm to 0.5x eta_max (1.5e-4)        good                 low
  re-warm to 1.0x eta_max (3e-4)          better               moderate
  re-warm to 2.0x eta_max (6e-4)          best                 most

  In every case: linear re-warmup, then cosine re-decay to 0.1 x eta_max
  over the CPT token budget.
```

Both halves are load-bearing. Skipping the re-warm leaves the model at the tail of the
previous cosine, where steps are too small to move representations and adaptation stalls;
skipping the re-decay leaves it at a high LR at the end of the run, where the weights never
settle. Re-warm and re-decay together dominate either constant baseline on adaptation for both
shifts, and `eta_max` is then a single dial trading adaptation against forgetting in the same
direction — higher gives you more of both.

**The spike is partly self-inflicted, and that is diagnostic.** Re-warming causes a loss
increase on the previous distribution *even with no distribution shift at all*: continuing to
pre-train Pile-on-Pile with `eta_max = 3e-4` still raised Pile validation loss by about 0.1
at its peak. So the first-thousand-step loss jump you see at the start of CPT is not proof
that your domain corpus is hostile — some of it is just the optimizer being re-energized.
Distinguish them by running a short same-distribution control, or by checking whether the
curve recovers as the cosine re-decays.

Two consequences for how you start a run. If you control the base checkpoint, take a
**non-decayed** one from mid-pre-training so the LR transitions smoothly instead of having to
climb back up — this is what DeepSeek-V2 did for its 6T-token continued pre-training, together
with 30% replay of the original data. And if you expect to continue pre-training repeatedly,
an *infinite* LR schedule (warmup, then a long constant plateau across tasks, with a final
exponential decay whenever you decide to stop) sidesteps re-warming entirely and does not
commit you to a fixed token budget up front.

### 6.2 Data Mixing Strategy

Pure domain corpus fine-tuning without mixing causes catastrophic forgetting:

```
Pure domain training (wrong for CPT):
  100% medical text → model forgets general language patterns
  After CPT: "What is the capital of France?" → garbled response
  After CPT: Coding tasks → significantly degraded

Data mixing (correct):
  Mix domain corpus with general instruction data
  Typical ratios:
    Conservative: 80% domain + 20% general
    Aggressive:   95% domain + 5% general

  Why mixing works:
    5-20% general data provides enough gradient signal
    to maintain general capabilities
    100% domain data overwhelms this signal

Mixing implementation:
  from datasets import interleave_datasets
  mixed_dataset = interleave_datasets(
      [domain_dataset, general_dataset],
      probabilities=[0.85, 0.15],
      seed=42
  )
```

### Choosing the Mix Ratio — the Pareto Tradeoff

```mermaid
xychart-beta
    title "General-data mix ablation (legal CPT)"
    x-axis ["5%", "10%", "15%", "20%", "30%"]
    y-axis "percent" 0 --> 20
    bar "MMLU forgetting" [8.1, 5.4, 4.3, 2.1, 0.9]
    line "LegalBench F1 gain" [18.3, 17.1, 16.8, 16.2, 13.7]
```

Bars = MMLU forgetting (absolute % drop); line = LegalBench F1 gain (+%).
Raising the mix shrinks forgetting fast while domain gain barely moves — until 30%,
where the gain finally drops off. 20% is the knee (Pareto-optimal): near-minimal
forgetting (-2.1%) while keeping almost the full domain improvement (+16.2%).
Below 10%, forgetting is unacceptable.

**In plain terms.** "Keep feeding the model a steady trickle of the old world while you teach it the new one — otherwise it overwrites what it already knew."

`probabilities=[0.85, 0.15]` is a sampling rule, not a split: at every step the loader draws from the general corpus 15% of the time. The general gradient arrives *continuously*, mixed into every batch, which is why it works and why a separate general-data phase afterward does not.

| Symbol | What it is |
|--------|------------|
| `interleave_datasets` | Sampler that draws from multiple corpora per example, not per phase |
| `probabilities=[0.85, 0.15]` | Per-draw sampling odds — domain 85%, general 15% |
| general mix % | Share of the total CPT token budget spent on non-domain text |
| MMLU regression | Absolute percentage-point drop in general knowledge vs the base model |
| LegalBench F1 gain | Absolute percentage-point domain improvement vs the base model |
| `seed=42` | Fixes the interleaving order so the run is reproducible |

**Walk one example.** The Section 14 case study's 500B-token budget, redistributed at each mix ratio:

```
  corpus                                          tokens
  SEC EDGAR contracts                              180B
  Court opinions                                   120B
  Legal textbooks and treatises                     80B
  Bar exam prep materials                           20B
                                                  -----
  domain subtotal                                  400B
  General mix (The Pile subset)                    100B
                                                  -----
  total CPT corpus                                 500B      100/500 = 20% general

  holding the 500B budget fixed, each candidate ratio buys:
    5%  ->   25B general,  475B domain
   10%  ->   50B general,  450B domain
   15%  ->   75B general,  425B domain      <- the "75B" the case study cites
   20%  ->  100B general,  400B domain      <- selected
   30%  ->  150B general,  350B domain
```

**Now price each step of the ablation as a trade.** Every extra 5% of general data buys back some forgetting and costs some domain gain. Divide the two and the knee stops being a judgement call:

```
  step        forgetting saved   domain gain given up   points bought per point spent
  ------------------------------------------------------------------------------------
   5% -> 10%       2.7 pts              1.2 pts                  2.25     good trade
  10% -> 15%       1.1 pts              0.3 pts                  3.67     good trade
  15% -> 20%       2.2 pts              0.6 pts                  3.67     good trade
  20% -> 30%       1.2 pts              2.5 pts                  0.48     BAD trade
```

The ratio stays comfortably above 1.0 for every step up to 20%, then collapses to 0.48 — the first move where you pay more domain quality than you recover general quality. That sign change *is* the Pareto knee the chart describes, and it is why 20% was selected rather than 15% or 30%. Note that the ratio is flat at 3.67 across two consecutive steps, which is the signature of being on a plateau rather than at an optimum: 15% and 20% are both defensible, and the case study chose the safer end.

**Why even 5% general data changes the outcome.** Gradient direction is set by what is in the batch. At 100% domain, every update points the same way and nothing ever pulls back toward general competence; drift compounds unopposed across tens of thousands of steps. At 5%, roughly one example in twenty pushes back — small, but it converts unopposed drift into an equilibrium. That is why the jump from 0% to 5% matters far more than the jump from 15% to 20%, and why the section calls mixing the single most effective mitigation.

### 6.3 The Domain-Then-Instruct Pipeline

The most effective domain adaptation approach:

```
Phase 1: Continued Pre-Training
  Input: base model (LLaMA-3-8B)
  Data: 1B-100B tokens of domain text (+ 15% general mix)
  Objective: CLM (next-token prediction on all tokens)
  LR: 5e-5 to 1e-4
  Duration: 1-3 days on 8× A100
  Output: domain-knowledgeable base model

  Examples of phase 1 data:
    Medical: PubMed papers, clinical trial reports, medical textbooks,
             clinical notes (de-identified), drug monographs
    Legal:   Legal opinions, statutes, contracts, legal textbooks
    Finance: 10-K/10-Q filings, financial news, analyst reports, textbooks

Phase 2: Domain-Specific Instruction Tuning
  Input: phase 1 domain base model
  Data: 10K-500K domain-specific (instruction, response) pairs
  Objective: SFT (CLM with label masking on instruction tokens)
  LR: 1e-4 to 3e-4 (LoRA) or 1e-5 (full FT)
  Duration: hours on 1-4× A100
  Output: domain-specific assistant model

  Examples of phase 2 data:
    Medical: Clinical Q&A pairs, diagnosis differential questions,
             drug interaction questions, medical documentation tasks
    Legal:   Contract analysis, case law Q&A, legal research tasks
    Finance: Financial analysis Q&A, earnings summary tasks, risk assessment

Why this ordering?
  CPT builds vocabulary and knowledge → instruction tuning can express it
  If instruction-only: model doesn't know domain facts, even if it wants to express them
  If CPT-only: model knows domain facts but expresses them like training text (not user-friendly)
```

**The idea behind it.** "Pick your token budget from arithmetic, not ambition — training compute is `6 × params × tokens`, and that number decides your GPU bill before you launch anything."

The `1B-100B tokens` range above spans a hundredfold difference in cost. Two standard ratios turn that range into a decision: tokens-per-parameter tells you whether the budget is sane, and `6ND` tells you what it costs.

| Symbol | What it is |
|--------|------------|
| `N` | Model parameter count — 8e9 for LLaMA-3-8B |
| `D` | Training tokens consumed |
| `6ND` | Total training FLOPs: ~2 per forward MAC, ~4 per backward, per parameter per token |
| `D/N` | Tokens per parameter — Chinchilla's compute-optimal point is about 20 |
| MFU | Model FLOPs utilization: fraction of peak the run actually achieves, typically 35-50% |
| A100 peak | 312 TFLOPS BF16 with sparsity off |

**Walk one example.** The Section 14 CPT ablation (50B, 100B, 200B, 500B tokens on an 8B model), scored on both ratios and against its own reported F1 gains:

```
  tokens D    D/N tok/param    6ND FLOPs     LegalBench F1 gain   marginal gain
  ---------------------------------------------------------------------------
     50B          6.2          2.4e21             +9 pts             --
    100B         12.5          4.8e21            +13 pts           +4 pts
    200B         25.0          9.6e21            +15 pts           +2 pts
    500B         62.5          2.4e22            +16 pts           +1 pt

  Chinchilla compute-optimal for N=8e9:  20 x 8e9  =  160B tokens
```

The elbow lands at 200B, which is `25` tokens per parameter — essentially Chinchilla's `20`. That is not a coincidence: past the compute-optimal point, extra tokens buy progressively less because the model's capacity, not the data, has become the binding constraint. Pushing to 500B costs `2.5×` the FLOPs of 200B for **one** additional F1 point, exactly the "in retrospect, 200B would have achieved nearly equivalent results at 40% of the compute cost" the case study concludes. Priced in GPU-hours (see the next block): 200B needs ~21,000 A100-hours against ~53,000 for 500B, so that final F1 point cost ~32,000 A100-hours.

**Sanity-check any stated wall clock against `6ND` before you trust it.** The case study's *initial* plan read 64× A100 for ~4 days on an $18,000 budget:

```
  GPU-hours available   64 x 4 x 24                        =     6,144
  cost implied          $18,000 / 6,144                    =  $2.93 per GPU-hour   (plausible)

  FLOPs available at 40% MFU
    6,144 x 3600 s x 3.12e14 x 0.40                        =  2.76e21 FLOPs
  FLOPs required for D = 500B
    6 x 8e9 x 500e9                                        =  2.40e22 FLOPs

  shortfall  2.40e22 / 2.76e21  =  8.7x
  tokens that 4 days on 64 A100 actually buys at 40% MFU  =  2.76e21 / (6 x 8e9)  =  57.5B
  days needed for the full 500B at 40% MFU                =  34.8 days
```

To consume 500B tokens in 6,144 GPU-hours would require 348% of an A100's peak throughput, which is not a thing — so that plan was rejected and the run was rebudgeted at ~53,000 A100-hours (64 GPUs for ~35 days). The lesson is the method: `6ND ÷ (GPUs × peak × MFU)` gives your wall clock in one line, and running it *before* provisioning is the difference between a 4-day plan and a 35-day invoice. Assume 40% MFU unless you have measured your own.

### 6.4 Catastrophic Forgetting Mitigation

```
Forgetting symptoms:
  - Model can't answer simple general questions ("What's 2+2?")
  - Coding ability degrades significantly
  - English grammar errors appear in responses
  - Model reverts to domain-text style (no longer follows instructions)

Mitigation strategies (use in combination):

1. PEFT (LoRA for CPT):
   Freeze base weights → forgetting impossible
   But: CPT requires more full-weight update signal for deep domain shift
   Compromise: LoRA at r=64 or r=128 for CPT if forgetting is a concern

2. Low learning rate:
   CPT LR: 5e-5 (conservative) instead of 1e-4 (aggressive)
   Lower LR → smaller per-step weight changes → less forgetting

3. Data mixing (most effective):
   15-20% general data in CPT mix
   Continuously provides gradient signal to maintain general capabilities

4. EWC (Elastic Weight Consolidation):
   Penalize changes to weights that were important for previous tasks
   Compute Fisher information matrix → high-importance weights change less
   Rarely used in practice: computationally expensive; data mixing is simpler

5. Replay buffer:
   Mix a small fraction (5-10%) of original pre-training data
   With domain data during CPT
   Exact original data may not be available; use similar general corpus (C4, The Pile)

6. Evaluation during training (most practical):
   Monitor general benchmarks (MMLU, GSM8K) at each checkpoint
   Stop training or reduce LR if general capability degrades >5%
```

**What the formula is telling you.** "Forgetting is not a feeling, it is a subtraction — the same benchmark, before and after, and the gap is the number you govern the run with."

Every mitigation above is judged by one arithmetic: `regression = score_after - score_before` on a benchmark the domain training never touches. Fix the benchmark and the split before training starts, or the comparison means nothing.

| Symbol | What it is |
|--------|------------|
| MMLU | General-knowledge benchmark; the primary forgetting tripwire |
| HumanEval | Code benchmark; degrades first and fastest during non-code CPT |
| regression | `after - before`, in absolute percentage points, always negative when forgetting |
| alert threshold | Pre-committed limit that halts the run — 4% MMLU, 8% HumanEval here |
| acceptance threshold | Pre-committed ship/no-ship limit — 5% MMLU, 8% HumanEval |
| checkpoint interval | 1,000 gradient steps, so a bad trend is caught within one interval |

**Walk one example.** The case study's forgetting incident and recovery, read as deltas against the fixed base-model baseline:

```
  step        MMLU regression    event
  --------------------------------------------------------------------
  0                0.0           base model baseline, frozen reference
  7,000           -5.2           ALERT: exceeds the -4.0 threshold
                                 -> training paused, LR 8e-5 -> 4e-5 (2x cut)
  10,000          -2.8           recovered 2.4 pts over 3,000 steps
  end of CPT      -2.1           within the -5.0 acceptance threshold
  after SFT       -2.4           LoRA phase added only 0.3 pts more

  HumanEval:  after CPT -3.8   ->  after SFT -4.1   (also +0.3 from SFT)

  final budget consumed
    MMLU        2.4 / 5.0  =  48.0% of the allowed regression
    HumanEval   4.1 / 8.0  =  51.2% of the allowed regression
```

Three things fall out of that table. **Forgetting is reversible while training continues** — halving the LR recovered 2.4 points, so an alert is a steering signal, not a write-off. **The SFT phase contributed almost nothing to forgetting**, 0.3 points on each benchmark, because it ran under LoRA with frozen base weights; essentially all the damage came from full-weight CPT, which is exactly the split the section's mitigation list predicts. And **detection cadence is what made the save possible**: at 1,000-step checkpoints the alert fired at step 7,000; evaluating only at the end would have surfaced it after four days of GPU time.

**On EWC.** The section names Elastic Weight Consolidation and its Fisher information matrix without writing the rule out; stated plainly, it is "charge the model rent for moving weights that mattered before, and let the unimportant ones move free." Each parameter gets an importance score `F_i` from the Fisher information, and the loss gains a penalty proportional to `F_i × (drift)²`:

```
  penalty contribution for one weight, drift = 0.1, lambda = 1

    F = 100.00   ->  0.5 x 100.00 x 0.1^2  =  0.50000    heavily anchored
    F =   1.00   ->  0.5 x   1.00 x 0.1^2  =  0.00500    mildly anchored
    F =   0.01   ->  0.5 x   0.01 x 0.1^2  =  0.00005    effectively free

  same drift, 10,000x difference in penalty
```

**Why it stays theoretical.** The Fisher term needs one importance value per parameter, plus a frozen copy of the original weights to measure drift against. On the 8B model in the case study:

```
  Fisher diagonal, fp32    8e9 x 4 bytes   =  32 GB
  frozen theta*, bf16      8e9 x 2 bytes   =  16 GB
                                              -----
  extra resident memory                        48 GB   -- more than a whole A100 80GB's
                                                          remaining headroom during CPT
```

Data mixing achieves comparable protection for zero extra memory and roughly ten lines of code. That is the entire reason the section calls EWC "rarely used in practice" — not that it fails, but that a 48GB tax buys something you can get for free.

### 6.5 Tokenizer Adaptation

For domains with high-frequency specialized vocabulary:

```
Problem:
  Tokenizer trained on general web text splits domain terms:
  "myocardial" → ["my", "ocard", "ial"] (3 tokens)
  "BRCA1" → ["BR", "CA", "1"] (3 tokens)
  "COVID-19" → ["CO", "VID", "-", "19"] (4 tokens)

  Each split term consumes more context window space
  And the model must learn the relationship between sub-tokens to understand the term

Domain-specific tokenizer extension:
  1. Identify high-frequency domain terms (>1000 occurrences in domain corpus)
  2. Add them as new vocabulary tokens
  3. Initialize their embeddings (input embedding + output embedding):
     Option A: average of existing sub-token embeddings
     Option B: random initialization (requires more training to learn)
  4. Continue pre-training with expanded vocabulary

  When worth it:
    - Domain has extremely specialized vocabulary (genomics, chemistry)
    - Context window is a constraint (many multi-token domain terms waste window)
  When NOT worth it:
    - Domain vocabulary overlap with general English is high
    - Adding vocab changes the tokenizer structure (complicates deployment)
```

```
fertility = tokens_emitted / words_source

  embedding_cost = new_tokens x d x 2   <- input table + output table, each d-dimensional
```

**Put simply.** "If your domain's most common words each cost three tokens instead of one, you are renting a smaller context window than you paid for."

The measurable quantity is fertility — tokens emitted per word. A tokenizer well-matched to the text sits near 1.0; the splits above are fertility 3 and 4 on exactly the terms that appear most often in domain text.

| Symbol | What it is |
|--------|------------|
| fertility | Tokens produced per source word; 1.0 is ideal, higher is waste |
| `"myocardial" → 3 tokens` | Fertility 3 on a term appearing constantly in clinical text |
| `"COVID-19" → 4 tokens` | Fertility 4; punctuation and digits fragment badly |
| domain-term share | Fraction of words in a document that are specialized vocabulary |
| vocabulary extension | Adding terms as new tokens, dropping their fertility to 1 |
| embedding cost | `new_tokens × d × 2` — both input and output embedding tables grow |

**Walk one example.** A 1,000-word clinical document where 15% of words are domain terms at fertility 3:

```
  domain terms      1,000 x 0.15 = 150 words  x 3 tokens  =    450 tokens
  ordinary English  1,000 x 0.85 = 850 words  x 1 token   =    850 tokens
                                                              ----------
  total                                                        1,300 tokens

  fertility  =  1,300 / 1,000  =  1.30

  after extending the vocabulary (domain terms -> 1 token each)
    150 x 1 + 850 x 1  =  1,000 tokens        saving 300 tokens = 23.1%

  what that means for a 2048-token window
    before extension   2048 / 1.30  =  1,575 words of real content
    after  extension   2048 / 1.00  =  2,048 words of real content
                                       -----
                                       +473 words, a 30% larger effective window
```

**And what the extension costs.** Adding 5,000 domain terms to LLaMA-3-8B (`d = 4096`) grows two tables, input and output embeddings:

```
  5,000 new tokens x 4,096 dims x 2 tables  =  40,960,000 parameters

  as % of the 8B base   40,960,000 / 8,000,000,000  =  0.512%
```

Half a percent of the model for a 30% larger effective window is a good trade *if* your fertility is genuinely 1.30. Measure it first — tokenize 1,000 real domain documents, divide tokens by words, and only act if the number is well above 1.1. The section's caution is the reason: base tokenizers already cover most medical and legal vocabulary, so teams routinely pay the extension cost and the deployment complexity of a non-standard tokenizer to recover fertility 1.05, which was never the bottleneck.

**Why initialization method decides whether this works.** Those 40,960,000 new parameters start with no meaning at all. Averaging the sub-token embeddings (Option A) places `"myocardial"` at the centroid of `["my", "ocard", "ial"]` — already close to correct, since that is roughly what the model was composing anyway. Random initialization (Option B) drops it in an arbitrary location and every occurrence during CPT must drag it back across the embedding space. Same final architecture, radically different token budget to converge, which is why Option A is the default in practice.

---

## 7. Real-World Examples

### BioMedLM (Stanford CRFM + MosaicML, 2022)
- A **2.7B-parameter** GPT-style model trained **from scratch** on PubMed abstracts and
  full texts — not a LLaMA continued-pre-training run (the 2.7B is parameters, not tokens)
- Custom PubMed-trained tokenizer, so biomedical terms are single tokens
- Scored 50.3% on MedQA (USMLE-style multiple choice), state of the art at release
- The useful lesson for domain adaptation: a small model with a domain-matched
  tokenizer and corpus competes with far larger general models on in-domain tasks

### BloombergGPT (Bloomberg, 2023)
- 50B parameter model trained from scratch on 363B financial tokens (the proprietary
  FinPile, 2007-2022) plus 345B tokens of public data — ~709B total, 51/49 split
- Not domain adaptation — built from scratch with mixed training
- Key insight: domain-specific pre-training from scratch beats general model fine-tuning for heavily specialized vocabulary (financial tickers, instruments, jargon)
- Sets the upper bound for what domain adaptation is reaching toward

### CodeLLaMA (Meta, 2023)
- LLaMA-2 base + 500B code token continued pre-training (1T for the 70B)
- Then instruction fine-tuning on code Q&A pairs
- Long-context fine-tuning at 16,384-token sequences (up from Llama 2's 4,096), with
  stable extrapolation demonstrated up to 100K tokens at inference
- Result on HumanEval pass@1: Code Llama 34B 48.8% and Code Llama - Python 34B 53.7%,
  against 48.1% for GPT-3.5 (ChatGPT) as reported in the paper

---

## 8. Tradeoffs

| Approach | Domain Knowledge | General Capability | Cost | When to Use |
|----------|-----------------|-------------------|------|------------|
| General model + prompting | Base level | Full | None | Domain is adjacent to general |
| Instruction tuning only | Base + task format | Good | Low | Behavior not knowledge needed |
| CPT only | High | Moderate risk | High | Knowledge without conversational need |
| CPT + instruction tuning | Excellent | Good (with mixing) | High | Production domain assistant |
| Train from scratch | Optimal | Limited to training mix | Very High | Extreme specialization (Bloomberg) |

---

## 9. When to Use / When NOT to Use

### Use Full Domain-Then-Instruct When:
- Target domain has substantially different vocabulary from web text (medical, legal, code)
- Downstream tasks require deep domain knowledge, not just behavior adaptation
- Budget and time allow both CPT and instruction tuning phases

### Use Instruction Tuning Only When:
- Domain vocabulary is mostly covered by the base tokenizer
- Task is primarily about format/style/behavior rather than knowledge
- Budget is limited; instruction tuning is 10-100× cheaper than CPT

### Do Not Use Domain Adaptation When:
- [RAG](../rag_fundamentals/rag_fundamentals.md) can provide the domain knowledge at query time (more flexible, cheaper)
- Domain changes frequently (CPT must be re-run to update knowledge)
- General model + few-shot prompting achieves >80% of the target quality

---

## 10. Common Pitfalls

**1. No data mixing during CPT**
100% domain corpus causes severe catastrophic forgetting. After CPT, the model loses general instruction-following ability.
Fix: Always mix 15-20% general data (The Pile, C4, or similar) with domain corpus during CPT.

**2. CPT LR too high**
Using the base model's initial pre-training LR (3e-4) for continued pre-training causes rapid overwriting of existing representations.
Fix: Use 5e-5 to 1e-4 for CPT. Lower LR preserves existing general knowledge while still allowing domain knowledge acquisition.

**3. Domain corpus not deduped**
Web-scraped domain corpora often contain exact or near-duplicate documents (republished articles, syndicated content). Training on duplicates wastes compute and can cause memorization.
Fix: Apply MinHash/LSH deduplication at the document level before CPT. Remove documents with >80% n-gram overlap with other documents in the corpus.

**4. Skipping evaluation of forgetting**
Teams apply CPT and instruction tuning but never measure general capability regression.
Fix: Evaluate on MMLU, GSM8K, and a coding benchmark (HumanEval or similar) after each CPT checkpoint. Track the degradation and stop if >10% regression on general benchmarks.

**5. Instruction tuning dataset too narrow**
Domain instruction tuning with only Q&A pairs → model handles Q&A well but struggles with summarization, extraction, and other domain tasks.
Fix: Include diverse domain task types: Q&A, summarization, entity extraction, classification, data formatting, comparison, reasoning chains. Minimum 10-15 distinct task types.

**6. Confusing CPT with instruction tuning for forgetting mitigation**
[LoRA](lora.md) is highly effective for preventing forgetting during instruction tuning (frozen base weights). For CPT, LoRA is less effective because shallow adapter matrices can't capture the deep knowledge changes needed for significant domain shifts.
Fix: For CPT, use either full fine-tuning with data mixing, or high-rank LoRA (r=64 to r=128) if memory is constrained. For instruction tuning, standard r=16 LoRA is appropriate.

**Pitfalls 1 and 2 in code — replay general data and lower the learning rate:**

```python
from datasets import interleave_datasets, load_dataset

domain = load_dataset("json", data_files="legal_corpus.jsonl", split="train")

# BROKEN: 100% domain text at the original pre-training learning rate
train_set = domain
learning_rate = 3e-4  # overwrites general representations fast

# FIX: replay ~20% general-domain text and use the 5e-5 to 1e-4 CPT range
general = load_dataset("json", data_files="general_replay.jsonl", split="train")  # C4/Pile-style sample
train_set = interleave_datasets(
    [domain, general], probabilities=[0.8, 0.2], seed=42, stopping_strategy="first_exhausted"
)
learning_rate = 5e-5
```

Run the general-capability eval from pitfall 4 before and after; the replay ratio is the knob to
raise if it drops.

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| **MosaicML/LLM Foundry** | CPT training at scale | Optimized for large-scale CPT; FSDP, streaming datasets |
| **HuggingFace Trainer** | Small/medium CPT | Standard; works for CPT on single-node setups |
| **Axolotl** | CPT + SFT combined | Handles both phases; YAML config for reproducibility |
| **megatron-LM** | Large-scale CPT | Industry standard for 70B+ model CPT |
| **The Pile** | General mix dataset | Open source; used for anti-forgetting mixing |
| **PubMed** | Medical domain corpus | 35M+ abstracts; full text via PMC |
| **SEC EDGAR** | Financial domain corpus | All public company filings |
| **GitHub Code** | Code domain corpus | Multi-language code for code-focused CPT |
| **MinHash** | Corpus deduplication | Essential for domain corpus quality |

---

## 12. Interview Questions with Answers

**Q: What is catastrophic forgetting and how do you prevent it?**
**Short:** Catastrophic forgetting during domain adaptation is prevented mainly by mixing in 15-20% general text, using LoRA, and a lower learning rate than initial pre-training.
A: Catastrophic forgetting occurs when fine-tuning on new data causes the model to lose previously learned capabilities — a model fine-tuned heavily on medical text may forget how to reason about code or answer general factual questions. Prevention: (1) Data mixing — include 15-20% general text during CPT; this is the most effective, simplest approach; (2) LoRA/PEFT — frozen base weights literally cannot be forgotten since they're never updated, though PEFT's protection is weaker for CPT than for SFT; (3) Low learning rate — 5e-5 to 1e-4 for CPT vs. 3e-4 for initial pre-training; smaller updates preserve existing representations; (4) EWC (Elastic Weight Consolidation) — penalizes changes to high-importance weights, though rarely used in practice due to compute cost; (5) Continuous evaluation — monitor general benchmarks throughout training and stop at first sign of >5-10% regression.

**Q: When should you choose continued pre-training over just instruction tuning for domain adaptation?**
**Short:** Continued pre-training is warranted when domain vocabulary and reasoning are poorly represented in the base model, not when the gap is purely behavioral or RAG-solvable.
A: Continued pre-training is warranted when the domain has substantial vocabulary, factual knowledge, or reasoning patterns not well-represented in the base model's training data. Signals: the base model makes factual errors on domain-specific questions even with few-shot prompting; domain terminology is split into many sub-tokens by the tokenizer; domain-specific reasoning chains (clinical differential diagnosis, legal precedent reasoning) are absent from base model outputs. Examples warranting CPT: genomics (specialized gene names, pathways), clinical medicine (ICD codes, drug names, clinical note style), financial modeling (instrument types, regulatory filings). When CPT is unnecessary: domain vocabulary is mostly common English (customer service, HR), the task is purely behavioral (formatting, tone adjustment), or RAG can provide domain knowledge at query time more flexibly.

**Q: How does the domain-then-instruct pipeline compare to simultaneous training?**
**Short:** Sequential domain-then-instruct training outperforms doing both at once because CPT and SFT need different learning rates, masking, and data formats.
A: Domain-then-instruct (CPT first, SFT second) consistently outperforms simultaneous training on both phases combined. The reason: CPT requires different training dynamics (higher LR, no label masking, sequence-packed datasets) than SFT (lower LR, label masking, instruction-response pairs). Attempting to do both simultaneously requires a curriculum that serves neither objective well. Additionally, CPT trains on millions of domain documents (building foundational knowledge), while SFT requires relatively few high-quality examples (teaching behavior). Sequential training allows each phase to be optimized independently. The exception: for very small domain shifts, a single instruction tuning phase on domain-specific examples (without CPT) is simpler and often sufficient — reserve the domain-then-instruct pipeline for significant domain shifts.

**Q: How do you construct a high-quality domain corpus for continued pre-training?**
**Short:** A domain CPT corpus is built by sourcing authoritative documents, deduplicating with MinHash, quality-filtering, decontaminating against eval sets, and mixing in general text.
A: Five steps. First, sourcing: identify authoritative domain sources — peer-reviewed journals for medical (PubMed), regulatory filings for financial (SEC EDGAR), court decisions for legal. Second, deduplication: apply MinHash/LSH to remove near-duplicate documents; domain corpora have high redundancy (syndicated articles, republished content). Third, quality filtering: remove documents below a quality threshold using perplexity scoring or heuristics (length filters, language detection, HTML artifact removal). Fourth, decontamination: check that no evaluation benchmark examples appear in the training corpus. Fifth, general data mixing: include 15-20% of high-quality general text (The Pile, C4) to prevent catastrophic forgetting. Typical domain CPT corpus: 5B-100B tokens after filtering.

**Q: What are the signs that your domain adaptation has caused catastrophic forgetting?**
**Short:** Forgetting shows up as over 10% MMLU or GSM8K regression, broken instruction-template following, and degraded code or reasoning ability versus the base model.
A: Four primary signals. (1) General benchmark regression: MMLU or GSM8K score drops >10% from the base model baseline — direct measurement of general capability loss. (2) Instruction format failures: model no longer follows the instruction template correctly; reverts to completion-style text generation; ignores system prompts. (3) Code/reasoning degradation: model struggles with tasks it handled well before adaptation (code generation, multi-step math reasoning). (4) Language quality degradation: sentences become stilted or ungrammatical; response quality on general topics degrades noticeably in human evaluation. Prevention is far easier than recovery — always monitor these metrics during training, not after.

**Q: How do you decide on the right amount of domain data for CPT?**
**Short:** Most 7B-13B models hit the elbow of diminishing CPT returns around 1B-5B domain tokens, with minimal gain and rising forgetting risk past 10B.
A: Depends on the target domain knowledge gap and data availability. Framework: (1) Train a baseline model (instruction tuning only, no CPT) and measure domain benchmark accuracy; (2) Run CPT with 100M, 1B, 10B domain tokens (with identical instruction tuning afterwards); (3) Plot domain accuracy vs. CPT data volume; (4) Find the elbow where marginal improvement drops below 2-3%. For most domains: 1B-5B domain tokens is the sweet spot for 7B-13B models; beyond 10B tokens, improvement is minimal and forgetting risk increases. For extreme specialization (e.g., genomics, rare disease): 10B-50B tokens may be needed to adequately cover rare terminology and reasoning patterns.

**Q: How do you handle domain data that is partly confidential (e.g., patient records)?**
**Short:** Confidential domain data like patient records is handled via synthetic generation, federated on-premise training, or strict de-identification under a data use agreement.
A: Three strategies depending on the sensitivity. First, synthetic data generation: use GPT-4 to generate synthetic domain data that matches the structure and patterns of real data without actual private content. For clinical notes: generate 10,000 synthetic de-identified clinical notes with realistic medical content. Second, federated learning: train on-premise where data lives, without centralizing private data; average gradients across multiple organizations without sharing raw data. Third, strict de-identification + data use agreements: for data that can be de-identified, apply rigorous de-identification (replace names, dates, MRNs, locations with synthetic values) and ensure data use agreements permit ML training. For HIPAA-covered clinical notes: option 3 is most common in practice; option 1 (synthetic) is increasingly viable with high-quality LLMs.

**Q: What is the relationship between tokenizer vocabulary coverage and domain adaptation quality?**
**Short:** Poor tokenizer coverage splits domain terms into many subword tokens, wasting context and blurring the semantic representation of common jargon.
A: Poor tokenizer vocabulary coverage causes domain terms to be split into many subword tokens, creating two problems: (1) context window inefficiency — 4 tokens per medical term vs. 1 means 4× more context consumed for domain content; (2) semantic representation imprecision — the model must learn that ["my", "ocard", "ial"] as a sequence means "myocardial" rather than just having a single "myocardial" token. For most domains (medical, legal, financial), tokenizer coverage is adequate because base tokenizers are trained on enough domain text to include common medical/legal terms as single tokens. Tokenizer extension is only justified when: domain terms appear thousands of times in the domain corpus but are still split; and the context window is a practical bottleneck for domain tasks.

**Q: How should you evaluate whether your domain adaptation was successful?**
**Short:** Domain adaptation success is measured with domain knowledge exams, downstream production task accuracy, and human expert review, always held out from training.
A: Three evaluation levels. (1) Domain knowledge benchmarks: domain-specific multiple-choice or Q&A tests (USMLE for medical, bar exam passages for legal, CFA questions for finance). Measure accuracy before and after domain adaptation. Target: >15-20% improvement over base model. (2) Downstream task performance: measure accuracy on the actual production tasks (clinical note summarization accuracy, legal contract clause extraction F1, financial entity extraction precision/recall). (3) Human expert evaluation: domain experts rate a random sample of 100 model outputs on accuracy, relevance, and appropriate epistemic uncertainty. Expert evaluation catches failure modes that automated metrics miss. Always separate evaluation from training: no evaluation example should appear in the training set.

**Q: What is the difference between domain adaptation and task-specific fine-tuning?**
**Short:** Domain adaptation broadens the model's knowledge of an entire field over weeks of CPT, while task-specific fine-tuning teaches one behavior in hours of SFT.
A: Domain adaptation: broader, changes the model's knowledge and vocabulary representation for an entire domain. Targets: the model should know more about domain entities, use domain terminology correctly, reason in domain-appropriate ways. Takes weeks of CPT + days of SFT. Task-specific fine-tuning: narrower, teaches the model a specific task format and behavior within a domain or across domains. Targets: consistent output format, specific task handling, particular persona. Takes hours of SFT. Example: medical domain adaptation = teaching the model clinical medicine broadly. Medical task-specific fine-tuning = teaching the model to produce ICD-10 codes from clinical text. In practice: domain adaptation first (if the domain gap is large), then task-specific fine-tuning to target the specific production task.

**Q: What is the recommended ratio of domain data to general data during continued pre-training?**
**Short:** The practical CPT sweet spot is 80-90% domain data to 10-20% general data, since even 5% general data meaningfully reduces catastrophic forgetting.
A: A mix of 80-90% domain data and 10-20% general data is the practical sweet spot for most continued pre-training runs. The exact ratio depends on domain corpus volume: if the domain corpus is small (under 1B tokens), use 80% domain / 20% general to ensure sufficient domain signal; if the domain corpus is large (10B+ tokens), 90% domain / 10% general provides enough general gradient signal to prevent forgetting while maximizing domain knowledge acquisition. Pure domain training (100% domain, 0% general) almost always causes measurable catastrophic forgetting — even 5% general data makes a significant difference. The mixing is performed at the dataset interleaving level, not as separate training phases, so the model sees general examples continuously throughout CPT rather than in a separate pass.

**Q: How do you detect and measure catastrophic forgetting during domain adaptation?**
**Short:** Forgetting is tracked by evaluating MMLU, HumanEval, and MT-Bench every 500-1,000 steps and halting training on a pre-set regression threshold.
A: Track MMLU (general knowledge), HumanEval (code generation), and MT-Bench (instruction following quality) scores at every CPT checkpoint alongside domain-specific metrics. Run these evaluations every 500-1,000 gradient steps rather than only at the end of training — forgetting can be rapid and catching it at checkpoint N-1 rather than at the end saves days of wasted training. Set concrete thresholds before training: define that >5% regression on MMLU or >10% regression on HumanEval triggers a training halt and LR reduction. If forgetting is detected: reduce the learning rate by 2-5×, increase the general data mixing fraction, or switch to LoRA if training full weights. Evaluate on the same benchmark splits across all checkpoints — switching benchmarks mid-run makes trend detection unreliable.

**Q: What data mixing strategies exist for continued pre-training, and which is most robust?**
**Short:** Temperature-based sampling upsamples smaller datasets relative to raw size and is the most robust CPT mixing strategy across varied domain corpus sizes.
A: Three primary strategies are used in practice. Proportional mixing: sample domain and general data in fixed proportions (85%/15%) throughout training; simple, reproducible, robust for most cases. Temperature-based sampling: each dataset is sampled with probability proportional to its token count raised to a temperature parameter T; at T=1.0 this is proportional mixing; at T<1.0 (e.g., T=0.7) smaller datasets are upsampled relative to their size, preventing large general corpora from dominating. Curriculum learning: start with general data in higher proportion (50/50), then progressively shift toward domain data over training (ending at 90/10); the intuition is that the model first stabilizes general knowledge, then acquires domain knowledge on top. Temperature sampling is the most robust of the three across diverse domain sizes because it decouples the mix from raw corpus size, but the right temperature is corpus-specific and must be swept — published multilingual work has used values anywhere from 0.3 to 0.7, so treat any single "default" with suspicion. Curriculum learning can outperform it when domain data volume is much smaller than general data.

**Q: How do you maintain both domain performance and general capability in evaluation?**
**Short:** Domain adaptation success requires two parallel eval suites, passing only if domain metrics improve and general metrics stay within about 5% of baseline.
A: Always maintain two parallel evaluation suites and set explicit acceptance criteria for both before training begins. The domain suite measures what the fine-tuning is trying to improve: domain-specific Q&A accuracy, task F1, expert ratings. The general suite measures what must not regress: MMLU for general knowledge, HumanEval for coding, MT-Bench for instruction following. Define success as: domain metrics improve by a target threshold AND general metrics stay within 5% of the base model baseline. If general metrics degrade beyond 5%, the run fails regardless of domain improvement — this hard constraint prevents shipping a model that is excellent at one domain task but broken for production use. Teams that skip general evaluation discover forgetting only after user complaints. Concretely: run both suites at every checkpoint and plot both on the same dashboard to make the tradeoff visible throughout training.

**Q: What is a replay buffer in the context of continual learning for domain adaptation, and how is it implemented?**
**Short:** A replay buffer mixes a fixed set of general examples into 5-15% of each CPT training batch, continuously preserving general capability without a full general corpus.
A: A replay buffer is a fixed-size collection of general-domain examples that are mixed into domain training batches throughout CPT, directly analogous to experience replay in reinforcement learning. The mechanism: maintain a buffer of N general examples (typically 10,000-100,000 examples from The Pile or C4); at each training step, sample a fraction (5-15%) of the batch from the replay buffer and the remainder from the domain corpus. This continuously provides gradient signal to preserve general capabilities without requiring a full general corpus to be present at every step. The buffer is populated once before training and remains fixed — it is not updated during training. Implementation: `interleave_datasets([domain_dataset, replay_buffer], probabilities=[0.90, 0.10], seed=42)`. The replay buffer approach is particularly useful when the domain corpus is streamed and a fixed general data mix ratio is difficult to maintain; the buffer provides deterministic general coverage regardless of domain data sampling variability.

**Q: What learning rate schedule should continued pre-training use, and why is a constant low LR the wrong default?**
**Short:** Holding the learning rate constant during CPT forgets the least but barely adapts; re-warming and cosine re-decaying it adapts better for the same forgetting budget.
A: Re-warm the learning rate and then re-decay it with a cosine over the CPT token budget; holding it constant at the base run's final value adapts the least of any strategy tested. Ibrahim et al. (TMLR 2024) measured this on 300B Pile then SlimPajama (weak shift) or German Common Crawl (strong shift): a model held constant at `eta_min = 3e-5` forgets the least but barely adapts, while re-warming to 0.5x, 1x or 2x the pre-training `eta_max = 3e-4` and cosine-re-decaying to `0.1 x eta_max` beats it on adaptation for both shifts. Both halves are load-bearing — no re-warm and the steps are too small to move representations off the tail of the previous cosine; no re-decay and the weights never settle at the end. `eta_max` then becomes a single dial that trades adaptation against forgetting in the same direction, which is why the pairing with replay matters. One diagnostic subtlety: re-warming causes a loss increase on the previous distribution even with *no* shift at all (Pile-to-Pile at 3e-4 still peaked about 0.1 higher), so the loss jump at the start of CPT is not by itself evidence that your corpus is hostile. If you control the base checkpoint, start from a non-decayed mid-pre-training one so the LR transitions smoothly — the recipe DeepSeek-V2 used for its 6T-token continued pre-training alongside 30% replay.

---

## 13. Best Practices

1. **Always mix domain + general data during CPT** — 15-20% general data mix is the single most important anti-forgetting measure; 100% domain training is almost always a mistake.
2. **Use CPT only when the domain gap warrants it** — instruction tuning alone is sufficient for domains with good base coverage; CPT is for significant vocabulary and knowledge gaps.
3. **Evaluate forgetting at every CPT checkpoint** — monitor MMLU and GSM8K throughout training; catch forgetting early before it becomes severe.
4. **Dedup the domain corpus before training** — MinHash deduplication is non-negotiable; un-deduped corpora cause memorization and wasted compute.
5. **Follow the domain-then-instruct sequence** — CPT builds knowledge capacity; instruction tuning teaches expression; doing both in sequence outperforms any simultaneous approach.
6. **Use LoRA for instruction tuning phase, consider full FT for CPT** — LoRA is excellent for SFT (minimal forgetting risk); CPT benefits from higher-rank or full fine-tuning for deep knowledge integration.
7. **Build domain-expert evaluation benchmarks** — general LLM benchmarks don't measure domain-specific quality; invest in domain-expert-validated test sets before any training.

---

## 14. Case Study

### Adapting LLaMA 3 8B for Legal Contract Analysis

*Illustrative worked example — the method and the arithmetic are real, but the company, corpus sizes and accuracy figures are a composite, not a published deployment. Note in particular that no public English legal corpus is anywhere near 400B tokens (the Pile of Law, the largest open one, is ~256GB of text), so a corpus this size would have to be licensed.*

#### Problem Statement

A legal tech company needed a model to analyze commercial contracts: extract key clauses (indemnification, limitation of liability, payment terms, termination conditions), flag non-standard language, and summarize contract risk profiles. GPT-4 with prompting achieved 71% clause extraction F1 on their benchmark — insufficient for production (target: 85%+ F1). General-purpose LLMs struggled with legal boilerplate patterns and jurisdiction-specific clause structures not well-represented in standard pre-training data.

#### Architecture Overview

```
Phase 1: Continued Pre-Training
  Source corpus:
    SEC EDGAR contracts (10-K exhibits, material contracts)   180B tokens
    Court opinions mentioning contract clauses               120B tokens
    Legal textbooks and treatises (public domain)             80B tokens
    Bar exam prep materials                                   20B tokens
    General mix (The Pile subset)                           100B tokens
                                     Total CPT corpus:      500B tokens
  General mix fraction: 20% (100B / 500B)
  Training: LLaMA-3-8B full weights, LR=8e-5, cosine, 1 epoch
  Hardware: 64x A100 80GB
    6ND = 6 x 8e9 x 500e9 = 2.4e22 FLOPs; at 40% MFU on A100 BF16 (312 TFLOPS)
    that is ~53,000 A100-hours = ~35 days on 64 GPUs. The original ~4-day plan
    was rejected by exactly this check (see 6.3).

           |
           v

[Domain-Knowledgeable Legal Base Model]
  Checkpoint evaluated on:
    - LegalBench (held-out clauses)
    - MMLU (general regression check)
    - HumanEval (code regression check)

           |
           v

Phase 2: Instruction Tuning (clause extraction + analysis tasks)
  Task types:
    Clause extraction (identify + quote specific clause)    8,000 examples
    Clause classification (standard vs. non-standard)      3,000 examples
    Risk flag generation                                   2,500 examples
    Contract summarization                                 2,000 examples
    Comparative clause analysis (two contract versions)    1,500 examples
    Multi-turn contract Q&A                               3,000 examples
                                     Total SFT dataset:   20,000 examples
  Training: LoRA r=32, LR=2e-4, 3 epochs

           |
           v

[Legal Contract Analysis Assistant]
  Evaluated on:
    - Clause extraction F1 (internal benchmark, 500 held-out contracts)
    - False positive rate on non-standard clause flagging
    - MMLU and HumanEval vs. base (forgetting check)
    - Attorney rating (20 attorneys, 50 outputs each)
```

#### Key Design Decisions

**Full weight CPT with 20% general mix.** Full weight training (not LoRA) was chosen for CPT because legal language requires deep representational changes — contract boilerplate, clause structures, and legal entity co-occurrence patterns are fundamentally different from web text. LoRA at r=64 was tested but showed 8% lower LegalBench improvement versus full fine-tuning. The 20% general mix (100B tokens from The Pile) was chosen over the default 15% because the legal corpus was large enough (400B domain tokens) that the absolute general signal at 15% (75B tokens) was deemed insufficient. MMLU regression at 20% mix: -2.1%; at 15% mix: -4.3%. The extra 5% general data was worth it.

**Forgetting checkpoint protocol.** MMLU and HumanEval were evaluated every 1,000 gradient steps during CPT (approximately every 6 hours). An automated pipeline ran the evals and posted results to Slack. Forgetting alert threshold: MMLU regression >4% OR HumanEval regression >8%. The alert triggered once at step 7,000 (MMLU had dropped 5.2%); training was paused and learning rate reduced from 8e-5 to 4e-5. After LR reduction, MMLU recovered to -2.8% regression by step 10,000. The intervention saved the run — without monitoring, a fully forgotten model would have been discovered only at the end of training.

**Structured extraction format for clause identification.** The instruction tuning dataset used a JSON output format for clause extraction:

```json
{
  "clause_type": "indemnification",
  "location": "Section 8.2",
  "quoted_text": "Party A shall indemnify...",
  "standard_language": false,
  "risk_flag": "Unlimited indemnification scope — no cap on liability",
  "risk_level": "HIGH"
}
```

Training on this structured format (8,000 examples) produced 94% JSON schema compliance at inference vs. 41% with prompting alone on the base model. The schema also made downstream pipeline integration deterministic — the risk flagging system consumed the JSON directly rather than parsing free-text.

**20% general data mixing ratio for CPT.** The team ran ablations at 5%, 10%, 15%, and 20% general mixing ratios:

```
General mix %   MMLU regression   LegalBench F1   Decision
     5%              -8.1%            +18.3%       Unacceptable forgetting
    10%              -5.4%            +17.1%       Borderline
    15%              -4.3%            +16.8%       Acceptable
    20%              -2.1%            +16.2%       Selected (best tradeoff)
    30%              -0.9%            +13.7%       Domain gain too low
```

The 20% ratio was the clear Pareto-optimal choice: forgetting held within acceptable bounds while domain improvement remained strong.

#### Implementation Highlights

```python
# Phase 1: CPT with data mixing
from datasets import interleave_datasets

legal_corpus = load_dataset("path/to/legal_corpus", streaming=True)
general_corpus = load_dataset("path/to/the_pile_subset", streaming=True)

# 80% legal, 20% general
mixed_cpt_dataset = interleave_datasets(
    [legal_corpus, general_corpus],
    probabilities=[0.80, 0.20],
    seed=42
)

cpt_args = TrainingArguments(
    output_dir="./llama3-legal-cpt",
    per_device_train_batch_size=2,
    gradient_accumulation_steps=32,   # effective batch = 64 per GPU
    learning_rate=8e-5,
    lr_scheduler_type="cosine",
    warmup_ratio=0.01,
    num_train_epochs=1,
    bf16=True,
    save_strategy="steps",
    save_steps=1000,
    eval_strategy="steps",   # without this, eval_steps alone never triggers evaluation
    eval_steps=1000,         # MMLU/HumanEval evaluated here
    logging_steps=50,
)

# Phase 2: SFT with LoRA on legal tasks
from peft import LoraConfig

lora_config = LoraConfig(
    r=32, lora_alpha=64,
    target_modules=["q_proj", "v_proj", "k_proj", "o_proj", "gate_proj", "up_proj"],
    lora_dropout=0.05,
    bias="none",
    task_type="CAUSAL_LM"
)

sft_config = SFTConfig(
    max_length=4096,            # `max_seq_length` before TRL 0.20; contracts are long
    packing=False,              # contracts vary greatly in length; packing complicates masking
    num_train_epochs=3,
    per_device_train_batch_size=2,
    gradient_accumulation_steps=16,
    learning_rate=2e-4,
    lr_scheduler_type="cosine",
    bf16=True,
)
```

#### Results

| Metric | GPT-4 + Prompting | Base LLaMA-3-8B | After CPT Only | After CPT + SFT |
|--------|-------------------|-----------------|----------------|-----------------|
| Clause extraction F1 | 71% | 52% | 63% | 88% |
| JSON schema compliance | 41% | 38% | 39% | 94% |
| Non-standard clause flag precision | 68% | 41% | 58% | 83% |
| MMLU vs. base | n/a | baseline | -2.1% | -2.4% |
| HumanEval vs. base | n/a | baseline | -3.8% | -4.1% |
| Attorney accuracy rating (1-5) | 3.9 | 2.4 | 3.1 | 4.4 |

The final model exceeded the 85% F1 target and outperformed GPT-4 with prompting on the domain benchmark by 17 percentage points. General capability regression stayed within the 5% acceptable threshold on MMLU (-2.4%) and within the 8% threshold on HumanEval (-4.1%). Inference cost: the 8B model runs at 4× lower cost per token than GPT-4 at the same throughput.

#### Tradeoffs and Alternatives

**RAG as an alternative.** For contracts already in the company's database, RAG could retrieve similar clauses for comparison at query time. The team implemented RAG in parallel: RAG alone achieved 74% clause extraction F1 (better than prompting but worse than fine-tuning). The production system combined both: the fine-tuned model handled extraction and classification; RAG retrieved similar historical clauses for the comparative analysis task.

**Full CPT vs. LoRA CPT tradeoff.** Full CPT consumed ~53,000 A100-hours. LoRA CPT at r=128 is cheaper per step but not dramatically so — freezing the base removes the weight-gradient matmul, taking training from roughly `6ND` to roughly `4ND`, about a third less compute, not a multiple — and it reached only 81% clause extraction F1 against 88% for full CPT. Those two F1 numbers are part of this composite, not a measurement — but the *direction* is a published result: Biderman et al., "LoRA Learns Less and Forgets Less" (TMLR 2024, arXiv 2405.09673) find LoRA substantially underperforms full finetuning in both continued pretraining and instruction tuning, and attribute it to full finetuning learning perturbations of 10-100x higher rank than a typical LoRA config. The same paper names the compensation: LoRA better preserves out-of-domain performance than weight decay or dropout do. So the real LoRA CPT wins are memory (no fp32 optimizer state for 8B parameters), which is what lets a smaller team run it on far fewer GPUs, and less forgetting; the compute saving alone would not justify the F1 loss.

**Data volume: 500B CPT tokens.** An ablation on CPT data volume (50B, 100B, 200B, 500B tokens) showed: 50B tokens improved F1 by +9 points; 100B by +13 points; 200B by +15 points; 500B by +16 points. The marginal return dropped sharply after 200B tokens — in retrospect, 200B CPT tokens would have achieved nearly equivalent results at 40% of the compute cost.

#### Interview Discussion Points

- At what point would you switch from continued pre-training to a RAG-only approach?
- How would you update the model as new contract law develops?
- Why was packing disabled for the SFT phase in this case?
- What additional evaluation would an attorney demand before using this system on real contracts?
