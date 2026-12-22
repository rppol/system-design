# GPU: new graduate

You finished the base, or you come from another track. At the end, you write C++ under a clock, and one GPU program of yours beats a fair CPU version. We estimate 300 to 600 hours, 112 of them in the tasks.

This market is thin. NVIDIA calls its internship the main source of new graduates, and we found no story of a complete beginner who got a GPU job. Prepare for [Backend: new graduate](../backend/entry.md) at the same time. The shared proofs count for both.

**Every week until "Coding, new graduate" passes** (6 hours): solve four new problems in C++, and repeat two that you missed. Follow the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).

## Where to run GPU code

| | Cost | Use it for | Limit |
|---|---|---|---|
| [Compiler Explorer](https://godbolt.org/) | Free, no account | One small program on an NVIDIA GPU | It stopped our test with 512 MB of data |
| [Google Colab](https://colab.research.google.com/) | Free, Google account | The NVIDIA course, and files | Sometimes no GPU is free. A session ends after at most 12 hours |

When you finish in Colab, select **Runtime**, then **Disconnect and delete runtime**. Your own NVIDIA card also works.

## C++ from an empty file

`gpu-cpp` timed, 45 minutes, AI off

Pass when all three are true on two days, with a different part each day:

- You wrote a growing array, a hash map, or another part of the standard library, without the library version.
- Your tests pass, also for a copy, a move, and an empty input. A build with `-fsanitize=address,undefined` reports nothing.
- You said what breaks when two threads use it, and how you fix that.

Tasks:

1. **Move from C to C++** (20 hours): ten small programs with functions, references, and pointers. This repo has no C++ course. Read the free [LearnCpp](https://www.learncpp.com/), chapters 1 to 12.
2. **Write classes** (15 hours): a class that opens and closes something by itself. Use chapters 14, 15, and 21.
3. **Own the memory** (15 hours): an array of numbers that grows, copies, and moves. Remove the copy constructor, and see which test fails. Use chapters 19 and 22.
4. **Put two threads in order** (6 hours): two threads that print 1 to 100 in turn. Read [Deadlocks and Synchronization: Semaphore](../../cs_fundamentals/deadlocks_and_synchronization/deadlocks_and_synchronization.md). Its code is Python. In C++20, use `std::binary_semaphore`.
5. **Do five timed rounds** (8 hours): five recordings, each with another part.

## Kernel against a fair CPU

`gpu-kernel` build, AI on

A kernel is a function that runs on the GPU. A fair CPU version uses `-O3 -ffast-math` and all cores of your own computer. Without `-ffast-math`, one core took 171 ms and not 70 in our test. A free notebook has a small CPU, which flatters the GPU.

Pass when all three are true:

- The GPU gives the same answers as the CPU, within a limit that you wrote down before the test.
- A table of five sizes has the median of ten runs, with both copies counted. The GPU is three times faster at one size, and the CPU wins at another.
- An engineer asked about it for 20 minutes. You explained each line and each number, without AI.

Tasks:

1. **Choose the work** (3 hours): one page with the calculations, the bytes to copy, and your guess of the speed. The pull of each body on every other body is a good choice, and the sum of two arrays is a bad one. Ask an engineer now for the 20 minutes. Read [GPU Foundations: Should This Workload Go On The GPU?](../../cuda/gpu_computing_foundations/gpu_computing_foundations.md).
2. **Write the CPU version** (10 hours): the time on one core, then on all cores. Read [Computer Architecture: Memory Hierarchy with Latency and Size](../../cs_fundamentals/computer_architecture_and_memory_hierarchy/computer_architecture_and_memory_hierarchy.md).
3. **Run a first kernel** (8 hours): two arrays added on a GPU, and one change that you made. Read [CUDA Kernels: The Same Kernel, Three Ways](../../cuda/cuda_programming_model_and_kernels/cuda_programming_model_and_kernels.md), then do notebook 03.02.01 of the [NVIDIA course](https://github.com/NVIDIA/accelerated-computing-hub/blob/main/tutorials/cuda-cpp/README.md).
4. **Move your work to the GPU** (15 hours): the same answers as the CPU, with a check after each CUDA call. Read [GPU Debugging: The Error-Checking Discipline](../../cuda/debugging_correctness_and_numerics/debugging_correctness_and_numerics.md).
5. **Time it with the copies** (8 hours): the table. Read [GPU Profiling: Timing a Kernel Correctly](../../cuda/profiling_and_performance_analysis/profiling_and_performance_analysis.md).
6. **Write it up** (4 hours): a README with the hardware, the compiler flags, the table, and the limit.

We ran 16,384 bodies. All cores of an Apple M5 needed 24 ms, and a Tesla T4 in Compiler Explorer needed 2.95 ms with copies. One core without `-O3` needed 3,464 ms, so a weak baseline shows 1,200 times and not 8. We ran nothing else on this page.

## The same in every track

- [Coding, new graduate](../base/rounds.md): `coding-entry`
- [Stories, new graduate](../base/rounds.md): `stories-entry`
- [Mock, new graduate](../base/rounds.md): `mock-entry`

Read [Companies](../start/companies.md) for the rounds.

## When to apply

1. If you are a student, apply for internships first. Some NVIDIA posts close within three weeks.
2. Read the degree line. On November 24, 2026, 11 of 31 NVIDIA posts for US new graduates accepted a bachelor's degree.
3. Apply also for C++, systems, and backend posts.
4. Try the old [Anthropic performance test](https://github.com/anthropics/original_performance_takehome). It runs on a laptop, and its page says which result to send in.

## Why people stop here

- The baseline is one slow core.
- The kernel came from AI or a course, and the person cannot explain it.

## Sources

- [NVIDIA new graduate, Simplify](https://simplify.jobs/blog/nvidia-new-grad-engineer-job) (guide, 2026-12)
- [NVIDIA software engineer, Aced](https://www.aced.io/guides/nvidia-software-engineer-interview) (guide, 2026-12)
- [Compiler Explorer for CUDA](https://developer.nvidia.com/blog/compiler-explorer-the-kernel-playground-for-cuda-developers) and [Colab limits](https://research.google.com/colaboratory/faq.html) (official, 2026-12)

Next: [GPU: new graduate to mid](mid.md)
