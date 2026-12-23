# GPU programming

A GPU engineer makes code fast on hardware with thousands of threads, and proves the gain with measurements. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it.

- No published level guide for this title was found. The general expectations come from the software engineer guide of Dropbox (IC1, IC2, IC3, IC5, IC6). The GPU expectations come from job posts, each one the text of a single company in December 2026. The match with the level names here is the author's.
- Level names differ by company. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps them. No reliable map of NVIDIA levels was found, so ask the recruiter.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | C++ or Python, numerical computing, and first GPU code with profiles | One GPU program that beats a fair CPU version |
| Mid | Slow parts found and made faster alone, with correct results | One production job that is faster, with a check of its answers |
| Senior | Kernels on the critical path of a product, and designs for many GPUs | A speed project that two or more engineers built from one plan |
| Staff | Direction for several teams over years | Two other teams that changed their work because of a written direction |
| Principal | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished on time, with guidance. Code is clear and tested ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html)).
- One SambaNova post for new graduates asks for a bachelor's degree, strong Python or C++, algorithms and numerical computing, a framework such as PyTorch, and GPU code in CUDA or Triton. The person profiles models, finds bottlenecks, and tracks speed across releases ([SambaNova](https://sambanova.ai/sambanova-available-positions/?gh_jid=6224936004)).
- The market is thin. NVIDIA calls its internship the main source of new graduates. No story of a complete beginner in a GPU job was found, so prepare for [Backend](../backend/backend.md) at the same time.
- Interviews at NVIDIA depend on the team. Guides describe code in C or C++, threads, and questions about each line of the resume.

### Steps to new graduate

The builds and drills take about 112 hours. With practice and mocks, plan 300 to 600.

