# MLOps and ML platform

You run models that other people train. You know which version answers, can bring an old one back, and notice when the answers go wrong. These five proofs replace five of the SRE track. Start at your level: the first proof is for a [new graduate](../sre/entry.md), the next two for [mid](../sre/mid.md), and the last two for [senior](../sre/senior.md). We estimate 100 hours.

Parent: `sre`

We found one useful guide to these interviews, from a recruiter. His lowest level has three years of experience, so prepare for an SRE or backend loop, and look for a team with models in production. He finds four different jobs behind this title, so read the duties. He suggests three talks: which model runs and how you replace it, a real fault, and a system of yours.

No proof here needs a GPU. Nobody tried these tasks.

## Model that you can take back

`mlops-serve` build, AI on, needs a network, replaces `sre-box`

Pass when all four are true:

- Each answer names its version. From one old answer, you find its model, data, and code in five minutes.
- You built that version again, and it gives the same answers to 100 requests.
- Your release refused a model that is worse on a fixed test.
- One command brought the old version back in one minute.

Tasks:

1. **Train a small model** (6 hours): the minutes of a taxi ride from its distance, hour, and zones. 50,000 rows of the [New York taxi trips](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page) are enough. Keep the next month apart.
2. **Put it behind an address** (8 hours): a service that loads one version and logs each input, answer, and version.
3. **Record each version** (6 hours): one file with the data hash, the commit, the packages, the random seed, and the score. Read [Versioning: Reproducibility manifest](../../mlops/artifact_versioning_and_lineage/artifact_versioning_and_lineage.md).
4. **Add the gate** (8 hours): a release that compares with the running model, and one refusal. Read [Model Registry: The promotion gate](../../mlops/model_registry_and_packaging/model_registry_and_packaging.md).
5. **Go back** (4 hours): the seconds, and a test that the old answers are the same.

## Healthy service, wrong answers

`mlops-wrong` timed, 45 minutes, AI off, replaces `sre-outage`

Pass when all three are true on two days:

- All health checks stayed green. You showed with a number which answers are wrong, and since when.
- You brought back good answers before you looked for the cause.
- You named the cause, and the hidden file agrees.

Tasks:

1. **Compare with training** (6 hours): one page with each input and answer next to the training data. Read [Monitoring: Signal classes](../../mlops/production_quality_monitoring_and_drift/production_quality_monitoring_and_drift.md).
2. **Get silent faults** (3 hours): a script from a friend that picks one of eight and hides its name, such as kilometers in place of miles, an old model under the new name, or zero for an empty field.
3. **Do five rounds** (8 hours): five recordings, and the first number that showed each fault.

## Release of a new model

`mlops-release` timed, 45 minutes, AI off, scored by another person, replaces `sre-fleet`

Pass when an engineer confirms all four:

- You asked when the true result arrives before you chose the steps.
- You said what a copy of the traffic shows, and what only a small share of users shows.
- You named the signal that stops it, and the minutes to load the old model.
- You said who can skip the gate, and where that is written.

Tasks:

1. **Study the ways** (4 hours): one page with three ways, and the fault that each one misses. Read [Delivery: Deployment strategy matrix](../../mlops/progressive_delivery_for_model_servers/progressive_delivery_for_model_servers.md).
2. **Do four aloud** (10 hours): four recordings. Start with a fraud model whose true result comes after 45 days. Compare a language model with [AI Release Pipeline](../../mlops/case_studies/design_an_ai_release_pipeline.md).
3. **Get a score** (3 hours): a yes or a no for each pass line.

## Path for model teams

`mlops-platform` work, replaces `sre-lead`

Pass when all three are true:

- Two or more model teams release on the path that you led, without your help.
- You have the days from a finished model to production, before and after.
- Your manager agrees in writing that you led it.

Tasks:

1. **Watch two releases** (6 hours): one page with each step, its wait, and its owner.
2. **Choose what not to build** (8 hours): one page with what you buy, build, and leave. Read [ML Platform: What not to build](../../mlops/ml_platform_architecture_and_build_vs_buy/ml_platform_architecture_and_build_vs_buy.md).
3. **Move two teams** (at work): one release by each while you watch.
4. **Write the result** (2 hours): half a page with both numbers and your part.

## Model service with GPU counts

`mlops-capacity` timed, 45 minutes, AI off, scored by another person, replaces `sre-nalsd`

Pass when an engineer confirms all four:

- You asked for the requests and the longest wait.
- You calculated the number of GPUs, and said how you measure the rate of one.
- You lost one zone, and the rest carries the load.
- You said how long a new copy needs to start, and what users get until then.

Tasks:

1. **Learn the calculation** (6 hours): your own numbers for both examples. Read [Inference Capacity: Capacity arithmetic](../../mlops/inference_autoscaling_and_capacity_planning/inference_autoscaling_and_capacity_planning.md) and [Model Loading: The arithmetic](../../mlops/model_storage_loading_and_cold_start/model_storage_loading_and_cold_start.md).
2. **Do four aloud** (10 hours): four recordings. Start with [an ML platform](../../devops/case_studies/design_ml_platform_infrastructure.md).
3. **Get a score** (3 hours): a yes or a no for each pass line.

## Why people stop here

- They watch the servers and never the answers.

## Sources

- [MLOps interviews, KORE1](https://www.kore1.com/mlops-interview-questions-2026/) (guide from a recruiter that earns a fee, 2026-12)
