# Data engineering

A data engineer brings data from many sources into tables that people trust. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [Backend](../backend/backend.md).

- The expectations come from two published level guides: the data engineer guide of Dropbox (IC1, IC2, IC3, IC4, IC5), and the data engineer guide of the UK government. The match with the level names here is the author's. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps the names of other companies.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Defined tasks with guidance, in tested code and data models | A pipeline that ran for 30 days, and that two people used |
| Mid | Data projects from design to rollout, and data models for simple problems | One data product launched, with users and a number from before and after |
| Senior | Solutions for open data problems, and pipelines that others build | A project that two or more engineers built, and a wrong number traced and repaired |
| Staff | The data strategy of several teams | Two other teams that changed their work because of a written direction |
| Principal | Goals of a whole organization | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished with guidance. Code and data models are clear and tested, and the person can read pipelines and models that others wrote ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_data_engineer.html)).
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

- [Dropbox IC1 data engineer](https://dropbox.github.io/dbx-career-framework/ic1_data_engineer.html) (level guide, 2026-12)
- [Amazon, data roles for students](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/university/data) (official, 2026-12)
- [Google data engineer](https://www.aced.io/guides/google-data-engineer-interview) and [Meta data engineer](https://www.aced.io/guides/meta-data-engineer-interview), Aced, and [Meta, Prepfully](https://prepfully.com/interview-guides/facebook-data-engineer.md) (guide, 2026-12)
- [Entry level posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- Data projects go from design to rollout with high-level guidance. The person splits a simple business problem into parts of a data model, and takes the limits of the platform and the shape of the data into account ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_data_engineer.html)).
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

- [Dropbox IC2 data engineer](https://dropbox.github.io/dbx-career-framework/ic2_data_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [UK government, data engineer](https://ddat-capability-framework.service.gov.uk/role/data-engineer/) (level guide, page of May 2026, 2026-12)
- [Meta data engineer, Prepfully](https://prepfully.com/interview-guides/facebook-data-engineer.md) (guide, 2026-12)

## Mid to senior

### Expected of a senior engineer

- Open problems get a data solution, delivered in milestones. The parts are testable, and problems with data of other teams are raised early ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_data_engineer.html)).
- At the upper end, complex pipelines go live and old ones end safely, with monitoring and known failure areas, and other teams adopt the data models ([Dropbox IC4](https://dropbox.github.io/dbx-career-framework/ic4_data_engineer.html)).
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

- Dropbox [IC3](https://dropbox.github.io/dbx-career-framework/ic3_data_engineer.html) and [IC4](https://dropbox.github.io/dbx-career-framework/ic4_data_engineer.html) data engineer, and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [UK government, data engineer](https://ddat-capability-framework.service.gov.uk/role/data-engineer/) (level guide, 2026-12)

## Senior to staff

A staff data engineer sets the technical and data strategy of several teams for years, and designs data models that are hard to misuse and that many systems depend on ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_data_engineer.html), level guide, 2026-12). In the UK government guide, a lead shares data flows between teams and sets standards ([UK government](https://ddat-capability-framework.service.gov.uk/role/data-engineer/), level guide, 2026-12).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company, and makes technical choices that have no single right answer and affect many teams ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_software_engineer.html), level guide for software engineers, 2026-12). The Dropbox guide for data engineers ends at staff.

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
