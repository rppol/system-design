# GPU & parallel — technology bank

<!-- tech-bank tier: gpu -->

The 411 tools whose PRIMARY role — the first, best-weighted one — sits in
the **GPU & parallel** tier. A tool appears in exactly one shard and carries all
of its roles here, so Redis is filed under Caching and still declares its
key-value, rate-limiting, broker and semantic-cache roles.

Record format and the full rules: [tech_bank.md](tech_bank.md).

### _query_cancel_get_first_ctaid_x
**Short:** CUDA intrinsic for Cluster Launch Control that returns the first canceled CTA x index.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### _query_cancel_is_canceled
**Short:** CUDA intrinsic for Cluster Launch Control that tests whether a work request was canceled.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### activemask
**Short:** CUDA warp intrinsic returning the mask of currently converged lanes, the basis for warp-vote and shuffle patterns.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### AdaptiveCpp
**Short:** Independent community SYCL implementation targeting NVIDIA, AMD, Intel and CPUs from one compiler; formerly hipSYCL, then Open SYCL.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

It offers several selectable compilation flows rather than one, including a generic flow that defers final code generation to run time, so a single binary can adapt to whatever accelerator it finds instead of being built ahead of time for a fixed target list. That is the practical difference from a vendor toolchain plus per-target plugins.

Both older names still turn up in build scripts, distribution packages and papers, and all three refer to this one project. Being community-led, it can lag a vendor's own toolchain on the newest hardware features, so benchmark on every target rather than assuming portability is free.

### Amazon EFA
**Short:** AWS Elastic Fabric Adapter, an EC2 network interface for OS-bypass traffic over the SRD protocol, used by NCCL through libfabric.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, cloud/cloud-networking-and-dns @3

### AMD Instinct MI355X
**Short:** AMD CDNA 4 data-center accelerator with 288 GB of HBM3e memory.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html

### amd-smi
**Short:** AMD command-line tool that reports GPU partition mode, memory, power and link topology.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### amdclang++
**Short:** AMD ROCm Clang driver that compiles HIP code to AMDGPU code objects per offload target.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-portability-and-precision @2

### AMX
**Short:** Intel Advanced Matrix Extensions: tile-based BF16 and INT8 matrix instructions on Sapphire Rapids and later Xeon.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-portability-and-precision @1, inference/compiler-and-runtime-optimization @2, runtime-systems/memory-processes-and-os @3

The extension adds eight two-dimensional tile registers, each 1 KB laid out as 16 rows of 64 bytes, plus a TMUL unit that multiplies two tiles and accumulates into a third in FP32. A configuration register declares how many rows and column bytes are actually in use, so the same registers hold a BF16 block or a wider INT8 one; software loads tiles with `tileloadd`, issues `tdpbf16ps` or `tdpbusd`, and stores the accumulator back.

It matters when inference has to run on CPU: an INT8 or BF16 GEMM through oneDNN, OpenVINO or PyTorch reaches throughput AVX-512 cannot, with no accelerator in the box. It needs Sapphire Rapids or later Xeon plus kernel support for the AMX register state, and the advantage disappears for anything not shaped like a matrix multiply, where the memory system is the limit.

### AOTriton
**Short:** AMD ahead-of-time compiled Triton attention kernels for PyTorch on ROCm, the default flash SDPA backend.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-math-libraries @2

### Apex
**Short:** NVIDIA PyTorch extension with fused optimizers such as FusedAdam and the original mixed-precision training tools.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-portability-and-precision @1, model-training/distributed-training @2, model-training/deep-learning-framework @3

Apex has been outlived by most of what it introduced. What remains useful is the fused CUDA kernels: `FusedAdam` and `FusedLAMB` collapse the optimizer's elementwise math into one launch over flattened parameter buffers, and `FusedLayerNorm` and fused softmax cut launch count and memory traffic inside transformer blocks. Its distributed data-parallel wrapper overlapped gradient reduction with the backward pass before core PyTorch did.

The `apex.amp` mixed-precision layer, with its O0 through O3 opt levels, is deprecated; `torch.amp` is the supported path and is built into PyTorch. Reach for Apex only when a framework still imports a specific fused kernel from it, as Megatron-LM and older NeMo builds do, and expect to compile it from source against your exact CUDA and PyTorch versions.

### Apple M-series
**Short:** Apple silicon chips that put CPU, GPU and Neural Engine on one die with shared unified memory, widely used to run local LLMs.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://www.apple.com/mac/

### atomicAdd
**Short:** CUDA device intrinsic doing a read-modify-write add atomically; the building block for counters and ready flags.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @2

### atomicAdd/atomicCAS/... intrinsics
**Short:** CUDA device intrinsics for hardware read-modify-write on global or shared memory; support varies by architecture.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @2

### atomicCAS
**Short:** CUDA device intrinsic doing an atomic compare-and-swap, the building block for locks, counters and ring buffers.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @3

### atomicExch
**Short:** CUDA atomic exchange intrinsic used to build work-queue counters, locks and ring-buffer ready flags.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @3

### AWS Inferentia
**Short:** AWS custom accelerator chips for model inference, programmed through the Neuron SDK.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://aws.amazon.com/ai/machine-learning/inferentia/

### AWS Trainium
**Short:** AWS custom accelerator chips for model training, programmed through the Neuron SDK.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://aws.amazon.com/ai/machine-learning/trainium/

### aws-ofi-nccl
**Short:** AWS NCCL network plugin that maps NCCL collectives onto libfabric so they run over Elastic Fabric Adapter.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### ballot_sync
**Short:** CUDA warp-vote intrinsic returning the mask of lanes whose predicate is true; base of warp-level patterns.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### CCCL
**Short:** CUDA Core Compute Libraries: the single repository and package Thrust, CUB and libcu++ are now developed and versioned in.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/kernel-programming @3

Thrust, CUB and libcu++ were three separately released projects solving one problem at three levels -- STL-like algorithms over device vectors, tuned warp/block/device primitives, and a CUDA-compatible subset of the C++ standard library. Merging their repositories means a version of one is a version of all three, which removes the class of build failure where an updated Thrust expected a CUB it did not get.

Nothing about how you use them changed: the headers keep their old paths (`thrust/`, `cub/`, `cuda/std/`) and still ship with the CUDA Toolkit. What changed is where they come from, so a project that pinned the three independently should pin CCCL instead.

### chipStar
**Short:** Compiler and runtime that runs CUDA and HIP source on OpenCL or Level Zero GPUs through SPIR-V.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

### clang-offload-bundler
**Short:** LLVM tool that bundles per-target code objects into one HIP fat binary.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

### CompileIQ
**Short:** NVIDIA compiler autotuning framework that searches PTXAS and NVCC controls against a kernel benchmark.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### Composable Kernel
**Short:** AMD ROCm library of tile-based GPU kernel templates, the CUTLASS counterpart for AMD.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### compute-sanitizer
**Short:** CUDA Toolkit runtime checker whose memcheck, racecheck, synccheck and initcheck tools catch kernel OOB access and races.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, devtools/testing-and-mocking @3

Run the binary under it and device code is instrumented so a fault is reported with the kernel, the offending thread and address, and a stack trace instead of a silent wrong answer or a much later crash. `memcheck` finds out-of-bounds and misaligned accesses, `racecheck` finds shared-memory data races from a missing `__syncthreads()`, `synccheck` finds illegal or divergent barrier usage, and `initcheck` finds reads of uninitialized device memory. It ships with the CUDA Toolkit and replaces the old cuda-memcheck.

Compile with `-lineinfo` so reports point at source lines, and expect a substantial slowdown - this is a targeted run on a small input, not something left enabled. The tools worth reaching for first are `racecheck` and `synccheck`, because those bugs are timing- and input-dependent: they pass a thousand times and then produce garbage on a different GPU or a different block size.

### compute-sanitizer --tool racecheck
**Short:** NVIDIA compute-sanitizer mode detecting shared-memory data races from missing or misplaced kernel barriers.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

The tool instruments shared-memory accesses and reports pairs that conflict: a write and a read, or two writes, reaching the same address from different threads of a block with no `__syncthreads()` ordering them. Both source locations are named, and a hazard-analysis mode points at the barrier that should have been there rather than only listing the addresses involved.

Reach for it whenever a kernel using shared memory returns an answer that changes with block size, GPU model or a rebuild, because that is what an unsynchronized tile handoff looks like. Compile with `-lineinfo` so hazards map to source lines, and run the smallest input that reproduces: instrumenting every shared access costs an order of magnitude or more. It sees shared memory only, so global-memory races need different reasoning.

### compute-sanitizer --tool synccheck
**Short:** CUDA sanitizer mode that flags illegal or divergent barrier use before it deadlocks a kernel.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### ConnectX-7
**Short:** NVIDIA RDMA network adapter used for multi-node GPU traffic such as DeepEP.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1

### Cooperative Groups
**Short:** CUDA API for composable thread groups and barriers, including warp tiles and grid-wide synchronization.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/multi-gpu-and-collectives @3

### Cooperative Groups coalesced_threads
**Short:** CUDA Cooperative Groups call capturing the currently converged threads; safer than hand-rolled activemask().
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cooperative_groups::grid_group::sync
**Short:** CUDA cooperative-groups call giving a true grid-wide barrier across all resident blocks of a kernel.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cooperative_groups::this_cluster
**Short:** CUDA cooperative groups handle for a thread block cluster, with rank and distributed shared memory access.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### Copy Engine (CE) collectives
**Short:** NCCL collectives run by GPU copy engines within an NVLink domain, so they free the SMs.
**Kind:** concept
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### cp.async
**Short:** PTX instruction on sm_80 and newer that copies 4, 8 or 16 bytes from global to shared memory without a register round trip.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### CU_EXEC_AFFINITY_TYPE_SM_COUNT
**Short:** CUDA execution affinity type that limits a context to a count of SMs.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### CUB
**Short:** CUDA C++ template library of tuned warp/block/device primitives - reduce, scan, sort, histogram - usable in your kernel.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/kernel-programming @2, runtime-systems/collections-and-algorithms @3

It ships the same algorithms at three levels of granularity: warp-wide (`cub::WarpScan`), block-wide (`cub::BlockReduce`, `cub::BlockScan`) and device-wide (`cub::DeviceReduce`, `cub::DeviceRadixSort`, `cub::DeviceHistogram`), so you can call a whole-array primitive or drop a tuned block-level reduction into the middle of a kernel you wrote yourself. Each is templated on block size and items per thread and specialized per architecture, which is why a hand-rolled shuffle reduction usually loses once tail cases and a second GPU generation are accounted for. It is the layer Thrust sits on, and it now ships inside CCCL alongside Thrust and libcu++ in the CUDA Toolkit. Make it the default for reduction, scan, sort and histogram, and hand-write only when the operator or data layout genuinely does not fit.

### cuBLAS
**Short:** NVIDIA's tuned dense BLAS library for GPUs; the GEMM path behind torch.matmul and automatic Tensor Core routing.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/kernel-programming @3

cuBLAS provides BLAS levels 1 through 3 on the GPU, and level-3 GEMM is the one that matters: `cublasGemmEx` and the newer `cublasLt` interface select a tiled kernel and, given suitable dtypes and alignment, route the multiply through tensor cores automatically. It is what `torch.matmul` and `nn.Linear` ultimately call, so most matmul performance observed in PyTorch is a cuBLAS heuristic choosing a kernel.

Two practical notes: it is column-major and 1-indexed, inherited from Fortran BLAS, so a row-major matrix is handled by swapping operands or transposing; and shapes that are not multiples of the tile size waste tensor-core throughput, which is why padding a hidden dimension to a multiple of 8 or 16 can make a model measurably faster.

### cuBLAS FP64 emulation
**Short:** cuBLAS mode that runs FP64 DGEMM and ZGEMM on integer Tensor Cores with Ozaki-scheme splitting.
**Kind:** concept
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

### cuBLASLt
**Short:** NVIDIA's descriptor-based GEMM API above cuBLAS: fused epilogues, mixed precision, Tensor Core algorithm search.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

Where cuBLAS gives you one `gemm` call, cuBLASLt makes you build descriptors — the operation, each matrix layout, and a preference with a workspace budget — then ask `cublasLtMatmulAlgoGetHeuristic` for ranked candidate algorithms and run one. That indirection is the point: it allows mixed input, compute, and output precisions (FP16, BF16, or FP8 in with FP32 accumulation), unusual layouts and strides, and fused epilogues such as bias, ReLU, GELU, or scaling applied inside the GEMM, which removes an entire extra kernel launch and a round trip through global memory.

It is the path a framework's `matmul` and `nn.Linear` already take for Tensor Core work, and you link it separately with `-lcublasLt`. Reach for it when you are writing C++ that needs a fused or low-precision GEMM and the heuristic search is worth caching per shape; otherwise the framework is calling it on your behalf.

### CUBLASLT_LOG_LEVEL
**Short:** cuBLASLt environment variable that logs which matmul algorithm was chosen, confirming Tensor Core use.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-profiling-and-debugging @2

### cublasLtMatmulAlgoGetHeuristic
**Short:** cuBLASLt call that reports which matmul algorithm would be picked, confirming Tensor Core use without a profiler.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-profiling-and-debugging @2

### cuCollections
**Short:** NVIDIA header-only GPU hash maps, sets and Bloom filters with open addressing.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### cuCtxCreate
**Short:** CUDA driver call that creates a context, with execution affinity options such as an SM count.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuCtxFromGreenCtx
**Short:** CUDA driver call that turns a green context into a regular CUDA context.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### CUDA
**Short:** NVIDIA's GPU computing platform: C++ kernel language, nvcc toolchain, runtime/driver APIs and device libraries.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @3, gpu/gpu-math-libraries @3

The programming model is a grid of thread blocks, each block resident on one SM with its own shared memory and barrier, and threads executing in warps of 32 lanes. Around it sits a toolchain, with `nvcc` splitting host and device code, PTX as a forward-compatible intermediate and SASS as the real instruction set, two host APIs, and the math libraries most applications actually call: cuBLAS, cuDNN, cuFFT, cuSPARSE, Thrust and CUB.

It is the default because the ecosystem is here first, from every deep-learning framework to the profilers and kernel libraries. The costs are that it is NVIDIA-only, so portability means SYCL, HIP or an abstraction layer that trades ecosystem for reach, and that version coupling is an operational tax: driver, toolkit, cuDNN and the framework build all have to agree before anything runs.

### CUDA C++
**Short:** NVIDIA's C++ dialect for authoring device kernels with full control of memory, launch config and intrinsics.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @3

You mark functions `__global__`, `__device__` or `__host__`, launch with the triple-chevron syntax, and index work off `blockIdx`, `blockDim` and `threadIdx`. The dialect adds what the hardware exposes and standard C++ has no words for: `__shared__` tiles, `__syncthreads()`, warp shuffle and vote intrinsics, scoped atomics, texture and constant memory, and inline PTX. Templates, lambdas and much of the standard library work in device code within the compiler's supported subset.

Write it when you need control the layers above cannot express, such as a fused kernel, an unusual data layout, or an explicit shared-memory staging plan. The price is that every performance decision becomes yours: occupancy, coalescing, bank conflicts and register pressure. For block-level tiled kernels Triton usually reaches comparable speed with far less code, and for standard GEMM and convolution the vendor libraries already win.

### CUDA Driver API
**Short:** Low-level CUDA API for explicit context, module and launch control; how nvrtc-compiled PTX is loaded and launched.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @3, runtime-systems/runtime-internals-and-types @3

