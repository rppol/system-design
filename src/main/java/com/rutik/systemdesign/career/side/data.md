# Data engineer

You bring data from many sources into tables that people trust. Follow the backend track, and replace some of its proofs with these four. We estimate 130 hours.

Parent: `backend`

"Feature owned", "Project led", "Incident owned", and the shared proofs stay. A wrong number in a report counts for "Incident owned". Start at your level: [New graduate](../backend/entry.md), [Mid](../backend/mid.md), or [Senior](../backend/senior.md).

First jobs are rare. In US posts of spring 2026, 21.8% of the data analyst posts were for entry level, 14.3% for software engineers, and much less for data engineers. Apply for all three.

## Data rounds

- Amazon, new graduate: one interview, then three or four more, on SQL, data models, moving data, one programming language, and the Leadership Principles.
- Meta: a screen with 25 minutes of SQL and 25 of Python. Then three interviews of one hour, each with product questions, a data model, SQL, and Python. Two guides agree.
- Google: one or two screens with SQL and code, then four or five interviews, in one guide. You often cannot run the code.

## Pipeline that runs every day

`data-pipeline` build, AI on, needs a network, replaces `be-service`

Pass when all four are true:

- It ran for 30 days, and two other people used its answer.
- You loaded one day twice, and built all tables again from the raw files. No count changed.
- A check stopped a bad file before users saw it.
- An engineer asked about it for 20 minutes. You explained each step without AI.

Tasks:

1. **Choose it** (3 hours): one page with two users, a question from each, and a free source that changes daily. [Earthquakes](https://earthquake.usgs.gov/fdsnws/event/1/) need no key, and old records get corrections. Ask an engineer now for the talk.
2. **Load one day** (10 hours): the raw file as it came, one table, and a test that counts the rows. Use DuckDB or PostgreSQL on your computer.
3. **Model it** (12 hours): one event table, two tables that describe it, and a sentence that says what one row is. Read [Warehouse: The four-step dimensional design process](../../database/data_warehouse_modeling/data_warehouse_modeling.md).
4. **Make it safe to repeat** (12 hours): a test that loads one day twice, and a command that reloads 30 days. Read [Batch Jobs: Late data and Backfills](../../backend/batch_processing_and_scheduling/batch_processing_and_scheduling.md).
5. **Check the data** (8 hours): four checks that stop the load: a missing key, a double row, an old file, and a strange number of rows. Read [Warehouse: Data quality](../../database/data_warehouse_modeling/data_warehouse_modeling.md).
6. **Run it every day** (8 hours): a schedule, an alert when it fails, and a page with the answer. GitHub Actions is [free for public repositories](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Read [Batch Jobs: Make silence loud](../../backend/batch_processing_and_scheduling/batch_processing_and_scheduling.md).
7. **Watch it for 30 days** (8 hours): half a page about one failure.

If your target posts name [Airflow](../../technologies/apache_airflow/apache_airflow.md) or [Spark](../../technologies/apache_spark/apache_spark.md), move the pipeline to it.

## SQL and Python screen

`data-screen` timed, 50 minutes, AI off, replaces `be-bug`

Pass when both are true on three days:

- In 25 minutes, three of five new SQL questions gave the right rows.
- In 25 minutes, three of five new Python questions passed their tests.

One guide gives these numbers for Meta.

Tasks:

1. **Learn the parts** (12 hours): joins and aggregates in [PostgreSQL Exercises](https://pgexercises.com/), solved in the browser. Read [SQL: Window Functions](../../database/sql_query_optimization/sql_query_optimization.md).
2. **Do ten rounds** (10 hours): ten results, with questions that a friend picks. For Google, write all answers before you run one.

## Data model for one product

`data-model` timed, 60 minutes, AI off, replaces `be-class`

Pass when all four are true on two days:

- In ten minutes, you named two numbers that the product needs, and why.
- Each table has a sentence that says what one row is.
- Your SQL and your Python give the right answer on ten rows that you typed.
- A friend then moved one customer to another city. Old orders kept the old city.

Tasks:

1. **Keep the history** (8 hours): a customer table with the old and the new city, where a second load adds no row. Read [Warehouse: SCD type 2 load](../../database/data_warehouse_modeling/data_warehouse_modeling.md).
2. **Do one without a clock** (4 hours): a taxi app, from the two numbers to the SQL.
3. **Do six with the clock** (9 hours): six recordings, each with another app from your phone.

## Pipeline design in 45 minutes

`data-design` timed, 45 minutes, AI off, scored by another person, replaces `be-design-mid`, replaces `be-design`

Pass when an engineer confirms all four:

- You asked who reads the data, how old it can be, and how much comes in a day.
- Each step from the source to the report has a store and a reason.
- You said what happens with a late row, a double row, and a step that stops halfway.
- You said how to repair last month after a bug.

For senior, compare the cost of two designs.

Tasks:

1. **Study one design** (5 hours): one page in your words. Read [Data Warehouse: sections 1 to 4](../../database/case_studies/design_data_warehouse_and_semantic_layer/design_data_warehouse_and_semantic_layer.md).
2. **Do six designs aloud** (16 hours): six recordings. Read the page after the clock stops. Start with a [live dashboard](../../database/case_studies/design_realtime_analytics_platform/design_realtime_analytics_platform.md) and a [metrics platform](../../database/case_studies/design_metrics_platform/design_metrics_platform.md).
3. **Get a score** (3 hours): a yes or a no for each line.

## Why people stop here

- They code before they ask a question, in one guide about Meta.
- They name tools, but not what one row is.

## Sources

- [Amazon, data roles for students](https://amazon.jobs/content/en/how-we-hire/university/data) (official, 2026-12)
- Meta: [Prepfully](https://prepfully.com/interview-guides/facebook-data-engineer.md) and [Aced](https://www.aced.io/guides/meta-data-engineer-interview) (guide, 2026-12)
- [Google, Aced](https://www.aced.io/guides/google-data-engineer-interview) (guide, 2026-12)
- [Entry posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)
