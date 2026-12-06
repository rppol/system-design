# Data platforms & analytics - technology bank

<!-- tech-bank tier: data-platform -->

The 8 tools whose PRIMARY role, the first and best-weighted one, sits in
the **Data platforms & analytics** tier. A tool appears in exactly one shard and carries all
of its roles here, so Redis is filed under Caching and still declares its
key-value, rate-limiting, broker and semantic-cache roles.

Record format and the full rules: [tech_bank.md](tech_bank.md).

### Airbyte
**Short:** Open-source ELT platform with hundreds of connectors syncing SaaS and database sources into a warehouse or lake.
**Kind:** tech
**Lang:** *
**Roles:** data-platform/elt-and-integration @1, data-movement/event-streaming-and-processing @2, data-stores/warehouse-and-olap @3, data-movement/data-quality-and-lineage @3

Each connector is a container speaking the Airbyte protocol over stdout -- `spec`, `check`, `discover`, `read` -- so a source emits records and state messages and a destination consumes them. That contract is why connectors can be written in any language and why building a custom one is routine rather than exotic. Syncs run full-refresh or incremental, with the cursor column or CDC log position carried in the state blob the platform persists between runs, and destinations land raw data that a typing-and-deduplication step or dbt turns into modelled tables.

Reach for it when the problem is breadth -- many low-volume SaaS and database sources whose connectors nobody wants to write and maintain -- and self-hosting is acceptable. The costs are uneven quality across the long tail of community connectors and a deployment that is heavier than the volume it moves. Fivetran is the managed alternative when reliability outweighs cost, and a dedicated Debezium pipeline beats it for high-volume database replication.

### Apache Polaris
**Short:** Apache top-level Iceberg REST catalog with storage credential vending and role-based access control over tables.
**Kind:** tech
**Lang:** *
**Roles:** data-platform/catalog-and-governance @1, data-stores/warehouse-and-olap @2, security/authorization-and-policy @3

### Databricks
**Short:** Managed Spark and lakehouse platform unifying batch/streaming ETL, SQL analytics and the ML lifecycle.
**Kind:** tech
**Lang:** *
**Roles:** data-platform/lakehouse-and-data-platform @1, data-movement/batch-and-distributed-compute @2, ml-lifecycle/ml-platform-and-pipelines @2, data-stores/warehouse-and-olap @2

It is Spark plus a managed control plane: clusters and SQL warehouses run in your cloud account, notebooks and jobs are the interface, and Delta Lake -- Parquet files plus a transaction log -- supplies ACID commits, time travel and schema enforcement over object storage. Unity Catalog centralizes table, volume and model governance with lineage, Photon is a vectorized native engine under SQL and DataFrame queries, and MLflow, declarative pipelines and model serving cover the ML lifecycle in the same workspace.

Reach for it when a team wants batch, streaming, SQL analytics and machine learning over one governed set of tables rather than three separate stacks with three copies of the data. The costs are compute spend that grows quietly, platform units billed on top of cloud instance cost, and enough platform-specific surface that leaving is a project. EMR or self-managed Spark on Kubernetes is cheaper when you have the operations capacity to run it.

### dbt
**Short:** Templated-SQL transformation tool that builds versioned warehouse models with tests, docs and lineage.
**Kind:** tech
**Lang:** *
**Roles:** data-platform/elt-and-integration @1, data-stores/warehouse-and-olap @2, data-movement/data-quality-and-lineage @2, ml-lifecycle/ml-platform-and-pipelines @3

A model is a `SELECT` statement in a file; dbt compiles the Jinja templating and `ref()` calls into real table names, derives the dependency graph from those references, and executes the models in order as create-table-as or create-view statements, or incrementally with a merge predicate. Because the graph comes from the code itself, lineage, documentation and a per-model test suite — uniqueness, not-null, accepted values, referential checks — all fall out of the same source.

It transforms inside the warehouse and does nothing else: extraction and loading are someone else's job and all compute belongs to the engine underneath. Reach for it to give analytics code what application code has had for years — version control, environments, tests, CI. The recurring failure is sprawl: hundreds of thin models nobody can prune.

### Fivetran
**Short:** Managed ELT service with prebuilt connectors that land SaaS and database sources into a warehouse on a schedule.
**Kind:** tech
**Lang:** *
**Roles:** data-platform/elt-and-integration @1, data-movement/event-streaming-and-processing @2, data-movement/data-quality-and-lineage @3

Connectors are fully managed: schema detection, incremental syncs, log-based change capture for the database sources, automatic handling of upstream schema changes, and dbt transformation runs on the loaded tables. The appeal is that nobody on your team maintains a connector, a replication slot or an offset store, which is most of the operational surface of a self-hosted capture pipeline.

The cost model is the thing to check before adopting it: pricing is per monthly active row, so a nightly batch that rewrites fifty million rows costs the same whether or not any value changed. Reach for it when the destination is one warehouse and the sources are long-tail SaaS APIs; a self-hosted Debezium pipeline stays cheaper and far more controllable for high-volume database replication with several consumers.

### plotly
**Short:** Interactive charting library for notebooks and Dash dashboards; common for 2-D/3-D cluster and result visualization.
**Kind:** tech
**Lang:** python
**Roles:** data-platform/bi-and-dashboards @1, observability/alerting-and-incident-response @3

A figure is a JSON specification rendered by plotly.js, so charts are interactive by default -- hover values, zoom, toggling series from the legend, rotating a 3-D scatter -- inside a notebook or exported as a self-contained HTML file. `plotly.express` produces a chart from a dataframe in one line, and Dash turns the same figures into a full web dashboard.

Reach for it when interaction is what makes the plot useful, which is exactly the case for exploring clusters or projected embeddings where a static image hides the structure. For figures destined for a paper, a PDF or a README, matplotlib is lighter and prints better.

### Starburst
**Short:** Commercial Trino vendor, selling the self-managed Starburst Enterprise and the Starburst Galaxy SaaS.
**Kind:** tech
**Lang:** *
**Roles:** data-platform/lakehouse-and-data-platform @1, data-stores/warehouse-and-olap @2

### Unity Catalog
**Short:** Databricks' governance layer for data and models; a model is a three-level catalog.schema.name entity with grants and lineage.
**Kind:** tech
**Lang:** *
**Roles:** data-platform/catalog-and-governance @1, ml-lifecycle/ml-platform-and-pipelines @2, ml-lifecycle/experiment-tracking-and-tuning @2

What it changes for models is the identity. A registered model is not a flat name in a
per-workspace registry but a three-level `catalog.schema.model` object governed by the same
grants, audit log and lineage graph as the tables that trained it, so "who may promote this"
and "which table produced this" are answered by one system rather than three.

That also explains a discontinuity worth knowing: Unity Catalog-backed registries never
supported the older stage field, only aliases and version tags, so migration guidance that
still mentions stages does not apply. Reach for it when governance is a requirement rather than
a preference. The obvious limit is that it is Databricks-only, so a portability-first
architecture keeps the artifact format open and treats the catalog as one deployment target.