### CUDA Events
**Short:** GPU-side timestamps recorded into a stream; the correct way to time kernel execution without a full profiler.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### CUDA graphs
**Short:** CUDA feature that records a DAG of kernel launches once and replays it with near-zero per-launch CPU overhead.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2, observability/profiling-and-performance @3

### CUDA P2P API
**Short:** CUDA peer-to-peer API letting one GPU read and write another GPU's memory directly within a node.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1, gpu/kernel-programming @2

### CUDA Runtime API
**Short:** The high-level CUDA API for device memory, streams and kernel launches; simpler than the Driver API.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

This is the `cudaXxx` layer in `libcudart` that most code uses. It creates a context implicitly on first use, so there is no explicit initialization step, and it hides module loading: kernels compiled into the binary by `nvcc` are launched by name through the triple-chevron syntax rather than looked up as handles. Memory, streams, events, graphs and peer access all have runtime entry points, and every call returns a `cudaError_t` that an asynchronous launch may only surface later.

Use it unless you specifically need what it hides. The Driver API is the alternative when contexts must be explicit, when modules are loaded from PTX or cubins produced at run time, or when a library must not assume anything about the process's context, which is why JIT-oriented stacks such as CuPy and PyCUDA sit on the driver layer instead.

### CUDA Tile
**Short:** NVIDIA tile-level programming model that compiles to CUDA Tile IR with compiler-owned thread mapping.
**Kind:** tech
**Lang:** cpp, python
**Roles:** gpu/kernel-programming @1

### CUDA Toolkit
**Short:** NVIDIA's CUDA release bundle of nvcc, the runtime, math libraries, CCCL and profilers, versioned with a PTX ISA and driver branch.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @2

### cuda-checkpoint
**Short:** NVIDIA tool that checkpoints and restores GPU process state.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### cuda-gdb
**Short:** Source-level device debugger for CUDA kernels: step threads and blocks, inspect shared memory, catch races.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

It extends gdb with device awareness: you break inside a kernel and then move the debugger's focus between threads and blocks, inspecting registers, local variables and shared memory for one specific lane. That is the only way to answer questions like which lane wrote the garbage value, or what the shared-memory tile actually contained when the kernel produced a wrong result.

It needs a build with device debug information, which disables optimization, so a bug that depends on timing or on a particular scheduling order can disappear under it. For out-of-bounds accesses, races and uninitialized reads, reach for compute-sanitizer first: it catches those at runtime on a normal build and usually names the offending line directly.

### cuda-memcheck
**Short:** Legacy CUDA memory checker for out-of-bounds and misaligned device accesses; superseded by compute-sanitizer.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

It ran an application under device-side instrumentation and reported out-of-bounds and misaligned accesses to global, shared and local memory, invalid device frees, and hardware exceptions, naming the offending block and thread. Sub-tools extended the same harness to shared-memory races, barrier misuse and reads of uninitialized device memory, which is the structure its successor kept unchanged.

It has been removed from the CUDA Toolkit and its functionality moved wholesale into `compute-sanitizer`, which has better SASS-level attribution on current architectures. If a script or a runbook still invokes it, substitute `compute-sanitizer --tool memcheck`; nothing is lost in the move, and on recent GPU generations the old binary will not run at all.

### cuda.core
**Short:** NVIDIA Pythonic layer over cuda.bindings with streams, graphs, green contexts and checkpointing.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cuda.laneid
**Short:** Python-side lane-id intrinsic for GPU kernels, compiling to the same PTX as the CUDA C++ warp primitives.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cuda.syncthreads
**Short:** Numba CUDA block-level barrier, the Python equivalent of __syncthreads(); no grid-wide cooperative sync binding.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @3

### cuda.syncwarp()
**Short:** Numba CUDA warp-level barrier and lane-id API; compiles to the same PTX as the CUDA C++ __syncwarp intrinsic.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cuda::memcpy_async
**Short:** libcu++ function that starts an asynchronous copy into shared memory tied to a barrier or pipeline stage.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuda::pipeline
**Short:** libcu++ class for a multi-stage producer and consumer queue of asynchronous copies in a CUDA kernel.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuda::ptx
**Short:** libcu++ header with one-to-one wrappers for PTX instructions.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuda::ptx::clusterlaunchcontrol_try_cancel
**Short:** cuda::ptx wrapper for the PTX clusterlaunchcontrol try_cancel instruction.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### CUDA_LAUNCH_BLOCKING=1
**Short:** Environment variable forcing synchronous kernel launches so errors report at the real call site; kills overlap.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### CUDA_MODULE_LOADING
**Short:** Environment variable that selects lazy or eager CUDA module loading.
**Kind:** api
**Lang:** *
**Roles:** gpu/kernel-programming @1

### CUDA_MPS_ACTIVE_THREAD_PERCENTAGE
**Short:** CUDA MPS variable that limits the share of threads a client or daemon may use.
**Kind:** api
**Lang:** *
**Roles:** gpu/kernel-programming @1

### CUDA_MPS_CLIENT_PRIORITY
**Short:** CUDA MPS variable that gives a client a lower stream priority range.
**Kind:** api
**Lang:** *
**Roles:** gpu/kernel-programming @1

### CUDA_MPS_LOG_DIRECTORY
**Short:** CUDA MPS variable that sets where control.log and server.log are written.
**Kind:** api
**Lang:** *
**Roles:** gpu/kernel-programming @1

### CUDA_MPS_PINNED_DEVICE_MEM_LIMIT
**Short:** CUDA MPS variable that caps pinned device memory per device.
**Kind:** api
**Lang:** *
**Roles:** gpu/kernel-programming @1

### CUDA_MPS_PIPE_DIRECTORY
**Short:** CUDA MPS variable that sets the directory for MPS sockets and pipes.
**Kind:** api
**Lang:** *
**Roles:** gpu/kernel-programming @1

### CUDA_MPS_SM_PARTITION
**Short:** CUDA MPS variable that binds a client to a static SM partition.
**Kind:** api
**Lang:** *
**Roles:** gpu/kernel-programming @1

### cudaDeviceGetAttribute
**Short:** CUDA runtime call that queries one device limit at a time so kernels can size tiles to the actual GPU.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @3

### cudaDeviceGetStreamPriorityRange
**Short:** CUDA runtime call returning the device's valid stream priority range; lower numeric value means higher priority.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaDeviceSetLimit
**Short:** CUDA runtime call that raises per-device limits such as device heap size and CDP nesting depth before first launch.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @3

### cudaDeviceSetMemPool
**Short:** Sets which memory pool a device's cudaMallocAsync calls draw from, so stream-ordered allocations can be shared or isolated.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @2

### cudaDeviceSynchronize
**Short:** Blocks the host until all device work finishes and surfaces queued errors; kills concurrency vs per-stream sync.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @3

### cudaEvent_t timers
**Short:** CUDA events recorded into a stream: the correct way to time kernels on the GPU clock, separately from host transfers.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### cudaEventCreate
**Short:** CUDA call allocating an event handle for ~0.5us GPU-side timestamping and cross-stream synchronization.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### cudaEventElapsedTime
**Short:** CUDA call measuring elapsed GPU time between two events at ~0.5us; the correct way to time kernels.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @3

### cudaEventRecord
**Short:** CUDA API that timestamps a point in a stream; the correct way to time GPU work at sub-microsecond resolution.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### cudaEventSynchronize
**Short:** CUDA call that blocks until an event is recorded; the correct way to time GPU work to ~0.5 us.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @2

### cudaExecutionCtxStreamCreate
**Short:** CUDA runtime call that creates a stream on an execution context.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaFree
**Short:** CUDA runtime call releasing a device allocation made by cudaMalloc; pairs with it to avoid leaking GPU memory.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @3

### cudaFreeAsync
**Short:** Stream-ordered free that returns a block to its memory pool for reuse by the next allocation on that stream, with no device-wide sync.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @2

### cudaFreeHost
**Short:** CUDA call that frees page-locked host memory previously obtained from cudaHostAlloc or cudaMallocHost.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaFuncAttributes
**Short:** CUDA struct reporting a compiled kernel's register count, shared memory and max block size at run time.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @2

### cudaFuncGetAttributes
**Short:** CUDA runtime call returning a compiled kernel's real register count, shared memory and max block size for launch tuning.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @2

### cudaFuncSetAttribute
**Short:** CUDA call that sets per-kernel attributes such as the dynamic shared-memory carveout above the default 48 KB cap.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGetCurrentGraphExec
**Short:** CUDA device call that returns the executable graph that is now running, for self-relaunch.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGetDeviceProperties
**Short:** CUDA call returning SM count, registers and shared memory per SM and compute capability instead of hardcoding.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @3

### cudaGetLastError
**Short:** CUDA call that returns and clears the last error flag; the way to detect an asynchronous kernel launch failure.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### CUDAGraph.get_graph_data
**Short:** PyTorch call that returns the topology of a captured CUDA graph.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cudaGraphAddDependencies
**Short:** CUDA Graph API call that wires an explicit edge between graph nodes when building a launch DAG by hand.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGraphAddKernelNode
**Short:** CUDA Graphs API for building a launch graph node by node, amortizing per-launch CPU overhead.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @3

### cudaGraphAddMemcpyNode
**Short:** CUDA Graph call adding an explicit memcpy node when building a graph node by node instead of by stream capture.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGraphCondAssignDefault
**Short:** CUDA flag that sets the first value a conditional graph handle reads.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGraphConditionalHandleCreate
**Short:** Creates a device-writable condition handle whose value drives an IF, WHILE or SWITCH conditional node inside a CUDA graph.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGraphCreate
**Short:** CUDA API that builds a graph node by node so a repeated launch sequence replays with near-zero CPU overhead.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @3

### cudaGraphDestroy
**Short:** CUDA call that frees a captured graph or its instantiated executable, releasing the resources the graph held.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @3

### cudaGraphExecDestroy
**Short:** CUDA call releasing an instantiated graph executable and its resources when the captured launch sequence is retired.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGraphExecKernelNodeSetParams
**Short:** Patches one node's kernel arguments inside an instantiated CUDA graph so it can be replayed without re-capturing.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGraphExecUpdate
**Short:** CUDA call that patches an instantiated graph's node parameters in bulk when the topology is unchanged.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2

### cudaGraphInstantiate
**Short:** Compiles a captured cudaGraph_t into an executable graph, replaying many launches with one submission.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @3

### cudaGraphLaunch
**Short:** Replays an instantiated CUDA graph with one CPU call, removing per-kernel launch overhead in short repeated pipelines.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, observability/profiling-and-performance @3

### cudaGraphSetConditional
**Short:** Sets a CUDA graph conditional handle from inside a kernel, deciding whether the conditional node's body graph runs, repeats or is selected.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGraphUpload
**Short:** Uploads an instantiated CUDA graph to the device ahead of launch, including the device-launchable graphs that are relaunched from device code.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaGreenCtxCreate
**Short:** CUDA runtime call that creates a green context with a partition of SMs.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaHostAlloc
**Short:** CUDA call allocating pinned host memory so transfers can be async and reach full PCIe/NVLink bandwidth.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaHostGetDevicePointer
**Short:** Returns the device-side pointer aliasing mapped host memory, enabling zero-copy access from a kernel.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @3

### cudaLaunchCooperativeKernel
**Short:** The launch entry point required for cooperative-groups kernels that call grid.sync() for a grid-wide barrier.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/multi-gpu-and-collectives @3

### cudaLaunchHostFunc
**Short:** Enqueues a host callback into a CUDA stream; the callback must not call CUDA APIs itself.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @3

### cudaLaunchKernelEx
**Short:** CUDA runtime call that launches a kernel with extended attributes such as programmatic dependent launch.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaMalloc
**Short:** The basic CUDA runtime call allocating linear device-resident global memory, freed with cudaFree.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @2

### cudaMallocAsync
**Short:** Stream-ordered CUDA device allocation out of a memory pool: ordered on a stream instead of synchronizing the whole device.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @2

### cudaMallocHost
**Short:** Allocates page-locked host memory so host-device copies can go asynchronously over DMA.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @3

### cudaMallocManaged
**Short:** Allocates CUDA Unified Memory addressable from host and device, with pages migrated on demand by the driver.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @3

### cudaMallocPitch
**Short:** CUDA allocator that pads 2D array rows to an aligned pitch so row-major access stays coalesced across rows.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaMemAdvise
**Short:** Unified-memory hint API marking a range read-mostly, setting its preferred location, or granting a device direct access.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @2

### cudaMemcpy
**Short:** CUDA host/device memory copy; the synchronous default form blocks the host until the transfer completes.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaMemcpy2D
**Short:** CUDA copy for pitched 2D regions, preserving row alignment so row-major access stays coalesced across row boundaries.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @3

### cudaMemcpyAsync
**Short:** CUDA call for stream-ordered host-device and device-device copies; truly asynchronous only from pinned memory.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/multi-gpu-and-collectives @3

### cudaMemGetLocationInfo
**Short:** CUDA runtime call that reports where a Unified Memory allocation now resides.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaMemPoolSetAttribute
**Short:** Tunes a CUDA memory pool, notably the release threshold deciding how much freed memory the pool keeps instead of returning it to the driver.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/memory-processes-and-os @2

### cudaMemPrefetchAsync
**Short:** CUDA call that migrates unified-memory pages to a device ahead of use, avoiding on-demand fault stalls.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaOccupancyMaxPotentialBlockSize
**Short:** CUDA Runtime call returning the block size and grid size that maximize theoretical occupancy for a kernel.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @3

### cudaPeekAtLastError
**Short:** CUDA runtime call returning the last error without clearing it; the check to place right after an async kernel launch.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### cudaStreamBeginCapture
**Short:** Starts recording ordinary stream operations into a CUDA graph instead of executing them immediately.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @3

### cudaStreamCreate
**Short:** Creates a non-default CUDA stream so kernels and copies overlap; the NonBlocking flag opts out of legacy sync.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @2

### cudaStreamCreateWithFlags
**Short:** Creates a non-default CUDA stream; the cudaStreamNonBlocking flag opts out of legacy default-stream sync.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaStreamCreateWithPriority
**Short:** Creates a CUDA stream with a scheduling priority, optionally non-blocking against the legacy default stream.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @2

### cudaStreamEndCapture
**Short:** Ends CUDA stream capture and returns the recorded cudaGraph_t, turning a stream of launches into a replayable graph.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaStreamGraphFireAndForget
**Short:** CUDA stream constant that launches a graph from the device with fire-and-forget semantics.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaStreamGraphFireAndForgetAsSibling
**Short:** CUDA stream constant that launches a graph from the device as a sibling of the launching graph.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaStreamGraphTailLaunch
**Short:** CUDA stream constant that runs a device-launched graph after the current graph finishes.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaStreamSynchronize
**Short:** CUDA call that blocks the host until one stream's queued work finishes, surfacing any deferred kernel errors.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaStreamTailLaunch
**Short:** CUDA dynamic-parallelism named stream whose grid runs only after the parent grid and all its descendants complete; under CDP2 it is how a parent observes child results.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cudaStreamWaitEvent
**Short:** Makes one CUDA stream wait on an event recorded in another, giving partial ordering without a full device sync.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @2

### cuDeviceGetDevResource
**Short:** CUDA driver call that reads a device resource such as SMs or work queues.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuDevResourceGenerateDesc
**Short:** CUDA driver call that builds a resource descriptor from resource groups for a green context.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuDevSmResourceSplitByCount
**Short:** CUDA driver call that splits an SM resource into groups, rounding counts up.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuDF
**Short:** RAPIDS GPU dataframe library with a pandas-like API.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-math-libraries @1, data-movement/batch-and-distributed-compute @2
**Link:** https://docs.rapids.ai/api/cudf/stable/

