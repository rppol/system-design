# ML: new graduate

You finished the base, or you come from another track. At the end, your model runs in service. We estimate 300 to 600 hours: 114 in the tasks below, the rest in practice, mocks, and backend work.

**Every week until "Coding, new graduate" passes** (6 hours): solve four new problems and repeat two that you missed. Follow the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).

An ML engineer trains a model, ships it, and watches it. For products around a model of another company, take [AI](../ai/entry.md).

Few new graduates get this title. In two US counts from 2026, 11% and about 5% of the posts were for juniors. One Google post asks for a PhD or equal experience.

We ran the rule, the model, and the leak below. Nobody ran the daily job or the timed proofs.

## Forecast in service

`ml-forecast` build, AI on, needs a network

Pass when all four are true:

- On the last 90 days, which the model never saw, its mean error is at least 20% smaller than the error of the rule "the same as last week".
- For 30 days, each forecast was saved before its day began. A public page shows the errors of the model and the rule.
- A table shows the error with one leak and without it.
- You explained each number to an engineer for 20 minutes, without AI.

Tasks:

1. **Choose the data** (3 hours): one page with the forecast, its user, and the hour. We used the electricity demand of Great Britain from [Elexon](https://developer.data.elexon.co.uk), free and without an account. With other data, 20% can be impossible. Ask an engineer now for the 20 minutes.
2. **Score the simple rule** (12 hours): three years of data, and the error of the rule on the last 90 days. Ours was 2,108 megawatts. Read [10 minutes to pandas](https://pandas.pydata.org/docs/user_guide/10min.html) and [Model Evaluation: Regression Metrics](../../ml/model_evaluation_and_selection/model_evaluation_and_selection.md).
3. **Train a model** (15 hours): its error on the 90 days before the last 90. Ours was 1,294, and the rule had 1,741. Training took 20 seconds without a GPU. Read [Supervised Learning: Complete Training Pipeline](../../ml/supervised_learning/supervised_learning.md) and [Time Series: Lag Feature Engineering](../../ml/time_series_forecasting/time_series_forecasting.md).
4. **Look for a leak** (6 hours): a list of inputs, and the hour when you know each one. Then add the value from 30 minutes before. Our error fell to 316, but nobody has that value a day earlier. Read [Leakage: Data-Leakage Taxonomy](../../ml/imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md).
5. **Read the worst days** (6 hours): the ten worst of the same 90 days with causes, and one change. Then score the last 90 days, once. Ours was 1,517, 28% below the rule.
6. **Put it in service** (15 hours): a daily job that saves the forecast, and a page with both errors. [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) is free for public repositories. It [can start late](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) or not at all, so run it hours before midnight. Read [Model Serving: Batch / Offline Inference](../../ml/model_serving_and_inference/model_serving_and_inference.md).
7. **Watch it for 30 days** (10 hours): an alert for missing data and for a large error, and half a page about one failure. Read [Drift: Data Drift vs Concept Drift](../../ml/monitoring_and_drift_detection/monitoring_and_drift_detection.md).
8. **Publish it** (5 hours): a README with the numbers on top. Follow it in a new folder.

## Fault in a training script

`ml-leak` timed, 45 minutes, AI off

Pass when both are true on two days:

- Another person secretly put one fault in a script. You found it, and the score before and after the repair proves it.
- You explained the wrong score in two sentences.

One guide lists a round like this at Stripe.

Tasks:

1. **List eight faults** (4 hours): a page for a friend, such as "one customer is in both sets". Alone, let an AI tool pick one and hide the answer. Read [Leakage: Leakage-Detection Techniques](../../ml/imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md).
2. **Do it four times** (8 hours): notes with the fault, the number that showed it, and the repair. Twice, use a script that you never saw.

## Model from an empty file

`ml-basics` timed, 45 minutes, AI off

Pass when all three are true on two days:

- You drew logistic regression or k-means by lot, and wrote it with only NumPy.
- A test proves it: the gradient agrees with a numerical one, or two clear groups come out right.
- You answered ten basic questions in ten minutes, and eight were right.

Amazon candidates report k-means. One guide gives Microsoft a round like this.

Tasks:

1. **Write both without a clock** (10 hours): two files with tests. Read [NumPy for beginners](https://numpy.org/doc/stable/user/absolute_beginners.html) and [ML Rounds: 6.1 and 6.2](../../ml/ml_interview_patterns/ml_interview_formats_and_rounds.md).
2. **Learn to answer in a minute** (12 hours): 40 answers in your own words, with one failure case each. Read [ML Rounds: ML breadth](../../ml/ml_interview_patterns/ml_interview_formats_and_rounds.md).
3. **Do it four times** (8 hours): four files, and a list of what you forgot.

## The same in every track

- [Coding, new graduate](../base/rounds.md): `coding-entry`
- [Stories, new graduate](../base/rounds.md): `stories-entry`
- [Mock, new graduate](../base/rounds.md): `mock-entry`

## When to apply

1. If you are a student, first read "When to apply" in [Backend: new graduate](../backend/entry.md) for internships and dates.
2. Start after "Put it in service" and one passed coding day.
3. For backend posts, do "Bug in unknown code" in [Backend: new graduate](../backend/entry.md). For data posts, practice SQL with [Data engineer](../side/data.md).
4. In another job, ask to work near the ML team.

## Why people stop here

- An interviewer finds a leak.
- The work ends in a notebook.

## Sources

- Junior posts: [Axial Search](https://axialsearch.com/insights/ml-engineering-jobs) and [Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)
- [Google post for PhD graduates](https://www.google.com/about/careers/applications/jobs/results/123087196289671878-software-engineer-aimachine-learning-phd-early-career-2027-start) (official, 2026-12)
- Rounds: [Stripe](https://prepfully.com/interview-guides/stripe-machine-learning-engineer-interview.md) and [Microsoft](https://prepfully.com/interview-guides/microsoft-machine-learning-engineer.md) (guide, 2026-12), and [Amazon candidates](https://www.aced.io/guides/amazon-machine-learning-engineer-interview/experiences) (several reports, 2026-12)

Next: [ML: new graduate to mid](mid.md)
