# ML: mid to senior

You own models. At the end, you led an ML project that others built with you, repaired a model that failed, and can pass a senior loop in practice. We estimate 120 to 250 hours for interview practice. The work proofs take quarters, and practice cannot replace them.

From another track, do "Forecast in service" in [ML: new graduate](entry.md) first, then "Model launched" in [ML: mid](mid.md) if your job allows it. Nobody tried these proofs.

## Model project led

`ml-lead` work

Pass when all four are true:

- Two or more engineers built from your design, and it runs in production.
- An online test gave a user or business number for old and new. You fixed its size and end before the start.
- You tested the way back to the old model.
- Your manager or a senior engineer agrees in writing that you led it.

Tasks:

1. **Ask for the problem** (2 hours): one costly decision that the product makes often. Read [Scope and Impact](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (15 hours): two options, one of them without a model. Add the labels, the cost to run it, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Plan the online test** (6 hours): one page with the number that decides, the number that must not get worse, the size, and the end date. Read [Experimentation: Peeking](../../ml/case_studies/cross_cutting/experimentation_and_online_evaluation.md).
4. **Ship it in steps** (at work): a rule that says when the new model replaces the old one, and one tested return. Read [Model Registry: The promotion gate](../../mlops/model_registry_and_packaging/model_registry_and_packaging.md).
5. **Write the result** (2 hours): half a page with both numbers, your part, and the name of each builder. Send it to your manager.

If you cannot split the users, compare two equal periods, and write what else changed.

## Model failure owned

`ml-failure` work

Pass when all three are true:

- A live model got worse or got wrong data. You showed the cause with numbers: the input, the labels, the code, or the world.
- The number came back after your repair.
- A new check runs in production. It finds the old failure when you replay it.

Tasks:

1. **Ask to lead the next one** (1 hour): a yes from your manager, and a senior engineer beside you. Read [ML Patterns: Debugging a Degraded Production Model](../../ml/ml_interview_patterns/ml_interview_patterns.md).
2. **Stop the harm first** (at work): the old model or a simple rule in its place, and the time that this took. Read [AI Incidents: First 15 minutes](../../mlops/ai_incident_response_and_reliability/ai_incident_response_and_reliability.md).
3. **Find the cause** (at work): a table with each input, before and after. Train again only when you know the cause. Read [Drift and Retraining: Retraining Without Validation](../../ml/case_studies/cross_cutting/drift_monitoring_and_retraining.md).
4. **Add the check** (10 hours): an alert that fires on the bad data from that day, and stays quiet on a normal week.
5. **Write the review** (5 hours): a timeline, the causes, and actions with owners. Read [Incidents: Blameless postmortem template](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).

If no model fails, change the unit of one input in a test system. That does not pass this proof.

## ML design in the domain of the team

`ml-design` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You named the number that must improve and one that must not get worse, before you named a model.
- You gave the load, the time limit, and the cost, with units and assumptions.
- You went deep on one part for ten minutes, with two options and a reason.
- You said how the model changes its own later data, and how you find a failure that has no label yet.

Guides by one seller say that this round has the most weight at Microsoft, and mostly decides the level at Meta. Meta gives E5 one or two. In 2026, many were about language models.

Tasks:

1. **Get the domain** (2 hours): the domain and the number of designs, from the recruiter. Then list five problems in it.
2. **Do six designs aloud** (18 hours): six recordings of 45 minutes, four of them in your domain. Open the page only after the clock stops. Start with [ads](../../ml/case_studies/design_ads_click_prediction.md), [fraud](../../ml/case_studies/design_fraud_detection.md), or [harmful content](../../ml/case_studies/design_harmful_content_detection.md).
3. **Add one with a language model** (4 hours): one more recording, or four if the recruiter names this domain. Start with [answers from company documents](../../llm/case_studies/design_rag_pipeline.md).
4. **Defend a past project** (5 hours): three "why" questions on each of five decisions, answered with numbers. Read [ML Rounds: Project deep dive](../../ml/ml_interview_patterns/ml_interview_formats_and_rounds.md).
5. **Get a score** (3 hours): a yes or a no for each of the four pass lines, from an engineer.

## The same in every track

- [Coding, senior](../base/rounds.md): `coding-senior`
- [Stories, senior](../base/rounds.md): `stories-senior`
- [Mock, senior](../base/rounds.md): `mock-senior`

If the loop has ML coding, add "Attention from an empty file" from [the mid page](mid.md). For a promotion, skip these three.

## Two ways up

- Promotion: collect the two work proofs first. Then write the case with the [promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
- Change of company: start with the design and the shared proofs. Tell the recruiter the level that you want. One candidate for Meta E5 was weak only in ML design. Meta offered E4 in ML, E5 in software, or another ML design.

## Why people stop here

- They report the score, and nobody knows what changed for users.
- They train again when a number falls, without a cause.
- They prepare a general design.

## Sources

- Meta: [Prepfully](https://prepfully.com/interview-guides/meta-machine-learning-engineer.md) and [Aced](https://www.aced.io/guides/meta-machine-learning-engineer-interview) (guide, 2026-12)
- [Microsoft, Prepfully](https://prepfully.com/interview-guides/microsoft-machine-learning-engineer.md) (guide, 2026-12)

Next: [Staff](../top/staff.md)
