# Apache Spark

> **Version anchor (2026-12-06).** **Apache Spark 4.3.0** (released **2026-10-30**) is the
> newest feature release and the first on the quarterly feature-release cadence the project
> announced with it. Maintenance releases **4.2.1**, **4.1.4** and **4.0.5** shipped on
> **2026-10-27**, and **3.5.10** (**2026-11-22**) is the latest on the 3.5 line. **Spark 4.0.0**
> (**2025-05-23**) is the boundary this page keeps returning to: ANSI SQL mode on by default,
> JDK 17 as the default with JDK 8 and 11 dropped, Scala 2.13 with Scala 2.12 dropped, Mesos
> support removed, a 1.5 MB `pyspark-client` for Spark Connect, and full Connect API compatibility
> for the Java client. **4.1.0**
> (**2025-12-16**) added Spark Declarative Pipelines and Real-Time Mode for stateless Scala
> streaming queries. **4.2.0** (**2026-07-14**) added geospatial types, the SQL `CHANGES`
> clause, `QUALIFY` and Java 25 support. **4.3.0** made Real-Time Mode stateful and added SCD
> Type 2 to Auto CDC in Declarative Pipelines. Version-gated behavior is tagged inline as
> `[4.0]`, `[4.3]` and so on. Anything untagged holds across the 4.x line.

Apache Spark is a distributed engine for batch and streaming data processing: a driver plans
a job, cuts it into stages at every shuffle, and runs the stages as tasks on executors spread
over a cluster. This page does not restate the data-pipeline pattern, which belongs to
[data pipelines and processing](../../ml/data_pipelines_and_processing/data_pipelines_and_processing.md),
or streaming theory (event time, delivery guarantees, windowing), which belongs to
[stream processing](../../hld/stream_processing/stream_processing.md). It does not restate
table-format internals, which belong to [Apache Iceberg](../apache_iceberg/apache_iceberg.md)
and [lakehouse and table formats](../../database/lakehouse_and_table_formats/lakehouse_and_table_formats.md).
It goes deep on what only Spark owns: the driver and executor runtime, the Catalyst optimizer
and Adaptive Query Execution, the shuffle, the memory model, Spark Connect, and the 4.x
changes that break code written for 3.x.

---

## 1. Concept Overview

### What Spark is, in one paragraph

You write a program against DataFrames, SQL or (rarely now) RDDs. Nothing runs until an
**action** (`count`, `write`, `collect`) asks for a result. At that point the driver turns the
program into a logical plan, optimizes it with **Catalyst**, picks a physical plan, and splits
it into **stages** wherever data must move between machines (a **shuffle**). Each stage runs
as one **task** per data partition on **executors**, which are JVM processes on worker nodes.
If an executor dies, Spark recomputes the lost partitions from the plan's lineage. That is
the whole fault-tolerance model for batch work: no replication of intermediate data, only the
recipe to rebuild it.

### Where it came from

Spark started at UC Berkeley's AMPLab in 2009, was described in the Resilient Distributed
Datasets paper at NSDI 2012, and became a top-level Apache project in February 2014. Its
first argument against Hadoop MapReduce was that an iterative job should keep data in memory
between steps instead of writing it to HDFS after every one. In 2014 Databricks used Spark to
sort 100 TB in 23 minutes on 206 machines for the Daytona GraySort benchmark, against the
previous Hadoop MapReduce record of 72 minutes on 2,100 machines. The RDD is still the
execution substrate, but since Spark 2.0 the DataFrame and SQL APIs are the interface, because
they give the optimizer a plan it can read.

### Where it sits next to its neighbours

| System | What it is | Execution model | Where state and data live |
|---|---|---|---|
| **Apache Spark** | General batch and streaming engine with SQL, Python and Scala APIs | Staged: tasks per partition, shuffles between stages, micro-batch or Real-Time Mode for streams | Data in object storage or HDFS. Shuffle files on executor disks. Streaming state in a RocksDB state store |
| **Apache Flink** | Stateful stream processor that also runs batch | Pipelined, record at a time | Keyed state colocated with operators, checkpointed |
| **Trino** | Distributed SQL query engine | Pipelined in memory, retries the whole query unless fault-tolerant execution is on | Data stays in the source systems |
| **Ray** | Distributed Python runtime for tasks and actors | Task graph with an object store | Objects in shared memory per node |
| **DuckDB, Polars** | Single-node vectorized engines | One process, all cores | Local files or memory |
| **Snowflake, BigQuery** | Managed warehouses | Vendor engine | Vendor storage |

Spark wins when the data is too big for one machine, the job mixes SQL with Python or Scala
logic, and the run takes minutes to hours. [Trino](../trino/trino.md) wins for interactive SQL
over data that stays in place. [Apache Flink](../apache_flink/apache_flink.md) wins for
low-latency stateful streams. A single-node engine wins far more often than teams expect:
DuckDB on one large instance handles hundreds of gigabytes with no cluster at all.

### The 4.0 boundary

| Change in 4.0 | What breaks |
|---|---|
| ANSI SQL mode on by default (`spark.sql.ansi.enabled=true`) | Invalid casts and division by zero now raise errors instead of returning `NULL`, and integer overflow raises an error instead of wrapping around |
| JDK 17 default, JDK 8 and 11 dropped | Images and clusters on Java 11 cannot run 4.x |
| Scala 2.13 only, 2.12 dropped | Every Scala JAR must be rebuilt for 2.13 |
| Mesos removed | Standalone, YARN and Kubernetes remain |
| Spark Connect at parity, `spark.api.mode` added | Code that touches `SparkContext` or RDDs does not run in Connect mode |
| Python 3.8 dropped (3.10 dropped later in `[4.3]`) | Old notebook images fail at import |
| VARIANT type, SQL UDFs, session variables, pipe syntax, collations, built-in XML source | New capabilities, nothing removed |

---

## 2. Intuition

**One-line analogy.** Spark is a kitchen with one head chef (the driver) and many cooks
(executors). The chef reads the whole order, rewrites it into the fewest steps, and hands each
cook a tray of ingredients (a partition). Every time ingredients must be regrouped across
stations (a shuffle), all cooks stop, swap trays and start the next step.

**Mental model.** Three numbers describe almost any Spark job: how many partitions each stage
has, how many bytes cross each shuffle, and how much memory each task gets. Slow jobs, failed
jobs and expensive jobs nearly always trace back to one of the three being wrong for the data.

**Why it matters.** The API looks like pandas or SQL, so it is easy to write a job that is
correct and 50x more expensive than it needs to be. The cost lives in plan shape (did the
filter get pushed into the Parquet scan, did the join broadcast or shuffle), not in the
lines of code.

**Key insight.** Spark is fast when it can see your intent. A filter on a DataFrame column
goes into the scan. The same filter inside a Python UDF is opaque, so Spark reads every row,
ships it to a Python worker and back, and cannot reorder anything around it.

---

## 3. Core Principles

1. **Lazy evaluation builds a plan, not a result.** Transformations append to a plan.
   Actions run it. This lets Catalyst reorder and prune the whole pipeline before any data
   moves.
2. **A partition is the unit of parallelism.** One task processes one partition on one core.
   Too few partitions leave cores idle. Too many add per-task overhead and tiny files.
3. **A shuffle is the expensive boundary.** Wide operations (`groupBy`, `join` without a
   broadcast, `repartition`, `distinct`) write map output to local disk and fetch it across
   the network. Stages end at shuffles.
4. **Lineage replaces replication.** A lost partition is recomputed from its parents. Shuffle
   files short-circuit that recompute, which is why losing them (an executor removed
   without a shuffle service) is expensive.
5. **Memory is unified, with a reserve.** Execution (joins, sorts, aggregations) and storage
   (cached data) share one region and borrow from each other. Overhead memory outside the
   heap holds Python workers, native libraries and network buffers, and it is the one that
   gets containers killed.
6. **The optimizer works on declared intent.** DataFrame and SQL operations are visible to
   Catalyst. UDFs and RDD lambdas are black boxes.
7. **Adaptive Query Execution re-plans at runtime.** At each shuffle boundary Spark knows the
   real sizes and can merge small partitions, split skewed ones and switch join strategies.

---

## 4. Types / Architectures / Strategies

### 4.1 The runtime

