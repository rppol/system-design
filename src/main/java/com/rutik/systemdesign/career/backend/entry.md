# Backend: new graduate

You finished the base, or you come from another track. At the end, you can pass a new graduate backend loop in practice. Plan 300 to 600 hours: about 115 in the tasks below, and the rest in the weekly practice, repeats, and mocks. This is an estimate.

**Every week until "Coding, new graduate" passes** (6 hours): solve four new problems and repeat two that you missed. Follow the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).

## Service in public

`be-service` build, AI on

Pass when all three are true:

- The service ran for 30 days, and two other people used it.
- A person who never saw the code started it from your README in 10 minutes.
- An engineer asked about it for 20 minutes. You explained each file and what breaks first, without AI.

Tasks:

1. **Choose it** (3 hours): one page with the users, the data, and three endpoints. Pick something that two people you know will use. Ask an engineer now for the 20 minutes at the end.
2. **Build one endpoint** (12 hours): one PostgreSQL table, one endpoint, and one test, on your computer. Flask from CS50 is enough. Read [REST APIs: Resource Modeling](../../backend/rest_api_design/rest_api_design.md), [Schema Design: Normal Forms](../../database/schema_design_and_normalization/schema_design_and_normalization.md), and [Testing Flask Applications](https://flask.palletsprojects.com/en/stable/testing/).
3. **Put it online** (12 hours): a public address, and a push that tests and deploys this one endpoint. Rent a small server or use a host. Read [Packaging and shipping code](https://missing.csail.mit.edu/2026/shipping-code/) and [CI/CD: A pipeline as code](../../devops/ci_cd_fundamentals/ci_cd_fundamentals.md).
4. **Add the second action** (20 hours): your users can do the main thing from start to end.
5. **Add sign-in and bad input** (15 hours): a test that tries to read the data of another user and fails. Read [Backend Security: A01, A07, and SQL Injection](../../backend/backend_security_owasp/backend_security_owasp.md).
6. **Break it** (15 hours): notes on two failures, and a fix for each. Send the same request twice at once, and stop the database. Read [Locks: SELECT FOR UPDATE](../../database/concurrency_control_and_locking/concurrency_control_and_locking.md) and [REST APIs: Idempotency](../../backend/rest_api_design/rest_api_design.md).
7. **Measure it** (12 hours): the median and the slowest 1% at 50 requests a second for five minutes. Then make the slowest query faster. Read [Load Tests: Constant Arrival Rate](../../backend/load_and_performance_testing/load_and_performance_testing.md) and [SQL: Reading EXPLAIN ANALYZE](../../database/sql_query_optimization/sql_query_optimization.md).
8. **Watch it for 30 days** (10 hours): one alert, and half a page about one failure.

## Bug in unknown code

`be-bug` timed, 60 minutes, AI on, needs a network

Pass when both are true:

- The project's own test passes, in code that you never saw before.
- You explain the cause in two sentences, and you say how you checked one AI answer.

Tasks:

1. **Set up the drill** (4 hours): a small open source service with one failing test. Find a merged bug fix that has a test, check out the commit before it, and add only the test. Ask a friend to choose the fix, or read only the issue.
2. **Do it three times** (12 hours): three fixes in three projects. Read the [AI round playbook](../../cs_fundamentals/dsa_patterns/ai_assisted_round_playbook.md).

## The same in every track

- [Coding, new graduate](../base/rounds.md): `coding-entry`
- [Stories, new graduate](../base/rounds.md): `stories-entry`
- [Mock, new graduate](../base/rounds.md): `mock-entry`

Read [Companies](../start/companies.md) for the rounds at the company that you want.

## When to apply

1. If you are a student, apply for internships before you finish this page.
2. For a job, apply when "Put it online" is done and you passed one of the three coding days. Answers can take weeks.
3. Watch the job page of each company. One guide says that Google posts most new graduate jobs in July and August, and that they close in days. Read the degree line first, because some posts ask for a PhD.
4. Ask a person who knows your work for a referral. In a survey of about 500 engineers, a warm referral was near the top and a referral from a stranger near the bottom. Most of them had four or more years of work, so the result can differ for you.
5. Apply to companies of every size. Early-stage startups hire about 76% fewer new graduates than in 2019, so do not count on them alone.

## Why people stop here

- There are few openings. Twelve large technology companies hire about 65% fewer new graduates than in 2019.
- The project came from a course, and the person cannot say why it is built that way.
- The code works, but it is slow, or the person is silent.

## Sources

- [SignalFire State of Talent](https://www.signalfire.com/blog/signalfire-state-of-talent-report-2026) (data, 2026-12)
- [How to get in the door](https://interviewing.io/blog/how-to-get-in-the-door-at-top-companies-part-1) (data from a survey by a mock seller, page of 2024, 2026-12)
- [Google new graduate, Simplify](https://simplify.jobs/blog/google-new-grad-swe-interview-guide) (guide, 2026-12)
- [Google AI round, Aced](https://www.aced.io/blog/google-ai-coding-interview) (guide that cites the press, 2026-12)

Next: [Backend: new graduate to mid](mid.md)