### cuDNN
**Short:** NVIDIA's tuned deep-learning primitive library: convolution, pooling, RNN, normalization and fused attention.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @3

cuDNN implements the primitives deep learning frameworks are built from -- convolution in its forward and both backward passes, pooling, normalization, activations, RNN cells, fused multi-head attention -- each with several algorithms whose relative speed depends on tensor shapes, layout and precision. That is why it offers both a heuristic mode that picks an algorithm from a model and a benchmark mode that times the candidates for your exact shapes and caches the winner (`torch.backends.cudnn.benchmark = True` is this switch), which pays off for fixed input sizes and hurts when shapes change every step. It routes eligible operations onto Tensor Cores automatically once the precision and dimension constraints are met, which is the mechanism behind most of the speedup mixed precision delivers. You almost never call it directly since PyTorch, TensorFlow and JAX link it for you -- but its version matters, because it must match the CUDA toolkit and is the usual culprit when a GPU container fails to load a shared library at import.

### cuFFT
**Short:** NVIDIA's GPU FFT library: plan-based 1D/2D/3D real and complex transforms, plans reused across calls.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

Work is organized around a plan: you describe the transform once, giving dimensionality, sizes, batch count, in-place or out-of-place, real-to-complex or complex-to-complex, and the library selects algorithms and sizes its workspace at plan time so the repeated call is just an execute on the same handle. Lengths factorable into small primes take the fast radix paths, while a large prime factor falls back to a slower general algorithm.

Reach for it for signal processing, convolution through the frequency domain, and spectral solvers where the data is already on the device. Create plans once and reuse them, since planning is the expensive part, and watch the real-to-complex layout: the output is the half spectrum with a non-obvious padding rule, and misreading it is the usual source of wrong results.

### cuGraph
**Short:** RAPIDS GPU graph analytics library with BFS, SSSP, PageRank, connected components and Louvain over cuDF edge lists.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-math-libraries @1, applied-ml/recommenders-and-graph-ml @2

### cuGreenCtxCreate
**Short:** CUDA driver call that creates a green context from a descriptor.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuGreenCtxDestroy
**Short:** CUDA driver call that destroys a green context.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuGreenCtxGetDevResource
**Short:** CUDA driver call that reads the SM count a green context holds.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuGreenCtxRecordEvent
**Short:** CUDA driver call that records an event across green contexts.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuGreenCtxStreamCreate
**Short:** CUDA driver call that creates a stream bound to a green context.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuGreenCtxWaitEvent
**Short:** CUDA driver call that makes a stream wait on an event across green contexts.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuMemGetLocationInfo
**Short:** CUDA driver call that reports where a Unified Memory allocation now resides.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuobjdump
**Short:** CUDA CLI that inspects fatbinaries and objects: SASS disassembly and the list of embedded architectures.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, devtools/compiler-toolchain-and-codegen @2

It reads the fatbinary embedded in an executable, an object file or a cubin and reports what is inside: the list of architectures compiled in, SASS disassembly for each, and the PTX the driver would JIT for an architecture not listed. It also prints per-kernel resource usage, which is how you learn a shipped binary's register and shared-memory footprint without having its source.

The common use is diagnosing a launch failure on new hardware: if the fatbinary carries SASS only for older architectures and no PTX, there is nothing for the driver to JIT and the kernel simply cannot run. It is the container-aware tool of the pair, while `nvdisasm` works on an extracted cubin and is the one that produces control-flow graphs and per-instruction analysis.

### CuPy
**Short:** NumPy/SciPy-compatible GPU array library; every op dispatches CUDA kernels via cuBLAS/cuFFT/cuSPARSE or generated code.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-math-libraries @1, gpu/kernel-programming @2, runtime-systems/collections-and-algorithms @3, gpu/gpu-portability-and-precision @3

`import cupy as cp` gives you `cp.ndarray` with the NumPy surface, so much array code ports by changing the import — but the data now lives in device memory and every operation launches a CUDA kernel. Underneath are the NVIDIA libraries (cuBLAS for linear algebra, cuFFT, cuSPARSE, cuRAND, CUB for reductions) plus kernels CuPy generates and caches itself, and when the fused kernel you need does not exist, `ElementwiseKernel`, `ReductionKernel` and `RawKernel` let you write CUDA C++ inline and call it on the same arrays.

It also exposes the machinery that decides whether the GPU actually wins: memory pools, pinned-memory pools for faster host transfers, and streams so a copy can overlap compute. The common disappointment is a workload that is transfer-bound or works on small arrays, where PCIe traffic and per-kernel launch overhead dominate and NumPy on the CPU is simply faster.

### CuPy cupy.cuda.Device.attributes
**Short:** CuPy dict of device properties (SM count, shared memory, compute capability) queried from Python.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @3

### CuPy nccl bindings
**Short:** Thin CuPy wrapper exposing raw NCCL collectives over NumPy-like GPU arrays.
**Kind:** tech
**Lang:** python
**Roles:** gpu/multi-gpu-and-collectives @1

`cupy.cuda.nccl` is a thin wrapper over the NCCL C library: build a communicator from a unique id broadcast to every rank, then call `allReduce`, `broadcast`, `reduceScatter` or `allGather` passing the raw device pointer from an array's `data.ptr`, an element count, a dtype code and a stream. There is no autograd, no process-group abstraction and no launcher, so rendezvous and rank numbering are yours to arrange.

Reach for it when a CuPy-based multi-GPU program needs real collectives and pulling in a training framework's distributed stack just for them would be absurd. If the workload is already PyTorch, use `torch.distributed`, which wraps the same library with process groups, timeouts and a launcher, and gets far more testing across topologies.

### CuPy RawKernel
**Short:** CuPy entry point for compiling and launching hand-written CUDA C++ source, including shared memory, from Python.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cupy.cuda.Event
**Short:** CuPy's Python binding for CUDA events: stream synchronization and GPU-side timing, near 1:1 with the C++ runtime.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, observability/profiling-and-performance @2

### cupy.cuda.Stream
**Short:** CuPy's stream object, a near 1:1 Python mapping of the CUDA C++ runtime stream API.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cuRAND
**Short:** NVIDIA random number generation library with host-side bulk generation and per-thread device generators.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

It offers two very different interfaces. The host API fills a device array in bulk from one generator, choosing among XORWOW, MRG32k3a, MTGP32, Philox and Sobol quasi-random sequences, which suits a kernel that consumes a pre-generated array. The device API instead gives every thread its own state, initialized from a seed plus a per-thread sequence number and offset, and drawn from inside the kernel with calls such as `curand_uniform`.

The device path is the one that bites: state is large, so initializing it on every launch costs real time and keeping it live pressures registers and occupancy. Allocate the states once and reuse them across launches, and give threads distinct sequence numbers rather than distinct seeds, which is what keeps the substreams independent and the run reproducible.

### cuSPARSE
**Short:** NVIDIA's GPU sparse linear algebra library covering CSR, COO and block-sparse matrix operations.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

It implements sparse linear algebra over the standard layouts, CSR, CSC, COO and blocked ELL, with the generic API expressing operations through descriptors: sparse matrix times dense vector, sparse times dense matrix, sparse-sparse products, format conversions and triangular solves. Many routines run in phases, a buffer-size query and an analysis pass whose result can be reused across every call sharing the same sparsity pattern.

The performance reality is that these kernels are bandwidth- and irregularity-bound: scattered access and load imbalance across rows mean a sparse multiply reaches a small fraction of what a dense GEMM does on the same card. Sparsity has to be very high before an unstructured sparse multiply beats a dense one on a GPU, which is why structured 2:4 sparsity through cuSPARSELt is the path that actually converts pruning into speed.

### cuSPARSELt
**Short:** NVIDIA library for structured-sparse (2:4) matrix multiply on tensor cores, turning pruned weights into real speedup.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, inference/quantization-and-compression @2

It targets exactly one pattern, 2:4 sparsity, meaning two zeros in every group of four contiguous weights, because that is what the sparse tensor cores on Ampere and later can consume. Pruned weights are compressed offline into a values array roughly half the original size plus a small metadata array of index bits, and the matmul reads that metadata to skip zero operands in hardware rather than in software, so the multiply itself runs faster instead of merely fitting in less memory.

The workflow is prune to the 2:4 pattern, usually with a fine-tuning pass to recover accuracy, compress once, then call the library at inference. Reach for it when weights are already in that pattern and the GEMM is the bottleneck. Arbitrary unstructured sparsity gets nothing from it, and the realized speedup lands well below the ideal because only the matmul portion of a layer changes.

### cuStreamGetGreenCtx
**Short:** CUDA driver call that returns the green context a stream is bound to.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### CuTe
**Short:** CUTLASS's C++ template layer of tensor and layout abstractions for building Hopper/Blackwell Tensor Core kernels.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/kernel-programming @2

CuTe's core abstraction is the layout, a nested pair of shapes and strides mapping a logical coordinate to an offset, with a tensor being a pointer plus a layout. Because layouts compose, divide and tile algebraically, partitioning a threadblock tile among warps, then among threads, then into the fragments a matrix instruction expects becomes layout arithmetic the compiler resolves at compile time rather than index expressions you derive by hand and get wrong.

It is the foundation CUTLASS 3.x was rebuilt on, and it is what makes recent hardware features expressible without hand-written address math: asynchronous bulk copies, warpgroup matrix instructions, and swizzled shared-memory layouts that avoid bank conflicts. Reach for it when writing a tensor-core kernel from scratch. The price is a steep learning curve, since the layout algebra must be understood before the code reads as anything but templates.

### CuTe DSL
**Short:** Python DSL over CuTe layouts for writing CUDA kernels such as FlashAttention-4 without C++.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cute.compile
**Short:** CuTe DSL function that compiles a Python kernel ahead of time and lets you read the PTX and SASS it produced.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cute.printf
**Short:** CuTe DSL call that prints resolved values from device code.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### cute::print
**Short:** CuTe function that prints a layout or tensor shape and stride as text for debugging.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @2

### cute::print_latex
**Short:** CuTe function that prints a layout as LaTeX, used to draw thread-value layout pictures.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @2

### cute::print_layout
**Short:** CuTe function that prints a 2-D layout as a table of indices.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @2

### cuTensorMapEncodeIm2col
**Short:** CUDA driver call that encodes a tensor map for im2col TMA loads.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuTensorMapEncodeTiled
**Short:** CUDA driver call that encodes a tensor map for tiled TMA loads.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### cuTile
**Short:** NVIDIA tile-based programming model for CUDA, with a Python DSL where the compiler maps tiles to threads.
**Kind:** tech
**Lang:** python, cpp
**Roles:** gpu/kernel-programming @1
**Link:** https://developer.nvidia.com/cuda/tile

### CUTLASS
**Short:** NVIDIA's header-only C++ template library for building near-cuBLAS GEMM and convolution kernels with fused epilogues.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/kernel-programming @2, gpu/gpu-portability-and-precision @3

CUTLASS decomposes a GEMM into the hierarchy the hardware actually has — threadblock tile, warp tile, instruction tile — and exposes each level as a C++ template parameter, so you assemble a kernel by choosing tile shapes, data types, a swizzle and an epilogue instead of hand-writing the loads and the tensor-core instructions. It is headers compiled into your binary with no runtime library to link, and its layout algebra is what keeps shared-memory tiles correctly padded and double-buffered.

Reach for it when cuBLAS gives you the matmul but not the fusion you need: a custom epilogue, an unusual precision, an activation folded into the output stage. The price is long compile times and template error messages that take practice to read.

### CUTLASS StreamKScheduler
**Short:** CUTLASS scheduler that splits GEMM work along K for problems with few output tiles.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### DCGM
**Short:** NVIDIA Data Center GPU Manager: fleet GPU telemetry (utilization, memory, power, thermals, ECC).
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/metrics-and-monitoring @2

Under Multi-Instance GPU a physical card is partitioned into isolated instances with their own compute slices and memory, and telemetry follows that partitioning: figures are reported per instance, and several whole-device fields either go unpopulated or describe the entire card rather than the slice. A dashboard written against an unpartitioned fleet keeps drawing regardless, quietly presenting one slice's utilisation as though it were the GPU's.

The practical consequence is that capacity decisions taken from that dashboard are wrong in both directions, since a saturated card can look idle and a full one can look like it has headroom. Handle it by labelling metrics with the instance id and profile, aggregating across instances explicitly, and checking which fields the driver actually populates. Running GPUs whole avoids the problem entirely when per-slice accounting is not needed.

### DeepEP
**Short:** DeepSeek's library of expert-parallel all-to-all dispatch and combine kernels for MoE training and inference over NVLink and RDMA.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### DeepGEMM
**Short:** DeepSeek library of FP8 GEMM kernels, compiled at run time, for dense and mixture-of-experts layers.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, inference/quantization-and-compression @3
**Link:** https://github.com/deepseek-ai/DeepGEMM

### deviceQuery
**Short:** CUDA sample binary that prints every cudaDeviceProp field, the fastest sanity check of a machine's GPU limits.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @3

It is one of the CUDA samples, a short program that walks every visible device and prints the whole `cudaDeviceProp` structure: name and compute capability, SM count, global memory, shared memory and registers per block and per SM, maximum threads per block, warp size, clock rates, L2 size, whether unified addressing and peer access are available, and the driver and runtime versions it was built against.

It answers the first question of any GPU triage, whether the runtime sees the hardware at all and whether it is the card you think it is, which makes it the standard smoke test inside a container or after a driver change. Modern toolkits no longer ship it as a binary, so you build it from the samples repository, or get the same facts from `nvidia-smi -q` and a few lines calling `cudaGetDeviceProperties` yourself.

### DirectXShaderCompiler
**Short:** Microsoft HLSL compiler based on LLVM that can emit SPIR-V.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### DPC++ compiler
**Short:** Intel's SYCL implementation and compiler (icpx/dpcpp) for single-source C++ that targets CPUs, Intel GPUs and beyond.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, devtools/compiler-toolchain-and-codegen @2, gpu/kernel-programming @2

`icpx -fsycl` compiles single-source C++ in which host code and kernels share a translation unit: the front end splits the device code out and compiles it either ahead of time for named targets or to SPIR-V for finalization by the driver, then embeds the result beside the host object. DPC++ is SYCL 2020 plus Intel extensions such as unified shared memory, subgroups and reductions, several of which were later folded into the standard itself.

Reach for it when the deployment is Intel CPUs, Arc or Data Center GPUs, or when one source genuinely must span vendors through the NVIDIA and AMD plugins. Against CUDA it trades a narrower ecosystem for portability, and the SPIR-V path means kernels are finalized at run time unless you compile ahead of time for the exact device, which is worth doing where startup latency matters.

### EventOverlap
**Short:** DeepEP interface that overlaps communication with computation on separate streams.
**Kind:** api
**Lang:** python
**Roles:** gpu/multi-gpu-and-collectives @1

### Flash Attention 2
**Short:** IO-aware fused attention kernel that cuts memory traffic and runs 2-4x faster than naive attention.
**Kind:** tech
**Lang:** python, cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/kernel-programming @2, inference/compiler-and-runtime-optimization @3

The insight is that standard attention is bound by memory traffic, not arithmetic: materializing the full sequence-by-sequence score matrix in high-bandwidth memory dominates the cost. The kernel instead walks the sequence in tiles that fit in on-chip SRAM and accumulates the softmax online, so the big intermediate matrix never exists. It is an exact algorithm, not an approximation, so results match standard attention up to floating-point reordering. The second version improves how work is partitioned across warps and cuts the non-matmul operations that the first version spent too much time on.

