# Database Engineering — Principal Engineer & Interview Prep Guide

A laser-focused, principal-engineer-level reference for database internals, selection strategies, production operations, distributed systems, and real-world case studies. Covers relational, NoSQL, emerging, and distributed database concepts with concrete numbers, production war stories, and interview preparation.

---

## Learning Path — 7 Phases

```
Phase 1: Foundations
  database_fundamentals → storage_engines_internals → indexing_deep_dive → concurrency_control_and_locking →
  logging_recovery_and_checkpointing

Phase 2: Relational Databases
  postgresql_internals → mysql_innodb_internals → query_execution_and_join_algorithms → sql_query_optimization →
  schema_design_and_normalization → temporal_and_bitemporal_data → database_migrations_zero_downtime

Phase 3: NoSQL Databases
  document_databases → mongodb_internals → key_value_stores → redis_internals → dynamodb_deep_dive →
  wide_column_databases → search_engines → elasticsearch_internals → graph_databases → time_series_databases →
  analytical_databases_and_olap → data_warehouse_modeling

Phase 4: Emerging Databases
  vector_databases → in_memory_databases → embedded_and_edge_databases →
  lakehouse_and_table_formats

Phase 5: Distributed Database Concepts
  replication_and_high_availability → sharding_and_partitioning → distributed_transactions → consistency_models_and_consensus →
  newsql_and_distributed_sql → database_caching_patterns

Phase 6: Production Operations
  connection_pool_management → database_performance_tuning → backup_recovery_and_disaster_recovery → database_security_and_compliance

Phase 7: Architecture & Selection
  database_selection_framework → polyglot_persistence_patterns
```

---

## Module Table

### Phase 1 — Foundations

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| [Database Fundamentals](database_fundamentals/database_fundamentals.md) | Intermediate | 18 | ACID, BASE, CAP, PACELC, isolation levels, MVCC |
| [Storage Engines Internals](storage_engines_internals/storage_engines_internals.md) | Expert | 20 | B+tree, LSM-tree, WAL, buffer pool, row vs columnar |
| [Indexing Deep Dive](indexing_deep_dive/indexing_deep_dive.md) | Advanced | 19 | B+tree, GIN, BRIN, covering, partial, composite, index bloat |
| [Concurrency Control & Locking](concurrency_control_and_locking/concurrency_control_and_locking.md) | Advanced | 18 | MVCC, deadlocks, gap locks, SELECT FOR UPDATE, advisory locks |
| [Logging, Recovery & Checkpointing](logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) | Expert | 20 | UNDO/REDO, STEAL/NO-FORCE, the two WAL rules, LSNs, ARIES analysis/redo/undo and CLRs, checkpoint types, group commit, torn pages and the doublewrite buffer, fsync failure |

### Phase 2 — Relational Databases

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| [PostgreSQL Internals](postgresql_internals/postgresql_internals.md) | Expert | 18 | VACUUM, autovacuum, EXPLAIN, TOAST, replication slots, partitioning; deep-dive sub-file: [planner and parallel execution](postgresql_internals/planner_and_parallel_execution.md) |
| [MySQL InnoDB Internals](mysql_innodb_internals/mysql_innodb_internals.md) | Advanced | 16 | Clustered index, redo/undo log, binary log, online DDL, GTID |
| [Query Execution & Join Algorithms](query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) | Expert | 21 | Volcano iterator vs vectorized vs compiled execution, nested-loop/sort-merge/Grace and hybrid hash joins, external merge sort, hash vs sort aggregation, memory grants and spills, morsel-driven parallelism, adaptive joins |
| [SQL Query Optimization](sql_query_optimization/sql_query_optimization.md) | Advanced | 16 | Join algorithms, CBO statistics, keyset pagination, N+1, window functions |
| [Schema Design & Normalization](schema_design_and_normalization/schema_design_and_normalization.md) | Intermediate | 16 | Normal forms, temporal data, audit trails, multi-tenancy, JSONB — with 1 deep-dive sub-file ([surrogate vs natural keys](schema_design_and_normalization/surrogate_vs_natural_keys.md)) |
| [Temporal & Bitemporal Data](temporal_and_bitemporal_data/temporal_and_bitemporal_data.md) | Advanced | 18 | Valid time vs transaction time, half-open periods, SQL:2011 period tables, `WITHOUT OVERLAPS` and temporal foreign keys (PostgreSQL 18), `FOR PORTION OF`, SQL Server and MariaDB system versioning, as-of queries |
| [Database Migrations (Zero Downtime)](database_migrations_zero_downtime/database_migrations_zero_downtime.md) | Intermediate | 19 | Flyway, Liquibase, expand-contract, gh-ost, ADD INDEX CONCURRENTLY |

### Phase 3 — NoSQL Databases

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| [Document Databases](document_databases/document_databases.md) | Advanced | 20 | MongoDB WiredTiger, embedding vs referencing, aggregation, sharding, change streams — the category; product internals live in [MongoDB Internals](mongodb_internals/mongodb_internals.md) |
| [MongoDB Internals](mongodb_internals/mongodb_internals.md) | Expert | 19 | WiredTiger cache, MVCC and the history store, tickets, journal and checkpoints, oplog, elections and rollback, write/read concern, multi-document transactions, balancer and chunk migration, resharding, plan cache, change streams |
| [Key-Value Stores](key_value_stores/key_value_stores.md) | Expert | 20 | Redis data structures, persistence (RDB/AOF), Cluster, Streams, Redlock — the category; product internals live in [Redis Internals](redis_internals/redis_internals.md) and [DynamoDB Deep Dive](dynamodb_deep_dive/dynamodb_deep_dive.md) |
| [Redis Internals](redis_internals/redis_internals.md) | Expert | 28 | SDS/listpack/quicklist/dict encodings, event loop and io-threads, eviction (LRU/LFU), fork + CoW, multi-part AOF, PSYNC, live resharding, locks and fencing, Redis 8 vs Valkey 9 |
| [DynamoDB Deep Dive](dynamodb_deep_dive/dynamodb_deep_dive.md) | Expert | 21 | Request path and partition replication groups, RCU/WCU arithmetic, per-partition ceilings, burst and adaptive capacity, single-table design, GSI vs LSI, conditional writes and transactions, Streams, TTL, Global Tables (MREC/MRSC), cost model |
| [Wide-Column Databases](wide_column_databases/wide_column_databases.md) | Advanced | 22 | Cassandra ring, partition key, compaction, consistency levels, tombstones |
| [Search Engines](search_engines/search_engines.md) | Advanced | 16 | Inverted index, BM25, Elasticsearch ILM, aggregations, deep pagination |
| [Elasticsearch Internals](elasticsearch_internals/elasticsearch_internals.md) | Expert | 38 | Lucene segment files, refresh/flush/merge triangle, translog durability, block-tree term index, inlined skip data, doc values vs stored vs `_source`, BM25 one-byte norms, per-shard IDF and `dfs_query_then_fetch`, PIT + `search_after`, routing factor and `_split`, seq-no/primary-term checkpoints, voting configuration, `doc_count_error_upper_bound`, logsdb/TSDS, frozen tier, `dense_vector` BBQ |
| [Graph Databases](graph_databases/graph_databases.md) | Intermediate | 21 | Property graph, Neo4j index-free adjacency, Cypher, fraud detection; deep-dive sub-file: [graph query languages](graph_databases/graph_query_languages.md) |
| [Time-Series Databases](time_series_databases/time_series_databases.md) | Intermediate | 21 | TimescaleDB, InfluxDB, ClickHouse, Prometheus, Gorilla compression |
| [Analytical Databases & OLAP](analytical_databases_and_olap/analytical_databases_and_olap.md) | Advanced | 18 | Columnar storage, vectorized execution, late materialization, MergeTree parts and the part-count cliff, sparse index granules, ClickHouse/Druid/Pinot vs warehouses vs DuckDB, HTAP |
| [Data Warehouse Modeling](data_warehouse_modeling/data_warehouse_modeling.md) | Advanced | 19 | Kimball four-step design, grain, fact table types, additivity, conformed dimensions and the bus matrix, SCD types 0-7, Data Vault 2.0, medallion layers, dbt snapshots, data contracts (ODCS v3.2.0) |

