# Numerical Precision & Determinism (Cross-Cutting Reference)

A GPU kernel that produces a different bit pattern than a CPU reference implementation, or a
different result on two runs of the same input, is not automatically buggy — floating-point
arithmetic is not associative, and GPUs execute reductions in a different order and with
different fused-instruction behavior than a CPU. This file is the reusable reference for
reasoning about **which precision to pick**, **why results legitimately differ**, and **how to
make a kernel or training run reproducible when the business requires it** (regulatory audit,
bit-exact CI regression tests, debugging a divergence between runs). Any case study that touches
mixed precision, custom reductions/atomics, or a "why don't my results match" bug should link
here instead of re-deriving these facts.

---

## 1. Floating-Point Formats on GPUs

Every GPU numeric format trades mantissa bits (precision) against exponent bits (dynamic range)
against total width (throughput and memory bandwidth). Tensor Cores exist specifically to make
the narrower formats fast: a Tensor Core FP16/BF16 matrix-multiply-accumulate can be 8-16x the
FLOP/s of the equivalent FP32 CUDA-core path on the same die.

| Format | Bit layout (sign / exponent / mantissa) | Total bits | Approx. dynamic range | Approx. decimal precision | Typical use |
|--------|------------------------------------------|-----------|------------------------|----------------------------|-------------|
| FP64 | 1 / 11 / 52 | 64 | ~1e-308 .. 1e308 | ~15-17 digits | Scientific/HPC accumulation, reference correctness checks |
| FP32 | 1 / 8 / 23 | 32 | ~1e-38 .. 3.4e38 | ~7 digits | Default training/inference math, CPU-reference comparisons |
| TF32 (Ampere+) | 1 / 8 / 10 (stored in a 32-bit register) | 19 used | ~1e-38 .. 3.4e38 (FP32 range) | ~3 digits | Tensor-Core math mode for FP32 matmul on Ampere+ — on by default in some libraries and off in others, see §4 |
| FP16 | 1 / 5 / 10 | 16 | ~6.0e-5 .. 65504 | ~3 digits | Mixed-precision training/inference; needs loss scaling (narrow range underflows/overflows) |
| BF16 | 1 / 8 / 7 | 16 | ~1e-38 .. 3.4e38 (FP32 range) | ~2 digits | Mixed-precision training without loss scaling (same range as FP32, less precision) |
| FP8 E4M3 | 1 / 4 / 3 | 8 | ~1.5e-2 .. 448 | ~1-2 digits | Forward-pass weights/activations (Hopper/Ada Transformer Engine, inference) |
| FP8 E5M2 | 1 / 5 / 2 | 8 | ~6.1e-5 .. 57344 | ~1 digit | Gradients/backward pass (needs more range, tolerates less precision) |
| FP4 / FP6 (Blackwell) | FP4 E2M1: 1/2/1 (4 bits); FP6 E2M3/E3M2 (6 bits) | 4 / 6 | Very narrow — requires microscaling | <1 digit alone | Inference-only, always paired with a per-block scale factor (NVFP4/MXFP4); 5th-gen Tensor Cores |

**Reading the table as an interview gotcha:** BF16 and FP16 are both "16 bits," but they are not
interchangeable. BF16 keeps FP32's exponent range (so it overflows/underflows at roughly the same
magnitudes FP32 does) at the cost of precision; FP16 keeps more mantissa precision but has a
dynamic range narrow enough that gradients in deep networks routinely underflow to zero without
loss scaling. This is why BF16 became the default for LLM pretraining on Ampere+/TPU while FP16
still needs `GradScaler`-style loss scaling.

```
FP16  (half precision, 16 bits): sign(1) + exponent(5)  + mantissa(10)
        |S|EEEEE|MMMMMMMMMM|
         1   5        10          range ~6.0e-5 .. 65504   (~3 decimal digits)

BF16  (bfloat16, 16 bits):      sign(1) + exponent(8)  + mantissa(7)
        |S|EEEEEEEE|MMMMMMM|
         1     8        7          range ~1e-38 .. 3.4e38  (~2 decimal digits, FP32's range)
```
*BF16 spends 3 more bits on exponent and 3 fewer on mantissa than FP16 — same 16-bit budget, an
explicit range-vs-precision trade. This is the whole reason BF16 does not need loss scaling: it
cannot underflow at FP16's magnitudes because it shares FP32's exponent field width.*

