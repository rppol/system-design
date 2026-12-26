# Attention Mechanisms and Sequence-to-Sequence Models

> This file is a deep-dive sub-file of the [Natural Language Processing](natural_language_processing.md) module.
> It covers attention mechanism evolution, encoder-decoder architectures, and decoding strategies.
> Self-attention and transformer internals are covered in the LLM section (`llm/foundations_and_architecture/`).
> LSTM/GRU internals and Bahdanau attention implementation are covered in `ml/recurrent_neural_networks/`.

---

## 1. Concept Overview

Attention mechanisms are the bridge between classical sequence models (RNNs/LSTMs) and modern transformers. Before attention, encoder-decoder RNN models compressed an entire input sequence into a single fixed-size context vector — a bottleneck that degraded performance on long sequences because all information had to flow through one vector of dimension 256-512.

Bahdanau et al. (2015) introduced attention: instead of a fixed context vector, the decoder at each step dynamically queries the encoder to retrieve a weighted combination of all encoder hidden states. This gives the decoder a "soft alignment" over the input — it can focus on the relevant parts when generating each output token.

The evolution: Bahdanau (additive) attention → Luong (multiplicative) attention → self-attention (transformer attention) → modern decoding strategies. Understanding this evolution is essential for senior ML engineer interviews because it explains why transformers work, what attention is actually computing, and when to choose different decoding strategies.

---

## 2. Intuition

One-line analogy: Attention is a differentiable soft alignment — like highlighting relevant words in a source sentence before translating each target word, where the highlights are learned end-to-end rather than hand-engineered.

Mental model: Imagine translating "The cat sat on the mat" to French. To generate "chat" (cat), you intuitively focus on "cat" in the source. To generate "assis" (sat), you focus on "sat". Attention formalizes this: for each target word, compute a learned alignment weight over all source words, then take a weighted average of their representations.

Why it matters: The attention pattern is directly interpretable — visualizing attention weights shows which source tokens the model "looked at" when producing each output. This was the first interpretable component in neural sequence models.

Key insight: Attention doesn't just solve the bottleneck problem — it fundamentally changes what the model learns. An encoder-decoder without attention must learn a representation that simultaneously encodes all information needed for all output positions. With attention, the encoder only needs to produce per-position representations; the decoder's attention mechanism handles the alignment.

---

## 3. Core Principles

**Encoder-decoder architecture:** The encoder processes the input sequence and produces a sequence of hidden states (not a single vector). The decoder generates the output sequence token by token, conditioned on the decoder's own state and a context vector computed by attention over encoder states.

**Alignment model (energy function):** Given decoder hidden state `s_t` and encoder hidden state `h_i`, compute an alignment score (energy) `e_{t,i}` that measures how relevant position i is for generating output at time t.

**Attention weights (soft alignment):** Apply softmax over all alignment scores to get a probability distribution `α_{t,i} = softmax(e_{t,i})`. These weights sum to 1 and represent the "fraction of attention" the decoder pays to each encoder position.

**Context vector:** `c_t = Σ_i α_{t,i} * h_i` — a weighted sum of encoder hidden states, emphasizing positions most relevant to the current decoding step.

**What this actually says.** "Score every source position against where the decoder currently stands, turn those scores into percentages that add up to 100%, then blend the encoder states in exactly those proportions."

The three bullets above are one pipeline, not three ideas: **score, normalize, blend**. Everything later in this file — Luong, scaled dot-product, cross-attention — only swaps out the *score* step. Normalize-and-blend never changes.

| Symbol | What it is |
|--------|------------|
| `s_t` | Decoder hidden state at output step `t` — "what I am trying to say next" |
| `h_i` | Encoder hidden state at source position `i` — "what the source says here" |
| `e_{t,i}` | Raw relevance score (energy) of source position `i` for output step `t`. Unbounded, any real number |
| `softmax` | Exponentiate each score, divide by the total — turns arbitrary reals into weights that sum to 1 |
| `α_{t,i}` | Attention weight: the fraction of attention step `t` spends on position `i`. In `[0, 1]`, row sums to `1` |
| `c_t` | Context vector — the weighted blend of encoder states the decoder actually reads this step |
| `Σ_i` | Sum over every source position `i` |

**Walk one example.** Four source positions, one decoder step, 2-dimensional encoder states:

```
  position i          1          2          3          4
  energy e_ti      3.2000     1.1000     0.4000    -0.5000
  exp(e_ti)       24.5325     3.0042     1.4918     0.6065   sum = 29.6351
  alpha_ti         0.8278     0.1014     0.0503     0.0205   sum =  1.0000

  encoder states
    h_1 = ( 1.0,  0.0)      h_2 = ( 0.0,  1.0)
    h_3 = (-1.0,  0.5)      h_4 = ( 0.2,  0.2)

  c_t = 0.8278*h_1 + 0.1014*h_2 + 0.0503*h_3 + 0.0205*h_4

        0.8278*h_1  = ( 0.8278,  0.0000)
        0.1014*h_2  = ( 0.0000,  0.1014)
        0.0503*h_3  = (-0.0503,  0.0251)
        0.0205*h_4  = ( 0.0041,  0.0041)
                      -------------------
        c_t         = ( 0.7816,  0.1307)   <- sits almost exactly on h_1
```

Note how violently softmax amplifies: positions 1 and 2 differ by only `2.1` in raw energy, yet position 1 ends up with `0.8278 / 0.1014 = 8.16x` the weight. That exponential sharpening is what lets a soft, fully differentiable average behave like a hard "pick source word 1" selection — and it is also why an energy scale that is too large collapses the row to one-hot (see Pitfall 5).

**Exposure bias:** During training with teacher forcing, the decoder receives the ground-truth previous token at each step. During inference, it receives its own (potentially wrong) prediction. This mismatch — exposure bias — is a systematic error source. Scheduled sampling (gradually mixing predicted and ground-truth tokens during training) partially mitigates it.

<!-- clip one-wrong-word-leads-the-rest-astray -->

**Label smoothing:** Replaces the hard 0/1 target distribution with a soft distribution (ε/(V-1) for non-target tokens, 1-ε for the target token, typically ε=0.1). Prevents the model from being overconfident on training targets and improves calibration and generalization.

**Read it like this.** "Stop telling the model the right answer has probability exactly 1.0 — tell it 0.9, and spread the leftover 0.1 evenly over every other token in the vocabulary."

The point is that the one-hot target is a *lie*: in translation there is rarely one uniquely correct next word, so demanding `P(target) = 1.0` trains the model to push its winning logit toward infinity, which is unreachable and produces miscalibrated probabilities.

| Symbol | What it is |
|--------|------------|
| `V` | Vocabulary size — number of tokens the model can emit (32,000 is typical for NMT) |
| `ε` | Smoothing mass taken away from the correct token, standard `0.1` |
| `1 - ε` | Probability the soft target assigns the correct token: `0.9` |
| `ε/(V-1)` | Probability handed to each *wrong* token. At `V = 32,000` this is `0.1/31,999 = 3.13e-6` |
| Cross-entropy | `-Σ_i q_i · log p_i` — `q` is the target distribution, `p` is what the model predicted |

**Walk one example.** A toy `V = 5` so the arithmetic is visible; the target is token 0:

```
  target distributions
    one-hot  q = (1.000, 0.000, 0.000, 0.000, 0.000)
    smoothed q = (0.900, 0.025, 0.025, 0.025, 0.025)    0.025 = 0.1/(5-1)

  model A -- reasonably confident
    p = (0.70, 0.10, 0.10, 0.05, 0.05)
    one-hot  loss = -log(0.70)              = 0.3567
    smoothed loss = -sum q_i * log p_i      = 0.5859

  model B -- wildly overconfident
    p = (0.99, 0.004, 0.003, 0.002, 0.001)
    one-hot  loss = -log(0.99)              = 0.0101   nearly free: keep going
    smoothed loss = -sum q_i * log p_i      = 0.6204   WORSE than model A
```

That inversion is the whole mechanism. Under one-hot targets, model B is rewarded for its 0.99 spike (loss `0.0101` vs `0.3567`); under smoothing, B is *penalized* relative to A (`0.6204` vs `0.5859`) because it starved the other tokens below their `0.025` allowance. Remove the `ε` term and nothing stops the logit gap from growing without bound — which is exactly the overconfidence label smoothing exists to prevent. It also explains the reporting trap: perplexity is scored against the one-hot target, so a smoothed model always *looks* worse on perplexity while generating better text.

---

## 4. Types / Architectures / Strategies

### 4.1 Attention Mechanisms

| Type | Energy Function | Parameters | Notes |
|------|----------------|------------|-------|
| **Bahdanau (additive)** | `v^T · tanh(W_1·h_i + W_2·s_t)` | W_1, W_2, v | O(d) per pair, handles different encoder/decoder dims |
| **Luong (dot)** | `h_i^T · s_t` | None | Fast, requires same dimensions for encoder/decoder |
| **Luong (general)** | `h_i^T · W · s_t` | W (d×d) | Learnable scaling between spaces |
| **Luong (concat)** | `v^T · tanh(W·[h_i; s_t])` | W, v | Closer to Bahdanau but with concatenation |
| **Self-attention (transformer)** | `Q·K^T / sqrt(d_k)` | W_Q, W_K, W_V per head | Operates within the same sequence (not cross-attention) |
| **Multi-head cross-attention** | Same QKV formula | Q from decoder, K/V from encoder | Used in encoder-decoder transformers for seq2seq |