Reach for it whenever sequence length is long enough to matter, in training and in prefill. In practice you may already be using it without asking, because PyTorch's scaled dot product attention dispatches to a flash kernel when the dtype, head dimension and mask shape qualify; an unusual attention bias is exactly what makes it fall back to the slower path.

### Flash Attention 2/3
**Short:** Fused IO-aware attention CUDA kernels that avoid materializing the score matrix; effectively required for long context.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-math-libraries @1, inference/compiler-and-runtime-optimization @2, model-training/deep-learning-framework @3, gpu/kernel-programming @3

FlashAttention computes exact attention without ever materializing the full sequence-by-sequence score matrix in HBM. It tiles the query, key and value blocks into on-chip SRAM and accumulates the softmax with a running maximum and denominator, so memory traffic falls from quadratic to linear in sequence length and the kernel stops being bandwidth-bound. The result is numerically the same attention, not an approximation, so there is no quality tradeoff to weigh.

Version 2 improves how the work is partitioned across warps and thread blocks so the GPU stays busy at long sequence lengths; version 3 targets Hopper specifically, overlapping asynchronous memory movement with computation and supporting lower-precision formats. It is the default attention path in modern training and serving stacks, and long context is impractical without it; support is per head dimension and dtype, so an unusual configuration may fall back.

### flash-attn-3
**Short:** FlashAttention-3: Hopper-optimized fused attention kernels with async pipelining and FP8, ~75% FLOP utilization.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2, gpu/gpu-portability-and-precision @3

The Hopper rewrite exploits hardware the earlier kernels could not: the Tensor Memory Accelerator moves tiles asynchronously so loads overlap the matmul instead of stalling it, warp specialization splits producer and consumer roles across warpgroups, and the softmax of one tile is interleaved with the GEMM of the next so non-matmul work leaves the critical path. FP8 is supported with block-level scaling to keep the accuracy loss small.

It pays only on H100-class hardware, since on Ampere and earlier the instructions it is built around do not exist and version 2 remains the kernel. Coverage is also narrower than version 2 across head dimensions, masking modes and backward support, so a serving stack normally keeps both and dispatches per configuration rather than switching over wholesale.

### flash-linear-attention
**Short:** Triton fused-kernel library for linear-attention architectures such as GLA, RetNet, RWKV and Mamba-2.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2, model-training/deep-learning-framework @3

Linear-attention and state-space architectures replace softmax attention with a recurrent state update, which is cheap in theory and terrible as naive PyTorch, because a sequential scan over thousands of timesteps launches thousands of tiny kernels. The library provides the chunked formulation in Triton instead: the sequence is split into chunks, the within-chunk contribution is computed as a matmul and the cross-chunk contribution through the recurrent state, so the GPU sees a few large tensor-core operations.

It covers GLA, RetNet, RWKV variants, Mamba-2 style updates and related designs, with fused forward and backward kernels and both recurrent and chunked modes so decoding and training each use the right one. Reach for it when training or serving one of these architectures; for standard softmax attention the flash-attention kernels are the equivalent layer and are far more widely tested.

### FlashAttention
**Short:** IO-aware fused attention kernels that tile QK^V in SRAM, avoiding the materialized N-by-N attention matrix.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-math-libraries @1, inference/compiler-and-runtime-optimization @2, gpu/kernel-programming @3

The kernel fuses the whole attention block, the query-key product, the scaling, the mask, the softmax and the value multiply, into one pass that tiles the sequence and keeps intermediates in shared memory and registers. What makes it exact rather than approximate is online softmax: each tile updates a running row maximum and a running normalizer, and the already-accumulated output is rescaled whenever the maximum moves, so the result matches the unfused computation up to floating-point reassociation.

The backward pass makes the same bargain in the other direction, recomputing scores from saved statistics instead of storing the score matrix, trading arithmetic that is cheap here for bandwidth that is not. That is why it cuts activation memory during training as much as it improves speed, and why long-context training plans simply assume it is present rather than treating it as an optimization.

### GFXReconstruct
**Short:** Vulkan SDK tool that captures and replays API calls.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### glslang
**Short:** Khronos GLSL compiler front end that produces SPIR-V for Vulkan.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### glslc
**Short:** GCC-style compiler driver over glslang that builds GLSL to SPIR-V for Vulkan.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### Gluon
**Short:** Lower-level sibling language shipped inside the Triton repository, exposing tile layouts, shared memory and warp specialization explicitly.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1

Triton's bargain is that the compiler picks the layouts: you write block-level tile code and it decides how a tile maps onto warps, lanes and shared memory. Gluon gives that decision back to the kernel while reusing the same compiler stack and the same Python surface, which is what puts CUTLASS-grade control within reach without moving to C++ templates.

It is an expert path, worth taking only once a profiler shows the layout Triton chose is the bottleneck -- typically a kernel chasing the newest tensor-core and warp-specialization features. For everything else, the automation being removed here is the reason to use Triton in the first place.

### Google Cloud TPU
**Short:** Google custom tensor processing units, rented through Google Cloud for training and inference, programmed with JAX, PyTorch and TensorFlow.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://cloud.google.com/tpu

### gpudebug
**Short:** CLI to navigate Metal GPU traces from scripts and agents.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### GPUDirect RDMA
**Short:** NVIDIA capability letting a NIC DMA straight into GPU memory, skipping host bounce buffers on inter-node traffic.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, runtime-systems/io-networking-and-syscalls @3

The GPU exposes a window of its memory through a PCIe base-address register, and a kernel module, either `nvidia-peermem` or the newer dma-buf path, hands those physical addresses to the NIC driver so the adapter's DMA engine reads and writes device memory directly. An arriving message therefore lands in GPU memory without a staging copy into host RAM and a second copy across PCIe, removing both the latency of the bounce and the CPU work of driving it.

It is what lets multi-node NCCL and MPI collectives reach line rate, and topology decides whether you get it: the GPU and the NIC should sit under the same PCIe switch or root complex, which is why dense nodes are built with a NIC per GPU pair. Check the paths with `nvidia-smi topo -m`, because when a transfer has to cross sockets it silently falls back to the host path and only the throughput tells you.

### GPUDirect Storage
**Short:** NVIDIA cuFile data path that DMAs data between NVMe or network storage and GPU memory without a bounce buffer in host memory.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, runtime-systems/io-networking-and-syscalls @2

### GPUDirect-TCPX
**Short:** Google Cloud GPU networking for A3 VMs that moves data between GPU memory and the NIC over TCP without host-memory copies; TCPXO is the A3 Mega variant.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1

### Gunrock
**Short:** Research GPU graph library with a frontier-centric programming model.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### Helion
**Short:** PyTorch kernel DSL that writes ops in hl.tile loops and lowers to Triton.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1

### HIP
**Short:** AMD C++ runtime API and kernel language in ROCm that mirrors CUDA, so one source builds for AMD and NVIDIA GPUs.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, gpu/kernel-programming @1

### HIP IPC
**Short:** HIP calls for sharing device memory between processes through IPC handles.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### HIP peer API
**Short:** HIP peer access calls such as hipDeviceEnablePeerAccess and hipMemcpyPeer.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### hipBLAS
**Short:** AMD ROCm BLAS library with a cuBLAS-like API.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### hipBLASLt
**Short:** AMD ROCm library for fused mixed-precision GEMM.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### hipcc
**Short:** AMD HIP compiler driver that targets AMDGPU through --offload-arch.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-portability-and-precision @2

### hipconfig
**Short:** ROCm script that prints the HIP platform, compiler and paths, used by legacy build wrappers.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

### hipCUB
**Short:** CUB-compatible wrapper that uses rocPRIM on AMD and CUB on NVIDIA.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### hipDeviceGetAttribute
**Short:** HIP call that reads a device attribute such as warp size or SM count.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### hipDeviceProp_t
**Short:** HIP struct with device properties such as gcnArchName and warpSize.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### hipexamine-perl.sh
**Short:** HIPIFY script that scans CUDA sources with the Perl translator and reports how many CUDA calls each file uses, without changing files.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-portability-and-precision @1

### hipexamine.sh
**Short:** HIPIFY script that scans CUDA sources with the Clang translator and reports conversion statistics per file, without changing files.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-portability-and-precision @1

### hipFFT
**Short:** ROCm FFT library with a cuFFT-like API that HIPIFY maps cuFFT calls to.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

### hipFile
**Short:** ROCm library for direct storage-to-GPU file I/O, the HIP counterpart of NVIDIA cuFile.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

### HIPIFY
**Short:** AMD tool that translates CUDA source code to HIP.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

### hipify-clang
**Short:** AMD tool that translates CUDA source to HIP by parsing the real AST, more accurate than the text-pattern hipify-perl.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, devtools/compiler-toolchain-and-codegen @2

It is a Clang-based tool, so it parses the translation unit into a real syntax tree using your include paths and macro definitions, then rewrites CUDA constructs from that: allocation and copy calls become their HIP equivalents, kernel launches are rewritten, and CUDA library calls map onto the ROCm counterparts. Because it type-checks first it handles macros, templates and conditional compilation correctly, and it reports what it could not translate instead of leaving a plausible-looking wrong token behind.

Use it on real projects, where a pattern matcher would mangle anything hidden behind a macro. The price is that the source must actually compile, so the CUDA headers and the right flags have to be present, which is more setup than the alternative. Either way the output is a starting point: tuning for a different memory hierarchy and a 64-lane wavefront is not something a translator can do for you.

### hipify-perl
**Short:** Text-pattern translator rewriting CUDA source into HIP for AMD GPUs; the lighter sibling of hipify-clang.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, devtools/compiler-toolchain-and-codegen @2

It is a text substitution script, a large table of CUDA identifiers mapped to HIP names applied with regular expressions and no understanding of the code. Because it needs no compiler, no headers and no build configuration, it runs over a directory of sources in seconds and can convert files that would not even compile on the machine running it, which is exactly why it is the tool people try first.

That is also its limit. Anything hidden behind a macro, a template parameter or a conditional include is invisible to it, and a wrongly substituted token looks correct until the build fails or, worse, succeeds and behaves differently. Reach for it to survey how much of a codebase is mechanically portable; for the migration you intend to keep, hipify-clang's syntax-tree translation is the one to trust.

### hipRAND
**Short:** ROCm random number library with a cuRAND-like API over rocRAND.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

### hipRTC
**Short:** HIP runtime compilation library, split out of HIP since 7.0.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### hipSOLVER
**Short:** ROCm dense linear solver library with a cuSOLVER-like API.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

### hipSPARSE
**Short:** ROCm sparse linear algebra library with a cuSPARSE-like API over rocSPARSE.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

### hipTensor
**Short:** ROCm tensor contraction and permutation library, the HIP counterpart of cuTENSOR.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

### IBGDA
**Short:** InfiniBand GPUDirect Async: a GPU kernel posts RDMA work requests with no CPU in the path.
**Kind:** concept
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### In-kernel assert
**Short:** assert() inside a CUDA kernel: aborts and prints file, line and thread on failure; compiled out under NDEBUG.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### In-kernel printf
**Short:** Device-side printf writing into a fixed circular FIFO; unordered across threads and silently overwritten on overflow.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### InfiniBand
**Short:** Lossless, credit-based RDMA network fabric standard used for GPU cluster scale-out networks.
**Kind:** spec
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, runtime-systems/io-networking-and-syscalls @2

### Instruments
**Short:** Apple profiler with a GPU timeline, limiter counters and Metal bandwidth data.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/profiling-and-performance @2

### Intel Gaudi 3
**Short:** Intel AI accelerator for training and inference, with built-in Ethernet networking.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://www.intel.com/content/www/us/en/products/details/processors/ai-accelerators/gaudi.html

### Intel oneAPI
**Short:** Intel's SYCL toolchain and library stack: icpx/dpcpp compilers plus oneMKL and oneDNN math and DNN libraries.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, gpu/gpu-math-libraries @2, devtools/compiler-toolchain-and-codegen @3

The toolkit is the `icx` and `icpx` compilers plus a set of libraries with one interface across devices: oneMKL for BLAS, FFT and solvers, oneDNN for deep-learning primitives, oneTBB for host threading, oneCCL for collectives and oneDAL for classical analytics. VTune and Advisor come with it for hotspot, roofline and offload analysis, and the same library call dispatches to the CPU's AVX-512 and AMX paths or to an Intel GPU depending on the queue it is submitted to.

Reach for it when the hardware is Intel and one source should span CPU, integrated GPU and discrete GPU. Outside that case the libraries are the more common entry point than the compiler, since PyTorch and OpenVINO call oneDNN and oneMKL underneath whether or not you ever write a line of SYCL yourself.

### Intel XPU Manager
**Short:** Intel tool for monitoring, diagnosing and managing Intel data center GPUs, with the xpumd daemon, health checks and Prometheus metrics.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/metrics-and-monitoring @2

### kernel<<<grid, block, shmem, stream>>>()
**Short:** CUDA triple-chevron launch syntax choosing grid, block, dynamic shared memory and stream; also launches child kernels.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### Khronos OpenCL SDK
**Short:** Vendor-neutral OpenCL headers and loader that enumerate installable client drivers for cross-vendor GPU compute.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, gpu/kernel-programming @2

The SDK is not a driver. It packages the official headers, the C++ bindings and the ICD loader, the library your program links against, which at run time reads the vendor entries installed on the machine and forwards every call into whichever installable client drivers are present. That indirection is what lets a single binary enumerate an NVIDIA GPU, an AMD GPU, an Intel integrated GPU and a CPU runtime as platforms and choose among them.

Reach for it when cross-vendor reach matters more than peak performance, particularly on hardware CUDA does not cover such as FPGAs, embedded GPUs and older silicon. The realities to plan for are that kernels are strings compiled at run time, that vendor support for newer OpenCL versions is uneven, and that vendor-specific tuning still decides speed even though the same source compiles everywhere.

### Kokkos
**Short:** C++ performance-portability library: one parallel_for and View source compiles to CUDA, HIP, SYCL, OpenMP or serial CPU.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

You express a loop as `Kokkos::parallel_for` over an execution space and your arrays as `Kokkos::View`s whose memory layout is chosen by policy, then select the backend at build time. The layout switch is the part a hand port keeps getting wrong: the same array wants row-major on a CPU and column-major on a GPU for coalescing, and here that is a template parameter rather than a rewrite.

It is heavily used in national-laboratory and HPC codebases, where a simulation has to outlive several generations of accelerator. The costs are a C++ template idiom the whole team has to learn and a ceiling set by the abstraction rather than by the hardware, so a kernel that dominates the runtime may still be worth writing natively.

### KosmicKrisp
**Short:** Mesa Vulkan 1.4 driver that runs on Metal 4 on Apple silicon, in the Vulkan SDK.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

### launch_bounds
**Short:** CUDA per-kernel compiler hint capping registers for a target block size; preferred over a file-wide maxrregcount.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @3

### libcu++
**Short:** CUDA's C++ standard library for device code: C++20-style atomics with explicit memory order and thread scope.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @2

It is the CUDA C++ standard library: heterogeneous implementations of standard components usable in both host and device code under `cuda::std::`, plus CUDA-specific extensions under `cuda::`. The concurrency layer is the important part, because `cuda::atomic` and `cuda::atomic_ref` carry an explicit thread scope alongside the memory order, so you state whether a synchronization must be visible within a block, across the device or across the system, and `cuda::barrier` and `cuda::pipeline` express asynchronous shared-memory staging.

Reach for it instead of raw `atomicAdd` and `__threadfence` whenever a kernel does real inter-thread synchronization: a block-scoped atomic compiles to weaker and faster instructions than a system-scoped one, and the memory model is specified rather than folklore. It ships with the toolkit inside CCCL alongside Thrust and CUB, and the subset of the standard library it covers grows with each release.