See [`../../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md`](../../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md)
for how these formats map onto Tensor-Core code paths: `nvcuda::wmma` fragments cover
FP16/BF16/TF32 (and FP64 on the data-center parts), while FP8 and the Blackwell
microscaling formats are reachable only through the `mma`/`wgmma` PTX family, cuBLASLt,
and the Transformer Engine — there is no FP8 `wmma` fragment type.

---

## 2. FMA & Why GPU Results Legitimately Differ from the CPU

A **fused multiply-add (FMA)**, `d = a * b + c`, computes the product and sum in one hardware
instruction with a **single rounding** at the end, instead of rounding the product and then
rounding the sum separately (two roundings). GPUs aggressively contract `a * b + c` patterns into
FMA instructions because it is both faster (one instruction instead of two) and, in isolation,
*more* accurate (one rounding error instead of two).

```cpp
// Separate multiply then add: TWO roundings
float p = a * b;        // rounds here
float d_two_round = p + c;  // rounds again

// Fused multiply-add: ONE rounding, full-precision product kept internally
float d_fma = fmaf(a, b, c);   // nvcc emits this automatically for a*b+c unless told not to

// d_fma and d_two_round can differ in the last bit(s) — this is not a bug,
// it is two different, both-correctly-rounded, IEEE-754 operations.
```

This single-vs-double-rounding difference is one root cause of GPU-vs-CPU mismatches, but it is
not the only one, and often not the dominant one:

- **x86 CPUs historically used 80-bit extended precision internally** for scalar FP math (x87),
  rounding down to 32/64-bit only at store time — a different intermediate precision than the
  GPU's strict 32-bit path. Modern SSE/AVX code mostly avoids this, but older CPU reference code
  can still show it.
- **Reduction order differs.** `sum(a[0..N])` on a CPU is typically a strict sequential loop.
  A GPU reduction is a **tree**: pairs are summed in parallel, then pairs-of-pairs, and so on
  (see [`../../parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md`](../../parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md)).
  Floating-point addition is **not associative** — `(a+b)+c` is not bit-identical to `a+(b+c)` in
  general — so a tree-order sum and a sequential sum of the *same* N numbers can differ starting
  in low-order bits, growing with N and with the dynamic-range spread of the inputs.
- **Compilers make different contraction choices.** `nvcc` and `gcc`/`clang` do not always fuse
  the same multiply-add expressions into FMA at the same optimization level, so the *same* C++
  source can compile to different instruction sequences on host vs device even before any
  parallel reduction is involved.

**The practical takeaway for a kernel author:** GPU vs CPU mismatch at the 1e-5–1e-7 relative
scale (FP32) is expected and is not, by itself, evidence of a bug. Treat a numeric correctness
check as "within a tolerance" (`allclose` with `rtol`/`atol`), never as bit-exact equality, unless
you have deliberately built a deterministic, order-fixed kernel (§6) and are comparing against
another deterministic, order-fixed reference.

---

## 3. Compiler Flags: `--fmad` and `--use_fast_math`

`nvcc` exposes explicit knobs over this contraction and over transcendental-function accuracy:

| Flag | Default | What it changes |
|------|---------|-------------------|
| `--fmad=true` (implicit default) | on | `nvcc` is free to contract `a*b+c` into a single `fma.rn` PTX instruction. Faster and normally *more* accurate (one rounding), but changes bit patterns vs a non-fused reference and can change results between compiler versions. |
| `--fmad=false` | — | Forces separate multiply and add instructions — two roundings, matching a naive "textbook" reference implementation bit-for-bit more often. Use this when debugging a numerics mismatch against a scalar CPU reference, never for production performance. |
| `--use_fast_math` | off | An umbrella flag: implies `--fmad=true`, forces low-precision **fast approximations** of transcendental intrinsics (`__sinf`, `__cosf`, `__expf`, `__logf`, `__powf` in place of `sinf`/`cosf`/...), flushes denormals to zero, and disables strict IEEE rounding checks in some paths. Materially faster for math-heavy kernels but the approximate transcendentals can have relative error up to ~2^-11 (roughly 3-4 decimal digits) instead of the ~1 ULP of the precise intrinsics — do not use it upstream of a numerically sensitive normalization (e.g. softmax denominators feeding a loss) without validating error budget. |
| `-prec-div=false` / `-prec-sqrt=false` | true (precise) | Individually relax division and `sqrt` to faster, slightly-less-precise variants; both are also flipped by `--use_fast_math`. |

