# CUDA Math & DNN Libraries

## 1. Concept Overview

Almost nobody who ships production GPU code writes their own matrix multiply, convolution, or FFT from scratch — they call a library that NVIDIA (or an open-source project layered on top of NVIDIA's toolchain) has spent years hand-tuning per GPU generation. **cuBLAS** covers dense linear algebra (GEMM, GEMV, the classic BLAS levels 1-3); **cuBLASLt** is the newer, lower-level cuBLAS API built specifically for fused, mixed-precision GEMMs (bias, activation, and quantization scaling folded into one kernel); **cuDNN** covers the primitives a deep-learning layer is actually built from — convolution, pooling, RNN cells, normalization, and fused attention; **CUTLASS** is an open-source C++ template library that exposes the same GEMM/convolution building blocks cuBLAS and cuDNN use internally, so you can assemble a custom, fused kernel that still reaches near-peak performance instead of hand-writing SASS-adjacent code from zero. Rounding out the ecosystem: **cuFFT** (Fourier transforms), **cuSPARSE** (sparse linear algebra), **cuRAND** (GPU-side random number generation), **Thrust** (an STL-like C++ parallel-algorithms library), **CUB** (the block/warp-level primitives Thrust itself is partly built from), and **nvJPEG**/**NPP** (image and signal preprocessing primitives for data pipelines feeding a model).

This module is about the *library-vs-custom-kernel decision* as much as it is about any single library's API: when to reach for one of these (almost always, by default), when a template library like CUTLASS is the right middle ground, and when — and only when — writing a fused custom kernel from scratch actually beats them. It also covers the two ways engineers touch this ecosystem in practice: directly, via CUDA C++ calls into cuBLAS/cuDNN/CUTLASS/Thrust, and indirectly, via Python — CuPy wraps cuBLAS and cuDNN behind NumPy-like array syntax, and every mainstream deep-learning framework (PyTorch, TensorFlow, JAX) dispatches its `matmul`/`conv2d`/`linear` calls down into these exact same libraries. Understanding this layer is what separates "I called `torch.matmul` and it was fast" from "I know *why* it was fast, and what to do when it isn't."

---

## 2. Intuition

> **One-line analogy**: Writing your own GEMM kernel to compete with cuBLAS is like re-plumbing your house from raw copper pipe when a licensed plumber with twenty years of experience on exactly your house's model will do it in an afternoon at 95% of the theoretical-best water pressure — you should only pick up the pipe cutter yourself when you need a fixture the plumber's catalog doesn't sell, and even then you'd rather assemble it from the plumber's own certified parts (CUTLASS) than forge new copper from ore.

**Mental model**: cuBLAS, cuDNN, and CUTLASS are not "the naive algorithm, but in C" — they are the accumulated output of NVIDIA engineers (and, for CUTLASS, the open-source community) running architecture-specific autotuning across thousands of kernel variants (tile sizes, thread-block shapes, software-pipelining depths, Tensor-Core instruction selection) for every supported GPU generation and every input shape bucket, then shipping the best-known variant as a heuristic lookup or a runtime autotuner. A hand-written naive GEMM — one thread per output element, straight from global memory, no tiling — routinely lands around **5% of a GPU's peak FLOP/s**; cuBLAS on the identical shape and identical hardware is tuned to within a **few percent of the theoretical roofline**. The gap is not a skill gap you close by "trying harder" — it's hundreds of engineer-years of shared-memory tiling, register blocking, double-buffered pipelining, and Tensor-Core dispatch already solved and cached behind one function call.

**Why it matters**: The single most common performance mistake junior GPU engineers make is writing a custom kernel for an operation a library already solves — burning days chasing 2x when `cublasSgemm` was one call away and already within a few percent of peak. The inverse mistake is just as costly: gluing together three separate library calls (matmul, then a stand-alone softmax kernel, then another matmul) when the intermediate results round-trip through HBM three extra times, and a single fused kernel would have kept everything in registers/shared memory. FlashAttention exists *because* of this second mistake — cuBLAS/cuDNN individually are near-optimal, but composing them naively for attention leaves an order of magnitude of performance on the table from HBM traffic, and only a hand-fused kernel recovers it.

**Key insight**: The entire library-vs-custom-kernel decision collapses to one question: **are you trying to go faster than a single, already-optimal op, or are you trying to avoid materializing an intermediate result to HBM between two or more ops?** You cannot out-tune cuBLAS/cuDNN/CUTLASS on a single dense GEMM or convolution in isolation — that battle is already lost to years of tuning. You *can* beat the sum of several separate library calls by fusing them into one kernel that never writes the intermediate tensor back to global memory — that's the only lever a custom kernel author actually has, and it's exactly the lever FlashAttention pulls.

---

## 3. Core Principles

- **Default to the library.** For any operation matching a library's scope — dense GEMM/GEMV, standard convolution, FFT, sparse matmul, RNG — call cuBLAS/cuDNN/cuFFT/cuSPARSE/cuRAND first. Writing a competitive replacement from scratch is a multi-week-to-multi-month undertaking that these libraries have already solved per architecture.
- **Libraries are hand-tuned to within a few percent of peak.** cuBLAS and cuDNN select kernel variants via a combination of precomputed heuristics (shape → best-known kernel) and, for cuBLASLt/cuDNN's `find`-style APIs, runtime autotuning that benchmarks several candidate kernels on your exact shapes and caches the winner.
- **CUTLASS is the middle ground, not a replacement for cuBLAS.** It is an open-source C++ template library exposing the same tiling, pipelining, and Tensor-Core dispatch abstractions cuBLAS/cuDNN use internally, letting you assemble a *custom* GEMM or convolution (with your own fused epilogue, quantization scheme, or unusual data layout) that still reaches near-cuBLAS performance — because it reuses the same well-tuned building blocks rather than starting from a naive loop nest.
- **cuBLAS is column-major — this is the single most common cuBLAS integration bug.** Every cuBLAS routine assumes Fortran-style column-major storage; C/C++/NumPy/PyTorch arrays are row-major by default. Passing a row-major matrix into `cublasSgemm` unmodified without adjusting transpose flags or operand order silently reads the elements in the wrong places: a square matrix becomes its transpose, any other shape a reshuffle. No crash, no error, just a wrong (and easy to overlook) result.
- **The only lever a custom kernel has over a library is fusion.** You beat cuBLAS/cuDNN not by writing a faster matmul or convolution in isolation, but by fusing multiple operations into one kernel so intermediate tensors never round-trip through HBM — this is the entire reasoning behind FlashAttention fusing softmax into the attention matmul.
- **Deep-learning frameworks are thin dispatchers over this exact library stack.** `torch.matmul`, `tf.nn.conv2d`, and JAX's `jnp.dot` do not contain their own GEMM/convolution implementations — they trace down through a dispatch layer (ATen for PyTorch, XLA for JAX/TensorFlow) into cuBLAS/cuBLASLt, cuDNN, or a CUTLASS-based kernel, chosen by shape, dtype, and hardware.
- **CuPy is a NumPy-shaped front door onto the same libraries, not a reimplementation.** `cupy.dot`, `cupy.linalg.*`, and CuPy's DNN-adjacent primitives call directly into cuBLAS and cuDNN under the hood — the value CuPy adds is a familiar array API, not a competing math kernel.
- **Thrust and CUB solve a different problem: parallel *algorithms*, not dense math.** Thrust gives you STL-like `sort`/`reduce`/`transform`/`scan` over device vectors with iterator-based composition; CUB provides the lower-level block- and warp-scoped primitives (`BlockReduce`, `WarpScan`, `BlockRadixSort`) that both Thrust and hand-written kernels build on when they need a fast reduction or scan inside a custom kernel.

---

## 4. Types / Architectures / Strategies

The CUDA math/DNN library ecosystem, organized by what each library actually owns:

| Library | Category | When to Use |
|---------|----------|-------------|
| **cuBLAS** | Dense linear algebra (GEMM, GEMV, BLAS L1/L2/L3) | Any dense matrix multiply, matrix-vector product, or classic BLAS operation — the default first call for anything "matmul-shaped" |
| **cuBLASLt** | Fused / mixed-precision GEMM | GEMM with a fused epilogue (bias add, activation, INT8/FP8 scale-and-clamp) or when you need explicit control over algorithm selection/heuristics for a specific shape |
| **cuDNN** | DNN primitives — convolution, pooling, RNN cells, normalization, fused attention | Any operation shaped like a deep-learning layer; what every DL framework's `Conv2d`/`BatchNorm`/`LSTM` calls into |
| **CUTLASS** | Open template library for custom GEMM/convolution | You need a fused, quantized, or non-standard GEMM/conv that cuBLAS/cuDNN's fixed API doesn't expose, but still want near-library performance |
| **cuFFT** | Fast Fourier Transform | Signal/spectral processing, some convolution-via-FFT paths, frequency-domain filtering |
| **cuSPARSE** | Sparse linear algebra | Sparse matmul, pruned/structured-sparse model inference, sparse iterative solvers |
| **cuRAND** | GPU-side random number generation | Monte Carlo simulation, on-device dropout-mask generation, weight initialization without a host round-trip |
| **Thrust** | STL-like parallel algorithms (sort, reduce, scan, transform) | Rapid prototyping of a parallel algorithm using C++ iterators, without hand-writing a kernel |
| **CUB** | Block/warp-level cooperative primitives | Building a custom kernel that needs a fast, correct block- or warp-scoped reduction/scan/sort as one component |
| **nvJPEG / NPP** | Image and signal-processing primitives (decode, resize, color-convert, filter) | Data-loading/preprocessing pipelines feeding a model — keeping preprocessing on-GPU to avoid a host round-trip |
| **cuBLASDx / cuFFTDx** | Device-side GEMM and FFT, callable from inside a kernel | You want a block-level matmul or FFT as one *step* of your own fused kernel rather than a separate launch |
| **nvmath-python** | Python bindings to the host-side math libraries, cuBLASLt epilogues included | Testing whether an FP8 or fused-epilogue GEMM path exists on your hardware without setting up a C++ extension build |

**Two axes to reason about, not one:**

1. **Fixed-API vs template-library.** cuBLAS/cuDNN/cuFFT/cuSPARSE/cuRAND are fixed-signature C APIs — you call a function, you get an op. CUTLASS is a *template* library — you compose tile shapes, epilogues, and data types at compile time to generate a custom kernel, trading a steeper learning curve for the flexibility a fixed API can't offer.
2. **Direct-call vs framework-dispatched.** You reach cuBLAS/cuDNN either directly (CUDA C++ or CuPy) or indirectly (any PyTorch/TensorFlow/JAX op that happens to lower to one of these libraries) — the underlying kernel and its performance characteristics are identical either way; only the calling convention differs.

```mermaid
quadrantChart
    title Library ecosystem: control vs productivity
    x-axis Low control --> High control
    y-axis Low productivity --> High productivity
    quadrant-1 Ideal, but rare
    quadrant-2 Productive defaults
    quadrant-3 Avoid
    quadrant-4 Power tools, worth the ramp
    cuBLAS/cuDNN: [0.15, 0.92]
    cuBLASLt: [0.35, 0.80]
    Thrust/CUB: [0.45, 0.62]
    CUTLASS: [0.70, 0.45]
    Custom kernel: [0.95, 0.15]
```

The fixed-API libraries sit in the top-left — near-zero ramp-up, near-peak performance, but no room to customize; a custom kernel sits in the bottom-right — total control, but weeks of effort per op, which is exactly why Section 3's "fusion is the only lever" rule exists to keep engineers out of that quadrant unless fusion demands it.

### Narrow precision: which library reaches FP8 and FP4, and how

The precision ladder the hardware exposes (see [`tensor_cores_and_mixed_precision`](../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md) §4.1b) does not reach every library at the same altitude, and this is the most common reason a team "cannot get FP8 working" — they are calling an API that has no FP8 entry point.

| Precision | How you reach it | Scaling model |
|---|---|---|
| FP16 / BF16 | `cublasGemmEx`, `cublasLtMatmul`, or any framework op | none needed — accumulate in FP32 |
| TF32 | automatic for FP32 GEMMs under `CUBLAS_COMPUTE_32F_FAST_TF32` | none |
| INT8 | `cublasLtMatmul` with an INT8 epilogue scale | per-tensor scale, calibration-derived |
| FP8 (E4M3 / E5M2) | **`cublasLtMatmul` only** — `cublasGemmEx` has no FP8 path, and there is no `nvcuda::wmma` FP8 fragment type on any architecture | **per-tensor scale factors, passed as device pointers** in the matmul descriptor |
| FP4 / FP6 (NVFP4, MXFP4, MXFP6, MXFP8) | `cublasLtMatmul` for NVFP4 and MXFP8 on compute capability 10.0 and above (MXFP4 on 10.7), CUTLASS block-scaled kernels, or a framework that generates them | **block scale factor per 16 or 32 K-elements** |

Three things follow from that table.

**FP8 is a cuBLASLt-shaped API, not a cuBLAS-shaped one.** Because FP8's dynamic range is too narrow to survive an unscaled GEMM, the scale factors are not an optional epilogue — they are part of the operation. `cublasLtMatmul` takes `CUBLASLT_MATMUL_DESC_A_SCALE_POINTER`, `..._B_SCALE_POINTER` and `..._D_SCALE_POINTER` as *device* pointers, so the scales can be recomputed each step by the same kernel that produced the tensor, without a host round-trip. There is also an amax output pointer (`CUBLASLT_MATMUL_DESC_AMAX_D_POINTER`) so the GEMM itself reports the maximum absolute value of its output, which is exactly what the next step's scale needs. That feedback loop is what NVIDIA's Transformer Engine automates.

**FP4 needs block scaling, and cuBLASLt and CUTLASS both offer it.** Block-scaled narrow precision needs a scale factor for every 16 or 32 elements along K. In cuBLASLt the operand type is `CUDA_R_4F_E2M1`, the scale mode is `CUBLASLT_MATMUL_MATRIX_SCALE_VEC16_UE4M3` for NVFP4 (`..._VEC32_UE8M0` for FP8), and it runs on compute capability 10.0 and above with A transposed and B not transposed. CUTLASS encodes the whole combination in a dispatch policy name (`KernelTmaWarpSpecialized1SmNvf4Sm100`) and is the route when the kernel needs an epilogue of your own or MXFP6.

**cuDNN's fused attention is the FP8 path most people actually use.** The cuDNN graph API exposes a fused scaled-dot-product-attention engine that keeps the score matrix on-chip and applies FP8 scaling inside the fusion; PyTorch's `torch.nn.functional.scaled_dot_product_attention` dispatches to it (alongside its FlashAttention and memory-efficient backends) depending on dtype, head dimension, and mask shape. Checking *which* backend a given call selected — with `torch.backends.cuda.sdp_kernel` context managers or the profiler — is the first diagnostic when attention is slower than expected, because a single unsupported argument silently drops the call onto the math fallback.

Two smaller library families worth knowing exist for the same reason CUTLASS does — you want the library's kernel *inside* your own. **cuBLASDx** and **cuFFTDx** are device-side extension libraries: header-only, callable from within a kernel, so a block-level GEMM or FFT becomes a step in a fused kernel rather than its own launch. **nvmath-python** exposes the same host-side libraries (cuBLASLt epilogues included) to Python without a C++ build step, which is often the fastest way to test whether an FP8 GEMM path is even available on your hardware before committing to a full extension.

### FP64 emulation in cuBLAS

cuBLAS can run an FP64 GEMM (DGEMM/ZGEMM) on the low-precision integer Tensor Cores by splitting each operand into fixed-point slices (the Ozaki scheme) and recombining the partial products. It is opt-in: set the compute type `CUBLAS_COMPUTE_64F_EMULATED_FIXEDPOINT`, or the math mode `CUBLAS_FP64_EMULATED_FIXEDPOINT_MATH` through `cublasSetMathMode()`. It needs CUDA 13.0 Update 2 or later and compute capability 8.x, 9.0, 10.x, 11.0, or 12.x.

| Control | What it does |
|---|---|
| Mantissa control, dynamic (default) | cuBLAS computes how many mantissa bits reach FP64-level accuracy for the given inputs and falls back to native FP64 if that exceeds the configured maximum |
| Mantissa control, fixed | `cublasSetFixedPointEmulationMantissaControl()` plus `cublasSetFixedPointEmulationMaxMantissaBitCount()` (default 55 bits) pins the bit count; fewer bits run faster and lose accuracy |
| `cublasSetEmulationStrategy()` | Performant (emulate only when it is faster, the default) or eager (emulate whenever possible). `CUBLAS_EMULATION_STRATEGY=performant` or `eager` replaces the default strategy; an explicit performant or eager call still wins |
| Workspace | Size depends on problem size and mantissa bits and never exceeds 8 GB. Without `cublasSetWorkspace()`, cuBLAS allocates from a CUDA memory pool and falls back to native FP64 if that allocation fails |
| Inf / NaN | Handled by default, at some cost, because fixed-point emulation cannot represent them natively. For finite-only inputs, `cublasSetEmulationSpecialValuesSupport()` with `CUDA_EMULATION_SPECIAL_VALUES_SUPPORT_NONE` (or `CUBLAS_EMULATION_SPECIAL_VALUES_SUPPORT_MASK=0`) drops that cost |

The default leaves results non-reproducible: cuBLAS's run-to-run guarantee does not hold with fixed-point emulation, because the workspace it gets can change the path it takes. Give it a workspace with `cublasSetWorkspace()` and use one handle per stream, or call `cublasLtMatmul()` with a workspace you own.

CUDA 13.4 makes emulation use the Ozaki-II scheme when it is faster than Ozaki-I (Ampere and newer), reaching up to 175 TFLOPS emulated DGEMM on B200 by NVIDIA's numbers, and adds Rubin (compute capability 10.7) at up to 212 TFLOPS emulated DGEMM through a new TI16 type on `tcgen05.mma`. CUDA 13.5 (cuBLAS 13.10) extends Ozaki-II to the symmetric and Hermitian rank-k updates — `{D,Z}SYRK`, `{D,Z}SYR2K`, `{D,Z}SYRKX` and `ZHERK`/`ZHER2K`/`ZHERKX` — on Ampere and newer, with NVIDIA quoting up to 1.7x higher peak on Vera Rubin.

---

## 5. Architecture Diagrams

### The Library Stack and Where Frameworks Dispatch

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

    APP(["Application code"]) --> PY["Python: torch.matmul /\nnn.Conv2d / jnp.dot"]
    APP --> CPP["CUDA C++: direct\nlibrary call"]
    PY --> DISPATCH{"Framework dispatcher\n(ATen / XLA)"}

    subgraph PICK["The dispatcher picks"]
        CUBLAS_P["cuBLAS / cuBLASLt\ndense matmul"]
        CUDNN_P["cuDNN\nconv, RNN, attention"]
        CUTLASS_P["CUTLASS kernel\nfused custom op"]
        CUSTOM_P["torch.compile / Triton\nno library match"]
    end

    subgraph CALL["You call"]
        CUBLAS_C["cuBLAS / cuBLASLt\nGEMM call"]
        CUDNN_C["cuDNN\nconvolution call"]
        CUTLASS_C["CUTLASS\ntemplates"]
        THRUST_C["Thrust / CUB\ndevice_vector"]
    end

    DISPATCH --> PICK
    CPP --> CALL
    PICK --> SASS["Tuned SASS kernel\n(tile size, TC path selected\nby heuristic or autotune)"]
    CALL --> SASS
    SASS --> GPU(["SM execution"])

    class APP io
    class PY,CPP req
    class DISPATCH mathOp
    class CUBLAS_P,CUBLAS_C,CUDNN_P,CUDNN_C,CUTLASS_P,CUTLASS_C,THRUST_C base
    class CUSTOM_P frozen
    class SASS train
    class GPU io
```

Both entry points — Python via a framework dispatcher, and CUDA C++ via a direct call — converge on the same set of tuned SASS kernels underneath. The only path that *doesn't* go through a fixed library is the bottom-left "no library match" branch, which is exactly the fusion case this module keeps returning to.

### Row-Major vs Column-Major — the cuBLAS Convention Gotcha

cuBLAS assumes **column-major** (Fortran-order) storage: consecutive memory addresses walk down a *column* first. C/C++ arrays, NumPy, and PyTorch tensors default to **row-major**: consecutive addresses walk across a *row* first. The same flat byte buffer, read under the wrong convention, does not error — it silently represents a different matrix: the **transpose** when the matrix is square, a reshuffle of its elements when it is not.

```
2x3 matrix, logical values:            Same flat buffer, read as ROW-MAJOR
    A = | 1  2  3 |                    (what you meant -- C/C++/NumPy default):
        | 4  5  6 |                    addr:  0  1  2  3  4  5
                                        val:   1  2  3  4  5  6
Flat buffer in memory (identical                walks across each row first
bytes either way):
    [1, 2, 3, 4, 5, 6]                 Same flat buffer, read as COLUMN-MAJOR
                                        (what cuBLAS assumes by default):
                                        addr:  0  1  2  3  4  5
                                        val:   1  2  3  4  5  6
                                                 |
                                                 v  interpreted down columns first
                                        col-major reading of a 2x3 shape gives:
                                            | 1  3  5 |
                                            | 2  4  6 |
                                        -- neither A nor its 3x2 transpose
```

The fix is never "convert the buffer" — it is to tell cuBLAS the truth about the layout via the transpose flags (`CUBLAS_OP_T`) and, for a full row-major GEMM `C = A @ B`, to compute the mathematically equivalent column-major product `C^T = B^T @ A^T` by swapping operand order, which is exactly what Section 10's fix does.

**Read it like this.** The two conventions are just two different formulas for turning a
`(i, j)` coordinate into a flat address — `i*ncols + j` versus `i + j*nrows` — and the
bytes never move. Feed a buffer to the wrong formula and every element still gets read,
just at the wrong coordinate.

That is precisely why the bug is silent: there is no invalid address to trap on, no
out-of-range index, no size mismatch. Both formulas map the same buffer onto the same
byte range. Only the meaning changes.

| Symbol | What it is |
|--------|------------|
| `(i, j)` | Logical coordinate — row `i`, column `j`, what the math means |
| row-major addr | `i * ncols + j` — C, NumPy, PyTorch default; walk a row, addresses go +1 |
| col-major addr | `i + j * nrows` — Fortran, cuBLAS default; walk a column, addresses go +1 |
| `lda` / `ldb` / `ldc` | Leading dimension = the stride between consecutive columns; `nrows` in col-major |
| `CUBLAS_OP_N` / `CUBLAS_OP_T` | Tell cuBLAS to read the operand as stored, or as its transpose |
| `C = A @ B` becomes `C^T = B^T @ A^T` | The identity the Section 10 fix exploits — swap operands, swap `M`/`N` |

**Walk one example.** The 2x3 matrix from the diagram above, `nrows=2`, `ncols=3`:

```
  logical A = | 1  2  3 |      flat buffer = [1, 2, 3, 4, 5, 6]
              | 4  5  6 |

  element (0,2) -- the value 3 -- under each formula:
    row-major : addr = 0*3 + 2       = 2   -> buffer[2] = 3   CORRECT
    col-major : addr = 0 + 2*2       = 4   -> buffer[4] = 5   WRONG element

  element (1,0) -- the value 4:
    row-major : addr = 1*3 + 0       = 3   -> buffer[3] = 4   CORRECT
    col-major : addr = 1 + 0*2       = 1   -> buffer[1] = 2   WRONG element

  full col-major reading of the same 6 bytes as a 2x3:
      | buf[0] buf[2] buf[4] |     | 1  3  5 |
      | buf[1] buf[3] buf[5] |  =  | 2  4  6 |   <- neither A nor A^T

  the same bytes read col-major with SWAPPED dimensions, as a 3x2:
      | buf[0] buf[3] |     | 1  4 |
      | buf[1] buf[4] |  =  | 2  5 |   <- exactly A^T, which the Section 10 fix uses
      | buf[2] buf[5] |     | 3  6 |

  agreement check across all 6 coordinates (row-major addr vs col-major addr):
    (0,0) -> 0 vs 0   AGREE       (1,0) -> 3 vs 1   differ
    (0,1) -> 1 vs 2   differ      (1,1) -> 4 vs 3   differ
    (0,2) -> 2 vs 4   differ      (1,2) -> 5 vs 5   AGREE

  2 of 6 coordinates agree; the other 4 are silently misread.
```

Only the first and last elements agree, because both formulas give address 0 and address 5
for them, so 4 of 6 values land at the wrong coordinate. That is why a wrapper
that "looks right" on a spot-check of `C[0][0]` still fails everywhere else, and
why Best Practice 2 insists on a correctness test against a known full result
rather than a single-element check.

---

## 6. How It Works — Detailed Mechanics

### cuBLAS: a Single-Precision GEMM Call

The canonical dense matmul call. `cublasSgemm` computes `C = alpha * op(A) * op(B) + beta * C`:

```cpp
#include <cublas_v2.h>
#include <cuda_runtime.h>

// C (m x n) = A (m x k) * B (k x n), all column-major, all in device memory.
void gemm_f32(cublasHandle_t handle,
              int m, int n, int k,
              const float* d_A, const float* d_B, float* d_C)
{
    const float alpha = 1.0f, beta = 0.0f;

    // lda/ldb/ldc are the *leading dimensions* -- the column-major stride,
    // i.e. the number of rows in the stored (column-major) matrix.
    cublasSgemm(handle,
                CUBLAS_OP_N, CUBLAS_OP_N,   // no transpose on either operand
                m, n, k,
                &alpha,
                d_A, m,                      // lda = m (rows of A)
                d_B, k,                      // ldb = k (rows of B)
                &beta,
                d_C, m);                     // ldc = m (rows of C)
}
```

**In plain terms.** `C = alpha * op(A) * op(B) + beta * C` says: "multiply these two
matrices, scale the answer, and blend it into whatever is already sitting in `C`."

The `beta * C` term is the part people miss. GEMM is deliberately an *accumulate*, not an
assign — that is what lets a strided-batched or split-K GEMM add partial results into the
same output buffer without a separate reduction kernel.

| Symbol | What it is |
|--------|------------|
| `m`, `n`, `k` | Output is `m x n`; `k` is the contracted (summed-over) inner dimension |
| `op(A)` | `A` as stored, or its transpose — chosen by the `CUBLAS_OP_N` / `CUBLAS_OP_T` flag |
| `alpha` | Scale applied to the product; `1.0f` means "use it as is" |
| `beta` | Scale applied to `C`'s **existing** contents; `0.0f` = overwrite, `1.0f` = accumulate |
| `lda`, `ldb`, `ldc` | Leading dimensions — column-major row counts, `m`, `k`, `m` here |
| FLOP count | `2 * m * n * k` — one multiply and one add per contracted term |

**Walk one example.** A small GEMM, so the accumulate semantics are visible:

```
  m = 2, n = 2, k = 3        alpha = 1.0,  beta = 0.0

  A (2x3) = | 1  2  3 |      B (3x2) = | 1  0 |
            | 4  5  6 |                | 0  1 |
                                       | 1  1 |

  C[0][0] = 1*1 + 2*0 + 3*1 = 4        C[0][1] = 1*0 + 2*1 + 3*1 = 5
  C[1][0] = 4*1 + 5*0 + 6*1 = 10       C[1][1] = 4*0 + 5*1 + 6*1 = 11

  C = | 4   5 |      FLOPs = 2 * 2 * 2 * 3 = 24
      |10  11 |

  now re-run the SAME call with beta = 1.0 and C left in place:
    C_new = 1.0 * (A@B) + 1.0 * C_old
          = | 4  5| + | 4  5| = | 8  10|
            |10 11|   |10 11|   |20  22|
  -- the product was ADDED, not assigned. That is beta doing its job.
```

Scale that FLOP formula to the shape used throughout this module:

```
  M = N = K = 4096
  FLOPs = 2 * 4096 * 4096 * 4096 = 137,438,953,472 = 137.44 GFLOP
```

137 GFLOP is the fixed cost of the math itself. Every performance number in this module
is that constant divided by a different achieved throughput — the work never changes,
only how fast the kernel gets through it.

`cublasSgemm` is fixed to FP32 in, FP32 out, FP32 accumulate. For mixed precision — FP16/BF16 inputs with FP32 accumulation, or INT8 inputs — reach for the more general `cublasGemmEx` (FP8 needs `cublasLtMatmul`, §4), which lets you specify input type, output type, and compute type independently and lets the library route through Tensor Cores when the shapes and types qualify:

```cpp
#include <cublas_v2.h>

// FP16 inputs, FP32 accumulation and output -- the standard mixed-precision
// training/inference GEMM shape. cublasGemmEx picks a Tensor-Core-eligible
// kernel automatically when m/n/k and the precisions qualify.
void gemm_mixed_precision(cublasHandle_t handle,
                           int m, int n, int k,
                           const __half* d_A, const __half* d_B, float* d_C)
{
    const float alpha = 1.0f, beta = 0.0f;

    cublasGemmEx(handle,
                 CUBLAS_OP_N, CUBLAS_OP_N,
                 m, n, k,
                 &alpha,
                 d_A, CUDA_R_16F, m,
                 d_B, CUDA_R_16F, k,
                 &beta,
                 d_C, CUDA_R_32F, m,
                 CUBLAS_COMPUTE_32F,          // accumulate in FP32
                 CUBLAS_GEMM_DEFAULT_TENSOR_OP); // let cuBLAS pick a TC kernel
}
```

`CUBLAS_GEMM_DEFAULT_TENSOR_OP` is the heuristic path: cuBLAS consults an internal table (shape, dtype, GPU architecture) built from its own tuning runs and picks the best-known kernel variant without you benchmarking anything yourself. See [tensor_cores_and_mixed_precision](../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md) for how the Tensor-Core instruction itself works once cuBLAS has selected this path.

### cuBLASLt: Fused Epilogue GEMM

Classic cuBLAS computes a GEMM and stops; a real DL layer usually wants `matmul + bias + activation` fused into one kernel launch so the bias/activation never costs a second round-trip to HBM. `cuBLASLt` exposes exactly this via an epilogue descriptor:

```cpp
#include <cublasLt.h>

// Configure a GEMM whose epilogue fuses in a bias add and a ReLU --
// avoids launching two extra kernels (bias-add, relu) that would each
// re-read/re-write the full output tensor from/to HBM.
void configure_fused_gemm_epilogue(cublasLtMatmulDesc_t matmulDesc,
                                    const void* d_bias)
{
    cublasLtEpilogue_t epilogue = CUBLASLT_EPILOGUE_RELU_BIAS;
    cublasLtMatmulDescSetAttribute(matmulDesc,
                                   CUBLASLT_MATMUL_DESC_EPILOGUE,
                                   &epilogue, sizeof(epilogue));
    cublasLtMatmulDescSetAttribute(matmulDesc,
                                   CUBLASLT_MATMUL_DESC_BIAS_POINTER,
                                   &d_bias, sizeof(d_bias));
}
```

This is the library ecosystem's own answer to "fusion is the only lever" — cuBLASLt exists precisely because plain cuBLAS plus two separate elementwise kernels was leaving HBM bandwidth on the table for the extremely common `matmul -> bias -> activation` pattern.

### cuDNN: a Convolution Call, With Algorithm Autotuning

cuDNN's API separates "describe the problem" from "pick and run an execution plan" — the same convolution shape can be executed by several different underlying engines (implicit GEMM, implicit precomputed GEMM, FFT-based, Winograd), and cuDNN either picks one via a heuristic or builds every candidate and times them so you can cache the winner. You describe the problem as a **graph** of tensors and operations, which is also what lets cuDNN fuse a convolution with its epilogue instead of only ever running one op:

```cpp
#include <cudnn_frontend.h>
namespace fe = cudnn_frontend;

// Describe conv-fprop as a graph: FP16 tensors, FP32 accumulation.
fe::graph::Graph build_conv_graph(cudnnHandle_t handle,
                                  int64_t n, int64_t c, int64_t h, int64_t w,
                                  int64_t k, int64_t r, int64_t s)
{
    fe::graph::Graph graph;
    graph.set_io_data_type(fe::DataType_t::HALF)
         .set_compute_data_type(fe::DataType_t::FLOAT);

    auto X = graph.tensor(fe::graph::Tensor_attributes()
                              .set_name("image")
                              .set_dim({n, c, h, w})
                              .set_stride({c * h * w, 1, c * w, c}));   // NHWC
    auto W = graph.tensor(fe::graph::Tensor_attributes()
                              .set_name("filter")
                              .set_dim({k, c, r, s})
                              .set_stride({c * r * s, 1, c * s, c}));

    auto conv_opts = fe::graph::Conv_fprop_attributes()
                         .set_padding({0, 0}).set_stride({1, 1}).set_dilation({1, 1});
    auto Y = graph.conv_fprop(X, W, conv_opts);
    Y->set_output(true);

    graph.validate();
    graph.build_operation_graph(handle);

    // HeurMode_t::A is the cheap heuristic: cuDNN ranks candidate engines from
    // its own tuning tables without running anything. This is the DNN-primitive
    // analogue of cuBLAS's kernel-selection heuristic.
    graph.create_execution_plans({fe::HeurMode_t::A});
    graph.check_support();
    graph.build_plans();                       // builds the top-ranked plan only
    return graph;
}
```

Executing it is a variant pack — a map from each tensor's uid to its device pointer — plus a workspace:

```cpp
std::unordered_map<int64_t, void*> variant_pack = {
    {X->get_uid(), d_x}, {W->get_uid(), d_w}, {Y->get_uid(), d_y}};

int64_t workspace_size = 0;
graph.get_workspace_size(workspace_size);
graph.execute(handle, variant_pack, d_workspace);
```

`build_plans()` with the default policy compiles only the heuristic's first choice. The explicit-search path is `build_plans(fe::BuildPlanPolicy_t::ALL)`, which compiles *every* candidate plan so you can time them yourself with `execute_plan_at_index(handle, variant_pack, workspace, i)` and cache the winning index — this is the mechanism `torch.backends.cudnn.benchmark = True` triggers underneath a PyTorch `nn.Conv2d` call. The heuristic path is far cheaper to set up and occasionally slower at runtime than the benchmarked winner.

```mermaid
sequenceDiagram
    participant App as App / PyTorch
    participant cuDNN as cuDNN graph
    participant Gemm as Implicit GEMM
    participant Fft as FFT-based
    participant Wino as Winograd

    App->>cuDNN: build_plans(ALL) for this shape
    cuDNN->>Gemm: time plan
    Gemm-->>cuDNN: 0.41 ms
    cuDNN->>Fft: time plan
    Fft-->>cuDNN: 0.38 ms
    cuDNN->>Wino: time plan
    Wino-->>cuDNN: 0.52 ms
    cuDNN-->>App: winner index -- FFT-based
    App->>cuDNN: graph.execute(variant_pack)
    Note over App,cuDNN: Reuses the cached plan index -- no re-search
```

This is why the first call on a new shape is measurably slower than every call after it — the benchmarked winner gets cached, and only the first iteration pays the search cost across all candidate algorithms.

**Put simply.** The search costs you the sum of every candidate's runtime, once; it pays
you back the difference between the winner and whatever you would otherwise have picked,
on every call. Break-even is one divided by the other.

This also explains why `torch.backends.cudnn.benchmark = True` is right for a training
loop and wrong for a server with constantly-changing input shapes: the numerator is paid
per *distinct shape*, so a workload that never repeats a shape pays the search forever
and never collects.

| Symbol | What it is |
|--------|------------|
| candidates | The algorithms cuDNN times — implicit GEMM, FFT-based, Winograd here |
| search cost | Sum of all candidates' runtimes; paid once per distinct shape, then cached |
| winner | Fastest candidate — `0.38 ms` (FFT-based) in the trace above |
| per-call saving | Winner time subtracted from the algorithm you'd have shipped blind |
| break-even | `search cost / per-call saving` — iterations before the search turns profitable |
| `benchmark = True` | PyTorch's switch from the heuristic API to this timed search |

**Walk one example.** The three measured candidates from the sequence diagram:

```
  implicit GEMM : 0.41 ms
  FFT-based     : 0.38 ms   <- winner
  Winograd      : 0.52 ms

  search cost = 0.41 + 0.38 + 0.52 = 1.31 ms   (paid once, per shape)

  case 1 -- you would have guessed implicit GEMM (a reasonable default):
    per-call saving = 0.41 - 0.38 = 0.03 ms
    break-even      = 1.31 / 0.03 = 44 iterations

  case 2 -- you would have guessed Winograd (a bad default for this shape):
    per-call saving = 0.52 - 0.38 = 0.14 ms
    break-even      = 1.31 / 0.14 = 9.4 -> 10 iterations
```

44 iterations is trivial for a training loop that runs thousands of steps at a fixed shape,
and ruinous for a request-per-shape inference server. The narrower the spread between
candidates, the longer the search takes to repay — which is the quantitative form of the
Section 10 warning about benchmarking without a warmup.

### CUTLASS: Assembling a Custom GEMM From Tuned Building Blocks

CUTLASS does not give you one function to call — it gives you template building blocks (thread-block tile, warp tile, epilogue) you compose at compile time. This is the "near-cuBLAS performance, but customizable" middle ground:

```cpp
#include <cutlass/gemm/device/gemm.h>

// A CUTLASS GEMM instantiation: FP16 inputs, FP32 accumulation, targeting
// Tensor Cores via the Ampere-optimized tile-size/pipeline-stage defaults.
// Compare to cublasGemmEx above: same math, but every tiling/pipelining
// choice is now a compile-time template parameter you control.
using Gemm = cutlass::gemm::device::Gemm<
    cutlass::half_t, cutlass::layout::RowMajor,      // A: FP16, row-major
    cutlass::half_t, cutlass::layout::RowMajor,      // B: FP16, row-major
    float,           cutlass::layout::RowMajor,      // C: FP32, row-major
    float,                                            // accumulator type
    cutlass::arch::OpClassTensorOp,                   // use Tensor Cores
    cutlass::arch::Sm80                               // Ampere target
>;

void run_cutlass_gemm(int M, int N, int K,
                       cutlass::half_t const* A, cutlass::half_t const* B,
                       float* C)
{
    Gemm gemm_op;
    typename Gemm::Arguments args{
        {M, N, K},
        {A, K}, {B, N}, {C, N}, {C, N},
        {1.0f, 0.0f}   // alpha, beta
    };
    gemm_op(args);
}
```

Note CUTLASS accepts **row-major** layouts directly as a template parameter (`cutlass::layout::RowMajor`) — this is the crucial difference from raw cuBLAS, which is hard-wired to column-major and forces you to reason about the transpose manually (Section 5's gotcha). CUTLASS reaches *near*-cuBLAS performance, not always identical, because cuBLAS's closed-source heuristics have been tuned against a broader internal benchmark set across more shape/architecture combinations than any one CUTLASS instantiation typically covers — but for a fused or non-standard op cuBLAS's fixed API can't express, CUTLASS is the standard way to get 90-95%-of-peak performance without hand-writing a tiled kernel from zero.

The `device::Gemm` form above is the original, still-supported 2.x entry point and the clearest way to see what a CUTLASS instantiation *is*. New kernels — and everything targeting Hopper `Sm90` or Blackwell `Sm100`/`Sm120` — are written against the 3.x interface instead: you build a mainloop and an epilogue with `CollectiveBuilder`, compose them into a `kernel::GemmUniversal`, and wrap that in `device::GemmUniversalAdapter`, which is the common device-level entry point for both generations. The tile and pipeline descriptions there are expressed in **CuTe** layout algebra rather than the 2.x fixed template parameters. CUTLASS 4.x additionally ships the **CuTe DSL**, a Python-native front end for authoring the same kernels without a C++ template instantiation at all.

```mermaid
xychart-beta
    title "GEMM throughput vs peak FLOP/s (4096x4096x4096, same GPU)"
    x-axis ["Naive hand-kernel", "CUTLASS (tuned)", "cuBLAS"]
    y-axis "Percent of peak FLOP/s" 0 --> 100
    bar [5, 93, 97]
```

The naive kernel from Section 10 lands around 5% of peak because it has no tiling or reuse; a tuned CUTLASS instantiation closes most of that gap through the same tiling/pipelining building blocks cuBLAS uses internally, and cuBLAS itself sits a few percent higher still thanks to a broader internal autotuning sweep.

**What the formula is telling you.** "Percent of peak" is not a grade — it is a
wall-clock multiplier. Divide the fixed 137.44 GFLOP by the throughput each bar
represents and the abstract percentages turn into milliseconds you can feel.

The interesting part is where the gap sits. The 4-point spread between CUTLASS and cuBLAS
costs almost nothing; the 88-point spread between naive and CUTLASS costs almost
everything. Chasing the wrong one of those two is the mistake this whole module is about.

| Symbol | What it is |
|--------|------------|
| peak FLOP/s | Hardware ceiling — A100 FP32 non-Tensor-Core, `19.5 TFLOP/s` |
| percent of peak | Achieved throughput as a fraction of that ceiling; the chart's bars |
| achieved = peak x pct | Actual delivered throughput in FLOP/s |
| time = FLOPs / achieved | Wall-clock for the GEMM; the only number a user notices |
| `137.44 GFLOP` | The fixed work, `2*4096^3` — identical for all three bars |

**Walk one example.** The same GEMM under all three bars, on a 19.5 TFLOP/s FP32 ceiling:

```
  work = 137.44 GFLOP  (constant across all three rows)

  naive hand-kernel   5% ->  0.975 TFLOP/s -> 137.44e9 / 0.975e12 = 140.96 ms
  CUTLASS (tuned)    93% -> 18.135 TFLOP/s -> 137.44e9 / 18.135e12 =  7.58 ms
  cuBLAS             97% -> 18.915 TFLOP/s -> 137.44e9 / 18.915e12 =  7.27 ms

  naive vs cuBLAS  : 140.96 / 7.27 = 19.4x slower
  CUTLASS vs cuBLAS:   7.58 / 7.27 =  1.04x slower  (0.31 ms, 4% behind)
```

19.4x versus 1.04x is the entire library-vs-custom argument in two numbers. Weeks of
hand-tuning to move from naive to CUTLASS buys you 133 ms per call; the remaining
0.31 ms to reach cuBLAS is what closed-source, per-architecture autotuning buys — and it
is not worth reproducing.

### GEMM Work Decomposition: Data-Parallel, Split-K, and Stream-K

A tiled GEMM normally gives each CTA one `BM x BN` output tile and the whole K loop for it
(data-parallel). That leaves the GPU under-filled whenever the tile count is small or not a
multiple of the SM count, the tail effect covered in
[occupancy_and_launch_configuration §6.6](../occupancy_and_launch_configuration/occupancy_and_launch_configuration.md).
GEMM libraries attack it by splitting the K dimension as well.

Worked example: `M = N = 1024`, `K = 8192`, FP16, 128x128 tiles, `BK = 64`, on an H100 SXM
with 132 SMs. There are `8 x 8 = 64` output tiles, each with `8192 / 64 = 128` K-iterations,
so 8,192 MAC-iterations of work in total.

```
Data-parallel   64 CTAs, 128 iters each      SMs busy: 64 / 132 = 48%
  SM 0..63   [################################ tile i, k 0..127 ]
  SM 64..131 [ idle ............................................ ]

Split-K = 2     128 CTAs, 64 iters each      SMs busy: 128 / 132 = 97%
  SM 0..127  [################ tile i, half of K ]
  SM 128..131[ idle ]                        + partial-sum reduction

Stream-K        132 CTAs, 62-63 iters each   SMs busy: 132 / 132 = 100%
  SM 0       [ tile 0, k 0..62 ]
  SM 1       [ tile 0, k 63..125 ]
  SM 2       [ tile 0, k 126..127 ][ tile 1, k 0..60 ]  ... each CTA walks a
             contiguous run of 62 or 63 (8192 / 132 = 62.06) iterations across tile edges
```

<!-- clip stream-k-spreads-the-k-loop-over-idle-sms -->

Data-parallel finishes in 128 iteration-times with 52% of the chip idle. Split-K = 2
finishes in 64 iteration-times plus a reduction. Stream-K finishes in 63 iteration-times
plus a small fix-up, with every SM busy.

| Scheme | How work is cut | Cost it adds | Library knob |
|--------|-----------------|--------------|--------------|
| Data-parallel | One CTA per output tile, full K | Tail effect when `tiles mod SMs` is small or tiles < SMs | Default everywhere |
| Split-K (serial) | `S` CTAs per tile, each a `K/S` slice; partials accumulated into C in turn through a semaphore | Serialized accumulation; `S x` more C traffic | cuBLASLt `CUBLASLT_MATMUL_ALGO_CONFIG_SPLITK_NUM` with `CUBLASLT_REDUCTION_SCHEME_INPLACE` |
| Split-K (parallel) | Same split, partials written to a workspace, then a separate reduction kernel | Workspace of `S x M x N` accumulators, a second kernel | CUTLASS 2.x `GemmSplitKParallel`; cuBLASLt `CUBLASLT_REDUCTION_SCHEME_OUTPUT_TYPE` / `COMPUTE_TYPE` |
| Stream-K | A persistent grid of about one CTA per SM; the total MAC-iteration count is divided evenly, so a CTA may start or finish mid-tile | CTAs sharing a tile exchange partials through a global workspace and flags (the "fix-up") | CUTLASS 3.x `cutlass::gemm::StreamKScheduler`, `DecompositionMode::{Heuristic, DataParallel, SplitK, StreamK}` |

Stream-K is from Osama, Merrill, Cecka, Garland and Owens, "Stream-K: Work-centric
Parallel Decomposition for Dense Matrix-Matrix Multiplication on the GPU" (arXiv
2301.03598, 2023). Its result was that one tile configuration per precision, with
Stream-K decomposition, gave higher and more consistent performance across 32,824 GEMM
shapes than CUTLASS and cuBLAS with their per-shape kernel-selection heuristics. The
paper also describes a hybrid, and CUTLASS 3.x's `Heuristic` decomposition mode works
the same way: tiles that fill complete waves run data-parallel, and only the leftover
tiles of the last wave are cut Stream-K style, so the fix-up cost is paid only where the
tail would otherwise leave SMs idle.

When splitting K hurts: the reduction adds `(S - 1) x M x N` extra accumulator reads
and writes, so a large square GEMM that already has many full waves only loses
bandwidth; and parallel partial sums change the FP32 summation order, so results can
differ in the last bits from the data-parallel kernel (see
[debugging_correctness_and_numerics](../debugging_correctness_and_numerics/debugging_correctness_and_numerics.md)).
Split-K pays off for small `M x N` with large K, the shape of LLM decode GEMMs
(batch 1-32 rows against a 4096-14336-wide weight).

### Thrust: STL-Shaped Parallel Algorithms

Thrust is for parallel *algorithms* (sort, reduce, transform, scan), not dense math — it complements cuBLAS/cuDNN rather than competing with them:

```cpp
#include <thrust/device_vector.h>
#include <thrust/reduce.h>
#include <thrust/sort.h>
#include <thrust/transform.h>
#include <thrust/functional.h>

void thrust_example(int n)
{
    thrust::device_vector<float> d_x(n), d_y(n);
    // ... fill d_x, d_y ...

    // Elementwise transform: y = x * 2.0f, dispatched as a fused kernel --
    // no manual grid/block launch config needed.
    thrust::transform(d_x.begin(), d_x.end(), d_y.begin(),
                       [] __device__ (float v) { return v * 2.0f; });

    // Parallel reduction -- internally a CUB BlockReduce-based kernel.
    float total = thrust::reduce(d_y.begin(), d_y.end(), 0.0f, thrust::plus<float>());

    // Parallel sort -- a radix or merge sort chosen by Thrust's dispatch layer.
    thrust::sort(d_y.begin(), d_y.end());
}
```

See [parallel_patterns_reduction_scan_histogram](../parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md) for the manual reduction ladder Thrust's `reduce` and CUB's `BlockReduce` are built from — understanding that ladder is what tells you when Thrust's generic dispatch is fast enough versus when a hand-tuned reduction (e.g. warp-shuffle-only, no shared memory) still wins for a specific, hot, fixed-size case.

### CUB: the Block-Level Primitive Underneath Thrust and Custom Kernels

CUB is what you reach for when you're already inside a hand-written `__global__` kernel and need one fast, correct cooperative primitive as a *component* — not a whole-array algorithm the way Thrust provides:

```cpp
#include <cub/cub.cuh>

// Inside a custom fused kernel: reduce 256 values held one-per-thread
// down to a single per-block sum, without hand-writing the shared-memory
// reduction ladder yourself. This is the exact primitive both Thrust's
// reduce() and cuDNN's own kernels build on internally.
__global__ void fusedKernelWithBlockReduce(const float* input, float* output)
{
    typedef cub::BlockReduce<float, 256> BlockReduceT;
    __shared__ typename BlockReduceT::TempStorage tempStorage;

    float threadVal = input[blockIdx.x * 256 + threadIdx.x];
    float blockSum = BlockReduceT(tempStorage).Sum(threadVal);

    if (threadIdx.x == 0) {
        output[blockIdx.x] = blockSum;   // one write per block, not per thread
    }
}
```

Choosing CUB over Thrust here is a deliberate step down in abstraction level: Thrust's `reduce()` operates on an entire `device_vector` and launches its own kernel, while `cub::BlockReduce` is a *building block* you compose inside a kernel you're already writing — exactly the situation a fused custom kernel (Section 3's "fusion is the only lever" case) is in.

### Python: CuPy Wrapping cuBLAS and cuDNN Directly

CuPy gives NumPy-shaped syntax that calls cuBLAS (and, for DNN-shaped ops, cuDNN) under the hood — it is a front door, not a competing implementation:

```python
import cupy as cp

# cupy.dot / cupy.matmul dispatch straight into cuBLAS's GEMM --
# no Python-level matmul loop exists anywhere in this call path.
a = cp.random.rand(4096, 4096, dtype=cp.float32)
b = cp.random.rand(4096, 4096, dtype=cp.float32)
c = cp.dot(a, b)          # -> cublasSgemm under the hood

# cupy.linalg.* routes to cuSOLVER (built on top of cuBLAS) for
# factorizations -- again, no reimplementation inside CuPy itself.
u, s, vt = cp.linalg.svd(a)

# cupyx.scipy provides cuDNN-adjacent primitives for signal/convolution
# workloads that mirror cuDNN's op set at the array-API level.
from cupyx.scipy.signal import fftconvolve
result = fftconvolve(a, b[:64, :64], mode="same")   # -> cuFFT-backed
```

### Python: PyTorch Dispatching to cuDNN/cuBLAS/CUTLASS

The same dispatch happens one layer further from the metal in PyTorch — `torch.matmul` and `nn.Conv2d` never contain a matmul or convolution loop in Python or even in PyTorch's own C++; they trace through ATen's dispatcher to the library stack:

```python
import torch

x = torch.randn(4096, 4096, device="cuda", dtype=torch.float16)
w = torch.randn(4096, 4096, device="cuda", dtype=torch.float16)

# torch.matmul on CUDA tensors dispatches through ATen to cuBLASLt
# (or a CUTLASS-based kernel for some shapes/dtypes) -- never a
# hand-rolled Python or even C++ loop.
y = torch.matmul(x, w)

conv = torch.nn.Conv2d(64, 128, kernel_size=3, padding=1).cuda().half()
inp = torch.randn(8, 64, 224, 224, device="cuda", dtype=torch.float16)

# nn.Conv2d.forward dispatches to cuDNN's convolution algorithm selector,
# which itself autotunes across several algorithms (implicit GEMM, FFT-
# based, Winograd) when torch.backends.cudnn.benchmark = True.
torch.backends.cudnn.benchmark = True
out = conv(inp)
```

Setting `torch.backends.cudnn.benchmark = True` is the Python-visible knob for cuDNN's autotuning: on the first call with a given input shape, cuDNN times several candidate algorithms and caches the fastest — which is why the *first* iteration of a training loop is measurably slower than the steady-state iterations that reuse the cached choice. See [python_gpu_ecosystem](../python_gpu_ecosystem/python_gpu_ecosystem.md) for the full CuPy/Numba/PyTorch-extension picture, and [triton_and_kernel_dsls](../triton_and_kernel_dsls/triton_and_kernel_dsls.md) for what you reach for when *none* of cuBLAS/cuDNN/CUTLASS covers the fused op you need and hand-writing raw CUDA C++ is more effort than the fusion is worth.

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    CALL(["torch.matmul(x,w)"]) --> ATEN{"ATen dispatcher<br/>(device, dtype, op)"}
    ATEN -->|"dense GEMM,<br/>fp16/bf16"| CUBLASLT("cuBLASLt kernel")
    ATEN -->|"fused<br/>epilogue"| CUTLASS_K("CUTLASS-based<br/>kernel")
    ATEN -->|"conv/RNN/<br/>attention op"| CUDNN_K("cuDNN kernel<br/>(autotuned)")
    CUBLASLT --> SM(["SM execution"])
    CUTLASS_K --> SM
    CUDNN_K --> SM

    class CALL io
    class ATEN mathOp
    class CUBLASLT,CUDNN_K base
    class CUTLASS_K req
    class SM train
```

No matmul or convolution loop lives anywhere between the Python call and the library kernel — ATen's dispatcher is purely a routing layer keyed on device, dtype, and op shape.

---

## 7. Real-World Examples

- **PyTorch's ATen backend** dispatches `torch.matmul`/`torch.mm`/`torch.addmm` to cuBLAS or cuBLASLt depending on shape and dtype, and `nn.Conv2d`/`nn.LSTM`/`nn.MultiheadAttention` to cuDNN — the vast majority of a training step's GPU time is spent inside these two libraries, not in any PyTorch-authored kernel.
- **NVIDIA's TensorRT-LLM**, and the open-source serving engines built alongside it (vLLM, SGLang), build their fused transformer-layer kernels (fused attention, fused GEMM+bias+activation, low-precision quantized matmul) directly on CUTLASS templates, choosing it specifically because cuBLAS's fixed API can't express the custom epilogues these inference-optimized kernels need.
- **FlashAttention** is the canonical "beat the library via fusion" case study: naive attention is three separate near-optimal library calls (QK^T matmul, softmax, attention-weights times V matmul) that round-trip the full attention-score matrix through HBM twice; FlashAttention fuses all three into one kernel using online softmax, trading a library call's near-peak-per-op performance for eliminating the HBM round-trips entirely.
- **RAPIDS cuDF** (GPU dataframes) builds its groupby/sort/join operations on Thrust and CUB primitives rather than hand-written kernels for every operator, because the algorithmic building blocks (radix sort, segmented reduce) are exactly what Thrust/CUB already provide.
- **JAX/XLA** compiles `jnp.dot`/`jax.lax.conv` down to the same cuBLAS/cuDNN calls via XLA's CUDA backend — the framework differs, but the library floor is identical to PyTorch's.
- **cuFFT** underpins GPU-accelerated signal-processing pipelines (radio astronomy, medical imaging reconstruction) and is also one implementation path cuDNN can choose internally for large-kernel convolutions (FFT-based convolution), selected automatically when the autotuner finds it faster than implicit-GEMM convolution for a given shape.

---

## 8. Tradeoffs

| Approach | Time to working code | Peak performance reachable | Flexibility | Best for |
|----------|----------------------|------------------------------|-------------|----------|
| cuBLAS / cuDNN (fixed API) | Minutes (one function call) | Few % off theoretical peak, per-op | Low — fixed op signatures only | The overwhelming default: any standard dense matmul, conv, RNN |
| cuBLASLt | Hours (descriptor/epilogue setup) | Same as cuBLAS, plus fused epilogue savings | Medium — configurable epilogue, precision, layout | GEMM + bias + activation + quantization fusion without hand-written kernels |
| CUTLASS | Days (template instantiation, tuning) | Near-cuBLAS (typically 90-98%) | High — custom tile/epilogue/dtype composition | Fused or non-standard GEMM/conv the fixed APIs can't express |
| Hand-written custom kernel | Weeks | Can exceed library-composed pipelines only via fusion; rarely beats a single library op in isolation | Maximum | Fusing multiple ops to eliminate HBM round-trips (FlashAttention-style) |

| Library | Scope | Autotuned? | Precision range |
|---------|-------|-----------|------------------|
| cuBLAS | Dense BLAS L1-L3 | Heuristic table, some runtime search via cuBLASLt | FP64/FP32/FP16/BF16/TF32/INT8 (GemmEx paths), FP8 and FP4 only through cuBLASLt |
| cuDNN | Convolution, RNN, normalization, fused attention | Yes — algorithm search via `benchmark`-style APIs | FP32/FP16/BF16/TF32/INT8 |
| CUTLASS | GEMM/conv building blocks | Manual — you choose the tile config, or sweep it yourself | Same range as the underlying Tensor-Core generation supports |

---

## 9. When to Use / When NOT to Use

### The Library-vs-Custom-Kernel Decision

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START(["New GPU op<br/>to implement"]) --> Q1{"Library already<br/>covers this op?"}
    Q1 -->|"yes, standard<br/>GEMM/conv/FFT"| LIB("Call cuBLAS<br/>or cuDNN")
    Q1 -->|"no"| Q2{"Need to fuse ops,<br/>avoid HBM<br/>round-trips?"}
    Q2 -->|"no, just a<br/>non-standard op"| CUTLASS_N("Compose via<br/>CUTLASS templates")
    Q2 -->|"yes"| CUSTOM("Write fused<br/>custom kernel")
    CUSTOM --> CHECK["Profile first --<br/>confirm bottleneck<br/>really is HBM"]

    class START io
    class Q1,Q2 mathOp
    class LIB base
    class CUTLASS_N req
    class CUSTOM train
    class CHECK mathOp
```

The decision collapses to two questions in sequence: does a fixed-API library already solve this op, and — only if not — is the real motivation to eliminate an HBM round-trip between two or more ops, which is the one case a custom kernel can actually win.

**Use cuBLAS/cuDNN directly (the default) when:**
- The operation is a standard dense GEMM, GEMV, convolution, pooling, or RNN cell with no unusual fusion requirement.
- You want the lowest engineering effort and the library's own autotuning/heuristics to pick the fastest known kernel for your shape and architecture.

**Reach for cuBLASLt specifically when:**
- You need a GEMM with a fused epilogue (bias, activation, quantization scale/clamp) and don't want to pay for a separate elementwise kernel launch and its extra HBM round-trip.

**Reach for CUTLASS when:**
- cuBLAS/cuDNN's fixed API cannot express the op you need (a custom epilogue, an unusual quantization scheme, a non-standard data layout) but you still want near-library performance instead of a from-scratch kernel.
- You are building a reusable, source-level-customizable GEMM/conv component for a framework or inference engine (this is exactly why TensorRT-LLM, vLLM and SGLang chose it).

**Write a fully custom kernel only when:**
- You can fuse two or more operations that would otherwise round-trip an intermediate tensor through HBM, and the fusion's bandwidth savings measurably outweigh the engineering cost — the FlashAttention case.
- No existing library or CUTLASS composition covers the operation at all (rare, but occurs for genuinely novel numerical algorithms).

**Do NOT write a custom kernel when:**
- The operation is already a single, standard, unfused dense op — you will spend weeks reaching what cuBLAS/cuDNN already give you in one call.
- You haven't profiled to confirm the bottleneck is actually HBM round-trips between separate library calls, rather than something else (launch overhead, host-side sync, an unrelated CPU bottleneck) — see [profiling_and_performance_analysis](../profiling_and_performance_analysis/profiling_and_performance_analysis.md) before committing to a fusion rewrite.

---

## 10. Common Pitfalls

- **BROKEN: hand-writing a naive GEMM and expecting it to compete with `cublasSgemm`.**

```cpp
// BROKEN -- one thread per output element, straight from global memory,
// no tiling, no register blocking. This is the textbook "first GEMM"
// every CUDA course teaches, and it is NOT production code.
__global__ void naiveGemm(const float* A, const float* B, float* C,
                           int M, int N, int K)
{
    int row = blockIdx.y * blockDim.y + threadIdx.y;
    int col = blockIdx.x * blockDim.x + threadIdx.x;
    if (row < M && col < N) {
        float acc = 0.0f;
        for (int k = 0; k < K; ++k) {
            acc += A[row * K + k] * B[k * N + col];   // uncoalesced B access
        }
        C[row * N + col] = acc;
    }
}
```

  On a 4096x4096x4096 FP32 GEMM, this kernel measures around **5% of the GPU's peak FLOP/s** — every thread re-reads its full row/column of `A`/`B` from global memory with no reuse, and the `B` access pattern (`B[k * N + col]`) is not coalesced across the warp's threads for a fixed `k`. Weeks of hand-tuning (shared-memory tiling, register blocking, double buffering) could close most of that gap — cuBLAS has already done exactly that tuning, per architecture, for every common shape:

```cpp
// FIX -- one call, already within a few percent of peak on this exact GPU
// and shape, because cuBLAS has done the tiling/pipelining/TC-dispatch
// tuning this naive kernel would otherwise take weeks to approximate.
cublasSgemm(handle, CUBLAS_OP_N, CUBLAS_OP_N,
            M, N, K, &alpha, d_A, M, d_B, K, &beta, d_C, M);
```

  **What it means.** The naive kernel is slow for one countable reason: it reads each
  input element thousands of times instead of once. Arithmetic intensity — FLOPs earned
  per byte fetched — is the number that makes "no reuse" concrete.

  Tiling does not make the arithmetic faster. It makes each fetched byte serve more
  multiply-adds before being discarded, which is the only thing that moves a kernel off
  the memory roof and onto the compute roof.

| Symbol | What it is |
|--------|------------|
| `M`, `N`, `K` | GEMM dimensions; `4096` each in this example |
| naive bytes read | `M*N*K*2*4` — every one of the `M*N` threads reads `K` elements of A and `K` of B |
| ideal bytes | `(M*K + K*N + M*N)*4` — each input read once, each output written once |
| amplification | Naive bytes divided by ideal bytes; the reuse the kernel throws away |
| AI (intensity) | FLOPs divided by bytes moved; low = memory-bound, high = compute-bound |
| HBM bandwidth | A100 ceiling, `1555 GB/s` — the divisor that turns bytes into time |

  **Walk one example.** The 4096-cubed FP32 GEMM this pitfall measures:

```
  naive traffic:
    threads = M*N = 4096 x 4096 = 16,777,216
    each reads K of A + K of B  = 2 x 4096 = 8192 elements
    bytes = 16,777,216 x 8192 x 4 B = 549.76 GB

  ideal traffic (read each input once, write each output once):
    (4096x4096 + 4096x4096 + 4096x4096) x 4 B = 201.33 MB

  amplification = 549.76 GB / 201.33 MB = 2,731x more bytes than necessary

  arithmetic intensity:
    naive = 137.44 GFLOP / 549.76 GB  =   0.25 FLOP/byte
    ideal = 137.44 GFLOP / 201.33 MB  = 682.67 FLOP/byte
```

  Now check that this actually explains the 5% figure:

```
  time from bandwidth alone = 549.76 GB / 1555 GB/s = 353.5 ms
  implied throughput        = 137.44 GFLOP / 353.5 ms = 0.389 TFLOP/s
  as percent of 19.5 TFLOP/s peak                     = 2.0%
```

  The pure no-cache model predicts 2%, and the kernel measures about 5% — the gap is
  the L2 cache catching part of the reuse the source code failed to express. Even
  crediting the cache with more than doubling the effective bandwidth, the kernel is
  nowhere near compute-bound. At 0.25 FLOP/byte it is pinned to the memory roof, and no
  amount of arithmetic tweaking moves it; only reuse does.

  The lesson generalizes past GEMM: before writing *any* CUDA kernel for a standard dense math operation, check whether cuBLAS/cuDNN/cuFFT/cuSPARSE already implements it — the naive-to-tuned gap is rarely closable by incremental hand-tuning in less time than the library call takes to try first.

- **BROKEN: row-major data fed to cuBLAS with no transpose adjustment, producing a silently wrong result.**

```cpp
// BROKEN -- A and B are ordinary row-major C arrays (or row-major PyTorch/
// NumPy tensors handed off via a raw pointer). cublasSgemm interprets that
// same flat buffer as COLUMN-MAJOR by default -- no error, no crash. For
// square matrices the caller reads back B * A instead of A * B. For other
// shapes the elements of A and B are reshuffled and C is no known product.
cublasSgemm(handle, CUBLAS_OP_N, CUBLAS_OP_N,
            M, N, K, &alpha,
            d_A_rowmajor, M,      // rows of A read as if they were columns
            d_B_rowmajor, K,      // the same for B
            &beta, d_C, M);       // C is written column-major too
```

  The numbers have the right shape and a plausible size, and nothing crashes, which is exactly what makes it dangerous in a training loop that "converges" on subtly wrong gradients.

```cpp
// FIX -- exploit the identity C = A @ B  <=>  C^T = B^T @ A^T. Since a
// row-major MxN matrix IS byte-identical to its own transpose stored
// column-major, computing "C^T = B^T @ A^T" in cuBLAS's column-major
// convention, with operand order swapped, produces exactly the row-major
// C = A @ B result the caller actually wanted -- no data movement, no
// transpose kernel, just swapped arguments and dimensions.
cublasSgemm(handle, CUBLAS_OP_N, CUBLAS_OP_N,
            N, M, K, &alpha,
            d_B_rowmajor, N,      // swapped: B first
            d_A_rowmajor, K,      // swapped: A second
            &beta, d_C, N);       // C, read back as row-major, is now correct
```

  This "swap the operands, swap the dimensions" trick is the standard idiom for calling cuBLAS from any row-major caller (C++ with row-major storage, or wrapping cuBLAS underneath a NumPy/PyTorch-shaped API) without ever materializing an explicit transpose.

- **Benchmarking cuDNN or cuBLASLt without a warmup iteration.** Both libraries can autotune on first use for a given shape (cuDNN's algorithm search, cuBLASLt's heuristic-vs-search selection) — timing the very first call measures the autotuning cost, not steady-state kernel performance; always discard the first few iterations before recording a benchmark number.
- **Assuming CUTLASS will automatically match cuBLAS's performance.** A naive CUTLASS instantiation with default tile parameters can underperform cuBLAS meaningfully; CUTLASS gives you the tuning *knobs* (tile size, pipeline stages, swizzle pattern), not a pre-tuned result — you still need to sweep or profile-guide those parameters for your target shape and architecture.
- **Chaining three separate library calls for attention and being surprised it's slow.** `matmul -> softmax kernel -> matmul` is three near-optimal individual operations connected by two full round-trips of the attention-score matrix through HBM; profiling this pipeline in isolation (each op looks "fast") hides the aggregate bandwidth cost that a fused kernel (FlashAttention) eliminates entirely — see [tensor_cores_and_mixed_precision](../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md) for the precision side of that same kernel.
- **Forgetting that cuSPARSE only pays off past a sparsity threshold.** Below roughly 90-95% sparsity (workload-dependent), cuSPARSE's sparse-matrix kernels can be *slower* than just running the equivalent dense cuBLAS GEMM, because sparse formats trade extra indexing overhead for skipped multiplications — profile before assuming "sparse" implies "faster."

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `cuBLAS` (`cublas_v2.h`) | Dense BLAS L1/L2/L3 | Column-major; `cublasSgemm`/`cublasGemmEx`; link `-lcublas` |
| cuBLAS FP64 emulation | DGEMM/ZGEMM on integer Tensor Cores (Ozaki-I/II) | `CUBLAS_COMPUTE_64F_EMULATED_FIXEDPOINT`; set a workspace (up to 8 GB) with `cublasSetWorkspace()` for reproducible results; Rubin support from CUDA 13.4; Ozaki-II for SYRK/SYR2K/HERK-family routines from CUDA 13.5 |
| `cuBLASLt` (`cublasLt.h`) | Fused/mixed-precision GEMM | Descriptor-based API; algorithm heuristic search (`cublasLtMatmulAlgoGetHeuristic`); link `-lcublasLt` |
| `cuDNN` (`cudnn_frontend.h`) | Convolution, pooling, RNN, normalization, fused attention | Graph API (`cudnn_frontend::graph::Graph`) is the supported surface; the pre-cuDNN-8 imperative API is deprecated. Heuristic (`HeurMode_t::A`) vs `BuildPlanPolicy_t::ALL` plan search; link `-lcudnn` |
| `CUTLASS` (header-only) | Template GEMM/convolution building blocks | No separate runtime library — pure templates, compiled into your binary; open source on GitHub. CUTLASS 4.x also ships **CuTe DSL**, a Python-native front end for authoring the same kernels |
| CUTLASS `StreamKScheduler` / cuBLASLt `CUBLASLT_MATMUL_ALGO_CONFIG_SPLITK_NUM` | K-dimension work splitting for GEMMs with few output tiles | CUTLASS `DecompositionMode` picks data-parallel, split-K or Stream-K; cuBLASLt pairs the split count with a `CUBLASLT_REDUCTION_SCHEME_*` |
| `cuFFT` (`cufft.h`) | FFT (1D/2D/3D, real/complex) | Plan-based API (`cufftPlan*`, reused across calls); link `-lcufft` |
| `cuSPARSE` (`cusparse.h`) | Sparse matrix operations | CSR/COO/blocked-sparse formats; link `-lcusparse` |
| `cuRAND` (`curand.h`) | Device and host RNG | Host-API and device-API (per-thread generator) variants; link `-lcurand` |
| `Thrust` (header-only, ships with CUDA Toolkit inside CCCL) | STL-like parallel algorithms | `thrust::device_vector`, iterator-based; no separate link step |
| `CUB` (header-only, ships with CUDA Toolkit inside CCCL) | Block/warp cooperative primitives | `cub::BlockReduce`, `cub::WarpScan`, `cub::DeviceRadixSort`; underlies Thrust |
| `CCCL` (CUDA Core Compute Libraries) | The single repo/package Thrust, CUB and libcu++ are now developed and versioned in | Headers keep their old paths (`thrust/`, `cub/`, `cuda/std/`); the change is where they come from, not how you include them |
| `nvJPEG` / `NPP` | Image/signal preprocessing | JPEG decode, resize, color-space conversion on-GPU; link `-lnvjpeg`/`-lnppi*` |
| `CuPy` | Python array API over cuBLAS/cuDNN/cuFFT/cuSPARSE/cuRAND | `pip install cupy-cuda13x` (or `cupy-cuda12x`); NumPy/SciPy-shaped surface |

---

## 12. Interview Questions with Answers

**Q: Why does a hand-written naive GEMM kernel typically reach only around 5% of a GPU's peak FLOP/s?**
**Short:** A naive GEMM re-reads global memory with no tiling or reuse, so it's bandwidth-bound while cuBLAS uses shared-memory tiling and Tensor Cores to land within a few percent of peak.
Every thread re-reads its row/column of the input matrices directly from global memory with no data reuse and no shared-memory tiling, so the kernel is bound by global-memory bandwidth rather than compute. cuBLAS lands within a few percent of peak on the identical hardware and shape because it applies shared-memory tiling, register blocking, and Tensor-Core dispatch that a naive implementation has none of.

**Q: Why did calling `cublasSgemm` on ordinary row-major C/NumPy/PyTorch data produce a wrong result with no error message?**
**Short:** cuBLAS assumes column-major storage while C/NumPy/PyTorch default to row-major, so the same buffer is read as a different matrix, and every address is still valid.
cuBLAS assumes column-major storage for every input, while C/C++/NumPy/PyTorch default to row-major, and the exact same flat memory buffer represents a different logical matrix under each convention. There is no runtime check for this mismatch: a square operand is read as its transpose, a non-square one as a reshuffle of its elements, and the product is wrong either way. The standard fix is to swap operand order and dimensions (`C^T = B^T @ A^T`) rather than physically transposing any data.

**Q: Your FP64 GEMM results differ slightly between runs after you turned on cuBLAS FP64 emulation. Why, and what is the fix?**
**Short:** Fixed-point emulation's path depends on the workspace it gets; set one with cublasSetWorkspace() and use one handle per stream to get reproducible results.
`CUBLAS_COMPUTE_64F_EMULATED_FIXEDPOINT` runs DGEMM on integer Tensor Cores by slicing each operand into fixed-point pieces (the Ozaki scheme). It needs a workspace that depends on problem size and mantissa bit count, up to 8 GB. With no user workspace, cuBLAS allocates from a CUDA memory pool, and if that allocation fails it drops to native FP64 for that call, so two runs can take different paths. The cuBLAS docs state that the run-to-run reproducibility guarantee does not hold under fixed-point emulation or with several active streams. The fix is to reserve memory with `cublasSetWorkspace()` and keep one handle per stream, or use `cublasLtMatmul()` with a workspace you own.

**Q: A GEMM with M = N = 1024 and K = 8192 reaches under half of an H100's Tensor Core peak even though it is compute-heavy. Why, and what fixes it?**
**Short:** With 128x128 tiles it has only 64 output tiles for 132 SMs, so a data-parallel kernel leaves over half the chip idle; split-K or Stream-K divides the K loop across more CTAs.
The work is large but the parallelism is in the wrong dimension. With 128x128 output tiles there are only `8 x 8 = 64` tiles, and a data-parallel GEMM gives each one to a single CTA that runs all 128 K-iterations, so 64 of 132 SMs work and 68 idle. Splitting K fixes the shape: split-K = 2 gives 128 CTAs of 64 iterations each plus a partial-sum reduction (97% of SMs busy), and Stream-K launches about one CTA per SM and gives each an equal 62-63 iteration run that may cross tile edges, with a small fix-up where two CTAs share a tile. cuBLAS and cuBLASLt pick split-K variants for such shapes through their heuristics; in CUTLASS 3.x select `cutlass::gemm::StreamKScheduler`. Check the tile count against the SM count before blaming the math library.

**Q: When should you write a custom CUDA kernel instead of calling cuBLAS/cuDNN/CUTLASS?**
**Short:** Only when fusing multiple ops eliminates an intermediate tensor's HBM round-trip, since a hand-written kernel almost never beats a single unfused library call.
Only when you can fuse two or more operations to eliminate an intermediate tensor's round-trip through HBM — you essentially never beat a single, standard, unfused library operation by hand-writing it yourself. FlashAttention is the canonical example: it fuses softmax into the attention matmul specifically to avoid materializing the full attention-score matrix in global memory twice.

**Q: What is CUTLASS, and why does it exist alongside cuBLAS and cuDNN?**
**Short:** CUTLASS is an open-source C++ template library exposing cuBLAS/cuDNN's internal tiling and Tensor-Core building blocks so you can compose custom fused GEMMs at compile time.
CUTLASS is an open-source C++ template library exposing the same tiling, pipelining, and Tensor-Core-dispatch building blocks that cuBLAS/cuDNN use internally, letting you compose a custom GEMM or convolution at compile time. It exists because cuBLAS/cuDNN's fixed function signatures can't express every fused epilogue or non-standard quantization scheme a production inference engine needs, while still reaching near-cuBLAS performance instead of a from-scratch kernel.

**Q: How does Stream-K decomposition differ from split-K?**
**Short:** Split-K cuts every tile's K loop into a fixed number of slices; Stream-K divides the total MAC-iteration count evenly over a persistent grid, so CTAs start and stop mid-tile.
Split-K picks a factor `S`, launches `S` CTAs per output tile, and reduces their partial sums either serially in place or through a workspace and a second kernel, so the CTA count is `tiles x S` and can still leave a ragged last wave. Stream-K (Osama et al., arXiv 2301.03598) launches a grid of about one CTA per SM and gives each an equal contiguous share of all `tiles x K-iterations`; a CTA that ends mid-tile writes its partial accumulator to a global workspace and the CTA that finishes that tile adds it in (the fix-up). The paper reports that one tile size per precision with Stream-K beat the per-shape heuristics of CUTLASS and cuBLAS on average across 32,824 shapes. Split-K is simpler and fine when `tiles x S` lands near a multiple of the SM count; Stream-K removes the tail for any shape at the cost of cross-CTA synchronization.

**Q: What does cuBLASLt add on top of classic cuBLAS?**
**Short:** cuBLASLt adds a descriptor-based API for fusing bias, activation, or quantization scale directly into the GEMM kernel, plus explicit algorithm-heuristic control.
It adds a descriptor-based API for fused epilogues — folding a bias add, an activation function, or an INT8/FP8 quantization scale directly into the GEMM kernel — plus explicit control over algorithm heuristic selection. This avoids the extra kernel launches and HBM round-trips that a separate bias/activation kernel after a plain `cublasSgemm` call would cost.

**Q: How does PyTorch decide whether to call cuDNN, cuBLAS, or a CUTLASS-based kernel for a given op?**
**Short:** PyTorch's ATen dispatcher routes each op by device/dtype/op-type key to a backend, almost always a thin wrapper calling cuBLAS for matmul ops or cuDNN for convolutions.
PyTorch's ATen dispatcher routes each op by its dispatch key (device, dtype, op type) to a registered backend implementation, and for CUDA tensors that implementation is almost always a thin wrapper calling cuBLAS/cuBLASLt for matmul-shaped ops or cuDNN for convolution/RNN-shaped ops. No matmul or convolution loop exists inside PyTorch's own Python or C++ code — the dispatcher's job is purely to route to the right library call for the given shape and dtype.

**Q: What is the difference in scope between cuBLAS and cuDNN?**
**Short:** cuBLAS covers general dense linear algebra with no notion of a "layer," while cuDNN covers deep-learning primitives like convolution, pooling, and RNN cells.
cuBLAS covers general dense linear algebra (GEMM, GEMV, and the classic BLAS levels), with no concept of a "layer"; cuDNN covers primitives specific to deep-learning layers — convolution, pooling, RNN cells, normalization, and fused attention — several of which are themselves implemented on top of GEMM internally. A convolution can be lowered to a GEMM (implicit-GEMM or im2col-then-GEMM), which is exactly the kind of internal choice cuDNN's algorithm search makes for you.

**Q: Why is FlashAttention implemented as a custom fused kernel instead of a sequence of cuBLAS/cuDNN calls?**
**Short:** Naive attention round-trips the full score matrix through HBM twice between three fast ops; FlashAttention fuses them with online softmax so it never leaves shared memory.
Naive attention is three separately near-optimal library operations (QK^T, softmax, attention-weights times V) connected by two full round-trips of the attention-score matrix through HBM, and each individual op being fast hides that aggregate bandwidth cost. FlashAttention fuses all three into one kernel using an online-softmax algorithm so the score matrix never leaves shared memory/registers, which is a win only fusion — not a faster individual matmul — can deliver.

**Q: What is Thrust, and when would you reach for it instead of writing a raw kernel?**
**Short:** Thrust is an STL-like C++ library of parallel algorithms over device_vector, useful for prototyping without a hand-written kernel unless a hot case needs CUB-level control.
Thrust is an STL-like C++ library providing parallel algorithms (`sort`, `reduce`, `transform`, `scan`) over `device_vector` containers with iterator-based composition, letting you prototype a parallel algorithm without hand-writing a kernel or managing a launch configuration. It is the right tool when the operation is already one of its supported algorithm shapes and raw-kernel-level control isn't needed; for a hot, fixed-size, latency-critical case, a hand-tuned kernel using CUB's primitives directly can still edge it out.

**Q: What is CUB, and how does it relate to Thrust?**
**Short:** CUB provides the block- and warp-scoped primitives like BlockReduce and WarpScan that Thrust is partly built from, callable directly inside a custom kernel.
CUB provides the lower-level, block- and warp-scoped cooperative primitives — `BlockReduce`, `WarpScan`, `DeviceRadixSort` — that Thrust's higher-level algorithms are partly built from, and that a hand-written custom kernel can call directly when it needs a fast, correct reduction or scan as one component of a larger fused kernel. Reach for CUB directly, rather than Thrust, when you're already inside a custom `__global__` kernel and need a block-scoped primitive rather than a whole-array operation on a `device_vector`.

**Q: What does cuFFT provide, and where might it show up inside a DNN pipeline even though it's not a "DNN" library?**
**Short:** cuFFT computes GPU FFTs and is one algorithm cuDNN's convolution autotuner can pick internally when FFT-based convolution beats implicit-GEMM for large kernels.
cuFFT computes Fast Fourier Transforms on the GPU (1D/2D/3D, real or complex), and it is one of the algorithm choices cuDNN's convolution autotuner can select internally — FFT-based convolution — when it measures that path as faster than implicit-GEMM convolution for a given large-kernel shape. Outside DNNs, it's the standard tool for spectral/signal-processing pipelines (radio astronomy, medical-imaging reconstruction) that happen to run on the same GPU.

**Q: What is cuSPARSE for, and why doesn't cuBLAS just handle sparse matrices?**
**Short:** cuSPARSE skips arithmetic on structural zeros using sparse formats like CSR, but only pays off past a workload-dependent sparsity threshold around 90-95%.
cuSPARSE implements linear algebra over sparse storage formats (CSR, COO, blocked-sparse), skipping arithmetic on structural zeros that a dense cuBLAS GEMM would otherwise waste FLOPs on. It only pays off past a workload-dependent sparsity threshold (commonly cited around 90-95%) — below that, the extra indexing overhead of a sparse format can make cuSPARSE slower than simply running the equivalent dense cuBLAS call.

**Q: What does cuRAND provide that a CPU-side `rand()` call, copied to the device, doesn't?**
**Short:** cuRAND generates random numbers directly on the GPU with per-thread parallel generators, avoiding both the host-device transfer and a serialized CPU generator.
cuRAND generates random numbers directly on the GPU using per-thread parallel generators (XORWOW, Philox, MRG32k3a), avoiding both the host-device transfer and the serialization of a single CPU-side generator. It's the standard tool for Monte Carlo simulation and on-device dropout-mask generation at the scale a DNN training loop needs, without a host round-trip on every batch.

**Q: Why are nvJPEG and NPP relevant to a math/DNN-library discussion when they're not math libraries?**
**Short:** nvJPEG and NPP move JPEG decode and preprocessing onto the GPU, preventing a CPU-bound data-loading stage from starving an otherwise-idle GPU.
A DNN training or inference pipeline's data-loading and preprocessing stage (JPEG decode, resize, color-space conversion) can become the actual bottleneck if it stays on the CPU while the GPU sits idle waiting for the next batch. nvJPEG and NPP move that preprocessing onto the GPU itself, keeping the whole pipeline — decode through inference — on-device without a host round-trip between stages.

**Q: How does CuPy relate to cuBLAS and cuDNN — is it a competing implementation?**
**Short:** CuPy is a NumPy-shaped array API that dispatches its linear-algebra calls directly into cuBLAS, cuSOLVER, and cuFFT rather than competing with them.
CuPy is a NumPy/SciPy-shaped array API that dispatches its linear-algebra and DNN-adjacent calls (`cupy.dot`, `cupy.linalg.svd`, `cupyx.scipy.signal.fftconvolve`) directly into cuBLAS, cuSOLVER, and cuFFT under the hood. It adds a familiar Python array syntax, not a competing math kernel — the performance characteristics are identical to calling the underlying library from CUDA C++ directly.

**Q: Which cuBLAS entry point do you need for an FP8 GEMM, and why is it not `cublasGemmEx`?**
**Short:** Only `cublasLtMatmul` has an FP8 path, because FP8 needs per-tensor scale factors that are part of the operation rather than an optional epilogue.
`cublasLtMatmul` — `cublasGemmEx` has no FP8 path at all. The reason is that FP8's dynamic range is too narrow to survive an unscaled GEMM, so scale factors are not decoration on the result, they are part of the operation. cuBLASLt takes them as *device* pointers on the matmul descriptor (`CUBLASLT_MATMUL_DESC_A_SCALE_POINTER` and its B/D siblings), so a scale can be recomputed each step by the kernel that produced the tensor without a host round-trip, and it can return the output's maximum absolute value through an amax pointer so the next step's scale is available immediately. That feedback loop is precisely what NVIDIA's Transformer Engine automates for you. If you are trying to enable FP8 and nothing changes, check first that you are on the Lt API and not the legacy one.

**Q: How do you run an FP4 GEMM, and why is `cublasGemmEx` not enough?**
**Short:** Use cuBLASLt with an FP4 block-scale mode or a CUTLASS block-scaled kernel, because FP4 needs one scale factor for every 16 or 32 elements along K and `cublasGemmEx` takes no scales.
Use `cublasLtMatmul` with a block-scale mode, or a CUTLASS kernel. NVFP4 and the MX formats carry a scale factor for every 16 or 32 contiguous elements along K, and `cublasGemmEx` has no argument for them. cuBLASLt takes `CUDA_R_4F_E2M1` operands with the scale mode `CUBLASLT_MATMUL_MATRIX_SCALE_VEC16_UE4M3` on compute capability 10.0 and above, with A transposed and B not transposed. CUTLASS encodes the combination in a dispatch-policy name such as `KernelTmaWarpSpecialized1SmNvf4Sm100` and lets you write your own epilogue. If you write neither, use a serving stack that ships such kernels.

**Q: How do you tell which backend `scaled_dot_product_attention` actually chose, and why does it matter?**
**Short:** Check with the profiler or the SDPA backend context manager; one unsupported argument silently drops the call to the math fallback instead of the fused kernel.
Use the profiler to see which kernel ran, or force and test a backend with PyTorch's SDPA backend context manager. It matters because `scaled_dot_product_attention` is a dispatcher over several implementations — a FlashAttention kernel, a memory-efficient kernel, cuDNN's fused attention engine, and a plain math fallback — and the selection depends on dtype, head dimension, mask shape, and whether a dropout or bias argument is present. A single unsupported argument silently routes you to the math fallback, which materializes the full score matrix in HBM and is several times slower with no error raised. When attention is slower than expected, confirming the backend is the first diagnostic, before touching shapes or precision.

**Q: What is a kernel-selection heuristic, and why might the same GEMM shape dispatch to a different kernel on two different runs?**
**Short:** cuBLAS/cuDNN keep architecture-specific tables mapping shape and dtype to a best-known kernel, which can change across library versions or under autotuning contention.
cuBLAS and cuDNN maintain internal, architecture-specific tables mapping operation shape and dtype to a best-known kernel variant, and for cuBLASLt/cuDNN's `benchmark`-style APIs can additionally run a one-time runtime search across candidate kernels and cache the winner. The result can differ across GPU driver/library versions (the heuristic table itself gets updated) or across runs if the autotuning search is nondeterministic under contention — which is why a benchmark's first iteration should always be discarded as a warmup.

**Q: Why might CUTLASS reach "near-cuBLAS" performance but not always match it exactly?**
**Short:** cuBLAS's closed-source heuristics are tuned across a broader shape/architecture matrix than most CUTLASS instantiations sweep, leaving a few percent on the table.
cuBLAS's closed-source heuristics and kernel variants are tuned against a much broader internal benchmark matrix of shapes and architectures than most individual CUTLASS instantiations sweep, so a single hand-picked CUTLASS tile configuration can leave a few percent on the table relative to cuBLAS's best-known variant for that exact shape. Closing that remaining gap typically requires the same kind of shape-specific autotuning sweep cuBLAS itself was built from, applied to your specific CUTLASS instantiation.

---

## 13. Best Practices

1. **Default to cuBLAS/cuDNN/cuFFT/cuSPARSE/cuRAND for any standard operation.** Only consider a custom kernel after confirming, by profiling, that the actual bottleneck is HBM round-trips between separate library calls — not a slower-than-expected single op.
2. **Verify cuBLAS's column-major convention on every new integration.** When wrapping cuBLAS underneath a row-major API (raw C++, NumPy, PyTorch), use the swap-operands-and-dimensions identity rather than an explicit transpose kernel, and add a small correctness test against a known result before trusting any new GEMM wrapper.
3. **Reach for cuBLASLt when you need a fused GEMM epilogue** (bias, activation, quantization scale) rather than chaining a plain `cublasSgemm` with separate elementwise kernels.
4. **Use CUTLASS as the middle ground**, not a cuBLAS replacement — reach for it specifically when a fixed-API library can't express the fusion or layout you need, and expect to sweep its tile/pipeline-stage parameters rather than assuming default settings are already tuned.
5. **Always discard warmup iterations when benchmarking cuDNN or cuBLASLt**, since both can pay a one-time autotuning cost on first use for a new shape.
6. **Reach for Thrust/CUB for parallel algorithms** (sort, reduce, scan) rather than hand-writing them from scratch; drop to CUB directly only inside a custom kernel that needs a block/warp-scoped primitive as one component.
7. **Profile before assuming sparsity helps** — cuSPARSE only outperforms a dense cuBLAS GEMM past a workload-dependent sparsity threshold; below it, sparse-format overhead can make things slower.
8. **Keep data-loading/preprocessing on-GPU with nvJPEG/NPP** when the CPU-side pipeline is the actual bottleneck starving an otherwise-idle GPU.
9. **Write a custom fused kernel only as a last resort**, and only when the fusion demonstrably removes HBM round-trips a library-composed pipeline can't avoid — never as the first response to "this library call feels slow."

---

## 14. Case Study

**Scenario:** An ML-infrastructure team is optimizing a transformer inference server. Profiling with Nsight Systems shows the feed-forward block — `Linear -> GELU -> Linear` — spending noticeably more wall-clock time than the sum of its two `cublasSgemm` calls' reported kernel durations, and a junior engineer's first instinct is to hand-write a replacement GEMM kernel from scratch, assuming cuBLAS itself must be slow.

**Diagram — where the time actually goes:**

```mermaid
%%{init: {'flowchart': {'curve': 'basis'}, 'theme': 'dark'}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    subgraph broken["BROKEN mental model -- 'cuBLAS must be slow'"]
        B1(["Linear 1: cublasSgemm"]) --> B2["Write output to HBM"]
        B2 --> B3["GELU: separate elementwise kernel"]
        B3 --> B4["Read + write full tensor, HBM"]
        B4 --> B5(["Linear 2: cublasSgemm"])
        B5 --> B6["2 extra HBM round-trips\neach GEMM is\nnear peak alone"]
    end

    subgraph fixed["FIXED -- fuse the epilogue"]
        F1(["Linear 1: cublasLt GEMM\nwith GELU fused into epilogue"]) --> F2["Output written once,\nGELU applied in-kernel"]
        F2 --> F3(["Linear 2: cublasSgemm"])
        F3 --> F4["One fewer HBM round-trip\nper feed-forward block"]
    end

    class B1,B5,F1,F3 io
    class B2,B4,F2 base
    class B3 req
    class B6 lossN
    class F4 train
```

The two `cublasSgemm` calls were each already near-peak in isolation — the missing time was the separate GELU kernel's own launch overhead plus a full read-and-write of the intermediate activation tensor to HBM, invisible if you only look at each kernel's individually-reported duration rather than the gap between them.

**Investigation — confirming the gap is HBM traffic, not a slow GEMM:**

```bash
# Nsight Systems timeline shows a visible gap between the two GEMM kernels
# occupied by a separate elementwise (GELU) kernel launch.
nsys profile -o ffn_trace ./inference_server --batch 32 --seqlen 2048
nsys stats ffn_trace.nsys-rep --report cuda_gpu_kern_sum
```

```
Kernel name                              Duration (avg)   Calls
----------------------------------------  ---------------  -----
ampere_sgemm_128x128_nn (Linear 1)         412 us            1
gelu_elementwise_kernel                    186 us            1   <- extra launch + HBM round-trip
ampere_sgemm_128x128_nn (Linear 2)         409 us            1
```

**BROKEN (first instinct -- hand-write a replacement GEMM):**

```cpp
// BROKEN -- a from-scratch replacement for Linear 1's cublasSgemm call,
// assuming cuBLAS itself is the bottleneck. Weeks of tiling/register-
// blocking work later, this reaches at best cuBLAS's own performance --
// it does nothing about the 186 us GELU kernel or its HBM round-trip,
// which was the actual gap the profile showed.
__global__ void handRolledLinear1(/* ... */) { /* naive tiled GEMM */ }
```

**FIX (fuse GELU into the GEMM epilogue via cuBLASLt):**

```cpp
#include <cublasLt.h>

// FIX -- configure Linear 1's GEMM epilogue to apply GELU + bias in the
// same kernel that writes the GEMM output, eliminating the separate
// elementwise kernel launch and its HBM round-trip entirely.
cublasLtEpilogue_t epilogue = CUBLASLT_EPILOGUE_GELU_BIAS;
cublasLtMatmulDescSetAttribute(matmulDesc, CUBLASLT_MATMUL_DESC_EPILOGUE,
                               &epilogue, sizeof(epilogue));
cublasLtMatmulDescSetAttribute(matmulDesc, CUBLASLT_MATMUL_DESC_BIAS_POINTER,
                               &d_bias, sizeof(d_bias));

cublasLtMatmul(ltHandle, matmulDesc,
               &alpha, d_W1, layoutW1, d_X, layoutX,
               &beta,  d_Y,  layoutY,  d_Y,  layoutY,
               nullptr, nullptr, 0, stream);
// GELU + bias are now applied in-kernel on Linear 1's output before it
// is ever written to HBM -- the separate gelu_elementwise_kernel disappears.
```

**Metrics after the fix:**

| Metric | Before (separate GELU kernel) | After (fused cuBLASLt epilogue) |
|--------|-------------------------------|----------------------------------|
| Kernels launched per feed-forward block | 3 | 2 |
| Feed-forward block wall time | 1007 us (412 + 186 + 409) | 810 us (401 + 409) |
| HBM traffic for the activation tensor | Written once (GEMM), read+written again (GELU) | Written once, GELU applied in-register before the write |
| Engineering effort | N/A (baseline) | ~1 day (epilogue descriptor change, no new kernel authored) |

**The idea behind it.** The win here is subtraction, not acceleration. Nobody made a GEMM
faster on purpose: one kernel was deleted, and the block got its 186 us back. Linear 1 also ran 11 us
shorter.

That framing is what the junior engineer's instinct got wrong. Rewriting Linear 1 targets
the 412 us term, where cuBLAS has already taken everything available; deleting the GELU
launch targets the 186 us term, where 100% of the time was recoverable.

| Symbol | What it is |
|--------|------------|
| Linear 1 / Linear 2 | The two `cublasSgemm` calls, `412 us` and `409 us` — already near peak |
| `gelu_elementwise_kernel` | The separate `186 us` launch: read the full tensor, apply GELU, write it back |
| fused epilogue | `CUBLASLT_EPILOGUE_GELU_BIAS` — GELU applied in-register before the GEMM's write |
| before wall time | Sum of all three kernel durations |
| after wall time | Linear 1 with GELU included (401 us) plus Linear 2 (409 us) |
| speedup | Before divided by after |

**Walk one example.** The measured durations straight from the `nsys` table above:

```
  BEFORE:
    Linear 1 (cublasSgemm)      412 us
    gelu_elementwise_kernel     186 us   <- the deletable term
    Linear 2 (cublasSgemm)      409 us
                              --------
    total                      1007 us   with 3 kernel launches

  AFTER (GELU folded into Linear 1's epilogue):
    Linear 1 (cublasLt + GELU)  401 us   <- absorbs GELU, yet gets FASTER
    Linear 2 (cublasSgemm)      409 us
                              --------
    total                       810 us   with 2 kernel launches

  saved   = 1007 - 810 = 197 us
  speedup = 1007 / 810 = 1.243x  (19.6% of the block's wall time)
```

Note that Linear 1 went 412 us -> 401 us while taking on *more* arithmetic. The GELU's
FLOPs were never the cost; its 186 us was almost entirely the round-trip of the
activation tensor through HBM. Folding it in removed 197 us in total: the 186 us of the GELU
kernel and the 11 us that Linear 1 became shorter.

**Discussion questions:**
1. Why did each individual kernel's "near-peak" profiler reading fail to reveal the actual bottleneck, and what profiling view (per-kernel duration vs end-to-end timeline) would have caught it faster?
2. The junior engineer's first instinct was to hand-write a replacement GEMM. Walk through why that instinct was misdirected, and identify the one-sentence rule from Section 3 that would have redirected the investigation immediately.
3. If Linear 2's output also fed directly into a residual-add + LayerNorm, what would the next fusion step look like, and which library (cuBLASLt vs cuDNN vs a hand-written kernel) would you reach for first?
4. The fix required no new kernel to be authored — only a descriptor configuration change. What does that imply about the relative cost of "know the library's fusion capabilities" versus "write a custom kernel" as an optimization strategy in this kind of investigation?

---

**See also:** [tensor_cores_and_mixed_precision](../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md) for how cuBLAS/cuDNN/CUTLASS actually dispatch into Tensor-Core instructions once a mixed-precision kernel variant is selected, [python_gpu_ecosystem](../python_gpu_ecosystem/python_gpu_ecosystem.md) for the full CuPy/Numba/PyTorch-extension picture this module's Python examples are drawn from, [triton_and_kernel_dsls](../triton_and_kernel_dsls/triton_and_kernel_dsls.md) for the DSL you'd reach for to write a fused custom kernel without hand-rolling raw CUDA C++, and [parallel_patterns_reduction_scan_histogram](../parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md) for the manual reduction/scan mechanics Thrust and CUB are themselves built from.