### libcudadevrt
**Short:** CUDA device runtime library that must be linked for any translation unit launching kernels from the device.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @2

Dynamic parallelism, a kernel launching another kernel, is not free-standing code. The device-side launch compiles to a call into this static library, which holds the runtime that queues the child grid, tracks the parent-child dependency and implements the device-side portion of the runtime API. Because it is a separate library linked into the device image, the translation unit must be compiled as relocatable device code with `-rdc=true` and then linked with `-lcudadevrt`.

Getting it wrong shows up as a link error naming a device launch symbol, which is why the two flags are always mentioned together. It only matters if you actually issue device-side launches. Note that relocatable device code also disables some whole-program device optimizations, so enable it for the translation units that need it rather than across the entire build.

### llvm-objdump
**Short:** LLVM tool that disassembles object files, including AMDGPU code objects.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### Mesa RADV
**Short:** Default open-source AMD Vulkan driver on Linux.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, gpu/kernel-programming @2

### Metal
**Short:** Apple's GPU compute and graphics API with MSL kernels, plus MPS and MPSGraph tuned primitive libraries.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, gpu/kernel-programming @2, gpu/gpu-math-libraries @3

Kernels are written in the Metal Shading Language, a C++-based dialect, and compiled either ahead of time into a library or from source at run time. The host API is explicit and object-based: a device, a command queue, command buffers holding encoders, and pipeline state objects built once from a compiled function. Apple silicon has unified memory, so a buffer is visible to CPU and GPU with no copy, and the cost model is cache coherence and storage mode rather than PCIe transfers.

It is the only first-class compute path on Apple hardware, and it is what PyTorch's MPS backend, llama.cpp's Metal backend and Core ML's GPU path sit on. Reach for it for on-device inference and Mac-native tooling. There is no portability story at all, so cross-platform code targets it indirectly through an abstraction layer or through one of those higher-level runtimes.

### Metal API Validation
**Short:** Metal debug layer that finds host-side API misuse.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### Metal compiler
**Short:** Apple compiler that turns MSL into Metal IR and links a .metallib.
**Kind:** tech
**Lang:** *
**Roles:** gpu/kernel-programming @1

### Metal Feature Set Tables
**Short:** Apple tables of Metal GPU family features and limits.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-portability-and-precision @1

### Metal Performance HUD
**Short:** Metal overlay that shows frame time, GPU time and memory.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### Metal Performance Primitives
**Short:** Metal 4 tensor operations in MSL, such as matmul2d and convolution2d.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-math-libraries @1

### Metal Performance Shaders
**Short:** Apple's tuned GPU kernel library plus the MPSGraph API, the compute stack for Apple silicon.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/gpu-portability-and-precision @2

MPS is the tuned kernel library, covering matrix multiply, convolution, pooling, normalization, reductions and image operations, hand-written per GPU family so you are not authoring shading-language kernels for standard work. MPSGraph sits above it as a deferred graph API: you build the computation symbolically and it fuses and schedules the operations and places them on the GPU or the Neural Engine, so a whole model runs from one compile rather than one encoder per layer.

This is the layer PyTorch's `mps` device and Core ML's GPU path call into, so most people use it without writing against it directly. Reach for it when building a Mac or iOS application around a model and you want the tuned primitives without a framework. Expect gaps, since coverage of unusual operations lags CUDA's and the fallback is a hand-written Metal kernel.

### Metal shader logging
**Short:** Metal 3.2 feature that writes os_log messages from MSL.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### Metal Shader Validation
**Short:** Metal instrumented shaders that find memory, resource and cast errors.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### Metal Shading Language
**Short:** C++17-based language for writing GPU kernels and shaders on Apple GPUs.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### metal-ar
**Short:** Apple Metal tool that archives compiled Metal IR files into a library before linking a .metallib.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, devtools/build-and-dependency-management @2

### MIG
**Short:** NVIDIA Multi-Instance GPU: hardware partitioning of an A100/H100 into isolated slices shared by several workloads.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, platform-delivery/kubernetes-and-orchestration @3, inference/model-server @3

The partition is in hardware rather than in the scheduler: a GPU instance receives its own slice of SMs, its own memory-controller channels and L2 slices, and its own framebuffer, so one tenant's memory traffic cannot steal bandwidth from another and a fault in one instance does not take the others down. Each instance appears as a separate device with its own identifier, and containers are assigned one through the device plugin exactly as they would be assigned a whole GPU.

Reach for it when several small models or several users must share a card with hard isolation and predictable latency, which is the case MPS handles badly because it shares SMs. The constraints are real: profiles are fixed sizes rather than arbitrary fractions, reconfiguration requires draining the GPU, a job cannot span instances, and no workload can use more than its partition even when the rest of the card sits idle.

### MIG partitioning per replica
**Short:** Splitting an A100/H100 into MIG slices and pinning one server replica per slice for hard memory and SM isolation.
**Kind:** concept
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, inference/model-server @2

The pattern is to configure a card into fixed instances, expose them through the Kubernetes device plugin, and schedule one model-server replica per instance so a replica's request for a GPU resolves to a slice rather than the whole board. Each replica then owns a private framebuffer and a private share of SMs and memory bandwidth, so a traffic spike on one model cannot evict another's weights or starve its decode loop.

It suits fleets of small and medium models that individually cannot fill a card and must not interfere with each other. The tradeoffs are that a replica stays capped at its slice even when neighbours are idle, that the coarse profile sizes strand some capacity, and that changing the layout means draining the node. Where isolation is not actually required, MPS or plain multi-instance serving packs the same GPU more tightly.

### MIOpen
**Short:** AMD ROCm library of DNN primitives, the cuDNN counterpart.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### mlx.core.metal
**Short:** MLX module with start_capture, stop_capture and device_info.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1

### mma.sync
**Short:** The PTX warp-level matrix-multiply-accumulate instruction that Tensor Cores actually execute.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-portability-and-precision @2

### MoltenVK
**Short:** Vulkan layer that runs on top of Metal through SPIRV-Cross.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

### MPI
**Short:** The HPC message-passing standard for multi-process, multi-node jobs; commonly bootstraps NCCL rendezvous across nodes.
**Kind:** spec
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, model-training/distributed-training @2, data-movement/batch-and-distributed-compute @3

The model is fixed-size process groups, ranks within a communicator, and explicit messages: point-to-point sends and receives in blocking and non-blocking forms, and collectives including barrier, broadcast, reduce, allreduce, allgather and alltoall, over derived datatypes that describe non-contiguous buffers. It is a specification with several implementations, notably Open MPI and MPICH with their vendor derivatives, and CUDA-aware builds accept device pointers so a transfer can use GPUDirect instead of staging through the host.

In GPU work its usual job is the bootstrap rather than the data path: a launcher starts one rank per GPU and supplies the rank, world size and rendezvous information that NCCL or `torch.distributed` then use for the collectives carrying the tensors. Reach for MPI itself in HPC codes and for host-side coordination; for gradient reduction between GPUs, NCCL is the faster and better-tuned path.

### mpirun
**Short:** MPI process launcher that starts one rank per GPU and sets the rendezvous environment NCCL and torch.distributed need.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, model-training/distributed-training @2

It is the launcher: given a host list or a scheduler allocation it starts the requested number of processes across nodes, wires up their standard streams, and injects the environment each rank needs, namely its rank, the world size and the addresses used to find the others. Binding options control which cores and NUMA node a rank lands on, which matters because a rank pinned to the wrong socket reaches both its GPU and its NIC the long way around.

In GPU training it is often used purely as a bootstrap for a stack that does its own communication, one rank per GPU with NCCL carrying the tensors. Under Slurm, `srun` usually replaces it and takes the allocation directly, and `torchrun` is the PyTorch-native equivalent that is simpler when the job is a single PyTorch script rather than a mixed MPI application.

### MPS
**Short:** NVIDIA Multi-Process Service letting several processes share one GPU's SMs, packing inference fleets tighter.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, inference/model-server @2, runtime-systems/memory-processes-and-os @3

Without it, kernels from different processes time-slice the GPU: only one context is active at a time, and the switching wastes the SMs that a small kernel could never fill on its own. MPS inserts a server process that funnels clients' work into a single context so their kernels are genuinely resident together. On Volta and later each client keeps its own address space, and an active-thread-percentage setting caps how much of the SM pool one client may occupy.

Reach for it when several processes each run kernels too small to fill the GPU, such as an inference fleet of small models or MPI ranks sharing a card. The isolation is soft: clients share memory capacity with no hard quota, and a fatal fault in one can take down the server and its peers. Where the blast radius must be bounded, MIG's hardware partitioning is the correct answer instead.

### MPSGraph
**Short:** Apple framework that builds and runs compute graphs on the GPU, with Neural Accelerator use on M5.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-math-libraries @1

### MTLCaptureManager
**Short:** Metal API for programmatic GPU capture to Xcode or a .gputrace file.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### MTLCompileOptions
**Short:** Metal class that sets run-time compile options such as math mode.
**Kind:** api
**Lang:** *
**Roles:** gpu/kernel-programming @1

### MTLCounterSampleBuffer
**Short:** Metal buffer that samples GPU counters and timestamps.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### mx.fast.metal_kernel
**Short:** MLX call that builds JIT custom Metal kernels from Python.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### MXFP4
**Short:** OCP Microscaling 4-bit floating point format that shares one scale across a block of 32 values.
**Kind:** spec
**Lang:** *
**Roles:** gpu/gpu-portability-and-precision @1, inference/quantization-and-compression @2
**Link:** https://www.opencompute.org/documents/ocp-microscaling-formats-mx-v1-0-spec-final-pdf

### NCCL
**Short:** NVIDIA's topology-aware GPU collective library (AllReduce, AllGather) under most multi-GPU training stacks.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1, model-training/distributed-training @2

NCCL implements the collective operations distributed training is built from — AllReduce, AllGather, ReduceScatter, Broadcast — and picks a ring or tree algorithm matched to the machine's actual topology, so a reduction crosses NVLink where it can and PCIe or the network only where it must. PyTorch DDP, FSDP, DeepSpeed and tensor-parallel inference all bottom out here.

You rarely call it directly; you notice it when scaling stalls, and the first move is to measure achieved bus bandwidth with `nccl-tests` before blaming the model. Topology also dictates architecture: an interconnect that is fast inside a node and slow between nodes is why tensor parallelism stays within a node while data or pipeline parallelism spans them.

### NCCL device API
**Short:** NCCL device-side API for GPU-initiated communication, with LSA pointers and barriers.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### NCCL EP
**Short:** NCCL expert-parallel library for MoE dispatch and combine on LSA and GIN.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### NCCL fault tolerance
**Short:** NCCL features to abort hung collectives and drop failed ranks without restarting the job.
**Kind:** concept
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### nccl-tests
**Short:** NVIDIA's benchmark suite that measures achieved collective bandwidth (all-reduce busbw) against a topology's ceiling.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1, gpu/gpu-profiling-and-debugging @2

These are MPI-launched benchmark binaries — `all_reduce_perf`, `all_gather_perf`, `broadcast_perf` and friends — that sweep a range of message sizes and report, for each, the achieved algorithm bandwidth and bus bandwidth. Bus bandwidth is the number you compare against hardware: NVLink or PCIe between GPUs inside a node, and the NIC line rate across nodes.

Run it before you profile a slow distributed training job. In a few minutes it separates "the interconnect, topology or NCCL environment is misconfigured" from "the model code is the problem", which is otherwise an expensive thing to work out from training throughput alone. It is also the standard smoke test after any driver, firmware, topology or container-image change on a GPU cluster, precisely because a silent fallback to a slower transport looks exactly like a normal run.

### nccl4py
**Short:** Python bindings for NCCL.
**Kind:** tech
**Lang:** python
**Roles:** gpu/multi-gpu-and-collectives @1

### ncclCommInitRankConfig
**Short:** Initializes an NCCL communicator with an explicit ncclConfig_t, enabling non-blocking init, split-share and a chosen CGA cluster size.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### ncclCommSplit
**Short:** Carves a sub-communicator out of an existing NCCL communicator without a second rendezvous - the tensor-parallel and pipeline-parallel sub-group pattern.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### ncclCommWindowRegister
**Short:** NCCL call that registers a buffer as a symmetric memory window across ranks.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### ncu-ui
**Short:** Nsight Compute's GUI for exploring .ncu-rep kernel profiles; the same data the CLI collects, browsable per kernel.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

It opens the report files the command-line kernel profiler writes, which is the normal workflow on a cluster: collect headless on the GPU node, copy the report to a laptop, explore it there. The interface groups a kernel's counters into sections, covering speed of light against the roofline, memory workload with its transaction and sector breakdown, scheduler and warp-stall statistics, and occupancy with its limiting factor, each metric carrying a description and a rule-based hint.

Two things are hard to get from the command line. Source view interleaves CUDA, PTX and SASS with per-line stall attribution when the binary was built with `-lineinfo`, and baseline comparison diffs two reports so an optimization's effect on every counter is visible at once. Reach for it after the CLI has told you which kernel is worth studying, not as the way to find that kernel.

### NIXL
**Short:** NVIDIA Inference Xfer Library that moves KV cache and tensors between GPUs, hosts and storage over UCX, libfabric, GDS and object-store backends.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1, caching/semantic-and-llm-cache @2

### NPKit
**Short:** Fine-grained trace events inside RCCL collective kernels.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### NPP
**Short:** NVIDIA Performance Primitives: GPU image and signal routines for resize, colour conversion and JPEG decode.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, applied-ml/vision-speech-and-multimodal @2

The library is a large set of primitives for images and signals, grouped by data type and channel count, with the names encoding both so that a call site states the pixel format and the region-of-interest convention it is using. Coverage runs to resizing and warping, colour-space conversion, filtering and morphology, arithmetic and logical operations, statistics and histograms, plus one-dimensional signal routines, and the calls take stream contexts so preprocessing composes into the same stream as the model.

Reach for it to keep a vision pipeline's preprocessing on the GPU, so decoded frames never make a round trip to the CPU for a resize and a normalize before inference. Two cautions: the functions are low level and easy to misuse on channel order and ROI arithmetic, and for a full decode-and-transform pipeline the higher-level DALI is usually far less code for the same result.

### Nsight Compute
**Short:** NVIDIA per-kernel CUDA profiler: occupancy, memory throughput, bank conflicts, warp-stall and Tensor-Core metrics.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @3

It works by replaying each kernel launch several times, collecting a different set of hardware counters on each pass and combining them into one report. That is why the kernel must be deterministic and free of cross-launch side effects, and why the wall time it reports is not the wall time your application sees. Scoping matters: without a kernel-name filter or a launch count, a run tries to profile every launch in the program.

The report answers one question well, which is what limits this kernel. Speed of light gives compute and memory utilization against the hardware roofline, the memory section shows requested versus transferred sectors, the scheduler section attributes cycles to specific stall reasons, and the occupancy section names its own limiter. It says nothing about host code, multi-GPU behaviour or which kernel matters, so start with a timeline profiler.

### Nsight Compute Roofline chart
**Short:** Nsight Compute view plotting a kernel against the memory and compute roofs, showing which limit it is hitting.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/profiling-and-performance @3

### Nsight Compute — "Occupancy" section
**Short:** Profiler section giving theoretical vs achieved occupancy, the binding limiter and warp-stall reasons.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### Nsight Compute — Memory Workload Analysis
**Short:** Nsight Compute report section: load/store transactions, sectors requested vs needed, DRAM/L2 throughput vs peak.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### Nsight Graphics
**Short:** NVIDIA frame debugger and profiler for Vulkan and Direct3D.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### Nsight Systems
**Short:** NVIDIA whole-application timeline profiler showing CPU/GPU overlap, kernel launches, copies and stream concurrency.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/profiling-and-performance @2