| Component | Where | Job |
|---|---|---|
| Driver | One JVM (client machine or cluster pod) | Holds the `SparkSession`, plans queries, runs the DAGScheduler and TaskScheduler, tracks block locations |
| DAGScheduler | Driver | Cuts the job into stages at shuffle boundaries, resubmits stages when shuffle output is lost |
| TaskScheduler | Driver | Assigns tasks to executor cores with locality preference, retries failed tasks (up to `spark.task.maxFailures` = 4) |
| Executor | JVM per worker container | Runs tasks in its cores, stores cached blocks and shuffle files through its BlockManager |
| Cluster manager | External | Allocates executor containers: Spark standalone, YARN or Kubernetes |
| External shuffle service | Per node (YARN, standalone) | Serves shuffle files after an executor exits, so dynamic allocation can remove executors safely |

### 4.2 Deploy modes and cluster managers

`--deploy-mode client` runs the driver where you submit (a notebook, an Airflow worker). The
driver must stay reachable from every executor for the whole job. `--deploy-mode cluster`
runs the driver inside the cluster, which is the production default for scheduled jobs. On
**Kubernetes**, `spark-submit --master k8s://...` creates a driver pod that creates executor
pods. Teams who want a declarative resource use an operator: the Apache Spark Kubernetes
Operator (`SparkApplication` and `SparkCluster` resources) or the Kubeflow Spark Operator.
**YARN** remains common on Hadoop-era clusters and managed services such as AWS EMR.

### 4.3 The API layers

| Layer | Use it for | Optimizer sees it? |
|---|---|---|
| Spark SQL | Declarative transforms, the default for most pipelines | Yes |
| DataFrame / Dataset | The same plans from Python, Scala or Java code | Yes, except UDFs |
| pandas API on Spark | Porting pandas code with minimal changes | Mostly, with caveats on ordering |
| Structured Streaming | Incremental processing over unbounded sources | Yes, per batch |
| Declarative Pipelines `[4.1]` | Defining datasets and their dependencies, letting Spark order and run them | Yes |
| MLlib | Distributed classic ML (feature transforms, trees, ALS) | Partly |
| RDD | Low-level control, custom partitioners, legacy code | No |

### 4.4 Spark Classic and Spark Connect

**Spark Classic** runs your code in the same JVM (or a Python process bound to it) as the
driver. **Spark Connect** splits them: a thin client builds unresolved logical plans,
sends them as protobuf over gRPC (default port 15002) to a server inside the driver, and
receives results as Arrow batches. The `pyspark-client` package is about 1.5 MB, with no JVM
on the client. `spark.api.mode` (default `classic`) selects the mode per application `[4.0]`.
Connect isolates client crashes and version upgrades from the cluster, and it lets Go, Rust and
Swift clients talk to Spark. It does not expose `SparkContext` or the RDD API.

### 4.5 Managed and accelerated variants

| Variant | What it is |
|---|---|
| Databricks Runtime | Spark plus Photon, a proprietary C++ vectorized engine described at SIGMOD 2022 |
| AWS EMR, Google Cloud Dataproc, AWS Glue | Managed Spark clusters or serverless jobs on each cloud |
| Apache Gluten | Offloads Spark SQL operators to native engines (Velox or ClickHouse backends). Top-level Apache project since 2026-03-05 |
| Apache DataFusion Comet | Native Rust accelerator for Spark built on DataFusion, donated to the ASF by Apple |

---

## 5. Architecture Diagrams

```mermaid
flowchart LR
    classDef ctrl fill:#3d4451,stroke:#c678dd,color:#e6e6e6
    classDef proc fill:#3d4451,stroke:#98c379,color:#e6e6e6
    classDef store fill:#3d4451,stroke:#e5c07b,color:#e6e6e6
    classDef client fill:#3d4451,stroke:#61afef,color:#e6e6e6

    APP(["Client<br/>spark-submit,<br/>Connect"]):::client --> DRV
    subgraph D["Driver"]
        DRV(["SparkSession<br/>Catalyst planner"]):::ctrl
        DAG(["DAGScheduler"]):::ctrl
        TS(["TaskScheduler"]):::ctrl
    end
    DRV --> DAG --> TS
    CM(["Cluster manager<br/>K8s, YARN"]):::ctrl
    DRV -->|"request<br/>executors"| CM
    subgraph EX["Executors"]
        E1(["Executor 1<br/>4 cores<br/>BlockManager"]):::proc
        E2(["Executor 2<br/>4 cores<br/>BlockManager"]):::proc
        E1 <-->|"shuffle<br/>fetch"| E2
    end
    TS -->|"tasks"| EX
    EX --> OBJ[("Object storage<br/>Parquet,<br/>Iceberg")]:::store
```

*The driver plans and schedules. Executors read input splits from storage, write shuffle files
to local disk, and fetch each other's shuffle output. The driver never touches row data unless
you call `collect` or broadcast a table.*

```mermaid
flowchart LR
    classDef proc fill:#3d4451,stroke:#98c379,color:#e6e6e6

    SQL(["SQL or<br/>DataFrame"]):::proc --> UL(["Unresolved<br/>logical plan"]):::proc
    UL -->|"analyzer<br/>+ catalog"| AL(["Analyzed<br/>logical plan"]):::proc
    AL -->|"rule<br/>batches"| OL(["Optimized<br/>logical plan"]):::proc
    OL -->|"strategies"| PP(["Physical<br/>plan"]):::proc
    PP -->|"whole-stage<br/>codegen"| RUN(["Query<br/>stages run"]):::proc
    RUN -->|"AQE re-plan with<br/>real shuffle sizes"| PP
```

*Catalyst runs once before execution. AQE loops back after each query stage finishes, using
measured sizes to coalesce partitions, split skew and change join strategy for the stages that
have not run yet.*

```mermaid
flowchart LR
    classDef proc fill:#3d4451,stroke:#98c379,color:#e6e6e6
    classDef store fill:#3d4451,stroke:#e5c07b,color:#e6e6e6

    subgraph S1["Stage 1: map side"]
        M1(["Task 1"]):::proc
        M2(["Task 2"]):::proc
    end
    M1 --> F1[("data + index<br/>file on disk")]:::store
    M2 --> F2[("data + index<br/>file on disk")]:::store
    subgraph S2["Stage 2: reduce side"]
        R1(["Reducer 1"]):::proc
        R2(["Reducer 2"]):::proc
    end
    F1 -->|"block 1"| R1
    F1 -->|"block 2"| R2
    F2 -->|"block 1"| R1
    F2 -->|"block 2"| R2
```

*Sort-based shuffle: each map task writes one data file sorted by target partition plus an
index file. Every reducer fetches its slice from every map output, so M map tasks and R
reducers make M x R fetches.*

```mermaid
sequenceDiagram
    participant C as Python client
    participant S as Connect server in driver
    participant E as Executors
    C->>S: ExecutePlan, unresolved plan as protobuf over gRPC
    S->>S: analyze, optimize, plan
    S->>E: schedule stages and tasks
    E->>S: task results
    S->>C: stream Arrow record batches
```

*Spark Connect: the client never runs a JVM. A client crash or a client library upgrade does
not touch the driver, and one Connect server can serve many client sessions.*

---

## 6. How It Works - Detailed Mechanics

### 6.1 Catalyst: from query to code

Catalyst works in four phases:

1. **Analysis** resolves table and column names against the catalog and checks types.
2. **Logical optimization** applies rule batches until the plan stops changing: predicate
   pushdown, column pruning, constant folding, filter and projection collapsing, join
   reordering when statistics exist.
3. **Physical planning** picks operators, most importantly the join strategy (§6.3).
4. **Code generation** fuses chains of operators into one Java function per stage
   (whole-stage codegen), so rows flow through tight loops instead of virtual calls per
   operator.

Read the plan before tuning anything:

```python
orders = spark.read.parquet("s3://lake/orders/")
users = spark.read.parquet("s3://lake/users/")

q = (orders.filter("order_date >= '2026-11-01'")
           .join(users, "user_id")
           .groupBy("country").agg({"amount": "sum"}))

q.explain("formatted")
# Look for:
#   PushedFilters: [IsNotNull(order_date), GreaterThanOrEqual(order_date,2026-11-01)]
#   ReadSchema: only the columns used (column pruning reached the scan)
#   BroadcastHashJoin vs SortMergeJoin, and Exchange nodes (each is a shuffle)
#   AdaptiveSparkPlan isFinalPlan=false before the run, true in the UI after
```