**The idea behind it.** Every row of that table answers one question — "how well does source position `i` match what the decoder wants right now?" — and they differ only in whether the match is *computed* (a dot product, free) or *learned* (a small neural net, expensive but flexible).

| Symbol | What it is |
|--------|------------|
| `h_i` | Encoder state at source position `i`, dimension `d_enc` |
| `s_t` | Decoder state at output step `t`, dimension `d_dec` |
| `W_1, W_2` | Bahdanau's projections mapping `h_i` and `s_t` into a shared attention space of size `d_attn` |
| `tanh` | Squashing nonlinearity, output bounded to `(-1, 1)` — this is what keeps additive energies small |
| `v` | Bahdanau's final vector that collapses the `d_attn` blended features down to one scalar |
| `h_i^T · s_t` | Dot product: sum of `d` element-wise products. Big when the two vectors point the same way |
| `W` (Luong general) | One learned `d x d` matrix that rotates `s_t` into the encoder's space before dotting |
| `[h_i ; s_t]` | Concatenation — stacks the two vectors into one of length `2d` |
| `d_k` | Per-head key dimension. With `d_model = 512` and 8 heads, `d_k = 512/8 = 64` |

**Walk one example.** Same two vectors through both energy functions, then the same vectors scaled up 10x. Take `W_1 = W_2 = I` and `v = (1, 1)` so the mechanics stay visible:

```
  h_i = ( 1.0,  2.0)      s_t = ( 0.5, -1.0)

  dot-product (Luong)
    h_i . s_t = 1.0*0.5 + 2.0*(-1.0) = 0.5 - 2.0 = -1.5000

  additive (Bahdanau)
    W1*h_i + W2*s_t = ( 1.5,  1.0)
    tanh(...)       = ( 0.9051,  0.7616)
    v^T * tanh(...) = 0.9051 + 0.7616 =  1.6667

  now scale the encoder state 10x:  h_i = (10.0, 20.0)
    dot-product  = 5.0 - 20.0                        = -15.0000   <- grew 10x
    tanh(10.5, 19.0) = (1.0000, 1.0000), v^T sum     =   2.0000   <- capped at 2
```

That last pair is the punchline. The dot product is **unbounded** — it scales linearly with vector magnitude and with dimension `d`. The additive form is **bounded** by construction: `tanh` saturates, so `v^T tanh(...)` can never exceed `sum(|v|)`, here `2.0`, no matter how large the inputs get. Bahdanau got numerical stability for free from that `tanh`; the transformer abandoned `tanh` for the far cheaper dot product and had to buy the stability back with an explicit `/ sqrt(d_k)` divisor. Delete that divisor and you reintroduce exactly the blow-up shown above (worked through in Pitfall 5).

### 4.2 Encoder-Decoder Attention vs Self-Attention

| Property | Cross-Attention (seq2seq) | Self-Attention (transformer) |
|----------|--------------------------|------------------------------|
| Q source | Decoder hidden state | Same sequence |
| K/V source | Encoder hidden states | Same sequence |
| Direction | Encoder → Decoder | Can be bidirectional (BERT) or causal (GPT) |
| Purpose | Align input to output | Contextualize within a sequence |

### 4.3 Decoding Strategies

| Strategy | Description | Pros | Cons |
|----------|-------------|------|------|
| **Greedy decoding** | Argmax at each step | Fast, deterministic | Low quality; misses globally better sequences |
| **Beam search** | Keep top-K hypotheses at each step | Better quality than greedy | Repetitive, generic outputs; expensive at large K |
| **Top-k sampling** | Sample from top-K most probable tokens | Diversity, creativity | Can produce incoherent text at high k |
| **Nucleus (top-p) sampling** | Sample from smallest set covering probability p | Adaptive diversity | Requires tuning p |
| **Temperature sampling** | Scale logits by 1/T before softmax | Simple diversity control | Higher T = more random |
| **Diverse beam search** | Group beams into G groups with diversity penalty | Multiple distinct outputs | More expensive than standard beam |
| **Length-penalized beam** | Add length penalty to beam scores | Avoids short-sequence bias | Requires tuning alpha |

### 4.4 Local vs Global Attention (Luong)

**Global attention:** At each decoder step, attend to all encoder positions (default). O(src_len) alignment per decoder step.

**Local attention:** At each decoder step, predict an alignment position p_t (using a small MLP), then attend only to a window [p_t - D, p_t + D]; Luong et al. set D=10. O(D) alignment computation. Useful for very long source sequences where global attention is expensive and monotonic alignment holds (e.g., speech recognition).

---

## 5. Architecture Diagrams

### Additive (Bahdanau) vs Dot-Product (Luong) Attention

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph bah["Bahdanau — additive energy"]
        bh(["h_i\nencoder state"]) --> bw1["W1 · h_i"]
        bs(["s_t\ndecoder state"]) --> bw2["W2 · s_t"]
        bw1 --> badd((" + "))
        bw2 --> badd
        badd --> btanh["tanh"]
        btanh --> bv["v^T projection"]
        bv --> be(["e_ti energy"])
    end
    subgraph luo["Luong — dot-product energy"]
        lh(["h_i\nencoder state"]) --> ldot(("dot"))
        ls(["s_t\ndecoder state"]) --> ldot
        ldot --> le(["e_ti energy"])
    end

    class bh,bs,be,lh,ls,le io
    class bw1,bw2,bv train
    class btanh,badd,ldot mathOp
```

Additive attention pushes both states through learned projections and a tanh before scoring, so it handles differing encoder/decoder dimensions and stays numerically stable; dot-product attention has zero parameters — just h_i · s_t — making it faster but requiring matched dimensions and sqrt(d_k) scaling at high dimension.

### RNN Encoder-Decoder with Attention

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph enc["Encoder (BiLSTM)"]
        h1(["h1"])
        h2(["h2"])
        h3(["h3"])
        h4(["h4"])
    end
    st(["s_t-1\ndecoder state"]) --> align["Alignment scores\ne_ti = score(h_i, s_t-1)"]
    h1 --> align
    h2 --> align
    h3 --> align
    h4 --> align
    align --> sm["softmax → weights a_ti"]
    sm --> ctx((" Σ a·h "))
    h1 --> ctx
    h2 --> ctx
    h3 --> ctx
    h4 --> ctx
    ctx --> cvec(["context c_t"])
    cvec --> dec["Decoder LSTM\ns_t = f(s_t-1, y_t-1, c_t)"]
    dec --> yt(["y_t"])

    class h1,h2,h3,h4,st,cvec,yt io
    class dec base
    class align,sm,ctx mathOp
```

The decoder never consumes a single fixed vector: at each step it scores every encoder state against s_t-1, softmaxes into weights, and reads a fresh context vector c_t = Σ a·h. This soft alignment is what removes the fixed-length bottleneck that plagued plain seq2seq.

<!-- clip each-output-word-reads-its-own-mix -->

### Encoder-Decoder Transformer (seq2seq)

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    src(["Source: The cat sat"]) --> encblk["Encoder ×N\nbidirectional self-attn + FFN"]
    encblk --> mem(["Encoder memory\nh_1 ... h_n"])
    tgt(["Target: BOS Le chat"]) --> decself["Decoder self-attn\ncausal (left-to-right)"]
    decself --> cross["Cross-attention\nQ = decoder, K/V = encoder"]
    mem --> cross
    cross --> decffn["Decoder FFN"]
    decffn --> logits["Output projection → logits"]
    logits --> pred(["Predict: assis"])

    class src,tgt,mem,pred io
    class encblk,decself,decffn base
    class cross mathOp
    class logits train
```

Cross-attention is the bridge: the decoder's queries read the encoder's key/value memory, so every generated token can look back at the full source. The causal mask in the decoder's self-attention is what keeps generation strictly autoregressive.

### Attention Weight Heatmap (Alignment Concept)

```
Cross-attention alignment: rows = target (French), cols = source (English)
Cell shade proportional to attention weight a_{t,i}; each row softmaxes to 1.0

                The     cat     sat     on      the     mat
   Le           ████    ····    ····    ····    ░░░░    ····
   chat         ····    ████    ····    ····    ····    ····
   assis        ····    ····    ████    ····    ····    ····
   sur          ····    ····    ····    ████    ····    ····
   le           ░░░░    ····    ····    ····    ████    ····
   tapis        ····    ····    ····    ····    ····    ████

   ████ high weight (~0.8)    ░░░░ small leak (~0.1)    ···· near zero
```

For translation the learned alignment is near-diagonal — each French word attends mostly to its English counterpart — which is exactly what an attention visualization exposes. Off-diagonal heat appears only where the two languages reorder words, and near-uniform rows are the tell-tale sign of a failed (collapsed) alignment.

### Beam Search Tree (width=3, length=4)

```
Step 0:                 <bos>
                       / | \
Step 1:           "Le" "Un" "La"    (keep top-3)
                  / \    |    \
Step 2:     "chat" "chien"  "chat" "la"  ...  (expand and keep top-3 global)
              |       |        |