It samples the whole process (CUDA API calls, kernel executions, memory copies, NVTX ranges, CPU threads and OS scheduling) onto one correlated timeline, so what you actually see is where the gaps are: a GPU idle while the CPU prepares the next launch, copies that never overlap compute, a wall of tiny kernels produced by a Python loop. Overhead is low enough, a few percent, to profile a realistic run instead of a microbenchmark. Start every investigation here to find which phase is slow, then move to Nsight Compute for the per-kernel counters that explain why that one kernel is slow. Reaching for Compute first is the common mistake, since it will happily help you perfect a kernel the timeline shows contributes almost nothing.

### nsys-ui
**Short:** GUI viewer for Nsight Systems and Nsight Compute reports, for interactive exploration of timelines and kernel counters.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/profiling-and-performance @2

It is the desktop front end for the Nsight family's report files. It reads timeline reports with rows for CPU threads, CUDA API calls, kernels, memory copies, NVTX ranges and NCCL activity, and it can also open kernel-profiler reports. The timeline is where the analysis happens: zoom into one training step, correlate a launch on the API row with its execution on the GPU row, and read the gaps between them rather than the bars themselves.

The normal workflow is headless collection on the machine with the GPU and interactive analysis elsewhere, which matters because a trace of a realistic step is large; remote profiling over SSH is also supported. What it cannot tell you is why one kernel is slow, because that needs the replayed hardware counters the kernel profiler collects.

### Numba
**Short:** JIT compiler that turns decorated Python functions into machine code or CUDA PTX via LLVM/NVVM.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2

Decorate a function with `@njit` and Numba compiles it through LLVM to machine code on its first call, specializing on the argument types it sees; loops over NumPy arrays and scalar math then run at roughly C speed with the GIL optionally released. It understands a subset of Python and NumPy — dictionaries of mixed types, arbitrary objects, and most library calls are outside it, and nopython mode makes that a hard error rather than a silent slow path.

`@cuda.jit` compiles a function to PTX through NVVM, and there you write real CUDA: thread and block indices, shared memory, explicit device transfers. Reach for it for tight numeric loops that vectorization cannot express, or to prototype a kernel in Python before writing C++; remember that the first call pays compilation, so measure the second.

### Numba CUDA
**Short:** Numba's CUDA backend: write GPU kernels in Python with JIT compilation, shared memory and warp intrinsics.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @3

You write the kernel as a Python function under `@cuda.jit`, index it with `cuda.grid(1)` or the raw block and thread attributes, and launch it with the `kernel[blocks, threads]` subscript syntax; Numba compiles to PTX on first call, so you get the same thread-level model as CUDA C++ without leaving Python or invoking nvcc. It exposes the pieces that make a kernel fast rather than merely correct -- `cuda.shared.array` for static shared memory (a zero-shaped array plus a launch-time byte count for dynamic), `cuda.syncthreads()`, atomics, and the warp intrinsics such as `shfl_sync` and ballot. What it does not give you is the Cooperative Groups grid-wide API, and the Python subset allowed inside a kernel is narrow: typed arrays and scalars, no objects, no allocation. Reach for it to prototype or ship a custom kernel inside a Python stack; CuPy is the better answer when a library routine already exists, and Triton is usually less work for block-level tiled kernels.

### Numba cuda.atomic
**Short:** Numba's device-side atomic operations for CUDA kernels written in Python; no grid-wide cooperative sync binding.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### Numba cuda.jit
**Short:** Numba decorator that compiles a Python function into a CUDA kernel, exposing shared and local memory directly.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2

### numba-cuda
**Short:** NVIDIA-maintained package supplying Numba's CUDA target; installing numba alone no longer provides numba.cuda, so @cuda.jit needs it.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1

The CUDA target moved out of Numba core and is developed and shipped by NVIDIA as its own distribution, with a `[cu12]` or `[cu13]` extra that pulls the matching CUDA runtime wheels. Nothing about the source changes -- `from numba import cuda` and every decorator below it are identical -- so the whole consequence is a packaging one.

The failure mode is a requirements file listing only `numba` and expecting `@cuda.jit` to work. A library whose CUDA target is load-bearing should depend on `numba-cuda` rather than on `numba`.

### numba.cuda device attributes
**Short:** Numba CUDA device query exposing SM count, register file and shared-memory limits for launch heuristics in Python.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @3

### NUMBA_CUDA_DEBUGINFO
**Short:** Numba env flag emitting device debug info so register and local-memory placement is visible for Python kernels.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2

### nvcc
**Short:** The CUDA compiler driver: splits host/device code and compiles .cu sources to PTX and SASS.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @1

nvcc is a driver rather than a compiler: it splits a `.cu` file into host and device code, hands the host part to the system compiler (gcc, clang or MSVC), compiles the device part through NVVM to PTX and then `ptxas` to SASS, and links everything into one binary. `-arch` and `-gencode` decide what goes into that binary — SASS for the architectures you target, plus PTX as a forward-compatible fallback the driver JITs on newer GPUs — which is why a kernel silently fails to launch on hardware nobody compiled for.

Three flags earn their keep: `-lineinfo` so profilers can attribute samples to source lines, `--ptxas-options=-v` to print per-kernel register and shared-memory usage (the numbers that decide occupancy), and `-G` for device-side debugging, which disables optimization and must never be used for measurements.

### nvcuda::wmma
**Short:** CUDA C++ warp-level matrix-multiply-accumulate API exposing tensor-core fragments for hand-written fused kernels.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, gpu/kernel-programming @2

### nvdisasm
**Short:** CUDA toolkit disassembler that prints SASS from a .cubin, independent of cuobjdump.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1, devtools/compiler-toolchain-and-codegen @2

It disassembles a cubin, an ELF holding device code for one architecture, into SASS, the instruction set the SM actually executes. Beyond a linear listing it emits control-flow and call graphs in DOT form for rendering, prints the per-instruction control information the scheduler encodes, and, given a `-lineinfo` build, attributes each instruction to the source line it came from.

Reach for it when the question is what the compiler really emitted: whether a loop was unrolled, whether a local array spilled into local memory, whether the tensor-core instruction you expected is present at all. Note the division of labour with `cuobjdump`, which understands fatbinary containers inside executables and delegates the disassembly, while this tool works on an extracted cubin and owns the graph and analysis output.

### NVFP4
**Short:** NVIDIA 4-bit floating point format with block scaling, run by fifth-generation Tensor Cores on Blackwell.
**Kind:** spec
**Lang:** *
**Roles:** gpu/gpu-portability-and-precision @1, inference/quantization-and-compression @2
**Link:** https://developer.nvidia.com/blog/introducing-nvfp4-for-efficient-and-accurate-low-precision-inference/

### NVIDIA B200
**Short:** Blackwell data-center GPU with fifth-generation Tensor Cores and FP4 support.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://www.nvidia.com/en-us/data-center/dgx-b200/

### NVIDIA DGX Spark
**Short:** Desktop AI computer built on the GB10 Grace Blackwell chip with 128 GB of unified memory.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://www.nvidia.com/en-us/products/workstations/dgx-spark/

### NVIDIA GB200 NVL72
**Short:** Liquid-cooled rack that joins 72 Blackwell GPUs and 36 Grace CPUs in one NVLink domain.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1, gpu/multi-gpu-and-collectives @2
**Link:** https://www.nvidia.com/en-us/data-center/gb200-nvl72/

### NVIDIA H100
**Short:** Hopper data-center GPU with fourth-generation Tensor Cores and an FP8 Transformer Engine.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://www.nvidia.com/en-us/data-center/h100/

### NVIDIA H200
**Short:** Hopper GPU with 141 GB of HBM3e memory and 4.8 TB/s of bandwidth.
**Kind:** tech
**Lang:** *
**Roles:** gpu/accelerator-hardware @1
**Link:** https://www.nvidia.com/en-us/data-center/h200/

### NVIDIA Nsight
**Short:** NVIDIA's GPU profiling and debugging tool family (Systems, Compute, Graphics) for kernel and timeline analysis.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/profiling-and-performance @3

Two of the tools are the ones you actually reach for. Nsight Systems is the timeline profiler: it shows CPU threads, CUDA API calls, kernel executions, memory copies and your own annotated ranges on one axis, which is how you discover that the GPU is idle waiting on the data loader rather than slow. Nsight Compute is the per-kernel profiler, reporting occupancy, achieved memory and compute throughput, roofline position and the stall reasons behind them.

Use them in that order: the timeline tells you which kernel matters, the kernel profiler tells you why it is slow. They replace nvprof on current GPU architectures. One thing to keep in mind is that the kernel profiler replays each kernel several times to collect its counters, so its reported wall clock is not your application's wall clock.

### NVIDIA Warp
**Short:** Python framework that compiles functions to CUDA and CPU kernels for simulation, geometry and differentiable graphics.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1
**Link:** https://github.com/NVIDIA/warp

### nvidia-cuda-mps-control
**Short:** NVIDIA control daemon and CLI for CUDA MPS.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### nvidia-cuda-mps-server
**Short:** Per-user CUDA MPS server process started by the daemon.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### nvidia-smi
**Short:** NVIDIA's CLI for GPU inventory and telemetry: driver version, utilization, memory, power and thermals.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/metrics-and-monitoring @2

It is the command-line face of NVML and reports what GPUs are present and what they are doing: model and compute capability, driver and CUDA versions, memory used against total, SM utilization, power draw, temperature and clock throttling reasons, ECC errors, and which processes hold memory on which device. It also configures: persistence mode, MIG partitioning, ECC on or off, and power and clock limits. `nvidia-smi --query-gpu=... --format=csv -l 1` is the scriptable form that feeds a monitoring pipeline.

Reach for it for fleet-level questions — is this GPU busy, is its memory full, whose process is that, is it thermally throttling. Read the utilization number carefully: it is the fraction of time at least one kernel was resident, not how well that kernel uses the SMs, so a 100% figure is fully compatible with a badly under-occupied GPU. Real efficiency work needs Nsight Systems or Nsight Compute.

### nvidia-smi dmon
**Short:** nvidia-smi's device monitor mode, streaming per-GPU utilization, memory, power and clocks over time.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/metrics-and-monitoring @2

It prints one line per device per interval, by default every second, with SM and memory-controller utilization, encoder and decoder activity, framebuffer use, power draw, temperature, SM and memory clocks and PCIe throughput, with flags to choose the metric groups and restrict the device list. Unlike the default table it is a stream rather than a snapshot, so it pipes straight to a file and lines up against a job's own timestamps.

Reach for it as the cheap first look at a long run: whether the GPU is busy at all, whether power or thermal limits are capping the clocks, whether memory is creeping up over hours. Read the utilization column as carefully here as anywhere else, since it counts intervals in which a kernel was resident rather than how well the SMs were used, so a flat line at 100 is a starting point rather than a verdict.

### nvJitLink
**Short:** NVIDIA runtime device linker with link-time optimization.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### nvJPEG
**Short:** NVIDIA GPU library for JPEG decode and image preprocessing, keeping the pipeline off the CPU.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, applied-ml/vision-speech-and-multimodal @2

Decoding runs on the GPU, and on datacentre parts there is a dedicated hardware JPEG engine that performs the entropy decode and inverse transform outside the SMs, leaving them free for the model. The library is batch-oriented, so hundreds of images are decoded in one call with the Huffman phase and the pixel phase pipelined, and the output is a device tensor in the colour format you asked for, which means decode, resize and normalize can all stay on the device.

Reach for it when input decoding is the bottleneck of a vision pipeline, which happens sooner than people expect once the model itself is fast. It is the decoder underneath DALI, and DALI is usually the easier entry point because it wraps decode, augmentation and batching into one pipeline. For a handful of images per second, CPU decoding is entirely adequate.

### NVLink
**Short:** NVIDIA's high-bandwidth GPU-to-GPU interconnect (~900 GB/s per H100) and the NVSwitch crossbar fabric.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1

It is a point-to-point serial link and a GPU carries many of them, aggregated so that one peer connection uses several links at once. Against PCIe it is not only wider but coherent enough for direct peer loads and stores, so one GPU addresses another's memory without a staged copy and a collective library can reduce across it at close to the raw rate. Grace Hopper parts extend the same fabric to the CPU rather than stopping at the GPUs.

The consequence for system design is a bandwidth cliff at the node boundary: inside the node the links are fast, between nodes you have the network. That is why tensor parallelism, which exchanges activations at every layer, is kept within an NVLink domain while pipeline and data parallelism, which communicate far less often, are allowed to span nodes. Check what a machine actually has with `nvidia-smi topo -m`, since some SKUs ship fewer links or none.

### NVLink SHARP
**Short:** In-switch reduction on NVSwitch fabrics from NVLink 4 onward: the switch performs the arithmetic instead of the GPUs.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1

A ring or tree AllReduce moves every byte across the fabric more than once, because each GPU has to both send its partial sum and receive someone else's. When the switch can reduce, the arithmetic happens as the data passes through it, so the collective costs closer to a single pass and the GPUs' own SMs are not spent on the reduction.

It is a property of the machine rather than of your code: it needs an NVSwitch fabric of the right generation, and NCCL turns it on by itself when the topology supports it. On a node without that fabric the same collective silently falls back to ring or tree.

### NVLS
**Short:** NCCL's algorithm name for collectives that offload the reduction to NVLink SHARP; NCCL_ALGO=NVLS or NVLSTree pins it for benchmarking.
**Kind:** api
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1

### nvmath-python
**Short:** NVIDIA Python bindings to cuBLAS, cuFFT and other math libraries, for calls from host or device code.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-math-libraries @1
**Link:** https://github.com/NVIDIA/nvmath-python

### NVML
**Short:** NVIDIA C library for GPU monitoring and management.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### nvrtc
**Short:** NVIDIA's runtime CUDA C++ to PTX compiler library; backs JIT kernel paths in CuPy, Numba, PyCUDA and PyTorch.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @2, inference/compiler-and-runtime-optimization @3

NVRTC compiles a CUDA C++ source string to PTX inside your own process -- create a program, compile it, read back the PTX, then load and launch it through the driver API -- so kernels can be generated and specialised at run time with constants, types and loop bounds baked in, without shipping nvcc or writing temporary files. This is the machinery behind the JIT paths in the Python GPU stack: CuPy's `RawKernel` and `ElementwiseKernel`, PyCUDA's `SourceModule`, and the runtime-generated kernels in Numba and PyTorch all route through it. It is a library rather than a CLI, it does not handle the host-side compilation nvcc performs, and headers must be supplied as strings through its include mechanism rather than found on disk. Reach for it when kernel source is only known at run time; if the shapes are known at build time, offline nvcc compilation is simpler and costs nothing at startup.

### NVSHMEM
**Short:** NVIDIA's PGAS library for one-sided GPU-to-GPU put and get issued from inside a kernel, rather than as stream-ordered collectives.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

NCCL's unit of work is a collective launched on a stream, so the grid finishes its compute, the collective runs, and the next kernel starts. NVSHMEM instead gives the GPUs a symmetric address space and `put`/`get` operations callable from device code, so a kernel can ship a tile the moment it is produced and overlap the transfer with the compute still in flight.

That fine-grained overlap is why it appears under tensor-parallel inference kernels, where a whole-collective boundary is too coarse to hide the latency. The price is that the synchronization becomes yours to get right, since there is no collective boundary doing it for you.