The cost-based optimizer (`spark.sql.cbo.enabled`, default `false`) uses table and column
statistics from `ANALYZE TABLE ... COMPUTE STATISTICS FOR COLUMNS` to order joins. Most teams
leave it off and let AQE correct plans at runtime with real sizes, which needs no statistics
upkeep.

### 6.2 Adaptive Query Execution

AQE is on by default (since 3.2) and re-plans at every query stage boundary. Defaults from
the Spark 4.3 tuning guide:

| Setting | Default | What it does |
|---|---|---|
| `spark.sql.adaptive.enabled` | `true` | Turns AQE on |
| `spark.sql.adaptive.coalescePartitions.enabled` | `true` | Merges small post-shuffle partitions |
| `spark.sql.adaptive.advisoryPartitionSizeInBytes` | 64 MB | Target size when coalescing and splitting |
| `spark.sql.adaptive.coalescePartitions.minPartitionSize` | 1 MB | Floor for merged partitions |
| `spark.sql.adaptive.coalescePartitions.parallelismFirst` | `true` | Ignores the advisory size to keep parallelism high. Set `false` on busy clusters |
| `spark.sql.adaptive.skewJoin.enabled` | `true` | Splits skewed partitions in sort-merge joins |
| `spark.sql.adaptive.skewJoin.skewedPartitionFactor` | 5.0 | Skewed if larger than 5x the median partition... |
| `spark.sql.adaptive.skewJoin.skewedPartitionThresholdInBytes` | 256 MB | ...and larger than 256 MB |
| `spark.sql.adaptive.autoBroadcastJoinThreshold` | same as `spark.sql.autoBroadcastJoinThreshold` | Runtime broadcast threshold |
| `spark.sql.adaptive.localShuffleReader.enabled` | `true` | After a switch to a broadcast join, a task reads the big side's blocks of one map output, on the executor that holds them where possible |

<!-- clip a-finished-shuffle-changes-the-next-join -->

The `parallelismFirst=true` default is a trap on shared clusters. It tells AQE to keep many
small partitions so the job uses every core. On a cluster where other jobs also want those
cores, it produces thousands of 2 MB tasks. Set it to `false` and AQE targets the 64 MB
advisory size.

### 6.3 Join strategies

| Strategy | When Spark picks it | Cost |
|---|---|---|
| Broadcast hash join | One side is below `spark.sql.autoBroadcastJoinThreshold` (10 MB) | Small side collected to the driver and sent to every executor. No shuffle of the big side |
| Shuffle hash join | Hinted or preferred, one side fits in memory per partition | Both sides shuffled, hash table per partition |
| Sort-merge join | Default for two large sides on equi-join keys | Both sides shuffled and sorted |
| Broadcast nested loop join | Non-equi join with a small side | Quadratic per partition |
| Cartesian product | Non-equi join, both sides large | Usually a bug |

Hints override the choice when the plan cannot see the truth. When both sides carry different
hints, Spark ranks them `BROADCAST` > `MERGE` > `SHUFFLE_HASH` > `SHUFFLE_REPLICATE_NL`:

```sql
SELECT /*+ BROADCAST(c) */ o.*, c.segment
FROM orders o JOIN customers c ON o.customer_id = c.id;
```

A broadcast has two hidden costs. The table is collected through the driver, so a 2 GB
"small" side can kill a driver with a 4 GB heap. And `spark.sql.broadcastTimeout` (300
seconds) fails the query if building and sending the broadcast takes longer. With table
formats that expose partitioning through Data Source V2, **storage-partitioned join**
(`spark.sql.sources.v2.bucketing.enabled`, default `true`) joins two tables bucketed on the
same key with no shuffle at all.

### 6.4 The shuffle

Spark uses sort-based shuffle. Each map task writes one data file, sorted by target
partition, and one index file. A reducer fetches its byte range from every map output, up to
`spark.reducer.maxSizeInFlight` (48 MB) at a time. When the reducer count is at most
`spark.shuffle.sort.bypassMergeThreshold` (200) and no map-side aggregation is needed, Spark
skips the sort and writes per-reducer files that it concatenates.

Shuffle files live on the executor's local disk. Lose the executor and you lose its map
output, and the DAGScheduler re-runs the map stage tasks that produced it. Four mechanisms
protect them:

| Mechanism | How | Where |
|---|---|---|
| External shuffle service | A per-node service (port 7337) serves files after the executor exits | YARN, standalone |
| Shuffle tracking | Dynamic allocation keeps executors that hold live shuffle data (`spark.dynamicAllocation.shuffleTracking.enabled`, default `true`) | Kubernetes and anywhere without a shuffle service |
| Decommissioning | On graceful removal, executors migrate shuffle and cache blocks to peers (`spark.decommission.enabled`, default `false`) | Spot and preemptible nodes |
| Remote shuffle service | Shuffle data goes to a separate cluster (Apache Celeborn, Apache Uniffle) | Large or elastic clusters |

