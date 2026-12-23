# Positional Encoding — Deep Dive
> This file is a deep-dive sub-file of the [Foundations & Architecture](foundations_and_architecture.md) module.
> It covers positional encoding mathematical derivations, RoPE, ALiBi, YaRN, NTK-aware scaling,
> and context extension techniques.
> The parent README covers these at a survey level; this file provides full derivations.

---

## 1. Concept Overview

Transformers are permutation-equivariant by design: without additional information, `Attention(Q, K, V)` produces the same output regardless of token order. Feeding "cat sat the on mat" produces identical attention patterns as "the cat sat on the mat" — a fundamental problem for language understanding.

Positional encoding injects order information. The challenge is doing this in a way that:
1. Generalizes to sequences longer than training (extrapolation)
2. Preserves the ability to capture relative distances between tokens
3. Is computationally cheap and compatible with efficient attention kernels
4. Allows extension of trained models to longer contexts without full retraining

Three generations of solutions: Sinusoidal APE (2017, cannot extrapolate), RoPE (2021, graceful extrapolation via rotation), and context extension methods (2023, extending trained RoPE models to longer contexts).

---

## 2. Intuition

One-line analogy: Positional encoding is like adding timestamps to messages in a conversation — without them, you cannot tell if a response came before or after a question.

Mental model: A transformer without positional encoding is a "bag of tokens" model — it knows what words are present but not where. Adding positional encoding is like writing the page number in the margin of every page of a book. Sinusoidal encoding writes a fixed code per page. RoPE writes the code as a rotation of the content itself — so comparing two pages automatically reveals their distance (the rotation difference).

Why it matters: The transition from sinusoidal to RoPE (2021), and then the base-scaling and interpolation family that followed (PI, NTK-aware, YaRN, LongRoPE, 2023), is what let open models grow context windows from GPT-3's 2K to 128K+ without fundamental architecture changes. Frontier closed models now advertise 1M-token windows; their positional schemes are not published, so do not attribute them to any specific method here.

Key insight: RoPE's key mathematical property — the dot product of two rotated position embeddings depends only on the relative position (m - n), not on the absolute positions m and n — makes it fundamentally more suitable for length generalization than sinusoidal APE, which adds the position code to the token embedding, so the attention score mixes position with content.

---

## 3. Core Principles

**Permutation equivariance:** `Attn(P·Q, P·K, P·V) = P·Attn(Q, K, V)` where P is any permutation matrix. This means any permutation of input tokens produces the same permuted output — order is completely ignored.

**Absolute vs relative positional encoding:** Absolute PE assigns each position a unique embedding added to or concatenated with the token embedding. It provides position information but the model must learn to extract relative distances from absolute positions. Relative PE directly encodes the relative distance between two positions — more natural for attention, which is inherently about pairwise relationships.

**Sinusoidal encoding extrapolation failure:** The original sinusoidal APE assigns fixed frequency-based codes to positions 0, 1, ..., N-1. At inference, positions > N-1 were never seen during training. The model's attention weights are not calibrated for these position codes — extrapolation degrades rapidly.

**RoPE motivation:** Instead of adding a positional code to the token embedding, RoPE encodes position as a rotation in the complex plane applied to query and key vectors. The key property: `(R_m · q)^T (R_n · k) = q^T (R_{n-m} · k)` — the dot product of rotated Q and K depends only on the relative position (n - m). This naturally encodes relative position within the attention score computation.

**Context extension tradeoff:** Extending a trained model's context requires the model to process positions it was not trained on. Position Interpolation (scaling positions to fit within training range) preserves relative position information but distorts the effective scale. NTK-aware scaling (changing the base frequency) better preserves high-frequency positional information.

---

## 4. Types / Architectures / Strategies

### 4.1 Positional Encoding Methods

| Method | Type | Extrapolation | Training | Used In |
|--------|------|---------------|----------|---------|
| Sinusoidal APE | Absolute, fixed | Poor (hard cutoff at train length) | None | Original Transformer, BERT |
| Learned APE | Absolute, learned | None (no generalization) | Yes | GPT-2, early GPT models |
| Shaw et al. (2018) | Relative | Good (within window) | Yes | Transformer-XL |
| **RoPE** | Relative (rotation) | Good with scaling | None (no parameters, applied in training and inference) | LLaMA, Mistral, Qwen, GPT-NeoX |
| **ALiBi** | Relative (linear bias) | Good | None | MPT, BLOOM, Falcon-RW (the mainline Falcon 7B/40B/180B use RoPE) |
| **T5 relative bias** | Relative (learned buckets) | Limited | Yes | T5, FLAN-T5 |

### 4.2 Context Extension Methods

