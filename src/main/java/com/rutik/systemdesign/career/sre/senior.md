# SRE, DevOps, and platform: mid to senior

You run services with targets and runbooks. At the end, you removed one reliability problem of two or more teams, and you can pass a senior loop in practice. We estimate 120 to 250 hours for interview practice. The work proofs take quarters, and practice cannot replace them. Nobody tried the tasks on this page, and their hours are estimates too.

If you come from another track, first pass "Server that you can rebuild" in [SRE: new graduate](entry.md) and "Simulated outage" in [SRE: new graduate to mid](mid.md).

## Reliability problem removed

`sre-lead` work

Pass when all three are true:

- Two or more teams use your change in production, and you have a number from before and a number from after.
- An error budget or another written limit decided at least one release. The product owner agreed to the rule in writing.
- Your manager or a senior engineer agrees in writing that you led it.

Tasks:

1. **Find the problem** (6 hours): a list of the causes behind the outages of one year, with the lost minutes of each. Pick a cause that no team owns. Read [Scope and Impact](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (15 hours): two options, the cost of each, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Agree on the limit** (at work): one page on what stops when the budget is empty, with a yes from the product owner. Read [SRE Principles: Error-budget policy](../../devops/sre_principles_and_slos/sre_principles_and_slos.md).
4. **Bring the teams over** (at work): two teams on the new way, and the old way switched off for them.
5. **Write the result** (2 hours): half a page with both numbers, your part, and the name of each builder.

For a DevOps or platform job, the problem can be slow releases, or a tool that each team builds again. Then also count the teams that use your tool by choice. Read [Platform Engineering: Common Pitfalls](../../devops/platform_engineering_and_idp/platform_engineering_and_idp.md).

## Outage led

`sre-command` work

Pass when all three are true:

- You led an outage with two or more teams. The timeline shows who decided what, and when.
- The actions of the review that would stop it next time are in production within 30 days.
- A less senior engineer led the repair in a drill that you prepared.

Tasks:

1. **Ask to lead the next one** (1 hour): a yes from your manager, and an experienced leader beside you. Read [Incidents: Incident Command roles](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
2. **Lead it** (at work): a timeline, and another person at the keyboard. You decide and write, and you do not repair.
3. **Close the actions** (at work): each one with an owner and a date, and the link to the change.
4. **Run a drill** (6 hours): 45 minutes from an old outage. You say what the screens show, and the other person says what they do. Read [Accelerating SREs to On-Call: Disaster Role Playing](https://sre.google/sre-book/accelerating-sre-on-call/).

If your team has no outage, the drill is good practice. It does not pass this proof.

## Design with machine counts

`sre-nalsd` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You began with one machine, and said which limit breaks first: processor, memory, disk, or network.
- You gave the number of machines for each part, with the calculation aloud.
- You lost one data center, and the rest still carries the load.
- You changed the design after a tenfold load or half the money.

Google calls this round NALSD. Its book says that sound reasoning matters more than the final number. For Meta, also repeat "Update of 5,000 servers" from the mid page.

Tasks:

1. **Do Google's example** (6 hours): your own numbers for its ad log, on paper, before you read each answer. Read [Non-Abstract Large System Design](https://sre.google/workbook/non-abstract-design/).
2. **Make a card of numbers** (3 hours): one page with the speed of a disk, a network card, and memory, each with its source. Read [Capacity Estimation: Latency Ladder](../../hld/capacity_estimation/capacity_estimation.md).
3. **Do six aloud** (18 hours): six recordings of 45 minutes. Open the page only after the clock stops, and compare only its "Scale Estimation". Start with [logs](../../devops/case_studies/design_log_aggregation_pipeline.md), [metrics](../../devops/case_studies/design_observability_platform.md), and [container images](../../devops/case_studies/design_container_registry.md).
4. **Get a score** (3 hours): a yes or a no for each pass line, from an engineer.

## The same in every track

- [Coding, senior](../base/rounds.md): `coding-senior`
- [Stories, senior](../base/rounds.md): `stories-senior`
- [Mock, senior](../base/rounds.md): `mock-senior`

## Two ways up

- Promotion: collect the two work proofs first. Then write the case with the [promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
- Change of company: start with "Design with machine counts" and the shared proofs. Repeat "Simulated outage" if your last one is more than 60 days old. One recruiter calls Kubernetes and Terraform required at this level.

## Why people stop here

- They are the best at repair, so each outage comes to them, and nobody else learns it.
- The review has actions, and nobody closes them.

## Sources

- Rounds: [Google](https://prepfully.com/interview-guides/google-site-reliability-engineer.md) and [Meta](https://prepfully.com/interview-guides/meta-production-engineer.md) (guide, 2026-12)
- [SRE interviews, KORE1](https://www.kore1.com/sre-interview-questions/) (guide from a recruiter that earns a fee, 2026-12)
- [NALSD](https://sre.google/workbook/non-abstract-design/) and [drills](https://sre.google/sre-book/accelerating-sre-on-call/), Google (official, 2026-12)

Next: [Staff](../top/staff.md)
