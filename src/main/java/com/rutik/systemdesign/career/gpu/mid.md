# GPU: new graduate to mid

You make code faster when somebody shows you the slow part. At the end, you find the slow part yourself, and prove the gain with a profile. We estimate 100 to 250 hours for interview practice. The work proof takes months.

From another track, do both proofs in [GPU: new graduate](entry.md) first. That page also shows where to run GPU code for free.

## Faster path in production

`gpu-shipped` work

Pass when all three are true:

- One job in production is faster. Both times come from the same machine and the same input.
- A check in the release compares the new answers with the old ones, and it stops a wrong version.
- Your manager or a senior engineer agrees in writing that you found the cause and did the work.

If your team has no GPU, a slow CPU path also counts.

Tasks:

1. **Ask for a slow job** (2 hours): a yes from your manager for one job that costs money or makes users wait.
2. **Measure it before** (at work): the time of each part, and the median of ten runs. Read [Port a CPU Pipeline: CPU Baseline Profile](../../cuda/case_studies/port_a_cpu_pipeline_to_gpu.md).
3. **Calculate the best result** (2 hours): the total time if your part took no time at all. Read [GPU Foundations: Amdahl's Law](../../cuda/gpu_computing_foundations/gpu_computing_foundations.md).
4. **Ship it next to the old one** (at work): both versions on the same input, then a small share of real work. Read [Port a CPU Pipeline: Shadow Mode Before Cutover](../../cuda/case_studies/port_a_cpu_pipeline_to_gpu.md).
5. **Write the result** (2 hours): half a page with both times, the check, and your part.

## Profile before and after

`gpu-profile` build, AI on

Pass when all three are true:

- You wrote what limits the kernel, with a number from a profile or a test, before you changed the code.
- The kernel takes half the time or less, as the median of ten runs, and its answers are correct.
- A table shows each change alone, with the expected and the real gain. It also has the time of a library or of a plain copy of the same data.

Tasks:

1. **Read a timeline** (8 hours): a screenshot of one gap where the GPU waits, and its cause. Do notebook 02.02.03 of the [NVIDIA course](https://github.com/NVIDIA/accelerated-computing-hub/blob/main/tutorials/cuda-cpp/README.md) in Colab, and open the report in [Nsight Systems](https://developer.nvidia.com/nsight-systems/get-started), also on a Mac. Read [GPU Profiling: The Two-Tool Model](../../cuda/profiling_and_performance_analysis/profiling_and_performance_analysis.md).
2. **Repeat a known case** (8 hours): your own times for the slow and the fast transpose. Read [Memory Coalescing: Naive vs Tiled Matrix Transpose](../../cuda/memory_coalescing_and_access_patterns/memory_coalescing_and_access_patterns.md).
3. **Choose an unknown case** (3 hours): a kernel of yours, such as a histogram, a blur, or a sum for each key.
4. **Find the limit** (8 hours): one sentence with a number. Calculate the bytes and the operations, then halve one of them and time it again. Read [GPU Profiling: The Roofline Model](../../cuda/profiling_and_performance_analysis/profiling_and_performance_analysis.md).
5. **Change one thing at a time** (15 hours): the table, with one change that did not help.
6. **Write the note** (4 hours): one page with the hardware, both profiles, and the next change.

Nsight Compute shows why a kernel is slow, but its counters need [administrator rights](https://developer.nvidia.com/ERR_NVGPUCTRPERM). A notebook can refuse them. The test in task 4 works without them.

We ran the transpose of 4,096 by 4,096 on a Tesla T4. The slow version took 2.8 ms or 1.3 ms, by block shape. The fast version took 0.83 ms, and a plain copy 0.56 ms. We ran nothing else on this page.

## Unseen kernel in an hour

`gpu-round` timed, 60 minutes, AI off, needs a network

Pass when all three are true in two rounds:

- An unseen kernel gives correct answers for a normal size, for a size that is not a multiple of the block, and for one element.
- You made it faster once, and you said why before you ran it.
- You named the place where two threads can write to the same address, and what stops them.

This form is ours. In guides, NVIDIA adds CUDA questions to a coding problem, or asks for a matrix multiply in blocks.

Tasks:

1. **Write four kernels from memory** (10 hours): a sum, a histogram, a blur, and a matrix multiply. Read [Parallel Patterns: Reduction and Histogram](../../cuda/parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md) and [Convolution and Stencil](../../cuda/case_studies/accelerate_2d_convolution_and_stencil.md).
2. **Repair three kernels** (6 hours): the cause and the fix of a write past the end, a missing barrier, and a race. A friend or AI breaks your own kernels. Read [GPU Debugging: The Four compute-sanitizer Tools](../../cuda/debugging_correctness_and_numerics/debugging_correctness_and_numerics.md).
3. **Do five timed rounds** (8 hours): five recordings in Compiler Explorer. A friend picks each problem.

## The same in every track

- [Coding, mid](../base/rounds.md): `coding-mid`
- [Stories, mid](../base/rounds.md): `stories-mid`
- [Mock, mid](../base/rounds.md): `mock-mid`

Use C++. One guide says that NVIDIA also asks for parts of the standard library, so repeat "C++ from an empty file".

If the company has a design round, do "First design in 45 minutes" in [Backend: new graduate to mid](../backend/mid.md).

## Two ways up

- Promotion: collect the work proof first, and ask your manager which gaps are left.
- Change of company: start with the two practice proofs. We found no reliable map of NVIDIA levels, so ask the recruiter for yours. Read [Companies](../start/companies.md).

## Why people stop here

- They change the code before they know the limit.
- They leave the copies out of the time.

## Sources

- NVIDIA: [Aced](https://www.aced.io/guides/nvidia-software-engineer-interview) and [Simplify](https://simplify.jobs/blog/nvidia-new-grad-engineer-job) (guide, 2026-12)
- [Rights for GPU counters](https://developer.nvidia.com/ERR_NVGPUCTRPERM) (official, 2026-12)

Next: [GPU: mid to senior](senior.md)
