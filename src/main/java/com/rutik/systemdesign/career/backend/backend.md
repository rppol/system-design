# Backend

A backend engineer builds services and the data behind them. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it.

- Level names differ by company. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps them to the numbers of Google, Meta, Amazon, Microsoft, and Apple.
- The expectations come from published level guides, mostly those of Dropbox and GitLab. This page reads Dropbox IC1, IC2, IC3, IC5, and IC6 as new graduate, mid, senior, staff, and principal. That match is the author's.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Defined tasks with guidance, in clear and tested code | A public service with users, and a coding round passed in practice |
| Mid | Defined projects from design to launch, with little help | One launched feature with a design, users, and a number from before and after |
| Senior | Solutions for open problems, and projects that others build | A project that two or more engineers built from one design, and a finished incident review |
| Staff | Direction for several teams over years | Two other teams that changed their work because of a written direction |
| Principal | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. The free courses CS50x and Missing Semester cover it, in about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished on time, with guidance from a manager or a lead. Questions come early ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html)).
- Code is clear and tested. Bugs are in edge cases, and the main path works (Dropbox IC1).
- Code that somebody else wrote is readable to this person, also in a large codebase (Dropbox IC1).
- One Stripe post asks for programming in courses or side projects, an internship or a project with several people, and clear writing. It also asks for AI tools, with a careful check of their output ([Stripe](https://stripe.com/jobs/search?gh_jid=8128744)).
- The interviews are mostly code. Guides report no design round at Google, and at Meta a coding screen, two coding rounds, and one behavioral round. [Rounds by company](../rounds_by_company/rounds_by_company.md) has the lists.
- Openings are few. Large technology companies hire about 65% fewer new graduates than in 2019, and early startups about 76% fewer ([SignalFire](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026)).

### Steps to new graduate

The builds take about 115 hours. With practice and mocks, plan 300 to 600.

1. **Choose a service** (3 hours): one page with the users, the data, and three endpoints. Two known people must want it.
2. **Build one endpoint** (12 hours): one PostgreSQL table, one endpoint, and one test. Flask is enough. Read [REST APIs: Resource Modeling](../../backend/rest_api_design/rest_api_design.md), [Schema Design: Normal Forms](../../database/schema_design_and_normalization/schema_design_and_normalization.md), and [Testing Flask Applications](https://flask.palletsprojects.com/en/stable/testing/).
3. **Put it online** (12 hours): a public address, and a push that tests and deploys the endpoint. Read [Packaging and shipping code](https://missing.csail.mit.edu/2026/shipping-code/) and [CI/CD: A pipeline as code](../../devops/ci_cd_fundamentals/ci_cd_fundamentals.md).
4. **Practice code each week** (6 hours a week, until the interviews): four new problems, and two repeats of missed ones. Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
5. **Add the main action** (20 hours): users can do the main thing from start to end.
6. **Add sign-in and refuse bad input** (15 hours): one test tries to read the data of another user and fails. Read [Backend Security: A01, A07, and SQL Injection](../../backend/backend_security_owasp/backend_security_owasp.md).
7. **Break it** (15 hours): send the same request twice at once, stop the database, and fix both failures. Read [Locks: SELECT FOR UPDATE](../../database/concurrency_control_and_locking/concurrency_control_and_locking.md) and [REST APIs: Idempotency](../../backend/rest_api_design/rest_api_design.md).
8. **Measure it** (12 hours): the median and the slowest 1% at 50 requests a second for five minutes. Then make the slowest query faster. Read [Load Tests: Constant Arrival Rate](../../backend/load_and_performance_testing/load_and_performance_testing.md) and [SQL: Reading EXPLAIN ANALYZE](../../database/sql_query_optimization/sql_query_optimization.md).
9. **Run it for 30 days** (10 hours): one alert, and half a page about one failure.
10. **Fix bugs in unknown code** (16 hours): take a merged bug fix with a test from an open source service, go back to the commit before it, and add only the test. Do three, in three projects. Read the [AI round playbook](../../cs_fundamentals/dsa_patterns/ai_assisted_round_playbook.md).
11. **Practice the rounds**: coding, six stories, and mocks. Read [Interview rounds](../interview_rounds/interview_rounds.md).
12. **Apply**: students apply for internships first. For a job, apply when the service is online and timed problems go well. Read [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- The service ran for 30 days, and two other people used it.
- A person who never saw the code started it from the README in 10 minutes.
- In a 20-minute talk without AI, the author explained each file and said what breaks first.
- A failing test in unknown code passes after 60 minutes, and the cause fits in two sentences.
- One unseen medium problem and a follow-up take 45 minutes, on three different days.

### Reasons people stay at first project

- There are few openings, as the numbers above show. Luck decides a part (author's advice).
- The project came from a course, and the person cannot say why it is built that way (author's advice).
- The code works, but it is slow, or the person is silent in the interview (author's advice).

### Sources for new graduate

- [Dropbox IC1 software engineer](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html) (level guide, 2026-12)
- [Stripe new graduate post](https://stripe.com/jobs/search?gh_jid=8128744) (official post, 2026-12)
- [SignalFire State of Talent](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026) (data, 2026-12)
- [Google new graduate](https://simplify.jobs/blog/google-new-grad-swe-interview-guide) and [Meta new graduate](https://simplify.jobs/blog/meta-new-grad-swe-interview), Simplify (guide, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- Defined projects go from design to implementation and rollout. The person finds the right solution for a defined problem alone, with high-level guidance from the manager ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html)).
- Existing designs in the area are understood, and changed where needed. Other people's code gets debugged (Dropbox IC2).
- Problems in service are noticed from key metrics, and repaired inside the person's own area (Dropbox IC2).
- Small features ship with minimal guidance, and technical problems are of moderate scope. The engineer reviews code and joins the on-call rotation ([GitLab backend](https://handbook.gitlab.com/job-description-library/engineering/backend-engineer/)).
- Dropbox gives 1.5 to 2 years as the typical time before this level ([promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html)). A guide gives 18 months to two years at Amazon, where a long stay below it counts against a person ([Design Gurus](https://www.designgurus.io/blog/amazon-sde-levels)).
- Interviews add design. Guides report one design round at Meta, and at Amazon one design round and sometimes a class design round.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Ask for one feature** (1 hour): two to eight weeks of work, with one user and one number. Read [Scope and Impact: The two-question test](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write a short design** (8 hours): the problem, the API and table changes, one other option, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Get it approved**: a written yes, and one comment that changed the design.
4. **Launch in steps**: a few users first, then all of them, with a tested switch to turn it off. Read [Deployment Strategies: Feature flags](../../devops/deployment_strategies/deployment_strategies.md).
5. **Write the result** (2 hours): half a page with the number from before and after, the person's own part, and the first problem after launch. Read [Reviews: The brag doc, kept weekly](../../soft_skills/performance_reviews_and_promotions/performance_reviews_and_promotions.md).
6. **Tell the manager about the goal**: say that the next level is the aim, and ask what is missing.
7. **Practice class design** (10 hours): five problems of 45 minutes. Run the main case after 30 minutes, then add one follow-up. Start with a [rate limiter](../../lld/system_design_problems/RateLimiter.md), a [parking lot](../../lld/system_design_problems/ParkingLot.md), and an [elevator](../../lld/system_design_problems/ElevatorSystem.md). Read the [30-minute framework](../../lld/system_design_problems/system_design_problems.md).
8. **Practice system design** (22 hours): draw the current system at work, then do four designs of 45 minutes aloud. Start with a [link shortener](../../hld/case_studies/design_url_shortener.md), a [leaderboard](../../hld/case_studies/design_leaderboard.md), and an [online auction](../../hld/case_studies/design_online_auction.md). Sections 1 to 3 of each page are enough. Read [Capacity Estimation](../../hld/capacity_estimation/capacity_estimation.md).
9. **For another company, practice the rounds**: coding, eight stories, and one full mock loop. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Rounds by company](../rounds_by_company/rounds_by_company.md).

### Evidence of a mid engineer

- Real users have a feature that this person designed, and an engineer approved the design.
- There is a number from before the launch and a number from after.
- The manager agrees in writing that this person owned it from design to launch.
- In a class design problem, a late change fits, and the person says before typing which classes change.
- In a design of 45 minutes, an engineer confirms four points: questions about users and load came first, each main action works from the request to the saved row, the first limit at ten times the load is named and changed, and the user's view of a stopped database is clear.

### Reasons people stay at new graduate

- Promotions follow sustained work at the next level. Dropbox writes "evidence, not faith" ([promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)). A person who only closes tickets well has no such evidence.
- Another person writes each design. At Meta, design and stories have the most weight for the level, says one guide, and weak rounds can lower the offer ([Hello Interview](https://www.hellointerview.com/guides/meta/e4)).
- There is a feature, but no number from before the launch (author's advice).

### Sources for mid

- [Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_software_engineer.html), [promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html), and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [GitLab backend engineer](https://handbook.gitlab.com/job-description-library/engineering/backend-engineer/) (level guide, 2026-12)
- [Meta E4](https://www.hellointerview.com/guides/meta/e4) and [Amazon L5](https://www.hellointerview.com/guides/amazon/l5), Hello Interview (guide, 2026-12)
- [Amazon levels, Design Gurus](https://www.designgurus.io/blog/amazon-sde-levels) (guide, 2026-12)

## Mid to senior

### Expected of a senior engineer

- Open problems get a solution. The person defines milestones, delivers projects for the quarterly goals of the team, and may be the technical lead of a project ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html)).
- Problems that belong to other teams are found and raised early. Less experienced members get help with their craft (Dropbox IC3).
- Problems are of high scope and complexity. The person diagnoses and prevents performance problems at scale, and improves the standards of the team ([GitLab senior backend](https://handbook.gitlab.com/job-description-library/engineering/backend-engineer/)).
- At the upper end, larger projects cross team limits, and each launch has monitoring, known failure areas, and success metrics ([Dropbox IC4](https://dropbox.github.io/dbx-career-framework/ic4_software_engineer.html)). Dropbox expects all engineers to reach IC4 over time, and many stay there.
- Dropbox gives 2 to 3 years as the typical time from IC2 to IC3.
- Interviews test design and leadership. At Google, the behavioral round decides the senior level most, says one guide ([Hello Interview](https://www.hellointerview.com/guides/google/l5)).

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Ask for a costly problem with no owner** (2 hours). Read [Scope and Impact](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (15 hours): two options, the cost of each, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Change it after review** (5 hours): comments from another team, and one decision that was changed or defended.
4. **Lead the build**: two or more engineers build from the design. Move traffic in steps, with a tested way back. Read [System Migrations: Cutover styles and Rollback by state](../../hld/system_migrations/system_migrations.md).
5. **Write the result** (2 hours): both numbers, the person's own part, and the name of each builder. Send it to the manager.
6. **Lead one incident or its review**: first with a senior engineer near. Write a timeline, the causes, and actions with owners. Finish two actions. Read [Incident Playbook: The first ten minutes](../../backend/performance_incident_playbook/performance_incident_playbook.md) and [Blameless postmortem template](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
7. **Practice sizing** (10 hours): five estimates of load and storage, in five minutes each. Read [Capacity Estimation](../../hld/capacity_estimation/capacity_estimation.md).
8. **Practice system design** (21 hours): six designs of 45 minutes aloud, and a score from an engineer. Start with [a notification system](../../hld/case_studies/design_notification_system.md) and [a payment system](../../hld/case_studies/design_payment_system.md).
9. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md).
10. **For another company, agree on the level first**: tell the recruiter the level before the loop. Then practice the rounds in [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- Two or more engineers built from this person's design, and it runs in production.
- There is a number from before and a number from after.
- The manager or a senior engineer agrees in writing that this person led it.
- An incident review has a timeline, and two of its actions are finished.
- In a design of 45 minutes, an engineer confirms four points: users, load, and limits came before the first box, the figures have units and assumptions, two options were compared, and the cost and the result of one failed part are clear.

### Reasons people stay at mid

- More work of the same size does not show the next level. Dropbox writes that there are no boxes to check, and that a promotion follows results at the next level over time ([promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).
- The story says "we", so nobody can see the part of the person (author's advice).
- Nobody pushes. Google L4 and Amazon L5 have no limit in years ([Google](https://www.designgurus.io/blog/google-software-engineer-levels) and [Amazon](https://www.designgurus.io/blog/amazon-sde-levels) levels, Design Gurus).

### Sources for senior

- [Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_software_engineer.html), [IC4](https://dropbox.github.io/dbx-career-framework/ic4_software_engineer.html), [promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html), and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [GitLab senior backend engineer](https://handbook.gitlab.com/job-description-library/engineering/backend-engineer/) (level guide, 2026-12)
- [Google L5, Hello Interview](https://www.hellointerview.com/guides/google/l5) (guide, 2026-12)
- [Google levels](https://www.designgurus.io/blog/google-software-engineer-levels) and [Amazon levels](https://www.designgurus.io/blog/amazon-sde-levels), Design Gurus (guide, 2026-12)

## Senior to staff

A staff engineer sets the technical direction of several teams for years, and delivers it by building or by leading ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_software_engineer.html), level guide, 2026-12). The main steps: name a problem that costs two or more teams, check that leaders want it solved, write the direction, and move two teams to it with numbers from before and after.

A good design exercise for this path: one show has 50,000 seats, a million buyers come in the first minute, and other shows must keep selling. Compare with [the ticket sale design](../../hld/case_studies/design_flash_sale_ticketing.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company, and makes technical choices that have no single right answer and affect many teams ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide, 2026-12). The company must also need such a role, so ask that first (author's advice).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
