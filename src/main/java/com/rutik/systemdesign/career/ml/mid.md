# ML: new graduate to mid

You train models or change them, with help. At the end, you took one model to real users, and you can pass a mid-level loop in practice. We estimate 100 to 250 hours for interview practice. The work proof takes months, and practice cannot replace it.

From another track, do "Forecast in service" in [ML: new graduate](entry.md) first. Nobody tried these proofs.

## Model launched

`ml-launch` work

Pass when all four are true:

- The model beats a simple rule on data from later weeks, and you have both numbers.
- Real users get its output. You have one user or business number with the model and one without it.
- You tested the way back, and an alert fired when you sent wrong input in a test.
- Your manager agrees in writing that you owned it.

Tasks:

1. **Ask for one model** (2 hours): a yes from your manager for one decision that a model can improve, with one user and one number. Read [Scope and Impact: The two-question test](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Set the baseline** (8 hours): the error of a simple rule on the last weeks of data. If the rule is enough, ship it and ask for another model.
3. **Train and look for leaks** (15 hours): the error of the model on the same weeks, and the time when each input is known. Read [Leakage: Group and Temporal Leakage](../../ml/imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md).
4. **Plan the test** (4 hours): the number that decides, the number that must not get worse, and how many users you need. Read [A/B Testing for ML: Sample Size Calculation](../../ml/ml_system_design/ab_testing_for_ml.md).
5. **Launch in steps** (at work): first without effect on users, then a small share, then all. Switch back once. Read [Model Serving: Canary vs Shadow vs Blue-Green](../../ml/model_serving_and_inference/model_serving_and_inference.md).
6. **Set the alert** (8 hours): one check of the input and one of the result. If the truth comes late, watch a number that comes early. Read [Drift: Proxy Metric Monitoring](../../ml/monitoring_and_drift_detection/monitoring_and_drift_detection.md).
7. **Write the result** (2 hours): half a page with the numbers and your part.

If your work has no model, offer one for a decision that a colleague makes each week. Your own forecast does not pass this proof.

## Attention from an empty file

`ml-attention` timed, 45 minutes, AI off

Pass when all three are true on two days:

- You wrote attention with several heads and a causal mask. With the same input and weights, it agrees with PyTorch to four decimals.
- When you change the last token, the results of all earlier tokens stay the same.
- You said why you divide by a square root, and what memory costs when the text is twice as long.

One guide advises this for special tracks at Meta, such as computer vision. If your loop has no ML coding, do this proof last.

Tasks:

1. **Write one head** (5 hours): a file that passes the small test on the page. Read [ML Rounds: 6.4](../../ml/ml_interview_patterns/ml_interview_formats_and_rounds.md).
2. **Write the check** (3 hours): a test against `scaled_dot_product_attention` in PyTorch, without a GPU, and the test with the last token. Read the [PyTorch page](https://docs.pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html).
3. **Add the heads** (4 hours): the shape of each array, written beside each line. Read [Transformers: Multi-Head Attention Detail](../../llm/foundations_and_architecture/foundations_and_architecture.md).
4. **Do it four times** (6 hours): four files from memory.
5. **Add two others** (6 hours): k-means and nearest neighbors, which candidates at Amazon report.

## ML design in 45 minutes

`ml-design-mid` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You named the user, the decision, and the number that must improve, before you named a model.
- You said where the labels come from, and you gave a baseline without a model.
- You split the data by time or by user, and named one leak that this stops.
- You named the test before launch, what you watch after it, and what the user sees when the model fails.

Tasks:

1. **Learn the clock** (3 hours): your plan for the 45 minutes, on one card. Read [ML Design: Common interview time allocation](../../ml/ml_system_design/design_framework.md).
2. **Do five designs aloud** (15 hours): five recordings of 45 minutes. Open the page only after the clock stops. Start with [recommendations](../../ml/case_studies/design_recommendation_engine.md), [customers who leave](../../ml/case_studies/design_churn_prediction.md), and [demand](../../ml/case_studies/design_demand_forecasting.md).
3. **Get a score** (3 hours): a yes or a no for each of the four pass lines, from an engineer.

## The same in every track

- [Coding, mid](../base/rounds.md): `coding-mid`
- [Stories, mid](../base/rounds.md): `stories-mid`
- [Mock, mid](../base/rounds.md): `mock-mid`

At Meta, guides list two coding rounds, one with an AI assistant, usually one ML design, and one story round. Ask for the domain of the design. One Google L4 candidate had a talk about ML and past projects, with only some design. Otherwise use the Meta list.

## Two ways up

- Promotion: start with "Model launched". Show the user number, not the score.
- Change of company or track: start with "ML design in 45 minutes" and the shared proofs. Two Google posts ask for two years of software and one of ML from data to deployment, so do the work proof too.

## Why people stop here

- They improve the score, and no user gets the model.
- They name a model in the first minute of a design.
- They practice only ML.

## Sources

- Meta: [Prepfully](https://prepfully.com/interview-guides/meta-machine-learning-engineer.md) and [Aced](https://www.aced.io/guides/meta-machine-learning-engineer-interview) (guide, 2026-12)
- [Google candidate, September 2026](https://www.aced.io/guides/google-machine-learning-engineer-interview/experiences) (one report, 2026-12)
- [Amazon candidates](https://www.aced.io/guides/amazon-machine-learning-engineer-interview/experiences) (several reports, 2026-12)
- Google posts: [generative AI](https://www.google.com/about/careers/applications/jobs/results/89341510201287366-software-engineer-iii-aiml-genai) and [maps data](https://www.google.com/about/careers/applications/jobs/results/91805137802011334-software-engineer-aimachine-learning-geo-data-quality) (official, 2026-12)

Next: [ML: mid to senior](senior.md)
