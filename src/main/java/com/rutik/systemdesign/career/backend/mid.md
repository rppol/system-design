# Backend: new graduate to mid

You finish small changes at a job, with tests and review. At the end, you took one feature from design to launch, and you can pass a mid-level loop in practice. Plan 100 to 250 hours for interview practice. This is an estimate. The work proof takes months, and practice cannot replace it.

If you come from another track, first pass "Service in public" in [Backend: new graduate](entry.md). You can use a feature from your old track for "Feature owned".

## Feature owned

`be-feature` work

Pass when all three are true:

- You wrote the design, an engineer approved it, and real users have the feature.
- You have a number from before the launch and a number from after.
- Your manager agrees in writing that you owned it from design to launch.

Tasks:

1. **Ask for one feature** (1 hour): a yes from your manager for two to eight weeks of work, with one user and one number. Read [Scope and Impact: The two-question test](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write a short design** (8 hours): one or two pages with the problem, the API and table changes, one other option, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Get it approved** (2 hours): a written yes, and one comment that changed your design.
4. **Launch in steps** (at work): a few users first, then all of them. Test how to switch it off. Read [Deployment Strategies: Feature flags](../../devops/deployment_strategies/deployment_strategies.md).
5. **Write the result** (2 hours): half a page with both numbers, your part, and the first problem after launch. Read [Reviews: The brag doc, kept weekly](../../soft_skills/performance_reviews_and_promotions/performance_reviews_and_promotions.md).

## Classes that accept a change

`be-class` timed, 45 minutes, AI off

Pass when all three are true, on a problem that you never solved:

- After 30 minutes, the program runs the main case and refuses one wrong input.
- In the last 15 minutes, you added one item from "Follow-Up Extensions" on the page of the problem. You opened the page only then.
- Before you typed the change, you said which classes change and which stay. You were right.

Some Amazon loops at this level have a class design round. One guide says that you show classes and relations there, without code. Running code is harder, and it shows whether your classes accept the change.

Tasks:

1. **Do one without a clock** (3 hours): a rate limiter that runs, in any language. Then add limits for free and paid users. Read [Rate Limiter: Requirements and Follow-Up Extensions](../../lld/system_design_problems/RateLimiter.md).
2. **Learn the clock** (1 hour): your own plan for the 45 minutes, on one card. Read [LLD Problems: 30-Minute Framework and 90-Minute Round](../../lld/system_design_problems/system_design_problems.md).
3. **Do four with the clock** (6 hours): four recordings. Start with a [parking lot](../../lld/system_design_problems/ParkingLot.md) and an [elevator](../../lld/system_design_problems/ElevatorSystem.md).

## First design in 45 minutes

`be-design-mid` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You asked for the users, the main actions, and the load first.
- You wrote the API calls and the tables, and each main action works from the request to the saved row.
- You said what breaks first at ten times the load, and you changed that part.
- You said what the user sees when the database stops.

Tasks:

1. **Study one design** (4 hours): one page in your words about a link shortener, with its API, table, and load. Read [Capacity Estimation: A URL Shortener](../../hld/capacity_estimation/capacity_estimation.md) and [the design](../../hld/case_studies/design_url_shortener.md).
2. **Draw your own system** (3 hours): the service that you work on, with its load and its first limit. Ask a team member to correct it.
3. **Do four designs aloud** (12 hours): four recordings of 45 minutes. Open the page only after the clock stops. Start with a [leaderboard](../../hld/case_studies/design_leaderboard.md) and an [online auction](../../hld/case_studies/design_online_auction.md).
4. **Get a score** (3 hours): a yes or a no for each of the four pass lines, from an engineer.

The pages go deeper than a mid-level round. Sections 1 to 3 are enough for a comparison.

## The same in every track

- [Coding, mid](../base/rounds.md): `coding-mid`
- [Stories, mid](../base/rounds.md): `stories-mid`
- [Mock, mid](../base/rounds.md): `mock-mid`

For another company, start with "Coding, mid" if your last timed coding round is more than 60 days old. For a promotion, you can skip these three.

## Two ways up

- Promotion: do "Ask for one feature" this week, and tell your manager that you want the next level. One guide gives one and a half to two years for this step at Google and at Amazon. Staying much longer can count against you there.
- Change of company: do the coding proof first, then the two timed proofs on this page. Tell the recruiter the level that you want before the loop. Read [Companies](../start/companies.md) for the rounds, because not every company has a design round at this level.

At Meta, design and stories have the most weight for the level, says one guide. A story about a feature that another person designed can lower it. So start "Feature owned" also when you plan to leave.

## Why people stop here

- They close tickets well, and another person writes each design.
- They prepare only code, and their first design aloud is in the interview.
- They have a feature and no number from before the launch.

## Sources

- [Meta E4 guide, Hello Interview](https://www.hellointerview.com/guides/meta/e4) (guide, 2026-12)
- [Amazon L5 guide, Hello Interview](https://www.hellointerview.com/guides/amazon/l5) (guide, 2026-12)
- [Google levels, Design Gurus](https://www.designgurus.io/blog/google-software-engineer-levels) (guide, 2026-12)
- [Amazon levels, Design Gurus](https://www.designgurus.io/blog/amazon-sde-levels) (guide, 2026-12)

Next: [Backend: mid to senior](senior.md)