### Phase 4 — Emerging Databases

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| [Vector Databases](vector_databases/vector_databases.md) | Advanced | 18 | HNSW, IVF, PQ, pgvector, hybrid search, multi-tenancy, RAG integration; deep-dive sub-file: [DiskANN and filtered search](vector_databases/disk_ann_and_filtered_search.md) |
| [In-Memory Databases](in_memory_databases/in_memory_databases.md) | Intermediate | 16 | Redis vs Memcached, Volt Active Data, Ignite, eviction, durability modes |
| [Embedded & Edge Databases](embedded_and_edge_databases/embedded_and_edge_databases.md) | Advanced | 20 | SQLite, DuckDB, RocksDB, LMDB, litestream, local-first sync, CRDT replication |
| [Lakehouse & Table Formats](lakehouse_and_table_formats/lakehouse_and_table_formats.md) | Expert | 16 | Iceberg v3, Delta Lake, Hudi, catalogs, snapshot isolation, compaction, time travel |

### Phase 5 — Distributed Database Concepts

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| [Replication & High Availability](replication_and_high_availability/replication_and_high_availability.md) | Expert | 20 | Sync vs async, Patroni, split-brain, replication slots, multi-region |
| [Sharding & Partitioning](sharding_and_partitioning/sharding_and_partitioning.md) | Expert | 17 | Consistent hashing, shard key selection, Vitess, hotspot, resharding |
| [Distributed Transactions](distributed_transactions/distributed_transactions.md) | Expert | 20 | 2PC, Saga, outbox pattern, idempotency, XA, distributed locks |
| [Consistency Models & Consensus](consistency_models_and_consensus/consistency_models_and_consensus.md) | Expert | 19 | Linearizability, Raft, Paxos, CRDTs, vector clocks, fencing tokens |
| [NewSQL & Distributed SQL](newsql_and_distributed_sql/newsql_and_distributed_sql.md) | Expert | 16 | Spanner TrueTime, CockroachDB Raft, TiDB, YugabyteDB, global ACID |
| [Database Caching Patterns](database_caching_patterns/database_caching_patterns.md) | Advanced | 19 | Cache-aside, write-through, write-behind, stampede, hot key, invalidation |

### Phase 6 — Production Operations

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| [Connection Pool Management](connection_pool_management/connection_pool_management.md) | Advanced | 19 | HikariCP internals, pool sizing, PgBouncer, ProxySQL, K8s connection storm |
| [Database Performance Tuning](database_performance_tuning/database_performance_tuning.md) | Expert | 16 | shared_buffers, work_mem, checkpoint tuning, lock monitoring, slow queries; deep-dive sub-file: [wait events and benchmarking](database_performance_tuning/wait_events_and_benchmarking.md) |
| [Backup, Recovery & Disaster Recovery](backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md) | Intermediate | 18 | PITR, WAL-G, pg_basebackup, RPO/RTO, restore drills |
| [Database Security & Compliance](database_security_and_compliance/database_security_and_compliance.md) | Intermediate | 18 | RLS, scram-sha-256, pgAudit, Vault, GDPR and DPDP erasure, TDE |

### Phase 7 — Architecture & Selection

| Module | Level | Q&As | Key Concepts |
|--------|-------|------|--------------|
| [Database Selection Framework](database_selection_framework/database_selection_framework.md) | Expert | 20 | Selection matrix, benchmark traps, TCO, migration risk, vertical vs horizontal |
| [Polyglot Persistence Patterns](polyglot_persistence_patterns/polyglot_persistence_patterns.md) | Advanced | 16 | CQRS, CDC (Debezium), dual-write, event sourcing, data mesh |

---

## Phase Diagram (ASCII)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    p1("Phase 1: Foundations<br/>fundamentals -&gt; storage_engines -&gt;<br/>indexing -&gt; locking -&gt; logging_recovery")
    p2("Phase 2: Relational<br/>postgresql -&gt; mysql -&gt; query_execution -&gt; sql_opt -&gt;<br/>schema -&gt; temporal -&gt; migrations")
    p3("Phase 3: NoSQL &amp; Analytical<br/>document -&gt; mongodb_internals -&gt; kv -&gt; redis_internals -&gt; dynamodb -&gt;<br/>wide_col -&gt; search -&gt; es_internals -&gt; graph -&gt; timeseries -&gt;<br/>analytical_olap -&gt; warehouse_modeling")
    p4("Phase 4: Emerging<br/>vector -&gt; in_memory -&gt;<br/>embedded -&gt; lakehouse")
    p5("Phase 5: Distributed Concepts<br/>replication -&gt; sharding -&gt; dist_tx -&gt;<br/>consensus -&gt; newsql -&gt; caching")
    p6("Phase 6: Production Ops<br/>conn_pool -&gt; perf_tuning -&gt;<br/>backup -&gt; security")
    p7("Phase 7: Architecture<br/>selection_framework -&gt;<br/>polyglot_persistence")

    p1 --> p2 --> p3 --> p4 --> p5 --> p6 --> p7

    class p1,p2,p3,p4,p5,p6,p7 req
