# Backend: mid to senior

You own features. At the end, you led a project that others built with you, and you can pass a senior loop in practice. Plan 120 to 250 hours for interview practice. This is an estimate. The work proofs take quarters, and practice cannot replace them.

## Project led

`be-lead` work

Pass when all three are true:

- Two or more engineers built from your design, and it runs in production.
- You have a number from before and a number from after.
- Your manager or a senior engineer agrees in writing that you led it.

Tasks:

1. **Ask for the problem** (2 hours): one costly problem with no owner, from your manager. Read [Scope and Impact](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (15 hours): two options, the cost of each, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Change it after review** (5 hours): comments from another team, and one decision that you changed or defended.
4. **Ship it** (at work): traffic that moves in steps, and a tested way back. Read [System Migrations: Cutover styles and Rollback by state](../../hld/system_migrations/system_migrations.md).
5. **Write the result** (2 hours): half a page with both numbers, your part, and the name of each builder. Send it to your manager.

## Incident owned

`be-incident` work

Pass when both are true:

- You led an incident or its review.
- Two actions from the review are finished.

Tasks:

1. **Ask to lead the next one** (1 hour): a yes from your manager, and a senior engineer beside you. Read [Incident Playbook: The first ten minutes](../../backend/performance_incident_playbook/performance_incident_playbook.md).
2. **Write the review** (at work): a timeline, the causes, and actions with owners. Read [Incidents: Blameless postmortem template](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
3. **Close two actions** (at work): two changes in production.

If your team has no incidents, break a test system and write the review. It is good practice, but it does not pass this proof.

## Design in 45 minutes

`be-design` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You asked for users, load, and limits before you drew a box.
- Your storage and traffic figures have units and assumptions.
- You compared two options and chose one for a stated reason.
- You said what the user sees when one part fails, and what the design costs.

Tasks:

1. **Learn to size** (10 hours): five estimates of load and storage, each in five minutes. Read [Capacity Estimation](../../hld/capacity_estimation/capacity_estimation.md).
2. **Do six designs aloud** (18 hours): six recordings of 45 minutes. Open the page only after the clock stops. Start with [a notification system](../../hld/case_studies/design_notification_system.md) and [a payment system](../../hld/case_studies/design_payment_system.md).
3. **Get a score** (3 hours): a yes or a no for each of the four pass lines, from an engineer.

## The same in every track

- [Coding, senior](../base/rounds.md): `coding-senior`
- [Stories, senior](../base/rounds.md): `stories-senior`
- [Mock, senior](../base/rounds.md): `mock-senior`

For another company, start with "Coding, senior" if your last timed coding round is more than 60 days old. For a promotion, you can skip these three.

## Two ways up

- Promotion: collect the two work proofs first. Then write the case with the [promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). One guide gives two to three years from mid to senior at Google.
- Change of company: start with "Design in 45 minutes" and the shared proofs. Tell the recruiter the level that you want before the loop. If the offer is mid, ask which round decided it. At Google, the leadership round and the design round decide most at this level. Read [Companies](../start/companies.md).

Your stories need real work in both cases. If no project of yours fits "Project led", do "Ask for the problem" first, and practice at the same time.

## Why people stop here

- They do more work of the same size.
- The story says "we", so nobody can see the part of the person.
- Nobody pushes. Google L4 and Amazon L5 have no limit in years.

## Sources

- [Google L5 guide, Hello Interview](https://www.hellointerview.com/guides/google/l5) (guide, 2026-12)
- [Google levels, Design Gurus](https://www.designgurus.io/blog/google-software-engineer-levels) (guide, 2026-12)
- [Amazon levels, Design Gurus](https://www.designgurus.io/blog/amazon-sde-levels) (guide, 2026-12)

Next: [Staff](../top/staff.md)