Push-based shuffle (LinkedIn's Magnet design, upstream since 3.2) merges map output into
per-reducer files on the shuffle service to turn many small random reads into few large ones.
It runs only on YARN with the external shuffle service.

### 6.5 The memory model, with arithmetic

For an executor JVM with heap `H`:

| Region | Size | Holds |
|---|---|---|
| Reserved | 300 MB | Spark internals |
| Unified (execution + storage) | `(H - 300 MB) x spark.memory.fraction` (0.6) | Shuffle buffers, sort and hash tables, cached blocks |
| Storage floor inside unified | unified x `spark.memory.storageFraction` (0.5) | Cached data that execution cannot evict |
| User | `(H - 300 MB) x 0.4` | Your objects, UDF state, Spark metadata |
| Overhead (off heap, outside `H`) | `max(384 MB, H x spark.executor.memoryOverheadFactor)` | Thread stacks, NIO buffers, native libraries, Python workers |

`spark.executor.memoryOverheadFactor` is 0.10, and 0.40 for non-JVM jobs (PySpark) on
Kubernetes. Worked example for `spark.executor.memory=8g` and 4 cores:

```text
heap H                       = 8,192 MB
unified = (8,192 - 300) x 0.6 = 4,735 MB   -> about 1,184 MB per concurrent task
storage floor = 4,735 x 0.5   = 2,368 MB
user = (8,192 - 300) x 0.4    = 3,157 MB
overhead, JVM job (0.10)      =   819 MB   -> container about 9.0 GB
overhead, PySpark on K8s (0.40) = 3,277 MB -> pod about 11.2 GB
```

Execution memory per task is roughly unified memory divided by concurrent tasks. A sort or
hash aggregation that needs more spills to disk, which is slow but safe. Overhead memory has no
spill path: a Python worker that grows past it gets the container killed by YARN or
OOMKilled by Kubernetes, and the logs show a lost executor, not a Java `OutOfMemoryError`.

### 6.6 Partition sizing

| Setting | Default | Controls |
|---|---|---|
| `spark.sql.files.maxPartitionBytes` | 128 MB | Bytes per input split when reading files |
| `spark.sql.files.openCostInBytes` | 4 MB | Estimated cost to open a file, used to pack small files into one split |
| `spark.sql.shuffle.partitions` | 200 | Partitions after a shuffle, before AQE coalescing |

The 200 default is wrong for almost every real job: too many for a 2 GB shuffle, far too few
for a 4 TB one (20 GB per task). With AQE, set `spark.sql.shuffle.partitions` high enough for
the largest expected shuffle (shuffle bytes / 128 MB is a reasonable start) and let coalescing
shrink it for small runs. The same number decides output file count on write: 200 partitions
writing into 50 date partitions can produce 10,000 files. Repartition by the table's partition
columns before writing, or let the table format's distribution mode do it.

### 6.7 ANSI mode, the 4.0 behavior change

Since `[4.0]`, `spark.sql.ansi.enabled` defaults to `true`. The same query now behaves
differently:

| Expression | 3.x default (ANSI off) | 4.x default (ANSI on) |
|---|---|---|
| `CAST('abc' AS INT)` | `NULL` | Error `CAST_INVALID_INPUT` |
| `2147483647 + 1` (INT) | Wraps to a negative number | Error `ARITHMETIC_OVERFLOW` |
| `1 / 0` | `NULL` | Error `DIVIDE_BY_ZERO` |
| `element_at(arr, 10)` past the end | `NULL` | Error |

A 3.x pipeline that quietly turned bad rows into `NULL` fails outright on 4.x. That is the
point of ANSI mode: silent wrong answers become loud errors. The fix is to state intent with
`try_cast`, `try_add`, `try_divide` and `try_element_at`, which return `NULL` on bad input,
rather than turning ANSI mode off globally.

### 6.8 Spark Connect

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.remote("sc://spark-connect.data.svc:15002").getOrCreate()
df = spark.read.table("lake.orders").where("amount > 100")
df.groupBy("country").count().show()   # plan sent over gRPC, Arrow batches back
```

Connect changes three things for operators. Client and server versions are decoupled within
compatibility limits, so notebook images upgrade without a cluster restart. A client that
crashes or leaks memory does not take the driver down. And many sessions share one driver,
so driver memory and the number of concurrent sessions become the capacity limits. `[4.3]`
added REST endpoints to list sessions and operations and operation IDs for request
attribution, which is how a platform team finds the session that is pinning the driver.

### 6.9 Structured Streaming and Real-Time Mode

The default **micro-batch** model plans a small batch, runs fresh tasks, commits offsets to
the checkpoint location, and repeats. The per-batch planning and scheduling overhead puts a
floor of roughly 100 ms on end-to-end latency. State for aggregations and joins lives in a
state store (RocksDB-backed in production) checkpointed with each batch. `transformWithState`
`[4.0]` is the current API for arbitrary stateful logic, with timers and TTL, replacing
`mapGroupsWithState`.

**Real-Time Mode** `[4.1 stateless Scala, 4.3 stateful]` launches long-running tasks, one per
input partition, that process records as they arrive for the length of a long batch (5
minutes by default). Records no longer wait for a batch boundary, so latency drops to a few
milliseconds. The batch duration now only decides how often progress is checkpointed.

```python
(spark.readStream.format("kafka")
      .option("kafka.bootstrap.servers", "kafka:9092")
      .option("subscribe", "payments")
      .load()
      .selectExpr("CAST(key AS STRING) k", "CAST(value AS STRING) v")
      .writeStream.format("kafka")
      .option("kafka.bootstrap.servers", "kafka:9092")
      .option("topic", "payments-scored")
      .option("checkpointLocation", "s3://ckpt/payments-rtm/")
      .outputMode("update")                 # Real-Time Mode requires update mode
      .trigger(realTime="5 minutes")        # Python requires the duration string
      .start())
```

The sizing rule is the trap. Real-Time Mode holds one core per task for the whole batch. A
10-partition Kafka source needs at least 10 cores to make progress. A stateful query runs its
source stage and its stateful stage at the same time, so a 10-partition source feeding an
aggregation with 5 shuffle partitions needs at least 15 cores. The docs recommend one
Real-Time query per cluster, AQE does not apply, and sinks may see duplicates after a failure,
so the sink must be idempotent.

### 6.10 Declarative Pipelines

Spark Declarative Pipelines `[4.1]` let you declare datasets and the queries that produce
them. Spark builds the dependency graph and handles ordering, parallelism, checkpoints and
retries:

```python
from pyspark import pipelines as dp
from pyspark.sql import functions as F

@dp.table                                   # streaming table, appends incrementally
def raw_orders():
    return spark.readStream.table("lake.orders_landing")

@dp.materialized_view                       # recomputed or incrementally refreshed
def daily_revenue():
    return (spark.read.table("raw_orders")
                 .groupBy(F.to_date("ts").alias("day"))
                 .agg(F.sum("amount").alias("revenue")))
```

```bash
spark-pipelines init --name revenue
spark-pipelines run                                  # incremental update
spark-pipelines run --full-refresh daily_revenue     # rebuild one dataset
spark-pipelines run --remote sc://my-cluster:15002   # through Spark Connect
```

`[4.2]` added Auto CDC with SCD Type 1 upserts. `[4.3]` added SCD Type 2
(`stored_as_scd_type=2`, `STORED AS SCD TYPE 2` in SQL) for keeping full row history. It needs
a catalog that supports Data Source V2 row-level operations, such as Apache Iceberg.

### 6.11 Python performance

A plain Python UDF serializes each row to a Python worker and back, and Catalyst cannot see
inside it. In order of preference:

1. **Built-in functions** (`pyspark.sql.functions`). They run in the JVM with codegen.
2. **SQL UDFs** `[4.0]`. Defined in SQL, inlined into the plan.
3. **Arrow-backed pandas UDFs** (`@pandas_udf`). Vectorized batches over Arrow. `[4.2]`
   made Arrow-optimized Python UDFs and Arrow-based PySpark IPC the default.
4. **Plain Python UDFs**, last. `[4.3]` adds experimental transpilation of simple Python UDFs
   to Catalyst expressions (`spark.sql.experimental.optimizer.transpilePyUDFs`).

### 6.12 Dynamic allocation on Kubernetes

`spark.dynamicAllocation.enabled` defaults to `false`. When on, Spark requests executors when
tasks queue and releases them after `spark.dynamicAllocation.executorIdleTimeout` (60 s).
Kubernetes has no external shuffle service, so shuffle tracking (default `true`) keeps any
executor that holds shuffle data a later stage needs. With
`spark.dynamicAllocation.shuffleTracking.timeout` at its default of infinity, a long job can
keep idle executors for hours. Set a timeout, or turn on decommissioning so executors migrate
their blocks before they leave.

### 6.13 Native acceleration

Spark's JVM row-at-a-time path, even with codegen, leaves performance on the table for
scan-heavy SQL. Three projects replace operators with native vectorized code while keeping
the Spark API and planner: Databricks **Photon** (proprietary, C++), **Apache Gluten** (offloads
to Velox or ClickHouse, top-level Apache project since 2026-03-05, 1.6.0 on 2026-03-10), and
**Apache DataFusion Comet** (Rust, on Apache DataFusion). Each falls back to the JVM for
operators or expressions it does not support, so the speedup depends on how much of your plan
stays native. Check the plan for fallback nodes before you credit the accelerator.

---

## 7. Real-World Examples

**Databricks.** The company founded by Spark's creators runs Spark as the core of its
platform and built **Photon**, a C++ vectorized engine that replaces Spark's JVM operators for
SQL and DataFrame work while keeping the Spark API. The design was published at SIGMOD 2022.
Photon is proprietary, and its existence is the clearest signal of how much scan-heavy SQL
performance the JVM row path leaves behind (§6.13).

**LinkedIn.** LinkedIn's shuffle fetches at scale were dominated by small random disk reads,
so its engineers designed **Magnet**, push-based shuffle, which merges map output into
per-reducer files on the shuffle service. They published it at VLDB 2020 and contributed it to
Apache Spark, where it shipped in 3.2 for YARN deployments.

**Uber.** Uber built and open-sourced a **Remote Shuffle Service** so that Spark shuffle data
lives on dedicated servers instead of executor disks. The same idea later drove **Apache
Celeborn**, which Alibaba donated to the ASF, and **Apache Uniffle**. All three exist because
local-disk shuffle and elastic, preemptible executors fit badly together.

**Netflix.** Netflix created **Apache Iceberg** to fix the correctness and performance problems
of Hive-style tables under Spark: directory listing, no atomic commits and unsafe schema
changes. Iceberg is now the table format most new Spark lakehouses write, and Spark 4.3's SCD
Type 2 pipelines call out Iceberg as a catalog that supports the required row-level
operations. See [Apache Iceberg](../apache_iceberg/apache_iceberg.md).

**Apple.** Apple built **Comet**, a Rust accelerator that runs Spark SQL operators natively on
Apache DataFusion, and donated it to the ASF, where it lives as Apache DataFusion Comet.

The common shape: each company kept the Spark programming model and replaced one layer
underneath it, the execution engine (Photon, Comet), the shuffle (Magnet, the remote shuffle
services) or the table layer (Iceberg). Spark's durable value is the API and the planner. Its
internals are where large users spend their engineering.

---

## 8. Tradeoffs

| System | Model | Where it wins | Where it costs you |
|---|---|---|---|
| **Apache Spark** | Staged batch, micro-batch or Real-Time streaming, JVM with Python APIs | One engine for SQL, Python and Scala over terabytes to petabytes, large ecosystem, every cloud runs it | JVM tuning, shuffle and skew work, minutes of startup on some platforms, many knobs |
| **Apache Flink** | Pipelined stateful streaming, also batch | Lowest-latency stateful streams, event time and watermarks as first-class concepts | Separate cluster and checkpoint discipline, weaker for ad hoc batch SQL and Python ML pipelines |
| **Trino** | MPP SQL, pipelined in memory | Interactive SQL across many sources with sub-second to minute latency | Not for long ETL with large shuffles unless fault-tolerant execution is on. SQL only |
| **Ray Data** | Python task graph over an object store | GPU-heavy batch inference and ML preprocessing in Python | Less SQL optimization, younger ecosystem for warehouse-style joins |
| **DuckDB / Polars** | Single-node vectorized | No cluster, very fast up to hundreds of GB on one large machine | One machine's memory and disk are the ceiling |
| **Snowflake / BigQuery** | Managed warehouse | No infrastructure, strong SQL, separation of storage and compute | Per-query or per-credit cost, data in vendor storage or managed tables, limited custom code |

Spark's cost is operational and cognitive: the number of knobs (§6) and the plan-reading skill
needed to use them. What it buys is generality. One engine runs the nightly ETL, the feature
pipeline, the streaming ingest and the ad hoc backfill, with SQL and Python mixed in one job.

**Spark is not an orchestrator.** [Apache Airflow](../apache_airflow/apache_airflow.md)
decides when a Spark job runs and what runs after it. Declarative Pipelines `[4.1]` order
datasets *inside* one Spark application. They do not replace a scheduler that coordinates
Spark with non-Spark tasks.

---

## 9. When to Use / When NOT to Use

**Reach for Spark when:**
- Data per job is beyond one machine (roughly a terabyte and up), or joins need a shuffle
  bigger than one machine's disk.
- One pipeline mixes SQL with Python or Scala logic, such as feature engineering, parsing or
  ML preprocessing.
- The team already runs Spark for batch and needs streaming at seconds latency, or
  millisecond latency for stateless and simple stateful work with Real-Time Mode `[4.3]`.
- You write to a lakehouse table format and want the widest engine support for it.

**Do NOT reach for Spark when:**
- The data fits on one large machine. DuckDB or Polars finish before a Spark cluster
  allocates executors, at a fraction of the cost.
- The workload is interactive SQL for analysts over data in place. Trino or a warehouse gives
  lower latency and fewer knobs.
- The stream needs complex event-time stateful logic with tight latency and large state.
  Flink was built for that and its state backends go further.
- The job is mostly GPU inference over images or text in Python. Ray Data schedules GPUs and
  Python actors more directly.
- Nobody will read query plans. Spark rewards plan reading and punishes guesswork with cost.

---

## 10. Common Pitfalls (Production War Stories)

### 10.1 The 4.0 upgrade that turned NULLs into failed jobs

**Symptom.** After moving a nightly pipeline from 3.5 to 4.0, three jobs fail with
`CAST_INVALID_INPUT` and one with `ARITHMETIC_OVERFLOW`. The code did not change.

**Cause.** ANSI mode is on by default in 4.0. The jobs cast free-text vendor fields to `INT`
and summed a counter in an `INT` column. Under 3.x, bad casts silently became `NULL` and the
overflow wrapped to a negative number, which had been corrupting one dashboard for months.

**Fix.** Bad casts became `try_cast`, with a count of rejected rows written to a quality
table. The counter column became `BIGINT`. The team did not set `spark.sql.ansi.enabled=false`
globally, since that would restore the silent wrong answers ANSI mode exposed.

### 10.2 Executors lost with no Java error

**Symptom.** A PySpark job on Kubernetes loses executors in the shuffle stage. Executor logs
end with no exception. Kubernetes events show `OOMKilled`.

**Cause.** A pandas UDF built a large per-group DataFrame in the Python worker. Python memory
counts against overhead, not the JVM heap. The team had overridden `memoryOverhead` to 1 GB,
far below the 0.40 factor Spark uses for non-JVM jobs on Kubernetes, so the pod hit its
limit while the heap was half empty.

**Fix.** Removed the override so overhead returned to 0.40 of the heap, reduced the group
size by adding a second grouping key, and added a dashboard of container memory against the
pod limit. Lost executors with no stack trace now mean "check overhead" in the runbook.

### 10.3 One user ID that ran for four hours

**Symptom.** A `groupBy("user_id")` stage finishes 11,999 of 12,000 tasks in 6 minutes. The
last task runs for 4 hours and spills 600 GB.

**Cause.** A load-testing bot used one user ID for 2 billion events. AQE skew handling splits
skewed partitions in sort-merge joins only. It does nothing for an aggregation or a window
function keyed on one hot value.

**Fix.** Bot traffic is filtered before the aggregation using a known-bot list. For keys that
are hot by nature, the job aggregates in two steps: by `(user_id, salt)` with a random salt of
0 to 31, then by `user_id`. The stage now finishes in 7 minutes.

### 10.4 The "small" broadcast that killed the driver

**Symptom.** A job that ran for a year fails with driver `OutOfMemoryError` during a join.

**Cause.** A developer had raised `spark.sql.autoBroadcastJoinThreshold` to 1 GB to avoid a
shuffle. The dimension table grew from 300 MB to 1.4 GB on disk, and Spark's size estimate
still fell under the threshold after a filter it could not size well. Broadcasting collects
the table through the driver, which had a 4 GB heap.

**Fix.** Threshold back to the 10 MB default. Explicit `BROADCAST` hints only on tables whose
size is checked in the job, and the AQE runtime threshold left to make the decision with real
sizes.

### 10.5 Forty thousand small files a night

**Symptom.** Query latency on a table grows week by week. The table's object storage listing
shows about 40,000 new files a day, most under 2 MB.

**Cause.** The write ran after a shuffle with `spark.sql.shuffle.partitions=200`, writing
into 200 date and region partitions. Each task wrote a file into almost every table partition.

**Fix.** Repartition by the table's partition columns before the write so each table partition
gets few, large files, and schedule compaction on the table format. Daily new files dropped to
about 600, at 200 to 500 MB each.

### 10.6 Real-Time Mode that never made progress

**Symptom.** A Real-Time Mode streaming query starts, shows no output, and its batch never
completes. CPU on the cluster is low.

**Cause.** The source topic has 48 partitions and the query aggregates into 16 shuffle
partitions. Real-Time Mode runs both stages at once and holds every task for the whole batch,
so the query needed 64 cores. The cluster had 40, shared with two micro-batch queries.

**Fix.** The Real-Time query moved to its own cluster with 72 cores (64 plus headroom), and the
other queries moved off, as the Real-Time Mode docs recommend one Real-Time query per cluster.

---

## 11. Technologies & Tools

### 11.1 Engine, APIs & Runtime

| Tool | What it does |
|---|---|
| Apache Spark | The distributed batch and streaming engine this page covers. |
| Spark SQL | The SQL and DataFrame layer planned by Catalyst. |
| Spark Structured Streaming | The incremental streaming API, micro-batch or Real-Time Mode. |
| Spark Connect | Client and server split that sends plans over gRPC and returns Arrow batches. |
| PySpark | The Python API, including pandas UDFs and the pandas API on Spark. |
| Apache Spark MLlib | Distributed feature transforms and classic ML algorithms. |
| Apache Arrow | Columnar format for data exchange between the JVM and Python workers. |
| Kryo | Faster serializer for RDD and shuffle objects than the default Java serializer. |

### 11.2 Cluster Managers & Deployment

| Tool | What it does |
|---|---|
| Kubernetes | Runs driver and executor pods through spark-submit or an operator. |
| Apache Spark Kubernetes Operator | Apache operator with SparkApplication and SparkCluster resources. |
| Kubeflow Spark Operator | Community operator that manages Spark applications as custom resources. |
| Apache YARN | Hadoop resource manager, the home of push-based shuffle. |
| Volcano | Batch scheduler with gang scheduling for Spark pods. |
| Apache YuniKorn | Batch scheduler with queues and gang scheduling for Spark on Kubernetes. |

### 11.3 Managed Platforms

| Tool | What it does |
|---|---|
| Databricks | Managed Spark platform with the Photon engine and Unity Catalog. |
| AWS EMR | Managed Spark on EC2, EKS or serverless on AWS. |
| Google Cloud Dataproc | Managed and serverless Spark on Google Cloud. |
| AWS Glue | Serverless Spark jobs for ETL on AWS. |

### 11.4 Storage & Table Formats

| Tool | What it does |
|---|---|
| Apache Iceberg | Open table format with atomic commits and row-level operations for Spark. |
| Delta Lake | Table format from Databricks with a transaction log on object storage. |
| Parquet | Columnar file format and the default for Spark tables. |
| S3 | The most common object store under Spark lakehouses. |
| Unity Catalog | Catalog and governance layer for tables Spark reads and writes. |
| Apache Polaris | Open REST catalog for Iceberg tables. |

### 11.5 Shuffle & Acceleration

| Tool | What it does |
|---|---|
| Apache Celeborn | Remote shuffle service that moves shuffle data off executor disks. |
| Apache Uniffle | Remote shuffle service for Spark on large or elastic clusters. |
| Apache Gluten | Offloads Spark SQL operators to the Velox or ClickHouse native engines. |
| Velox | Meta's C++ vectorized execution library used as a Gluten backend. |
| Apache DataFusion Comet | Rust accelerator that runs Spark operators natively on DataFusion. |
| Photon | Databricks' proprietary C++ vectorized engine for Spark workloads. |

### 11.6 Orchestration, Quality & Observability

| Tool | What it does |
|---|---|
| Airflow | Schedules Spark jobs and the tasks around them. |
| dbt | SQL transformation framework with a Spark adapter. |
| Great Expectations | Data quality checks on Spark DataFrames. |
| Prometheus | Scrapes driver and executor metrics through the Prometheus sink. |
| Grafana | Dashboards for stage time, spill, shuffle bytes and executor memory. |

### 11.7 Related reading

Related reading: [data pipelines and processing](../../ml/data_pipelines_and_processing/data_pipelines_and_processing.md),
[stream processing](../../hld/stream_processing/stream_processing.md),
[data platform architecture](../../hld/data_platform_architecture/data_platform_architecture.md),
[lakehouse and table formats](../../database/lakehouse_and_table_formats/lakehouse_and_table_formats.md),
[Apache Iceberg](../apache_iceberg/apache_iceberg.md),
[Apache Flink](../apache_flink/apache_flink.md),
[Trino](../trino/trino.md),
[Ray](../ray_distributed_computing/ray_distributed_computing.md).

---

## 12. Interview Questions with Answers

**Q: A groupBy stage finishes all but one task in minutes and the last task runs for hours. AQE skew handling is on. Why does it not help?**
**Short:** AQE splits skewed partitions only for sort-merge joins, not for aggregations or window functions, so a hot key in a groupBy needs filtering or two-step salted aggregation.
AQE's skew optimization detects partitions larger than 5x the median and above 256 MB at a join's shuffle boundary, splits them, and replicates the matching side. A `groupBy` or a window keyed on one hot value has nothing to replicate: every row for that key must meet in one task. Find the key first (the stage's task-level metrics in the Spark UI show the outlier's input size). If it is junk, such as a bot or a `NULL` placeholder, filter it. If it is real, aggregate by `(key, salt)` with a small random salt, then aggregate the partial results by `key`.

**Q: After upgrading to Spark 4.0, jobs that ran for years fail with CAST_INVALID_INPUT and DIVIDE_BY_ZERO. What changed and how do you fix it?**
**Short:** Spark 4.0 turned ANSI SQL mode on by default, so bad casts and 1/0 raise errors, not NULL, and overflow no longer wraps. try_cast and try_divide give NULL where intended.
With `spark.sql.ansi.enabled` defaulting to `true`, `CAST('abc' AS INT)` errors instead of returning `NULL`, integer overflow errors instead of wrapping, and `1/0` errors. Those old results were silent data corruption in many pipelines. Fix each site by stating intent: `try_cast`, `try_add`, `try_divide` and `try_element_at` return `NULL` on bad input, and widen columns that overflow. Turning ANSI off globally restores the old behavior and the old hidden bugs, so keep it only as a short migration bridge.

**Q: Executors on Kubernetes keep dying with OOMKilled, but the Spark UI shows the heap half used. What is going on?**
**Short:** The pod exceeded its memory limit through overhead memory, usually Python workers or native buffers, which live outside the JVM heap and cannot spill.
A container's limit is heap plus overhead. Overhead is `max(384 MB, heap x memoryOverheadFactor)`, with the factor at 0.10 for JVM jobs and 0.40 for non-JVM (PySpark) jobs on Kubernetes. Python UDF workers, Arrow buffers, off-heap allocations and thread stacks all count against it. When they grow, Kubernetes kills the pod and Spark only sees a lost executor, with no `OutOfMemoryError`. Check for a `memoryOverhead` override that set it too low, move work from Python into built-in functions, shrink per-group data in pandas UDFs, and alert on container memory against the pod limit.

**Q: Why is spark.sql.shuffle.partitions set to 200 a problem, and how should you set it?**
**Short:** It is a fixed default unrelated to data size, so set it for the largest expected shuffle and let AQE coalesce small runs downward.
At 200 partitions, a 4 TB shuffle gives each task 20 GB, which spills heavily or fails, while a 2 GB shuffle gives tiny tasks. AQE's coalescing can merge small partitions toward the 64 MB advisory size but cannot split a partition that is too large except for join skew. So size the setting for the biggest shuffle the job sees (shuffle bytes divided by about 128 MB), keep AQE on, and set `coalescePartitions.parallelismFirst=false` on shared clusters so AQE honors the advisory size. The same number also drives output file counts on writes.

**Q: What is the difference between a narrow and a wide transformation, and why does it matter?**
**Short:** A narrow transformation needs only its own input partition, while a wide one needs data from many partitions and forces a shuffle, which ends a stage and costs disk and network.
`filter`, `select`, `map` and `withColumn` are narrow, and Spark fuses chains of them into one task with whole-stage codegen. `groupBy`, a non-broadcast `join`, `distinct`, `repartition` and window functions with `partitionBy` are wide. Each wide operation writes map output to local disk, every reducer fetches from every mapper, and the stage boundary is where the DAGScheduler retries when shuffle output is lost. Count the `Exchange` nodes in `explain()` to count shuffles, and remove the ones the logic does not need.

**Q: How does Spark decide between a broadcast hash join and a sort-merge join?**
**Short:** It broadcasts a side estimated under spark.sql.autoBroadcastJoinThreshold (10 MB by default), otherwise it uses sort-merge for large equi-joins, and AQE can switch at runtime with real sizes.
The planner estimates each side's size from file sizes and statistics. Under the threshold, the small side is collected to the driver and sent to every executor, so the large side never shuffles. Above it, both sides shuffle on the join key and are sorted and merged. AQE re-checks after the shuffle stages finish and converts to broadcast if a side turned out small. Hints override the choice, ranked `BROADCAST`, then `MERGE`, `SHUFFLE_HASH` and `SHUFFLE_REPLICATE_NL`. Raising the threshold globally is risky because a misestimated side can exhaust driver memory.

**Q: Why can a broadcast join crash the driver?**
**Short:** The broadcast side is collected through the driver before it is sent to executors, so a table larger than expected can exceed driver heap, and the build can also hit the 300-second broadcast timeout.
A broadcast hash join builds the small side on the driver and ships it to every executor. If statistics underestimate the table after a filter, or someone raised the threshold to avoid shuffles, a multi-gigabyte table lands in a driver sized for planning only. `spark.sql.broadcastTimeout` (300 s) fails the query if building and sending takes longer. Keep the global threshold small, hint `BROADCAST` only on tables whose size the job checks, and give the driver enough heap for the largest broadcast you allow.

**Q: What does Adaptive Query Execution change at runtime?**
**Short:** At each shuffle boundary AQE uses measured sizes to coalesce small partitions, split skewed join partitions and switch join strategies for the stages that have not run yet.
Before execution, Catalyst plans with estimates. AQE wraps the plan in an `AdaptiveSparkPlan` and runs it as query stages. When a stage's shuffle finishes, Spark knows the real bytes per partition. It then merges partitions smaller than the advisory 64 MB, splits partitions more than 5x the median and above 256 MB in sort-merge joins, converts a sort-merge join to broadcast if a side is now under the threshold, and uses local shuffle reads after that switch. It has been on by default since 3.2. It does not apply to Real-Time Mode streaming queries.

**Q: How is executor memory divided, and what happens when a task needs more execution memory?**
**Short:** After 300 MB reserved, 60% of the heap is a unified execution and storage pool, and a task that needs more evicts cached blocks or spills to disk.
With `spark.memory.fraction` 0.6 and `storageFraction` 0.5, an 8 GB heap gives about 4.7 GB unified, of which about 2.4 GB of cached data is protected from eviction. Execution can borrow free storage memory and evict cached blocks above the protected floor. When a sort, hash aggregation or join still lacks memory, it spills to local disk, which is slow but does not fail the task. Overhead memory outside the heap has no spill path. Watch spill bytes per stage in the UI as the main signal of memory pressure.

**Q: Why should you avoid plain Python UDFs, and what are the alternatives?**
**Short:** A Python UDF ships rows to a Python worker and back and is opaque to Catalyst, so prefer built-in functions, SQL UDFs, or Arrow-backed pandas UDFs.
Each plain Python UDF call serializes rows out of the JVM, runs Python per row, and serializes results back. The optimizer cannot push filters through it, prune its inputs or fuse it with codegen. Built-in functions in `pyspark.sql.functions` run in the JVM. SQL UDFs `[4.0]` are inlined into the plan. Pandas UDFs process Arrow batches with vectorized code, and 4.2 made Arrow-optimized Python UDFs the default. 4.3 adds experimental transpilation of simple Python UDFs into Catalyst expressions, but rewriting with built-ins is still the reliable fix.

**Q: What is Spark Connect and what does it not support?**
**Short:** Spark Connect sends unresolved plans from a thin client over gRPC and returns Arrow results, but it does not expose SparkContext or the RDD API.
The client builds logical plans with the normal DataFrame API, serializes them as protobuf, and sends them to a Connect server in the driver on port 15002 by default. The server plans and runs them and streams Arrow batches back. The Python client package is about 1.5 MB and needs no JVM. Benefits: client crashes do not kill the driver, clients upgrade independently, and non-JVM languages get clients. Code that calls `sparkContext`, uses RDDs or relies on driver-side Python state must be rewritten before `spark.api.mode=connect` works.

**Q: How does Real-Time Mode reach millisecond latency, and what does it cost in cluster sizing?**
**Short:** It runs long-lived tasks, one per input partition, that process records continuously through a long batch, so the cluster needs a core for every source task and stateful task at once.
Micro-batch launches new tasks every batch, and that overhead sets a latency floor near 100 ms. Real-Time Mode keeps tasks alive for the batch duration (5 minutes by default) and lets records flow source to sink without waiting for a boundary. The batch duration only sets how often progress is checkpointed. Because tasks hold cores for the whole batch, a 10-partition Kafka source needs at least 10 cores, and a stateful query with 5 shuffle partitions needs 15. It requires update output mode, does not use AQE, and sinks may see duplicates after a failure. Run one Real-Time query per cluster.

**Q: How do shuffle files survive executor loss, and why does it matter for dynamic allocation?**
**Short:** An external shuffle service serves the files on YARN and standalone, while on Kubernetes shuffle tracking keeps those executors alive or decommissioning migrates their blocks.
Shuffle output lives on the executor's local disk. If the executor disappears and nothing else serves its files, the reducers fail to fetch and the DAGScheduler re-runs the map tasks that produced them, sometimes a whole stage. Dynamic allocation releases idle executors, so it needs a way to keep their shuffle data: the external shuffle service, shuffle tracking (default on), graceful decommissioning with block migration, or a remote shuffle service such as Celeborn. On spot instances, enable decommissioning so the two-minute warning is used to move blocks.

**Q: Why does a Spark write produce thousands of tiny files, and how do you prevent it?**
**Short:** Each task writes a file into every table partition it holds rows for, so repartition by the table's partition columns before writing to keep file counts low.
After a shuffle with 200 partitions, a write into a table partitioned by date and region can produce up to 200 files per table partition. Small files slow listing, planning and every later scan. Call `repartition` on the table's partition columns (or let the table format's write distribution mode do it) so each table partition is written by few tasks, aim for files of a few hundred megabytes, and schedule compaction for tables that receive frequent small appends.

**Q: What is the difference between cache and persist, and when does caching hurt?**
**Short:** cache is persist with the default memory-and-disk level for DataFrames, and it hurts when the data is used once or crowds out execution memory.
`persist` takes a storage level, such as memory only, memory and disk, or serialized forms. Cached blocks live in the storage part of unified memory and spill to disk if the level allows. Caching pays off when a DataFrame is reused by several actions and is expensive to recompute. It hurts when the data is used once, when it is larger than memory and gets evicted and recomputed anyway, or when it takes memory that joins and sorts need, causing more spill. Call `unpersist` when done, and check the Storage tab for the fraction actually cached.

**Q: What does lazy evaluation buy you, and what surprise does it cause?**
**Short:** It lets Catalyst optimize the whole pipeline before any data moves, but a job reruns every upstream step for each action unless an intermediate result is cached or written.
Transformations only add to the plan, so filters move into scans and unused columns are never read. The surprise is that each action is a separate job. Calling `df.count()` for a log line, then `df.write`, runs the full pipeline twice, reading the source twice. Use one action per pipeline where you can, compute counts from the written output, or cache when an intermediate is truly reused.

**Q: What are the four phases of Catalyst, and where do you look to confirm an optimization happened?**
**Short:** Analysis, logical optimization, physical planning and code generation, confirmed in explain formatted by pushed filters, read schema, join operators and Exchange nodes.
Analysis resolves names and types against the catalog. Logical optimization runs rule batches such as predicate pushdown, column pruning and constant folding. Physical planning picks operators, most visibly the join strategy. Code generation fuses operator chains into one function per stage. In `explain("formatted")`, check `PushedFilters` and `ReadSchema` on the scan, the join operator, and the count of `Exchange` nodes. In the SQL tab of the UI, the final AQE plan shows what actually ran.

**Q: How do Declarative Pipelines differ from scheduling Spark jobs with Airflow?**
**Short:** Declarative Pipelines order and refresh datasets inside one Spark application from their declared dependencies, while Airflow schedules whole jobs and non-Spark tasks around them.
In Spark Declarative Pipelines `[4.1]` you decorate functions as tables or materialized views, and Spark builds the dataset graph, runs it in dependency order and parallel where it can, manages checkpoints for streaming tables, and retries failures. `spark-pipelines run` does an incremental update, and `--full-refresh` rebuilds chosen datasets. 4.2 added Auto CDC with SCD Type 1 and 4.3 added SCD Type 2. Airflow still decides when the pipeline runs and coordinates it with exports, notifications and non-Spark systems.

**Q: How do you diagnose a slow stage in the Spark UI?**
**Short:** Compare per-task duration, input size, spill and GC time, where a max far above the median means skew and high spill across tasks means memory pressure.
Open the stage's task summary. If the max duration and input size are many times the median, it is skew: find the key. If spill (memory and disk) is large across all tasks, partitions are too big for execution memory, so add partitions or memory. If GC time is a large share of task time, look at heap size, cached objects or UDF allocations. If shuffle read wait time dominates, look at fetch failures, network or remote shuffle health. Fix the dominant cause before touching any other setting.

**Q: Why does Spark ship with the Java serializer as the default if Kryo is faster?**
**Short:** Java serialization works for any Serializable class without registration, while Kryo is faster but works best with registered classes, and DataFrames mostly avoid both.
`spark.serializer` defaults to `JavaSerializer`. Kryo is much faster and more compact for RDD records, broadcast variables and shuffled custom objects, and it works best when classes are registered. DataFrame and SQL operations serialize rows in Spark's internal binary format with encoders, so the choice mainly matters for RDD-heavy code and custom objects in closures. Switch to Kryo for RDD workloads, and prefer moving such code to DataFrames.

**Q: How do native accelerators like Gluten, Comet and Photon speed up Spark, and what limits the gain?**
**Short:** They replace JVM operators with native vectorized code under the same Spark planner, but any unsupported operator or expression falls back to the JVM, so the gain depends on plan coverage.
Photon (Databricks, C++), Apache Gluten (Velox or ClickHouse backends) and Apache DataFusion Comet (Rust) intercept the physical plan and run supported scans, filters, joins and aggregations in columnar native code. Each boundary between native and JVM operators converts data between columnar and row formats, which costs time. A query that hits an unsupported function in the middle can lose most of the benefit. Benchmark your own top queries, check the plan for fallback nodes, and prefer rewriting the few unsupported expressions over accepting the fallback.

**Q: How does Spark recover from losing an executor in the middle of a batch job?**
**Short:** The TaskScheduler retries its running tasks elsewhere, and if shuffle output it held is lost, the DAGScheduler resubmits the parent map tasks to rebuild it from lineage.
Each task can fail up to `spark.task.maxFailures` (4) times before the job fails. Tasks that were running on the dead executor are rescheduled. Reducers that later fail to fetch its shuffle files raise fetch failures, and the DAGScheduler marks that map output lost and reruns only the map tasks needed, recomputing their inputs from lineage. Cached blocks on that executor are recomputed on next use. A shuffle service, decommissioning or a remote shuffle service avoids most of that recompute.

**Q: What is storage-partitioned join and when does it remove a shuffle?**
**Short:** When both tables are bucketed or partitioned on the join key through Data Source V2, Spark can join matching partitions directly with no shuffle of either side.
Table formats such as Iceberg expose their partitioning to Spark through Data Source V2. If both sides of an equi-join report compatible partitioning on the join keys, Spark plans the join partition to partition instead of shuffling. It is enabled by default with `spark.sql.sources.v2.bucketing.enabled`. Stricter settings, such as requiring all cluster keys to match, are on by default, and partially clustered distribution for skew is off. Design large, frequently joined tables with the same bucketing on the join key to get it.

**Q: When should you not use Spark at all?**
**Short:** When the data fits on one large machine, when the workload is interactive SQL over data in place, or when low-latency event-time streaming with large state is the core requirement.
A cluster has fixed costs: executor startup, scheduling, shuffle machinery and tuning time. DuckDB or Polars on one large instance often finishes jobs of tens to hundreds of gigabytes before Spark allocates its executors. Trino or a warehouse gives analysts lower latency for ad hoc SQL. Flink fits complex event-time stateful streaming better. Spark wins when data exceeds one machine and the job mixes SQL with code, so check the data size before you start the cluster.

---

## 13. Best Practices

- **Read the plan before you tune.** `explain("formatted")` and the SQL tab show pushed
  filters, read schema, join strategy and shuffles. Fix plan shape first, settings second.
- **Keep AQE on** and set `coalescePartitions.parallelismFirst=false` on shared clusters.
- **Size `spark.sql.shuffle.partitions` for the largest shuffle** (about shuffle bytes / 128 MB)
  and let AQE coalesce downward.
- **Leave the broadcast threshold at 10 MB.** Use explicit `BROADCAST` hints on tables whose
  size the job checks, and size the driver for the largest broadcast you allow.
- **Treat skew as a data problem.** Filter junk keys, salt real hot keys for aggregations, and
  rely on AQE only for join skew.
- **Prefer built-in functions** to UDFs, SQL UDFs to Python UDFs, and pandas UDFs to plain
  Python UDFs.
- **Leave memory overhead at its defaults** unless you measured, and alert on container memory
  against the limit, especially for PySpark on Kubernetes.
- **On Kubernetes, keep shuffle tracking on**, set a shuffle tracking timeout, and enable
  decommissioning on spot nodes. Consider a remote shuffle service for large elastic clusters.
- **Write with intent.** Repartition by the table's partition columns before writes, target
  files of a few hundred megabytes, and compact tables that receive small appends.
- **Use `try_*` functions under ANSI mode** instead of turning ANSI off.
- **Use Spark Connect for notebooks and services** so client crashes and upgrades stay away
  from the driver.
- **Give each Real-Time Mode query its own cluster**, sized for all source and stateful tasks
  at once, with an idempotent sink.
- **Benchmark accelerators on your own queries** and check for fallback nodes.

---

## 14. Case Study

### The situation

A consumer app logs 8 TB of compressed Parquet clickstream a day into an Iceberg table. A
nightly job joins the events to a product table, sessionizes them per user (30-minute inactivity
gap), joins the sessions to a 300 GB user dimension, and writes a sessions table that the morning dashboards
and the ML feature pipeline read. The job runs on Spark 4.3 on Kubernetes, scheduled by
Airflow. It takes 5 hours 40 minutes and must finish within 3 hours, before the 06:00 feature
build. The spot-node bill is the second-largest line in the data platform budget.

### What the plan showed

`explain("formatted")` and the UI of a slow run showed four problems:

1. **The scan read every column.** A `select("*")` before a Python UDF that parsed the user
   agent meant column pruning never reached the scan. The job read all 8 TB.
2. **Skew in the sessionization stage.** The window over `user_id` ordered by timestamp had one
   task at 1.9 billion rows: an internal synthetic-monitoring user.
3. **The product join shuffled.** The product table was 2 GB on disk, over the broadcast
   threshold, so Spark shuffled 3 TB of events to join it.
4. **Lost shuffle on spot preemption.** Two or three spot nodes were reclaimed per run, and
   each loss forced map stages to re-run.

### The changes

```python
events = (spark.read.table("lake.clickstream")
          .where(F.col("event_date") == run_date)
          .select("user_id", "ts", "event_type", "product_id", "user_agent")  # 5 of 41 columns
          .where(~F.col("user_id").isin(MONITORING_USER_IDS)))               # drop synthetic users

products = (spark.read.table("lake.products")
            .select("product_id", "category", "brand"))                      # 2 GB -> 140 MB

ua = F.expr("parse_user_agent(user_agent)")                                  # SQL UDF, inlined

sessions = (events.withColumn("device", ua)
            .join(F.broadcast(products), "product_id")                       # broadcast after pruning
            .transform(sessionize))                                          # window on user_id
```

Settings changed for this job only:

```properties
spark.sql.shuffle.partitions=12000
spark.sql.adaptive.coalescePartitions.parallelismFirst=false
spark.sql.adaptive.advisoryPartitionSizeInBytes=256m
spark.decommission.enabled=true
spark.storage.decommission.shuffleBlocks.enabled=true
spark.dynamicAllocation.shuffleTracking.timeout=30min
```

### Sizing arithmetic

| Quantity | Before | After |
|---|---|---|
| Bytes scanned | 8 TB (41 columns) | 1.1 TB (5 columns, measured) |
| Input tasks at 128 MB | 65,536 | about 8,800 |
| Shuffle written by the sessionization exchange | 3.4 TB | 1.6 TB |
| Shuffle partitions | 200, then raised ad hoc to 4,000 | 12,000 before coalescing, about 6,400 after at 256 MB |
| Product join | Sort-merge, shuffles 3 TB | Broadcast of 140 MB, no shuffle |
| Largest sessionization task | 1.9 billion rows | 4.1 million rows |

The executor shape stays at 4 cores and a 16 GB heap: unified memory is (16,384 - 300) x 0.6 =
9,650 MB, about 2.4 GB per concurrent task, enough for a 256 MB shuffle partition expanded in
the sort. Overhead is 0.10 x 16 GB = 1,638 MB, since the user-agent parsing moved from Python
to a SQL UDF and the job is now a JVM job, so each pod requests about 17.6 GB. Three executors
fit on a 16 vCPU, 64 GB spot node with room for the node's daemons. At 200 executors the job
uses 800 cores on 67 nodes, the same as before.

The driver gets an 8 GB heap: the broadcast of 140 MB on disk expands to roughly 500 MB to
700 MB in memory as a hash relation, well inside it.

### Results

The job now runs in 1 hour 50 minutes. Dropping 36 of 41 columns removed most of the scan,
filtering monitoring users removed the four-hour straggler, the broadcast removed one 3 TB
shuffle, and decommissioning turned spot reclaims into block migrations instead of stage
re-runs. Node-hours per run fell from about 380 to about 125.

### What we deliberately did not do

- **No accelerator yet.** A trial of a native accelerator showed the sessionization window
  falling back to the JVM. Plan changes gave more for less risk. The team will retest after
  the next accelerator release.
- **No global ANSI or broadcast changes.** Every setting above is scoped to this job's
  configuration.
- **No move to streaming.** The dashboards are daily, and a nightly batch with a 3-hour budget
  is cheaper than a continuous query. If product asks for hourly sessions, Structured
  Streaming in micro-batch mode on the same code is the next step, not Real-Time Mode.