```
# Debugging a CPU/GPU mismatch: force the least-fused, most CPU-like codegen
nvcc -O3 --fmad=false -prec-div=true -prec-sqrt=true kernel.cu -o kernel_strict

# Production throughput build once numerics are validated
nvcc -O3 --use_fast_math kernel.cu -o kernel_fast
```

---

## 4. TF32 — On by Default in Some Paths, Off in Others

**TF32 (TensorFloat-32) is a Tensor-Core *math mode*, not a storage format.** Your tensors stay
32-bit FP32 in memory; on Ampere and later, a TF32-enabled path rounds the FP32 inputs down to
TF32's 10 mantissa bits, multiply-accumulates on Tensor Cores (accumulating in full FP32), and
hands back an FP32 result — 4-8x the FP32 CUDA-core throughput at roughly 3 decimal digits of
mantissa instead of 7.

The trap is not that TF32 is "always on". It is that **whether it is on is decided per library,
and the libraries disagree** — so the same FP32 model can be running IEEE math in its linear
layers and TF32 math in its convolutions, on the same GPU, in the same process:

| Path | TF32 by default? | How you control it |
|------|------------------|--------------------|
| cuBLAS GEMM | **No.** `CUBLAS_COMPUTE_32F` is "at least 32-bit" compute | Opt in with compute type `CUBLAS_COMPUTE_32F_FAST_TF32` (`cublasGemmEx` / `cublasLtMatmul`), or `cublasSetMathMode(handle, CUBLAS_TF32_TENSOR_OP_MATH)` for the legacy BLAS entry points. `CUBLAS_COMPUTE_32F_PEDANTIC` goes further than plain FP32 — it also disables algorithmic shortcuts such as 3M complexity reduction |
| PyTorch `torch.matmul` / `nn.Linear` on FP32 | **No** — full IEEE FP32 | `torch.backends.cuda.matmul.fp32_precision = "tf32"` to allow it |
| PyTorch convolutions (cuDNN) | **Yes** | `torch.backends.cudnn.conv.fp32_precision = "ieee"` to turn it off |
| Everything on the box at once | — | `NVIDIA_TF32_OVERRIDE=0` in the environment overrides every default and every programmatic setting, disabling TF32 across NVIDIA libraries |

```python
import torch

a = torch.randn(4096, 4096, device="cuda")          # dtype=torch.float32
b = torch.randn(4096, 4096, device="cuda")
c = a @ b                                           # IEEE FP32 by default: ~7-digit mantissa

# Trade mantissa for throughput, per backend, as an explicit decision:
torch.backends.cuda.matmul.fp32_precision = "tf32"  # matmul may now use Tensor Cores
c_tf32 = a @ b                                      # ~4-8x faster, ~3-digit mantissa

# The reverse direction is the one people forget: convolutions are ALREADY TF32.
torch.backends.cudnn.conv.fp32_precision = "ieee"   # force full FP32 convolutions

# Or set one policy for every backend at once:
torch.backends.fp32_precision = "ieee"
```

`torch.set_float32_matmul_precision("highest" | "high" | "medium")` is the coarser knob over the
same behavior — `"highest"` keeps IEEE FP32, `"high"` permits TF32.

**Rule of thumb:** if a numerical-correctness test that passed on Volta/Turing starts failing an
`atol`/`rtol` check on an Ampere+ box, check the *convolution* path first — that is the one that
changed precision without being asked. If a GEMM-only kernel is suddenly slower than a colleague's
identical code, check the matmul path for the opposite reason: they opted into TF32 and you did
not. Either way, record the setting in the experiment config; it is not a property of the GPU.

---

## 5. Sources of Nondeterminism

Nondeterminism means **the same inputs on the same hardware produce different bit patterns on
different runs** — a strictly stronger and more debugging-hostile problem than the
CPU-vs-GPU mismatch in §2 (which is *consistent*, just different from the CPU). The common
causes, roughly ordered by how often they bite in practice:

