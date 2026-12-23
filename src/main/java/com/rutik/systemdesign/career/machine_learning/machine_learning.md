# Machine learning

A machine learning engineer trains a model, ships it, and watches it. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. For products around a language model of another company, read [AI engineering](../ai_engineering/ai_engineering.md).

- The expectations come from two published level guides: the machine learning engineer guide of Dropbox (IC1, IC2, IC3, IC4, IC5), and the machine learning engineer guide of the UK government (senior and lead). The match with the level names here is the author's. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps the names of other companies.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Basic machine learning, applied with the tools of the team | A forecast that runs each day and beats a simple rule |
| Mid | High-quality models from standard parts, and all stages from data to monitoring | One model launched to users, with a number with it and without it |
| Senior | Business problems turned into models, metrics, and experiments | A model project that others built, and a failed model repaired |
| Staff | The quality of all models of a team, and valid experiments | Two other teams that changed their work because of a written direction |
| Principal | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- The person learns the basics of machine learning and how they apply to business problems, adapts existing guides for new uses, and analyzes data with simple methods. The code is clear and tested ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_machine_learning_engineer.html)).
- Few new graduates get this title. In two US counts of 2026, 11% and about 5% of the posts were for juniors. One Google post for early careers asks for a PhD.
- Interviews: mostly code, with a round on models. One guide lists a round at Stripe where a script with a fault gets repaired, and a round at Microsoft with basic models in code. One Amazon candidate reports k-means.

### Steps to new graduate

The builds and drills take about 115 hours. With backend work, practice, and mocks, plan 300 to 600.

