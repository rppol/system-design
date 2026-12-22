# GPU: mid to senior

You find a slow part and fix it alone. At the end, you led a speed project that others built with you, and you can size a job for many GPUs. We estimate 120 to 250 hours for interview practice. The work proof takes quarters.

One NVIDIA post of 2026 asked for a master's degree, a PhD, or equal experience, and six years of work. It named Nsight tools, CUDA, CUTLASS, or Triton, and servers for language models such as vLLM. From another track, do the proofs in [GPU: new graduate to mid](mid.md) first.

## Speed project led

`gpu-lead` work

Pass when all four are true:

- Two or more engineers built from your plan, and the result runs in production.
- You have the time or the cost of one unit of work, from before and after, on the same input.
- Each build checks the answers and the speed, and you tested the way back.
- Your manager or a senior engineer agrees in writing that you led it.

Tasks:

1. **Ask for the problem** (2 hours): one workload with a high bill, or with users who wait.
2. **Write the plan** (15 hours): where the time goes, the best possible result, and two options, one of them without a kernel of your own. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Build the check first** (at work): a build that fails on a wrong answer and on a slow kernel. Read [High-Performance Reduction: Regression Gate and Correctness Gate](../../cuda/case_studies/implement_high_performance_reduction.md).
4. **Ship it in steps** (at work): traffic that grows, and one tested return. Read [FlashAttention Kernel: Rollout Playbook](../../cuda/case_studies/build_a_flash_attention_kernel.md).
5. **Write the result** (2 hours): half a page with the numbers, your part, and the name of each builder.

## Merged change in an open library

`gpu-merged` build, AI on, needs a network, scored by another person

Pass when both are true:

- A maintainer merged your change to the speed or the correctness of a kernel.
- The request has a test, the hardware, and the times from before and after. You answered the review yourself.

A maintainer can refuse good work, so luck decides a part. A refused change is a story for interviews, but it does not pass.

Tasks:

1. **Choose a library** (6 hours): three open issues. Look at [FlashInfer](https://github.com/flashinfer-ai/flashinfer/blob/main/CONTRIBUTING.md), [CCCL](https://nvidia.github.io/cccl/unstable/contributors/index.html), or [MLX](https://github.com/ml-explore/mlx/blob/main/CONTRIBUTING.md), which runs on a Mac.
2. **Run its tests** (10 hours): a test run without errors before you change a line. The CCCL tests need an NVIDIA GPU.
3. **Show the problem** (10 hours): a small program with the wrong answer or the slow time.
4. **Ask first** (1 hour): a comment on the issue with your plan, if nobody else works on it.
5. **Send one small change** (15 hours): the test, and both times from a benchmark that others can run.
6. **Finish the review** (6 hours): an answer to each comment. All three accept help from AI, but you must understand the change.

## Multi-GPU design in 45 minutes

`gpu-design` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You asked for the target, such as tokens in a second or hours of training, before you chose the number of GPUs.
- You calculated the memory, the bytes that move, and the time. You named what fills up first.
- You split the work, and said how long the GPUs wait.
- You said what happens when one GPU fails, and what you measure first when the GPUs are half idle.

Tasks:

1. **Split one job on two GPUs** (20 hours): a table with the expected and the measured time on one and on two GPUs. Heat that spreads on a grid is a good job, because each GPU needs only the border rows of the other. Read [Multi-GPU: Point-to-point send/recv and Verifying achieved bandwidth](../../cuda/multi_gpu_programming_and_nccl/multi_gpu_programming_and_nccl.md).
2. **Learn to size** (8 hours): the memory and the time of three jobs. Read [LLM Inference Kernels: The Memory-Bandwidth Wall](../../cuda/case_studies/optimize_llm_inference_kernels.md) and [MoE Dispatch: Time on the wire](../../cuda/case_studies/optimize_moe_expert_parallel_dispatch.md).
3. **Do six designs aloud** (18 hours): six recordings of 45 minutes. Open the page only after the clock stops. Start with [a GPU inference platform](../../llm/case_studies/design_gpu_inference_platform.md), [kernels for LLM inference](../../cuda/case_studies/optimize_llm_inference_kernels.md), and [a CPU pipeline moved to GPUs](../../cuda/case_studies/port_a_cpu_pipeline_to_gpu.md).
4. **Get a score** (3 hours): a yes or a no for each pass line, from an engineer.

[Kaggle](https://docs.nvidia.com/datascience/deployment/latest/platforms/kaggle/) gives two T4 cards free for about 30 hours a week after a phone check, in one guide. Or rent two RTX A5000 cards on Runpod for about 0.54 USD an hour. Terminate the pod afterwards, because a stopped pod still pays for its volume disk. Nobody tried the tasks on this page.

## The same in every track

- [Coding, senior](../base/rounds.md): `coding-senior`
- [Stories, senior](../base/rounds.md): `stories-senior`
- [Mock, senior](../base/rounds.md): `mock-senior`

Use C++. For a promotion, you can skip these three.

## Two ways up

- Promotion: collect "Speed project led" first. Then write the case with the [promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
- Change of company: start with the design and the shared proofs. In one guide, the NVIDIA design problem comes from the work of the team, so ask what it builds. Read [Companies](../start/companies.md).

## Why people stop here

- They write a kernel where a library was fast enough.
- They add GPUs and never measure the wait between them.

## Sources

- [NVIDIA senior kernel post](https://jobs.anitab.org/companies/nvidia/jobs/87705160-senior-inference-engineer-gpu-kernel-optimization) (official post, closed, 2026-12)
- [NVIDIA software engineer, Aced](https://www.aced.io/guides/nvidia-software-engineer-interview) (guide, 2026-12)
- [Kaggle and Colab GPUs](https://aiagentskit.com/blog/google-colab-vs-kaggle-notebooks-free-gpu/) (guide, 2026-12)
- [Runpod prices](https://www.runpod.io/pricing) and [Runpod billing](https://docs.runpod.io/pods/pricing) (official, 2026-12)

Next: [Staff](../top/staff.md)