1. **`atomicAdd` accumulation order.** Thousands of threads racing to add into one memory
   location via `atomicAdd` are serialized by the hardware, but the *order* in which they arrive
   is not fixed — it depends on scheduling, which can vary run to run. Because floating-point
   addition is not associative (§2), a different arrival order produces a different low-order-bit
   result.

   ```cpp
   // NONDETERMINISTIC: 100k threads atomicAdd into one accumulator in
   // scheduling-dependent (i.e. run-to-run varying) order.
   __global__ void sum_atomic(const float* x, float* out, int n) {
       int i = blockIdx.x * blockDim.x + threadIdx.x;
       if (i < n) atomicAdd(out, x[i]);       // order of arrival is not fixed
   }

   // DETERMINISTIC: fixed-topology tree reduction. Every run sums the same
   // pairs, and each block writes its partial sum to its own slot, so the
   // arrival order of the blocks does not matter. For a fixed grid and block
   // size the result is bit-identical run over run (it still may differ from
   // a CPU sequential sum, per Section 2).
   __global__ void sum_tree(const float* x, float* partials, int n) {
       extern __shared__ float sdata[];
       int tid = threadIdx.x;
       int i = blockIdx.x * blockDim.x + threadIdx.x;
       sdata[tid] = (i < n) ? x[i] : 0.0f;
       __syncthreads();
       for (int s = blockDim.x / 2; s > 0; s >>= 1) {   // fixed halving order
           if (tid < s) sdata[tid] += sdata[tid + s];
           __syncthreads();
       }
       if (tid == 0) partials[blockIdx.x] = sdata[0];
   }

   // Launched with one block of one thread: adds the partial sums in index order.
   __global__ void combine(const float* partials, float* out, int blocks) {
       float sum = 0.0f;
       for (int b = 0; b < blocks; ++b) sum += partials[b];
       *out = sum;
   }
   ```
   The tree fixes the order *within* a block. The step that is easy to miss is the combine: a last
   `atomicAdd(out, sdata[0])` per block would add the partial sums in arrival order again and undo
   the work. The array indexed by `blockIdx.x` gives each partial a fixed place.

<!-- clip arrival-order-changes-the-sum -->

2. **Some cuDNN/cuBLAS algorithms are inherently non-deterministic.** Certain convolution and
   GEMM algorithms (particularly ones that use atomic-based reductions across thread blocks
   internally, and some Winograd convolution variants) trade determinism for speed by design.
   cuDNN exposes both — you must explicitly request the deterministic variant.

3. **Library reductions that guarantee less than you assume.** `cub::DeviceReduce` is
   `run_to_run` deterministic by default: the same input on the same GPU gives the same bits. A
   GPU with another architecture can use other tile sizes and give other low-order bits, unless you
   require `cuda::execution::determinism::gpu_to_gpu` (for floating point: `float` and `double` with
   plus, min or max). `not_guaranteed` allows a faster atomic kernel that can differ per run.
   Multi-GPU NCCL all-reduce can select ring or tree algorithms by buffer size, GPU count and link
   topology, so another NCCL version or topology can change the summation order.

4. **Uninitialized memory / race-condition bugs masquerading as "precision issues."** A genuine
   data race (missing `__syncthreads()`, a read-after-write hazard) produces run-to-run varying
   *garbage*, not just varying rounding — always rule this out with
   `compute-sanitizer --tool racecheck` before assuming a numerics issue is "just floating point."
   See [`../../debugging_correctness_and_numerics/debugging_correctness_and_numerics.md`](../../debugging_correctness_and_numerics/debugging_correctness_and_numerics.md).

---

## 6. Making Kernels Reproducible

Full reproducibility costs performance — deterministic algorithms are usually slower than the
non-deterministic ones they replace, because they give up freedom to reorder work. Enable it only
where the requirement demands it (regulatory audit trail, bit-exact CI regression test, debugging
a training divergence), not by default in production.