1. **Move from C to C++** (20 hours): ten small programs with functions, references, and pointers. Read [LearnCpp](https://www.learncpp.com/), chapters 1 to 12, which is free.
2. **Write classes and own the memory** (30 hours): an array of numbers that grows, copies, and moves. Use chapters 14, 15, 19, 21, and 22.
3. **Put two threads in order** (6 hours): two threads that print 1 to 100 in turn. Read [Deadlocks and Synchronization: Semaphore](../../cs_fundamentals/deadlocks_and_synchronization/deadlocks_and_synchronization.md).
4. **Practice code in C++ each week** (6 hours a week). Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
5. **Choose the work for the GPU** (3 hours): the calculations, the bytes to copy, and a guess of the speed. The pull of each body on every other body is a good choice, and the sum of two arrays is a bad one. Read [GPU Foundations: Should This Workload Go On The GPU?](../../cuda/gpu_computing_foundations/gpu_computing_foundations.md).
6. **Write a fair CPU version** (10 hours): `-O3 -ffast-math` and all cores. Read [Computer Architecture: Memory Hierarchy with Latency and Size](../../cs_fundamentals/computer_architecture_and_memory_hierarchy/computer_architecture_and_memory_hierarchy.md).
7. **Run a first kernel** (8 hours). A kernel is a function that runs on the GPU. Read [CUDA Kernels: The Same Kernel, Three Ways](../../cuda/cuda_programming_model_and_kernels/cuda_programming_model_and_kernels.md), and do notebook 03.02.01 of the [NVIDIA course](https://github.com/NVIDIA/accelerated-computing-hub/blob/main/tutorials/cuda-cpp/README.md).
8. **Move the work to the GPU, and time it with the copies** (23 hours): five sizes, with the median of ten runs. Read [GPU Debugging: The Error-Checking Discipline](../../cuda/debugging_correctness_and_numerics/debugging_correctness_and_numerics.md) and [GPU Profiling: Timing a Kernel Correctly](../../cuda/profiling_and_performance_analysis/profiling_and_performance_analysis.md).
9. **Write it up** (4 hours): the hardware, the compiler flags, the table, and the limit.
10. **Write parts of the standard library under time** (8 hours): a growing array or a hash map in 45 minutes, with tests and `-fsanitize=address,undefined`.
11. **Practice the rounds and apply**: internships first for students, then also C++, systems, and general software engineer posts. The old [Anthropic performance test](https://github.com/anthropics/original_performance_takehome) is good practice. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

Where to run GPU code for free:

| | Use it for | Limit |
|---|---|---|
| [Compiler Explorer](https://godbolt.org/) | One small program on an NVIDIA GPU, without an account | It stopped the author's test with 512 MB of data |
| [Google Colab](https://colab.research.google.com/) | Notebooks and files, with a Google account | Sometimes no GPU is free, and a session ends after at most 12 hours |

### Evidence of a new graduate

- The GPU gives the same answers as the CPU, within a limit that was written before the test.
- A table of five sizes counts both copies. The GPU is three times faster at one size, and the CPU wins at another.
- In a 20-minute talk without AI, the author explained each line and each number.
- A part of the standard library, written in 45 minutes, passes tests for a copy, a move, and an empty input, and the sanitizers report nothing.

One measured example from the author: for 16,384 bodies, all cores of an Apple M5 needed 24 ms, and a Tesla T4 needed 2.95 ms with copies, which is 8 times faster. One core without `-O3` needed 3,464 ms, so a weak baseline would show 1,200 times.

### Reasons people stay at first project

- The baseline is one slow core, so the gain is not believed (author's advice).
- The kernel came from AI or a course, and the person cannot explain it (author's advice).
- Some posts ask for a master's degree or a PhD ([Simplify](https://simplify.jobs/blog/nvidia-new-grad-engineer-job)).

### Sources for new graduate

- [Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html) (level guide, 2026-12)
- [SambaNova, AI performance engineer, new graduate](https://sambanova.ai/sambanova-available-positions/?gh_jid=6224936004) (official post of one company, 2026-12)
- NVIDIA: [new graduate, Simplify](https://simplify.jobs/blog/nvidia-new-grad-engineer-job) and [software engineer, Aced](https://www.aced.io/guides/nvidia-software-engineer-interview) (guide, 2026-12)
- [Compiler Explorer for CUDA](https://developer.nvidia.com/blog/compiler-explorer-the-kernel-playground-for-cuda-developers) and [Colab limits](https://research.google.com/colaboratory/faq.html) (official, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- Defined projects go from design to rollout with high-level guidance, and the person debugs the code of others ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html)).
- One Together AI post without a level asks for a strong background in CUDA or Triton, and for profiling and optimization tools. The person makes GPU code faster and helps to put it into existing systems ([Together AI](https://job-boards.greenhouse.io/togetherai/jobs/4188119007)).
- Dropbox gives 1.5 to 2 years as the typical time before this level ([promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html)).
- Interviews: no guide for a mid GPU loop was found. One NVIDIA guide without a level adds CUDA questions to a coding problem, and one for new graduates names a matrix multiply in blocks.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Ask for one slow job** (2 hours) that costs money or makes users wait. Without a GPU in the team, a slow CPU path also counts.
2. **Measure it before the change**: the time of each part, and the median of ten runs. Read [Port a CPU Pipeline: CPU Baseline Profile](../../cuda/case_studies/port_a_cpu_pipeline_to_gpu.md).
3. **Calculate the best possible result** (2 hours): the total time if the slow part took no time. Read [GPU Foundations: Amdahl's Law](../../cuda/gpu_computing_foundations/gpu_computing_foundations.md).
4. **Ship it next to the old one**: both versions on the same input, then a small share of real work. Read [Port a CPU Pipeline: Shadow Mode Before Cutover](../../cuda/case_studies/port_a_cpu_pipeline_to_gpu.md).
5. **Write the result** (2 hours): both times, the check, and the person's own part.
6. **Learn to read a profile** (16 hours): one gap where the GPU waits, in [Nsight Systems](https://developer.nvidia.com/nsight-systems/get-started), and the slow and the fast transpose. Read [GPU Profiling: The Two-Tool Model](../../cuda/profiling_and_performance_analysis/profiling_and_performance_analysis.md) and [Memory Coalescing: Naive vs Tiled Matrix Transpose](../../cuda/memory_coalescing_and_access_patterns/memory_coalescing_and_access_patterns.md).
7. **Make one own kernel twice as fast** (30 hours): name the limit first, with a number. Then change one thing at a time. Read [GPU Profiling: The Roofline Model](../../cuda/profiling_and_performance_analysis/profiling_and_performance_analysis.md). The counters of Nsight Compute need [administrator rights](https://developer.nvidia.com/ERR_NVGPUCTRPERM).
8. **Practice kernels under time** (24 hours): a sum, a histogram, a blur, and a matrix multiply from memory, three broken kernels, and five rounds of 60 minutes. Read [Parallel Patterns: Reduction and Histogram](../../cuda/parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md), [Convolution and Stencil](../../cuda/case_studies/accelerate_2d_convolution_and_stencil.md), and [GPU Debugging: The Four compute-sanitizer Tools](../../cuda/debugging_correctness_and_numerics/debugging_correctness_and_numerics.md).
9. **For another company, practice the rounds in C++**. Read [Interview rounds](../interview_rounds/interview_rounds.md). For a design round, use the steps in [Backend](../backend/backend.md#new-graduate-to-mid).

### Evidence of a mid engineer

- One job in production is faster, with both times from the same machine and the same input.
- A check in the release compares new answers with old ones, and stops a wrong version.
- A kernel takes half the time or less, and the limit was named before the change. A table shows the expected and the real gain of each change.
- An unseen kernel gives correct answers in 60 minutes for a normal size, for a size that is not a multiple of the block, and for one element.
- The person names the place where two threads can write to the same address, and what stops them.

### Reasons people stay at new graduate

- They change the code before they know the limit (author's advice).
- They leave the copies out of the time (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- [Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html), [promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html), and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Together AI, GPU programming](https://job-boards.greenhouse.io/togetherai/jobs/4188119007) (official post of one company, 2026-12)
- NVIDIA: [Aced](https://www.aced.io/guides/nvidia-software-engineer-interview) and [Simplify](https://simplify.jobs/blog/nvidia-new-grad-engineer-job) (guide, 2026-12)
- [Rights for GPU counters](https://developer.nvidia.com/ERR_NVGPUCTRPERM) (official, 2026-12)

## Mid to senior

### Expected of a senior engineer

- Open problems get a solution, and projects for the goals of the team get delivered in milestones ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)).
- One CoreWeave post for a senior asks for five or more years. The person writes and optimizes CUDA kernels for language models, proves the gain with benchmarks from kernel to product, leads design reviews, and mentors ([CoreWeave](https://coreweave.com/careers/job?4697100006&board=coreweave&gh_jid=4697100006)).
- One SambaNova post for a senior asks for three or more years, and for speed work across compiler, runtime, and hardware ([SambaNova](https://sambanova.ai/sambanova-available-positions/?gh_jid=5719052004)).
- One NVIDIA post of 2026, now closed, asked for six years and a master's degree, a PhD, or equal experience ([NVIDIA](https://jobs.anitab.org/companies/nvidia/jobs/87705160-senior-inference-engineer-gpu-kernel-optimization)).
- Interviews: in one guide, the NVIDIA design problem comes from the work of the team.

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Ask for one workload** with a high bill, or with users who wait (2 hours).
2. **Write the plan** (15 hours): where the time goes, the best possible result, and two options, one of them without an own kernel. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Build the check first**: a build that fails on a wrong answer and on a slow kernel. Read [High-Performance Reduction: Regression Gate and Correctness Gate](../../cuda/case_studies/implement_high_performance_reduction.md).
4. **Ship in steps** with two or more builders, and test one return. Read [FlashAttention Kernel: Rollout Playbook](../../cuda/case_studies/build_a_flash_attention_kernel.md).
5. **Write the result** (2 hours) with the numbers, the person's own part, and the name of each builder.
6. **Send one change to an open library** (48 hours): a test, the hardware, and the times from before and after. Look at [FlashInfer](https://github.com/flashinfer-ai/flashinfer/blob/main/CONTRIBUTING.md), [CCCL](https://nvidia.github.io/cccl/unstable/contributors/index.html), or [MLX](https://github.com/ml-explore/mlx/blob/main/CONTRIBUTING.md), which runs on a Mac. A maintainer can refuse good work.
7. **Split one job on two GPUs** (20 hours): heat on a grid is a good job, because each GPU needs only the border rows of the other. Read [Multi-GPU: Point-to-point send/recv and Verifying achieved bandwidth](../../cuda/multi_gpu_programming_and_nccl/multi_gpu_programming_and_nccl.md). [Kaggle](https://docs.nvidia.com/datascience/deployment/latest/platforms/kaggle/) has two T4 cards, free for about 30 hours a week in one [guide](https://aiagentskit.com/blog/google-colab-vs-kaggle-notebooks-free-gpu/).
8. **Practice multi-GPU design** (29 hours): the memory and the time of three jobs, then six designs of 45 minutes aloud. Start with [a GPU inference platform](../../llm/case_studies/design_gpu_inference_platform.md), [kernels for LLM inference](../../cuda/case_studies/optimize_llm_inference_kernels.md), and [a CPU pipeline moved to GPUs](../../cuda/case_studies/port_a_cpu_pipeline_to_gpu.md). Read [MoE Dispatch: Time on the wire](../../cuda/case_studies/optimize_moe_expert_parallel_dispatch.md).
9. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- Two or more engineers built from this person's plan, and the result runs in production.
- The time or the cost of one unit of work is known from before and after, on the same input.
- Each build checks the answers and the speed, and the way back is tested.
- A maintainer of an open library merged a change to the speed or the correctness of a kernel. This helps, and luck decides a part.
- In a multi-GPU design of 45 minutes, an engineer confirms four points: the target came before the number of GPUs, the memory, the bytes that move, and the time are calculated, the wait between GPUs is known, and the failure of one GPU has a plan.

### Reasons people stay at mid

- They write a kernel where a library was fast enough (author's advice).
- They add GPUs and never measure the wait between them (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- [Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [CoreWeave, senior engineer for GPU kernels](https://coreweave.com/careers/job?4697100006&board=coreweave&gh_jid=4697100006), [SambaNova, senior AI performance engineer](https://sambanova.ai/sambanova-available-positions/?gh_jid=5719052004), and [NVIDIA, senior inference engineer](https://jobs.anitab.org/companies/nvidia/jobs/87705160-senior-inference-engineer-gpu-kernel-optimization), now closed (official posts of one company each, 2026-12)
- [NVIDIA software engineer, Aced](https://www.aced.io/guides/nvidia-software-engineer-interview) (guide, 2026-12)

## Senior to staff

A staff engineer sets the technical direction of several teams for years ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html), level guide, 2026-12). No source for a staff GPU engineer was found.

A good design exercise for this path: twelve teams share one cluster for training and for serving. Decide who waits, and what happens when a GPU fails. Compare with [the GPU cluster](../../devops/case_studies/design_gpu_training_and_inference_cluster.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide, 2026-12). One Roblox post for a principal GPU engineer asks for ten or more years. The person leads the GPU strategy, designs how teams get GPU capacity, drives the reliability of the fleet, and sets the standards for other teams ([Roblox](https://careers.roblox.com/jobs/7978492?gh_jid=7978492), official post of one company, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