```

---

<!-- study-paths
     THE source of truth for this section's file inventory and study-tier membership.
     Every module, every file it owns (module page AND deep-dive sub-files), and every
     case study is listed here with the tiers it belongs to; `-` means Full path only.
     Content files carry NO structural metadata -- a deep dive holds its topic, nothing
     else. Order is never declared here: it comes from STUDY_ORDER in game/app.js.
     The tier TABLES lower in this file are generated from this block by
     `python3 game/extract.py --write-paths`. A file on disk that is missing from this
     block, or listed here and absent from disk, FAILS `extract.py --strict`.
     A column-0 `@id  Label` line starts an area. The module stanzas below it are in that area.
     A case study line can end with `@id` or `@id1,id2`. An untagged case study shows in every area.
@foundations  Foundations
database_fundamentals
  database_fundamentals.md  senior, principal
storage_engines_internals
  storage_engines_internals.md  senior, principal
indexing_deep_dive
  indexing_deep_dive.md  senior, principal
concurrency_control_and_locking
  concurrency_control_and_locking.md  senior, principal
logging_recovery_and_checkpointing
  logging_recovery_and_checkpointing.md  senior, principal
@relational  Relational and SQL
postgresql_internals
  postgresql_internals.md  senior, principal
  planner_and_parallel_execution.md  senior, principal
mysql_innodb_internals
  mysql_innodb_internals.md  -
query_execution_and_join_algorithms
  query_execution_and_join_algorithms.md  senior, principal
sql_query_optimization
  sql_query_optimization.md  senior, principal
schema_design_and_normalization
  schema_design_and_normalization.md  senior, principal
  surrogate_vs_natural_keys.md  senior, principal
temporal_and_bitemporal_data
  temporal_and_bitemporal_data.md  principal
database_migrations_zero_downtime
  database_migrations_zero_downtime.md  senior, principal
@nosql  NoSQL and analytics
document_databases
  document_databases.md  senior, principal
mongodb_internals
  mongodb_internals.md  -
key_value_stores
  key_value_stores.md  senior, principal
redis_internals
  redis_internals.md  senior, principal
dynamodb_deep_dive
  dynamodb_deep_dive.md  senior, principal
wide_column_databases
  wide_column_databases.md  senior, principal
search_engines
  search_engines.md  -
elasticsearch_internals
  elasticsearch_internals.md  senior, principal
graph_databases
  graph_databases.md  senior, principal
  graph_query_languages.md  principal
time_series_databases
  time_series_databases.md  senior, principal
analytical_databases_and_olap
  analytical_databases_and_olap.md  senior, principal
data_warehouse_modeling
  data_warehouse_modeling.md  principal
@emerging  Emerging engines
vector_databases
  vector_databases.md  senior, principal
  disk_ann_and_filtered_search.md  senior, principal
in_memory_databases
  in_memory_databases.md  -
lakehouse_and_table_formats
  lakehouse_and_table_formats.md  principal
embedded_and_edge_databases
  embedded_and_edge_databases.md  senior, principal
@distributed  Distributed data
newsql_and_distributed_sql
  newsql_and_distributed_sql.md  principal
replication_and_high_availability
  replication_and_high_availability.md  senior, principal
sharding_and_partitioning
  sharding_and_partitioning.md  senior, principal
distributed_transactions
  distributed_transactions.md  senior, principal
consistency_models_and_consensus
  consistency_models_and_consensus.md  senior, principal
database_caching_patterns
  database_caching_patterns.md  -
@operations  Operations
connection_pool_management
  connection_pool_management.md  senior, principal
database_performance_tuning
  database_performance_tuning.md  senior, principal
  wait_events_and_benchmarking.md  senior, principal
backup_recovery_and_disaster_recovery
  backup_recovery_and_disaster_recovery.md  senior, principal
database_security_and_compliance
  database_security_and_compliance.md  principal
@selection  Architecture and selection
database_selection_framework
  database_selection_framework.md  principal
polyglot_persistence_patterns
  polyglot_persistence_patterns.md  principal
case_studies
  design_banking_ledger/design_banking_ledger.md  senior, principal
  design_ecommerce_catalog/design_ecommerce_catalog.md  senior, principal
  design_social_media_feed_storage/design_social_media_feed_storage.md  senior, principal
  design_realtime_analytics_platform/design_realtime_analytics_platform.md  principal @nosql
  design_multitenant_saas_database/design_multitenant_saas_database.md  senior, principal
  design_monolith_to_polyglot_migration/design_monolith_to_polyglot_migration.md  principal @selection
  design_global_multiregion_oltp/design_global_multiregion_oltp.md  principal @distributed
  design_vector_search_platform/design_vector_search_platform.md  senior, principal @emerging
  design_chat_message_store/design_chat_message_store.md  senior, principal
  design_job_queue_on_postgres/design_job_queue_on_postgres.md  senior, principal @relational
  design_10tb_table_migration/design_10tb_table_migration.md  principal @relational
  design_metrics_platform/design_metrics_platform.md  senior, principal @nosql
  design_data_warehouse_and_semantic_layer/design_data_warehouse_and_semantic_layer.md  principal @nosql
  design_dynamodb_single_table_order_service/design_dynamodb_single_table_order_service.md  senior, principal @nosql
-->
## Learning Paths

The section has 40 modules, 5 deep-dive sub-files and 14 case studies. The browser learning game's **Study** view offers three paths through it as a **Full / Senior / Principal** toggle (Full is the default). The paths nest. Principal holds every Senior file, and Full holds every file. Case studies take the same tiers: 9 are Senior and all 14 are Principal.

### Full Path (40 modules)

Every file in the section, in the order of the [Phase Diagram (ASCII)](#phase-diagram-ascii). Use it for complete coverage. It adds the files no interview tier needs: the MySQL InnoDB and MongoDB product internals, the search-engine category page (Elasticsearch Internals teaches the engine in more depth), in-memory databases, and database caching patterns, which `hld/` and `backend/` also teach.

<!-- study-path-table senior -->
### Senior Path (28 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [database_fundamentals](database_fundamentals/database_fundamentals.md) | module page only |
| 2 | [storage_engines_internals](storage_engines_internals/storage_engines_internals.md) | module page only |
| 3 | [indexing_deep_dive](indexing_deep_dive/indexing_deep_dive.md) | module page only |
| 4 | [concurrency_control_and_locking](concurrency_control_and_locking/concurrency_control_and_locking.md) | module page only |
| 5 | [logging_recovery_and_checkpointing](logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) | module page only |
| 6 | [postgresql_internals](postgresql_internals/postgresql_internals.md) | 2 files |
| 8 | [query_execution_and_join_algorithms](query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) | module page only |
| 9 | [sql_query_optimization](sql_query_optimization/sql_query_optimization.md) | module page only |
| 10 | [schema_design_and_normalization](schema_design_and_normalization/schema_design_and_normalization.md) | 2 files |
| 12 | [database_migrations_zero_downtime](database_migrations_zero_downtime/database_migrations_zero_downtime.md) | module page only |
| 13 | [document_databases](document_databases/document_databases.md) | module page only |
| 15 | [key_value_stores](key_value_stores/key_value_stores.md) | module page only |
| 16 | [redis_internals](redis_internals/redis_internals.md) | module page only |
| 17 | [dynamodb_deep_dive](dynamodb_deep_dive/dynamodb_deep_dive.md) | module page only |
| 18 | [wide_column_databases](wide_column_databases/wide_column_databases.md) | module page only |
| 20 | [elasticsearch_internals](elasticsearch_internals/elasticsearch_internals.md) | module page only |
| 21 | [graph_databases](graph_databases/graph_databases.md) | module page only |
| 22 | [time_series_databases](time_series_databases/time_series_databases.md) | module page only |
| 23 | [analytical_databases_and_olap](analytical_databases_and_olap/analytical_databases_and_olap.md) | module page only |
| 25 | [vector_databases](vector_databases/vector_databases.md) | 2 files |
| 27 | [embedded_and_edge_databases](embedded_and_edge_databases/embedded_and_edge_databases.md) | module page only |
| 29 | [replication_and_high_availability](replication_and_high_availability/replication_and_high_availability.md) | module page only |
| 30 | [sharding_and_partitioning](sharding_and_partitioning/sharding_and_partitioning.md) | module page only |
| 31 | [distributed_transactions](distributed_transactions/distributed_transactions.md) | module page only |
| 32 | [consistency_models_and_consensus](consistency_models_and_consensus/consistency_models_and_consensus.md) | module page only |
| 35 | [connection_pool_management](connection_pool_management/connection_pool_management.md) | module page only |
| 36 | [database_performance_tuning](database_performance_tuning/database_performance_tuning.md) | 2 files |
| 37 | [backup_recovery_and_disaster_recovery](backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md) | module page only |

**Not in this path** (12 of 40): `mysql_innodb_internals`, `temporal_and_bitemporal_data`, `mongodb_internals`, `search_engines`, `data_warehouse_modeling`, `in_memory_databases`, `lakehouse_and_table_formats`, `newsql_and_distributed_sql`, `database_caching_patterns`, `database_security_and_compliance`, `database_selection_framework`, `polyglot_persistence_patterns`
<!-- /study-path-table -->

Everything a senior engineer needs for a database-heavy interview and for production work: the storage and concurrency vocabulary, PostgreSQL as the default RDBMS, the NoSQL and analytical stores that come up most, the distributed-systems core, and the operations work that pages you at 3am. It is the Full Path in the same order, with the narrow modules removed.

| Group | Why it is in the Senior Path |
|-------|------------------------------|
| Storage & Concurrency Foundations | ACID/BASE/CAP vocabulary, B+tree vs LSM-tree tradeoffs, how an index narrows a scan, MVCC/deadlock/gap-lock mechanics, and how the WAL and ARIES-style restart keep a commit durable. Every later answer builds on these |
| Relational Depth | PostgreSQL is the default RDBMS in most interviews. EXPLAIN plan reading, join-algorithm choice and hash-join spills, normalize-vs-denormalize tradeoffs, and expand-contract migrations drive most schema-design prompts |
| NoSQL, Analytical & Vector Stores | Embedding vs referencing, Redis data-structure choice, DynamoDB single-table keys, Cassandra partition keys, Elasticsearch refresh and merge, TSDB series cardinality, columnar storage, graph traversal, SQLite and DuckDB in process, and HNSW/pgvector for any RAG-adjacent round |
| Distributed Systems Core | Replication topology, shard-key selection, 2PC/Saga, and Raft/linearizability carry every "design a globally available database" question |
| Production Operations | Pool sizing and PgBouncer modes, wait-event diagnosis and benchmarking, and PITR restore drills |

<!-- study-path-table principal -->
### Principal Path (35 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [database_fundamentals](database_fundamentals/database_fundamentals.md) | module page only |
| 2 | [storage_engines_internals](storage_engines_internals/storage_engines_internals.md) | module page only |
| 3 | [indexing_deep_dive](indexing_deep_dive/indexing_deep_dive.md) | module page only |
| 4 | [concurrency_control_and_locking](concurrency_control_and_locking/concurrency_control_and_locking.md) | module page only |
| 5 | [logging_recovery_and_checkpointing](logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) | module page only |
| 6 | [postgresql_internals](postgresql_internals/postgresql_internals.md) | 2 files |
| 8 | [query_execution_and_join_algorithms](query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) | module page only |
| 9 | [sql_query_optimization](sql_query_optimization/sql_query_optimization.md) | module page only |
| 10 | [schema_design_and_normalization](schema_design_and_normalization/schema_design_and_normalization.md) | 2 files |
| 11 | [temporal_and_bitemporal_data](temporal_and_bitemporal_data/temporal_and_bitemporal_data.md) | module page only |
| 12 | [database_migrations_zero_downtime](database_migrations_zero_downtime/database_migrations_zero_downtime.md) | module page only |
| 13 | [document_databases](document_databases/document_databases.md) | module page only |
| 15 | [key_value_stores](key_value_stores/key_value_stores.md) | module page only |
| 16 | [redis_internals](redis_internals/redis_internals.md) | module page only |
| 17 | [dynamodb_deep_dive](dynamodb_deep_dive/dynamodb_deep_dive.md) | module page only |
| 18 | [wide_column_databases](wide_column_databases/wide_column_databases.md) | module page only |
| 20 | [elasticsearch_internals](elasticsearch_internals/elasticsearch_internals.md) | module page only |
| 21 | [graph_databases](graph_databases/graph_databases.md) | 2 files |
| 22 | [time_series_databases](time_series_databases/time_series_databases.md) | module page only |
| 23 | [analytical_databases_and_olap](analytical_databases_and_olap/analytical_databases_and_olap.md) | module page only |
| 24 | [data_warehouse_modeling](data_warehouse_modeling/data_warehouse_modeling.md) | module page only |
| 25 | [vector_databases](vector_databases/vector_databases.md) | 2 files |
| 27 | [embedded_and_edge_databases](embedded_and_edge_databases/embedded_and_edge_databases.md) | module page only |
| 28 | [lakehouse_and_table_formats](lakehouse_and_table_formats/lakehouse_and_table_formats.md) | module page only |
| 29 | [replication_and_high_availability](replication_and_high_availability/replication_and_high_availability.md) | module page only |
| 30 | [sharding_and_partitioning](sharding_and_partitioning/sharding_and_partitioning.md) | module page only |
| 31 | [distributed_transactions](distributed_transactions/distributed_transactions.md) | module page only |
| 32 | [consistency_models_and_consensus](consistency_models_and_consensus/consistency_models_and_consensus.md) | module page only |
| 33 | [newsql_and_distributed_sql](newsql_and_distributed_sql/newsql_and_distributed_sql.md) | module page only |
| 35 | [connection_pool_management](connection_pool_management/connection_pool_management.md) | module page only |
| 36 | [database_performance_tuning](database_performance_tuning/database_performance_tuning.md) | 2 files |
| 37 | [backup_recovery_and_disaster_recovery](backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md) | module page only |
| 38 | [database_security_and_compliance](database_security_and_compliance/database_security_and_compliance.md) | module page only |
| 39 | [database_selection_framework](database_selection_framework/database_selection_framework.md) | module page only |
| 40 | [polyglot_persistence_patterns](polyglot_persistence_patterns/polyglot_persistence_patterns.md) | module page only |

**Not in this path** (5 of 40): `mysql_innodb_internals`, `mongodb_internals`, `search_engines`, `in_memory_databases`, `database_caching_patterns`
<!-- /study-path-table -->

The Senior Path plus the judgment material a principal engineer needs: which engine and topology at what cost, the migration path off a wrong choice, and the failure modes that appear only at production scale. The additions are temporal and bitemporal data, data warehouse modeling, lakehouse table formats, NewSQL and distributed SQL, security and compliance, the database selection framework, polyglot persistence, and the graph query-language comparison in [graph query languages](graph_databases/graph_query_languages.md).

---

## Knowledge-Question Map

The highest-frequency database *knowledge* questions mapped to the file that answers them. For *system design* ("design X") questions, use the interview-prep shortcuts in [case_studies/case_studies.md](case_studies/case_studies.md).

| Interview question | Where the answer lives |
|--------------------|------------------------|
| ACID vs BASE — what do you give up moving from one model to the other? | [Database Fundamentals](database_fundamentals/database_fundamentals.md) |
| State the CAP theorem, then explain what PACELC adds when there's no partition. | [Database Fundamentals](database_fundamentals/database_fundamentals.md) |
| B+tree vs LSM-tree — which write/read pattern favors each, and why do LSM-trees need compaction? | [Storage Engines Internals](storage_engines_internals/storage_engines_internals.md) |
| What does the write-ahead log (WAL) guarantee, and how does it drive crash recovery? | [Storage Engines Internals](storage_engines_internals/storage_engines_internals.md) |
| What are the two rules of write-ahead logging, and what are the three key ideas of ARIES? | [Logging, Recovery & Checkpointing](logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) |
| Which side of a hash join must fit in memory, and what happens when the build side does not? | [Query Execution & Join Algorithms](query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) |
| When does a covering index eliminate a heap lookup, and why does composite-index column order matter? | [Indexing Deep Dive](indexing_deep_dive/indexing_deep_dive.md) |
| What is MVCC, and why can a reader never block a writer under it? | [Concurrency Control & Locking](concurrency_control_and_locking/concurrency_control_and_locking.md) |
| Walk through how two transactions deadlock, and how the database detects and breaks the cycle. | [Concurrency Control & Locking](concurrency_control_and_locking/concurrency_control_and_locking.md) |
| What does PostgreSQL's VACUUM reclaim, and what happens when autovacuum falls behind on a hot table? | [PostgreSQL Internals](postgresql_internals/postgresql_internals.md) |
| How do you read an EXPLAIN ANALYZE plan to tell a planner misestimate from a missing index? | [SQL Query Optimization](sql_query_optimization/sql_query_optimization.md) |
| Why does keyset (seek) pagination outperform OFFSET pagination as a table grows, and what is the N+1 query problem? | [SQL Query Optimization](sql_query_optimization/sql_query_optimization.md) |
| When do you denormalize a schema, and what invariant do you give up by doing it? | [Schema Design & Normalization](schema_design_and_normalization/schema_design_and_normalization.md) |
| What is the difference between valid time and transaction time, and what does bitemporal let you answer? | [Temporal & Bitemporal Data](temporal_and_bitemporal_data/temporal_and_bitemporal_data.md) |
| Embedding vs referencing in a document database — what decides which one to use? | [Document Databases](document_databases/document_databases.md) |
| Can a write acknowledged by MongoDB be lost, and what is the oplog window? | [MongoDB Internals](mongodb_internals/mongodb_internals.md) |
| Which Redis data structure fits a leaderboard, and which fits a dedup/membership check? | [Key-Value Stores](key_value_stores/key_value_stores.md) |
| Why does a Redis hash cost 5x more memory after briefly crossing 512 fields, and why does deleting fields not give it back? | [Redis Internals](redis_internals/redis_internals.md) |
| `SET key val NX EX 30` is atomic — why is it still not a safe distributed lock across a failover? | [Redis Internals](redis_internals/redis_internals.md) |
| A DynamoDB table has 40,000 WCU provisioned — why does one customer's writes throttle at about 1,000 per second? | [DynamoDB Deep Dive](dynamodb_deep_dive/dynamodb_deep_dive.md) |
| What is the grain of a fact table, and what is the difference between SCD type 1 and type 2? | [Data Warehouse Modeling](data_warehouse_modeling/data_warehouse_modeling.md) |
| How does HNSW trade memory for recall, and what does IVF+PQ trade instead? | [Vector Databases](vector_databases/vector_databases.md) |
| Synchronous vs asynchronous replication — what do you trade, and what causes split-brain? | [Replication & High Availability](replication_and_high_availability/replication_and_high_availability.md) |
| How do you choose a shard key, and what access pattern creates a write hotspot? | [Sharding & Partitioning](sharding_and_partitioning/sharding_and_partitioning.md) |
| Two-phase commit vs the Saga pattern — when does each fit, and what does each give up? | [Distributed Transactions](distributed_transactions/distributed_transactions.md) |
| What is linearizability, and how does Raft reach consensus when a node fails? | [Consistency Models & Consensus](consistency_models_and_consensus/consistency_models_and_consensus.md) |
| Cache-aside vs write-through vs write-behind — what does each guarantee (or not) on a crash, and what is cache stampede? | [Database Caching Patterns](database_caching_patterns/database_caching_patterns.md) |
| How do you build a database-selection decision matrix, and what's a classic benchmark trap? | [Database Selection Framework](database_selection_framework/database_selection_framework.md) |

---

## Study Plan

A 6-week plan over the Senior Path. Each week pairs its modules with one Senior case study to rehearse the "design X" format.

| Week | Focus | Modules | Case study |
|------|-------|---------|------------|
| 1 | Storage & Concurrency Foundations | Database Fundamentals, Storage Engines Internals, Indexing Deep Dive, Concurrency Control & Locking, Logging, Recovery & Checkpointing | [Banking Ledger](case_studies/design_banking_ledger/design_banking_ledger.md) (SERIALIZABLE isolation, locking, ACID under load) |
| 2 | Relational Depth | PostgreSQL Internals, Query Execution & Join Algorithms, SQL Query Optimization, Schema Design & Normalization, Database Migrations (Zero Downtime) | [Job Queue on PostgreSQL](case_studies/design_job_queue_on_postgres/design_job_queue_on_postgres.md) (`SKIP LOCKED` claims, lease recovery, hot-row bloat) |
| 3 | NoSQL Stores | Document Databases, Key-Value Stores, Redis Internals, DynamoDB Deep Dive, Wide-Column Databases | [DynamoDB Single-Table Order Service](case_studies/design_dynamodb_single_table_order_service/design_dynamodb_single_table_order_service.md) (access-pattern-first keys, per-partition ceilings) |
| 4 | Search, Analytics & Vectors | Elasticsearch Internals, Graph Databases, Time-Series Databases, Analytical Databases & OLAP, Vector Databases, Embedded & Edge Databases | [Metrics Platform](case_studies/design_metrics_platform/design_metrics_platform.md) (head block and WAL, series cardinality) |
| 5 | Distributed Systems Core | Replication & High Availability, Sharding & Partitioning, Distributed Transactions, Consistency Models & Consensus | [Chat Message Store](case_studies/design_chat_message_store/design_chat_message_store.md) (partition and clustering keys, cursor pagination) |
| 6 | Production Operations | Connection Pool Management, Database Performance Tuning, Backup, Recovery & Disaster Recovery | [Multi-Tenant SaaS Database](case_studies/design_multitenant_saas_database/design_multitenant_saas_database.md) (RLS, `SET LOCAL` under PgBouncer transaction pooling) |

---

## Case Studies

| Case Study | Scenario | Key Databases | Level |
|------------|----------|---------------|-------|
| [Banking Ledger](case_studies/design_banking_ledger/design_banking_ledger.md) | Double-entry bookkeeping, 10K TPS, global ACID, immutable audit | PostgreSQL, Redis | Expert |
| [E-Commerce Catalog](case_studies/design_ecommerce_catalog/design_ecommerce_catalog.md) | 50M SKUs, full-text search, faceted filtering, inventory counters | PostgreSQL, Elasticsearch, Redis | Advanced |
| [Social Media Feed Storage](case_studies/design_social_media_feed_storage/design_social_media_feed_storage.md) | 500M users, fan-out on write/read, trending posts | Cassandra, Redis, PostgreSQL | Advanced |
| [Real-Time Analytics Platform](case_studies/design_realtime_analytics_platform/design_realtime_analytics_platform.md) | 1B events/day, sub-second dashboards, 90-day retention | ClickHouse, Kafka, Redis | Expert |
| [Multi-Tenant SaaS Database](case_studies/design_multitenant_saas_database/design_multitenant_saas_database.md) | 10K tenants, varying sizes, isolation, compliance | PostgreSQL (RLS), PgBouncer | Advanced |
| [Monolith to Polyglot Migration](case_studies/design_monolith_to_polyglot_migration/design_monolith_to_polyglot_migration.md) | Migrate 5TB MySQL monolith without downtime | Debezium, dual-write, CDC | Expert |
| [Global Multi-Region OLTP](case_studies/design_global_multiregion_oltp/design_global_multiregion_oltp.md) | Sub-10ms regional writes under global ACID, EU data residency | CockroachDB, Spanner | Expert |
| [Vector Search Platform](case_studies/design_vector_search_platform/design_vector_search_platform.md) | 500M embeddings, filtered ANN, hybrid BM25 + dense retrieval | pgvector, Qdrant, Elasticsearch | Expert |
| [Chat Message Store](case_studies/design_chat_message_store/design_chat_message_store.md) | Ordered, resumable message history at messenger scale | Cassandra, PostgreSQL, Redis | Advanced |
| [Job Queue on PostgreSQL](case_studies/design_job_queue_on_postgres/design_job_queue_on_postgres.md) | `SKIP LOCKED` work queue before reaching for a broker | PostgreSQL | Advanced |
| [10TB Table Migration](case_studies/design_10tb_table_migration/design_10tb_table_migration.md) | Change a 10TB table's type/schema with no downtime | PostgreSQL, gh-ost, pg_repack | Expert |
| [Metrics Platform](case_studies/design_metrics_platform/design_metrics_platform.md) | The TSDB storage layer for 150M active series at a 15 s scrape interval: head block + WAL, chunk codec, postings index, compaction, replica dedup | Grafana Mimir (Prometheus TSDB blocks), S3, Memcached | Expert |
| [Data Warehouse & Semantic Layer](case_studies/design_data_warehouse_and_semantic_layer/design_data_warehouse_and_semantic_layer.md) | Marketplace warehouse: order-line-grain facts, SCD2 dimensions, one governed definition per metric | Snowflake, Apache Iceberg, dbt, MetricFlow, Debezium | Expert |
| [DynamoDB Single-Table Order Service](case_studies/design_dynamodb_single_table_order_service/design_dynamodb_single_table_order_service.md) | Access-pattern-first order service: idempotent placement, hot SKU and seller keys, order history pages | DynamoDB | Advanced |

---

## Known Gaps & Planned Work

Recorded 2026-09-04 from a verified gap review. Everything here is measured, not estimated.
The defects found then were fixed. What remains are cross-section proposals and shortfalls
against the section's own quality bars.

### Cross-section overlap — proposals only, not scheduled work

These four touch sections this repo's database owner does not own alone. Recorded so the
duplication is visible; **do not execute any of them without a cross-section decision.**

**1. Distributed transactions are taught at full depth in three sections** — `backend/` 1,123
lines, `hld/` 1,098, `database/` 874. Only **56 of this section's 874 lines (6.4%)** are content
no other section has: the Percolator / Spanner / CockroachDB Parallel Commits / Calvin
commit-protocol comparison, plus roughly 35 lines of genuinely storage-tier SQL (idempotent
`INSERT ... ON CONFLICT`, an inbox CTE, an `idempotency_keys` table). The rest is
application-tier Spring/JPA — `@Transactional` XA, a saga orchestrator, a Spring outbox —
indistinguishable in register from the other two. *Proposal:* `hld/` owns the pattern layer (it
has the coordination/contention treatment the others lack and is the only file linking all three
siblings); this section shrinks to the ~90 storage-tier lines, renamed toward
`distributed_commit_protocols`. **Caution: the module is on both tiers and contributes 20 Q&As to
the bank, so tier membership must be revisited in the
same commit.**

**2. Caching is taught three times** — `backend/` 777, `hld/` 936, `database/` 956. The
`@Cacheable(value="products")` example is the same textbook example in two of them (not
byte-identical). *Proposal:* `hld/` owns strategy, `backend/` owns the Spring implementation,
`database/` keeps only DB-adjacent caching (materialized views, buffer pool / page cache
interaction, replicas-as-cache) and drops its `@Cacheable` block and Spring Cache Q&A.
`database_caching_patterns` is Full-path-only, making it the cheapest of the three to cut.

**3. `backend/database_types_deep_dive` (779 lines) re-teaches eight of this section's modules**
in its §6 — Postgres, MongoDB/WiredTiger, Redis, Cassandra, time-series, Elasticsearch, Neo4j,
NewSQL — and `grep '\.\./database/'` on it returns **zero** matches. Against 2,770 lines here on
Elasticsearch it has 36; against 2,247 on Redis it has 29. *Proposal:* `database/` owns product
internals unconditionally; that file becomes a pure decision module with eight short subsections
each linking here.

**4. Link asymmetry.** `hld/` -> `database/` is ~30 files / 120 matches. The reverse is
`database/` -> `hld/` **2 files / 10 matches**, -> `backend/` **2 / 10**, -> `spring/` **zero** —
despite this section carrying Spring-annotated Java in two modules. Re-measured 2026-11-25
(module pages and sub-files, `../hld/` and `../backend/` path matches): -> `hld/` 8 files / 14
matches, -> `backend/` 5 / 9, -> `spring/` still zero. Narrower, not closed.

### Template conformance

`database_fundamentals` §4 and §5 were retitled to the canonical template slots
("Types / Architectures / Strategies", "Architecture Diagrams") with their original subject kept
in the heading. §5 holds the isolation-level anomaly table and a sequence diagram of
per-statement and per-transaction snapshots. The write-skew interleaving stays in §6.

---

## Database Version Matrix

Versions checked against official release pages in December 2026.

| Database | Version | Notable Changes |
|----------|---------|-----------------|
| PostgreSQL | 16 (2023) | Parallel workers for logical replication, pg_stat_io |
| PostgreSQL | 17 (2024) | Incremental backup, MAINTAIN privilege, JSON_TABLE |
| PostgreSQL | 18 (2025) | Asynchronous I/O (up to 3x faster reads), `uuidv7()`, virtual generated columns, B-tree skip scan, OAuth 2.0 auth |
| PostgreSQL | 19.0 (GA 2026-11-19) | JIT off by default, `REPACK (CONCURRENTLY)`, `pg_plan_advice`. SQL/PGQ was reverted before release |
| MySQL | 8.4 (2024-LTS) | Replication improvements, GTID enhancements |
| MySQL | 9.7 (2026-LTS) | Hypergraph optimizer, JSON duality, in-database JavaScript, OpenID auth, replication applier metrics in Community. The last sequential version |
| MySQL | Innovation 26.7, 26.10 (2026) | Innovation releases use `YY.M` calendar versions from 26.7 |
| MongoDB | 8.0 (2024) | ~25% better throughput, 54% faster bulk inserts, Queryable Encryption range queries, faster resharding |
| MongoDB | 9.0 (2026) | 9.0.0 on 28 Sept 2026, latest patch 9.0.8. Per-operation memory cap of 1 GB or 20% of server memory, server-side JavaScript on a WASM engine. 8.1/8.2/8.3 were Rapid Releases |
| Redis | 7.4 (2024) | Hash field expiration (HEXPIRE) |
| Redis | 8.x (2025+) | AGPLv3 option, JSON/time-series/vector-set and probabilistic types in core, Redis Query Engine, new I/O threading |
| Redis | 8.12 (2026) | Latest stable. 8.10 added compact hashes, `HIMPORT` and `BACKUP`. 8.8 added the Array type, `INCREX` and `XNACK` |
| Valkey | 9.2 (2026) | BSD-3 fork. Lock-free I/O-thread queues and database-level ACLs from 9.1. Multi-DB cluster mode and atomic slot migration from 9.0 |
| Cassandra | 5.0 (2024) | Latest patch 5.0.9. Storage-Attached Indexes (SAI), vector type + ANN search, trie memtables/SSTables, dynamic data masking |
| Cassandra | 6.0-alpha2 (2026-08-07) | Accord transactions. Alpha only, not for production |
| ScyllaDB | 2026.3 | Separate C++ shard-per-core codebase, Cassandra wire-compatible |
| Neo4j | 2026.10 | Calendar versioning since 2025.01. Cypher 25 is the default from 2026.02 |
| Apache TinkerPop | 3.8.3 | Gremlin reference implementation |
| Elasticsearch | 9.5 (2026) | Latest patch 9.5.7 on Lucene 10.5.2. Better Binary Quantization GA, ES\|QL JOIN, search/IO parallelism. OpenSearch 3.10, forked at 7.10.2 |
| ClickHouse | 26.x (2026) | Calendar versioning (YY.M). Latest stable 26.11, latest LTS 26.8 |
| Apache Druid | 39.0.0 (2026) | Java 17 support was dropped in 38.0.0 |
| Apache Pinot | 1.6.0 | Real-time OLAP |
| Apache Doris | 4.1.5 | Real-time OLAP |
| StarRocks | 4.1.8 | Real-time OLAP |
| DuckDB | 2.0.1 (2026) | 2.0 is an LTS line |
| Apache Arrow | 26.0.1 (2026) | Columnar in-memory format |
| Delta Lake | 4.4.1 | Lakehouse table format |
| pgvector | 0.8.7 (2026-10-01) | PostgreSQL vector extension |
| Grafana Mimir | 3.0 | Prometheus-compatible long-term metrics store |
| dbt Core | 1.12.8 | Warehouse transformation tool |

---

## Cross-Reference Map

| Topic | Primary Module | See Also |
|-------|---------------|----------|
| ACID transactions | [database_fundamentals](database_fundamentals/database_fundamentals.md) | [distributed_transactions](distributed_transactions/distributed_transactions.md) |
| B+tree internals | [storage_engines_internals](storage_engines_internals/storage_engines_internals.md) | [indexing_deep_dive](indexing_deep_dive/indexing_deep_dive.md), [postgresql_internals](postgresql_internals/postgresql_internals.md) |
| LSM-tree | [storage_engines_internals](storage_engines_internals/storage_engines_internals.md) | [wide_column_databases](wide_column_databases/wide_column_databases.md), [key_value_stores](key_value_stores/key_value_stores.md) |
| WAL, ARIES, checkpoints | [logging_recovery_and_checkpointing](logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) | [storage_engines_internals](storage_engines_internals/storage_engines_internals.md), [postgresql_internals](postgresql_internals/postgresql_internals.md), [mysql_innodb_internals](mysql_innodb_internals/mysql_innodb_internals.md), [backup_recovery_and_disaster_recovery](backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md) |
| Join algorithms, hash-join spills | [query_execution_and_join_algorithms](query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) | [sql_query_optimization](sql_query_optimization/sql_query_optimization.md), [planner_and_parallel_execution](postgresql_internals/planner_and_parallel_execution.md), [analytical_databases_and_olap](analytical_databases_and_olap/analytical_databases_and_olap.md) |
| DynamoDB, single-table design | [dynamodb_deep_dive](dynamodb_deep_dive/dynamodb_deep_dive.md) | [key_value_stores](key_value_stores/key_value_stores.md), [design_dynamodb_single_table_order_service](case_studies/design_dynamodb_single_table_order_service/design_dynamodb_single_table_order_service.md) |
| MongoDB internals | [mongodb_internals](mongodb_internals/mongodb_internals.md) | [document_databases](document_databases/document_databases.md), [replication_and_high_availability](replication_and_high_availability/replication_and_high_availability.md), [sharding_and_partitioning](sharding_and_partitioning/sharding_and_partitioning.md) |
| Dimensional modeling, SCDs | [data_warehouse_modeling](data_warehouse_modeling/data_warehouse_modeling.md) | [analytical_databases_and_olap](analytical_databases_and_olap/analytical_databases_and_olap.md), [lakehouse_and_table_formats](lakehouse_and_table_formats/lakehouse_and_table_formats.md), [design_data_warehouse_and_semantic_layer](case_studies/design_data_warehouse_and_semantic_layer/design_data_warehouse_and_semantic_layer.md) |
| Valid time, transaction time | [temporal_and_bitemporal_data](temporal_and_bitemporal_data/temporal_and_bitemporal_data.md) | [data_warehouse_modeling](data_warehouse_modeling/data_warehouse_modeling.md), [schema_design_and_normalization](schema_design_and_normalization/schema_design_and_normalization.md), HLD: event_sourcing_cqrs |
| TSDB storage layer | [time_series_databases](time_series_databases/time_series_databases.md) | [design_metrics_platform](case_studies/design_metrics_platform/design_metrics_platform.md) |
| Redis internals | [redis_internals](redis_internals/redis_internals.md) | [key_value_stores](key_value_stores/key_value_stores.md), [in_memory_databases](in_memory_databases/in_memory_databases.md), [database_caching_patterns](database_caching_patterns/database_caching_patterns.md) |
| MVCC | [concurrency_control_and_locking](concurrency_control_and_locking/concurrency_control_and_locking.md) | [postgresql_internals](postgresql_internals/postgresql_internals.md) |
| N+1 query problem | [sql_query_optimization](sql_query_optimization/sql_query_optimization.md) | Backend: spring_data_jpa |
| Consistent hashing | [sharding_and_partitioning](sharding_and_partitioning/sharding_and_partitioning.md) | [wide_column_databases](wide_column_databases/wide_column_databases.md) |
| Raft consensus | [consistency_models_and_consensus](consistency_models_and_consensus/consistency_models_and_consensus.md) | [newsql_and_distributed_sql](newsql_and_distributed_sql/newsql_and_distributed_sql.md), [replication_and_high_availability](replication_and_high_availability/replication_and_high_availability.md) |
| Outbox pattern | [distributed_transactions](distributed_transactions/distributed_transactions.md) | [polyglot_persistence_patterns](polyglot_persistence_patterns/polyglot_persistence_patterns.md) |
| CDC / Debezium | [polyglot_persistence_patterns](polyglot_persistence_patterns/polyglot_persistence_patterns.md) | [distributed_transactions](distributed_transactions/distributed_transactions.md) |
| Connection pool | [connection_pool_management](connection_pool_management/connection_pool_management.md) | Backend: connection_pooling_deep_dive |
| Sharding | [sharding_and_partitioning](sharding_and_partitioning/sharding_and_partitioning.md) | HLD: database_sharding |
| CAP theorem | [database_fundamentals](database_fundamentals/database_fundamentals.md) | HLD: cap_theorem, [consistency_models_and_consensus](consistency_models_and_consensus/consistency_models_and_consensus.md) |
| Replication | [replication_and_high_availability](replication_and_high_availability/replication_and_high_availability.md) | [postgresql_internals](postgresql_internals/postgresql_internals.md), [mysql_innodb_internals](mysql_innodb_internals/mysql_innodb_internals.md) |
| Vector search | [vector_databases](vector_databases/vector_databases.md) | LLM: embeddings_and_similarity_search |
| Cache patterns | [database_caching_patterns](database_caching_patterns/database_caching_patterns.md) | Backend: caching_strategies_deep_dive, [key_value_stores](key_value_stores/key_value_stores.md), [redis_internals](redis_internals/redis_internals.md) |
| HNSW / ANN | [vector_databases](vector_databases/vector_databases.md) | LLM: embeddings_and_similarity_search |
| Schema migration | [database_migrations_zero_downtime](database_migrations_zero_downtime/database_migrations_zero_downtime.md) | Backend: database_migrations |

---

## Quick Interview Reference

### "Which database for...?"

```
OLTP relational, ACID                → PostgreSQL
High-write, simple access patterns   → Cassandra / DynamoDB
Full-text search, faceted filter     → Elasticsearch / OpenSearch
Semantic / vector similarity         → pgvector / Pinecone / Qdrant
Graph traversal, relationship queries → Neo4j / Amazon Neptune
Time-series, IoT, metrics            → ClickHouse / TimescaleDB / InfluxDB
Session, cache, leaderboard          → Redis
Document, flexible schema            → MongoDB / Firestore
Global ACID at horizontal scale      → Spanner / CockroachDB / TiDB
HTAP (hybrid tx + analytics)         → TiDB / AlloyDB / BigQuery
```

### Latency Reference Numbers

Order-of-magnitude only, as of September 2026. Use them to reason about which tier a
design lives in, never as a target or an SLO — every one of these moves with hardware,
payload size, and how far the network hop actually goes.

```
L1 cache hit        ~1 ns
L2 cache hit        ~5 ns
RAM access          ~100 ns
Redis GET           ~0.1-0.3 ms (same-LAN round trip)
PostgreSQL query    ~1-50 ms
Cassandra read      ~1-5 ms (local DC)
Elasticsearch query ~10-100 ms
Cross-region DB     ~100-300 ms
```

### Common Production Mistakes

1. Missing `idle_in_transaction_session_timeout` — locks held indefinitely
2. Replication slot left behind — WAL accumulates, disk fills at 3 AM
3. ORM generating N+1 queries in production — fix with JOIN FETCH or batch loading
4. No VACUUM tuning on high-write tables — table bloat degrades performance
5. Sequential primary keys in distributed SQL — creates insert hotspot on single shard
6. Pool size set too large — contention on DB server exceeds gains
7. No partial index on soft-delete active rows — scans entire table including deleted
8. Missing index on foreign key — full scan on every DELETE to parent table (MySQL behavior)

---

## Related Sections

- [Backend Engineering](../backend/README.md) — Phase 4 has database modules; see this section for deeper coverage
- [HLD](../hld/README.md) — CAP theorem, consistent hashing, database sharding at system design level
- [LLM](../llm/README.md) — embeddings_and_similarity_search for vector database context