**In raw CUDA:**
- Replace scattered `atomicAdd` accumulation with a fixed-topology reduction (tree within a
  block, then a fixed-order sequential or tree combine across blocks — §5's `sum_tree` pattern).
- Fix the grid/block configuration. Occupancy-driven, input-size-dependent launch configs that
  change the number of partial sums between runs break determinism even with a "fixed" reduction
  tree, because the tree shape itself changes.
- Use `cub::DeviceReduce` with its default `run_to_run` guarantee for one GPU model, and require
  `gpu_to_gpu` when results must match across GPU models. For other library algorithms, look up the
  guarantee in the documentation of your version and do not assume it.

**In PyTorch / cuDNN / cuBLAS (the common case in practice):**

```python
import os
# Must be set BEFORE the CUDA context / cuBLAS handle is created — a workspace
# config cuBLAS needs to guarantee deterministic algorithm selection.
os.environ["CUBLAS_WORKSPACE_CONFIG"] = ":4096:8"   # or ":16:8" (smaller, slower)

import torch

torch.manual_seed(0)                                  # fix RNG for weight init / dropout / shuffling
torch.use_deterministic_algorithms(True)              # raises RuntimeError if any op has no
                                                       # deterministic implementation, instead of
                                                       # silently running the nondeterministic one
torch.backends.cudnn.deterministic = True             # forces cuDNN to pick deterministic conv algos
torch.backends.cudnn.benchmark = False                # benchmark mode profiles multiple algorithms
                                                       # and its choice can vary run to run — must
                                                       # be off for determinism
torch.backends.fp32_precision = "ieee"                 # optional: also take TF32's precision loss
                                                       # out of the comparison, every backend at
                                                       # once (see Section 4) — note this is about
                                                       # precision, not determinism: TF32 is
                                                       # perfectly reproducible, just less precise
```

`torch.use_deterministic_algorithms(True)` is the load-bearing call: it makes PyTorch **fail
loudly** (a clear `RuntimeError` naming the offending op) rather than silently returning a
nondeterministic result, which turns "why doesn't my run reproduce" from a days-long bisection
into an immediate, actionable error at the exact call site.

**Cost to expect:** deterministic cuDNN convolution algorithms are commonly 10-30% slower than
the fastest available non-deterministic algorithm for the same shape, and `CUBLAS_WORKSPACE_CONFIG`
forces cuBLAS to skip some larger, faster workspace-hungry GEMM algorithms. Budget for this in any
CI gate that also checks wall-clock performance.

---

## 7. Fast-Math Tradeoffs — Summary

| Choice | Speed | Precision / determinism cost | When to use |
|--------|-------|-------------------------------|-------------|
| FMA contraction (`--fmad=true`, default) | faster (fewer instructions) | usually *more* accurate per-op (single rounding), but diverges from a non-fused reference | Always, unless bit-matching a naive reference |
| `--use_fast_math` | up to several x on transcendental-heavy kernels | approximate `sin`/`cos`/`exp`/`log`/`div`/`sqrt`, denormals flushed to zero | Throughput-critical kernels where the error budget has been validated end-to-end (e.g. inside a normalization whose output is itself re-normalized) |
| TF32 (Ampere+) | ~4-8x FP32 CUDA-core throughput on eligible GEMMs | mantissa drops from 23 to 10 bits (~7 to ~3 decimal digits) | Training/inference where the model's own noise floor dwarfs a 3-digit rounding error (the common case) — opt in for matmul, opt out for convolution, and never assume either (Section 4) |
| Deterministic algorithms (`torch.use_deterministic_algorithms`, fixed-tree reductions) | 10-30%+ slower | none beyond speed — this is the "give up speed to get reproducibility" trade | Regulatory audit trails, bit-exact regression CI, bisecting a training divergence |
| BF16 vs FP16 mixed precision | comparable to each other | BF16: less mantissa precision, no loss scaling needed; FP16: more mantissa precision, needs loss scaling to avoid gradient underflow | BF16 default on Ampere+/LLM training; FP16 still common on older GPUs (Volta/Turing lack native BF16 Tensor-Core support) |

---

## 8. Pitfalls

- **BROKEN: assuming a GPU/CPU mismatch is a bug and chasing it as one.** A relative difference
  at the 1e-5-1e-7 scale (FP32) between a CUDA kernel and a scalar CPU reference is expected from
  FMA contraction and reduction-order differences (§2) — comparing with `==` instead of
  `allclose(rtol=1e-5, atol=1e-8)` (or the FP16/BF16-appropriate looser tolerance) manufactures a
  "bug" out of correct IEEE-754 behavior.
  **FIX:** always compare with an explicit, precision-appropriate tolerance; use `--fmad=false`
  only as a temporary debugging aid to isolate whether contraction is the source of a difference,
  never as the production build.

- **BROKEN: assuming TF32 is either uniformly on or uniformly off.** A convolutional model ported
  from a Volta box (no TF32 hardware) to an A100/H100 gets an unannounced mantissa cut from 23 to
  10 bits in every convolution, because the cuDNN path allows TF32 by default — while the
  `nn.Linear` layers in the same model keep running IEEE FP32, because the matmul path does not.
  Teams have chased "accuracy regressions after a GPU upgrade" for days looking at the matmuls.
  **FIX:** treat the per-backend precision setting (`torch.backends.cudnn.conv.fp32_precision`,
  `torch.backends.cuda.matmul.fp32_precision`, or one global `torch.backends.fp32_precision`) as
  an explicit decision recorded in the experiment config, and read it back at run start rather
  than assuming a default.

- **BROKEN: calling a training run "flaky" when it is a `benchmark=True` + non-deterministic-op
  interaction.** `torch.backends.cudnn.benchmark = True` profiles several convolution algorithms
  per shape and picks the fastest — a legitimate and usually desirable optimization — but combined
  with algorithms that are themselves non-deterministic, it produces run-to-run divergence that
  looks like a race condition.
  **FIX:** when reproducibility is required, set `benchmark = False` and
  `torch.use_deterministic_algorithms(True)` together; don't debug one without checking the other.

- **BROKEN: treating a genuine data race as "just floating-point imprecision."** A missing
  `__syncthreads()` before a shared-memory reduction reads produces silently wrong, run-to-run
  *varying* values that look exactly like a rounding-order nondeterminism problem from the
  outside.
  **FIX:** run `compute-sanitizer --tool racecheck` (and `--tool initcheck` for uninitialized
  reads) before spending time on a numerics investigation — rule out races first, since the
  symptom is identical to §5's legitimate nondeterminism sources.

---

## 9. Q&A

**Why does my CUDA kernel give a different answer than my CPU reference implementation for the
same input?** Because FMA contraction gives a single rounding instead of two, and a parallel
reduction sums the same numbers in a different (tree) order than a sequential CPU loop — floating
point addition is not associative, so both differences are expected, not bugs; compare with a
tolerance, not equality.

**Why did my model's accuracy change after moving from a V100 to an A100 with no code changes?**
Volta has no TF32 hardware and Ampere does, and PyTorch's cuDNN path allows TF32 for FP32
convolutions by default — so every convolution silently dropped from a 23-bit to a 10-bit
mantissa while the matmuls, which do *not* default to TF32, stayed at full FP32. Set
`torch.backends.cudnn.conv.fp32_precision = "ieee"` (or `torch.backends.fp32_precision = "ieee"`
for every backend at once) to restore full FP32 precision if the accuracy delta matters.

**What is the actual difference between FP16 and BF16 if both are 16 bits?** FP16 spends more
bits on mantissa (10 vs 7, more precision) and fewer on exponent (5 vs 8), so it has a narrower
dynamic range than FP32 and needs loss scaling to avoid gradient underflow; BF16 keeps FP32's
full exponent range at the cost of precision, which is why it needs no loss scaling and became
the default for large-model training.

**How do I make an `atomicAdd`-based reduction reproducible across runs?** You generally cannot
make raw scattered `atomicAdd` deterministic — replace it with a fixed-topology tree reduction
(fixed intra-block tree, then a fixed-order sequential or tree combine of the per-block partial
sums) so the same set of additions happens in the same order every run.

**What does `torch.use_deterministic_algorithms(True)` actually guarantee?** It makes every op
either use a deterministic implementation or raise a `RuntimeError` naming the offending op — it
does not silently fall back to a nondeterministic path, which is what makes it useful for
bisecting reproducibility bugs instead of masking them.

**Is `--use_fast_math` safe to use everywhere for a speed boost?** No — it swaps precise
transcendental intrinsics for lower-accuracy approximations (up to ~2^-11 relative error) and
flushes denormals to zero, which is fine for a final activation function but can compound
dangerously if used upstream of a sensitive normalization (e.g. a softmax denominator feeding a
loss); validate the error budget end-to-end before adopting it in a numerically sensitive path.

---

## Cross-References

- [`../../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md`](../../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md) — WMMA/`mma` fragments, cuBLAS/cuDNN Tensor-Core code paths, loss scaling for FP16 training.
- [`../../synchronization_and_atomics/synchronization_and_atomics.md`](../../synchronization_and_atomics/synchronization_and_atomics.md) — `atomicAdd`/CAS mechanics, memory fences, and the contention costs behind Section 5's nondeterminism sources.
- [`../../debugging_correctness_and_numerics/debugging_correctness_and_numerics.md`](../../debugging_correctness_and_numerics/debugging_correctness_and_numerics.md) — `compute-sanitizer` (`racecheck`/`initcheck`) for ruling out races before chasing a "precision" bug.