| Method | How | Quality | Requires Fine-tuning | Used In |
|--------|-----|---------|----------------------|---------|
| **Position Interpolation (PI)** | Scale position index by L/L' | Moderate degradation | Yes (~1000 steps) | Chen et al. 2023's own LLaMA 7B/65B 4K→32K extension |
| **Base-period increase** | Raise RoPE base θ (10,000 → 10^6) and fine-tune | Good | Yes | Code Llama (16K fine-tune, stable to ~100K), LLaMA 2 Long |
| **NTK-aware scaling** | Scale base θ by (L'/L)^(d/(d-2)) | Better than PI | Optional (often none) | Mistral/LLaMA community |
| **Dynamic NTK** | Recompute the NTK factor from the actual sequence length at inference | Better than static NTK | None | HuggingFace `rope_type: "dynamic"` |
| **Frequency-banded scaling** | Per-wavelength blend of PI and no-op | Good, no FT | None | LLaMA 3.1 (`rope_type: "llama3"`, factor 8, 8K→128K) |
| **YaRN** | Per-band PI blend + attention temperature | Best quality | Yes (~400 steps) | Nous Research's YaRN-Llama-2 64k/128k; Qwen2.5 (opt-in `rope_scaling` yarn, factor 4) |
| **LongRoPE** | Non-uniform rescaling per frequency | State of the art | Yes | Phi-3-mini-128K |

---

## 5. Architecture Diagrams

### Sinusoidal APE: Frequency Spectrum

```
Position 0:   [sin(0/10000^0), cos(0/10000^0), sin(0/10000^(2/512)), ...]
Position 1:   [sin(1/10000^0), cos(1/10000^0), sin(1/10000^(2/512)), ...]
...
Position N:   [sin(N/10000^0), cos(N/10000^0), sin(N/10000^(2/512)), ...]

Frequency spectrum (d=512):
dim 0,1:  θ = 1/10000^0     = 1.0    (high frequency, period 2π ≈ 6)
dim 2,3:  θ = 1/10000^(2/512) ≈ 0.97  (slightly lower)
...
dim 510,511: θ = 1/10000^1  = 0.0001 (low frequency, period 62832)

Higher dimensions encode coarser position structure.
Lower dimensions encode fine-grained position structure.

Dot product PE_m · PE_n depends on |m-n| only, at any distance.
The attention score adds token-position cross-terms -> extrapolation fails
```

**Read it like this.** `PE(pos, 2i) = sin(pos / 10000^(2i/d))` says: "give every position a barcode, where each pair of dimensions is one stripe blinking at its own fixed speed — the first stripe cycles roughly every 6 tokens, the last roughly every 60,000."

The reason there is a *ladder* of speeds rather than one frequency is resolution. A single fast stripe tells you where you are within a 6-token window but wraps constantly, so it cannot separate position 3 from position 9. A single slow stripe never wraps but barely moves between neighbours. Stacking both gives a coarse-to-fine odometer: slow stripes fix the neighbourhood, fast stripes fix the exact slot.

| Symbol | What it is |
|--------|------------|
| `pos` | Absolute index of the token, `0, 1, 2, ...` |
| `i` | Which dimension *pair* this is, `i = 0 .. d/2-1`. Pair `i` occupies dims `2i` and `2i+1` |
| `d` | Model width, `512` in the original Transformer |
| `2i/d` | Fraction of the way up the ladder, `0.0` at the fastest stripe, `~1.0` at the slowest |
| `10000` | The base. It sets the *span* of the ladder — how far apart fastest and slowest are |
| `theta_i = 10000^(-2i/d)` | Angular speed of stripe `i`, in radians per token |
| `2*pi / theta_i` | Wavelength: how many tokens before that stripe repeats itself |

**Walk one example.** The wavelength ladder at `d = 512`, computed exactly:

```
  wavelength = 2*pi / theta_i        theta_i = 10000^(-2i/d),  d = 512

     i     dims       2i/d      theta_i          wavelength (tokens)
     0     0,1        0.0000    1.0                          6.28
     1     2,3        0.0039    0.964662                     6.51
     2     4,5        0.0078    0.930572                     6.75
    64     128,129    0.2500    0.1                         62.83
   128     256,257    0.5000    0.01                       628.32
   255     510,511    0.9961    0.000103663              60611.5
```

The bottom rung is `2*pi = 6.28` tokens and the top rung is about `60,611` tokens. (The
diagram's `62832` is the idealised `theta = 1e-4` rung, i.e. `2*pi*10000`; the real last
pair at `i = 255` sits a hair below it at `theta = 0.000103663`.) That four-order-of-magnitude
span is entirely the base `10000`'s doing.

Now read the same ladder as a `pos x dim` value table — one column per stripe, one row per position:

```
  sin(pos * theta_i)

    pos      i=0        i=1        i=64       i=255
      0     0.0000     0.0000     0.0000     0.0000
      1     0.8415     0.8219     0.0998     0.0001
      2     0.9093     0.9364     0.1987     0.0002
     10    -0.5440    -0.2200     0.8415     0.0010
    100    -0.5064     0.7975    -0.5440     0.0104
```

Read *down* a column, not across a row. Column `i=0` has already wrapped past a full cycle by
`pos = 10` and its value at `pos = 100` is meaningless on its own. Column `i=255` has barely
left zero even at `pos = 100`. Read *across* a row and every position gets a distinct fingerprint
— that is the whole trick.

**Why extrapolation still fails.** Nothing in the formula breaks at `pos = 5000`; the sines keep
producing valid numbers. What breaks is the *model*, which only ever saw the particular slow-stripe
values that occur below the training length. Past that point the low-frequency columns take on
combinations the attention weights were never fit against, and the barcode stops being readable.

### RoPE: Rotation in 2D Pairs

```
For a d-dimensional vector, group into d/2 pairs: (x_1, x_2), (x_3, x_4), ...

Each pair (x_{2i-1}, x_{2i}) is rotated by angle m * θ_i:

[x_{2i-1}']   [cos(m*θ_i)  -sin(m*θ_i)] [x_{2i-1}]
[x_{2i}  '] = [sin(m*θ_i)   cos(m*θ_i)] [x_{2i}  ]

where θ_i = 10000^(-2(i-1)/d)  for i = 1, ..., d/2

Frequency spectrum (matches sinusoidal but now as rotation angle):
i=1: θ_1 = 1.0      (fastest rotation per position)
i=d/4: θ = ~0.01    (medium)
i=d/2: θ = 0.0001   (slowest, period ~ 62K positions)

KEY PROPERTY:
(R_m · q)^T (R_n · k) = q^T R_{n-m} k

The inner product depends only on (n-m), not on m or n separately.
This is the "relative position" property that makes RoPE naturally
encode position differences in attention scores.
```

**What this actually says.** "Do not tell a token where it is — *spin* it. Spin the query by its position, spin the key by its position, and the dot product between them can only report how far apart they were spun."

| Symbol | What it is |
|--------|------------|
| `m`, `n` | Absolute positions of the query token and the key token |
| `i` | Dimension pair index, `i = 1 .. d/2`. Each pair is rotated independently |
| `theta_i = 10000^(-2(i-1)/d)` | Radians of rotation *per position* for pair `i`. Same ladder as sinusoidal |
| `m * theta_i` | Total angle pair `i` is turned by for a token sitting at position `m` |
| `R_m` | The block-diagonal rotation matrix: `d/2` little 2x2 rotations stacked |
| `R_m^T = R_{-m}` | Rotations are orthogonal, so transposing one just reverses it |
| `R_m^T R_n = R_{n-m}` | Spin backwards by `m`, forwards by `n` — only the difference survives |
| `q^T R_{n-m} k` | The attention score. Contains `n-m` and nothing else about position |

**Walk one example.** Same relative offset at wildly different absolute positions. Take
`d_head = 8`, so four rotated pairs, and set every pair of both `q` and `k` to `(1, 0)` so the
unrotated dot product is exactly `4.0`:

```
  theta_i = 10000^(-2i/8)  ->  i = 0,1,2,3  ->  1.0, 0.1, 0.01, 0.001

  positions (m,n)  offset   pair0       pair1      pair2      pair3      score
  ( 5,    8)          3    -0.989992   0.955336   0.999550   0.999996   1.964890
  ( 0,    3)          3    -0.989992   0.955336   0.999550   0.999996   1.964890
  (1000, 1003)        3    -0.989992   0.955336   0.999550   0.999996   1.964890
  ( 2,    9)          7     0.753902   0.764842   0.997551   0.999976   3.516271
```

The first three rows are identical to every printed digit. Positions `5,8` and `1000,1003` are
995 tokens apart in absolute terms and the score does not budge. Change the offset from `3` to `7`
and the score moves. That is the relative-position property, observed rather than proved.

The clip shows `pair1` of this table, the pair that turns by `0.1` for each position.

<!-- clip both-arrows-turn-and-the-gap-stays -->

Each pair contributes exactly `cos((n-m) * theta_i)` — check row one: `cos(3 * 1.0) = -0.989992`,
`cos(3 * 0.1) = 0.955336`, `cos(3 * 0.01) = 0.999550`, `cos(3 * 0.001) = 0.999996`. The absolute
positions `m` and `n` genuinely never appear after `R_m^T R_n` collapses to `R_{n-m}`. Notice also
that the *fast* pair is doing all the discriminating: at offset 3 it has swung to `-0.99` while the
slowest pair has barely left `1.0`. Near-neighbour resolution lives in the fast pairs, which is
exactly the thing Position Interpolation crushes.

**What the base buys you.** The base sets the slowest pair's wavelength, and therefore the range
over which the score is still a monotone-ish function of distance rather than an aliased repeat.
At `d_head = 128`:

```
  base       slowest theta_i      slowest wavelength (tokens)
   10,000    0.000115478                     54,410
  500,000    0.00000245514                2,559,200
1,000,000    0.00000124094                5,063,260
```

This is why LLaMA 3 raised the base from `10,000` to `500,000`: the slowest stripe now spans 2.56M
positions, so 128K sits comfortably inside the first half-turn. The base alone was not sufficient,
though — Llama 3 shipped at 8K, and Llama 3.1's 128K came from a six-stage context-extension
pre-training run (~800B tokens) plus a `rope_type: "llama3"` frequency-banded scaling with factor 8
on top of the 500,000 base.

### Context Extension: Position Interpolation vs NTK

```
Training context: L = 4096 positions, trained with RoPE θ_i = 10000^(-2i/d)

Position Interpolation (scale factor s = 8 for 32K extension):
  New position m' = m / 8  (squeeze positions 0..32767 into 0..4095)
  Effective: all positions seen (0..4095), but relative spacing is 8x smaller
  Problem: high-frequency components (large θ_i) are compressed beyond resolution

NTK-aware scaling (base scaling):
  New θ_i = (10000 * s^(d/(d-2)))^(-2i/d)  where s = L'/L
  For s=8, d=128: multiply base by 8^(128/126) ≈ 8.268
  New base: 10000 * 8.268 = 82,685
  Effect: low-frequency components extended (long-range positions preserved)
         high-frequency components less distorted than PI
```

**Stated plainly.** Position Interpolation says "shrink the ruler so the long document still fits inside the trained range." NTK-aware scaling says "keep the ruler, but slow down only the stripes that were going to run out of room."

| Symbol | What it is |
|--------|------------|
| `L` | Context the model was actually trained at, `4096` here |
| `L'` | Context you want, `32768` here |
| `s = L'/L` | Extension ratio, `8` |
| `m' = m / s` | PI's rescaled position. Position 32767 is presented to the model as ~4095 |
| `d/(d-2)` | NTK's exponent correction, `128/126 = 1.015873` at `d_head = 128` |
| `base * s^(d/(d-2))` | NTK's new base. Slows every `theta_i`, slow ones far more than fast ones |
| `r_i = L / wavelength_i` | YaRN's band selector: full turns pair `i` made across the *original* context |
| `beta_fast`, `beta_slow` | YaRN's band edges, `32` and `1` in the case study config below |

**Walk one example.** Extending 4096 to 32768 — an 8x jump — under each scheme:

```
  L = 4096   L' = 32768   ->   s = 8

  Position Interpolation:  m' = m * (L-1)/(L'-1) = m * 4095/32767 = m * 0.12497330
      m =      0  ->  m' =    0.0000
      m =      8  ->  m' =    0.9998
      m =  16384  ->  m' = 2047.5625
      m =  32767  ->  m' = 4095.0000

  Every position now lands inside the trained range [0, 4095]. The bill: adjacent
  tokens are 0.125 position-units apart instead of 1, so the fastest pair turns
  0.125 rad per token instead of 1.0 rad. Its wavelength stretches 6.28 -> 50.27
  tokens -- an 8.00x blur on exactly the pair that distinguishes neighbours.

  NTK-aware base scaling, d_head = 128:
      exponent  = d/(d-2) = 128/126 = 1.015873
      8 ^ 1.015873                  = 8.268462
      new base  = 10000 * 8.268462  = 82684.6
```

The exponent is worth computing rather than eyeballing: `8^1.015873 = 8.268462`, so the base lands
at `82,684.6`, not at a flat `8 * 10000 = 80,000`. Now compare what each dimension pair actually
suffers:

```
  effective wavelength in tokens, before and after (d_head = 128)

    i     theta orig      wl orig      theta NTK        wl NTK      NTK stretch   PI stretch
    0     1.0                 6.28     1.0                 6.28        1.00x        8.00x
   16     0.1                62.83     0.0589717         106.55        1.70x        8.00x
   32     0.01              628.32     0.00347766       1806.73        2.88x        8.00x
   63     0.000115478     54410.1      0.0000144348   435281           8.00x        8.00x
```

That table is the entire argument. PI applies a flat `8.00x` to every pair including pair 0. NTK
leaves pair 0 untouched at `1.00x` and spends the whole `8.00x` on pair 63, which had the room to
spare. Local token-order information survives; long-range range is bought anyway.

**Where YaRN goes further.** NTK still applies *some* distortion to every pair. YaRN ("NTK-by-parts")
sorts the pairs into three bands by `r_i` — how many complete turns that pair made across the
original 4096 — and ramps each pair between "untouched" and "fully position-interpolated":

```
  r_i = L / wavelength_i        beta_fast = 32,  beta_slow = 1

     i     wavelength       r_i       band
     0           6.28     651.9       r > 32       -> leave completely alone
    16          62.83      65.19      r > 32       -> leave completely alone
    24         198.69      20.61      1 <= r <= 32 -> ramp between no-op and PI
    32         628.32       6.519     1 <= r <= 32 -> ramp between no-op and PI
    48        6283.19       0.6519    r < 1        -> full interpolation
    63       54410.1        0.07528   r < 1        -> full interpolation

  At d_head = 128 this splits the 64 pairs into 21 untouched, 25 blended,
  18 fully interpolated.
```

A pair that turned 651.9 times inside the training window has seen every angle the model will ever
ask of it — nothing to fix. A pair that turned 0.075 times never completed a cycle, so the model
has no idea what its second half-turn looks like — interpolate it fully. The 25 pairs in between
get a proportional blend.

**The temperature term.** Redistributing attention over 8x more tokens flattens the softmax, so
YaRN rescales the logits. The paper's fitted form for LLaMA is `sqrt(1/t) = 0.1 * ln(s) + 1`,
which at `s = 8` gives `0.1 * 2.079442 + 1 = 1.207944` — the `1/sqrt(d_k)` scale is multiplied by
that factor. It is a small, deliberate sharpening; omit it and, as Pitfall 5 notes, the extended
model's attention is systematically too flat.

### ALiBi Bias — Attention Score Penalty Grid

```
ALiBi attention bias matrix (head slope m = 0.25, seq_len = 6):
Added to raw attention scores QK^T/√d_k before softmax.

         T1       T2       T3       T4       T5       T6
T1:       0        -∞       -∞       -∞       -∞       -∞
T2:    -0.25       0        -∞       -∞       -∞       -∞
T3:    -0.50    -0.25       0        -∞       -∞       -∞
T4:    -0.75    -0.50    -0.25       0        -∞       -∞
T5:    -1.00    -0.75    -0.50    -0.25       0        -∞
T6:    -1.25    -1.00    -0.75    -0.50    -0.25       0

Penalty = m × (j − i).   Larger distance → larger negative score → less attention.

Compare to causal masking: causal mask is binary (attend or -∞).
ALiBi is graded: distant tokens are suppressed, not zeroed — the model
can still attend to them when truly necessary, but pays a mounting cost.
Each attention head uses a different slope m_h = 2^(−8h/H), so some heads
"zoom out" (small m, attend far) and others "zoom in" (large m, attend near).
```

**Put simply.** `score_{i,j} = (q_i . k_j)/sqrt(d_k) + m_h * (j - i)` says: "compute the normal attention score, then charge a toll proportional to how far back you are reaching — and give every head its own toll rate."

| Symbol | What it is |
|--------|------------|
| `i`, `j` | Query position and key position. Under causal masking `j <= i` always |
| `(j - i)` | Signed distance, zero or negative. Reaching further back makes it more negative |
| `m_h` | Head `h`'s slope, a positive number. The toll charged per token of distance |
| `H` | Number of attention heads |
| `2^(-8/H)` | Ratio between consecutive heads' slopes. Fixes the ladder's shape |
| `m_h = 2^(-8h/H)` | The slope schedule itself, `h = 1 .. H`. Always ends at `2^-8` |
| `m_h * (j - i)` | The bias. Added to the raw score *before* softmax, never after |

**Walk one example.** The slope ladder is a geometric sequence pinned at both ends — computed for
the two most common head counts:

```
  m_h = 2^(-8h/H)

  H = 8    (ratio 2^(-8/8) = 0.500000)
    h  :  1        2       3        4        5         6          7           8
    m_h:  0.5      0.25    0.125    0.0625   0.03125   0.015625   0.0078125   0.00390625

  H = 16   (ratio 2^(-8/16) = 0.707107)
    h  :  1         2       3         4      5          6      7           8
    m_h:  0.707107  0.5     0.353553  0.25   0.176777   0.125  0.0883883   0.0625
    h  :  9         10      11        12       13        14        15         16
    m_h:  0.0441942 0.03125 0.0220971 0.015625 0.0110485 0.0078125 0.00552427 0.00390625
```

Both ladders start near `1` and terminate at exactly `2^-8 = 0.00390625`. Doubling the head count
does not extend the range — it *subdivides* it, interleaving eight new rates between the old ones.
The `8` in the exponent is what fixes the endpoint; `H` only sets the resolution.

Now the toll itself, for three heads out of the `H = 8` ladder:

```
  bias = -m_h * (i - j)

    distance    head 1 (m=0.5)   head 4 (m=0.0625)   head 8 (m=0.00390625)
           1        -0.5000            -0.0625              -0.003906
           2        -1.0000            -0.1250              -0.007812
           8        -4.0000            -0.5000              -0.031250
          64       -32.0000            -4.0000              -0.250000
         512      -256.0000           -32.0000              -2.000000
        4096     -2048.0000          -256.0000             -16.000000
```

Head 1 is effectively a 4-to-8-token window: by distance 64 its `-32` bias is far below anything a
normalised QK score can overcome. Head 8 is still only at `-16` after 4096 tokens, which a strong
content match can absolutely outbid. Same mechanism, same formula, wildly different receptive
fields — this is the division of labour the slope schedule buys.

**Read it as probabilities.** Take row `T6` of the `m = 0.25` grid above and suppose every raw QK
score is identical, so the bias alone decides the distribution:

```
    distance:      5        4        3        2        1        0
    bias    :  -1.25    -1.00    -0.75    -0.50    -0.25     0.00
    softmax :   0.0816   0.1047   0.1345   0.1727   0.2217   0.2847

  Same row for the gentlest head, m = 2^-8 = 0.00390625:
    softmax :   0.1650   0.1657   0.1663   0.1670   0.1676   0.1683
```

At `m = 0.25` the nearest token gets `3.49x` the weight of the token five back. At `m = 0.00390625`
that ratio collapses to `1.02x` — very nearly uniform. Nothing is ever zeroed, which is the point:
unlike a causal mask, ALiBi's penalty is a price, not a wall, and a sufficiently strong content
match can still pay it. It is also why the formula extrapolates for free — a distance of 100,000
produces a perfectly well-defined bias, whereas a sinusoidal code at position 100,000 is an input
the model has simply never seen.

### "Lost in the Middle" — U-Curve

```mermaid
xychart-beta
    title "GPT-3.5-Turbo accuracy vs gold-doc position (Liu et al. 2023, 20-document setting)"
    x-axis ["doc 1", "doc 5", "doc 10", "doc 15", "doc 20"]
    y-axis "accuracy (%)" 40 --> 100
    line [75.8, 57.2, 53.8, 55.4, 63.2]
```

Why the U-curve: causal attention plus positional bias favours recent tokens (end) and heavily
attended early tokens. These are the paper's own GPT-3.5-Turbo numbers — accuracy falls from
75.8% with the answer in the first document to 53.8% in the middle, recovering to 63.2% at the
end. The dip is model-dependent: Claude-1.3 in the same table is nearly flat (59.9 / 55.9 / 56.8
/ 57.2 / 60.1). Practical fix: place key facts at the very beginning or very end of context, and
train with data that explicitly requires middle retrieval to flatten the curve — see
[Context Engineering](../context_engineering/context_engineering.md) for placement strategies that exploit
this curve.

---

## 6. How It Works — Detailed Mechanics

### RoPE Full Derivation

```python
import torch
import math
from typing import Tuple


def build_rope_freqs(
    d_head: int,
    max_seq_len: int,
    base: float = 10000.0,
    device: torch.device = torch.device("cpu"),
) -> Tuple[torch.Tensor, torch.Tensor]:
    """
    Build RoPE cosine and sine frequency tables.

    RoPE frequency for dimension pair i (i=0..d_head/2-1):
    θ_i = 1 / (base^(2i/d_head))    [Eq. 1 from Su et al. 2022]

    Rotation for position m, dimension pair i:
    angle_{m,i} = m * θ_i

    Applied to a vector at position m:
    RoPE(x, m)_{2i}   = x_{2i}   * cos(m*θ_i) - x_{2i+1} * sin(m*θ_i)
    RoPE(x, m)_{2i+1} = x_{2i+1} * cos(m*θ_i) + x_{2i}   * sin(m*θ_i)

    Returns cos_table: (max_seq_len, d_head/2)
            sin_table: (max_seq_len, d_head/2)
    """
    # θ_i = base^(-2i/d_head) for i = 0..d_head/2-1
    i = torch.arange(0, d_head, 2, device=device).float()   # [0, 2, 4, ..., d_head-2]
    freqs = 1.0 / (base ** (i / d_head))                     # (d_head/2,)

    # Position indices: 0, 1, ..., max_seq_len-1
    t = torch.arange(max_seq_len, device=device).float()     # (max_seq_len,)

    # Outer product: each position × each frequency
    freqs = torch.outer(t, freqs)                            # (max_seq_len, d_head/2)

    cos_table = freqs.cos()                                   # (max_seq_len, d_head/2)
    sin_table = freqs.sin()                                   # (max_seq_len, d_head/2)

    return cos_table, sin_table


def rotate_half(x: torch.Tensor) -> torch.Tensor:
    """
    Rearrange x for the rotate_half trick.
    Split x into first and second halves along last dim,
    return [-x2, x1] for efficient RoPE application.

    Instead of explicitly constructing rotation matrices,
    this computes rotation using element-wise ops:
    rotated = x * cos + rotate_half(x) * sin
    """
    x1 = x[..., : x.shape[-1] // 2]   # first half of d_head
    x2 = x[..., x.shape[-1] // 2 :]   # second half of d_head
    return torch.cat([-x2, x1], dim=-1)


def apply_rope(
    x: torch.Tensor,        # (batch, num_heads, seq_len, d_head)
    cos_table: torch.Tensor,  # (seq_len, d_head/2)
    sin_table: torch.Tensor,  # (seq_len, d_head/2)
    position_ids: torch.Tensor | None = None,  # (batch, seq_len) — for non-contiguous positions
) -> torch.Tensor:
    """
    Apply Rotary Positional Encoding to query or key tensor.

    The rotate_half trick avoids explicit 2D rotation matrices:
    It pairs dim i with dim i + d/2, not with its neighbour (weights must use the same order):
      out_i       = x_i       * cos(m*θ_i) - x_{i+d/2} * sin(m*θ_i)
      out_{i+d/2} = x_{i+d/2} * cos(m*θ_i) + x_i       * sin(m*θ_i)

    Equivalently using rotate_half:
      out = x * cos + rotate_half(x) * sin
    where cos/sin are tiled to full d_head dimension.
    """
    seq_len = x.shape[-2]

    if position_ids is not None:
        # Gather frequencies for non-contiguous positions (e.g., after padding removal)
        cos = cos_table[position_ids]    # (batch, seq_len, d_head/2)
        sin = sin_table[position_ids]
    else:
        cos = cos_table[:seq_len]        # (seq_len, d_head/2)
        sin = sin_table[:seq_len]

    # Tile cos/sin from d_head/2 to d_head (each frequency applies to 2 dims)
    cos = torch.cat([cos, cos], dim=-1)  # (*, seq_len, d_head)
    sin = torch.cat([sin, sin], dim=-1)  # (*, seq_len, d_head)

    # Broadcast to (batch, num_heads, seq_len, d_head)
    if cos.dim() == 2:
        cos = cos.unsqueeze(0).unsqueeze(0)
        sin = sin.unsqueeze(0).unsqueeze(0)
    elif cos.dim() == 3:
        cos = cos.unsqueeze(1)
        sin = sin.unsqueeze(1)

    return x * cos + rotate_half(x) * sin


def verify_relative_position_property(d_head: int = 8) -> None:
    """
    Verify that RoPE dot product depends only on relative position (m-n),
    not on absolute positions m, n.

    Mathematical proof:
    (R_m q)^T (R_n k) = q^T R_m^T R_n k = q^T R_{n-m} k
    where R^T_m = R_{-m} for rotation matrices (orthogonal).
    """
    cos_table, sin_table = build_rope_freqs(d_head, max_seq_len=100)

    q = torch.randn(1, 1, 1, d_head)
    k = torch.randn(1, 1, 1, d_head)

    # Test: (RoPE(q, m=5))^T RoPE(k, n=8) == (RoPE(q, m=0))^T RoPE(k, n=3)
    # Because in both cases relative position = n - m = 3

    q_at_5 = apply_rope(q, cos_table, sin_table, position_ids=torch.tensor([[5]]))
    k_at_8 = apply_rope(k, cos_table, sin_table, position_ids=torch.tensor([[8]]))
    score_1 = (q_at_5 * k_at_8).sum()

    q_at_0 = apply_rope(q, cos_table, sin_table, position_ids=torch.tensor([[0]]))
    k_at_3 = apply_rope(k, cos_table, sin_table, position_ids=torch.tensor([[3]]))
    score_2 = (q_at_0 * k_at_3).sum()

    print(f"Score (pos 5,8): {score_1.item():.6f}")
    print(f"Score (pos 0,3): {score_2.item():.6f}")
    print(f"Are equal (relative pos = 3): {torch.allclose(score_1, score_2, atol=1e-5)}")
    # Output: True — RoPE encodes relative position, not absolute
```

### NTK-Aware Scaling

```python
def ntk_scaled_rope_freqs(
    d_head: int,
    max_seq_len: int,
    original_base: float = 10000.0,
    original_max_len: int = 4096,
    device: torch.device = torch.device("cpu"),
) -> Tuple[torch.Tensor, torch.Tensor]:
    """
    NTK-aware scaling (bloc97, 2023): extend context by scaling the base.

    Theory: RoPE can be viewed as a Neural Tangent Kernel (NTK) positional encoding.
    When we want to extend context from L to L', Position Interpolation slows
    every component, also the fastest (large θ_i, small i), until they cannot
    distinguish adjacent positions.

    Instead of compressing all positions,
    NTK-aware scaling modifies the base, which slows the slow components most:

    New base = original_base × (L' / L)^(d / (d-2))

    The exponent d/(d-2) ≈ 1 for large d, so approximately:
    New base ≈ original_base × (L' / L)

    But the exact exponent matters for d=128 (common):
    128/(128-2) = 128/126 ≈ 1.016 → scale factor ≈ (L'/L)^1.016

    Effect:
    - Low-frequency dimensions (large i, small θ_i): period extends by up to L'/L
    - High-frequency dimensions (small i, large θ_i): less distorted than PI
    """
    scale_factor = max_seq_len / original_max_len
    exponent = d_head / (d_head - 2)
    new_base = original_base * (scale_factor ** exponent)

    print(f"Original base: {original_base}")
    print(f"Scale factor (L'/L): {scale_factor}")
    print(f"NTK new base: {new_base:.1f}")

    return build_rope_freqs(d_head, max_seq_len, base=new_base, device=device)


def yarn_rope_freqs(
    d_head: int,
    max_seq_len: int,
    original_max_len: int = 4096,
    base: float = 10000.0,
    beta_fast: float = 32.0,   # r_i above this: leave the dimension pair untouched
    beta_slow: float = 1.0,    # r_i below this: interpolate the pair fully
    device: torch.device = torch.device("cpu"),
) -> Tuple[torch.Tensor, torch.Tensor, float]:
    """
    YaRN: Yet another RoPE extensioN (Peng et al., 2023).

    Two components live here, one is applied in the attention kernel:
    1. "NTK-by-parts" ramp: blend between no-op and Position Interpolation
       per dimension pair, selected by r_i = original_max_len / wavelength_i
       (how many complete turns that pair made inside the trained context).
    2. Short-range integrity falls out of (1): fast pairs have large r_i and
       are left alone, so local token order survives.
    3. Temperature: attention logits are scaled by sqrt(1/t) = 0.1*ln(s)+1
       (the paper's fitted form for LLaMA). Returned here, applied at
       attention time — see Pitfall 5.

    NOTE the comparison is on r_i, NOT on the wavelength itself. Comparing a
    wavelength (min 2*pi ~ 6.28 tokens) against beta_slow=1 would make the
    "leave alone" branch unreachable — a common reimplementation bug.
    """
    s = max_seq_len / original_max_len  # extension ratio

    # Build original frequencies
    i = torch.arange(0, d_head, 2, device=device).float()
    original_freqs = 1.0 / (base ** (i / d_head))  # (d_head/2,)

    # Position-interpolation frequencies: equivalent to dividing positions by s
    pi_freqs = original_freqs / s

    # r_i = turns completed inside the ORIGINAL context window
    wavelength = 2 * math.pi / original_freqs
    r = original_max_len / wavelength

    # Ramp gamma in [0,1]: 1 = keep original (fast pair), 0 = full PI (slow pair)
    gamma = ((r - beta_slow) / (beta_fast - beta_slow)).clamp(0.0, 1.0)

    blended_freqs = (1.0 - gamma) * pi_freqs + gamma * original_freqs

    t = torch.arange(max_seq_len, device=device).float()
    freqs = torch.outer(t, blended_freqs)

    # Attention temperature (multiply the 1/sqrt(d_k) scale by this)
    attn_factor = 0.1 * math.log(s) + 1.0

    return freqs.cos(), freqs.sin(), attn_factor


def position_interpolation(
    x: torch.Tensor,        # (batch, num_heads, seq_len, d_head)
    cos_table: torch.Tensor,  # (original_max_len, d_head/2) — trained frequencies
    sin_table: torch.Tensor,
    original_max_len: int = 4096,
    current_seq_len: int | None = None,
) -> torch.Tensor:
    """
    Position Interpolation (Chen et al., 2023): scale positions to fit training range.

    Instead of using positions 0..L'-1 directly (which the model hasn't seen),
    map them to 0..L-1 by scaling: m' = m × (L-1)/(L'-1)

    This ensures all positions are within the trained range.
    Requires ~1000 steps of fine-tuning to adapt to the compressed scale.

    Used in: Chen et al.'s own LLaMA 7B/65B extension (4096 → 32K).
    NOT used by Code Llama or LLaMA 2 Long — both raised the RoPE base
    period instead (10,000 → 1,000,000 and → 500,000 respectively).
    """
    if current_seq_len is None:
        current_seq_len = x.shape[-2]

    # Scale factor to interpolate positions
    scale = (original_max_len - 1) / (current_seq_len - 1) if current_seq_len > 1 else 1.0

    # Create scaled position indices
    positions = torch.arange(current_seq_len, device=x.device).float() * scale
    # positions now ranges 0..original_max_len-1 even for long sequences

    # Interpolate cos/sin values for fractional positions
    pos_floor = positions.long().clamp(0, original_max_len - 2)
    pos_frac = (positions - pos_floor.float()).unsqueeze(-1)

    cos = cos_table[pos_floor] * (1 - pos_frac) + cos_table[pos_floor + 1] * pos_frac
    sin = sin_table[pos_floor] * (1 - pos_frac) + sin_table[pos_floor + 1] * pos_frac

    cos = torch.cat([cos, cos], dim=-1).unsqueeze(0).unsqueeze(0)
    sin = torch.cat([sin, sin], dim=-1).unsqueeze(0).unsqueeze(0)

    return x * cos + rotate_half(x) * sin
```

### ALiBi Implementation

```python
import torch
import math


def build_alibi_bias(
    num_heads: int,
    max_seq_len: int,
    dtype: torch.dtype = torch.float32,
    device: torch.device = torch.device("cpu"),
) -> torch.Tensor:
    """
    ALiBi: Attention with Linear Biases (Press et al., 2022).

    Instead of positional encodings added to embeddings, ALiBi adds a
    position-dependent bias directly to attention scores:

    score_{i,j} = (q_i · k_j) / sqrt(d_k) + m_h × (j - i)

    where m_h is a head-specific slope: m_h = 2^(-8h/num_heads)
    For h=1..num_heads: slopes are geometric: 2^(-8/H), 2^(-16/H), ..., 2^(-8)

    Properties:
    - No positional encoding in embeddings (cleaner architecture)
    - Linear bias penalizes attending to distant tokens
    - Naturally extrapolates: longer distances simply get larger penalties
    - Slopes vary per head: some heads "zoom out" (small m, attend far), others "zoom in"

    Weakness: the linear bias penalizes ALL long-range attention, including important
    long-range dependencies (e.g., coreference over 1000 tokens). This makes ALiBi
    suboptimal for tasks requiring precise long-range dependencies.
    """
    # Head slopes: geometric sequence from 2^(-8/H) to 2^(-8)
    m_values = torch.tensor(
        [2 ** (-8 * (h + 1) / num_heads) for h in range(num_heads)],
        dtype=dtype, device=device,
    )  # (num_heads,)

    # Relative position matrix: (max_seq_len, max_seq_len)
    # position_i attends to position_j: relative pos = j - i (negative for future tokens)
    # For causal attention, j <= i always, so relative pos is always <= 0
    positions = torch.arange(max_seq_len, device=device)
    relative_positions = positions.unsqueeze(1) - positions.unsqueeze(0)  # (seq, seq)

    # ALiBi bias: m × (j - i), applied for causal (j <= i only)
    # Positive values (future) are masked out in causal attention anyway
    alibi = m_values.unsqueeze(1).unsqueeze(1) * relative_positions.unsqueeze(0)
    # alibi: (num_heads, max_seq_len, max_seq_len)

    # For causal: set future positions to -inf (will be masked)
    causal_mask = torch.tril(torch.ones(max_seq_len, max_seq_len, device=device)).bool()
    alibi = alibi.masked_fill(~causal_mask.unsqueeze(0), float('-inf'))

    return alibi  # Add to attention scores before softmax
```

### LongRoPE: Searched, Non-Uniform Rescaling

PI, NTK and YaRN all pick their per-dimension treatment from a *formula* — a uniform scale, a
power law in the base, a ramp between two band edges. LongRoPE (Ding et al., Microsoft, 2024)
drops the formula and **searches** for the rescale factors instead, exploiting two non-uniformities
that the closed forms only approximate:

1. **Across RoPE dimensions.** Each dimension pair `i` gets its own learned scale `lambda_i`, so
   `theta_i -> theta_i / lambda_i` per pair. YaRN's `beta_fast`/`beta_slow` ramp is the two-parameter
   approximation of this; LongRoPE lets the search assign `d/2` independent values.
2. **Across token positions.** The first `n_hat` tokens keep their *original*, unscaled positions —
   interpolating them would blur exactly the local structure the attention sinks and the opening
   instructions live in. `n_hat` is searched too.

The search is evolutionary: sample populations of `(lambda_0..lambda_{d/2-1}, n_hat)` vectors, mutate
and recombine, and score each candidate by perplexity on a long-context corpus with **no fine-tuning
at all**. That is why the same machinery serves two regimes — as a training-free method it buys an
8x window immediately, and as an initialization it makes the fine-tuned extension far cheaper.

The extension itself is **progressive**, not one jump. Fine-tune to 256K first, run a *second*
round of positional interpolation on that already-extended model, and only then reach the final
window — up to 2,048K tokens on LLaMA-2 and Mistral, using at most 1K fine-tuning steps and never
training on sequences longer than 256K. The last step is the one people forget: **readjust on 8K to
recover short-context quality**, because a schedule tuned for 2M positions is wrong for a 2K prompt.

That readjustment is why a LongRoPE config carries *two* factor vectors rather than one. Phi-3-mini-128K
ships `short_factor` and `long_factor` alongside `original_max_position_embeddings`, and the model
switches between them at runtime on whether the current sequence exceeds the original trained
window. Serving gotcha: the switch is per-sequence, so a cached prefix built under `short_factor`
is not reusable once the sequence crosses the threshold and the model flips to `long_factor` — the
cached keys were rotated with the wrong frequencies.

---

## 7. Real-World Examples

**LLaMA 3 / 3.1 (Meta, 2024):** Uses RoPE with base=500,000 (vs original 10,000). Higher base = slower rotation per position = longer effective "wavelength" for each dimension pair = better representation of long-range position differences. Llama 3 shipped at 8K context; Llama 3.1's 128K came from a six-stage long-context pre-training run (~800B tokens, increasing the window in increments from 8K to 128K) combined with a `rope_type: "llama3"` scaling entry (`factor: 8.0`, `low_freq_factor: 1.0`, `high_freq_factor: 4.0`) — a frequency-banded scheme, not the base alone.

**Mistral 7B context extension (community):** NTK-aware scaling is commonly applied to push Mistral-7B (config `max_position_embeddings` 32,768, sliding window 4,096) further without fine-tuning. Setting `rope_scaling={"rope_type": "dynamic", "factor": 4.0}` in the HuggingFace config applies dynamic NTK. Expect some quality loss versus a model natively trained at the target length; measure it on your own eval rather than relying on a published delta.

**Code Llama (Meta, 2023):** Extended context by *raising the RoPE base period*, not by Position Interpolation. The paper states "we increase the base period θ from 10,000 to 1,000,000 for fine-tuning", fine-tunes at 16,384 tokens, and reports stable behaviour extrapolating to sequences of up to 100,000 tokens (with degradation past the 16K fine-tuning length). They explicitly chose this over Chen et al.'s linear frequency downscaling.

**Qwen2.5 (Alibaba, 2024):** RoPE base=1,000,000, native `max_position_embeddings` of 32,768. 128K context is opt-in: add `rope_scaling={"rope_type": "yarn", "factor": 4.0, "original_max_position_embeddings": 32768}` to reach 131,072. YaRN's per-band treatment preserves short-range token relationships (critical for grammar/syntax) while enabling long-range context.

**RingAttention for very long context:** RingAttention (Liu et al., 2023) shards the sequence across devices and passes K/V blocks around a ring, accumulating with online softmax — this is the published mechanism for scaling attention past a single device's memory. Vendors of 1M-token closed models have not disclosed whether they use it, so treat any specific attribution ("model X uses ring attention") as unverified.

---

## 8. Tradeoffs

| Method | Extrapolation | Local accuracy | Long-range accuracy | No fine-tuning | Memory overhead |
|--------|---------------|----------------|---------------------|-----------------|-----------------|
| Sinusoidal APE | None | Good | Good (within train len) | Yes | O(seq × d) |
| Learned APE | None | Good | Good (within train len) | No | O(max_pos × d) |
| RoPE | Good with scaling | Excellent | Good | Yes | None (applied inline) |
| ALiBi | Excellent | Good | Penalized (intentional) | Yes | O(H × seq²) |
| PI | Moderate | Degraded | Poor (compressed) | No (needs FT) | None |
| NTK | Good | Good | Good | Often Yes | None |
| YaRN | Excellent | Excellent | Excellent | Sometimes | None |

| ALiBi vs RoPE for Long Context | |
|--------------------------------|--|
| ALiBi extrapolates naturally | Attention heads automatically assign smaller weight to distant tokens |
| RoPE requires explicit extension | NTK/YaRN needed; pure extrapolation degrades rapidly |
| ALiBi penalizes long-range | Reasoning tasks requiring 1000+ token dependencies hurt by linear penalty |
| RoPE at 128K+ | Requires YaRN or high base frequency; achieves better quality on complex tasks |
| Production verdict | RoPE + YaRN for high-quality models; ALiBi for latency-critical (no FT needed) |

---

## 9. When to Use / When NOT to Use

### Use RoPE when:

- Training a new model — RoPE is the de facto standard in 2024-2025
- Context extension is anticipated — easier to extend later via NTK/YaRN
- Tasks require precise relative position understanding (QA, reasoning, code)
- The model will be served with varying context lengths (RoPE handles any length when properly extended)

### Use ALiBi when:

- You want zero training cost for length extrapolation (ALiBi generalizes naturally without fine-tuning)
- Task predominantly uses local context (ALiBi's linear penalty is less harmful)
- Memory for storing ALiBi bias matrices is acceptable (O(H × seq²) added)
- The model does NOT need to handle precise very-long-range dependencies

### Use Position Interpolation when:

- You have a trained RoPE model and need to extend it cheaply (1000 fine-tuning steps)
- Quality degradation of 1-2 PPL points is acceptable
- You have sufficient compute for short fine-tuning

### Use YaRN when:

- Maximum quality at extended context is required
- ~400 steps of fine-tuning on long-context data is feasible
- The model will be deployed at context lengths significantly beyond training (>4x)

### Do NOT use sinusoidal APE for new models:

- It is strictly dominated by RoPE on every dimension that matters
- Cannot be extended without full retraining
- The only reason to use it is reproducibility of pre-2021 baselines

---

## 10. Common Pitfalls

### Pitfall 1: Extrapolating RoPE without scaling

```python
# BROKEN: Using a model trained at 4096 tokens with positions > 4096
# Positions beyond training range have never been seen; attention patterns break

model = LlamaForCausalLM.from_pretrained("meta-llama/Llama-2-7b-hf")
# Default config: max_position_embeddings=4096

# Generating at 8192 tokens without context extension:
output = model.generate(input_ids_8k_context, max_new_tokens=200)
# RESULT: near-random output after ~4096 tokens; model starts repeating/hallucinating

# FIXED: Set rope_scaling in the model config
from transformers import LlamaConfig
config = LlamaConfig.from_pretrained("meta-llama/Llama-2-7b-hf")
config.rope_scaling = {"rope_type": "dynamic", "factor": 2.0}  # 2x extension: 4096 → 8192
model = LlamaForCausalLM.from_pretrained("meta-llama/Llama-2-7b-hf", config=config)
```

### Pitfall 2: Applying Position Interpolation without fine-tuning

```python
# BROKEN: PI without fine-tuning gives poor quality
# The model expects position codes in range [0, L/factor]; without fine-tuning,
# the dense attention patterns trained at [0, L] don't apply at scale [0, L/factor]

# ILLUSTRATIVE ordering (not measurements from any published benchmark) —
# the ranking is what matters, and it is what practitioners consistently
# report; run this comparison on your own corpus before choosing:
#   PI only (no FT)      < NTK (no FT) < PI + 1K FT steps < YaRN + 400 FT steps
# PI without fine-tuning is routinely worse than simply chunking at 4K.

# GUIDELINE: If you cannot fine-tune, use NTK scaling (no FT required)
# If you can fine-tune briefly, YaRN + 400 steps is superior
```

### Pitfall 3: Position encoding and batch padding interaction

```python
# BROKEN: Padding tokens at the END get valid position IDs
# Model may attend to padding positions if attention mask is wrong

input_ids = tokenizer(["short sentence", "a much longer sentence here"],
                      padding=True, return_tensors="pt")
# input_ids: [[tok1, tok2, PAD, PAD], [tok1, tok2, tok3, tok4]]
# position_ids default: [[0, 1, 2, 3], [0, 1, 2, 3]]  <- WRONG for padded sequence
# Position 2 and 3 in the first sequence are padding, but get valid positions 2,3

# FIXED: Ensure position_ids=None and attention_mask is passed;
# the model should use attention_mask to zero out padding positions
# For RoPE specifically, HuggingFace models correctly generate position_ids
# from attention_mask when position_ids is None:
outputs = model(**input_ids)  # attention_mask automatically prevents padding positions
                               # from contributing to attention; position IDs are
                               # generated correctly based on non-padding positions
```

### Pitfall 4: ALiBi bias and Flash Attention incompatibility

```python
# BROKEN: ALiBi requires adding a bias to attention scores
# Flash Attention 2 does NOT support arbitrary attention bias matrices

from flash_attn import flash_attn_func
alibi_bias = build_alibi_bias(num_heads=32, max_seq_len=8192)
# flash_attn_func does not accept attn_bias parameter -> error or ignored

# FIXED option 1: Use PyTorch SDPA (slower, but correct)
output = torch.nn.functional.scaled_dot_product_attention(
    q, k, v, attn_mask=alibi_bias[:, :seq_len, :seq_len].unsqueeze(0)
)

# FIXED option 2: Switch from ALiBi to RoPE (preferred for new models)
# ALiBi is legacy; RoPE + YaRN is superior in quality and FA-2 compatible

# FIXED option 3: Use Flash Attention 3 (H100) which has limited bias support
# or maintain a FA-compatible ALiBi implementation
```

### Pitfall 5: YaRN attention factor not applied

```python
# YaRN includes a temperature adjustment to compensate for distribution shift
# after context extension. The paper's fitted form for LLaMA is:
#   sqrt(1/t) = 0.1 * ln(s) + 1        where s = target_length / original_length
# At s = 8 that is 1.207944.

# BROKEN: YaRN frequencies applied but attention factor omitted
# Result: attention is spread over 8x more positions with no compensating
# sharpening, so the distribution is systematically too flat and quality drops

# FIXED: Fold the YaRN factor into the attention scale
import math
import torch.nn.functional as F

def attention_with_yarn_factor(q, k, v, d_head: int, s: float):
    attn_factor = 0.1 * math.log(s) + 1.0
    scale = attn_factor / (d_head ** 0.5)      # sharpen, do not flatten
    return F.scaled_dot_product_attention(q, k, v, scale=scale, is_causal=True)
```

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| HuggingFace `transformers` | RoPE config via `rope_scaling` | `rope_type` values include "default", "linear", "dynamic", "yarn", "longrope", "llama3" |
| `rotary-embedding-torch` | RoPE reference implementation | pip install rotary-embedding-torch |
| `longrope` | LongRoPE implementation | Non-uniform frequency scaling |
| `yarn` (ggerganov fork) | YaRN implementation for llama.cpp | CLI flag: `--rope-scaling yarn --rope-scale 4` |
| `axolotl` | Fine-tuning framework with YaRN support | Configurable via YAML |
| LM-Eval Harness | Evaluate long-context models | Needle-in-haystack and RULER benchmarks |
| RULER benchmark | Long-context evaluation | 13 tasks in 4 categories, evaluated at 4K and above |

---

## 12. Interview Questions with Answers

**Q: Prove that a transformer without positional encoding is permutation-equivariant.**
**Short:** Because softmax is row-wise, permuting the input rows of Q, K, V permutes attention's output rows identically, so Attention(PQ,PK,PV) = P·Attention(Q,K,V).

Let P be a permutation matrix. Attention(Q,K,V) = softmax(QK^T/sqrt(d_k))V. For permuted input X' = PX: Q' = PX·W_Q = PQ, K' = PK, V' = PV. Attention(Q',K',V') = softmax(PQ·(PK)^T/sqrt(d_k))·PV = softmax(PQK^TP^T/sqrt(d_k))·PV. For any row stochastic matrix A: P·softmax(A)·... The softmax is applied row-wise. softmax(PAP^T) = P·softmax(A)·P^T. Therefore Attention(Q',K',V') = P·softmax(QK^T/sqrt(d_k))·P^T·PV = P·softmax(QK^T/sqrt(d_k))·V = P·Attention(Q,K,V). So the output is identically permuted — permutation equivariant.

**Q: Derive why RoPE satisfies the relative position property.**
**Short:** Because rotation matrices are orthogonal, `R_m^T R_n` collapses to `R_{n-m}`, so the rotated q-k dot product depends only on the relative position n-m.

RoPE applies rotation R_m to each d-dimensional query/key at position m. In 2D, R_m = [[cos(mθ), -sin(mθ)], [sin(mθ), cos(mθ)]]. For d-dimensional vectors, this is block-diagonal with d/2 such 2D rotation blocks (one per frequency θ_i). The inner product: (R_m·q)^T(R_n·k) = q^T·R_m^T·R_n·k. For orthogonal rotation matrices, R^T = R^{-1} = R_{-m}. So R_m^T·R_n = R_{-m}·R_n = R_{n-m}. Therefore (R_m·q)^T(R_n·k) = q^T·R_{n-m}·k — this depends only on (n-m), not on m or n individually. This is the relative position property: the attention score between token m (query) and token n (key) implicitly captures their relative distance n-m.

**Q: Is RoPE applied to queries, keys, and values — and why not to values?**
**Short:** RoPE rotates only queries and keys, since position should shape attention scores, not the value payload that gets mixed after weights are already decided.

Only to queries and keys. Position must influence the attention *scores* — the QK dot product —
not the content that gets mixed once attention weights are decided; rotating V would contaminate
the value payload with positional signal and gain nothing, because V never participates in a dot
product with another rotated vector, so the relative-position property `(R_m q)·(R_n k) = q·R_{n-m}k`
would not apply to it. This split is also why RoPE composes cleanly with KV caching: cached keys
are stored already rotated for their position while values are cached unmodified. If a ported
implementation rotates V, outputs degrade subtly rather than crashing — make this the first check
when debugging a custom RoPE kernel.

**Q: Does RoPE add parameters or memory overhead, and what does it mean that cached keys are "position-baked"?**
**Short:** RoPE adds zero learned parameters, but each cached key is rotated for its absolute position, so a KV cache cannot be cheaply reindexed to new slots.

RoPE adds zero learned parameters and no per-layer bias matrices — unlike learned APE's
O(max_pos × d) embedding table or ALiBi's O(H × seq²) bias — and the cos/sin tables are computed
once and reused for every layer. The subtle cost: keys in the KV cache are stored *after*
rotation, so each cached key has its absolute position baked in, and you cannot cheaply shift a
cached sequence to new position indices. Streaming eviction hits exactly this: StreamingLLM-style
approaches assign positions by cache slot rather than original text position so that evicting old
tokens does not invalidate every remaining key. Corollary for serving: prefix caching only works
for exact shared prefixes, because reuse requires identical positions.

**Q: What is the difference between Position Interpolation and NTK-aware scaling?**
**Short:** Position Interpolation compresses the position index and distorts fine-grained rotations, while NTK-aware scaling rescales the RoPE base frequency instead.

Position Interpolation scales the position index: position m is mapped to m×(L/L') where L is training length and L' is target length. All positions are compressed to fit within [0, L]. Problem: high-frequency RoPE dimensions (large θ_i, small rotation angles) are most affected — they lose the ability to distinguish adjacent positions when the scale compresses their frequency too much. NTK-aware scaling instead modifies the base frequency: new_base = original_base × (L'/L)^(d/(d-2)). This leaves the fastest pair unchanged and slows the slowest pair by L'/L, so the high-frequency components keep their resolution. The key difference: PI compresses the position axis (what goes into the rotation angle computation); NTK scales the frequency axis (how fast things rotate per position unit). NTK preserves the model's ability to distinguish adjacent tokens; PI does not. In practice, NTK requires little or no fine-tuning while PI requires ~1000 fine-tuning steps to adapt.

**Q: What are the three components of YaRN and why is each necessary?**
**Short:** YaRN combines per-dimension NTK-by-parts interpolation, untouched fast dimensions for local accuracy, and a temperature correction for the flattened softmax.

YaRN (Peng et al., 2023) extends RoPE with: (1) "NTK-by-parts" interpolation — each dimension pair is ramped between untouched and fully position-interpolated according to `r_i = L / wavelength_i`, the number of complete turns it made inside the trained context. (2) Short-range integrity — this falls out of (1): high-frequency dimensions have large `r_i` and are left unchanged. These dimensions cycle rapidly and capture fine-grained local position differences; scaling them (as plain PI does) would destroy local position information. The band edges are `beta_fast = 32` and `beta_slow = 1`. (3) Temperature adjustment — spreading attention over `s` times more positions flattens the softmax, so YaRN multiplies the attention scale by `sqrt(1/t) = 0.1 * ln(s) + 1` (their fitted form for LLaMA; 1.208 at s=8). Together these give the best published quality for context extension at a few hundred fine-tuning steps.

**Q: How does LongRoPE differ from YaRN, and why does a LongRoPE config carry two factor vectors?**
**Short:** LongRoPE searches per-dimension rescale factors and leaves early tokens unscaled, then keeps separate short- and long-context factor vectors for serving.

LongRoPE searches for a per-dimension RoPE rescale factor with an evolutionary algorithm instead of deriving it from a formula, and it additionally leaves the first `n_hat` token positions unscaled. Those are the two non-uniformities it exploits: across RoPE dimensions (YaRN's `beta_fast`/`beta_slow` ramp is the two-parameter approximation of what LongRoPE searches over `d/2` independent values) and across token positions (early tokens keep their original positions, since interpolating them blurs the local structure at the start of the prompt). Candidates are scored by perplexity on long-context text with no fine-tuning, which is why the same method serves both a training-free 8x extension and a cheap initialization for a fine-tuned one. The extension is staged: fine-tune to 256K, apply a second round of interpolation on the extended model, reach up to 2,048K on LLaMA-2 and Mistral in at most 1K fine-tuning steps without ever training past 256K, then **readjust on 8K to recover short-context quality** — a schedule tuned for 2M positions is wrong for a 2K prompt. That last step is why the config has two vectors: Phi-3-mini-128K ships `short_factor` and `long_factor`, and HuggingFace picks `long_factor` only when the sequence exceeds `original_max_position_embeddings`. The serving consequence is that a prefix cached under `short_factor` cannot be reused once a request crosses that threshold, because the cached keys were rotated at the other set of frequencies.

**Q: Why does ALiBi extrapolate better than sinusoidal APE?**
**Short:** ALiBi's linear distance penalty stays well-defined at any position, while a sinusoidal code past the trained length is an input the model never saw.

Sinusoidal APE assigns each absolute position a fixed code via sin/cos frequencies. These codes are used as inputs to the attention computation. A model trained on positions 0..4095 has never seen position code 4096+; the attention weights were not calibrated for these codes. Extrapolation fails because the model encounters OOD inputs. ALiBi never modifies the token embeddings — positions are only reflected in the attention score bias: `m × (j - i)`. For positions beyond the training length, the model sees a larger negative bias for distant tokens. This is mathematically valid: the model was trained to understand that larger negative biases mean less relevant positions. Since the bias grows linearly (not discretely), positions 0..∞ all produce valid biases. The model generalizes: "this token is very far away → high penalty → attend to it less." This is semantically consistent extrapolation.

**Q: How does LLaMA 3 achieve 128K context with RoPE?**
**Short:** LLaMA 3 raises the RoPE base to 500,000 and pairs it with staged long-context pretraining and frequency-banded scaling, not the base change alone.

LLaMA 3 uses RoPE base=500,000 (vs LLaMA 2's 10,000), then reaches 128K through staged long-context pre-training rather than training at 128K from the start. The higher base directly scales all frequencies: θ_i = base^(-2i/d) — higher base → smaller θ_i → slower rotation per position → effectively "zooms out" the frequency spectrum. At base=500,000 and d_head=128, the slowest pair (i=d/2-1) has wavelength 2π × 500,000^((d-2)/d) ≈ 2.56M positions — comfortably beyond 128K. On top of that, Llama 3.1 expands the window in six increments from the original 8K to 128K over roughly 800B tokens, and its config carries a `rope_type: "llama3"` scaling entry with factor 8. The staged approach avoids the attention-pattern disruption of jumping straight to full context length. The takeaway: a large base is necessary but not sufficient — Meta still paid for context-extension training and a scaling rule on top.

**Q: What happens to model quality when you extend context 10x without any fine-tuning?**
**Short:** Pure extrapolation collapses well before 10x, NTK scaling with no fine-tuning degrades gracefully, and YaRN with a few hundred steps holds up best.

For pure position extrapolation (no extension method, no fine-tuning), quality collapses not far past the training length — perplexity blows up and generation becomes incoherent well before 10x. The ordering that holds consistently: pure extrapolation is unusable; NTK-aware scaling with no fine-tuning degrades gracefully and stays coherent at moderate extension ratios; YaRN with a few hundred fine-tuning steps comes closest to a natively trained long-context model. Exact perplexity deltas are model- and corpus-specific — the YaRN paper reports its own numbers on LLaMA 2 and PG-19, and yours will differ, so measure rather than quoting a figure. The practical recommendation: NTK scaling for zero-cost extension up to ~4x; YaRN with ~400 steps for larger ratios; train with a high base frequency and staged context extension when you control pre-training.

**Q: Explain the "lost in the middle" phenomenon and how positional encoding relates to it.**
**Short:** Models retrieve information best from the start and end of context because causal attention and positional bias give middle tokens fewer paths of influence.

"Lost in the middle" (Liu et al., 2023) is the empirical finding that LLMs have difficulty retrieving information placed in the middle of long contexts — they perform well on information at the beginning and end. This is partly a positional encoding issue and partly an attention pattern issue. For RoPE, information at early positions has seen many subsequent positions "attend" to it across layers (because attention is causal and cumulative). Information in the middle has been processed by fewer subsequent attention layers' cross-positional interactions by the time the model generates a response. ALiBi's linear bias exacerbates this: its penalty grows with the distance from the query, so for a query at the end the middle is penalised more than the end, and the start most of all. Architecturally, addressing "lost in the middle": (1) bi-directional attention (BERT-style, but for generation) helps but contradicts causal training; (2) positional re-weighting (emphasize middle positions in attention); (3) training with more examples that specifically require middle-position retrieval (improves attention patterns).

**Q: How would you extend a model from 4K to 32K context with minimal quality loss?**
**Short:** Try zero-cost NTK or dynamic scaling first, then fine-tune with YaRN for several hundred steps if evaluation still falls short of the target quality.

Decision tree: (1) Check if the model uses RoPE (LLaMA, Mistral, Qwen) or ALiBi (MPT, BLOOM, Falcon-RW). ALiBi extrapolates naturally — no action needed, test quality. (2) For RoPE: apply NTK-aware scaling first (no fine-tuning, fast to test). Set `rope_scaling={"rope_type": "dynamic", "factor": 8}` in HuggingFace config. Measure PPL on a long-context benchmark (PG-19 or SCROLLS). (3) If quality is insufficient and fine-tuning compute is available: apply YaRN with 400-1000 steps on long-context data. Use learning rate ~2e-5, sequence length 32K, batch such that ~1M tokens per step. (4) If compute is very limited: evaluate whether NTK quality meets requirements — often good enough for retrieval-augmented applications where high PPL doesn't matter (you're looking for specific content, not generating fluently). (5) After extension, run needle-in-a-haystack tests across multiple positions and depths to confirm quality throughout the extended range.

**Q: What is dynamic NTK scaling and when does it help?**
**Short:** Dynamic NTK recomputes the scaling factor from the actual sequence length at inference time, avoiding unnecessary distortion on shorter requests.

Dynamic NTK scaling (proposed by /u/emozilla on r/LocalLLaMA in 2023, building on bloc97's NTK-aware scaling; kaiokendev's earlier "SuperHOT" work was linear position interpolation, a different method) applies NTK-aware scaling adaptively: the scale factor is computed from the actual sequence length at inference time, not from a fixed target length. At seq_len=4096 (training length): scale=1, no modification. At seq_len=8192: scale=2, apply NTK. At seq_len=32768: scale=8, apply NTK. This is useful for deployments where request lengths vary widely — a fixed NTK factor of 8 would distort position encodings even for short sequences (unnecessarily). Dynamic scaling applies the minimum necessary modification. Compared to static NTK: dynamic is slightly better for short sequences (no unnecessary distortion) but has the same quality at the target extension length. LLaMA 3.1 does something related but distinct — its config uses `rope_type: "llama3"`, a frequency-banded rule (factor 8, low_freq_factor 1.0, high_freq_factor 4.0) applied on top of base=500,000, which interpolates only the slow-rotating dimensions rather than rescaling by sequence length at runtime. Do not describe Llama 3.1 as using HuggingFace's `"dynamic"` NTK; they are different `rope_type` values.

**Q: How does the sinusoidal encoding dot product encode relative position for nearby tokens?**
**Short:** The dot product of two sinusoidal position codes reduces to a sum of cosines of their offset, giving a rough relative-position signal for nearby tokens.

For sinusoidal APE, the dot product of two position encodings PE_m and PE_n is: `PE_m · PE_n = Σ_{i=0}^{d/2-1} [sin(m·θ_i)sin(n·θ_i) + cos(m·θ_i)cos(n·θ_i)] = Σ_i cos((m-n)·θ_i)`. This depends only on the difference (m-n) — geometrically, it is the sum of cosines at different frequencies evaluated at the relative offset. For nearby tokens (|m-n| small), the cosines are all near 1 (small argument) → high dot product. For distant tokens, high-frequency components oscillate rapidly, reducing the mean dot product. This gives a loose relative position signal. However, it is not as clean as RoPE: the relation holds for the dot product between position encodings, but position encodings are added to token embeddings — the attention score includes cross-terms between token content and position. These cross-terms contaminate the "relative position" information, making sinusoidal APE less clean than RoPE.

**Q: What is the practical difference in quality between RoPE, ALiBi, and T5 relative bias?**
**Short:** RoPE and ALiBi match near training length, but ALiBi's linear penalty hurts long-range reasoning while RoPE combined with YaRN preserves it better.

On standard NLP benchmarks (MMLU, HellaSwag, BoolQ), models with RoPE and ALiBi show comparable quality at training context length (<1% difference). The divergence appears at: (1) long context (>training length): ALiBi extrapolates natively, RoPE requires NTK/YaRN; (2) tasks requiring precise long-range dependencies: ALiBi's linear penalty actively hurts on multi-hop reasoning spanning 2K+ tokens; RoPE preserves long-range information. T5 relative bias uses learned bucketed relative positions: there are ~32 buckets, and positions beyond the largest bucket share a bucket — providing some extrapolation within a fixed range. T5 relative bias is more expressive than ALiBi (learned, not fixed slope) but has higher memory cost (stored bias matrices per layer) and doesn't extrapolate beyond its bucket range. Modern consensus: RoPE + YaRN dominates for decoder-only LLMs; T5 relative bias remains viable for encoder-decoder models where bidirectionality matters; ALiBi is declining in use but still seen in compute-efficient deployments.

**Q: What is partial rotary application (rotary_pct) and why do some models rotate only a fraction of head dimensions?**
**Short:** Partial rotary application, like GPT-NeoX-20B's 25%, rotates only some head dimensions so the rest keep purely content-based, position-invariant features.

Some models apply RoPE to only a fraction of each head's dimensions and leave the rest
position-free — GPT-NeoX-20B used rotary_pct=0.25, rotating just 25% of head dims. The rotated
dimensions carry positional information while the unrotated ones carry purely content-based
features that stay position-invariant, and partial rotation slightly reduces per-token rotation
compute. Empirically full and partial rotation perform comparably, and the mainstream (LLaMA,
Mistral, Qwen) settled on rotating all dimensions for simplicity. Practical gotcha: when
converting or loading a checkpoint, a rotary_pct mismatch against the training configuration
silently corrupts attention — verify it in the model config before weight conversion.

**Q: How does RingAttention extend context to 1M+ tokens?**
**Short:** RingAttention shards a sequence's K/V blocks across devices arranged in a ring and accumulates exact attention with online softmax, needing only per-device memory.

RingAttention (Liu et al., 2023) distributes the attention computation across multiple GPUs/TPUs arranged in a logical ring. Each device holds a chunk of the full sequence. In each communication round, one device's K/V chunk is passed to the next device in the ring (the "ring" of K/V blocks). Each device computes attention between its local Q chunk and the incoming K/V chunk, accumulating results using online softmax (same principle as Flash Attention). After N rounds (N = number of devices), each device has accumulated the full attention output for its Q chunk. Memory: O(seq_len / num_devices) per device. Communication: O(seq_len × d_model) total (each K/V block passes through the ring once). This enables context lengths limited only by total memory across the cluster. The positional-encoding side is separate and tractable: RoPE works at 1M positions provided the base frequency is high enough that the slowest dimension pair has not wrapped. Note that the attention mechanisms behind closed 1M-token models are not published — do not attribute RingAttention specifically to any vendor's product.

---

## 13. Best Practices

1. Use RoPE for all new model training — it is the de facto standard in 2024-2025, supported by Flash Attention, compatible with KV cache, and extensible via YaRN.
2. Set a large RoPE base (500,000 or higher) if training at long context from scratch — eliminates the need for post-hoc extension methods.
3. Never extrapolate RoPE beyond 1.2x training length without at minimum NTK-aware scaling — the quality degradation is severe and often silent (model generates fluent but incorrect text).
4. Use `rope_scaling={"rope_type": "dynamic", "factor": N}` in HuggingFace for zero-cost extension; test quality with needle-in-a-haystack before deploying.
5. For maximum quality at extended context, use YaRN + 400 fine-tuning steps on long-context data — the quality gap over NTK is significant for reasoning tasks.
6. When extending context, always run RULER or needle-in-a-haystack evaluation across depths (first, middle, last third of context) — average metrics hide "lost in the middle" failures.
7. ALiBi bias matrices must be added to attention scores before softmax, not to the output — a common implementation mistake that completely breaks the positional signal.
8. For production deployments with variable context lengths, use dynamic NTK scaling — it has zero cost for short sequences and applies appropriate scaling for long ones.
9. Do not mix positional encoding methods (e.g., ALiBi bias + RoPE embeddings) without understanding their interaction — the combination is not additive in a simple way.
10. Track RoPE configuration (base, max length, scaling type) in model cards — context extension methods vary across model versions and the configuration significantly affects quality at long context.

---

## 14. Case Study

### Problem: Extending a 7B Model from 4K to 32K Context for Legal Document Analysis

**Context:** A law firm deployed LLaMA-2-7B (4096 token context) for contract review. Lawyers need to analyze contracts with clauses referencing sections earlier in the document — requiring cross-document context of 20-30K tokens. The firm cannot afford to train a new model and wants to extend the existing model.

**Baseline evaluation (4096 tokens):**

- PPL on held-out legal corpus (4K context): 8.2
- Needle-in-haystack accuracy at 4K: 91%

**Extension approach evaluation:**

```python
# Three approaches tested:
# 1. Pure extrapolation (no extension): positions 0..32767, no modification
# 2. NTK-aware (factor=8): new_base = 10000 * 8^(128/126) ≈ 82,685
# 3. YaRN (factor=8) + 500 fine-tuning steps on legal text at 32K

# ILLUSTRATIVE results for this scenario (not a published benchmark) —
# the relative ordering is the transferable part, the absolute values are not:
results = {
    "Pure extrapolation": {
        "ppl_32k": 312.4,   # catastrophic degradation
        "needle_32k": 0.18,  # near-random
        "cost": "$0",
    },
    "NTK-aware (no FT)": {
        "ppl_32k": 12.1,    # +3.9 PPL vs 4K baseline
        "needle_32k": 0.71,  # reasonable, some degradation
        "cost": "$0",
    },
    "YaRN + 500 steps FT": {
        "ppl_32k": 9.8,     # +1.6 PPL vs 4K baseline
        "needle_32k": 0.88,  # near-baseline quality
        "cost": "$180 (A100 time)",
    }
}
```

**Implementation:**

```python
from transformers import LlamaForCausalLM, LlamaConfig

config = LlamaConfig.from_pretrained("meta-llama/Llama-2-7b-hf")
config.max_position_embeddings = 32768
config.rope_scaling = {
    "rope_type": "yarn",   # "type" is still accepted for backwards compatibility
    "factor": 8.0,
    "original_max_position_embeddings": 4096,
    "beta_fast": 32,       # r_i above this: dimension pair left untouched
    "beta_slow": 1,        # r_i below this: dimension pair fully interpolated
    "attention_factor": None,  # None -> derived as 0.1*ln(factor)+1 = 1.208
}
# Note: "mscale"/"mscale_all_dim" are DeepSeek-specific YaRN keys and are not
# part of the HuggingFace Llama rope_scaling schema — passing them fails validation.

model = LlamaForCausalLM.from_pretrained("meta-llama/Llama-2-7b-hf", config=config)

# Fine-tune with YaRN:
# Learning rate: 2e-5 (same as classification fine-tuning range)
# Batch: 1 sequence × 32768 tokens (memory-limited)
# Steps: 500 on legal corpus data (10K contracts at 32K context)
# Dataset: Mix 80% 32K examples, 20% 4K examples (prevent forgetting short-context quality)
```

**Production outcome:**

- Cross-section reference accuracy: 91% at 32K (vs 0% with 4K baseline — out-of-scope positions)
- Clause risk classification F1: 0.87 at 32K (vs 0.89 at 4K — minimal degradation)
- Lawyer satisfaction: eliminated 60% of manual document segmentation work
- Total extension cost: $180 GPU compute + 2 hours engineering
- Key lesson: YaRN fine-tuning on domain data was critical — NTK alone reduced clause reference accuracy to 72% (missing references in second half of long contracts), which was unacceptable for legal applications