1. **Choose the data** (3 hours): one page with the forecast, its user, and the hour. The electricity demand of Great Britain from [Elexon](https://developer.data.elexon.co.uk) is free and needs no account.
2. **Score a simple rule** (12 hours): the error of "the same as last week" on the last 90 days. Read [10 minutes to pandas](https://pandas.pydata.org/docs/user_guide/10min.html) and [Model Evaluation: Regression Metrics](../../ml/model_evaluation_and_selection/model_evaluation_and_selection.md).
3. **Train a model** (15 hours) and score it on the 90 days before the last 90. In the author's test, the rule had an error of 1,741 megawatts and the model 1,294, after 20 seconds of training without a GPU. Read [Supervised Learning: Complete Training Pipeline](../../ml/supervised_learning/supervised_learning.md) and [Time Series: Lag Feature Engineering](../../ml/time_series_forecasting/time_series_forecasting.md).
4. **Look for a leak** (6 hours): list each input with the hour when it is known. Then add the value from 30 minutes before, and see how good a wrong score looks. Read [Leakage: Data-Leakage Taxonomy](../../ml/imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md).
5. **Read the worst days** (6 hours): ten days with causes, and one change. Then score the last 90 days once. The author's model was 28% better than the rule.
6. **Practice code each week** (6 hours a week). Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
7. **Put it in service** (15 hours): a daily job that saves the forecast before the day begins, and a page with both errors. [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) is free for public repositories. Read [Model Serving: Batch / Offline Inference](../../ml/model_serving_and_inference/model_serving_and_inference.md).
8. **Run it for 30 days** (10 hours): an alert for missing data and for a large error. Read [Drift: Data Drift vs Concept Drift](../../ml/monitoring_and_drift_detection/monitoring_and_drift_detection.md).
9. **Publish it** (5 hours): a README with the numbers on top.
10. **Find faults in training scripts** (12 hours): a friend or an AI tool hides one fault, such as one customer in both sets. Do four in 45 minutes each. Read [Leakage: Leakage-Detection Techniques](../../ml/imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md).
11. **Write models from an empty file** (30 hours): logistic regression and k-means with only NumPy and a test, and 40 basic questions answered in a minute each. Read [ML Rounds: ML breadth](../../ml/ml_interview_patterns/ml_interview_formats_and_rounds.md) and [NumPy for beginners](https://numpy.org/doc/stable/user/absolute_beginners.html).
12. **Practice the rounds and apply**, also for general software engineer posts and data analyst posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- On the last 90 days, which the model never saw, its mean error is at least 20% smaller than the error of the rule.
- For 30 days, each forecast was saved before its day began, and a public page shows the errors.
- A table shows the error with one leak and without it.
- In a 20-minute talk without AI, the author explained each number.
- A hidden fault in a training script is found in 45 minutes, and the score before and after the repair proves it.

### Reasons people stay at first project

- The work ends in a notebook, and nobody uses the model (author's advice).
- An interviewer finds a leak (author's advice).
- Few posts exist, as the counts above show.

### Sources for new graduate

- [Dropbox IC1 machine learning engineer](https://dropbox.github.io/dbx-career-framework/ic1_machine_learning_engineer.html) (level guide, 2026-12)
- Junior posts: [Axial Search](https://axialsearch.com/insights/ml-engineering-jobs) and [Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)
- [Google post for PhD graduates](https://www.google.com/about/careers/applications/jobs/results/123087196289671878-software-engineer-aimachine-learning-phd-early-career-2027-start) (official post, 2026-12)
- Rounds: [Stripe](https://prepfully.com/interview-guides/stripe-machine-learning-engineer-interview.md) and [Microsoft](https://prepfully.com/interview-guides/microsoft-machine-learning-engineer.md) (guide, 2026-12), and [Amazon candidates](https://www.aced.io/guides/amazon-machine-learning-engineer-interview/experiences) (several reports, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- The person builds high-quality models from standard parts, knows the methods of the area, and understands each stage: task, data, features, model, tests, release, and monitoring ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_machine_learning_engineer.html)).
- Projects go from design to rollout with high-level guidance (Dropbox IC2).
- Two Google posts ask for two years of software and one of machine learning, from data to deployment.
- Interviews: at Meta, guides list two coding rounds, one with an AI assistant, usually one ML design, and one round on behavior. One Google L4 candidate had a talk about ML and past projects, with only some design.
- Dropbox gives 1.5 to 2 years as the typical time before this level ([promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html)).

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Ask for one decision that a model can improve** (2 hours), with one user and one number. Read [Scope and Impact: The two-question test](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Set the baseline** (8 hours): the error of a simple rule on the last weeks of data. If the rule is enough, ship it, and ask for another model.
3. **Train and look for leaks** (15 hours): the error on the same weeks, and the time when each input is known. Read [Leakage: Group and Temporal Leakage](../../ml/imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md).
4. **Plan the test** (4 hours): the number that decides, the number that must not get worse, and the number of users. Read [A/B Testing for ML: Sample Size Calculation](../../ml/ml_system_design/ab_testing_for_ml.md).
5. **Launch in steps**: first without effect on users, then a small share, then all. Switch back once. Read [Model Serving: Canary vs Shadow vs Blue-Green](../../ml/model_serving_and_inference/model_serving_and_inference.md).
6. **Set two alerts** (8 hours): one for the input and one for the result. If the truth comes late, watch a number that comes early. Read [Drift: Proxy Metric Monitoring](../../ml/monitoring_and_drift_detection/monitoring_and_drift_detection.md).
7. **Write the result** (2 hours): the numbers and the person's own part.
8. **Practice ML design** (21 hours): five designs of 45 minutes aloud. Start with [recommendations](../../ml/case_studies/design_recommendation_engine.md), [customers who leave](../../ml/case_studies/design_churn_prediction.md), and [demand](../../ml/case_studies/design_demand_forecasting.md). Read [ML Design: Common interview time allocation](../../ml/ml_system_design/design_framework.md).
9. **If the loop has ML code, write attention from an empty file** (24 hours): several heads and a causal mask, with a test against PyTorch. Read [ML Rounds: 6.4](../../ml/ml_interview_patterns/ml_interview_formats_and_rounds.md) and [Transformers: Multi-Head Attention Detail](../../llm/foundations_and_architecture/foundations_and_architecture.md).
10. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- The model beats a simple rule on data from later weeks, with both numbers.
- Real users get its output, and one user or business number is known with the model and without it.
- The way back is tested, and an alert fired when wrong input arrived in a test.
- The manager agrees in writing that this person owned the model.
- In an ML design of 45 minutes, an engineer confirms four points: the user, the decision, and the number came before the model, the labels and a baseline are named, the data is split by time or by user, and the test before launch and the failure view are clear.

### Reasons people stay at new graduate

- They improve the score, and no user gets the model (author's advice).
- They name a model in the first minute of a design (author's advice).
- They practice only machine learning, and the loop has rounds of code (author's advice).

### Sources for mid

- [Dropbox IC2 machine learning engineer](https://dropbox.github.io/dbx-career-framework/ic2_machine_learning_engineer.html) and [promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html) (level guide, 2026-12)
- Google posts: [generative AI](https://www.google.com/about/careers/applications/jobs/results/89341510201287366-software-engineer-iii-aiml-genai) and [maps data](https://www.google.com/about/careers/applications/jobs/results/91805137802011334-software-engineer-aimachine-learning-geo-data-quality) (official posts, 2026-12)
- Meta: [Prepfully](https://prepfully.com/interview-guides/meta-machine-learning-engineer.md) and [Aced](https://www.aced.io/guides/meta-machine-learning-engineer-interview) (guide, 2026-12)
- [Google candidate, September 2026](https://www.aced.io/guides/google-machine-learning-engineer-interview/experiences) (one report, 2026-12)

## Mid to senior

### Expected of a senior engineer

- The person turns a business problem into a clear task such as ranking or classification, designs each stage, tracks offline and online metrics, and changes the plan after experiments ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_machine_learning_engineer.html)).
- At the upper end, the person defines the experiment strategy and new metrics that change the roadmap of the team ([Dropbox IC4](https://dropbox.github.io/dbx-career-framework/ic4_machine_learning_engineer.html)).
- A senior machine learning engineer decides which model fits a product, puts models into production, connects them to other systems, and checks that live models stay safe and keep working ([UK government](https://ddat-capability-framework.service.gov.uk/role/machine-learning-engineer/)).
- Interviews: at Meta, E5 has one or two ML design rounds, in two guides. The round has a lot of weight for the level, says one of them. At Microsoft, that round has the most weight, says a guide.

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Ask for one costly decision** that the product makes often (2 hours). Read [Scope and Impact](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (15 hours): two options, one of them without a model, with the labels, the cost to run it, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Plan the online test** (6 hours): the number that decides, the number that must not get worse, the size, and the end date. Read [Experimentation: Peeking](../../ml/case_studies/cross_cutting/experimentation_and_online_evaluation.md).
4. **Ship in steps** with two or more builders: a rule for when the new model replaces the old one, and one tested return. Read [Model Registry: The promotion gate](../../mlops/model_registry_and_packaging/model_registry_and_packaging.md).
5. **Write the result** (2 hours) with both numbers, the person's own part, and the name of each builder.
6. **Lead the repair of a failed model**: stop the harm first with the old model or a rule. Then compare each input before and after, and train again only when the cause is known. Read [ML Patterns: Debugging a Degraded Production Model](../../ml/ml_interview_patterns/ml_interview_patterns.md), [AI Incidents: First 15 minutes](../../mlops/ai_incident_response_and_reliability/ai_incident_response_and_reliability.md), and [Drift and Retraining: Retraining Without Validation](../../ml/case_studies/cross_cutting/drift_monitoring_and_retraining.md).
7. **Add a check and write the review** (15 hours): the check fires on the bad data of that day and stays quiet on a normal week. Read [Blameless postmortem template](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
8. **Practice ML design in the domain of the team** (32 hours): ask the recruiter for the domain, then do six designs aloud, and one with a language model. Start with [ads](../../ml/case_studies/design_ads_click_prediction.md), [fraud](../../ml/case_studies/design_fraud_detection.md), or [harmful content](../../ml/case_studies/design_harmful_content_detection.md), and [answers from company documents](../../llm/case_studies/design_rag_pipeline.md).
9. **Defend a past project** (5 hours): three "why" questions on each of five decisions. Read [ML Rounds: Project deep dive](../../ml/ml_interview_patterns/ml_interview_formats_and_rounds.md).
10. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- Two or more engineers built from this person's design, and it runs in production.
- An online test with a fixed size and end gave a user or business number for old and new.
- The way back to the old model is tested.
- For a live model that got worse, the cause is shown with numbers, the number came back, and a new check finds the old failure in a replay.
- In an ML design of 45 minutes, an engineer confirms four points: the number to improve and the number to protect came first, load, time limit, and cost have units, one part went deep for ten minutes, and the effect of the model on its own later data is covered.

### Reasons people stay at mid

- They report the score, and nobody knows what changed for users (author's advice).
- They train again when a number falls, without a cause (author's advice).
- They prepare a general design, and the round is in the domain of the team (author's advice).
- One candidate for Meta E5 was weak only in ML design. The choices were E4 in ML, E5 in software, or another ML design interview ([Prepfully](https://prepfully.com/interview-guides/meta-machine-learning-engineer.md)).

### Sources for senior

- Dropbox [IC3](https://dropbox.github.io/dbx-career-framework/ic3_machine_learning_engineer.html) and [IC4](https://dropbox.github.io/dbx-career-framework/ic4_machine_learning_engineer.html) machine learning engineer (level guide, 2026-12)
- [UK government, machine learning engineer](https://ddat-capability-framework.service.gov.uk/role/machine-learning-engineer/) (level guide, page of August 2026, 2026-12)
- [Meta](https://prepfully.com/interview-guides/meta-machine-learning-engineer.md) and [Microsoft](https://prepfully.com/interview-guides/microsoft-machine-learning-engineer.md), Prepfully, and [Meta, Aced](https://www.aced.io/guides/meta-machine-learning-engineer-interview) (guide, 2026-12)

## Senior to staff

A staff machine learning engineer owns the strategy for the quality of all models of the team, including privacy, bias, and security, and makes sure that experiments and metrics are valid. The person also proposes new business goals that machine learning makes possible ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_machine_learning_engineer.html), level guide, 2026-12). In the UK government guide, a lead defines ways of working across the whole life of a model, and assures the models in use ([UK government](https://ddat-capability-framework.service.gov.uk/role/machine-learning-engineer/), level guide, 2026-12).

A good design exercise for this path: 500 engineers run 1,000 models, and a new model needs six weeks to go live. Make it one week. Compare with [the ML platform](../../ml/case_studies/design_ml_platform.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company, and makes technical choices that have no single right answer and affect many teams ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide for software engineers, 2026-12). The Dropbox guide for machine learning ends at staff.

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