### NVSwitch
**Short:** NVLink crossbar switch giving all-to-all GPU bandwidth (~900 GB/s per H100) inside a node.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1

With direct links alone an eight-GPU node is a partial mesh: some pairs are adjacent and others are not, so a collective's achieved bandwidth depends on which GPUs happen to be talking. NVSwitch is a crossbar that terminates every GPU's links, so any pair communicates at the full per-GPU rate simultaneously and topology stops being a factor in the algorithm the collective library picks. Rack-scale systems extend this with switch trays placing many GPUs in one domain.

This is what makes all-to-all patterns practical inside a node rather than throttled by the worst pair, which matters for mixture-of-experts routing and large tensor-parallel groups. It is a property of the machine rather than something you configure, and the practical implication is that a switched node and an unswitched one with the same GPUs are different machines for collective-heavy work; measure with `nccl-tests` instead of assuming.

### nvtx
**Short:** NVIDIA annotation library that names ranges and markers so profiler timelines show application phases.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

You push and pop named ranges around regions of your own code, and the profiler draws them as labelled bands above the kernel timeline, so a trace reads as data loading, forward, backward and optimizer step instead of thousands of anonymous kernel launches. PyTorch and other frameworks expose thin wrappers over the same calls, and the overhead is negligible when no profiler is attached, so the annotations can stay in the code.

Add the ranges before you profile rather than after. Without them the hardest part of reading a large GPU trace is working out which phase of your program a given burst of kernels belongs to, and that is exactly the question the timeline cannot answer on its own.

### Omniperf
**Short:** Former name of AMD rocprofiler-compute, a kernel profiler with roofline and memory charts for Instinct GPUs.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1
**Link:** https://github.com/ROCm/rocprofiler-compute

### oneAPI
**Short:** Intel cross-architecture programming toolkit built on SYCL, with the DPC++ compiler and math libraries for CPUs and GPUs.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, gpu/gpu-math-libraries @2
**Link:** https://www.intel.com/content/www/us/en/developer/tools/oneapi/overview.html

### oneAPI for AMD GPUs
**Short:** Codeplay-built oneAPI plugin adding an AMD backend to the DPC++ compiler, so one SYCL source also targets ROCm hardware.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, devtools/compiler-toolchain-and-codegen @2

Installed alongside the Intel oneAPI DPC++ toolchain, it registers a HIP backend so
`icpx -fsycl -fsycl-targets=amdgcn-amd-amdhsa` with an offload architecture such as `gfx90a`
produces AMD GPU code from unmodified single-source C++, and the SYCL runtime enumerates AMD
devices through ROCm. The oneMKL and oneDNN interface layers dispatch to rocBLAS and MIOpen
underneath, so library-backed code ports along with the kernels.

Reach for it to cover Intel, NVIDIA and AMD from one SYCL codebase instead of maintaining CUDA
and HIP versions side by side. Expect a narrower supported-GPU list than ROCm itself, a hard
dependency on particular ROCm and toolkit versions, and per-vendor tuning still required
before portability turns into performance.

### oneAPI for NVIDIA GPUs
**Short:** Codeplay-built oneAPI plugin adding an NVPTX backend to the DPC++ compiler, so one SYCL source compiles to NVIDIA PTX.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, devtools/compiler-toolchain-and-codegen @2

Installed alongside the Intel oneAPI DPC++ toolchain, it registers a CUDA backend so
`icpx -fsycl -fsycl-targets=nvptx64-nvidia-cuda` lowers SYCL kernels to PTX and the SYCL
runtime enumerates NVIDIA devices through the CUDA driver. Codeplay, part of Intel, also
maintains the oneMKL and oneDNN interface layers that dispatch to cuBLAS and cuDNN, so the
library calls in a ported application keep working rather than needing a rewrite.

This is the path when one SYCL codebase must run on Intel and NVIDIA hardware instead of
maintaining a separate CUDA fork. The catch is performance rather than correctness: a kernel
tuned for one vendor's memory hierarchy and subgroup width rarely lands at native speed on
another, and the newest CUDA features surface here later than in nvcc.

### oneDNN
**Short:** UXL Foundation library of deep learning primitives for Intel CPUs and GPUs and other architectures.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1
**Link:** https://github.com/uxlfoundation/oneDNN

### Open MPI
**Short:** Open source MPI implementation that runs multi-process jobs across nodes, with CUDA-aware transfers between GPUs.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1
**Link:** https://www.open-mpi.org/

### OpenAI Triton
**Short:** Python-embedded DSL for writing block-level GPU kernels without CUDA C++; also the torch.compile codegen backend.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2, gpu/gpu-math-libraries @3, gpu/gpu-portability-and-precision @3

You write a kernel as a Python function decorated `@triton.jit` that operates on blocks of elements — pointer arithmetic, `tl.load`/`tl.store` with masks, `tl.dot` for the matmul — and the compiler handles what CUDA C++ makes you do by hand: mapping work onto threads within a block, staging data through shared memory, and selecting the tensor-core instruction. You still choose block sizes and tiling, which is where the performance lives, and `triton.autotune` sweeps those configurations.

Its most common role is not hand-written at all: `torch.compile`'s Inductor backend generates Triton for fused elementwise and reduction kernels. Write it yourself when a fusion the compiler will not find is the bottleneck — a custom attention variant, a fused normalization — and stay with cuBLAS or cuDNN for the standard shapes they already tune better than you will. Note the name collision with NVIDIA Triton, an unrelated model-serving product.

### OpenMP target offload
**Short:** Pragma-based GPU offload of existing loop nests, compiled by nvc++, clang, icpx or amdclang: the lowest-effort port and usually the lowest ceiling.
**Kind:** spec
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

You annotate a loop nest that already exists -- `#pragma omp target teams distribute parallel for` -- and a supporting compiler generates the device code and the data movement. There is no kernel to write, no launch configuration to choose and no second source file, which is why it is the cheapest way to get an existing CPU code onto an accelerator at all.

It is also generally the slowest result, because the compiler is inferring a parallel decomposition and a data-locality plan you never stated. Expect to add explicit `map` clauses to stop redundant host-device copies, and expect a hand-written CUDA or HIP kernel to win wherever the memory access pattern is the whole problem.

### Pallas
**Short:** JAX's block-level Python kernel DSL for writing fused custom kernels targeting both GPU and TPU.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1, gpu/gpu-portability-and-precision @2

Pallas is a JAX extension for writing kernels at block level: you declare a grid and, through `BlockSpec`s, how each program instance's slice of the inputs and outputs is carved out, then write the body against refs with explicit loads and stores. That hands you control over tiling and on-chip memory -- the decisions an XLA fusion makes for you -- while staying inside JAX, so a `pallas_call` composes with `jit`, `vmap` and autodiff like any other primitive. The same source targets both backends: on GPU it lowers through Triton, on TPU it compiles to Mosaic, which is why it is the natural home for a fused attention or normalisation kernel in a JAX codebase. Reach for it when XLA will not fuse something the way you need and the arithmetic intensity justifies a hand-written kernel; it is a lower-level, fast-moving API, and most JAX code should never need it.

### pipeline_memcpy_async
**Short:** CUDA primitive __pipeline_memcpy_async that copies global memory to shared memory asynchronously per thread on sm_80 and newer.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### PTX ISA
**Short:** NVIDIA's versioned PTX virtual instruction set, where a driver older than the toolkit cannot JIT PTX of a later ISA version.
**Kind:** spec
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @2

### PTX ISA reference
**Short:** NVIDIA's PTX virtual instruction-set spec, read when checking what nvcc --ptx emitted for a kernel.
**Kind:** spec
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @2, gpu/gpu-profiling-and-debugging @3

PTX is a virtual instruction set rather than machine code: the compiler emits it, and either `ptxas` compiles it ahead of time to SASS for a named architecture or the driver compiles it at load time for a newer one. The specification defines the instructions, the state spaces for global, shared, local, parameter and constant memory, the type system, the memory consistency model, and the asynchronous copy, barrier and matrix-multiply instructions that have no C++ surface at all.

You read it for two reasons: to check what the compiler emitted from a `--ptx` build, and to write inline PTX for something the intrinsics do not expose, such as a particular matrix-multiply shape, a cache hint on a load, or an asynchronous copy. Do not mistake it for the real instruction set. SASS is what executes, `ptxas` reorders and allocates registers freely, and a PTX instruction count says very little about the final schedule.

### py3nvml
**Short:** Python bindings over NVML exposing the same GPU utilization, memory and power queries as nvidia-smi.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/metrics-and-monitoring @3

It wraps NVML, the same C library `nvidia-smi` is a front end for, so a Python process queries the driver directly instead of shelling out and parsing text: device count and handles, utilization rates, memory used and total, power draw and limits, temperature, clocks and throttle reasons, ECC counters, and the list of compute processes with their per-process memory. Everything is read from the driver, so it works whether or not the calling process holds a CUDA context.

Reach for it to build a metrics exporter, to log GPU state alongside training steps, or to pick a free device at startup. Two cautions: it reports device-wide state, so per-process attribution is limited to memory, and this package is a third-party fork rather than the official binding, with `pynvml` and the newer `nvidia-ml-py` being what most projects now depend on.

### PyCUDA
**Short:** Thin Python bindings over the CUDA driver API with explicit contexts, memory and inline kernel compilation.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1, gpu/gpu-math-libraries @3

It exposes the driver API rather than the runtime: contexts are pushed and popped explicitly, device memory is allocated and copied through direct calls, and a source module compiles a CUDA C++ string at run time and hands back a callable kernel you launch with explicit block and grid tuples. A thin array type adds elementwise operations on top, and Python's garbage collector is wired into device deallocation so buffers free when they go out of scope.

Reach for it when you want the CUDA model itself from Python with nothing in between, for teaching, an experiment or a one-off kernel in a script. For array-oriented work CuPy is the more complete library and interoperates with the rest of the ecosystem, and for a kernel inside a training stack, `torch.utils.cpp_extension` or Triton fits better than managing your own contexts.

### pycuda.tools.OccupancyRecord
**Short:** PyCUDA occupancy calculator from a kernel's register and shared-memory use; its DeviceData limits are hardcoded.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @2

### PyTorch AMP
**Short:** torch.amp autocast: runs each op in fp16/bf16 or fp32 by allowlist so Tensor Cores stay busy without hand-casting.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-portability-and-precision @1, model-training/deep-learning-framework @2, inference/quantization-and-compression @3

### PyTorch MPS backend
**Short:** PyTorch backend for Apple GPUs through the mps device.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### PyTorch torch.channels_last
**Short:** PyTorch NHWC memory format that, with the right dtype and alignment, unlocks cuDNN's fastest Tensor Core convs.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-portability-and-precision @1, inference/compiler-and-runtime-optimization @2, model-training/deep-learning-framework @3

### PyTorch TunableOp
**Short:** PyTorch ROCm feature that tunes GEMM solutions.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-math-libraries @1

### PYTORCH_CUDA_ALLOC_CONF
**Short:** Environment variable tuning PyTorch's caching allocator; expandable_segments:True is the usual fix for fragmentation.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, runtime-systems/memory-processes-and-os @2

The signature of the problem it solves is an OOM whose own message says there is room — "reserved by PyTorch but unallocated" running to gigabytes, held in cached blocks none of which is large enough for the request. Variable sequence lengths, a validation loop at a different batch size, and `torch.compile` autotuning workspaces are the classic causes. `expandable_segments:True` backs a segment with CUDA virtual memory so it can grow in place instead of the allocator needing a new contiguous physical region, and it removes most fragmentation OOMs at close to no cost. `max_split_size_mb` and `garbage_collection_threshold` are the older, blunter knobs, and options combine with commas.

The trap is why this is an environment variable rather than a function call: **the allocator reads it once at first CUDA initialization**, so setting it after your first `.cuda()` does nothing at all and looks exactly like the setting not working. Export it before the process starts. Two caveats on `expandable_segments`: it can interact badly with a library that takes raw pointers into PyTorch memory and assumes a stable mapping, and it changes what a memory snapshot looks like, so profile with the setting you intend to ship.

### Radeon GPU Profiler
**Short:** AMD low-level GPU profiler for Radeon hardware.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### RCCL
**Short:** AMD NCCL-compatible collective library for xGMI, PCIe, InfiniBand and RoCE.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### RCCL Replayer
**Short:** RCCL tool that replays per-rank collective logs to reproduce hangs.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### rccl-tests
**Short:** Bandwidth and correctness test suite for RCCL collectives.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### RenderDoc
**Short:** Graphics debugger that captures and inspects frames from Vulkan, Direct3D and OpenGL apps.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### rocBLAS
**Short:** AMD ROCm BLAS library for Levels 1 to 3.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### RoCEv2
**Short:** RDMA over Converged Ethernet version 2, which carries RDMA in routable UDP/IP packets and needs PFC and ECN tuning to avoid loss.
**Kind:** spec
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, runtime-systems/io-networking-and-syscalls @2

### ROCgdb
**Short:** AMD ROCm GDB-based debugger for GPU code.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### ROCm
**Short:** AMD's GPU compute stack: HIP runtime plus rocBLAS/MIOpen/rocProf, mirroring the CUDA library and tooling roles.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, gpu/gpu-math-libraries @2, gpu/kernel-programming @2, gpu/gpu-profiling-and-debugging @3

HIP is the portability layer: an API deliberately shaped like CUDA's, so the allocation, copy and launch calls map one to one and the same source compiles for AMD through `hipcc` or for NVIDIA through nvcc. Underneath sit the counterparts to the CUDA libraries, with rocBLAS and hipBLASLt for dense linear algebra, MIOpen for deep-learning primitives, RCCL for collectives, rocFFT and rocSPARSE, plus `rocprof` and `rocgdb` for profiling and debugging.

PyTorch and JAX have ROCm builds and vLLM runs on it, so mainstream training and inference work without source changes. What still bites is coverage at the edges: a hand-written CUDA kernel, a dependency pinned to a CUDA-only library, or a very new model implementation may have no equivalent yet. Check the supported-hardware list carefully, since support is per architecture target and consumer cards are often outside it.

### ROCm Compute Profiler
**Short:** AMD's per-kernel profiler for ROCm, the closest analogue of Nsight Compute; its CLI is rocprof-compute and it was named Omniperf before.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

It collects hardware counters per kernel and presents them as a roofline plus memory, cache and compute-unit panels, so it answers the Nsight Compute question: is this kernel bound by bandwidth, by occupancy, or by the arithmetic itself.

The rename from Omniperf is recent enough that the old name still dominates search results and older write-ups; both refer to the same tool. Pair it with the systems profiler, which answers the different question of what happened between the kernels.

### ROCm Compute Viewer
**Short:** AMD viewer for thread traces and ISA.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### ROCm Data Center Tool
**Short:** AMD fleet telemetry tool for GPUs in data centers.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### ROCm Systems Profiler
**Short:** AMD's whole-application tracer for ROCm, the closest analogue of Nsight Systems; formerly named Omnitrace.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

It traces the run rather than one kernel -- host threads, HIP API calls, kernel dispatches and data transfers on a single timeline -- which is what exposes the gaps a per-kernel profiler cannot see: a serialized copy, a host bottleneck between launches, a stream that never overlaps anything.

It was called Omnitrace before the rename, and that name is still what most existing documentation and tutorials use.

### rocminfo
**Short:** AMD ROCm tool that lists GPU agents, gfx names and CU counts.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### rocpd
**Short:** AMD tool that converts profiling databases to CSV, Perfetto or OTF2.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### rocPRIM
**Short:** AMD header-only library of block, warp and device primitives.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### rocprof
**Short:** AMD ROCm command line profiler that collects kernel traces and hardware counters.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1
**Link:** https://rocm.docs.amd.com/projects/rocprofiler-sdk/