Step 3:     "est"   "est"    "est"
              |       |
Step 4:     "beau" "grand"

Final beams (sorted by score/length):
  "Le chat est beau"   score: -2.1 / length: 4 = -0.525
  "Le chien est grand" score: -2.8 / length: 4 = -0.700
  "La chat est belle"  score: -3.1 / length: 4 = -0.775
  -> Select: "Le chat est beau"
```

**Put simply.** "Instead of committing to the single best word at every step, carry the K best half-finished sentences forward, and judge each one by the total log-probability of everything it has said so far — divided by how much it has said."

A beam score is a running **sum of log-probabilities**, which is just multiplication of probabilities in log space. Sums are used because multiplying 40 probabilities near `0.5` underflows float32 almost immediately; adding 40 log-probabilities does not.

| Symbol | What it is |
|--------|------------|
| `K` (beam width) | How many partial hypotheses survive each step. `K = 3` in the tree above, `K = 4-5` in production |
| `score` | Cumulative `Σ log P(token)` over the whole hypothesis. Always negative; closer to 0 is better |
| `length` | Number of tokens generated so far, excluding `<bos>` |
| `score / length` | Per-token average log-probability — the crude normalizer shown in the tree |
| `exp(score)` | Recovers the actual sequence probability, if you want it in `[0, 1]` |

**Walk one example.** First the three final beams, converted back into real probabilities:

```
  hypothesis                 score    length   score/length   exp(score) = P(seq)
  "Le chat est beau"         -2.1        4        -0.5250       0.122456
  "Le chien est grand"       -2.8        4        -0.7000       0.060810
  "La chat est belle"        -3.1        4        -0.7750       0.045049

  All three are length 4, so dividing by length changes nothing about the ORDER.
  Normalization only starts to matter once beams have DIFFERENT lengths.
```

Now the case beam search exists to catch — where greedy commits to a locally-best token and loses:

```
  step 1 choice     step-1 P     best step-2 P     total log-prob
  "Le"                0.60           0.20          log .6 + log .2 = -2.1203
  "Un"                0.40           0.90          log .4 + log .9 = -1.0217   <- better

  greedy picks "Le" at step 1 (0.60 > 0.40) and is then stuck with a 0.20 follow-up.
  Beam search keeps BOTH alive to step 2 and discovers "Un" wins: 0.36 vs 0.12 overall.
```

<!-- clip second-best-first-word-wins-the-sentence -->

That is the entire value proposition of beam search in one table: it defers commitment. It is also why `K` has diminishing returns — the extra hypotheses past `K = 4-8` are branches the model already scored low for good reason, so they almost never overtake.

---

## 6. How It Works — Detailed Mechanics

### Bahdanau Attention from Scratch

```python
import torch
import torch.nn as nn
import torch.nn.functional as F
from typing import Tuple


