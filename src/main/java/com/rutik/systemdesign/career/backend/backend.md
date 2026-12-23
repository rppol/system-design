# Backend

A backend engineer builds services and the data behind them. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it.

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Defined tasks with guidance, in clear and tested code | A public service with users, and a coding round passed in practice |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Defined projects from design to launch, with little help | One launched feature with a design, users, and a number from before and after |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | Solutions for open problems, and projects that others build | A project that two or more engineers built from one design, and a finished incident review |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | Direction for several teams over years | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. The free courses CS50x and Missing Semester cover it, in about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

A new graduate is Google L3 (Software Engineer II), Amazon L4 (SDE I), and Microsoft 59 to 60 (Software Engineer).

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google post for early careers asks for a degree or equal experience, one year of data structures or algorithms, and one year of software in C++ and Python. The person develops features next to senior engineers ([Google](https://www.google.com/about/careers/applications/jobs/results/111182182432547526-software-engineer-compilers-runtimes-and-toolchains-early-career)).
- One Amazon post for graduates of 2027 asks for one programming language, data structures, algorithms, or object-oriented design, and AI tools. The person splits problems into parts, reviews code, writes documentation, checks AI code with care, and helps on call ([Amazon](https://www.amazon.jobs/en/jobs/10593520/software-development-engineer-2027)).
- One Microsoft post with the title Software Engineer says that it suits an engineer early in the career. The person analyzes data and repairs problems with support from experienced engineers, and writes and tests code ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393556978214)). It prints no level, so the match is the author's.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, early career](https://www.google.com/about/careers/applications/jobs/results/111182182432547526-software-engineer-compilers-runtimes-and-toolchains-early-career), [Amazon, SDE 2027](https://www.amazon.jobs/en/jobs/10593520/software-development-engineer-2027), and [Microsoft, software engineer](https://apply.careers.microsoft.com/careers/job/1970393556978214) (official posts of one company each, 2026-12)
- [SignalFire State of Talent](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026) (data, 2026-12)
- [Google new graduate](https://simplify.jobs/blog/google-new-grad-swe-interview-guide) and [Meta new graduate](https://simplify.jobs/blog/meta-new-grad-swe-interview), Simplify (guide, 2026-12)

## New graduate to mid

Mid is Google L4 (Software Engineer III), Amazon L5 (SDE II), and Microsoft 61 to 62 (Software Engineer II).

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L4 post asks for two years of software development. The person designs, tests, and launches features, adds monitoring, rolls out behind experiments, reviews designs, and joins the on-call rotation ([Google](https://www.google.com/about/careers/applications/jobs/results/135368132091880134-software-engineer-iii-infrastructure)).
- One Amazon SDE II post asks for five years of software development and three of design. Others ask for three and two ([Amazon](https://www.amazon.jobs/en/jobs/10565065/software-development-engineer-ii-books-purchase-payments-experience)). The person designs the client and server side of applications, writes APIs, and documents them ([Amazon](https://www.amazon.jobs/en/jobs/10560180/software-development-engineer-ii)).
- One Microsoft post at stage IC3, which is Software Engineer II, gives own parts of a platform to the person, with their reliability, alerts, and on-call duty ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557114415)).
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, Software Engineer III](https://www.google.com/about/careers/applications/jobs/results/135368132091880134-software-engineer-iii-infrastructure), [Amazon, SDE II](https://www.amazon.jobs/en/jobs/10560180/software-development-engineer-ii), and [Microsoft, software engineer IC3](https://apply.careers.microsoft.com/careers/job/1970393557114415) (official posts of one company each, 2026-12)
- [Meta E4](https://www.hellointerview.com/guides/meta/e4) and [Amazon L5](https://www.hellointerview.com/guides/amazon/l5), Hello Interview (guide, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Software Engineer), Amazon L6 (SDE III, in posts Sr. SDE), and Microsoft 63 to 64 (Senior Software Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L5 post asks for five years, and for the design and operation of large distributed systems. The person leads the performance work of an engine ([Google](https://www.google.com/about/careers/applications/jobs/results/82406396443665094-senior-software-engineer)).
- One Amazon Sr. SDE post asks for five years of software and five years of leading design or architecture, and for work as a mentor or technical lead ([Amazon](https://www.amazon.jobs/en/jobs/10610935/sr-software-development-engineer-ace)).
- One Microsoft post at stage IC4, Senior, asks for four years. The person drives the architecture of distributed systems, leads work from concept to live operation, agrees on strategy with partner teams, and mentors ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557139882)).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, senior software engineer](https://www.google.com/about/careers/applications/jobs/results/82406396443665094-senior-software-engineer), [Amazon, Sr. SDE](https://www.amazon.jobs/en/jobs/10610935/sr-software-development-engineer-ace), and [Microsoft, senior software engineer](https://apply.careers.microsoft.com/careers/job/1970393557139882) (official posts of one company each, 2026-12)
- [Google L5, Hello Interview](https://www.hellointerview.com/guides/google/l5) (guide, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Software Engineer) and Microsoft 65 to 66 (Principal Software Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L6 asks for eight years, sets priorities that support the goals of the organization, and aligns strategy and decisions across teams ([Google](https://www.google.com/about/careers/applications/jobs/results/115283448750318278-staff-software-engineer-google-search), official post, 2026-12). The main steps: name a problem that costs two or more teams, check that leaders want it solved, write the direction, and move two teams to it with numbers from before and after.

A good design exercise for this path: one show has 50,000 seats, a million buyers come in the first minute, and other shows must keep selling. Compare with [the ticket sale design](../../hld/case_studies/design_flash_sale_ticketing.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Software Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Amazon post for a principal asks for ten years of software and of leading design, and for a technical strategy of several years ([Amazon](https://www.amazon.jobs/en/jobs/10602681/principal-software-engineer-aws-distributed-sql)). One Google post for a principal asks for 15 years ([Google](https://www.google.com/about/careers/applications/jobs/results/105802161341768390-principal-engineer-google-compute-engine-specialized-instances)). Both are official posts, 2026-12. The company must also need such a role, so ask that first (author's advice).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

