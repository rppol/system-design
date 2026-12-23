# Data engineering

A data engineer brings data from many sources into tables that people trust. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [Backend](../backend/backend.md).

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Defined tasks with guidance, in tested code and data models | A pipeline that ran for 30 days, and that two people used |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Pipelines and data models built and run alone | One data product launched, with users and a number from before and after |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | Solutions for open data problems, and pipelines that others build | A project that two or more engineers built, and a wrong number traced and repaired |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | The architecture and the shared definitions of the data of a whole product | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

A new graduate is Google L3 (Data Engineer), Amazon L4 (Data Engineer I), and Microsoft 59 to 60 (Software Engineer). Google and Amazon have their own data engineer titles. Microsoft posts most of this work under software engineer titles.

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Amazon Data Engineer I post asks for experience with data models, warehouses, and pipelines, one query language, and one scripting language. The person builds pipelines from many sources, improves models and workflows, and writes code that is secure, testable, and easy to maintain ([Amazon](https://www.amazon.jobs/en/jobs/10616803/data-engineer-i)).
- No first level post for this work was found at Google or Microsoft in December 2026.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
- Interviews: at Amazon, one interview and then three or four more, on SQL, data models, moving data, one programming language, and the Leadership Principles. At Google, one or two screens with SQL and code, then four or five interviews, in one guide. The guide names no level.
- In US posts of spring 2026, 21.8% of the data analyst posts and 14.3% of the software engineer posts were for entry level, and much less for data engineers ([Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/)).

### Steps to new graduate

The builds and drills take about 85 hours. With practice and mocks, plan 300 to 600.

1. **Choose a question** (3 hours): two users, a question from each, and a free source that changes daily, such as [earthquakes](https://earthquake.usgs.gov/fdsnws/event/1/).
2. **Load one day** (10 hours): the raw file as it came, one table in DuckDB or PostgreSQL, and a test that counts the rows.
3. **Model the data** (12 hours): one event table, two tables that describe it, and one sentence on what a row is. Read [Warehouse: The four-step dimensional design process](../../database/data_warehouse_modeling/data_warehouse_modeling.md).
4. **Make it safe to repeat** (12 hours): a test that loads one day twice, and a command that reloads 30 days. Read [Batch Jobs: Late data and Backfills](../../backend/batch_processing_and_scheduling/batch_processing_and_scheduling.md).
5. **Check the data** (8 hours): a missing key, a double row, an old file, and a strange number of rows each stop the load. Read [Warehouse: Data quality](../../database/data_warehouse_modeling/data_warehouse_modeling.md).
6. **Run it each day for 30 days** (16 hours): a schedule, an alert, and a page with the answer. GitHub Actions is [free for public repositories](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
7. **If the posts name them, move it** to [Airflow](../../technologies/apache_airflow/apache_airflow.md) or [Spark](../../technologies/apache_spark/apache_spark.md).
8. **Practice SQL and Python under time** (22 hours): joins and aggregates in [PostgreSQL Exercises](https://pgexercises.com/), then ten rounds of 25 minutes SQL and 25 minutes Python. Read [SQL: Window Functions](../../database/sql_query_optimization/sql_query_optimization.md).
9. **Practice the rounds and apply**, also for data analyst and software posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- The pipeline ran for 30 days, and two other people used its answer.
- One day was loaded twice, and all tables were built again from the raw files. No count changed.
- A check stopped a bad file before users saw it.
- In a 20-minute talk without AI, the author explained each step.
- On three days, three of five new SQL questions and three of five new Python questions were right, in 25 minutes each. One guide gives these numbers for Meta.

### Reasons people stay at first project

- Few entry posts exist, as the count above shows. An analyst or software post is a second way in (author's advice).
- They start code before they ask a question, in one guide about Meta ([Aced](https://www.aced.io/guides/meta-data-engineer-interview)).

### Sources for new graduate

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Amazon, Data Engineer I](https://www.amazon.jobs/en/jobs/10616803/data-engineer-i) (official posts of one company each, 2026-12)
- [Amazon, data roles for students](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/university/data) (official, 2026-12)
- [Google data engineer](https://www.aced.io/guides/google-data-engineer-interview) and [Meta data engineer](https://www.aced.io/guides/meta-data-engineer-interview), Aced, and [Meta, Prepfully](https://prepfully.com/interview-guides/facebook-data-engineer.md) (guide, 2026-12)
- [Entry level posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)

## New graduate to mid

Mid is Google L4 (Data Engineer, or Software Engineer III), Amazon L5 (Data Engineer II), and Microsoft 61 to 62 (Software Engineer II).

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google Data Engineer post without a level asks for Python, one year of data warehouses, and one of AI agents. The person develops, tests, and maintains large pipelines alone, and helps with their design ([Google](https://www.google.com/about/careers/applications/jobs/results/96475915810153158-data-engineer)).
- One Amazon Data Engineer II post asks for three years of data engineering, with one year each of loading processes, data models, and SQL at large scale ([Amazon](https://www.amazon.jobs/en/jobs/10621166/data-engineer-ii)).
- One post of GitHub, a Microsoft company, at stage IC3 owns the health of data systems, writes proposals and prototypes, reviews code, and joins the on-call rotation ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557109153)).
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
- A data engineer connects systems with data flows, documents the mapping from source to target, makes manual flows repeatable, and builds data that others can analyze ([UK government](https://ddat-capability-framework.service.gov.uk/role/data-engineer/)).
- Interviews: at Meta, a screen with 25 minutes of SQL and 25 of Python, then three or four interviews on product questions, a data model, SQL, and Python, and one on behavior. The guide names no level.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Ask for one data product** (1 hour), with one user and one number. Read [Scope and Impact: The two-question test](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write a short design** (8 hours): the tables, what one row is, one other option, and the way back. Read [Design Docs](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Launch it beside the old report**, compare both, and then move the users.
4. **Write the result** (2 hours) with the number from before and after, and the person's own part.
5. **Practice data models** (21 hours): keep the history of a customer who moves to another city, then model six apps from a phone in 60 minutes each, with SQL and Python on ten rows. Read [Warehouse: SCD type 2 load](../../database/data_warehouse_modeling/data_warehouse_modeling.md).
6. **Practice pipeline design** (24 hours): six designs of 45 minutes aloud. Start with a [live dashboard](../../database/case_studies/design_realtime_analytics_platform/design_realtime_analytics_platform.md) and a [metrics platform](../../database/case_studies/design_metrics_platform/design_metrics_platform.md). Read [Data Warehouse: sections 1 to 4](../../database/case_studies/design_data_warehouse_and_semantic_layer/design_data_warehouse_and_semantic_layer.md).
7. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- Real users read a table or report that this person designed, and an engineer approved the design.
- There is a number from before and after, such as hours of manual work or the age of the data.
- In a data model of 60 minutes, each table has a sentence on what one row is, the SQL gives the right answer, and old orders keep the old city of a customer.
- In a pipeline design of 45 minutes, an engineer confirms four points: readers, age, and volume came first, each store has a reason, a late row, a double row, and a half-finished step are covered, and last month can be repaired after a bug.

### Reasons people stay at new graduate

- They write queries on request, and another person designs the tables (author's advice).
- A second load changes the counts, so nobody trusts the data (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, data engineer](https://www.google.com/about/careers/applications/jobs/results/96475915810153158-data-engineer), [Amazon, Data Engineer II](https://www.amazon.jobs/en/jobs/10621166/data-engineer-ii), [Microsoft, GitHub data platform](https://apply.careers.microsoft.com/careers/job/1970393557109153) (official posts of one company each, 2026-12)
- [UK government, data engineer](https://ddat-capability-framework.service.gov.uk/role/data-engineer/) (level guide, page of May 2026, 2026-12)
- [Meta data engineer, Prepfully](https://prepfully.com/interview-guides/facebook-data-engineer.md) (guide, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Data Engineer), Amazon L6 (Senior Data Engineer), and Microsoft 63 to 64 (Senior Software Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google Senior Data Engineer post asks for five years of data processing and five of warehouse programs. The person shapes unclear requests with other teams, starts from the business problem, and writes short design documents and data definitions ([Google](https://www.google.com/about/careers/applications/jobs/results/106950154560381638-senior-data-engineer-merchant-shopping)).
- One Amazon Senior Data Engineer post asks for five years of data engineering and for mentoring. The person owns the data architecture of the team, sets rules for pipelines, reviews them, and builds patterns that several teams adopt ([Amazon](https://www.amazon.jobs/en/jobs/10620332/senior-data-engineer-aws-analytics-engineering)).
- One Microsoft post at stage IC4 designs pipelines and data stores for speed, scale, fresh data, and cost, and takes reports from the request to production ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557075386)).
- A senior data engineer reuses existing flows, leads the build of streaming systems, and makes processes faster ([UK government](https://ddat-capability-framework.service.gov.uk/role/data-engineer/)).

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Ask for a costly data problem with no owner** (2 hours), such as three teams with three numbers for the same thing. Read [Scope and Impact](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (15 hours): two options with their cost, and the way back. Change it after comments from another team.
3. **Lead the build** with two or more engineers, and move the readers in steps. Read [System Migrations: Cutover styles and Rollback by state](../../hld/system_migrations/system_migrations.md).
4. **Write the result** (2 hours) with both numbers and the name of each builder.
5. **Lead the review of one wrong number**: a timeline, the cause, and two finished actions. A wrong number in a report counts as an incident. Read [Blameless postmortem template](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
6. **Practice pipeline design with cost**: in each design, compare the cost of two options.
7. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- Two or more engineers built from this person's design, and other teams use the data.
- There is a number from before and after, and the manager or a senior engineer agrees in writing that this person led it.
- A wrong number was traced to its cause, and a new check stops it.
- In a pipeline design of 45 minutes, two designs are compared by cost.

### Reasons people stay at mid

- More pipelines of the same size do not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).
- Each team has its own number, and nobody settles which one counts (author's advice).

### Sources for senior

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, senior data engineer](https://www.google.com/about/careers/applications/jobs/results/106950154560381638-senior-data-engineer-merchant-shopping), [Amazon, senior data engineer](https://www.amazon.jobs/en/jobs/10620332/senior-data-engineer-aws-analytics-engineering), [Microsoft, senior software engineer, data platform](https://apply.careers.microsoft.com/careers/job/1970393557075386) (official posts of one company each, 2026-12)
- [UK government, data engineer](https://ddat-capability-framework.service.gov.uk/role/data-engineer/) (level guide, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Software Engineer, Data Engineering) and Microsoft 65 to 66 (Principal Software Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L6 asks for eight years of software and five of data pipelines or warehouses. The person defines the architecture and goals of the data warehouse of Search with data scientists ([Google](https://www.google.com/about/careers/applications/jobs/results/127589984973529798-staff-software-engineer-data-engineering-search)). One Microsoft post with the title Senior Data Engineer, at the higher stage IC5, owns the shared schemas and metric definitions for user experience data across its security products ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557078554)). Both are official posts, 2026-12.

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Software Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L7 leads work on its managed Spark service ([Google](https://www.google.com/about/careers/applications/jobs/results/112887315486909126-senior-staff-software-engineer-managed-spark-agentic-data-cloud), official post, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