### rocprof-compute
**Short:** AMD ROCm profiler with roofline and memory charts.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1

### rocprofv3
**Short:** AMD's current kernel-tracing and hardware-counter CLI for ROCm; rocprof, rocprofv2 and ROCTracer are retired.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

It is the command-line front end to ROCprofiler-SDK, collecting kernel traces, HIP and HSA API traces, and hardware counters. Output lands in a SQLite database that `rocpd` converts to CSV, a Perfetto trace or OTF2, rather than the flat CSV the older tools emitted -- so a script written against `rocprof` needs the conversion step added, not merely the binary renamed.

Treat a document that still invokes the older names as stale on that basis: those binaries no longer ship.

### ROCr Debug Agent
**Short:** AMD agent that triages GPU memory faults.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### rocRAND
**Short:** AMD ROCm library of pseudo-random and quasi-random number generators for GPUs.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### rocSHMEM
**Short:** AMD OpenSHMEM-like library for GPU-initiated communication over a symmetric heap.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/multi-gpu-and-collectives @1

### rocSPARSE
**Short:** AMD ROCm library of sparse matrix and vector operations for GPUs.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### rocThrust
**Short:** AMD ROCm Thrust-compatible parallel algorithm library.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### ROCTx
**Short:** AMD ROCm API for code annotation in profiler traces.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### rocWMMA
**Short:** AMD ROCm C++ API for portable matrix-core (WMMA) operations.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1

### SCALE
**Short:** nvcc-compatible compiler that builds unmodified CUDA source for AMD GPUs.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

### Sectors/Req
**Short:** Nsight Compute metric: 32-byte sectors fetched per warp memory instruction; 4 is ideal, higher means waste.
**Kind:** api
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @3

### Slang
**Short:** Shading language and compiler that targets SPIR-V, HLSL, Metal and CUDA from one source.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-portability-and-precision @2

### SPIRV-Tools
**Short:** Khronos SPIR-V tools: spirv-val, spirv-opt and spirv-dis.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### synccheck
**Short:** CUDA tool that detects shared-memory races and barrier misuse.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### syncthreads
**Short:** CUDA's __syncthreads block barrier: every thread must reach it, which is why divergent calls hang the kernel.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @3

### syncwarp
**Short:** CUDA warp-scoped barrier and memory fence, required on Volta+ where warp lockstep is no longer implicit.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @3

### tcgen05
**Short:** Blackwell fifth-generation tensor core PTX instruction family.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### Tensor Memory
**Short:** Blackwell dedicated accumulator memory for fifth-generation tensor core operations.
**Kind:** concept
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### threadfence
**Short:** CUDA memory fence making a thread's prior global writes visible device-wide; needed for cross-block handoff.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @2

### Thrust
**Short:** Header-only CUDA C++ template library with STL-like parallel algorithms - reduce, scan, sort - over device_vector.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, runtime-systems/collections-and-algorithms @2, gpu/kernel-programming @3

It gives CUDA the shape of the C++ standard library: device_vector owns device memory with RAII and copies to and from a host vector by assignment, while algorithms such as reduce, sort, transform, inclusive_scan and reduce_by_key take iterators and dispatch to tuned kernels for the device. Fancy iterators are what keep it efficient, since a transform_iterator or zip_iterator lets you fuse an elementwise operation into a reduction instead of writing an intermediate array back to memory.

Reach for it so that you never hand-write a reduction or a scan, both of which are easy to get subtly wrong. Drop below it to CUB, the library Thrust is built on, when you need block-level or warp-level primitives inside a kernel you are already writing, or when you need control over the launch configuration that the high-level API does not give you.

### Thrust zip_iterator
**Short:** Thrust iterator that views several SoA arrays as one tuple sequence, keeping coalesced access without an AoS layout.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-math-libraries @1, gpu/kernel-programming @2

### ThunderKittens
**Short:** C++ template library of tile primitives for writing Hopper and Blackwell Tensor Core kernels concisely.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1, gpu/gpu-math-libraries @2

The abstraction is the tile rather than the thread. You declare register tiles and shared tiles of a fixed small shape and call operations on them, including load, store, multiply-accumulate, transpose and reductions, while the library handles the lane mapping, the swizzled shared-memory layout that avoids bank conflicts, and the asynchronous copies that keep the pipeline fed. A fused attention kernel then reads as a few dozen tile operations instead of hundreds of lines of index arithmetic.

It targets recent tensor-core hardware specifically, building on the asynchronous copy and warpgroup matrix instructions that Hopper and Blackwell provide, so it is not a portability layer. Reach for it to write a custom fused kernel where CUTLASS feels too heavy and Triton does not give enough control over the memory pipeline. It is a research-led project, so expect the API to keep moving.

### TileLang
**Short:** Python DSL on a TVM-based compiler with explicit shared and fragment scopes.
**Kind:** tech
**Lang:** python
**Roles:** gpu/kernel-programming @1

### torch.amp.autocast
**Short:** PyTorch context manager that runs eligible ops in bf16/fp16 automatically while keeping reductions in fp32.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-portability-and-precision @1, model-training/deep-learning-framework @2, inference/quantization-and-compression @3

### torch.amp.GradScaler
**Short:** Scales the loss before backward so small fp16 gradients do not underflow, then unscales before the optimizer step.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-portability-and-precision @1, model-training/deep-learning-framework @2

### torch.autograd.set_detect_anomaly
**Short:** PyTorch debug mode that traces a NaN or Inf gradient back to the forward op that produced it; very slow.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, model-training/deep-learning-framework @2

### torch.cuda.CUDAGraph
**Short:** PyTorch's raw CUDA graph capture object (capture_begin/capture_end/replay) that removes per-kernel launch overhead.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2, model-training/deep-learning-framework @3

### torch.cuda.Event
**Short:** PyTorch wrapper over CUDA events for lightweight on-GPU timing and cross-stream synchronization from Python.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @3

### torch.cuda.get_device_properties
**Short:** PyTorch query returning SM count, compute capability and memory limits for launch-configuration decisions.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, gpu/gpu-profiling-and-debugging @3

### torch.cuda.graph
**Short:** PyTorch context manager that captures a block of GPU work into a CUDA graph for low-overhead replay each step.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, inference/compiler-and-runtime-optimization @2

### torch.cuda.memory._record_memory_history
**Short:** Starts PyTorch's memory snapshot recorder, logging every allocation and free with a Python stack for offline viewing.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/profiling-and-performance @3

Call it with a `max_entries` budget before the region you care about, dump with `torch.cuda.memory._dump_snapshot("snapshot.pickle")` in a `finally` block so an OOM still produces a file, and stop with `_record_memory_history(enabled=None)`. The pickle renders as a clickable allocation timeline in PyTorch's memory-viz page, where each block carries the stack that allocated it. It is the right tool for an OOM, in a way that reading `memory_allocated()` is not.

The skill is the reading order. A sawtooth returning to the same floor every step is a sizing problem, and the peak is almost always at the top of backward for the first few layers, where all forward activations are still alive and gradients are materializing. A staircase that never returns is a leak: sort live blocks by age and read the stack on anything allocated in step 1 and still alive at step 20 — in practice a Python list holding tensors that still carry `grad_fn`, a forward hook storing undetached outputs, a metric object accumulating tensors instead of floats, or a stray `create_graph=True`.

### torch.cuda.Stream
**Short:** PyTorch handle on a CUDA stream, used to overlap compute with pinned-memory host-device copies.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, runtime-systems/concurrency-and-async @2

### torch.cuda.synchronize
**Short:** PyTorch call blocking until queued CUDA work finishes; pins async errors and timings to the right call site.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, gpu/kernel-programming @2, observability/profiling-and-performance @3

### torch.library
**Short:** PyTorch API that registers custom kernels so Dynamo can trace them.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### torch.library.custom_op
**Short:** PyTorch API that registers a custom op with an optional autograd formula.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1

### torch.mps.profiler
**Short:** PyTorch MPS profiler for OS-signpost tracing and .gputrace capture.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1

### torch.profiler
**Short:** PyTorch's built-in CPU+CUDA profiler: per-operator timing, memory and FLOPs, exported as a Chrome trace.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, observability/profiling-and-performance @2

### torch.use_deterministic_algorithms
**Short:** PyTorch switch forcing deterministic kernels and raising on ops that have none; run-to-run reproducibility.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, model-training/deep-learning-framework @2

### torch.utils.cpp_extension
**Short:** PyTorch utility that JIT- or AOT-compiles hand-written .cu/.cpp sources into a pybind11-bound custom op.
**Kind:** api
**Lang:** python
**Roles:** gpu/kernel-programming @1, devtools/compiler-toolchain-and-codegen @2

### TORCH_LOGS
**Short:** Environment variable selecting PyTorch's diagnostic log streams; the entry point for debugging torch.compile.
**Kind:** api
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1, inference/compiler-and-runtime-optimization @2

It takes a comma-separated list of artifact names. `TORCH_LOGS="recompiles"` prints the exact guard that failed on every recompilation, which is the one that finds a recompile storm; `graph_breaks` names the bytecode that ended a graph; `output_code` dumps the Triton or C++ Inductor generated; and a `+` prefix such as `+dynamo` turns a component up to very verbose. `TORCH_COMPILE_DEBUG=1` is the heavier sibling that dumps the intermediate FX graphs as well.

Reach for it the moment a compiled model is slower than you expected, because none of the three `torch.compile` failure modes announces itself: a graph break is not an error and warns nothing, a recompilation looks like normal warm-up, and a frame that hits `recompile_limit` compiles nothing more, so every new value runs eager after one log line. The programmatic counterparts are `torch._dynamo.utils.compile_times()` and `torch._dynamo.explain(fn)(*args)`. In CI, `fullgraph=True` raises an error on a graph break and at the recompile limit.

### TransferBench
**Short:** AMD tool that measures simultaneous copy bandwidth between devices.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### Triton FpSan
**Short:** Triton compiler instrumentation that checks two kernel variants compute the same floating-point result.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-profiling-and-debugging @1

### UCX
**Short:** Open source communication framework that gives RDMA, shared memory and GPU memory transfers one API, used by MPI libraries.
**Kind:** tech
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1
**Link:** https://github.com/openucx/ucx

### Ultra Ethernet
**Short:** Ultra Ethernet Consortium specification for an Ethernet transport built for AI and HPC, with its own congestion control and in-network collectives.
**Kind:** spec
**Lang:** *
**Roles:** gpu/multi-gpu-and-collectives @1, runtime-systems/io-networking-and-syscalls @2

### vendor ICDs
**Short:** OpenCL's Installable Client Driver mechanism: each vendor ships an ICD, host code enumerates all at runtime.
**Kind:** concept
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1

An OpenCL program links against a loader, not a driver. Each vendor installs a shared library plus a small entry naming it, and at platform enumeration the loader reads those entries, loads each driver it finds, and returns all of them as platforms. Every subsequent call is dispatched through the object's own function table, which is what allows one process to hold contexts on several vendors' devices at the same time.

This is why a single OpenCL binary runs on whatever hardware a machine happens to have, and it is also the usual cause of a program reporting no platforms at all: the runtime package is missing, a vendor entry points at a library that is not there, or a container never mounted the host's driver. Debug it by listing the vendor directory and running `clinfo` before suspecting your own code.

### Vulkan Hardware Database
**Short:** Online database of Vulkan device limits, features and subgroup sizes across real GPUs.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-portability-and-precision @1

### Vulkan Memory Allocator
**Short:** GPUOpen Vulkan memory allocator with suballocation and defragmentation.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### Vulkan SDK
**Short:** Khronos developer kit with Vulkan loader, headers, validation layers, glslang, DXC and tools.
**Kind:** tech
**Lang:** *
**Roles:** gpu/kernel-programming @1

### Vulkan validation layers
**Short:** Vulkan SDK layers that check API use, synchronization and GPU-assisted errors.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### vulkaninfo
**Short:** Vulkan tool that dumps limits, features and memory types of each device.
**Kind:** tech
**Lang:** cpp
**Roles:** gpu/gpu-profiling-and-debugging @1

### wgmma.mma_async
**Short:** Hopper asynchronous warpgroup MMA PTX instruction.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/kernel-programming @1

### wgpu
**Short:** Rust implementation of the WebGPU standard, giving portable GPU compute in browsers and in native apps.
**Kind:** tech
**Lang:** rust
**Roles:** gpu/gpu-portability-and-precision @1, gpu/kernel-programming @2

It implements the WebGPU API in Rust over native backends, namely Vulkan, Metal, DirectX 12 and OpenGL, so the same code runs as a desktop binary or, compiled to WebAssembly, against the browser's own WebGPU implementation. Compute work is written in WGSL and dispatched as workgroups over storage buffers bound through explicit bind groups and pipelines, with resource state and lifetime validated rather than left to the programmer.

Reach for it when the target is the browser or a portable desktop application and shipping vendor drivers is not an option. It is not a datacentre compute stack: the portable API has no tensor-core-class matrix instructions, buffer size and workgroup limits are conservative, and support for the newest hardware features only arrives once the standard defines them.

### Xcode Metal debugger
**Short:** Xcode GPU debugger for Metal: frame capture, counters and per-line shader profiling.
**Kind:** tech
**Lang:** *
**Roles:** gpu/gpu-profiling-and-debugging @1

### xcrun metal
**Short:** Xcode command that compiles Metal shading language source to Metal IR offline.
**Kind:** api
**Lang:** cpp
**Roles:** gpu/gpu-portability-and-precision @1, devtools/compiler-toolchain-and-codegen @2

### xformers
**Short:** Meta's library of memory-efficient attention kernels and transformer building blocks for PyTorch.
**Kind:** tech
**Lang:** python
**Roles:** gpu/gpu-math-libraries @1, inference/compiler-and-runtime-optimization @3, model-training/deep-learning-framework @3

Its memory-efficient attention entry point implements the same tiled, never-materialize-the-score-matrix idea as flash attention while accepting shapes and biases the more specialized kernels reject, including block-sparse patterns and arbitrary additive attention biases. Alongside it are fused building blocks such as fused SwiGLU and normalization layers that cut launch overhead and intermediate tensors.

PyTorch's built-in scaled dot product attention now covers the common case, so reach for xformers when your model needs an attention mask or bias pattern the built-in kernels fall back on, or when you are working in a diffusion or vision transformer codebase that already depends on it.

### XMX
**Short:** Intel Xe Matrix Extensions: the matrix engines on Arc/Flex/Max GPUs that accelerate FP16 and INT8 math.
**Kind:** spec
**Lang:** *
**Roles:** gpu/gpu-portability-and-precision @1, inference/quantization-and-compression @3

These are systolic matrix engines inside each Xe-core, separate from the vector engines, executing a dot-product-and-accumulate instruction over a small matrix block with FP16, BF16, INT8 and INT4 inputs accumulating into a wider type. They fill the same role tensor cores do on NVIDIA parts and AMX does on Xeon, letting matrix work run on dedicated hardware while the vector units handle everything that is not a matrix multiply.

You reach them through libraries rather than directly, since oneDNN, OpenVINO and the SYCL joint-matrix extension all target them, so the practical question is whether your precision and layout qualify. Note that not every Intel GPU has them: they are on the Arc, Flex and Max parts, while integrated graphics without XMX fall back to the vector path and lose most of the low-precision advantage.

### ZLUDA
**Short:** Tool that runs built CUDA apps on AMD Radeon GPUs.
**Kind:** tech
**Lang:** rust
**Roles:** gpu/gpu-portability-and-precision @1