class BahdanauAttention(nn.Module):
    """
    Bahdanau (additive) attention.
    Energy: e_{ti} = v^T · tanh(W1·h_i + W2·s_t)
    Context: c_t = sum_i(alpha_{ti} * h_i)
    """
    def __init__(self, encoder_dim: int, decoder_dim: int, attention_dim: int) -> None:
        super().__init__()
        self.W1 = nn.Linear(encoder_dim, attention_dim, bias=False)  # encoder projection
        self.W2 = nn.Linear(decoder_dim, attention_dim, bias=False)  # decoder projection
        self.v = nn.Linear(attention_dim, 1, bias=False)             # energy projection

    def forward(
        self,
        encoder_outputs: torch.Tensor,  # (batch, src_len, encoder_dim)
        decoder_state: torch.Tensor,    # (batch, decoder_dim)
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        """
        Returns context vector (batch, encoder_dim) and attention weights (batch, src_len).
        """
        # Project encoder outputs: (batch, src_len, attention_dim)
        enc_proj = self.W1(encoder_outputs)

        # Project decoder state: (batch, 1, attention_dim) for broadcasting
        dec_proj = self.W2(decoder_state).unsqueeze(1)

        # Compute energy scores: (batch, src_len, 1) -> (batch, src_len)
        energy = self.v(torch.tanh(enc_proj + dec_proj)).squeeze(-1)

        # Softmax to get attention weights
        attention_weights = F.softmax(energy, dim=-1)  # (batch, src_len)

        # Compute context vector: (batch, encoder_dim)
        context = torch.bmm(
            attention_weights.unsqueeze(1),   # (batch, 1, src_len)
            encoder_outputs                   # (batch, src_len, encoder_dim)
        ).squeeze(1)                          # (batch, encoder_dim)

        return context, attention_weights
```

### Luong Attention Variants

```python
class LuongAttention(nn.Module):
    """
    Luong attention with three score variants.
    Unlike Bahdanau, Luong computes energy AFTER decoder step (not before).
    """
    def __init__(
        self,
        hidden_dim: int,
        method: str = "general",  # "dot" | "general" | "concat"
    ) -> None:
        super().__init__()
        self.method = method
        if method == "general":
            self.W = nn.Linear(hidden_dim, hidden_dim, bias=False)
        elif method == "concat":
            self.W = nn.Linear(hidden_dim * 2, hidden_dim, bias=False)
            self.v = nn.Linear(hidden_dim, 1, bias=False)

    def score(
        self,
        decoder_state: torch.Tensor,     # (batch, hidden_dim)
        encoder_outputs: torch.Tensor,   # (batch, src_len, hidden_dim)
    ) -> torch.Tensor:
        """Returns energy scores (batch, src_len)."""
        if self.method == "dot":
            # Requires encoder_dim == decoder_dim
            return torch.bmm(
                encoder_outputs,                    # (batch, src_len, hidden)
                decoder_state.unsqueeze(-1)         # (batch, hidden, 1)
            ).squeeze(-1)                           # (batch, src_len)

        elif self.method == "general":
            # Learnable linear transformation of decoder state
            dec_transformed = self.W(decoder_state)  # (batch, hidden)
            return torch.bmm(
                encoder_outputs,
                dec_transformed.unsqueeze(-1)
            ).squeeze(-1)

        elif self.method == "concat":
            # Concatenate and project (closest to Bahdanau)
            dec_expanded = decoder_state.unsqueeze(1).expand_as(encoder_outputs)
            combined = torch.cat([encoder_outputs, dec_expanded], dim=-1)
            return self.v(torch.tanh(self.W(combined))).squeeze(-1)
        else:
            raise ValueError(f"Unknown method: {self.method}")

    def forward(
        self,
        decoder_state: torch.Tensor,
        encoder_outputs: torch.Tensor,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        scores = self.score(decoder_state, encoder_outputs)
        weights = F.softmax(scores, dim=-1)
        context = torch.bmm(weights.unsqueeze(1), encoder_outputs).squeeze(1)
        return context, weights
```

### Beam Search with Length Penalty

```python
import heapq
from dataclasses import dataclass, field
from typing import List, Tuple


@dataclass(order=True)
class Hypothesis:
    """Beam search hypothesis with normalized score."""
    neg_score: float          # negative log-prob (for min-heap)
    tokens: List[int] = field(default_factory=list, compare=False)

    @property
    def score(self) -> float:
        return -self.neg_score


def length_penalized_score(
    log_prob: float,
    length: int,
    alpha: float = 0.6,
) -> float:
    """
    Wu et al. (2016) length penalty: lp = ((5 + len) / 6)^alpha
    Wu et al. used alpha=0.2; alpha=0.6 with this same formula is the value
    "Attention Is All You Need" (Vaswani et al. 2017) used for WMT.
    alpha=0: no penalty (favors short sequences)
    alpha=1: strong penalty (strongly favors longer sequences)
    """
    lp = ((5 + length) / 6) ** alpha
    return log_prob / lp


def beam_search(
    initial_log_probs: torch.Tensor,   # (vocab_size,) — log probs for first token
    step_fn,                           # callable(token_ids, state) -> (log_probs, state)
    beam_width: int = 5,
    max_length: int = 50,
    eos_token_id: int = 2,
    bos_token_id: int = 1,
    alpha: float = 0.6,
) -> List[Tuple[List[int], float]]:
    """
    Beam search decoding.
    Returns list of (token_ids, score) sorted by penalized score descending.
    """
    # Initialize with BOS token
    beams: List[Hypothesis] = [Hypothesis(neg_score=0.0, tokens=[bos_token_id])]
    completed: List[Hypothesis] = []

    for step in range(max_length):
        candidates: List[Hypothesis] = []

        for hyp in beams:
            if hyp.tokens[-1] == eos_token_id:
                completed.append(hyp)
                continue

            # Get log probs for next token (model-specific)
            log_probs, _ = step_fn(hyp.tokens)  # (vocab_size,)

            # Expand top beam_width tokens
            top_k_log_probs, top_k_ids = log_probs.topk(beam_width)

            for log_prob, token_id in zip(top_k_log_probs.tolist(), top_k_ids.tolist()):
                new_tokens = hyp.tokens + [token_id]
                new_log_prob = hyp.score + log_prob
                candidates.append(Hypothesis(
                    neg_score=-new_log_prob,
                    tokens=new_tokens,
                ))

        # Keep top beam_width candidates by raw log-prob
        candidates.sort()
        beams = candidates[:beam_width]

        if len(beams) == 0:
            break

    # Add remaining beams to completed
    completed.extend(beams)

    # Sort by length-penalized score
    results = [
        (hyp.tokens[1:], length_penalized_score(hyp.score, len(hyp.tokens) - 1, alpha))
        for hyp in completed
    ]
    results.sort(key=lambda x: x[1], reverse=True)
    return results


def nucleus_sampling(
    log_probs: torch.Tensor,   # (vocab_size,)
    p: float = 0.9,
    temperature: float = 1.0,
) -> int:
    """
    Nucleus (top-p) sampling (Holtzman et al., 2020).
    Sample from the smallest set of tokens whose cumulative probability >= p.
    """
    # re-normalize after temperature scaling, or the cumulative sum below is
    # compared against p on an unnormalized scale and the nucleus is wrong
    probs = F.softmax(log_probs / temperature, dim=-1)
    sorted_probs, sorted_indices = probs.sort(descending=True)
    cumulative_probs = sorted_probs.cumsum(dim=-1)

    # Remove tokens once cumulative probability exceeds p
    sorted_indices_to_remove = cumulative_probs > p
    # Shift right: keep the first token that exceeds p
    sorted_indices_to_remove[..., 1:] = sorted_indices_to_remove[..., :-1].clone()
    sorted_indices_to_remove[..., 0] = 0

    # Zero out removed tokens
    sorted_probs[sorted_indices_to_remove] = 0.0
    sorted_probs /= sorted_probs.sum()  # renormalize

    # Sample from the filtered distribution
    sampled_idx = torch.multinomial(sorted_probs, num_samples=1)
    return sorted_indices[sampled_idx].item()
```

**In plain terms.** The Wu length penalty `lp = ((5 + len) / 6)^alpha` says: "before comparing two candidate sentences, hand each one a handicap proportional to how long it is, so a long sentence is not punished merely for containing more words."

Raw beam scores are a *sum* of negative numbers, so every extra token makes the score strictly worse. Without a correction, beam search would always prefer the shortest hypothesis that reaches `<eos>` — a real pathology, not a theoretical one.

| Symbol | What it is |
|--------|------------|
| `log_prob` | The hypothesis's raw cumulative `Σ log P(token)`. Negative |
| `len` | Token count of the hypothesis |
| `5` and `6` | Wu et al.'s constants. They make `lp = 1.0` at `len = 1`, so short sequences get no free boost |
| `alpha` | Penalty strength. `0` = off, `0.6` = the Transformer paper's WMT setting, larger = more tolerant of length |
| `lp` | The divisor itself. Always `>= 1` for `len >= 1` |
| `log_prob / lp` | Final ranking score. Dividing a negative number by something `> 1` moves it *toward* zero |

**Walk one example.** A short hypothesis versus a long one that is genuinely better per-token:

```
  hypothesis      log_prob    len      lp = ((5+len)/6)^alpha        score = log_prob / lp
  ------------------------------------------------------------------------------------
  alpha = 0.0  (no penalty)
    short          -2.1        4       (9/6)^0.0    = 1.0000              -2.1000  <- wins
    long           -3.0       12       (17/6)^0.0   = 1.0000              -3.0000

  alpha = 0.6  (Google NMT default)
    short          -2.1        4       (9/6)^0.6    = 1.2754              -1.6465
    long           -3.0       12       (17/6)^0.6   = 1.8680              -1.6060  <- wins

  alpha = 2.0  (summarization-strength)
    short          -2.1        4       (9/6)^2.0    = 2.2500              -0.9333
    long           -3.0       12       (17/6)^2.0   = 8.0278              -0.3737  <- wins big
```

The ordering flips between `alpha = 0` and `alpha = 0.6`, which is precisely the knob's job. Note the direction carefully, because it trips people up in interviews: because `log_prob` is negative, a **larger** `alpha` produces a **larger** divisor and therefore a **less negative** score, so raising `alpha` makes the decoder favour *longer* output. Set `alpha = 0` and beam search terminates as early as it can; that is the "beam search only outputs three words" bug.

**What it means.** Nucleus sampling's rule — "keep the smallest set of tokens whose cumulative probability reaches `p`" — is really saying: "trust the model's own confidence to decide how many options are reasonable, instead of fixing that number in advance."

| Symbol | What it is |
|--------|------------|
| `p` | Cumulative-probability budget, typically `0.9-0.95`. Not a count |
| `sorted_probs` | Token probabilities sorted high to low |
| `cumulative_probs` | Running total down that sorted list |
| `temperature` | Divides logits before exponentiation. `< 1` sharpens the distribution, `> 1` flattens it |
| Renormalization | After zeroing the tail, divide by the surviving mass so the kept probabilities sum to `1` again |

**Walk one example.** The same `p = 0.9` applied to a flat distribution and a peaked one:

```
  FLAT step -- model is unsure
    token          A       B       C       D       E       F       G
    prob         0.40    0.25    0.15    0.08    0.05    0.04    0.03
    cumulative   0.40    0.65    0.80    0.88    0.93    0.97    1.00
                                                  ^ first to reach p=0.9, stop here
    kept: A..E, surviving mass = 0.93
    renormalized 0.4301  0.2688  0.1613  0.0860  0.0538   -> 5 live options

  PEAKED step -- model is certain
    token          A       B       C       D       E
    prob         0.95    0.02    0.01    0.01    0.01
    cumulative   0.95    0.97    0.98    0.99    1.00
                   ^ already past p=0.9 on the first token
    kept: A only  -> 1 live option, sampling degenerates to greedy (correctly)
```

The candidate set went from 5 tokens to 1 with no change to `p` — that adaptivity is the entire advantage over top-k. A fixed `k = 50` would have dragged 49 junk tokens with a combined probability of `0.05` into the peaked step, which is exactly how top-k produces the occasional nonsensical word mid-sentence.

### Encoder-Decoder Transformer for Translation

```python
import torch
import torch.nn as nn
from typing import Optional


class TranslationTransformer(nn.Module):
    """
    Full encoder-decoder transformer for sequence-to-sequence tasks.
    Uses PyTorch's built-in Transformer which implements the architecture from
    "Attention Is All You Need" (Vaswani et al., 2017).
    """
    def __init__(
        self,
        src_vocab_size: int,
        tgt_vocab_size: int,
        d_model: int = 512,
        nhead: int = 8,
        num_encoder_layers: int = 6,
        num_decoder_layers: int = 6,
        dim_feedforward: int = 2048,
        dropout: float = 0.1,
        max_seq_len: int = 512,
        pad_idx: int = 0,
    ) -> None:
        super().__init__()
        self.d_model = d_model
        self.pad_idx = pad_idx

        # Shared embedding if vocab sizes are identical (common in translation)
        self.src_embed = nn.Embedding(src_vocab_size, d_model, padding_idx=pad_idx)
        self.tgt_embed = nn.Embedding(tgt_vocab_size, d_model, padding_idx=pad_idx)

        # Sinusoidal positional encoding
        pe = self._build_sinusoidal_pe(max_seq_len, d_model)
        self.register_buffer("pe", pe)

        self.transformer = nn.Transformer(
            d_model=d_model,
            nhead=nhead,
            num_encoder_layers=num_encoder_layers,
            num_decoder_layers=num_decoder_layers,
            dim_feedforward=dim_feedforward,
            dropout=dropout,
            batch_first=True,
        )
        self.output_proj = nn.Linear(d_model, tgt_vocab_size)

        # Initialize weights
        nn.init.xavier_uniform_(self.src_embed.weight)
        nn.init.xavier_uniform_(self.tgt_embed.weight)
        nn.init.xavier_uniform_(self.output_proj.weight)

    def _build_sinusoidal_pe(self, max_len: int, d_model: int) -> torch.Tensor:
        """Build sinusoidal positional encodings: PE(pos,2i)=sin(pos/10000^(2i/d))."""
        position = torch.arange(max_len).unsqueeze(1).float()
        div_term = torch.exp(
            torch.arange(0, d_model, 2).float() * (-torch.log(torch.tensor(10000.0)) / d_model)
        )
        pe = torch.zeros(1, max_len, d_model)
        pe[0, :, 0::2] = torch.sin(position * div_term)
        pe[0, :, 1::2] = torch.cos(position * div_term)
        return pe

    def encode(
        self,
        src: torch.Tensor,               # (batch, src_len)
        src_key_padding_mask: Optional[torch.Tensor] = None,  # (batch, src_len)
    ) -> torch.Tensor:
        """Encode source sequence to memory."""
        src_emb = self.src_embed(src) * (self.d_model ** 0.5)  # scale by sqrt(d_model)
        src_emb = src_emb + self.pe[:, :src.size(1), :]
        return self.transformer.encoder(
            src_emb, src_key_padding_mask=src_key_padding_mask
        )

    def decode(
        self,
        tgt: torch.Tensor,               # (batch, tgt_len)
        memory: torch.Tensor,            # (batch, src_len, d_model)
        tgt_mask: Optional[torch.Tensor] = None,              # (tgt_len, tgt_len) causal mask
        memory_key_padding_mask: Optional[torch.Tensor] = None,
    ) -> torch.Tensor:
        """Decode target sequence given encoder memory."""
        tgt_emb = self.tgt_embed(tgt) * (self.d_model ** 0.5)
        tgt_emb = tgt_emb + self.pe[:, :tgt.size(1), :]
        output = self.transformer.decoder(
            tgt_emb, memory,
            tgt_mask=tgt_mask,
            memory_key_padding_mask=memory_key_padding_mask,
        )
        return self.output_proj(output)  # (batch, tgt_len, tgt_vocab_size)

    def forward(
        self,
        src: torch.Tensor,
        tgt: torch.Tensor,
        src_key_padding_mask: Optional[torch.Tensor] = None,
    ) -> torch.Tensor:
        """Full forward pass with causal mask on target."""
        tgt_mask = nn.Transformer.generate_square_subsequent_mask(
            tgt.size(1), device=tgt.device
        )
        memory = self.encode(src, src_key_padding_mask)
        return self.decode(tgt, memory, tgt_mask, src_key_padding_mask)
```

**Stated plainly.** `PE(pos, 2i) = sin(pos / 10000^(2i/d))` says: "give every position a fingerprint built from a stack of clocks — a fast one that ticks every few tokens, a slow one that ticks every few thousand — and read all the hands at once."

Attention is permutation-invariant: shuffle the input tokens and the raw attention output is unchanged. Something has to inject order, and adding a position-dependent vector to each embedding is the cheapest way to do it.

| Symbol | What it is |
|--------|------------|
| `pos` | Absolute token index, `0, 1, 2, ...` |
| `i` | Index of the sine/cosine *pair*. Pair `i` occupies embedding dimensions `2i` and `2i+1` |
| `d` | Model dimension, `512` here — so there are `d/2 = 256` pairs |
| `10000^(2i/d)` | The denominator, i.e. the clock's period divider. Runs `1` (pair 0) up to `~9647` (pair 255) |
| `10000` | Chosen so the slowest clock's wavelength (`~60,600` tokens) far exceeds any real sequence |
| sin / cos pairing | Each pair stores both, so `PE(pos + k)` is a fixed 2D rotation of `PE(pos)` |

**Walk one example.** Denominators and wavelengths across the 512 dimensions, then the actual values at four positions:

```
  pair i    dims        denominator = 10000^(2i/512)     wavelength = 2*pi*denom
      0     0,   1                    1.00                        6.28 tokens
     32    64,  65                    3.16                       19.87 tokens
     64   128, 129                   10.00                       62.83 tokens
    128   256, 257                  100.00                      628.32 tokens
    255   510, 511                 9646.62                   60611.48 tokens

  values (sin, cos) at selected positions
                  pair 0 (fast)         pair 32 (medium)      pair 64 (slow)
  pos =  0     ( 0.0000,  1.0000)     ( 0.0000,  1.0000)    ( 0.0000,  1.0000)
  pos =  1     ( 0.8415,  0.5403)     ( 0.3110,  0.9504)    ( 0.0998,  0.9950)
  pos =  2     ( 0.9093, -0.4161)     ( 0.5911,  0.8066)    ( 0.1987,  0.9801)
  pos = 10     (-0.5440, -0.8391)     (-0.0207, -0.9998)    ( 0.8415,  0.5403)
```

Two things fall out of that table. First, the fast pair has already wrapped around by `pos = 10` (its value there is nothing like `pos = 0`), while the slow pair has barely moved from `1.0000` to `0.9801` after two tokens — so short-range order is resolved by the fast clocks and long-range order by the slow ones, and no two positions under `~60,000` share a full fingerprint. Second, note that pair 64 at `pos = 10` reads `(0.8415, 0.5403)`, byte-for-byte what pair 0 reads at `pos = 1` — both are the angle `1.0` radian. That is the geometry the extrapolation claim rests on: a shift of `k` positions is the *same* rotation regardless of where you start, so relative offsets are linearly recoverable and unseen positions still produce well-formed vectors.

**Why the embedding is multiplied by `sqrt(d_model)` first.** In `encode()` and `decode()` the token embedding is scaled by `self.d_model ** 0.5` before the positional encoding is added — `sqrt(512) = 22.6274`. Xavier-initialized embeddings have per-component magnitude near `1/sqrt(d)`, while the sinusoids are always in `[-1, 1]`. Skip the scaling and the position signal is roughly `22x` louder than the token identity it is annotating, so the early layers spend their capacity on position instead of meaning. The multiply simply puts the two signals on the same scale before the sum.

---

## 7. Real-World Examples

**Google Neural Machine Translation (GNMT, 2016):** Eight encoder LSTM layers (1 bidirectional + 7 unidirectional) and 8 decoder layers with attention. Beam width 8-12, length penalty `lp(Y) = (5+|Y|)^alpha / 6^alpha` with alpha=0.2 and coverage penalty beta=0.2. On a human side-by-side evaluation of isolated simple sentences, the system reduced translation errors by an average of 60% versus Google's phrase-based production system. The coverage penalty (penalizing attention distributions that focus repeatedly on the same source tokens) prevented repetition.

**WMT14 with the original Transformer (Vaswani et al., 2017):** The *big* model (6 layers, 16 heads, d_model=1024) set the WMT14 En-De record at 28.4 BLEU; the *base* model (6 layers, 8 heads, d_model=512) scored 27.3. Both decoded with beam width 4 and length penalty alpha=0.6 under the Wu et al. formula, and the big model beat every previously published single model and ensemble.

**Speech recognition (Listen, Attend and Spell, 2015):** First application of attention to large-vocabulary speech, emitting **characters** directly with no pronunciation lexicon. A pyramidal BiLSTM encoder halves the time resolution at each of its 3 pyramid layers (8x total), which is what makes attention over an acoustic frame sequence tractable. Decoding used a beam of 32 with optional LM rescoring.

**Document summarization (BART, 2019):** Encoder-decoder transformer fine-tuned for summarization. The `facebook/bart-large-cnn` generation config is beam width 4, `length_penalty=2.0`, `no_repeat_ngram_size=3`, `min_length=56`, `max_length=142`. Because the penalty divides a negative log-probability, `2.0` pushes the decoder toward *longer* summaries — CNN/DailyMail references run about three sentences, and without it beam search terminates far too early.

---

## 8. Tradeoffs

| Decoding Strategy | Quality | Diversity | Speed | Best For |
|------------------|---------|-----------|-------|---------|
| Greedy | Low | None | Fast (1x) | Latency-critical, acceptable quality |
| Beam search (k=4) | Good | Low | 4x slower | Translation, summarization |
| Beam search (k=20) | No gain; often regresses | Very low | 20x slower | Research, reranking candidates |
| Top-k (k=50) | Good | Medium | 1x | Story generation, code |
| Nucleus (p=0.9) | Good | High | 1x | Creative tasks, diverse outputs |
| Temperature (T=0.7) | Good | Medium | 1x | General purpose generation |

| Additive vs Multiplicative Attention | |
|--------------------------------------|--|
| Additive (Bahdanau) | Handles different encoder/decoder dims; 3 learned projections; better on small datasets |
| Multiplicative (Luong dot) | No learned parameters; faster; requires same dims; less stable at high d_model without sqrt(d_k) scaling |
| Multiplicative (general) | One learned matrix; compromise between dot and additive |

| Teacher Forcing vs Scheduled Sampling | |
|---------------------------------------|--|
| Teacher forcing | Fast convergence; exposure bias at inference (distribution shift) |
| Scheduled sampling | Reduces bias; slower convergence; probability p of using model output increases over training |

---

## 9. When to Use / When NOT to Use

### Use Bahdanau/Luong attention (RNN-based encoder-decoder) when:

- Short to medium sequences (< 200 tokens), especially when exact alignment is needed
- Computational budget is very limited (CPU-only, edge deployment)
- Task has strong monotonic alignment (speech recognition, character-level translation)
- Training data is small (<100K examples) and transformer would overfit

### Use encoder-decoder transformer when:

- Translation, summarization, or any seq2seq task with large data (>1M examples)
- Task benefits from bidirectional encoding (full source context for each step)
- Quality is more important than latency

### Use beam search when:

- Output quality and fluency are critical (translation, caption generation)
- You need multiple diverse hypotheses for downstream reranking
- Temperature sampling would produce incoherent text (structured outputs, code)

### Use nucleus/temperature sampling when:

- Diversity or creativity is required (story generation, brainstorming)
- Factual accuracy matters less than variety
- Generating multiple unique candidates for human selection

### Do NOT use large beam widths when:

- Serving at >100 RPS — beam width 20 is 5x slower than beam width 4 with marginal quality gain
- Generating long sequences (>200 tokens) — beam search on long outputs produces generic, repetitive text (the "dull" output problem)
- Task benefits from diversity (use sampling instead)

---

## 10. Common Pitfalls

### Pitfall 1: Beam search repetition without n-gram blocking

```python
# BROKEN: Standard beam search for summarization
# Output: "The company announced the product. The company announced the product."

# FIXED: no-repeat-ngram-size=3 in HuggingFace generation
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

model = AutoModelForSeq2SeqLM.from_pretrained("facebook/bart-large-cnn")
tokenizer = AutoTokenizer.from_pretrained("facebook/bart-large-cnn")

inputs = tokenizer(long_article, return_tensors="pt", truncation=True, max_length=1024)
summary_ids = model.generate(
    **inputs,
    num_beams=4,
    length_penalty=2.0,
    no_repeat_ngram_size=3,    # Block any 3-gram that has appeared before
    min_length=56,
    max_length=142,
)
```

### Pitfall 2: Exposure bias causing compounding errors

```python
# During training (teacher forcing):
# Input to decoder step t: [ground truth y_{t-1}]  <- always correct
# At inference:
# Input to decoder step t: [model's prediction y_{t-1}]  <- may be wrong

# If y_{t-1} prediction is wrong, subsequent tokens are generated from
# a distribution the model was never trained on -> error compounds

# PARTIAL FIX: Scheduled sampling
import random

def scheduled_sampling_decode(model, encoder_output, tgt, epsilon: float = 0.3):
    """
    With probability epsilon, use model's own previous prediction instead of ground truth.
    Increase epsilon gradually during training (0.0 -> 0.5 over first 100K steps).
    """
    decoder_input = tgt[:, :1]  # start with BOS token
    outputs = []
    for t in range(1, tgt.size(1)):
        logits = model.decode(decoder_input, encoder_output)  # (batch, t, vocab)
        last_logit = logits[:, -1, :]
        predicted = last_logit.argmax(dim=-1, keepdim=True)   # (batch, 1)

        if random.random() < epsilon:
            # Use model's prediction
            next_input = predicted
        else:
            # Use ground truth
            next_input = tgt[:, t:t+1]

        decoder_input = torch.cat([decoder_input, next_input], dim=1)
        outputs.append(logits[:, -1, :])

    return torch.stack(outputs, dim=1)
```

### Pitfall 3: Padding mask not applied in cross-attention

```python
# BROKEN: Cross-attention attends to padding tokens in encoder output
# Padding positions carry zero embedding but still receive non-zero attention weights
# This dilutes the context vector and degrades performance on variable-length inputs

model.forward(src, tgt)  # missing src_key_padding_mask

# FIXED: Always pass source padding mask to encoder and decoder
src_key_padding_mask = (src == pad_idx)   # True where padding
model.forward(src, tgt, src_key_padding_mask=src_key_padding_mask)

# PyTorch convention: True = masked (ignored), False = attend
# HuggingFace convention: 1 = attend, 0 = masked (reversed!)
# Always check which convention your framework uses.
```

### Pitfall 4: Length penalty misconfiguration for tasks

```python
# Direction reminder: the score is a NEGATIVE log-prob divided by lp, so a
# LARGER alpha yields a less-negative score for long hypotheses -> longer output.
# alpha=0.6 works for translation but is wrong for:
# - Summarization: needs a larger alpha (1.5-2.0) so summaries reach gold length
# - QA answer extraction: needs no penalty (alpha=0.0) since answers are short
# - Terse structured output: a negative alpha actively rewards brevity

# Tuning guidance:
ALPHA_MAP = {
    "translation": 0.6,       # Vaswani et al. 2017, WMT14
    "summarization": 1.5,     # Push summaries out to gold length
    "qa_extraction": 0.0,     # Short answers preferred
    "terse_structured": -0.2, # Actively reward shorter outputs
}
```

### Pitfall 5: Attention collapse in very long sequences

```python
# Symptom: attention weights nearly uniform across all positions
# (attention_weights.entropy() close to log(src_len))
# The model cannot focus — equivalent to using no attention

# Root cause: QK dot products become very large for high d_model without sqrt(d_k) scaling
# A 512-dimensional dot product has variance ~512x a 1-dimensional product
# softmax of large values approaches uniform (zero gradient region)

# Check: ensure d_k scaling is applied
def scaled_dot_product_attention(Q, K, V, d_k: int):
    scores = torch.bmm(Q, K.transpose(1, 2)) / (d_k ** 0.5)   # critical!
    weights = F.softmax(scores, dim=-1)
    return torch.bmm(weights, V), weights
```

**What the formula is telling you.** `QK^T / sqrt(d_k)` says: "measure how well each query matches each key with a dot product, then shrink the result by the square root of the vector length so the numbers stay the same size no matter how wide the vectors are."

The divisor is not a tuning constant and not a heuristic — it is the exact factor that cancels the growth of the dot product with dimension, and it is derived below.

| Symbol | What it is |
|--------|------------|
| `Q` | Queries — "what this position is looking for", shape `(seq, d_k)` |
| `K` | Keys — "what each position offers", shape `(seq, d_k)` |
| `K^T` | Transpose, so `Q · K^T` produces one score per (query, key) pair: shape `(seq, seq)` |
| `d_k` | Length of a single query/key vector. `d_model / n_heads`, so `512 / 8 = 64` |
| `sqrt(d_k)` | The divisor. `sqrt(64) = 8`, `sqrt(512) = 22.6274` |
| `Var[q · k]` | Variance of one dot product. Equals `d_k` when components are independent with variance 1 |

**Walk one example — where the sqrt comes from.** A dot product is a sum of `d_k` independent products. Variances of independent terms add, so:

```
  q . k = q_1*k_1 + q_2*k_2 + ... + q_dk * k_dk        (d_k terms)

  each term:  mean 0, variance 1  (unit-variance q and k)
  sum:        mean 0, variance = d_k          <- variances ADD, they do not average

  d_k         Var[q.k]      std dev = sqrt(d_k)
     1              1                 1.0000
    64             64                 8.0000       <- one head, d_model=512 / 8 heads
   512            512                22.6274       <- single-head over the full d_model

  divide by sqrt(d_k):  Var[ (q.k) / sqrt(d_k) ] = d_k / d_k = 1     for EVERY d_k
```

**Walk one example — what breaks without it.** Four keys scored against one query at `d_k = 512`, with scores spread across the natural `+/-1 std dev` range of `22.6274`:

```
  raw scores           22.6000    11.3000     0.0000   -11.3000

  UNSCALED softmax
    weights          0.99998763  0.00001237  0.00000000  0.00000000
    -> effectively one-hot. Ratio between the top two weights: 80,822x.
    -> d(softmax)/d(score) ~ w*(1-w) = 1.2e-5 for the winner, ~0 for everyone else.
       Gradient vanishes for all non-maximum keys: they can never be learned into
       relevance, so the alignment freezes wherever random init happened to put it.

  SCALED by sqrt(512) = 22.6274
    scores            0.9988      0.4994      0.0000     -0.4994
    weights           0.4548      0.2760      0.1675      0.1017     (sums to 1.0000)
    -> a real soft distribution. Every key still receives gradient and can compete.
```

Both failure modes named in the pitfall comment above are the same phenomenon seen from opposite ends. If the query/key scale is *too large* you get the one-hot freeze shown here; if training then drives the logits toward zero to escape it, every row flattens toward `1/src_len` — the near-uniform "attention collapse" the symptom describes, with `entropy -> log(src_len)`. The `/ sqrt(d_k)` divisor removes the dimension from the equation entirely so neither end is reached by accident, and it costs one scalar division per attention matrix. This is also the answer to why Bahdanau never needed it: `tanh` had already bounded the energies (Section 4.1).

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `torch.nn.Transformer` | Built-in encoder-decoder transformer | `batch_first=True` required in modern PyTorch |
| `transformers` (HuggingFace) | Pretrained seq2seq models (BART, T5, mBART, OPUS-MT) | `model.generate()` supports beam, nucleus, top-k |
| `sacrebleu` | BLEU score computation | Standard benchmark evaluation; use `corpus_bleu` not `sentence_bleu` |
| `fairseq` (Meta) | Efficient seq2seq training | Used for WMT competition models, fast beam search |
| `OpenNMT-py` | Reference NMT implementation | Academic research, reproducible NMT baselines |
| `BertViz` | Attention visualization | Visualize encoder-decoder cross-attention patterns |
| `ctranslate2` | Fast inference for seq2seq | 2-4x speedup over HuggingFace inference |

---

## 12. Interview Questions with Answers

**Q: What is the attention bottleneck problem and how does attention solve it?**
**Short:** Without attention, an encoder-decoder must squeeze the whole source sentence into one fixed vector, which degrades badly past 15-20 tokens.
Without attention, an encoder-decoder RNN compresses the entire source sequence into a single fixed-size vector (the last encoder hidden state). For a 50-word sentence mapped to a 512-dimensional vector, all positional information must coexist in that vector. Performance degrades significantly for sequences >15-20 tokens. Attention solves this by producing one encoder hidden state per input position — a 50-word sentence produces 50 vectors of 512 dimensions. The decoder at each step computes a weighted sum of these 50 vectors (the context vector), dynamically "selecting" the most relevant positions. The bottleneck is eliminated: information from any position can be directly accessed in O(1) steps.

**Q: Explain the difference between Bahdanau and Luong attention mathematically.**
**Short:** Bahdanau's additive attention uses a learned tanh energy function, while Luong's multiplicative attention scores with a dot product or matrix.
Bahdanau uses an additive energy function: `e_{ti} = v^T tanh(W_1 h_i + W_2 s_t)`, where `W_1`, `W_2`, and `v` are learned parameters. The tanh introduces nonlinearity, allowing the model to capture complex interactions between encoder states and decoder states. It can handle different encoder and decoder dimensions via the projection matrices. Luong computes the energy after the decoder step (versus before in Bahdanau) and offers three variants. The dot product variant: `e_{ti} = s_t^T h_i` has no learned parameters and requires encoder and decoder to have the same dimension. The general variant: `e_{ti} = s_t^T W h_i` adds a learnable matrix. Practically, Luong general is slightly faster (fewer parameters, no tanh) while Bahdanau is more expressive and works well when encoder/decoder dimensions differ.

**Q: Why do we divide by sqrt(d_k) in transformer attention?**
**Short:** Dividing by sqrt(d_k) rescales dot-product variance back to about 1, keeping softmax out of the near-one-hot regime where gradients vanish.
The dot product `Q · K^T` between two vectors of dimension d_k has variance approximately equal to d_k when the vectors have unit variance. For d_k=512, the dot products have standard deviation ~22 — large enough that the softmax becomes nearly one-hot (all weight on the maximum element), causing vanishing gradients for non-maximum keys. Dividing by sqrt(d_k) rescales the variance to 1 regardless of dimension, keeping softmax in a regime with meaningful gradients. At d_k=64 (standard for multi-head with d_model=512, 8 heads), the unscaled variance is 64 and the standard deviation is 8, which already causes significant gradient issues during training.

**Q: What is beam search and when does it fail?**
**Short:** Beam search keeps the top-K partial sequences at each step but can fail through repetition, length bias, and beams collapsing to similar outputs.
Beam search maintains K candidate sequences (beams) at each decoding step, expanding each by one token and keeping the top K by cumulative log-probability. Unlike greedy decoding (K=1), it finds better global sequences by not committing prematurely to locally highest-probability choices. Beam search fails in three scenarios: (1) repetition — beam search tends to produce generic, repetitive output because common n-grams have high probability and are reinforced across beams; (2) length bias — beams are scored by log-probability which decreases with length, so short sequences are unfairly favored without length penalty; (3) diversity collapse — all beams converge to similar sequences since they share the same scoring objective. For creative text generation, nucleus sampling outperforms beam search because diversity is desired. For structured outputs (translation, code), beam search with n-gram blocking is typically preferred.

**Q: What is the coverage mechanism in neural machine translation and why was it needed?**
**Short:** Coverage tracks how much attention each source position has already received, penalizing the decoder for over- or under-translating tokens.
Coverage tracks how much attention each source position has already received, then penalizes the decoder for revisiting positions it has already translated. It exists because early attention-based NMT could focus repeatedly on the same source tokens (over-translation, e.g., "cat" translated three times) or skip source tokens entirely (under-translation, e.g., a word is never translated). The mechanism adds a coverage vector `C_t = Σ_{t'<t} α_{t'}` over source positions; Tu et al. (2016) feed it back into the attention model, while GNMT adds a decode-time coverage penalty `cp(X;Y) = beta * Σ_i log(min(Σ_t α_{t,i}, 1.0))` to the beam score with beta=0.2. Both push the model to "cover" all source positions exactly once, and GNMT reports the coverage penalty helping most on long sentences.

**Q: How does teacher forcing cause exposure bias and what strategies mitigate it?**
**Short:** Teacher forcing trains on ground-truth previous tokens the model never sees at inference, causing compounding errors that scheduled sampling reduces.
Teacher forcing provides the ground-truth previous token as decoder input at each training step: `P(y_t | y_1^*, ..., y_{t-1}^*, x)`. At inference, the model instead conditions on its own previously generated tokens: `P(y_t | y_1, ..., y_{t-1}, x)`. If the model generates an incorrect token at step t-1, subsequent predictions are conditioned on an input the model has never seen during training, causing compounding errors. Three mitigation strategies: (1) scheduled sampling — with increasing probability during training, use the model's own prediction instead of ground truth; (2) minimum risk training — optimize for expected BLEU directly using Monte Carlo sampling, training on the actual inference distribution; (3) contrastive decoding — train a small negative model and use log(P_pos) - log(P_neg) as the generation objective, naturally penalizing the common errors of the base model.

**Q: Compare nucleus sampling vs beam search for code generation.**
**Short:** Beam search yields more consistent, idiomatic code, while nucleus sampling trades consistency for the diversity needed in pass@k evaluation.
Beam search favors high-probability sequences — for code, this often means generating boilerplate that is syntactically correct but functionally wrong (the model is confident about common patterns). Nucleus sampling introduces stochasticity, which can generate novel code structures but also syntactic errors. In practice for code generation: beam search with a small width (4-8) produces more consistent, idiomatic code; nucleus sampling with p=0.95 is useful when generating multiple diverse candidates for a pass@k evaluation. Production code assistants generally use temperature sampling rather than beam search because latency is critical (beam width 5 is roughly 5x slower) and pass@k evaluation wants a *sample* of outputs, not a single best; the Codex paper tunes temperature per k, with higher temperature paying off as k grows.

**Q: What is label smoothing in sequence generation and why does it help?**
**Short:** Label smoothing replaces one-hot targets with a soft distribution, preventing overconfidence and improving BLEU at the cost of higher perplexity.
Label smoothing replaces the one-hot target distribution (1 for correct token, 0 for others) with a soft distribution: ε/(V-1) for all wrong tokens, 1-ε for the correct token. ε=0.1 is standard. This prevents the model from becoming overconfident on training data — an overconfident model produces poorly calibrated probabilities and overfits to noise in the training labels. For sequence generation, label smoothing reduces cross-entropy loss by ~0.1 and improves BLEU by 1-2 points on WMT translation benchmarks. The downside: perplexity (evaluated against one-hot targets) appears higher even when actual generation quality improves — so always evaluate BLEU rather than perplexity when label smoothing is used.

**Q: Why does beam search width have diminishing returns past k=4-8?**
**Short:** BLEU quality plateaus and can even decline past beam widths of 4-8, because extra hypotheses mostly duplicate paths already explored.
Quality plateaus quickly because the extra hypotheses past k=4-8 are near-duplicates of paths already covered, differing only in low-probability branches the model correctly avoided. The published NMT result is stronger than "diminishing returns": BLEU peaks around small beams and then *declines* as the beam grows — the "beam search curse" (Koehn & Knowles 2017; Yang, Huang & Ma 2018) — because larger beams surface short, high-probability hypotheses that a length penalty only partly corrects. Wu et al. (2016) likewise report that dropping from 8-12 beams to 4 or 2 has only a slight negative effect on BLEU. For production: k=4 or k=5 is the standard practical choice, balancing quality and latency.

**Q: Explain the difference between self-attention and cross-attention in an encoder-decoder transformer.**
**Short:** Self-attention takes queries, keys, and values from the same sequence, while cross-attention takes queries from the decoder and keys/values from the encoder.
In self-attention (both in the encoder and in the decoder's first sublayer), queries, keys, and values all come from the same sequence: `Q = K = V = X · W_{Q/K/V}`. Each token attends to all other tokens in the same sequence to build contextual representations. In cross-attention (the decoder's second sublayer), queries come from the decoder's current representations and keys/values come from the encoder's output: `Q = decoder_state · W_Q`, `K = encoder_output · W_K`, `V = encoder_output · W_V`. This is the attention mechanism that performs alignment — each decoder position queries the encoder memory to extract relevant source information. The causal mask in the decoder's self-attention prevents positions from attending to future positions; the cross-attention has no causal constraint because the full encoder output is always available.

**Q: How does a coverage penalty prevent repetition in beam search for summarization?**
**Short:** A coverage penalty scores beams by how evenly attention spreads across source tokens, discouraging the repeated focus that causes repetition.
Repetition in beam search occurs because high-frequency n-grams dominate beam scores. A length-n phrase repeated k times contributes the same log-probability as k independent occurrences, but is far less informative. The `no_repeat_ngram_size=n` heuristic (HuggingFace) sets the log-probability of any token that would create a repeated n-gram to -infinity, effectively blocking repetition. The coverage penalty (used in GNMT) is softer: it penalizes the total score proportionally to `Σ_i log(min(Σ_{t} α_{t,i}, 1))`, encouraging each source token to receive attention exactly once. The n-gram blocking is more aggressive and simpler; the coverage penalty is differentiable and can be incorporated into training. For extractive summarization (PEGASUS), n-gram blocking (n=3) is standard.

**Q: How do you debug a poor attention alignment in an encoder-decoder model?**
**Short:** Visualize attention as a heatmap to check for a near-diagonal pattern, then look for attention collapse or garbage-collection tokens as failure modes.
Step 1: Visualize attention weights as a heatmap (src_len x tgt_len). Expected pattern for translation: near-diagonal alignment (the i-th target word should attend most to source words around position i, accounting for reordering). Step 2: Check for attention collapse — if all rows are nearly uniform (high entropy), the model is not learning to focus. Common causes: learning rate too high in early training, attention dimension too large without scaling, insufficient training data. Step 3: Check for attention concentration — if all rows concentrate on one or two tokens (usually period or BOS), the model is using those as "garbage collection" tokens. This indicates the encoder representations are poor. Step 4: Add coverage penalty to the training objective to force distributed attention. Step 5: Check that the padding mask is correctly applied — if padding tokens are attended to, they pollute the context vector.

**Q: What is diverse beam search and when would you use it?**
**Short:** Diverse beam search splits beams into groups with a diversity penalty between them, producing genuinely different outputs instead of near-duplicates.
Standard beam search finds multiple high-probability sequences, but they tend to be very similar (differing in the last 1-2 words). Vijayakumar et al. (2018) proposed Diverse Beam Search: divide the K beams into G groups of size K/G, then add a diversity penalty that discourages beams in different groups from attending to the same tokens. Within each group, standard beam search applies; between groups, a similarity penalty is added to the score. Use case: generating multiple distinct descriptions for an image (G=5 groups might yield "a dog playing ball," "a golden retriever in a park," "an energetic dog outdoors," etc.). Also useful in code generation when you want to evaluate K syntactically different solutions rather than K near-identical ones.

**Q: What is the role of the sinusoidal positional encoding in seq2seq transformers and how does it enable extrapolation?**
**Short:** Sinusoidal positional encodings let relative position shifts be expressed as a linear transformation, giving limited extrapolation beyond training length.
Sinusoidal positional encoding adds a fixed encoding PE(pos, 2i) = sin(pos/10000^(2i/d)) and PE(pos, 2i+1) = cos(pos/10000^(2i/d)) to each position's embedding. The key property: PE(pos+k) can be expressed as a linear function of PE(pos) — specifically, a 2D rotation matrix with angle k/10000^(2i/d). This means relative position differences are representable as linear transformations, making it easier for the attention mechanism to learn position-relative patterns. Unlike learned absolute encodings, sinusoidal encodings can be computed for any position at inference, enabling limited length extrapolation. However, extrapolation beyond training length still degrades significantly because the model learns attention patterns for the positions seen during training. Modern solutions (RoPE, ALiBi) provide much better extrapolation.

**Q: Why does dot-product attention need sqrt(d_k) scaling but additive attention does not?**
**Short:** Additive attention's tanh naturally bounds its energies, while dot-product attention's variance grows with dimension and needs explicit rescaling.
Additive attention passes the summed projections through a tanh, which bounds the pre-softmax energies, so it stays stable at high dimension without any explicit scaling. The dot product h_i · s_t, by contrast, is a sum of d_k element-wise products whose variance grows linearly with d_k — at d_k=512 the standard deviation is ~22, pushing softmax into a near-one-hot regime where gradients vanish for all non-maximum keys. Dividing by sqrt(d_k) rescales that variance back to ~1 regardless of dimension. This is precisely why Bahdanau's additive form was numerically robust before the scaling trick existed, and why the transformer's *scaled* dot-product attention was needed to make the cheaper multiplicative form usable at d_model=512.

**Q: In an encoder-decoder transformer, why is the encoder run once but the decoder run autoregressively?**
**Short:** The encoder output depends only on the fixed source and is cached once, while the decoder must run step by step conditioning on its own past tokens.
The encoder output (the memory) depends only on the fixed source sequence, so it is computed once and cached, while the decoder must run step by step because each token conditions on the previously generated one. During inference you encode the source a single time, then loop the decoder: at step t it attends over the cached encoder memory (unchanged) plus its own tokens 1..t-1. This asymmetry drives two production optimizations — pre-compute and cache the encoder memory per input, and use a KV cache for the decoder's self-attention so each step computes K and V for one new token instead of all t. The step still attends over all t cached pairs. Recomputing the encoder every decode step is a common and costly beginner mistake.

**Q: What is local attention in the Luong formulation and when is it preferable to global attention?**
**Short:** Local attention restricts scoring to a small window around a predicted alignment center, cutting cost when the true alignment is roughly monotonic.
Local attention predicts an alignment center p_t and attends only to a window [p_t - D, p_t + D] around it, cutting cost from O(source length) to O(window) per decoder step. Global attention re-scores every source position at every decoder step, which is wasteful when the alignment is roughly monotonic and the relevant source region is narrow. Local attention shines in speech recognition and character-level translation, where the output tracks the input left-to-right and the useful context is a small neighborhood; Luong et al. (2015) set D=10 and report local-p attention beating global attention by +0.9 BLEU on WMT English-German. The tradeoff: if p_t is mispredicted, the true aligned position can fall outside the window and be lost, so local attention is risky for tasks with long-range reordering (e.g., English↔Japanese).

---

## 13. Best Practices

1. Always apply length penalty (alpha=0.6-1.0) in beam search for translation; without it, beam search pathologically favors short sequences that terminate early.
2. Use `no_repeat_ngram_size=3` for abstractive summarization to prevent copying artifacts; disable it for extractive QA where repeating key phrases is expected.
3. Monitor attention entropy during training — if per-position entropy exceeds log(src_len/2), the attention is not focusing; lower the learning rate or add attention regularization.
4. Apply the padding mask in both encoder self-attention and decoder cross-attention — missing either causes attention to "waste weight" on padding tokens.
5. For production seq2seq inference, pre-compute and cache encoder outputs; decoder autoregressive steps depend on encoder memory which is fixed per input.
6. Use label smoothing (ε=0.1) in seq2seq training — the BLEU improvement (1-2 points) comes at zero inference cost.
7. Calibrate beam width to your latency budget: k=4 gives 95% of maximum beam quality at 4x greedy cost; k>8 is rarely worth the added latency in production.
8. When switching from RNN-based attention to transformer attention, verify that the `sqrt(d_k)` scaling is applied — it is easy to accidentally omit and causes silent performance degradation.
9. For multilingual translation, use language token prefixes (e.g., `<2de>` for German) in the decoder; without explicit target language conditioning, mBART-style models hallucinate wrong languages.
10. Profile memory usage: cross-attention materializes an (encoder_len × decoder_len) matrix per head per layer — for long source documents (2048 tokens) and 6 decoder layers, this becomes the dominant memory cost.

---

## 14. Case Study

### Problem: Multilingual Document Summarization

**Context:** A news agency summarizes articles in 12 languages into English for global editorial distribution. Articles average 800 tokens; target summaries average 80 tokens (10:1 compression ratio). 2M parallel article-summary pairs in English; 50K-200K pairs per language.

**Architecture:** mBART-large (12 encoder + 12 decoder layers, d_model=1024, 16 heads, ~680M params, pretrained on 25 languages). Cross-attention (12 decoder layers each attending to 800 encoder positions) is the memory bottleneck.

**Training configuration:**

```python
# HuggingFace Trainer config
training_args = {
    "per_device_train_batch_size": 4,
    "gradient_accumulation_steps": 8,        # effective batch = 32
    "learning_rate": 3e-5,
    "warmup_steps": 500,
    "max_steps": 100_000,
    "fp16": True,
    "label_smoothing_factor": 0.1,
    "predict_with_generate": True,
    "generation_max_length": 128,
    "generation_num_beams": 4,
}

# Generation config
gen_config = {
    "num_beams": 4,
    "length_penalty": 1.5,
    "no_repeat_ngram_size": 3,
    "min_length": 30,
    "max_length": 128,
    "forced_bos_token_id": tokenizer.lang_code_to_id["en_XX"],
}
```

**Key findings:**

- Beam width 4 vs 8: +0.3 ROUGE-L at 2x latency cost. Deployed with k=4.
- Length penalty 1.5 vs 0.6: summaries at lp=0.6 were 40% shorter than gold; lp=1.5 matched gold length distribution.
- Coverage attention monitoring: 3% of Arabic articles produced near-uniform attention (entropy >6.0) indicating alignment failure. Root cause: Arabic RTL encoding required explicit language token. Fixed by prepending `<ar_AR>` to source.
- Cross-attention memory: 800 (source) × 128 (max target) × 12 layers × 16 heads × 4 bytes = 78.6MB per sequence in FP32. Using FP16 reduced to 39.3MB, so even large batches fit comfortably on a 40GB A100.
- Production throughput: 45 articles/second (800-token source, 80-token target) on 4x A100 GPUs. Target: 50/second. Optimization: ctranslate2 FP16 inference achieved 67 articles/second.

**BROKEN → FIX: tagging every source language as English.** The Arabic alignment failure above is what this bug looks like from the outside, and "prepending the language token" is done through the tokenizer, not by editing the text. mBART marks the source language with a language-code token that the tokenizer appends after `</s>`, and it takes that code from `tokenizer.src_lang`.

```python
from transformers import AutoTokenizer, BatchEncoding

tok = AutoTokenizer.from_pretrained("facebook/mbart-large-cc25")   # src_lang defaults to "en_XX"

# BROKEN: one tokenizer call for all 12 languages; every source ends in </s> en_XX
batch = tok(arabic_articles, max_length=800, truncation=True, padding=True, return_tensors="pt")
# the encoder is told Arabic text is English
```

```python
# FIX: set the source language per batch, so the correct code token is appended
def encode(texts: list[str], lang_code: str) -> BatchEncoding:
    tok.src_lang = lang_code              # e.g. "ar_AR", "de_DE", "ja_XX"
    return tok(texts, max_length=800, truncation=True, padding=True, return_tensors="pt")


batch = encode(arabic_articles, "ar_AR")
```

Batch by source language so each batch has one `src_lang`, and keep `forced_bos_token_id` set to the `en_XX` id at generation, as in the config above, so the decoder's target language stays fixed. Checking `tok.convert_ids_to_tokens(batch["input_ids"][0])[-2:]` in a unit test (it should end in `</s>` and the language code) catches the bug before training rather than in the attention-entropy dashboards.
